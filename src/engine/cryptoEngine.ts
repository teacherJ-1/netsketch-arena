import { sm2, sm3, sm4 } from 'sm-crypto';
import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { CryptoAlgorithm, CryptoResult, HashAlgo, SignatureMode } from './types';
import { CRYPTO_CATALOG } from './catalog';
import {
  bytesToBase64,
  bytesToHex,
  buildWireSignaturePayload,
  computeHashDecoupled,
  getSm2KeyPair,
  getWebKeys,
  getX25519KeyPair,
  hexToBytes,
  lruSetLocalKey,
  randomBytes,
  recordElectronSm2SigEnvelope,
  SealedWireEnvelope,
  signWireDecoupled,
  te,
  toArrayBuf,
} from './crypto/cryptoPrimitives';
import { openAndVerifyWireFrame } from './crypto/cryptoOpen';

export type { OpenVerifyOutcome, SealedWireEnvelope } from './crypto/cryptoPrimitives';
export { _evictLocalKeyForTest, _getLocalCacheSizesForTest } from './crypto/cryptoPrimitives';
export { openAndVerifyWireFrame, sm4EncryptRawBlock, tamperWireFrame } from './crypto/cryptoOpen';

/**
 * Stage 1 (sender): routes cipher, hash, and signature independently so mixing GB/T
 * SM3 or SM2-sig with OpenSSL ciphers never triggers whole-request fallback.
 */
export async function sealWireFrame(req: {
  algorithm: CryptoAlgorithm;
  plaintext: string;
  senderId: string;
  receiverId: string;
  signatureMode: SignatureMode;
  hashAlgo: HashAlgo;
}): Promise<SealedWireEnvelope> {
  const { algorithm, plaintext, senderId, receiverId, signatureMode, hashAlgo } = req;
  const data = toArrayBuf(te.encode(plaintext));
  if (!Object.hasOwn(CRYPTO_CATALOG, algorithm)) throw new Error('UNSUPPORTED_ALGORITHM');
  const isSmCipher = algorithm === 'sm4-cbc' || algorithm === 'sm2-ecc';

  if (!isSmCipher && typeof window !== 'undefined' && window.netSketchBridge?.sealCrypto) {
    const sealed = await window.netSketchBridge.sealCrypto({
      algorithm,
      plaintext,
      senderId,
      receiverId,
      signatureMode: signatureMode === 'sm2-sig' ? 'none' : signatureMode,
      hashAlgo: hashAlgo === 'sm3' ? 'sha256' : hashAlgo,
    });
    const finalDigest = hashAlgo === 'sm3' ? sm3(plaintext) : sealed.digestHex;
    const finalSig =
      signatureMode === 'sm2-sig'
        ? await signWireDecoupled(
            sealed.ciphertextHex,
            hexToBytes(sealed.ciphertextHex),
            senderId,
            receiverId,
            'sm2-sig', buildWireSignaturePayload({ ...sealed, senderId, receiverId, algorithm }, hexToBytes(sealed.ciphertextHex))
          )
        : sealed.signatureHex;
    if (signatureMode === 'sm2-sig') {
      recordElectronSm2SigEnvelope(sealed.envelopeId);
    }
    return {
      ...sealed,
      senderId,
      receiverId,
      hashAlgo,
      digestHex: finalDigest,
      signatureMode,
      signatureHex: finalSig,
    };
  }

  const digestHex = await computeHashDecoupled(plaintext, data, hashAlgo);
  const envPrefix = algorithm === 'none' ? 'loc-clr' : 'loc-enc';
  const envelopeId = `${envPrefix}-${Date.now()}-${bytesToHex(randomBytes(5))}`;
  const meta = CRYPTO_CATALOG[algorithm];

  let backend: CryptoResult['backend'] = 'webcrypto-ts';
  let actualPrimitive = 'Plaintext (None)';
  let wireCipherBytes: Uint8Array<ArrayBuffer> = data;
  let ciphertextHex = bytesToHex(data);
  let ivHex = '';
  let nonceHex = '';
  let authTagHex = '';
  let wrappedKeyHex = '';
  let keyExchangeInfo = '';

  const makeBinding = () =>
    JSON.stringify([algorithm, senderId, receiverId, signatureMode, ivHex, nonceHex, wrappedKeyHex]);

  if (algorithm === 'sm4-cbc') {
    backend = 'sm-crypto-gb';
    actualPrimitive = 'GB/T 32907 SM4-CBC (128-bit) + EtM SM3 MAC';
    const keyHex = bytesToHex(randomBytes(16));
    const smMacKeyHex = bytesToHex(randomBytes(32));
    ivHex = bytesToHex(randomBytes(16));
    ciphertextHex = sm4.encrypt(plaintext, keyHex, { mode: 'cbc', iv: ivHex });
    wireCipherBytes = hexToBytes(ciphertextHex);
    authTagHex = sm3(`${ivHex}:${ciphertextHex}`, { mode: 'hmac', key: smMacKeyHex });
    keyExchangeInfo = 'GB/T 32907 SM4-CBC-128 + EtM HMAC-SM3';
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'sm4-cbc', sm4KeyHex: keyHex, smMacKeyHex, usesNonceReplay: true });
  } else if (algorithm === 'sm2-ecc') {
    backend = 'sm-crypto-gb';
    actualPrimitive = 'GB/T 32918 SM2 256-bit ECC (C1C3C2 + Nonce)';
    const recvKp = getSm2KeyPair(receiverId);
    nonceHex = bytesToHex(randomBytes(12));
    ciphertextHex = sm2.doEncrypt(plaintext, recvKp.publicKey, 1);
    wireCipherBytes = hexToBytes(ciphertextHex);
    authTagHex = ciphertextHex.slice(128, 192);
    keyExchangeInfo = `SM2 Pub: ${recvKp.publicKey.slice(0, 14)}…`;
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'sm2-ecc', receiverId, plaintextNonEmpty: plaintext.length > 0, usesNonceReplay: true });
  } else if (algorithm === 'rsa-2048-oaep') {
    const recv = await getWebKeys(receiverId);
    if (!recv.rsa) {
      recv.rsa = await globalThis.crypto.subtle.generateKey(
        { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
        false,
        ['encrypt', 'decrypt']
      );
    }
    const rawDek = randomBytes(32);
    const wrappedBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'RSA-OAEP' },
      recv.rsa.publicKey,
      rawDek
    );
    const aesDek = await globalThis.crypto.subtle.importKey('raw', rawDek, { name: 'AES-GCM' }, false, [
      'encrypt',
    ]);
    const iv = randomBytes(12);
    const encFull = new Uint8Array(
      await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesDek, data)
    );
    wireCipherBytes = toArrayBuf(encFull.subarray(0, encFull.length - 16));
    ciphertextHex = bytesToHex(wireCipherBytes);
    authTagHex = bytesToHex(encFull.subarray(encFull.length - 16));
    ivHex = bytesToHex(iv);
    nonceHex = ivHex;
    wrappedKeyHex = bytesToHex(new Uint8Array(wrappedBuf));
    actualPrimitive = 'WebCrypto RSA-2048-OAEP KeyWrap + AES-256-GCM Envelope';
    keyExchangeInfo = 'RSA-2048-OAEP Hybrid Envelope';
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'rsa-hybrid', receiverId, usesNonceReplay: true });
  } else if (algorithm === '5g-nea2') {
    const aesKey = await globalThis.crypto.subtle.generateKey({ name: 'AES-CTR', length: 128 }, false, [
      'encrypt',
      'decrypt',
    ]);
    const macKey = await globalThis.crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ]);
    const iv = randomBytes(16);
    const encBuf = new Uint8Array(
      await globalThis.crypto.subtle.encrypt({ name: 'AES-CTR', counter: iv, length: 64 }, aesKey, data)
    );
    wireCipherBytes = toArrayBuf(encBuf);
    ciphertextHex = bytesToHex(wireCipherBytes);
    const combined = new Uint8Array(iv.length + wireCipherBytes.length);
    combined.set(iv, 0);
    combined.set(wireCipherBytes, iv.length);
    const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', macKey, combined));
    ivHex = bytesToHex(iv);
    nonceHex = ivHex;
    authTagHex = bytesToHex(mac);
    actualPrimitive = 'WebCrypto AES-128-CTR (NEA2) + HMAC-SHA256';
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'aes-ctr-hmac', aesKey, macKey, usesNonceReplay: true });
  } else if (algorithm === 'aes-128-cbc-hmac') {
    const aesKey = await globalThis.crypto.subtle.generateKey({ name: 'AES-CBC', length: 128 }, false, [
      'encrypt',
      'decrypt',
    ]);
    const macKey = await globalThis.crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ]);
    const iv = randomBytes(16);
    const encBuf = new Uint8Array(
      await globalThis.crypto.subtle.encrypt({ name: 'AES-CBC', iv }, aesKey, data)
    );
    wireCipherBytes = toArrayBuf(encBuf);
    ciphertextHex = bytesToHex(wireCipherBytes);
    const combined = new Uint8Array(iv.length + wireCipherBytes.length);
    combined.set(iv, 0);
    combined.set(wireCipherBytes, iv.length);
    const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', macKey, combined));
    ivHex = bytesToHex(iv);
    authTagHex = bytesToHex(mac);
    actualPrimitive = 'WebCrypto AES-128-CBC + Encrypt-then-MAC HMAC-SHA256';
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'aes-cbc-hmac', aesKey, macKey, usesNonceReplay: true });
  } else if (
    algorithm === 'x25519-aes-256-gcm' ||
    algorithm === 'tls13-aes-256-gcm' ||
    algorithm === 'tls13-chacha20' ||
    algorithm === 'wireguard-noise'
  ) {
    // Real ephemeral X25519 ECDH (PFS) + HKDF-SHA256 in browser via @noble/curves & @noble/hashes.
    const eph = x25519.keygen();
    const recvKp = getX25519KeyPair(receiverId);
    const shared = x25519.getSharedSecret(eph.secretKey, recvKp.publicKey);
    const salt = randomBytes(16);
    const derivedKey = hkdf(sha256, shared, salt, te.encode(algorithm), 32);
    const nonce = randomBytes(12);
    const useChaCha = algorithm === 'tls13-chacha20' || algorithm === 'wireguard-noise';
    if (useChaCha) {
      const full = chacha20poly1305(derivedKey, nonce).encrypt(data);
      wireCipherBytes = toArrayBuf(full.subarray(0, full.length - 16));
      authTagHex = bytesToHex(full.subarray(full.length - 16));
    } else {
      const aesKey = await globalThis.crypto.subtle.importKey('raw', toArrayBuf(derivedKey), { name: 'AES-GCM' }, false, ['encrypt']);
      const full = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, data));
      wireCipherBytes = toArrayBuf(full.subarray(0, full.length - 16));
      authTagHex = bytesToHex(full.subarray(full.length - 16));
    }
    ciphertextHex = bytesToHex(wireCipherBytes);
    ivHex = bytesToHex(nonce);
    nonceHex = ivHex;
    const ephFp = bytesToHex(sha256(eph.publicKey)).slice(0, 12).toUpperCase();
    actualPrimitive = useChaCha
      ? 'Ephemeral X25519 + HKDF-SHA256 + ChaCha20-Poly1305 (@noble/*)'
      : 'Ephemeral X25519 + HKDF-SHA256 + WebCrypto AES-256-GCM';
    keyExchangeInfo = `Ephemeral X25519 (PFS) + HKDF-SHA256 (EphPub FP: ${ephFp})`;
    lruSetLocalKey(envelopeId, {
      binding: makeBinding(),
      mode: useChaCha ? 'x25519-chacha20' : 'x25519-aes-gcm',
      ephPubKey: eph.publicKey,
      hkdfSalt: salt,
      algorithm,
      receiverId,
      usesNonceReplay: true,
    });
  } else if (algorithm === 'chacha20-poly1305') {
    const rawKey = randomBytes(32);
    const nonce = randomBytes(12);
    const full = chacha20poly1305(rawKey, nonce).encrypt(data);
    wireCipherBytes = toArrayBuf(full.subarray(0, full.length - 16));
    ciphertextHex = bytesToHex(wireCipherBytes);
    authTagHex = bytesToHex(full.subarray(full.length - 16));
    ivHex = bytesToHex(nonce);
    nonceHex = ivHex;
    actualPrimitive = 'RFC 8439 ChaCha20-Poly1305 (@noble/ciphers)';
    keyExchangeInfo = meta.standard;
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'chacha20-poly1305', rawKey, usesNonceReplay: true });
  } else if (algorithm !== 'none') {
    const bits = meta.keyBits >= 256 ? 256 : 128;
    const aesKey = await globalThis.crypto.subtle.generateKey({ name: 'AES-GCM', length: bits }, false, [
      'encrypt',
      'decrypt',
    ]);
    const iv = randomBytes(12);
    const full = new Uint8Array(
      await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, data)
    );
    wireCipherBytes = toArrayBuf(full.subarray(0, full.length - 16));
    ciphertextHex = bytesToHex(wireCipherBytes);
    authTagHex = bytesToHex(full.subarray(full.length - 16));
    ivHex = bytesToHex(iv);
    nonceHex = ivHex;
    if (algorithm === 'zigbee-ccm' || algorithm === 'ble-sc') {
      actualPrimitive = 'WebCrypto AES-128-GCM (Web Fallback — NIST AES-128-CCM uses Electron OpenSSL)';
      keyExchangeInfo = 'Web Fallback: AES-128-GCM AEAD (WebCrypto lacks native AES-CCM)';
    } else if (algorithm === 'wpa3-sae') {
      actualPrimitive = 'WebCrypto AES-256-GCM (WPA3 GCMP-256 AEAD)';
      keyExchangeInfo = meta.standard;
    } else {
      actualPrimitive = `WebCrypto AES-${bits}-GCM AEAD`;
      keyExchangeInfo = meta.standard;
    }
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'aes-gcm', aesKey, usesNonceReplay: true });
  } else {
    lruSetLocalKey(envelopeId, { binding: makeBinding(), mode: 'none', usesNonceReplay: false });
  }

  const signaturePayload = buildWireSignaturePayload({ algorithm, senderId, receiverId, ivHex, nonceHex, authTagHex, wrappedKeyHex }, wireCipherBytes);
  const signatureHex = await signWireDecoupled(
    ciphertextHex,
    wireCipherBytes,
    senderId,
    receiverId,
    signatureMode,
    signaturePayload
  );

  return {
    backend,
    actualPrimitive,
    envelopeId,
    algorithm,
    senderId,
    receiverId,
    keyBits: meta.keyBits,
    ivHex,
    nonceHex,
    authTagHex,
    wrappedKeyHex,
    ciphertextHex,
    ciphertextBase64: bytesToBase64(wireCipherBytes),
    hashAlgo,
    digestHex,
    signatureMode,
    signatureHex,
    keyExchangeInfo,
  };
}

export async function runCryptoEngine(req: {
  algorithm: CryptoAlgorithm;
  plaintext: string;
  senderId: string;
  receiverId: string;
  signatureMode: SignatureMode;
  hashAlgo: HashAlgo;
}): Promise<CryptoResult> {
  const sealed = await sealWireFrame(req);
  const opened = await openAndVerifyWireFrame(sealed, false);
  return {
    backend: sealed.backend,
    actualPrimitive: sealed.actualPrimitive,
    envelopeId: sealed.envelopeId,
    algorithm: sealed.algorithm,
    keyBits: sealed.keyBits,
    ivHex: sealed.ivHex,
    nonceHex: sealed.nonceHex,
    authTagHex: sealed.authTagHex,
    wrappedKeyHex: sealed.wrappedKeyHex,
    ciphertextHex: sealed.ciphertextHex,
    ciphertextBase64: sealed.ciphertextBase64,
    decryptedPreview: opened.decryptedText,
    hashAlgo: sealed.hashAlgo,
    digestHex: sealed.digestHex,
    signatureMode: sealed.signatureMode,
    signatureHex: sealed.signatureHex,
    signatureValid: opened.signatureValid && opened.ok,
    verifyError: opened.error || undefined,
    keyExchangeInfo: sealed.keyExchangeInfo,
  };
}
