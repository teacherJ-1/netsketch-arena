const nodeCrypto = require('node:crypto');
const { buildSignaturePayload } = require('./cryptoSignatures.cjs');
const { encryptAes128Ccm, decryptAes128Ccm, aes128CcmEncryptFallback, aes128CcmDecryptFallback } = require('./cryptoCcm.cjs');
function createCryptoBackend() {
  const { getOrCreateHostKeyBundle, lruSetKey, lruGetKey, strictHexToBuf, getNonceWindow, recordSeenNonce, computeHash, signBuffer, verifyBuffer, encryptChaCha, decryptChaCha, wireKeyStore, receiverSeenNonces } = require('./cryptoKeys.cjs')();
  function seal(req) {
    const { algorithm, plaintext, senderId, receiverId, signatureMode, hashAlgo } = req;
    if (!['none', 'aes-256-gcm', 'wpa3-sae', 'zigbee-ccm', 'ble-sc', '5g-nea2', 'aes-128-cbc-hmac', 'chacha20-poly1305', 'rsa-2048-oaep', 'x25519-aes-256-gcm', 'tls13-aes-256-gcm', 'tls13-chacha20', 'wireguard-noise'].includes(algorithm)) {
      throw new Error('UNSUPPORTED_ALGORITHM');
    }
    const normSender = senderId || 'default-send';
    const normRecv = receiverId || 'default-recv';
    const data = Buffer.from(String(plaintext ?? ''), 'utf8');
    const hashed = computeHash(plaintext, hashAlgo);
    const envPrefix = algorithm === 'none' ? 'env-clr' : 'env-enc';
    const envelopeId = `${envPrefix}-${Date.now()}-${nodeCrypto.randomBytes(5).toString('hex')}`;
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
      const recv = getOrCreateHostKeyBundle(normRecv, { needRsa: true });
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
        receiverId: normRecv,
        usesNonceReplay: true,
      });
    } else if (
      algorithm === 'x25519-aes-256-gcm' ||
      algorithm === 'tls13-aes-256-gcm' ||
      algorithm === 'tls13-chacha20' ||
      algorithm === 'wireguard-noise'
    ) {
      // Ephemeral sender X25519 keypair per envelope provides genuine Forward Secrecy (PFS).
      const ephSender = nodeCrypto.generateKeyPairSync('x25519');
      const recv = getOrCreateHostKeyBundle(normRecv);
      const shared = nodeCrypto.diffieHellman({
        privateKey: ephSender.privateKey,
        publicKey: recv.x25519.publicKey,
      });
      const salt = nodeCrypto.randomBytes(16);
      const derivedKey = Buffer.from(nodeCrypto.hkdfSync('sha256', shared, salt, Buffer.from(algorithm), 32));
      const useChaCha = algorithm === 'tls13-chacha20' || algorithm === 'wireguard-noise';
      const nonce = nodeCrypto.randomBytes(12);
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
      const ephPubDer = ephSender.publicKey.export({ type: 'spki', format: 'der' });
      const ephFp = nodeCrypto.createHash('sha256').update(ephPubDer).digest('hex').slice(0, 12).toUpperCase();
      keyExchangeInfo = `Ephemeral X25519 (PFS) + HKDF-SHA256 (EphPub FP: ${ephFp})`;
      keyBits = 256;
      actualPrimitive = useChaCha
        ? 'Ephemeral X25519 + HKDF-SHA256 + ChaCha20-Poly1305 (RFC 8439)'
        : 'Ephemeral X25519 + HKDF-SHA256 + AES-256-GCM';
      lruSetKey(envelopeId, {
        mode: useChaCha ? 'x25519-chacha20' : 'x25519-aes-256-gcm',
        ephPubKey: ephSender.publicKey,
        salt,
        usesNonceReplay: true,
      });
    } else {
      lruSetKey(envelopeId, { mode: 'none', usesNonceReplay: false });
    }
    const signaturePayload = buildSignaturePayload({ wireBuf: wireCiphertext, algorithm, senderId: normSender, receiverId: normRecv, ivHex, nonceHex, authTagHex, wrappedKeyHex });
    Object.assign(lruGetKey(envelopeId), { ivHex, nonceHex, authTagHex, wrappedKeyHex, algorithm, signatureMode: signatureMode || 'none', senderId: normSender, receiverId: normRecv });
    const signatureHex = signBuffer(signaturePayload, normSender, normRecv, signatureMode);
    return {
      backend: 'node-openssl',
      actualPrimitive,
      envelopeId,
      algorithm,
      senderId: normSender,
      receiverId: normRecv,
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
    const normSender = senderId || 'default-send';
    const normRecv = receiverId || 'default-recv';
    const wireBuf = strictHexToBuf(typeof ciphertextHex === 'string' ? ciphertextHex : '');
    const iv = strictHexToBuf(typeof ivHex === 'string' ? ivHex : '');
    const tag = strictHexToBuf(typeof authTagHex === 'string' ? authTagHex : '');
    const wrappedBuf = strictHexToBuf(typeof wrappedKeyHex === 'string' ? wrappedKeyHex : '');
    if (!wireBuf || !iv || !tag || !wrappedBuf) {
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'INVALID_WIRE_HEX: Non-hex or odd-length wire encoding rejected.' };
    }
    const signaturePayload = buildSignaturePayload({ wireBuf, algorithm, senderId: normSender, receiverId: normRecv, ivHex, nonceHex, authTagHex, wrappedKeyHex });
    // Peek without refreshing LRU so probing unknown/replayed envelopes cannot pin keys ahead of nonce eviction
    const meta = wireKeyStore.get(envelopeId) || null;
    if (!meta) {
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: 'KEY_EXPIRED_OR_UNKNOWN: Session key expired, evicted, or unknown envelope; rejected.',
      };
    }
    const effectiveMeta = meta;
    const replayKey = typeof ivHex === 'string' ? ivHex.toLowerCase() : '';
    if (checkReplay && effectiveMeta.usesNonceReplay && !replayKey) {
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'REPLAY_KEY_MISSING' };
    }
    if (checkReplay && effectiveMeta.usesNonceReplay && replayKey) {
      const win = getNonceWindow(normRecv);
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
    if (effectiveMeta.mode === 'rsa-hybrid' && effectiveMeta.receiverId !== normRecv) {
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'RECEIVER_MISMATCH' };
    }
    const effectiveSigMode = signatureMode || 'none';
    const sigVerified = verifyBuffer(signaturePayload, normSender, normRecv, effectiveSigMode, signatureHex);
    if (!sigVerified) {
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: `SIGNATURE_INVALID: ${String(effectiveSigMode).toUpperCase()} verification failed; packet bytes were tampered!`,
      };
    }
    // Verify envelope header/routing binding; for AEAD/MAC modes, cryptographic decryption below
    // validates IV, ciphertext, wrappedKey, and authTag directly instead of relying on stored copies.
    const headerMatches =
      !meta ||
      (meta.algorithm === algorithm &&
        meta.senderId === normSender &&
        meta.receiverId === normRecv &&
        meta.signatureMode === effectiveSigMode);
    if (!headerMatches) {
      const isSigned = effectiveSigMode !== 'none';
      const errMsg = isSigned
        ? `SIGNATURE_INVALID: ${String(effectiveSigMode).toUpperCase()} envelope metadata binding mismatch!`
        : effectiveMeta.mode === 'none'
          ? 'ENVELOPE_TAMPERED: Plaintext envelope routing/algorithm binding mismatch!'
          : 'AEAD_AUTH_FAILED: Envelope algorithm or endpoint binding tampered in transit!';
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
      if (effectiveMeta.mode === 'aes-256-gcm' || effectiveMeta.mode === 'aes-128-gcm') {
        if (tag.length !== 16) throw new Error('Invalid AES-GCM authTag length (expected 16 bytes)');
        const decipher = nodeCrypto.createDecipheriv(effectiveMeta.mode, effectiveMeta.key, iv, { authTagLength: 16 });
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
      } else if (effectiveMeta.mode === 'x25519-aes-256-gcm' || effectiveMeta.mode === 'x25519-chacha20') {
        const recv = getOrCreateHostKeyBundle(effectiveMeta.receiverId);
        const shared = nodeCrypto.diffieHellman({
          privateKey: recv.x25519.privateKey,
          publicKey: effectiveMeta.ephPubKey,
        });
        const derivedKey = Buffer.from(
          nodeCrypto.hkdfSync('sha256', shared, effectiveMeta.salt, Buffer.from(effectiveMeta.algorithm), 32)
        );
        if (effectiveMeta.mode === 'x25519-chacha20') {
          plainBuf = decryptChaCha(derivedKey, iv, wireBuf, tag);
        } else {
          if (tag.length !== 16) throw new Error('Invalid AES-GCM authTag length (expected 16 bytes)');
          const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', derivedKey, iv, { authTagLength: 16 });
          decipher.setAuthTag(tag);
          plainBuf = Buffer.concat([decipher.update(wireBuf), decipher.final()]);
        }
      } else if (effectiveMeta.mode === 'rsa-hybrid') {
        const recv = getOrCreateHostKeyBundle(effectiveMeta.receiverId, { needRsa: true });
        const dek = nodeCrypto.privateDecrypt(
          {
            key: recv.rsa.privateKey,
            padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256',
          },
          wrappedBuf
        );
        if (tag.length !== 16) throw new Error('Invalid AES-GCM authTag length (expected 16 bytes)');
        const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', dek, iv, { authTagLength: 16 });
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
        recordSeenNonce(normRecv, replayKey);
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
