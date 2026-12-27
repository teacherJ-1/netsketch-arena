import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import {
  _evictLocalKeyForTest,
  _getLocalCacheSizesForTest,
  openAndVerifyWireFrame,
  runCryptoEngine,
  sealWireFrame,
  sm4EncryptRawBlock,
  tamperWireFrame,
} from '../../src/engine/cryptoEngine';
import { getEd25519KeyPair, getWebKeys, recordLocalSeenNonce } from '../../src/engine/crypto/cryptoPrimitives';
import { buildPacketWireFrame, exportPacketsToPcap, internetChecksum } from '../../src/engine/pcapExporter';
import { CryptoAlgorithm, SimPacket } from '../../src/engine/types';

const req = createRequire(import.meta.url);
const nodeCrypto = req('node:crypto');
const { createCryptoBackend, _aes128CcmEncryptFallbackForTest, _aes128CcmDecryptFallbackForTest } = req(
  '../../electron/cryptoBackend.cjs'
);

describe('Cryptographic Wire Protocol & Libpcap Export', () => {
  it('seals, detects tampering, decrypts 2500B payloads, and blocks replays across all native OpenSSL ciphers', () => {
    const backend = createCryptoBackend();
    const longMsg = 'OpenSSL-Native-Payload-'.repeat(110);

    const nativeAlgos: CryptoAlgorithm[] = [
      'aes-256-gcm',
      'chacha20-poly1305',
      'zigbee-ccm',
      'ble-sc',
      '5g-nea2',
      'aes-128-cbc-hmac',
      'rsa-2048-oaep',
      'tls13-chacha20',
      'wireguard-noise',
    ];

    for (const algo of nativeAlgos) {
      const sealed = backend.seal({
        algorithm: algo,
        plaintext: longMsg,
        senderId: 'alice',
        receiverId: 'bob',
        signatureMode: 'ed25519',
        hashAlgo: 'sha3-256',
      });
      expect(sealed.backend).toBe('node-openssl');
      expect(sealed.digestHex.length).toBe(64);

      const buf = Buffer.from(sealed.ciphertextHex, 'hex');
      const midIdx = Math.floor(buf.length / 2);
      buf[midIdx] = (buf[midIdx] ?? 0) ^ 0xff;
      const tampered = backend.open({ ...sealed, ciphertextHex: buf.toString('hex'), checkReplay: true });
      expect(tampered.ok).toBe(false);

      const okOpen = backend.open({ ...sealed, checkReplay: true });
      expect(okOpen.ok).toBe(true);
      expect(okOpen.decryptedText).toBe(longMsg);

      if (sealed.nonceHex) {
        const replay = backend.open({ ...sealed, checkReplay: true });
        expect(replay.ok).toBe(false);
        expect(replay.replayRejected).toBe(true);
      }
    }
  });

  it('matches official FIPS 202 SHA3-256 and RFC 7693 BLAKE2b-512 test vectors', () => {
    const backend = createCryptoBackend();
    expect(backend.computeHash('abc', 'sha3-256').digestHex).toBe(
      '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532'
    );
    expect(backend.computeHash('abc', 'blake2b512').digestHex.slice(0, 24)).toBe('ba80a53f981c4d0d6a2797b6');
  });

  it('achieves byte-for-byte interoperability between NIST SP 800-38C AES-128-CCM fallback and OpenSSL 3', () => {
    if (!nodeCrypto.getCiphers().includes('aes-128-ccm')) return;
    const k = nodeCrypto.randomBytes(16);
    const iv = nodeCrypto.randomBytes(12);
    const aad = Buffer.from('zigbee-ccm');
    const pt = Buffer.from('Zigbee-3.0-CCM-Interop-'.repeat(40));

    const fb = _aes128CcmEncryptFallbackForTest(k, iv, aad, pt);
    const dec = nodeCrypto.createDecipheriv('aes-128-ccm', k, iv, { authTagLength: 16 });
    dec.setAuthTag(fb.tag);
    dec.setAAD(aad, { plaintextLength: fb.ciphertext.length });
    const out = Buffer.concat([dec.update(fb.ciphertext), dec.final()]);
    expect(out.equals(pt)).toBe(true);
    expect(_aes128CcmDecryptFallbackForTest(k, iv, aad, fb.ciphertext, fb.tag).equals(pt)).toBe(true);
  });

  it('strictly rejects evicted encrypted envelopes instead of downgrading to plaintext', () => {
    const backend = createCryptoBackend();
    const s = backend.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'top-secret',
      senderId: 'a',
      receiverId: 'b',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    backend._evictEnvelopeForTest(s.envelopeId);
    const res = backend.open({ ...s, checkReplay: false });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('KEY_EXPIRED_OR_UNKNOWN');
  });

  it('passes official GB/T 32905 SM3 and GB/T 32907 SM4 test vectors', async () => {
    const sm3Check = await runCryptoEngine({
      algorithm: 'sm4-cbc',
      plaintext: 'abc',
      senderId: 'alice',
      receiverId: 'bob',
      signatureMode: 'sm2-sig',
      hashAlgo: 'sm3',
    });
    expect(sm3Check.digestHex).toBe('66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0');
    expect(sm3Check.decryptedPreview).toBe('abc');
    expect(sm3Check.signatureValid).toBe(true);

    const sm4TestKey = '0123456789abcdeffedcba9876543210';
    const sm4TestPlain = [
      0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef, 0xfe, 0xdc, 0xba, 0x98, 0x76, 0x54, 0x32, 0x10,
    ];
    expect(String(sm4EncryptRawBlock(sm4TestPlain, sm4TestKey)).toLowerCase()).toBe(
      '681edf34d206965e86b3e94f536e4246'
    );
  });

  it('uses genuine RFC 8032 Ed25519 and RFC 8439 ChaCha20-Poly1305 in browser fallback without downgrade', async () => {
    const env = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: 'ed25519-authentic-check',
      senderId: 'web-alice',
      receiverId: 'web-bob',
      signatureMode: 'ed25519',
      hashAlgo: 'sha3-256',
    });
    expect(env.signatureHex.length).toBe(128);
    expect(env.digestHex.length).toBe(64);

    const badRes = await openAndVerifyWireFrame(tamperWireFrame(env, 'forged'), true);
    expect(badRes.ok).toBe(false);
    expect(badRes.signatureValid).toBe(false);

    const goodRes = await openAndVerifyWireFrame(env, true);
    expect(goodRes.ok).toBe(true);
    expect(goodRes.signatureValid).toBe(true);
    expect(goodRes.decryptedText).toBe('ed25519-authentic-check');

    const chacha = await sealWireFrame({
      algorithm: 'chacha20-poly1305',
      plaintext: 'chacha-browser-authentic',
      senderId: 'web-a',
      receiverId: 'web-b',
      signatureMode: 'ed25519',
      hashAlgo: 'blake2b512',
    });
    expect(chacha.actualPrimitive).toContain('ChaCha20-Poly1305');
    expect(chacha.digestHex.length).toBe(128);
    expect((await openAndVerifyWireFrame(chacha, true)).decryptedText).toBe('chacha-browser-authentic');
  });

  it('rejects evicted local browser keys with KEY_EXPIRED_OR_UNKNOWN', async () => {
    const env = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: 'must-not-downgrade',
      senderId: 's',
      receiverId: 'r',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    _evictLocalKeyForTest(env.envelopeId);
    const afterEvict = await openAndVerifyWireFrame(env, false);
    expect(afterEvict.ok).toBe(false);
    expect(afterEvict.error).toContain('KEY_EXPIRED_OR_UNKNOWN');
  });

  it('exports RFC-compliant Libpcap 2.4 (.pcap) binary with valid Ethernet/802.1Q, IPv4/TCP checksums & ARP frame', () => {
    const baseCrypto = {
      backend: 'node-openssl' as const,
      actualPrimitive: 'AES-256-GCM',
      envelopeId: 'env-1',
      algorithm: 'aes-256-gcm' as const,
      keyBits: 256,
      ivHex: '00112233445566778899aabb',
      nonceHex: '00112233445566778899aabb',
      authTagHex: 'ffeeddccbbaa99887766554433221100',
      wrappedKeyHex: '',
      ciphertextHex: 'deadbeefcafe',
      ciphertextBase64: '',
      decryptedPreview: 'secret',
      hashAlgo: 'sha256' as const,
      digestHex: 'aa',
      signatureMode: 'none' as const,
      signatureHex: '',
      signatureValid: true,
      keyExchangeInfo: '',
    };
    const tcpPkt: SimPacket = {
      id: 'p1',
      timestamp: 1700000000500,
      sourceId: 'a',
      targetId: 'b',
      srcIp: '192.168.10.11',
      dstIp: '10.0.20.10',
      srcMac: '02:aa:bb:cc:dd:01',
      dstMac: '02:aa:bb:cc:dd:02',
      srcPort: 54321,
      dstPort: 443,
      medium: 'ethernet',
      protocol: 'HTTPS',
      tcpFlags: 'SYN,ACK',
      seqNum: 1001,
      ackNum: 2002,
      windowSize: 64240,
      vlanTag: 10,
      plaintext: 'hello',
      deliveredText: 'hello',
      crypto: baseCrypto,
      pathNodeIds: ['a', 'b'],
      hopIndex: 0,
      progress: 1,
      status: 'delivered',
      interceptedBy: [],
      attackerReadable: false,
      attackKind: 'none',
      ttl: 63,
      sizeBytes: 120,
    };
    const arpPkt: SimPacket = {
      ...tcpPkt,
      id: 'p2',
      timestamp: 1700000000100,
      protocol: 'ARP',
      vlanTag: undefined,
      crypto: { ...baseCrypto, algorithm: 'none', ciphertextHex: '' },
    };

    const pcap = exportPacketsToPcap([tcpPkt, arpPkt]);
    const dv = new DataView(pcap.buffer, pcap.byteOffset, pcap.byteLength);
    expect(dv.getUint32(0, true)).toBe(0xa1b2c3d4);
    expect(dv.getUint16(4, true)).toBe(2);
    expect(dv.getUint16(6, true)).toBe(4);
    expect(dv.getUint32(20, true)).toBe(1);

    const rec1Len = dv.getUint32(24 + 8, true);
    expect(rec1Len).toBe(42);
    expect(dv.getUint16(24 + 16 + 12, false)).toBe(0x0806);
    // RFC 826 ARP Request: broadcast Ethernet dst + zeroed target MAC
    const arpFrame = pcap.subarray(24 + 16, 24 + 16 + rec1Len);
    expect(Array.from(arpFrame.subarray(0, 6))).toEqual([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    expect(Array.from(arpFrame.subarray(14 + 18, 14 + 24))).toEqual([0, 0, 0, 0, 0, 0]);

    const rec2Off = 24 + 16 + rec1Len;
    const rec2Len = dv.getUint32(rec2Off + 8, true);
    // 18B Eth+802.1Q + 20B IPv4 + 20B TCP + 5B TLS App Data header + 34B wire cipher (12 IV + 6 CT + 16 Tag)
    expect(rec2Len).toBe(18 + 20 + 20 + 5 + 34);
    const frame2 = pcap.subarray(rec2Off + 16, rec2Off + 16 + rec2Len);
    expect(((frame2[12] ?? 0) << 8) | (frame2[13] ?? 0)).toBe(0x8100);
    expect((((frame2[14] ?? 0) & 0x0f) << 8) | (frame2[15] ?? 0)).toBe(10);
    expect(((frame2[16] ?? 0) << 8) | (frame2[17] ?? 0)).toBe(0x0800);
    expect(internetChecksum(frame2.subarray(18, 38))).toBe(0);
    expect(frame2.subarray(38, 58)[13]).toBe(0x12);
    // RFC 8446 TLS Application Data record header: 0x17 0x03 0x03 + uint16(34)
    expect(Array.from(frame2.subarray(58, 63))).toEqual([0x17, 0x03, 0x03, 0x00, 34]);
  });

  it('emits Wireshark-valid RFC 2328 OSPFv2 Hello, RFC 1035 DNS, RFC 792 ICMP Time Exceeded, and PAT ports', () => {
    const emptyCrypto = {
      backend: 'webcrypto-ts' as const,
      actualPrimitive: 'Plaintext',
      envelopeId: 'e-ospf',
      algorithm: 'none' as const,
      keyBits: 0,
      ivHex: '',
      nonceHex: '',
      authTagHex: '',
      wrappedKeyHex: '',
      ciphertextHex: '',
      ciphertextBase64: '',
      decryptedPreview: '',
      hashAlgo: 'sha256' as const,
      digestHex: '',
      signatureMode: 'none' as const,
      signatureHex: '',
      signatureValid: true,
      keyExchangeInfo: '',
    };
    const longOspfPayload = 'OSPFv2 Hello';
    const ospfPkt: SimPacket = {
      id: 'p-ospf',
      timestamp: 1700000001000,
      sourceId: 'r1',
      targetId: 'r2',
      srcIp: '10.0.0.1',
      dstIp: '10.0.0.2',
      srcMac: '02:00:00:00:00:01',
      dstMac: '02:00:00:00:00:02',
      srcPort: 0,
      dstPort: 89,
      medium: 'fiber_wan',
      protocol: 'OSPF',
      plaintext: longOspfPayload,
      deliveredText: longOspfPayload,
      crypto: emptyCrypto,
      pathNodeIds: ['r1', 'r2'],
      hopIndex: 0,
      progress: 1,
      status: 'delivered',
      interceptedBy: [],
      attackerReadable: false,
      attackKind: 'none',
      ttl: 64,
      sizeBytes: 128,
    };
    const natTcpPkt: SimPacket = {
      ...ospfPkt,
      id: 'p-nat-tcp',
      timestamp: 1700000002000,
      protocol: 'HTTP',
      srcIp: '192.168.10.11',
      srcPort: 41234,
      dstIp: '93.184.216.34',
      dstPort: 80,
      natTranslatedIp: '203.0.113.1:50123',
      plaintext: 'GET / HTTP/1.1',
    };
    const natUdpPkt: SimPacket = {
      ...natTcpPkt,
      id: 'p-nat-udp',
      timestamp: 1700000003000,
      protocol: 'DNS',
      dstPort: 53,
      natTranslatedIp: '203.0.113.1:50456',
      plaintext: 'DNS Query A api.corp.internal',
    };

    const pcap = exportPacketsToPcap([ospfPkt, natTcpPkt, natUdpPkt]);
    const dv = new DataView(pcap.buffer, pcap.byteOffset, pcap.byteLength);

    const len1 = dv.getUint32(24 + 8, true);
    const ospfL4 = pcap.subarray(24 + 16, 24 + 16 + len1).subarray(14 + 20);
    expect(ospfL4.length).toBe(44);
    expect(ospfL4[0]).toBe(2); // OSPFv2
    expect(ospfL4[1]).toBe(1); // Type 1 Hello
    expect(((ospfL4[2] ?? 0) << 8) | (ospfL4[3] ?? 0)).toBe(44);
    expect(Array.from(ospfL4.subarray(24, 28))).toEqual([255, 255, 255, 0]);
    expect(((ospfL4[28] ?? 0) << 8) | (ospfL4[29] ?? 0)).toBe(10); // HelloInterval
    expect(internetChecksum(ospfL4)).toBe(0);

    const off2 = 24 + 16 + len1;
    const len2 = dv.getUint32(off2 + 8, true);
    const f2 = pcap.subarray(off2 + 16, off2 + 16 + len2);
    expect([f2[14 + 12], f2[14 + 13], f2[14 + 14], f2[14 + 15]]).toEqual([203, 0, 113, 1]);
    expect(((f2[14 + 20] ?? 0) << 8) | (f2[14 + 21] ?? 0)).toBe(50123);

    const off3 = off2 + 16 + len2;
    const len3 = dv.getUint32(off3 + 8, true);
    const f3 = pcap.subarray(off3 + 16, off3 + 16 + len3);
    expect(((f3[14 + 20] ?? 0) << 8) | (f3[14 + 21] ?? 0)).toBe(50456);
    // RFC 1035 DNS Query inside UDP payload: QDCOUNT=1, label "api" starts with length 3
    const dnsBytes = f3.subarray(14 + 20 + 8);
    expect(((dnsBytes[4] ?? 0) << 8) | (dnsBytes[5] ?? 0)).toBe(1);
    expect(dnsBytes[12]).toBe(3); // "api" length
    expect(String.fromCharCode(dnsBytes[13] ?? 0, dnsBytes[14] ?? 0, dnsBytes[15] ?? 0)).toBe('api');

    // RFC 1035 DNS Answer RR for DNS reply
    const dnsReplyFrame = buildPacketWireFrame(
      { ...natUdpPkt, isReply: true, plaintext: 'DNS Response api.corp.internal -> 10.0.20.10' },
      1
    );
    const dnsReply = dnsReplyFrame.subarray(14 + 20 + 8);
    expect(((dnsReply[6] ?? 0) << 8) | (dnsReply[7] ?? 0)).toBe(1); // ANCOUNT=1
    expect(Array.from(dnsReply.subarray(dnsReply.length - 4))).toEqual([10, 0, 20, 10]);

    // RFC 792 ICMP Type 11 (Time Exceeded) embedding 20B IPv4 + 8B L4
    const icmpTtlFrame = buildPacketWireFrame(
      {
        ...ospfPkt,
        protocol: 'ICMP',
        phaseLabel: 'ICMP TTL=0',
        blockReason: 'TTL_EXCEEDED: loop',
      },
      2
    );
    const icmpL4 = icmpTtlFrame.subarray(14 + 20);
    expect(icmpL4.length).toBe(36);
    expect(icmpL4[0]).toBe(11);
    expect(icmpL4[1]).toBe(0);
    expect(internetChecksum(icmpL4)).toBe(0);
    expect(internetChecksum(icmpL4.subarray(8, 28))).toBe(0);
  });

  it('reports AEAD_AUTH_FAILED (not SIGNATURE_INVALID: NONE) on IV/tag tamper and stays honest on Web fallbacks & bounded LRU', async () => {
    const backend = createCryptoBackend();
    const nativeSealed = backend.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'iv-tamper-native',
      senderId: 'alice',
      receiverId: 'bob',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const nativeTampered = backend.open({
      ...nativeSealed,
      authTagHex: '00'.repeat(16),
      checkReplay: false,
    });
    expect(nativeTampered.ok).toBe(false);
    expect(nativeTampered.error).toContain('AEAD_AUTH_FAILED');
    expect(nativeTampered.error).not.toContain('SIGNATURE_INVALID: NONE');

    const webSealed = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: 'iv-tamper-web',
      senderId: 'web-a',
      receiverId: 'web-b',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const webTampered = await openAndVerifyWireFrame(
      { ...webSealed, authTagHex: '00'.repeat(16) },
      false
    );
    expect(webTampered.ok).toBe(false);
    expect(webTampered.error).toContain('AEAD_AUTH_FAILED');
    expect(webTampered.error).not.toContain('SIGNATURE_INVALID: NONE');

    const ccmWeb = await sealWireFrame({
      algorithm: 'zigbee-ccm',
      plaintext: 'sensor-reading',
      senderId: 'iot-1',
      receiverId: 'hub-1',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect(ccmWeb.actualPrimitive).toContain('AES-128-GCM');
    expect(ccmWeb.actualPrimitive).toContain('Web Fallback');

    const wgWeb = await sealWireFrame({
      algorithm: 'wireguard-noise',
      plaintext: 'tunnel-ping',
      senderId: 'gw-1',
      receiverId: 'gw-2',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect(wgWeb.actualPrimitive).toContain('Ephemeral X25519');

    for (let i = 0; i < 290; i++) {
      getEd25519KeyPair(`lru-host-${i}`);
      await getWebKeys(`lru-host-${i}`);
      recordLocalSeenNonce(`lru-host-${i}`, `nonce-${i}`);
    }
    const sizes = _getLocalCacheSizesForTest();
    expect(sizes.ed25519Keys).toBeLessThanOrEqual(256);
    expect(sizes.webKeys).toBeLessThanOrEqual(256);
    expect(sizes.nonceHosts).toBeLessThanOrEqual(256);
  });

  it('exports RFC 8200 IPv6 (EtherType 0x86DD) TCP & ICMPv6 frames in Libpcap 2.4', () => {
    const baseCrypto = {
      backend: 'node-openssl' as const,
      actualPrimitive: 'Plaintext (None)',
      envelopeId: 'env-v6',
      algorithm: 'none' as const,
      keyBits: 0,
      ivHex: '',
      nonceHex: '',
      authTagHex: '',
      wrappedKeyHex: '',
      ciphertextHex: '',
      ciphertextBase64: '',
      decryptedPreview: 'ipv6-hello',
      hashAlgo: 'sha256' as const,
      digestHex: 'aa',
      signatureMode: 'none' as const,
      signatureHex: '',
      signatureValid: true,
      keyExchangeInfo: '',
    };
    const v6Tcp: SimPacket = {
      id: 'p-v6-tcp',
      timestamp: 1700000000000,
      sourceId: 'a',
      targetId: 'b',
      srcIp: '2001:db8:10::1',
      dstIp: '2001:db8:20::2',
      srcMac: '02:aa:bb:cc:dd:01',
      dstMac: '02:aa:bb:cc:dd:02',
      srcPort: 50000,
      dstPort: 443,
      medium: 'fiber_wan',
      protocol: 'HTTPS',
      tcpFlags: 'PSH,ACK',
      plaintext: 'ipv6-hello',
      deliveredText: 'ipv6-hello',
      crypto: baseCrypto,
      pathNodeIds: ['a', 'b'],
      hopIndex: 0,
      progress: 1,
      status: 'delivered',
      interceptedBy: [],
      attackerReadable: false,
      attackKind: 'none',
      ttl: 64,
      sizeBytes: 0,
    };
    const frame = buildPacketWireFrame(v6Tcp, 0);
    const dv = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    expect(dv.getUint16(12, false)).toBe(0x86dd); // Ethernet II IPv6
    expect(frame[14]! >> 4).toBe(6); // IPv6 Version = 6
    expect(frame[14 + 6]).toBe(6); // Next Header = TCP (6)
    expect(dv.getUint16(14 + 40, false)).toBe(50000); // TCP srcPort
    expect(dv.getUint16(14 + 40 + 2, false)).toBe(443); // TCP dstPort

    const v6Icmp = buildPacketWireFrame({ ...v6Tcp, protocol: 'ICMP', isReply: false }, 1);
    expect(v6Icmp[14 + 6]).toBe(58); // Next Header = ICMPv6 (58)
    expect(v6Icmp[14 + 40]).toBe(128); // ICMPv6 Echo Request
  });

  it('enforces maxDownloadBytes cap in enterprise updater', async () => {
    const { createEnterpriseUpdater } = req('../../electron/updater.cjs');
    const updater = createEnterpriseUpdater({
      configDir: '.',
      currentVersion: '1.0.0',
      maxDownloadBytes: 16,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: (async function* () {
          yield Buffer.alloc(10, 0x41);
          yield Buffer.alloc(10, 0x42);
        })(),
      }),
    });
    await expect(
      updater.downloadAndVerifyUpdate('https://updates.example.com/app.exe', 'a'.repeat(64))
    ).rejects.toThrow('UPDATE_PACKAGE_TOO_LARGE');
  });
});
