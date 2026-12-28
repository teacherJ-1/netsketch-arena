import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import {
  asciiToHex,
  createNodeCryptoToolkit,
  fnv1aHex,
  hexToAscii,
} from '../../src/engine/nodeRuntime/cryptoToolkit';
import { DiscreteSimEngine } from '../../src/worker/discreteClock';
import type { TrafficFlowSpec } from '../../src/engine/types';

interface AppProtocolModule {
  APP_ORIGIN: string;
  APP_CSP: string;
  registerAppProtocolScheme: (protocol: {
    registerSchemesAsPrivileged: (
      schemes: Array<{ scheme: string; privileges: Record<string, boolean> }>
    ) => void;
  }) => void;
  installAppProtocolHandler: (
    protocol: { handle: (scheme: string, handler: (req: { url: string }) => Promise<Response>) => void },
    distDir: string
  ) => void;
  isDirActuallyWritable: (dirPath: string) => boolean;
}

const require = createRequire(import.meta.url);
const appProtocol = require('../../electron/appProtocol.cjs') as AppProtocolModule;

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows file lock during test cleanup
      }
    }
  }
});

describe('MS-013: Electron appProtocol.cjs Main-App CSP & Traversal Security', () => {
  it('enforces strict APP_CSP without unsafe-eval', () => {
    expect(appProtocol.APP_ORIGIN).toBe('app://netsketch');
    expect(appProtocol.APP_CSP).not.toContain('unsafe-eval');
    expect(appProtocol.APP_CSP).toContain("script-src 'self' app: blob:");
    expect(appProtocol.APP_CSP).toContain("worker-src 'self' app: blob:");
  });

  it('registers privileged app:// scheme without bypassCSP', () => {
    const registered: Array<{ scheme: string; privileges: Record<string, boolean> }> = [];
    appProtocol.registerAppProtocolScheme({
      registerSchemesAsPrivileged: (schemes) => {
        registered.push(...schemes);
      },
    });
    expect(registered).toHaveLength(1);
    const entry = registered[0];
    expect(entry?.scheme).toBe('app');
    expect(entry?.privileges['standard']).toBe(true);
    expect(entry?.privileges['secure']).toBe(true);
    expect(entry?.privileges['corsEnabled']).toBe(true);
    expect(entry?.privileges['bypassCSP']).toBeUndefined();
  });

  it('serves index.html with hardened CSP + nosniff and blocks path traversal from reading parent files', async () => {
    const parentDir = makeTempDir('ns-app-proto-parent-');
    const distDir = path.join(parentDir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(parentDir, 'secret.txt'), 'TOP_SECRET_OUTSIDE_DIST');
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>ok</body></html>');
    fs.writeFileSync(path.join(distDir, 'bundle.js'), 'console.log(1);');

    let handler: ((req: { url: string }) => Promise<Response>) | null = null;
    appProtocol.installAppProtocolHandler(
      {
        handle: (scheme, fn) => {
          expect(scheme).toBe('app');
          handler = fn;
        },
      },
      distDir
    );
    expect(handler).not.toBeNull();
    const invoke = handler!;

    const htmlResp = await invoke({ url: 'app://netsketch/' });
    expect(htmlResp.status).toBe(200);
    expect(htmlResp.headers.get('Content-Security-Policy')).toBe(appProtocol.APP_CSP);
    expect(htmlResp.headers.get('Content-Security-Policy')).not.toContain('unsafe-eval');
    expect(htmlResp.headers.get('X-Content-Type-Options')).toBe('nosniff');

    const jsResp = await invoke({ url: 'app://netsketch/bundle.js' });
    expect(jsResp.status).toBe(200);
    expect(jsResp.headers.get('Content-Type')).toBe('application/javascript; charset=utf-8');
    expect(jsResp.headers.get('Content-Security-Policy')).toBeNull();

    const traversalResp = await invoke({ url: 'app://netsketch/%2e%2e/secret.txt' });
    expect([403, 404]).toContain(traversalResp.status);
    expect(await traversalResp.text()).not.toContain('TOP_SECRET_OUTSIDE_DIST');

    const missingResp = await invoke({ url: 'app://netsketch/does-not-exist.js' });
    expect(missingResp.status).toBe(404);
  });

  it('verifies writable directory probe creates and cleans temp marker cleanly', () => {
    const dir = makeTempDir('ns-writable-');
    expect(appProtocol.isDirActuallyWritable(dir)).toBe(true);
    expect(fs.readdirSync(dir)).toHaveLength(0);
  });
});

describe('MS-013: NodeCryptoToolkit Pure Deterministic Utilities', () => {
  const toolkit = createNodeCryptoToolkit();

  it('expands 56-bit DES key to 64-bit odd-parity hex and rejects invalid hex', () => {
    const key64 = toolkit.desKey56ToBytesHex('0x0123456789abcd');
    expect(key64).toHaveLength(16);
    expect(() => toolkit.desKey56ToBytesHex('not-hex!')).toThrow('Invalid 56-bit hex key');
  });

  it('round-trips DES CBC and ECB encrypt/decrypt cleanly', () => {
    const ptHex = asciiToHex('NetSketchArena16');
    const ivHex = '0102030405060708';
    const key56 = '00112233445566';

    const ctCbc = toolkit.desEncrypt(ptHex, key56, 'CBC', ivHex);
    expect(toolkit.desDecrypt(ctCbc, key56, 'CBC', ivHex)).toBe(ptHex);

    const ctEcb = toolkit.desEncrypt(ptHex, key56, 'ECB');
    expect(toolkit.desDecrypt(ctEcb, key56, 'ECB')).toBe(ptHex);
  });

  it('validates printable ASCII hex, English scoring, challenge encoding and FNV-1a helpers', () => {
    const encoded = toolkit.encodeChallenge128Hex('The secret network security challenge');
    expect(encoded.length).toBeGreaterThanOrEqual(32);
    expect(toolkit.isPrintableAsciiHex(asciiToHex('Hello'))).toBe(true);
    expect(toolkit.isPrintableAsciiHex('000102')).toBe(false);
    expect(toolkit.isPrintableAsciiHex('')).toBe(false);

    const scored = toolkit.scoreEnglish('The secret network security challenge plaintext');
    expect(scored.ok).toBe(true);
    expect(scored.score).toBeGreaterThanOrEqual(60);

    expect(hexToAscii(asciiToHex('TLS-1.3'))).toBe('TLS-1.3');
    expect(toolkit.fnv1a('netsketch')).toBe(fnv1aHex('netsketch'));
    expect(
      toolkit.desSearchBatch({ ciphertextHex: '0011', keyPrefix56Hex: '00', startOffset: 0, count: 4 }).tested
    ).toBe(0);
  });
});

describe('MS-013: DiscreteSimEngine Pure Flow & DVR Control', () => {
  it('supports flow upsert, replacement, removal, bounded packet observation and DVR reset', () => {
    const engine = new DiscreteSimEngine();
    const flowA: TrafficFlowSpec = {
      id: 'flow-a',
      name: 'Telemetry Stream',
      sourceIds: ['n1'],
      targetId: 'n2',
      protocol: 'HTTPS',
      dstPort: 443,
      rateMbps: 25,
      crypto: 'tls13-aes-256-gcm',
      active: true,
    };

    engine.upsertFlow(flowA);
    expect(engine.flows).toHaveLength(1);

    engine.upsertFlow({ ...flowA, rateMbps: 50 });
    expect(engine.flows).toHaveLength(1);
    expect(engine.flows[0]?.rateMbps).toBe(50);

    for (let i = 0; i < 40; i++) {
      engine.observePacket({
        protocol: 'HTTPS',
        payload: `GET /probe/${i}`,
        srcNodeId: 'n1',
        dstNodeId: 'n2',
      });
    }

    engine.stepTick();
    expect(engine.tick).toBe(1);
    expect(Array.isArray(engine.getDvrEvents())).toBe(true);

    engine.removeFlow('flow-a');
    expect(engine.flows).toHaveLength(0);

    engine.resetDvr();
    expect(engine.tick).toBe(0);
    expect(engine.getDvrEvents()).toHaveLength(0);
  });
});
