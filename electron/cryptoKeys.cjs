const nodeCrypto = require('node:crypto');
const { chacha20poly1305 } = require('@noble/ciphers/chacha.js');
const { sha3_256 } = require('@noble/hashes/sha3.js');
const { blake2b } = require('@noble/hashes/blake2.js');
const { signPayload, verifyPayload } = require('./cryptoSignatures.cjs');

const MAX_KEY_STORE = 500;
const MAX_NONCE_WINDOW = 1000;
const MAX_TRACKED_HOSTS = 256;
const MAX_PAIR_SECRETS = 512;

function strictHexToBuf(hex) {
  if (typeof hex !== 'string') return null;
  if (hex.length === 0) return Buffer.alloc(0);
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  return Buffer.from(hex, 'hex');
}

const SUPPORTED_HASHES = new Set(nodeCrypto.getHashes());
const SUPPORTED_CIPHERS = new Set(nodeCrypto.getCiphers());
module.exports = function createKeys() {
  const hostKeys = new Map();
  const pairSecrets = new Map();
  const wireKeyStore = new Map(); // LRU Map
  const receiverSeenNonces = new Map(); // receiverId -> Map<nonceHex, true> (LRU FIFO)

  function getOrCreateHostKeyBundle(hostId, opts = {}) {
    const id = hostId || 'default-host';
    let bundle;
    if (hostKeys.has(id)) {
      bundle = hostKeys.get(id);
      hostKeys.delete(id);
      hostKeys.set(id, bundle);
    } else {
      const x25519 = nodeCrypto.generateKeyPairSync('x25519');
      const ed25519 = nodeCrypto.generateKeyPairSync('ed25519');
      const ecdsa = nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const pubDer = ed25519.publicKey.export({ type: 'spki', format: 'der' });
      const fp = nodeCrypto.createHash('sha256').update(pubDer).digest('hex').slice(0, 16).toUpperCase();
      bundle = { rsa: null, x25519, ed25519, ecdsa, fingerprint: fp };
      hostKeys.set(id, bundle);
      while (hostKeys.size > MAX_TRACKED_HOSTS) hostKeys.delete(hostKeys.keys().next().value);
    }
    if (opts.needRsa && !bundle.rsa) {
      bundle.rsa = nodeCrypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
    }
    return bundle;
  }

  function getOrCreatePairSecret(aId, bId) {
    const key = [aId || 'a', bId || 'b'].sort().join('::');
    if (pairSecrets.has(key)) {
      const value = pairSecrets.get(key);
      pairSecrets.delete(key);
      pairSecrets.set(key, value);
      return value;
    }
    const value = nodeCrypto.randomBytes(32);
    pairSecrets.set(key, value);
    while (pairSecrets.size > MAX_PAIR_SECRETS) pairSecrets.delete(pairSecrets.keys().next().value);
    return value;
  }

  function lruSetKey(envelopeId, value) {
    if (wireKeyStore.has(envelopeId)) wireKeyStore.delete(envelopeId);
    wireKeyStore.set(envelopeId, value);
    while (wireKeyStore.size > MAX_KEY_STORE) {
      const oldest = wireKeyStore.keys().next().value;
      wireKeyStore.delete(oldest);
    }
  }

  function lruGetKey(envelopeId) {
    if (!wireKeyStore.has(envelopeId)) return null;
    const val = wireKeyStore.get(envelopeId);
    wireKeyStore.delete(envelopeId);
    wireKeyStore.set(envelopeId, val);
    return val;
  }

  function getNonceWindow(receiverId) {
    const id = receiverId || 'default-recv';
    if (receiverSeenNonces.has(id)) {
      const value = receiverSeenNonces.get(id);
      receiverSeenNonces.delete(id);
      receiverSeenNonces.set(id, value);
      return value;
    }
    const value = new Map();
    receiverSeenNonces.set(id, value);
    while (receiverSeenNonces.size > MAX_TRACKED_HOSTS) {
      const evictedHost = receiverSeenNonces.keys().next().value;
      receiverSeenNonces.delete(evictedHost);
      // Fail-closed: cascade-evict any envelope keys belonging to a receiver whose nonce window was evicted
      for (const [envId, meta] of wireKeyStore.entries()) {
        if (meta && meta.receiverId === evictedHost) wireKeyStore.delete(envId);
      }
    }
    return value;
  }

  function recordSeenNonce(receiverId, nonceHex) {
    const win = getNonceWindow(receiverId);
    if (win.has(nonceHex)) win.delete(nonceHex);
    win.set(nonceHex, true);
    while (win.size > MAX_NONCE_WINDOW) {
      const oldest = win.keys().next().value;
      win.delete(oldest);
    }
  }

  function computeHash(plaintext, hashAlgo) {
    const data = Buffer.from(String(plaintext ?? ''), 'utf8');
    const valid = ['sha256', 'sha3-256', 'blake2b512'].includes(hashAlgo) ? hashAlgo : 'sha256';
    if (SUPPORTED_HASHES.has(valid)) {
      return {
        hashAlgo: valid,
        digestHex: nodeCrypto.createHash(valid).update(data).digest('hex'),
      };
    }
    if (valid === 'sha3-256') {
      return {
        hashAlgo: 'sha3-256',
        digestHex: Buffer.from(sha3_256(data)).toString('hex'),
      };
    }
    if (valid === 'blake2b512') {
      return {
        hashAlgo: 'blake2b512',
        digestHex: Buffer.from(blake2b(data, { dkLen: 64 })).toString('hex'),
      };
    }
    return {
      hashAlgo: 'sha256',
      digestHex: nodeCrypto.createHash('sha256').update(data).digest('hex'),
    };
  }

  function signBuffer(wireBuf, senderId, receiverId, signatureMode) {
    if (signatureMode === 'ed25519') {
      const sender = getOrCreateHostKeyBundle(senderId || 'default-send');
      return signPayload(nodeCrypto, wireBuf, sender.ed25519.privateKey, 'ed25519');
    }
    if (signatureMode === 'ecdsa-p256') {
      const sender = getOrCreateHostKeyBundle(senderId || 'default-send');
      return signPayload(nodeCrypto, wireBuf, sender.ecdsa.privateKey, 'ecdsa-p256');
    }
    if (signatureMode === 'hmac-sha256') {
      const pairKey = getOrCreatePairSecret(senderId, receiverId);
      return signPayload(nodeCrypto, wireBuf, pairKey, 'hmac-sha256');
    }
    return '';
  }

  function verifyBuffer(wireBuf, senderId, receiverId, signatureMode, signatureHex) {
    if (!signatureMode || signatureMode === 'none') return true;
    try {
      const sigBuf = strictHexToBuf(typeof signatureHex === 'string' ? signatureHex : '');
      if (!sigBuf || sigBuf.length === 0) return false;
      const id = senderId || 'default-send';
      if (signatureMode === 'ed25519') {
        const sender = hostKeys.get(id);
        if (!sender) return false;
        return verifyPayload(nodeCrypto, wireBuf, sender.ed25519.publicKey, sigBuf, 'ed25519');
      }
      if (signatureMode === 'ecdsa-p256') {
        const sender = hostKeys.get(id);
        if (!sender) return false;
        return verifyPayload(nodeCrypto, wireBuf, sender.ecdsa.publicKey, sigBuf, 'ecdsa-p256');
      }
      if (signatureMode === 'hmac-sha256') {
        const pairKey = getOrCreatePairSecret(senderId, receiverId);
        return verifyPayload(nodeCrypto, wireBuf, pairKey, sigBuf, 'hmac-sha256');
      }
      return false;
    } catch {
      return false;
    }
  }

  function encryptChaCha(key, nonce, data) {
    if (SUPPORTED_CIPHERS.has('chacha20-poly1305')) {
      const cipher = nodeCrypto.createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 });
      const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      return { ciphertext, tag: cipher.getAuthTag() };
    }
    const sealed = chacha20poly1305(key, nonce).encrypt(data);
    return {
      ciphertext: Buffer.from(sealed.subarray(0, sealed.length - 16)),
      tag: Buffer.from(sealed.subarray(sealed.length - 16)),
    };
  }

  function decryptChaCha(key, nonce, wireBuf, tag) {
    if (tag.length !== 16) throw new Error('Invalid ChaCha20-Poly1305 authTag length (expected 16 bytes)');
    if (SUPPORTED_CIPHERS.has('chacha20-poly1305')) {
      const decipher = nodeCrypto.createDecipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 });
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(wireBuf), decipher.final()]);
    }
    const combined = Buffer.concat([wireBuf, tag]);
    return Buffer.from(chacha20poly1305(key, nonce).decrypt(combined));
  }

  return { getOrCreateHostKeyBundle, lruSetKey, lruGetKey, strictHexToBuf, getNonceWindow, recordSeenNonce, computeHash, signBuffer, verifyBuffer, encryptChaCha, decryptChaCha, wireKeyStore, receiverSeenNonces };
};
