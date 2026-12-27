function buildSignaturePayload({ wireBuf, algorithm, senderId, receiverId, ivHex, nonceHex, authTagHex, wrappedKeyHex }) {
  const fields = [algorithm, senderId, receiverId, ivHex, nonceHex, authTagHex, wrappedKeyHex].map((value) =>
    Buffer.from(String(value || ''), 'utf8')
  );
  const chunks = [Buffer.from('NetSketch-WireSignature-v2', 'utf8')];
  for (const field of fields) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(field.length);
    chunks.push(length, field);
  }
  const wireLength = Buffer.alloc(4);
  wireLength.writeUInt32BE(wireBuf.length);
  chunks.push(wireLength, wireBuf);
  return Buffer.concat(chunks);
}

function signPayload(nodeCrypto, payload, key, mode) {
  if (mode === 'ed25519') return nodeCrypto.sign(null, payload, key).toString('hex');
  if (mode === 'ecdsa-p256') return nodeCrypto.sign('sha256', payload, key).toString('hex');
  return nodeCrypto.createHmac('sha256', key).update(payload).digest('hex');
}

function verifyPayload(nodeCrypto, payload, key, signature, mode) {
  if (mode === 'ed25519') return nodeCrypto.verify(null, payload, key, signature);
  if (mode === 'ecdsa-p256') return nodeCrypto.verify('sha256', payload, key, signature);
  const expected = nodeCrypto.createHmac('sha256', key).update(payload).digest();
  return expected.length === signature.length && nodeCrypto.timingSafeEqual(expected, signature);
}

module.exports = { buildSignaturePayload, signPayload, verifyPayload };
