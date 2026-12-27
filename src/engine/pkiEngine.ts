import { HostNode, TlsCertificate } from './types';

export interface CertVerifyResult {
  valid: boolean;
  reason?: string;
  code?: 'OK' | 'NO_CERT' | 'EXPIRED' | 'NOT_YET_VALID' | 'REVOKED' | 'UNTRUSTED_CA' | 'PIN_MISMATCH' | 'HOSTNAME_MISMATCH';
}

const DEFAULT_TRUSTED_CAS = new Set(['trusted-root-ca', 'global-root-ca', 'corp-pki-root']);

/**
 * PKI Certificate Chain & Certificate Pinning validator.
 * Enforces validity window (finite tick check), CRL/OCSP revocation, root CA trust store,
 * optional CN/hostname match, and non-bypassable Certificate Pinning against the server's
 * expected pin (never self-attested from an untrusted presentedCert).
 */
export function verifyTlsCertificate(params: {
  server: HostNode;
  client: HostNode;
  currentTick: number;
  presentedCert?: TlsCertificate;
  expectedPin?: string;
  expectedHost?: string;
}): CertVerifyResult {
  const { server, client, currentTick, presentedCert, expectedPin, expectedHost } = params;
  const cert = presentedCert || server.tlsCert;
  const requiredPin = expectedPin || server.tlsCert?.pinnedFingerprint;

  if (!cert) {
    if (requiredPin) {
      return {
        valid: false,
        code: 'PIN_MISMATCH',
        reason: `PKI_PIN_MISMATCH: ${server.name} presented no certificate but a pin is required`,
      };
    }
    return { valid: true, code: 'NO_CERT' };
  }

  if (cert.revoked) {
    return {
      valid: false,
      code: 'REVOKED',
      reason: `PKI_CERT_REVOKED: ${server.name} certificate (${cert.subjectCn}) has been revoked (CRL/OCSP)`,
    };
  }

  if (!Number.isFinite(currentTick) || !Number.isFinite(cert.validFromTick) || !Number.isFinite(cert.validToTick)) {
    return {
      valid: false,
      code: 'EXPIRED',
      reason: `PKI_CERT_INVALID_WINDOW: ${server.name} certificate has non-finite validity bounds`,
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
  if (!cert.issuerCaId || !trustedSet.has(cert.issuerCaId)) {
    return {
      valid: false,
      code: 'UNTRUSTED_CA',
      reason: `PKI_UNTRUSTED_CA: Issuer ${cert.issuerCaId || 'unknown'} is not in ${client.name}'s trusted root store`,
    };
  }

  if (expectedHost) {
    const cn = cert.subjectCn.trim().toLowerCase();
    const host = expectedHost.trim().toLowerCase();
    const wildcardLabel = cn.startsWith('*.') && host.endsWith(cn.slice(1))
      ? host.slice(0, host.length - (cn.length - 1))
      : '';
    const wildcardMatch = wildcardLabel.length > 0 && !wildcardLabel.includes('.');
    const matches = Boolean(cn) && (cn === host || wildcardMatch);
    if (!matches) {
      return {
        valid: false,
        code: 'HOSTNAME_MISMATCH',
        reason: `PKI_HOSTNAME_MISMATCH: Certificate CN "${cert.subjectCn}" does not match "${expectedHost}"`,
      };
    }
  }

  if (requiredPin) {
    // Allow pinnedFingerprint fallback when evaluating the server's own cert object; forged presentedCert MUST supply fingerprint.
    const isServerOwnCert = !presentedCert || presentedCert === server.tlsCert;
    const actualFp = isServerOwnCert
      ? (cert.fingerprint?.trim() || cert.pinnedFingerprint?.trim())
      : presentedCert.fingerprint?.trim();
    if (!actualFp || requiredPin.trim().toLowerCase() !== actualFp.toLowerCase()) {
      return {
        valid: false,
        code: 'PIN_MISMATCH',
        reason: `PKI_PIN_MISMATCH: Certificate Pinning blocked forged or unverified certificate (${cert.subjectCn})`,
      };
    }
  }

  return { valid: true, code: 'OK' };
}
