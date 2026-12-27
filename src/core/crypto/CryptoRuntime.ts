import { IDisposableRuntime, LruMap } from '../lifecycle';
import type { CryptoAlgorithm, HashAlgo, HostNode, SignatureMode, TlsCertificate } from '../../engine/types';
import {
  openAndVerifyWireFrame,
  sealWireFrame,
  tamperWireFrame,
  type OpenVerifyOutcome,
  type SealedWireEnvelope,
} from '../../engine/cryptoEngine';
import { verifyTlsCertificate, type CertVerifyResult } from '../../engine/pkiEngine';
import { MAX_LOCAL_CRYPTO_KEYS, MAX_LOCAL_NONCE_WINDOW, MAX_LOCAL_TRACKED_HOSTS } from '../../config/constants';

export interface CryptoSealParams {
  algorithm: CryptoAlgorithm;
  plaintext: string;
  senderId: string;
  receiverId: string;
  signatureMode: SignatureMode;
  hashAlgo: HashAlgo;
}

export interface CryptoRuntimeTelemetry {
  sealedCount: number;
  verifiedOkCount: number;
  tamperCaughtCount: number;
  replayBlockedCount: number;
  activeEnvelopes: number;
  trackedReceivers: number;
}

interface OwnedEnvelopeMeta {
  receiverId: string;
  nonceKey: string;
  usesReplay: boolean;
}

/**
 * Encapsulated per-workspace Cryptographic & PKI Runtime.
 * Enforces strict instance isolation so separate workspaces/tests never leak replay windows
 * or envelope history into one another, with fail-closed cascade eviction on nonce-window expiry.
 */
export class CryptoRuntime implements IDisposableRuntime {
  public readonly runtimeId: string;
  private disposed = false;
  private readonly ownedEnvelopes: LruMap<string, OwnedEnvelopeMeta>;
  private readonly nonceWindows: LruMap<string, LruMap<string, true>>;
  private readonly evictedIds = new Set<string>();
  private sealedCount = 0;
  private verifiedOkCount = 0;
  private tamperCaughtCount = 0;
  private replayBlockedCount = 0;

  constructor(
    runtimeId = `crypto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    opts?: { maxEnvelopes?: number; maxReceivers?: number; maxNonceWindow?: number }
  ) {
    this.runtimeId = runtimeId;
    const maxEnvelopes = opts?.maxEnvelopes ?? MAX_LOCAL_CRYPTO_KEYS;
    const maxReceivers = opts?.maxReceivers ?? MAX_LOCAL_TRACKED_HOSTS;
    const maxNonces = opts?.maxNonceWindow ?? MAX_LOCAL_NONCE_WINDOW;

    this.ownedEnvelopes = new LruMap<string, OwnedEnvelopeMeta>(maxEnvelopes);
    this.nonceWindows = new LruMap<string, LruMap<string, true>>(maxReceivers, (evictedReceiver) => {
      // Fail-closed cascade eviction: remove owned keys when a receiver's replay window is evicted
      this.ownedEnvelopes.deleteWhere((_id, meta) => meta.receiverId === evictedReceiver);
    });
    this.maxNoncePerHost = maxNonces;
  }

  private readonly maxNoncePerHost: number;

  private ensureActive(): void {
    if (this.disposed) throw new Error(`CryptoRuntime(${this.runtimeId}) has been disposed`);
  }

  async seal(params: CryptoSealParams): Promise<SealedWireEnvelope> {
    this.ensureActive();
    const env = await sealWireFrame(params);
    const nonceKey = (params.algorithm === 'sm2-ecc' ? env.nonceHex : env.ivHex).toLowerCase();
    this.ownedEnvelopes.set(env.envelopeId, {
      receiverId: params.receiverId,
      nonceKey,
      usesReplay: params.algorithm !== 'none',
    });
    this.sealedCount += 1;
    return env;
  }

  tamper(envelope: SealedWireEnvelope, forgedPayload: string): SealedWireEnvelope {
    this.ensureActive();
    return tamperWireFrame(envelope, forgedPayload);
  }

  /** Simulates bounded LRU key eviction on this isolated runtime instance (for lab demos & tests). */
  evictEnvelope(envelopeId: string): boolean {
    this.ensureActive();
    this.evictedIds.add(envelopeId);
    return this.ownedEnvelopes.delete(envelopeId);
  }

  async open(envelope: SealedWireEnvelope, checkReplay = true): Promise<OpenVerifyOutcome> {
    this.ensureActive();
    if (this.evictedIds.has(envelope.envelopeId) || !this.ownedEnvelopes.has(envelope.envelopeId)) {
      this.tamperCaughtCount += 1;
      return {
        ok: false,
        replayRejected: false,
        signatureValid: false,
        decryptedText: '',
        error: 'KEY_EXPIRED_OR_UNKNOWN: Envelope key is unknown or evicted in this CryptoRuntime instance',
      };
    }

    const meta = this.ownedEnvelopes.peek(envelope.envelopeId)!;
    const wireNonce = (envelope.algorithm === 'sm2-ecc' ? envelope.nonceHex : envelope.ivHex) || '';
    if (wireNonce.length > 0 && (wireNonce.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(wireNonce))) {
      this.tamperCaughtCount += 1;
      return { ok: false, replayRejected: false, signatureValid: false, decryptedText: '', error: 'INVALID_WIRE_HEX' };
    }
    const replayKey = wireNonce.toLowerCase();

    if (checkReplay && meta.usesReplay && replayKey) {
      const existingWin = this.nonceWindows.peek(envelope.receiverId);
      if (existingWin?.has(replayKey)) {
        this.replayBlockedCount += 1;
        return {
          ok: false,
          replayRejected: true,
          signatureValid: false,
          decryptedText: '',
          error: `REPLAY_REJECTED: Duplicate nonce detected in receiver sliding window (${replayKey.slice(0, 12)}…)`,
        };
      }
    }

    // Run underlying real cryptographic open without double-triggering global replay window;
    // replay state is owned strictly by this CryptoRuntime instance.
    const outcome = await openAndVerifyWireFrame(envelope, false);
    if (!outcome.ok) {
      if (outcome.replayRejected) this.replayBlockedCount += 1;
      else this.tamperCaughtCount += 1;
      return outcome;
    }

    if (checkReplay && meta.usesReplay && replayKey) {
      let win = this.nonceWindows.get(envelope.receiverId);
      if (!win) {
        win = new LruMap<string, true>(this.maxNoncePerHost);
        this.nonceWindows.set(envelope.receiverId, win);
      }
      win.set(replayKey, true);
    }
    this.verifiedOkCount += 1;
    return outcome;
  }

  verifyCertificate(params: {
    server: HostNode;
    client: HostNode;
    currentTick: number;
    expectedHost?: string;
    presentedCert?: TlsCertificate;
  }): CertVerifyResult {
    this.ensureActive();
    return verifyTlsCertificate(params);
  }

  getTelemetry(): CryptoRuntimeTelemetry {
    return {
      sealedCount: this.sealedCount,
      verifiedOkCount: this.verifiedOkCount,
      tamperCaughtCount: this.tamperCaughtCount,
      replayBlockedCount: this.replayBlockedCount,
      activeEnvelopes: this.ownedEnvelopes.size,
      trackedReceivers: this.nonceWindows.size,
    };
  }

  reset(): void {
    this.ownedEnvelopes.clear();
    this.nonceWindows.clear();
    this.evictedIds.clear();
    this.sealedCount = 0;
    this.verifiedOkCount = 0;
    this.tamperCaughtCount = 0;
    this.replayBlockedCount = 0;
  }

  dispose(): void {
    this.reset();
    this.disposed = true;
  }
}
