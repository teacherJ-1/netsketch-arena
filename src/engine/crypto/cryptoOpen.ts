import { sm2, sm3, sm4 } from 'sm-crypto';
import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  bytesToBase64,
  bytesToHex,
  buildWireSignaturePayload,
  constantTimeEqualHex,
  getLocalNonceWindow,
  getSm2KeyPair,
  getWebKeys,
  getX25519KeyPair,
  hexToBytes,
  LocalKeyRecord,
  lruGetLocalKey,
  OpenVerifyOutcome,
  recordLocalSeenNonce,
  requiresElectronSm2Sig,
  SealedWireEnvelope,
  td,
  te,
  toArrayBuf,
  verifyWireDecoupled,
} from './cryptoPrimitives';

/** Stage 2 (on-wire MITM tampering): flips real wire bytes in transit. */
export function tamperWireFrame(envelope: SealedWireEnvelope, forgedPayload: string): SealedWireEnvelope {
  if (envelope.algorithm === 'none') {
    const forgedBytes = te.encode(forgedPayload);
    return {
      ...envelope,
      ciphertextHex: bytesToHex(forgedBytes),
      ciphertextBase64: bytesToBase64(forgedBytes),
    };
  }
  const buf = hexToBytes(envelope.ciphertextHex);
  if (buf.length > 0) {
    const idx = envelope.algorithm === 'sm2-ecc' ? buf.length - 1 : Math.floor(buf.length / 2);
    buf[idx] = (buf[idx] ?? 0) ^ 0xff;
    return {
      ...envelope,
      ciphertextHex: bytesToHex(buf),
      ciphertextBase64: bytesToBase64(buf),
    };
  }
  const tagBuf = hexToBytes(envelope.authTagHex);
  if (tagBuf.length > 0) {
    tagBuf[0] = (tagBuf[0] ?? 0) ^ 0xff;
    return { ...envelope, authTagHex: bytesToHex(tagBuf) };
  }
  const ivBuf = hexToBytes(envelope.ivHex);
  if (ivBuf.length > 0) {
    ivBuf[0] = (ivBuf[0] ?? 0) ^ 0xff;
    return { ...envelope, ivHex: bytesToHex(ivBuf) };
  }
  return envelope;
}

/**
 * Stage 3 (receiver): enforces key presence (never downgrading evicted keys to plaintext),
 * bounded LRU nonce replay detection, decoupled signature verification, and decryption.
 */
export async function openAndVerifyWireFrame(
  envelope: SealedWireEnvelope,
  checkReplay = true
): Promise<OpenVerifyOutcome> {
  let wireBuf: Uint8Array<ArrayBuffer>;
  try {
    wireBuf = hexToBytes(envelope.ciphertextHex);
  } catch {
    return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'INVALID_WIRE_HEX' };
  }

  if (
    envelope.backend === 'node-openssl' &&
    typeof window !== 'undefined' &&
    window.netSketchBridge?.openCrypto
  ) {
    if (requiresElectronSm2Sig(envelope.envelopeId) && envelope.signatureMode !== 'sm2-sig') {
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: 'SIGNATURE_INVALID: SM2 signature mode was stripped in transit',
      };
    }
    if (envelope.signatureMode === 'sm2-sig') {
      const okSm2 = await verifyWireDecoupled(
        envelope.ciphertextHex,
        wireBuf,
        envelope.senderId,
        envelope.receiverId,
        'sm2-sig',
        envelope.signatureHex, buildWireSignaturePayload(envelope, wireBuf)
      );
      if (!okSm2) {
        return {
          ok: false,
          replayRejected: false,
          signatureValid: false,
          decryptedText: '',
          error: 'SIGNATURE_INVALID: SM2+SM3 signature verification failed; packet bytes tampered',
        };
      }
    }
    return window.netSketchBridge.openCrypto({
      envelopeId: envelope.envelopeId,
      algorithm: envelope.algorithm,
      senderId: envelope.senderId,
      receiverId: envelope.receiverId,
      ciphertextHex: envelope.ciphertextHex,
      ivHex: envelope.ivHex,
      nonceHex: envelope.nonceHex,
      authTagHex: envelope.authTagHex,
      wrappedKeyHex: envelope.wrappedKeyHex,
      signatureMode: envelope.signatureMode === 'sm2-sig' ? 'none' : envelope.signatureMode,
      signatureHex: envelope.signatureMode === 'sm2-sig' ? '' : envelope.signatureHex,
      checkReplay,
    });
  }

  const isStrictHex = (s: string) => s.length === 0 || (s.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(s));
  if (
    !isStrictHex(envelope.ciphertextHex) ||
    !isStrictHex(envelope.ivHex) ||
    !isStrictHex(envelope.authTagHex) ||
    !isStrictHex(envelope.wrappedKeyHex)
  ) {
    return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'INVALID_WIRE_HEX' };
  }
  const meta = lruGetLocalKey(envelope.envelopeId);
  if (!meta) {
    return {
      ok: false,
      replayRejected: false,
      signatureValid: false,
      decryptedText: '',
      error: 'KEY_EXPIRED_OR_UNKNOWN: Local session key expired or unknown envelope; rejected',
    };
  }
  const effectiveMeta: LocalKeyRecord = meta;

  const replayKey = effectiveMeta.mode === 'sm2-ecc' ? (envelope.nonceHex || '').toLowerCase() : (envelope.ivHex || '').toLowerCase();
  if (checkReplay && effectiveMeta.usesNonceReplay && !replayKey) {
    return { ok: false, replayRejected: true, signatureValid: false, decryptedText: '', error: 'REPLAY_KEY_MISSING' };
  }
  if (checkReplay && effectiveMeta.usesNonceReplay && replayKey) {
    const win = getLocalNonceWindow(envelope.receiverId);
    if (win.has(replayKey)) {
      return {
        ok: false,
        replayRejected: true,
        signatureValid: false,
        decryptedText: '',
        error: `REPLAY_REJECTED: Duplicate nonce detected in receiver sliding window (${replayKey.slice(0, 12)}…)`,
      };
    }
  }

  const sigVerified = await verifyWireDecoupled(
    envelope.ciphertextHex,
    wireBuf,
    envelope.senderId,
    envelope.receiverId,
    envelope.signatureMode,
    envelope.signatureHex,
    buildWireSignaturePayload(envelope, wireBuf)
  );
  if (!sigVerified) {
    return {
      ok: false,
      replayRejected: false,
      signatureValid: false,
      decryptedText: '',
      error: `SIGNATURE_INVALID: ${envelope.signatureMode.toUpperCase()} receiver verification failed`,
    };
  }

  // Do NOT include authTagHex here so AEAD / constantTimeEqualHex MAC checks always run authentically.
  const binding = JSON.stringify([
    envelope.algorithm,
    envelope.senderId,
    envelope.receiverId,
    envelope.signatureMode,
    envelope.ivHex,
    envelope.nonceHex,
    envelope.wrappedKeyHex,
  ]);
  if (meta && meta.binding !== binding) {
    const isSigned = envelope.signatureMode !== 'none';
    const errMsg = isSigned
      ? `SIGNATURE_INVALID: ${envelope.signatureMode.toUpperCase()} envelope metadata binding mismatch`
      : effectiveMeta.mode === 'none'
        ? 'ENVELOPE_TAMPERED: Plaintext envelope metadata tampered in transit'
        : 'AEAD_AUTH_FAILED: Envelope IV/nonce/authTag or header metadata tampered in transit';
    return {
      ok: false,
      replayRejected: false,
      signatureValid: false,
      decryptedText: '',
      error: errMsg,
    };
  }

  try {
    let decryptedText = '';
    if (effectiveMeta.mode === 'none') {
      decryptedText = td.decode(wireBuf);
    } else if (effectiveMeta.mode === 'sm4-cbc' && effectiveMeta.sm4KeyHex) {
      if (effectiveMeta.smMacKeyHex) {
        const expectedMac = sm3(`${envelope.ivHex}:${envelope.ciphertextHex}`, { mode: 'hmac', key: effectiveMeta.smMacKeyHex });
        if (!constantTimeEqualHex(expectedMac, envelope.authTagHex)) {
          throw new Error('SM4-CBC Encrypt-then-MAC HMAC-SM3 verification failed');
        }
      }
      decryptedText = sm4.decrypt(envelope.ciphertextHex, effectiveMeta.sm4KeyHex, {
        mode: 'cbc',
        iv: envelope.ivHex,
      });
      if (typeof decryptedText !== 'string') throw new Error('SM4 plaintext is invalid');
    } else if (effectiveMeta.mode === 'sm2-ecc') {
      const recvKp = getSm2KeyPair(envelope.receiverId);
      const c3Tag = envelope.ciphertextHex.slice(128, 192);
      if (c3Tag.length !== 64 || envelope.authTagHex.length !== 64 || !constantTimeEqualHex(c3Tag, envelope.authTagHex)) {
        throw new Error('SM2 C3 authentication tag mismatch');
      }
      decryptedText = sm2.doDecrypt(envelope.ciphertextHex, recvKp.privateKey, 1);
      // sm-crypto returns empty string "" instead of throwing when C3 verification fails on tampered ciphertext.
      if (typeof decryptedText !== 'string' || (effectiveMeta.plaintextNonEmpty && decryptedText.length === 0)) {
        throw new Error('SM2 C1C3C2 integrity verification failed');
      }
    } else if (
      (effectiveMeta.mode === 'x25519-aes-gcm' || effectiveMeta.mode === 'x25519-chacha20') &&
      effectiveMeta.ephPubKey &&
      effectiveMeta.hkdfSalt &&
      effectiveMeta.algorithm
    ) {
      const recvKp = getX25519KeyPair(effectiveMeta.receiverId || envelope.receiverId);
      const shared = x25519.getSharedSecret(recvKp.secretKey, effectiveMeta.ephPubKey);
      const derivedKey = hkdf(sha256, shared, effectiveMeta.hkdfSalt, te.encode(effectiveMeta.algorithm), 32);
      const tag = hexToBytes(envelope.authTagHex);
      if (tag.length !== 16) throw new Error('Invalid AEAD authTag length');
      const full = new Uint8Array(wireBuf.length + tag.length);
      full.set(wireBuf, 0);
      full.set(tag, wireBuf.length);
      if (effectiveMeta.mode === 'x25519-chacha20') {
        decryptedText = td.decode(chacha20poly1305(derivedKey, hexToBytes(envelope.ivHex)).decrypt(full));
      } else {
        const aesKey = await globalThis.crypto.subtle.importKey('raw', toArrayBuf(derivedKey), { name: 'AES-GCM' }, false, ['decrypt']);
        const plainBuf = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(envelope.ivHex) }, aesKey, full);
        decryptedText = td.decode(plainBuf);
      }
    } else if (effectiveMeta.mode === 'rsa-hybrid') {
      const recv = await getWebKeys(envelope.receiverId);
      const rawDek = await globalThis.crypto.subtle.decrypt(
        { name: 'RSA-OAEP' },
        recv.rsa!.privateKey,
        hexToBytes(envelope.wrappedKeyHex)
      );
      const aesDek = await globalThis.crypto.subtle.importKey('raw', rawDek, { name: 'AES-GCM' }, false, [
        'decrypt',
      ]);
      const ct = hexToBytes(envelope.ciphertextHex);
      const tag = hexToBytes(envelope.authTagHex);
      if (tag.length !== 16) throw new Error('Invalid RSA-Hybrid AES-GCM authTag length');
      const full = new Uint8Array(ct.length + tag.length);
      full.set(ct, 0);
      full.set(tag, ct.length);
      const plainBuf = await globalThis.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: hexToBytes(envelope.ivHex) },
        aesDek,
        full
      );
      decryptedText = td.decode(plainBuf);
    } else if (
      (effectiveMeta.mode === 'aes-cbc-hmac' || effectiveMeta.mode === 'aes-ctr-hmac') &&
      effectiveMeta.aesKey &&
      effectiveMeta.macKey
    ) {
      const iv = hexToBytes(envelope.ivHex);
      const combined = new Uint8Array(iv.length + wireBuf.length);
      combined.set(iv, 0);
      combined.set(wireBuf, iv.length);
      const macCheck = new Uint8Array(
        await globalThis.crypto.subtle.sign('HMAC', effectiveMeta.macKey, combined)
      );
      if (!constantTimeEqualHex(bytesToHex(macCheck), envelope.authTagHex)) {
        throw new Error('Encrypt-then-MAC HMAC-SHA256 verification failed');
      }
      const plainBuf =
        effectiveMeta.mode === 'aes-ctr-hmac'
          ? await globalThis.crypto.subtle.decrypt(
              { name: 'AES-CTR', counter: iv, length: 64 },
              effectiveMeta.aesKey,
              wireBuf
            )
          : await globalThis.crypto.subtle.decrypt({ name: 'AES-CBC', iv }, effectiveMeta.aesKey, wireBuf);
      decryptedText = td.decode(plainBuf);
    } else if (effectiveMeta.mode === 'chacha20-poly1305' && effectiveMeta.rawKey) {
      const tag = hexToBytes(envelope.authTagHex);
      if (tag.length !== 16) throw new Error('Invalid ChaCha20-Poly1305 authTag length');
      const full = new Uint8Array(wireBuf.length + tag.length);
      full.set(wireBuf, 0);
      full.set(tag, wireBuf.length);
      const plain = chacha20poly1305(effectiveMeta.rawKey, hexToBytes(envelope.ivHex)).decrypt(full);
      decryptedText = td.decode(plain);
    } else if (effectiveMeta.mode === 'aes-gcm' && effectiveMeta.aesKey) {
      const ct = hexToBytes(envelope.ciphertextHex);
      const tag = hexToBytes(envelope.authTagHex);
      if (tag.length !== 16) throw new Error('Invalid AES-GCM authTag length');
      const full = new Uint8Array(ct.length + tag.length);
      full.set(ct, 0);
      full.set(tag, ct.length);
      const plainBuf = await globalThis.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: hexToBytes(envelope.ivHex) },
        effectiveMeta.aesKey,
        full
      );
      decryptedText = td.decode(plainBuf);
    }

    if (effectiveMeta.usesNonceReplay && replayKey) {
      recordLocalSeenNonce(envelope.receiverId, replayKey);
    }

    return { ok: true, replayRejected: false, signatureValid: true, decryptedText, error: '' };
  } catch (err) {
    return {
      ok: false,
      replayRejected: false,
      signatureValid: false,
      decryptedText: '',
      error: `AEAD_AUTH_FAILED: Receiver decryption or authentication check failed (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

export function sm4EncryptRawBlock(plainBytes: number[], keyHex: string): string {
  return sm4.encrypt(plainBytes, keyHex, { padding: 'none' });
}
