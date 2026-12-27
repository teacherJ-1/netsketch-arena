import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import {
  bytesToHex,
  desBytesToKey56,
  desDecrypt,
  desEncrypt,
  desKey56ToBytes,
  hexToBytes,
} from '../../src/engine/crypto/desCore';
import { encodeChallenge128, scoreEnglishPlaintext } from '../../src/engine/crypto/plaintextScorer';
import {
  CONTEST_JUDGE_PROGRAM,
  generateDesChallengeProblem,
  NodeInboundPacket,
  NodeRuntimeAction,
  NodeSandboxHost,
  validateNodeProgramCode,
} from '../../src/engine/nodeRuntime';
import { handleLanBridgeRequest } from '../../src/hooks/lanBridgeHandler';
import { useTopologyStore } from '../../src/store/topologyStore';
import { useNodeRuntimeStore } from '../../src/store/nodeRuntimeStore';

const require = createRequire(import.meta.url);

describe('FIPS 46-3 DES Core Primitives', () => {
  it('matches official NIST FIPS 46-3 DES ECB test vectors and odd-parity key bijection', () => {
    const key1 = hexToBytes('133457799bbcdff1');
    const pt1 = hexToBytes('0123456789abcdef');
    const ct1 = desEncrypt(pt1, key1, 'ECB');
    expect(bytesToHex(ct1)).toBe('85e813540f0ab405');
    expect(bytesToHex(desDecrypt(ct1, key1, 'ECB'))).toBe('0123456789abcdef');

    const key2 = hexToBytes('0101010101010101');
    const pt2 = hexToBytes('95f8a5e5dd31d900');
    expect(bytesToHex(desEncrypt(pt2, key2, 'ECB'))).toBe('8000000000000000');

    const k56 = 0x00ab12cd34ef56n;
    const key8 = desKey56ToBytes(k56);
    for (const b of key8) {
      let bits = 0;
      for (let i = 0; i < 8; i++) bits += (b >>> i) & 1;
      expect(bits % 2).toBe(1);
    }
    expect(desBytesToKey56(key8)).toBe(k56);

    const iv = hexToBytes('0f1e2d3c4b5a6978');
    const pt128 = encodeChallenge128('Creative sandbox users design their own distributed architectures.');
    const ct128 = desEncrypt(pt128, key8, 'CBC', iv);
    const dec = desDecrypt(ct128, key8, 'CBC', iv);
    expect(scoreEnglishPlaintext(dec).ok).toBe(true);
    expect(scoreEnglishPlaintext(dec).text).toBe('Creative sandbox users design their own distributed architectures.');
  });
});

describe('General Programmable Node Sandbox Runtime', () => {
  it('blocks unsafe host globals outside strings while permitting them inside quoted payloads', () => {
    expect(validateNodeProgramCode('function onTick(h) { fetch("http://evil"); }').ok).toBe(false);
    expect(validateNodeProgramCode('function onTick(h) { window.alert(1); }').ok).toBe(false);
    expect(validateNodeProgramCode('function onTick(h) { Reflect.get({}, "a"); }').ok).toBe(false);
    expect(validateNodeProgramCode('function onTick(h) { postMessage({ fake: true }); }').ok).toBe(false);
    expect(validateNodeProgramCode('function onTick(h) { globalThis.x = 1; }').ok).toBe(false);
    expect(validateNodeProgramCode('function onTick(h) { self.close(); }').ok).toBe(false);
    expect(validateNodeProgramCode('function onPacket(h, p) { if (p.payload.includes("fetch")) h.log("ok"); }').ok).toBe(
      true
    );
  });

  it('lets users invent completely different architectures (Leaderless P2P) against the neutral Contest Judge', () => {
    const { problem, secretKey56HexForTestsOnly } = generateDesChallengeProblem({
      sentence: 'Leaderless peer to peer volunteers recover the secret DES key without a master.',
      mode: 'CBC',
      unknownBits: 10,
      fixedOffset: 680,
    });

    const sandbox = new NodeSandboxHost();
    // Neutral Contest Judge holds ONLY the public problem ciphertext — never the secret key.
    expect(
      sandbox.deploy({
        nodeId: 'contest-judge',
        name: 'Contest-Judge',
        ip: '203.0.113.99',
        code: CONTEST_JUDGE_PROGRAM,
        env: { ...problem },
      }).ok
    ).toBe(true);

    // User-authored custom Leaderless P2P solution (stride partitioning by peer slot, zero Master server!).
    const userP2pCode = `
      function onInit(host) {
        host.kv.set('cursor', Number(host.env.slot || 0) * 256);
        host.send('contest-judge', { type: 'GET_CHALLENGE' }, { protocol: 'HTTPS', crypto: 'tls13-aes-256-gcm' });
      }
      function onPacket(host, pkt) {
        const msg = JSON.parse(pkt.payload);
        if (msg.type === 'CHALLENGE_DATA') {
          host.kv.set('challenge', msg);
        } else if (msg.type === 'VERDICT' && msg.accepted) {
          host.kv.set('done', true);
          host.artifact('verdict', 'ACCEPTED');
        }
      }
      function onTick(host) {
        const ch = host.kv.get('challenge');
        if (!ch || host.kv.get('done')) return;
        const start = Number(host.kv.get('cursor') || 0);
        const res = host.crypto.desSearchBatch({
          ciphertextHex: ch.ciphertextHex,
          mode: ch.mode,
          ivHex: ch.ivHex,
          keyPrefix56Hex: ch.keyPrefix56Hex,
          startOffset: start,
          count: 256,
        });
        host.kv.set('cursor', start + 512); // stride across 2 peers
        if (res.candidates.length > 0) {
          host.send('contest-judge', { type: 'SUBMIT_ANSWER', key56Hex: res.candidates[0].key56Hex }, {
            protocol: 'HTTPS', crypto: 'tls13-aes-256-gcm', signatureMode: 'ed25519',
          });
        }
      }
    `;

    const queue: NodeInboundPacket[] = [];
    const routeActions = (fromId: string, actions: NodeRuntimeAction[]) => {
      for (const a of actions) {
        if (a.type === 'send') {
          queue.push({
            fromId,
            fromName: fromId,
            fromIp: '192.168.10.10',
            toId: a.target,
            protocol: a.protocol ?? 'HTTPS',
            dstPort: a.dstPort ?? 443,
            payload: a.payload,
            crypto: a.crypto ?? 'tls13-aes-256-gcm',
            signatureMode: a.signatureMode ?? 'ed25519',
            interceptedByMitm: false,
          });
        }
      }
    };

    const d0 = sandbox.deploy({ nodeId: 'peer-0', name: 'Peer-0', ip: '192.168.10.10', code: userP2pCode, env: { slot: 0 } });
    const d1 = sandbox.deploy({ nodeId: 'peer-1', name: 'Peer-1', ip: '172.16.20.11', code: userP2pCode, env: { slot: 1 } });
    expect(d0.ok && d1.ok).toBe(true);
    routeActions('peer-0', d0.actions);
    routeActions('peer-1', d1.actions);

    let judgeSolved = false;
    let recoveredKey = '';
    for (let round = 0; round < 6 && !judgeSolved; round++) {
      while (queue.length > 0) {
        const pkt = queue.shift()!;
        const out = sandbox.deliverPacket(pkt.toId, pkt);
        expect(out.ok).toBe(true);
        if (pkt.toId === 'contest-judge' && out.kv.solved === true) {
          judgeSolved = true;
          const art = out.actions.find((a) => a.type === 'artifact' && a.key === 'recovered_key_56bit');
          if (art && art.type === 'artifact') recoveredKey = art.value;
        }
        routeActions(pkt.toId, out.actions);
      }
      if (!judgeSolved) {
        for (const pid of ['peer-0', 'peer-1']) {
          const out = sandbox.tick(pid);
          expect(out.ok).toBe(true);
          routeActions(pid, out.actions);
        }
      }
    }

    expect(judgeSolved).toBe(true);
    expect(recoveredKey).toBe(secretKey56HexForTestsOnly);
  });
});

describe('Generic Electron LAN Programmable Node Bridge', () => {
  it('deploys arbitrary user-authored node scripts to a LAN browser worker and routes emitted actions', async () => {
    const { createLanNodeBridge } = require('../../electron/lanNodeBridge.cjs');
    const { problem, secretKey56HexForTestsOnly } = generateDesChallengeProblem({
      sentence: 'Real LAN browser devices run any user script deployed from NetSketch Arena.',
      mode: 'CBC',
      unknownBits: 9,
      fixedOffset: 123,
    });

    const customUserProgram = {
      name: 'User-Custom-LAN-Script',
      tickMs: 200,
      env: { ...problem },
      code: `
        function onTick(host) {
          const res = host.crypto.desSearchBatch({
            ciphertextHex: host.env.ciphertextHex,
            mode: host.env.mode,
            ivHex: host.env.ivHex,
            keyPrefix56Hex: host.env.keyPrefix56Hex,
            startOffset: 0,
            count: 256,
          });
          host.metric('tested', res.tested);
          if (res.candidates.length > 0) {
            host.send('contest-judge', { type: 'SUBMIT_ANSWER', key56Hex: res.candidates[0].key56Hex });
          }
        }
      `,
    };

    let receivedActions: NodeRuntimeAction[] = [];
    let responseHandler: ((_evt: unknown, msg: { reqId: string; body: unknown }) => void) | null = null;
    const fakeIpcMain = {
      on: (_ch: string, fn: (_evt: unknown, msg: { reqId: string; body: unknown }) => void) => {
        responseHandler = fn;
      },
    };
    const fakeWebContents = {
      isDestroyed: () => false,
      send: (_ch: string, req: { reqId: string; action: string; payload: Record<string, unknown> }) => {
        if (req.action === 'register') {
          responseHandler?.(null, { reqId: req.reqId, body: { ok: true, ip: '172.16.20.100' } });
        } else if (req.action === 'poll') {
          responseHandler?.(null, {
            reqId: req.reqId,
            body: { computeRunning: true, program: customUserProgram, packets: [] },
          });
        } else if (req.action === 'actions') {
          const out = req.payload.outcome as { actions?: NodeRuntimeAction[] };
          receivedActions = out.actions ?? [];
          responseHandler?.(null, { reqId: req.reqId, body: { ok: true } });
        }
      },
    };

    const bridge = createLanNodeBridge({
      ipcMain: fakeIpcMain,
      getTargetWebContents: () => fakeWebContents,
      logger: null,
    });

    const st = await bridge.start(0);
    try {
      expect((await fetch(`http://127.0.0.1:${st.port}/?t=invalid`)).status).toBe(403);
      const html = await (await fetch(`http://127.0.0.1:${st.port}/?t=${st.token}`)).text();
      expect(html).toContain('NetSketch LAN Sandbox Node');

      const workerMatch = html.match(/const WORKER_SRC = ("[^\n]+");/);
      expect(workerMatch).not.toBeNull();
      const workerCode = JSON.parse(workerMatch![1]!) as string;

      type LanReply = {
        reqId: string;
        outcome: { ok: boolean; error: string | null; actions: NodeRuntimeAction[]; kv: Record<string, unknown> };
      };
      const replies: LanReply[] = [];
      const mockSelf: {
        postMessage: (d: LanReply) => void;
        onmessage?: (e: { data: unknown }) => void;
      } = {
        postMessage: (d) => {
          replies.push(d);
        },
      };
      new Function('self', 'performance', workerCode)(mockSelf, { now: () => Date.now() });

      const hdrs = { 'Content-Type': 'application/json', 'X-Bridge-Token': st.token };
      const regRes = (await (
        await fetch(`http://127.0.0.1:${st.port}/api/register`, {
          method: 'POST',
          headers: hdrs,
          body: JSON.stringify({ nodeId: 'lan-phone-1', name: 'Phone-1' }),
        })
      ).json()) as { ok: boolean; nodeSecret: string };
      expect(regRes.ok).toBe(true);
      expect(regRes.nodeSecret).toBeTruthy();

      const authHdrs = { ...hdrs, 'X-Node-Secret': regRes.nodeSecret };
      const polled = (await (
        await fetch(`http://127.0.0.1:${st.port}/api/poll`, {
          method: 'POST',
          headers: authHdrs,
          body: JSON.stringify({ nodeId: 'lan-phone-1' }),
        })
      ).json()) as { program: typeof customUserProgram };

      // Deploy user's custom script into the extracted generic browser worker and tick it
      mockSelf.onmessage!({
        data: {
          reqId: 'r1',
          type: 'DEPLOY',
          nodeId: 'lan-phone-1',
          name: 'Phone-1',
          ip: '172.16.20.100',
          code: polled.program.code,
          env: polled.program.env,
        },
      });
      expect(replies.at(-1)?.outcome.ok).toBe(true);

      mockSelf.onmessage!({ data: { reqId: 'r2', type: 'TICK', nowMs: Date.now() } });
      const tickReply = replies.at(-1);
      expect(tickReply?.outcome.ok).toBe(true);

      await fetch(`http://127.0.0.1:${st.port}/api/actions`, {
        method: 'POST',
        headers: authHdrs,
        body: JSON.stringify({ nodeId: 'lan-phone-1', outcome: tickReply!.outcome }),
      });

      const sendAct = receivedActions.find((a) => a.type === 'send');
      expect(sendAct).toBeTruthy();
      expect(sendAct?.type === 'send' && JSON.parse(sendAct.payload).key56Hex).toBe(secretKey56HexForTestsOnly);
    } finally {
      await bridge.stop();
    }
  });

  it('enforces strict nodeId <-> clientIp ownership in handleLanBridgeRequest (prevents spoofing canvas nodes)', () => {
    const replies: Array<{ reqId: string; body: Record<string, unknown> }> = [];
    const actionsHandled: string[] = [];
    const lanInboxRef = { current: new Map<string, NodeInboundPacket[]>() };
    const existingCanvasNodeId = useTopologyStore.getState().nodes[0]!.id;
    useNodeRuntimeStore.getState().resetAllRuntime();

    const deps = {
      lanInboxRef,
      handleActions: (src: string) => actionsHandled.push(src),
      reply: (reqId: string, body: Record<string, unknown>) => replies.push({ reqId, body }),
    };

    // 1. Attempting to register using an existing non-LAN canvas nodeId must be rejected
    handleLanBridgeRequest(
      { reqId: 'r-hijack-reg', action: 'register', payload: { nodeId: existingCanvasNodeId, name: 'Spoof' }, clientIp: '192.168.1.50' },
      deps
    );
    expect(replies.at(-1)?.body.ok).toBe(false);

    // 2. Attempting to submit actions for an unregistered or canvas nodeId must be rejected
    handleLanBridgeRequest(
      {
        reqId: 'r-hijack-act',
        action: 'actions',
        payload: { nodeId: existingCanvasNodeId, outcome: { actions: [{ type: 'log', level: 'info', text: 'spoofed' }] } },
        clientIp: '192.168.1.50',
      },
      deps
    );
    expect(replies.at(-1)?.body.ok).toBe(false);
    expect(actionsHandled).toHaveLength(0);

    // 3. Legitimate LAN node registration + mismatched IP spoof rejection + matching IP success
    const legitId = `lan-test-${Date.now()}`;
    handleLanBridgeRequest(
      { reqId: 'r-ok-reg', action: 'register', payload: { nodeId: legitId, name: 'Phone-OK' }, clientIp: '192.168.1.50' },
      deps
    );
    expect(replies.at(-1)?.body.ok).toBe(true);

    handleLanBridgeRequest(
      {
        reqId: 'r-other-ip',
        action: 'actions',
        payload: { nodeId: legitId, outcome: { actions: [{ type: 'log', level: 'info', text: 'from-other-ip' }] } },
        clientIp: '192.168.1.99',
      },
      deps
    );
    expect(replies.at(-1)?.body.ok).toBe(false);
    expect(actionsHandled).toHaveLength(0);

    handleLanBridgeRequest(
      {
        reqId: 'r-ok-act',
        action: 'actions',
        payload: { nodeId: legitId, outcome: { actions: [{ type: 'log', level: 'info', text: 'legit' }] } },
        clientIp: '192.168.1.50',
      },
      deps
    );
    expect(replies.at(-1)?.body.ok).toBe(true);
    expect(actionsHandled).toEqual([legitId]);
  });
});
