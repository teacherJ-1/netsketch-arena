import { HostNode, TlsCertificate } from './types';

export interface CertVerifyResult {
  valid: boolean;
  reason?: string;
  code?: 'OK' | 'NO_CERT' | 'EXPIRED' | 'NOT_YET_VALID' | 'REVOKED' | 'UNTRUSTED_CA' | 'PIN_MISMATCH';
}

const DEFAULT_TRUSTED_CAS = new Set(['trusted-root-ca', 'global-root-ca', 'corp-pki-root']);

/**
 * Minimal real PKI Certificate Chain & Certificate Pinning validator.
 * Unlocks classic incident simulations:
 * - Expired certificate outage (validToTick < currentTick)
 * - Revoked certificate (CRL/OCSP check)
 * - Rogue CA MITM blocked by Certificate Pinning (pinnedFingerprint mismatch)
 */
export function verifyTlsCertificate(params: {
  server: HostNode;
  client: HostNode;
  currentTick: number;
  presentedCert?: TlsCertificate;
  expectedPin?: string;
}): CertVerifyResult {
  const { server, client, currentTick, presentedCert, expectedPin } = params;
  const cert = presentedCert || server.tlsCert;
  if (!cert) {
    return { valid: true, code: 'NO_CERT' }; // Node has no PKI cert configured (legacy compat)
  }

  if (cert.revoked) {
    return {
      valid: false,
      code: 'REVOKED',
      reason: `PKI_CERT_REVOKED: ${server.name} certificate (${cert.subjectCn}) has been revoked (CRL/OCSP)`,
    };
  }

  if (currentTick < cert.validFromTick) {
    return {
      valid: false,
      code: 'NOT_YET_VALID',
      reason: `PKI_CERT_NOT_YET_VALID: ${server.name} certificate not yet valid (tick ${currentTick} < ${cert.validFromTick})`,
    };
  }

  if (currentTick > cert.validToTick) {
    return {
      valid: false,
      code: 'EXPIRED',
      reason: `PKI_CERT_EXPIRED: ${server.name} certificate (${cert.subjectCn}) expired (tick ${currentTick} > ${cert.validToTick})`,
    };
  }

  const trustedSet = new Set([...DEFAULT_TRUSTED_CAS, ...(client.trustedCaIds || [])]);
  if (!trustedSet.has(cert.issuerCaId)) {
    return {
      valid: false,
      code: 'UNTRUSTED_CA',
      reason: `PKI_UNTRUSTED_CA: Issuer ${cert.issuerCaId} is not in ${client.name}'s trusted root store`,
    };
  }

  const actualFp = cert.fingerprint || cert.pinnedFingerprint;
  const requiredPin = expectedPin || cert.pinnedFingerprint;
  if (requiredPin && actualFp && requiredPin.toLowerCase() !== actualFp.toLowerCase()) {
    return {
      valid: false,
      code: 'PIN_MISMATCH',
      reason: `PKI_PIN_MISMATCH: Certificate Pinning blocked forged CA certificate (${cert.subjectCn})`,
    };
  }

  return { valid: true, code: 'OK' };
}
