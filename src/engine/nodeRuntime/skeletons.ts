import { bytesToHex, DesCipherMode, desEncrypt, desKey56ToBytes } from '../crypto/desCore';
import { encodeChallenge128 } from '../crypto/plaintextScorer';

export interface PublicDesChallengeProblem {
  challengeId: string;
  mode: DesCipherMode;
  ivHex: string;
  ciphertextHex: string;
  /** Public hint narrowing the live search window (e.g., upper 40 bits fixed, lower 16 bits unknown). */
  keyPrefix56Hex: string;
  unknownBits: number;
  brief: string;
}

function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(out);
  } else {
    for (let i = 0; i < len; i++) out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function randomKey56(): bigint {
  const b = randomBytes(7);
  let v = 0n;
  for (let i = 0; i < 7; i++) v = (v << 8n) | BigInt(b[i] ?? 0);
  return v & 0x00ffffffffffffffn;
}

/**
 * Generates an opaque 128-byte DES challenge problem environment.
 * Notice: The secret key is discarded after encrypting the 128B ciphertext — the Contest Judge verifies
 * submissions purely by decrypting the ciphertext with the submitted key and validating readable English.
 */
export function generateDesChallengeProblem(opts?: {
  sentence?: string;
  mode?: DesCipherMode;
  unknownBits?: number;
  fixedOffset?: number;
}): { problem: PublicDesChallengeProblem; secretKey56HexForTestsOnly: string } {
  const mode: DesCipherMode = opts?.mode ?? 'CBC';
  const unknownBits = Math.max(10, Math.min(22, Math.round(opts?.unknownBits ?? 16)));
  const sentence =
    (opts?.sentence ??
      'Annual Security Summit Secret Key Challenge: distributed volunteers break 56-bit DES ciphertexts.').trim();
  const keyspace = 1 << unknownBits;
  const mask = BigInt(keyspace - 1);

  const base = randomKey56();
  const prefix = base & ~mask;
  const randOffsetBytes = randomBytes(4);
  const randU32 =
    (((randOffsetBytes[0] ?? 0) << 24) |
      ((randOffsetBytes[1] ?? 0) << 16) |
      ((randOffsetBytes[2] ?? 0) << 8) |
      (randOffsetBytes[3] ?? 0)) >>> 0;
  const offset =
    opts?.fixedOffset !== undefined
      ? Math.max(0, Math.min(keyspace - 1, Math.floor(opts.fixedOffset)))
      : randU32 % keyspace;
  const secretKey56 = (prefix + BigInt(offset)) & 0x00ffffffffffffffn;

  const iv = mode === 'CBC' ? randomBytes(8) : new Uint8Array(8);
  const key8 = desKey56ToBytes(secretKey56);
  const ct128 = desEncrypt(encodeChallenge128(sentence), key8, mode, iv);

  return {
    problem: {
      challengeId: `summit-des-${Date.now().toString(36)}`,
      mode,
      ivHex: bytesToHex(iv),
      ciphertextHex: bytesToHex(ct128),
      keyPrefix56Hex: prefix.toString(16).padStart(14, '0'),
      unknownBits,
      brief: `128-byte DES-${mode} ciphertext of a short English sentence. Upper ${56 - unknownBits} key bits fixed; lower ${unknownBits} bits unknown.`,
    },
    secretKey56HexForTestsOnly: secretKey56.toString(16).padStart(14, '0'),
  };
}

/**
 * Neutral Contest Authority / Judge program.
 * It ONLY serves the 128-byte ciphertext on GET_CHALLENGE and verifies candidate keys on SUBMIT_ANSWER.
 * It prescribes ZERO solution architecture — users design their own Master/Tree/P2P/Anti-Cheat systems.
 */
export const CONTEST_JUDGE_PROGRAM = `// Contest Authority Judge Service (Neutral Problem Verifier)
// Protocol:
//   Send {"type":"GET_CHALLENGE"} -> replies with 128B DES ciphertext & public hints
//   Send {"type":"SUBMIT_ANSWER","key56Hex":"..."} -> verifies by real FIPS 46-3 DES decryption

function onInit(host) {
  host.kv.set('solved', false);
  host.kv.set('attempts', 0);
  host.log('Contest Judge ready: holding 128B DES-' + host.env.mode + ' challenge (' + host.env.challengeId + ').');
  host.artifact('challenge_ciphertext_128B', String(host.env.ciphertextHex || ''));
}

function onPacket(host, pkt) {
  let msg;
  try { msg = JSON.parse(pkt.payload); } catch { return; }

  if (msg.type === 'GET_CHALLENGE') {
    host.send(pkt.fromId, {
      type: 'CHALLENGE_DATA',
      challengeId: host.env.challengeId,
      mode: host.env.mode,
      ivHex: host.env.ivHex,
      ciphertextHex: host.env.ciphertextHex,
      keyPrefix56Hex: host.env.keyPrefix56Hex,
      unknownBits: host.env.unknownBits,
      brief: host.env.brief,
    }, { protocol: pkt.protocol, crypto: pkt.crypto, signatureMode: pkt.signatureMode });
    return;
  }

  if (msg.type === 'SUBMIT_ANSWER' && typeof msg.key56Hex === 'string') {
    if (host.kv.get('solved') === true) {
      host.send(pkt.fromId, { type: 'VERDICT', accepted: false, reason: 'Challenge already solved by ' + String(host.kv.get('winner') || 'another team') }, {
        protocol: pkt.protocol, crypto: pkt.crypto, signatureMode: pkt.signatureMode,
      });
      return;
    }
    const attempts = Number(host.kv.get('attempts') || 0) + 1;
    host.kv.set('attempts', attempts);
    host.metric('submissions', attempts);

    let ptHex;
    try {
      ptHex = host.crypto.desDecrypt(
        String(host.env.ciphertextHex),
        msg.key56Hex,
        String(host.env.mode),
        String(host.env.ivHex)
      );
    } catch {
      host.log('REJECTED malformed key from ' + pkt.fromName, 'warn');
      host.send(pkt.fromId, { type: 'VERDICT', accepted: false, reason: 'Malformed 56-bit hex key' }, {
        protocol: pkt.protocol, crypto: pkt.crypto, signatureMode: pkt.signatureMode,
      });
      return;
    }
    const ptText = host.crypto.hexToAscii(ptHex);
    const scored = host.crypto.scoreEnglish(ptText);

    if (scored.ok) {
      host.kv.set('solved', true);
      host.kv.set('winner', pkt.fromName);
      host.metric('solved', 1);
      host.artifact('recovered_key_56bit', msg.key56Hex);
      host.artifact('recovered_plaintext', scored.text);
      host.callout('CHALLENGE SOLVED by ' + pkt.fromName + '!', 'teal');
      host.log('ACCEPTED answer from ' + pkt.fromName + ' (key=0x' + msg.key56Hex + '): "' + scored.text + '"', 'success');
      if (pkt.interceptedByMitm && pkt.crypto === 'none') {
        host.log('WARNING: Winning answer arrived over plaintext and was exposed to MITM!', 'warn');
        host.artifact('security_warning', 'Plaintext submission intercepted by MITM');
      }
      host.send(pkt.fromId, { type: 'VERDICT', accepted: true, plaintext: scored.text }, {
        protocol: pkt.protocol, crypto: pkt.crypto, signatureMode: pkt.signatureMode,
      });
    } else {
      host.log('REJECTED invalid candidate key 0x' + msg.key56Hex + ' from ' + pkt.fromName, 'warn');
      host.send(pkt.fromId, { type: 'VERDICT', accepted: false, reason: 'Decrypted output is not valid English text' }, {
        protocol: pkt.protocol, crypto: pkt.crypto, signatureMode: pkt.signatureMode,
      });
    }
  }
}`;

export interface ProgramSkeleton {
  id: string;
  labelEn: string;
  labelZh: string;
  code: string;
}

/** Minimal API syntax skeletons — zero pre-baked DES solutions; users invent their own architecture. */
export const NODE_PROGRAM_SKELETONS: ProgramSkeleton[] = [
  {
    id: 'blank',
    labelEn: 'Blank Node Skeleton (API Reference)',
    labelZh: '空白节点模板（API 速查）',
    code: `// Available APIs:
//   host.id / host.name / host.ip / host.now / host.env
//   host.kv.get(k) / host.kv.set(k, v) / host.kv.keys()
//   host.send(targetIdOrIp, objOrString, { protocol, dstPort, crypto, signatureMode })
//   host.log(msg, 'info'|'warn'|'success'|'error') / host.callout(text, tone)
//   host.metric(name, num) / host.artifact(name, str)
//   host.crypto: desEncrypt, desDecrypt, desSearchBatch, scoreEnglish, fnv1a, hexToAscii

function onInit(host) {
  host.log(host.name + ' initialized.');
}

function onTick(host) {
  // Periodic logic: heartbeats, pulling tasks, lease checks, or computing a batch.
}

function onPacket(host, pkt) {
  // Handle incoming packets routed through NetSketch Arena's real L1-L7 pipeline.
}`,
  },
  {
    id: 'service_skeleton',
    labelEn: 'Request/Reply Coordinator Skeleton',
    labelZh: '请求/响应协调节点骨架',
    code: `// Minimal JSON service skeleton — design your own task sharding, lease TTL, or anti-cheat here.
function onInit(host) {
  host.kv.set('nextCursor', 0);
  host.log('Service listening on ' + host.ip);
}

function onPacket(host, pkt) {
  let msg;
  try { msg = JSON.parse(pkt.payload); } catch { return; }
  if (msg.type === 'PING') {
    host.send(pkt.fromId, { type: 'PONG', from: host.id, at: host.now }, {
      protocol: 'HTTPS', crypto: 'tls13-aes-256-gcm', signatureMode: 'ed25519',
    });
  }
}`,
  },
  {
    id: 'worker_skeleton',
    labelEn: 'Periodic Compute Node Skeleton',
    labelZh: '周期拉取/算力节点骨架',
    code: `// Minimal periodic compute node skeleton — connect to your coordinator or P2P peers.
function onInit(host) {
  host.kv.set('busy', false);
}

function onTick(host) {
  if (host.kv.get('busy')) return;
  // Example: query a peer or coordinator node by ID or IP:
  // host.send('contest-judge', { type: 'GET_CHALLENGE' }, { protocol: 'HTTPS', crypto: 'tls13-aes-256-gcm' });
}

function onPacket(host, pkt) {
  let msg;
  try { msg = JSON.parse(pkt.payload); } catch { return; }
  host.log('Received ' + (msg.type || 'message') + ' from ' + pkt.fromName);
}`,
  },
];
