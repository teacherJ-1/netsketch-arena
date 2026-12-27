const nodeCrypto = require('node:crypto');
const SUPPORTED_CIPHERS = new Set(nodeCrypto.getCiphers());

/**
 * Exact NIST SP 800-38C / RFC 3610 AES-128-CCM implementation built on native
 * AES-128-CBC (zero-IV CBC-MAC) + AES-128-CTR. Used when Electron's BoringSSL
 * omits OpenSSL's `aes-128-ccm`, and verified byte-for-byte against OpenSSL 3.
 */
const MAX_CCM_LEN = 0x00ffffff; // RFC 3610 max message length for L = 3 (12-byte nonce)

function ccmBuildMac(key, iv, aad, plaintext) {
  if (iv.length !== 12) throw new Error('INVALID_CCM_IV_LENGTH');
  if (plaintext.length > MAX_CCM_LEN) throw new Error('CCM_PLAINTEXT_TOO_LARGE');
  const L = 15 - iv.length; // 12-byte nonce => L = 3
  const t = 16;
  const flags = (aad.length > 0 ? 0x40 : 0) | (((t - 2) / 2) << 3) | (L - 1);
  const b0 = Buffer.alloc(16);
  b0[0] = flags;
  iv.copy(b0, 1);
  const len = plaintext.length;
  b0[13] = (len >>> 16) & 0xff;
  b0[14] = (len >>> 8) & 0xff;
  b0[15] = len & 0xff;

  const chunks = [b0];
  if (aad.length > 0) {
    if (aad.length >= 0xff00) throw new Error('AAD length exceeds CCM short-header limit');
    const aadLenBuf = Buffer.alloc(2);
    aadLenBuf.writeUInt16BE(aad.length, 0);
    const aadRaw = Buffer.concat([aadLenBuf, aad]);
    const aadPad = (16 - (aadRaw.length % 16)) % 16;
    chunks.push(aadPad ? Buffer.concat([aadRaw, Buffer.alloc(aadPad)]) : aadRaw);
  }
  if (plaintext.length > 0) {
    const pPad = (16 - (plaintext.length % 16)) % 16;
    chunks.push(pPad ? Buffer.concat([plaintext, Buffer.alloc(pPad)]) : plaintext);
  }

  const macInput = Buffer.concat(chunks);
  const cbc = nodeCrypto.createCipheriv('aes-128-cbc', key, Buffer.alloc(16));
  cbc.setAutoPadding(false);
  const cbcOut = Buffer.concat([cbc.update(macInput), cbc.final()]);
  return cbcOut.subarray(cbcOut.length - 16);
}

function ccmCounterBlock(iv, counterVal) {
  const L = 15 - iv.length;
  const a = Buffer.alloc(16);
  a[0] = L - 1;
  iv.copy(a, 1);
  a[13] = (counterVal >>> 16) & 0xff;
  a[14] = (counterVal >>> 8) & 0xff;
  a[15] = counterVal & 0xff;
  return a;
}

function aes128CcmEncryptFallback(key, iv, aad, plaintext) {
  if (iv.length !== 12) throw new Error('INVALID_CCM_IV_LENGTH');
  const rawTag = ccmBuildMac(key, iv, aad, plaintext);
  const s0Cipher = nodeCrypto.createCipheriv('aes-128-ctr', key, ccmCounterBlock(iv, 0));
  const tag = Buffer.concat([s0Cipher.update(rawTag), s0Cipher.final()]);

  const ctr = nodeCrypto.createCipheriv('aes-128-ctr', key, ccmCounterBlock(iv, 1));
  const ciphertext = Buffer.concat([ctr.update(plaintext), ctr.final()]);
  return { ciphertext, tag };
}

function aes128CcmDecryptFallback(key, iv, aad, ciphertext, tag) {
  if (iv.length !== 12) throw new Error('INVALID_CCM_IV_LENGTH');
  if (ciphertext.length > MAX_CCM_LEN) throw new Error('CCM_PLAINTEXT_TOO_LARGE');
  if (tag.length !== 16) throw new Error('Invalid AES-128-CCM authTag length');
  const ctr = nodeCrypto.createDecipheriv('aes-128-ctr', key, ccmCounterBlock(iv, 1));
  const plaintext = Buffer.concat([ctr.update(ciphertext), ctr.final()]);

  const rawTag = ccmBuildMac(key, iv, aad, plaintext);
  const s0Cipher = nodeCrypto.createCipheriv('aes-128-ctr', key, ccmCounterBlock(iv, 0));
  const expectedTag = Buffer.concat([s0Cipher.update(rawTag), s0Cipher.final()]);
  if (!nodeCrypto.timingSafeEqual(expectedTag, tag)) {
    throw new Error('AES-128-CCM authentication tag mismatch');
  }
  return plaintext;
}

  function encryptAes128Ccm(key, iv, aad, data) {
  if (iv.length !== 12) throw new Error('INVALID_CCM_IV_LENGTH');
    if (SUPPORTED_CIPHERS.has('aes-128-ccm')) {
      const cipher = nodeCrypto.createCipheriv('aes-128-ccm', key, iv, { authTagLength: 16 });
      cipher.setAAD(aad, { plaintextLength: data.length });
      const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
      return { ciphertext, tag: cipher.getAuthTag() };
    }
    return aes128CcmEncryptFallback(key, iv, aad, data);
  }

  function decryptAes128Ccm(key, iv, aad, wireBuf, tag) {
  if (iv.length !== 12) throw new Error('INVALID_CCM_IV_LENGTH');
    if (SUPPORTED_CIPHERS.has('aes-128-ccm')) {
      const decipher = nodeCrypto.createDecipheriv('aes-128-ccm', key, iv, { authTagLength: 16 });
      decipher.setAuthTag(tag);
      decipher.setAAD(aad, { plaintextLength: wireBuf.length });
      return Buffer.concat([decipher.update(wireBuf), decipher.final()]);
    }
    return aes128CcmDecryptFallback(key, iv, aad, wireBuf, tag);
  }

module.exports = { encryptAes128Ccm, decryptAes128Ccm, aes128CcmEncryptFallback, aes128CcmDecryptFallback };
