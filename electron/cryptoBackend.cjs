const nodeCrypto = require('node:crypto');
const { buildSignaturePayload } = require('./cryptoSignatures.cjs');
const { encryptAes128Ccm, decryptAes128Ccm, aes128CcmEncryptFallback, aes128CcmDecryptFallback } = require('./cryptoCcm.cjs');
function createCryptoBackend() {
  const { getOrCreateHostKeyBundle, lruSetKey, lruGetKey, getNonceWindow, recordSeenNonce, computeHash, signBuffer, verifyBuffer, encryptChaCha, decryptChaCha, wireKeyStore, receiverSeenNonces } = require('./cryptoKeys.cjs')();
  function seal(req) {
    const { algorithm, plaintext, senderId, receiverId, signatureMode, hashAlgo } = req;
    if (!['none', 'aes-256-gcm', 'wpa3-sae', 'zigbee-ccm', 'ble-sc', '5g-nea2', 'aes-128-cbc-hmac', 'chacha20-poly1305', 'rsa-2048-oaep', 'x25519-aes-256-gcm', 'tls13-aes-256-gcm', 'tls13-chacha20', 'wireguard-noise'].includes(algorithm)) {
      throw new Error('UNSUPPORTED_ALGORITHM');
    }
    const data = Buffer.from(String(plaintext ?? ''), 'utf8');
    const hashed = computeHash(plaintext, hashAlgo);
    const envelopeId = `env-${Date.now()}-${nodeCrypto.randomBytes(5).toString('hex')}`;
    let wireCiphertext = data;
    let ivHex = '';
    let authTagHex = '';
    let wrappedKeyHex = '';
    let nonceHex = '';
    let keyExchangeInfo = '';
    let actualPrimitive = 'Plaintext (None)';
    let keyBits = 0;
    if (algorithm === 'aes-256-gcm' || algorithm === 'wpa3-sae') {
      const key = nodeCrypto.randomBytes(32);
      const iv = nodeCrypto.randomBytes(12);
      const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
      wireCiphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      ivHex = iv.toString('hex');
      nonceHex = ivHex;
      authTagHex = cipher.getAuthTag().toString('hex');
      keyBits = 256;
      actualPrimitive =
        algorithm === 'wpa3-sae' ? 'Native AES-256-GCM (WPA3 GCMP-256)' : 'Native AES-256-GCM';
      lruSetKey(envelopeId, { mode: 'aes-256-gcm', key, usesNonceReplay: true });
    } else if (algorithm === 'zigbee-ccm' || algorithm === 'ble-sc') {
      const key = nodeCrypto.randomBytes(16);
      const iv = nodeCrypto.randomBytes(12);
      const aad = Buffer.from(algorithm);
      const res = encryptAes128Ccm(key, iv, aad, data);
      wireCiphertext = res.ciphertext;
      ivHex = iv.toString('hex');
      nonceHex = ivHex;
      authTagHex = res.tag.toString('hex');
      keyBits = 128;
      actualPrimitive = `AES-128-CCM NIST SP 800-38C (${algorithm === 'zigbee-ccm' ? 'Zigbee 3.0 CCM*' : 'BLE SC CCM'})`;
      lruSetKey(envelopeId, { mode: 'aes-128-ccm', key, aad: algorithm, usesNonceReplay: true });
    } else if (algorithm === '5g-nea2') {
      const key = nodeCrypto.randomBytes(16);
      const macKey = nodeCrypto.randomBytes(32);
      const iv = nodeCrypto.randomBytes(16);
      const cipher = nodeCrypto.createCipheriv('aes-128-ctr', key, iv);
      wireCiphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      const mac = nodeCrypto
        .createHmac('sha256', macKey)
        .update(Buffer.concat([iv, wireCiphertext]))
        .digest();
      ivHex = iv.toString('hex');
      nonceHex = ivHex;
      authTagHex = mac.toString('hex');
      keyBits = 128;
      actualPrimitive = 'Native AES-128-CTR (3GPP NEA2) + HMAC-SHA256';
      lruSetKey(envelopeId, { mode: 'aes-128-ctr-hmac', key, macKey, usesNonceReplay: true });
    } else if (algorithm === 'aes-128-cbc-hmac') {
      const key = nodeCrypto.randomBytes(16);
      const macKey = nodeCrypto.randomBytes(32);
      const iv = nodeCrypto.randomBytes(16);
      const cipher = nodeCrypto.createCipheriv('aes-128-cbc', key, iv);
      wireCiphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      const mac = nodeCrypto
        .createHmac('sha256', macKey)
        .update(Buffer.concat([iv, wireCiphertext]))
        .digest();
      ivHex = iv.toString('hex');
      authTagHex = mac.toString('hex');
      keyBits = 128;
      actualPrimitive = 'Native AES-128-CBC + Encrypt-then-MAC HMAC-SHA256';
      lruSetKey(envelopeId, { mode: 'aes-128-cbc-hmac', key, macKey, usesNonceReplay: true });
    } else if (algorithm === 'chacha20-poly1305') {
      const key = nodeCrypto.randomBytes(32);
      const nonce = nodeCrypto.randomBytes(12);
      const res = encryptChaCha(key, nonce, data);
      wireCiphertext = res.ciphertext;
      ivHex = nonce.toString('hex');
      nonceHex = ivHex;
      authTagHex = res.tag.toString('hex');
      keyBits = 256;
      actualPrimitive = 'ChaCha20-Poly1305 (RFC 8439)';
      lruSetKey(envelopeId, { mode: 'chacha20-poly1305', key, usesNonceReplay: true });
    } else if (algorithm === 'rsa-2048-oaep') {
      const recv = getOrCreateHostKeyBundle(receiverId || 'default-recv');
      const dek = nodeCrypto.randomBytes(32);
      const iv = nodeCrypto.randomBytes(12);
      const wrappedDek = nodeCrypto.publicEncrypt(
        { key: recv.rsa.publicKey, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        dek
      );
      const cipher = nodeCrypto.createCipheriv('aes-256-gcm', dek, iv);
      wireCiphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      ivHex = iv.toString('hex');
      nonceHex = ivHex;
      authTagHex = cipher.getAuthTag().toString('hex');
      wrappedKeyHex = wrappedDek.toString('hex');
      keyExchangeInfo = `RSA-2048-OAEP Hybrid Envelope (Recv FP: ${recv.fingerprint})`;
      keyBits = 2048;
      actualPrimitive = 'Native RSA-2048-OAEP KeyWrap + AES-256-GCM Envelope';
      lruSetKey(envelopeId, {
        mode: 'rsa-hybrid',
        receiverId: receiverId || 'default-recv',
        usesNonceReplay: true,
      });
    } else if (
      algorithm === 'x25519-aes-256-gcm' ||
      algorithm === 'tls13-aes-256-gcm' ||
      algorithm === 'tls13-chacha20' ||
      algorithm === 'wireguard-noise'
    ) {
      const sender = getOrCreateHostKeyBundle(senderId || 'default-send');
      const recv = getOrCreateHostKeyBundle(receiverId || 'default-recv');
      const shared = nodeCrypto.diffieHellman({
        privateKey: sender.x25519.privateKey,
        publicKey: recv.x25519.publicKey,
      });
      const salt = nodeCrypto.randomBytes(16);
      const derivedKey = Buffer.from(nodeCrypto.hkdfSync('sha256', shared, salt, Buffer.from(algorithm), 32));
      const useChaCha = algorithm === 'tls13-chacha20' || algorithm === 'wireguard-noise';
      const nonce = nodeCrypto.randomBytes(12);
      const modeName = useChaCha ? 'chacha20-poly1305' : 'aes-256-gcm';
      if (useChaCha) {
        const res = encryptChaCha(derivedKey, nonce, data);
        wireCiphertext = res.ciphertext;
        authTagHex = res.tag.toString('hex');
      } else {
        const cipher = nodeCrypto.createCipheriv('aes-256-gcm', derivedKey, nonce);
        wireCiphertext = Buffer.concat([cipher.update(data), cipher.final()]);
        authTagHex = cipher.getAuthTag().toString('hex');
      }
      ivHex = nonce.toString('hex');
      nonceHex = ivHex;
      keyExchangeInfo = `X25519 ECDH + HKDF-SHA256 (Shared: ${shared.toString('hex').slice(0, 12)}…)`;
      keyBits = 256;
      actualPrimitive = useChaCha
        ? 'X25519 + HKDF-SHA256 + ChaCha20-Poly1305 (RFC 8439)'
        : 'X25519 + HKDF-SHA256 + AES-256-GCM';
      lruSetKey(envelopeId, { mode: modeName, key: derivedKey, usesNonceReplay: true });
    } else {
      lruSetKey(envelopeId, { mode: 'none', usesNonceReplay: false });
    }
    const signaturePayload = buildSignaturePayload({ wireBuf: wireCiphertext, algorithm, senderId, receiverId, ivHex, nonceHex, authTagHex });
    Object.assign(lruGetKey(envelopeId), { ivHex, nonceHex, authTagHex, algorithm, signatureMode: signatureMode || 'none', senderId: senderId || 'default-send', receiverId: receiverId || 'default-recv' });
    const signatureHex = signBuffer(signaturePayload, senderId, receiverId, signatureMode);
    return {
      backend: 'node-openssl',
      actualPrimitive,
      envelopeId,
      algorithm,
      senderId: senderId || 'default-send',
      receiverId: receiverId || 'default-recv',
      keyBits,
      ivHex,
      nonceHex,
      authTagHex,
      wrappedKeyHex,
      ciphertextHex: wireCiphertext.toString('hex'),
      ciphertextBase64: wireCiphertext.toString('base64'),
      hashAlgo: hashed.hashAlgo,
      digestHex: hashed.digestHex,
      signatureMode: signatureMode || 'none',
      signatureHex,
      keyExchangeInfo,
    };
  }
  function open(req) {
    const {
      envelopeId,
      algorithm,
      senderId,
      receiverId,
      ciphertextHex,
      ivHex,
      nonceHex,
      authTagHex,
      wrappedKeyHex,
      signatureMode,
      signatureHex,
      checkReplay,
    } = req;
    const wireBuf = Buffer.from(String(ciphertextHex || ''), 'hex');
    const signaturePayload = buildSignaturePayload({ wireBuf, algorithm, senderId, receiverId, ivHex, nonceHex, authTagHex });
    const meta = lruGetKey(envelopeId);
    if (!meta) {
      if (algorithm && algorithm !== 'none') {
        return {
          ok: false,
          replayRejected: false,
          signatureValid: false,
          decryptedText: '',
          error: 'KEY_EXPIRED_OR_UNKNOWN: Session key expired or evicted; ciphertext rejected.',
        };
      }
    }
    const effectiveMeta = meta || { mode: 'none', usesNonceReplay: false };
    const replayKey = typeof ivHex === 'string' ? ivHex.toLowerCase() : '';
    if (checkReplay && effectiveMeta.usesNonceReplay && !replayKey) {
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'REPLAY_KEY_MISSING' };
    }
    if (checkReplay && effectiveMeta.usesNonceReplay && replayKey) {
      const win = getNonceWindow(receiverId);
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
    if (effectiveMeta.mode === 'rsa-hybrid' && effectiveMeta.receiverId !== (receiverId || 'default-recv')) {
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'RECEIVER_MISMATCH' };
    }
    const effectiveSigMode = signatureMode || 'none';
    const sigVerified = verifyBuffer(signaturePayload, senderId, receiverId, effectiveSigMode, signatureHex);
    if (!sigVerified) {
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: `SIGNATURE_INVALID: ${String(effectiveSigMode).toUpperCase()} verification failed; packet bytes were tampered!`,
      };
    }
    const metaMatches =
      !meta ||
      (meta.ivHex === ivHex &&
        meta.nonceHex === nonceHex &&
        meta.authTagHex === authTagHex &&
        meta.algorithm === algorithm &&
        meta.senderId === senderId &&
        meta.receiverId === receiverId &&
        meta.signatureMode === effectiveSigMode);
    if (!metaMatches) {
      const isSigned = effectiveSigMode !== 'none';
      const errMsg = isSigned
        ? `SIGNATURE_INVALID: ${String(effectiveSigMode).toUpperCase()} envelope metadata binding mismatch!`
        : effectiveMeta.mode === 'none'
          ? 'ENVELOPE_TAMPERED: Plaintext envelope metadata tampered in transit!'
          : 'AEAD_AUTH_FAILED: Envelope IV/nonce/authTag or header metadata tampered in transit!';
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: errMsg,
      };
    }
    try {
      let plainBuf = wireBuf;
      const iv = Buffer.from(ivHex || '', 'hex');
      const tag = Buffer.from(authTagHex || '', 'hex');
      if (effectiveMeta.mode === 'aes-256-gcm' || effectiveMeta.mode === 'aes-128-gcm') {
        const decipher = nodeCrypto.createDecipheriv(effectiveMeta.mode, effectiveMeta.key, iv);
        decipher.setAuthTag(tag);
        plainBuf = Buffer.concat([decipher.update(wireBuf), decipher.final()]);
      } else if (effectiveMeta.mode === 'aes-128-ccm') {
        plainBuf = decryptAes128Ccm(
          effectiveMeta.key,
          iv,
          Buffer.from(effectiveMeta.aad || ''),
          wireBuf,
          tag
        );
      } else if (effectiveMeta.mode === 'chacha20-poly1305') {
        plainBuf = decryptChaCha(effectiveMeta.key, iv, wireBuf, tag);
      } else if (effectiveMeta.mode === 'rsa-hybrid') {
        const recv = getOrCreateHostKeyBundle(effectiveMeta.receiverId);
        const dek = nodeCrypto.privateDecrypt(
          {
            key: recv.rsa.privateKey,
            padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256',
          },
          Buffer.from(wrappedKeyHex || '', 'hex')
        );
        const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', dek, iv);
        decipher.setAuthTag(tag);
        plainBuf = Buffer.concat([decipher.update(wireBuf), decipher.final()]);
      } else if (effectiveMeta.mode === 'aes-128-cbc-hmac' || effectiveMeta.mode === 'aes-128-ctr-hmac') {
        const expectedMac = nodeCrypto
          .createHmac('sha256', effectiveMeta.macKey)
          .update(Buffer.concat([iv, wireBuf]))
          .digest();
        if (expectedMac.length !== tag.length || !nodeCrypto.timingSafeEqual(expectedMac, tag)) {
          throw new Error('Encrypt-then-MAC HMAC-SHA256 integrity verification failed');
        }
        const algoName = effectiveMeta.mode === 'aes-128-ctr-hmac' ? 'aes-128-ctr' : 'aes-128-cbc';
        const decipher = nodeCrypto.createDecipheriv(algoName, effectiveMeta.key, iv);
        plainBuf = Buffer.concat([decipher.update(wireBuf), decipher.final()]);
      }
      if (effectiveMeta.usesNonceReplay && replayKey) {
        recordSeenNonce(receiverId, replayKey);
      }
      return {
        ok: true,
        replayRejected: false,
        signatureValid: true,
        decryptedText: plainBuf.toString('utf8'),
        error: '',
      };
    } catch (err) {
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: `AEAD_AUTH_FAILED: Decryption or authentication tag verification failed (${err.message})`,
      };
    }
  }
  return {
    getHostFingerprint: (hostId) => ({ fingerprint: getOrCreateHostKeyBundle(hostId).fingerprint }),
    computeHash,
    signBuffer,
    verifyBuffer,
    seal,
    open,
    _evictEnvelopeForTest: (id) => wireKeyStore.delete(id),
    _getStoreSizesForTest: () => ({ keys: wireKeyStore.size, nonceHosts: receiverSeenNonces.size }),
  };
}
module.exports = {
  createCryptoBackend,
  _aes128CcmEncryptFallbackForTest: aes128CcmEncryptFallback,
  _aes128CcmDecryptFallbackForTest: aes128CcmDecryptFallback,
};
