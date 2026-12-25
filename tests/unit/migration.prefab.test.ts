import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { migrateTopologyToV5 } from '../../src/engine/migrations';
import { PipelineRegistry } from '../../src/engine/pipeline/registry';
import { createPrefabFromSelection, instantiatePrefab, BUILTIN_PREFABS } from '../../src/engine/prefab';
import { registerExtensionPack } from '../../src/engine/extensionPack';
import { validateExtensionPack, validateTopologyPayload } from '../../src/engine/topologyValidation';
import { SCENARIO_PRESETS, createEnterprisePreset } from '../../src/engine/presets';
import { NetworkLink } from '../../src/engine/types';
import { makeNode } from './testHelpers';

const req = createRequire(import.meta.url);
const fs = req('node:fs');
const path = req('node:path');
const nodeCrypto = req('node:crypto');
const { createDiagnosticsLogger, sanitizeString, sanitizeValue } = req('../../electron/diagnostics.cjs');
const { createEnterpriseUpdater, compareSemver, parseSimpleYamlManifest, verifyBufferSha256 } = req(
  '../../electron/updater.cjs'
);

describe('Schema Validation, Migrations, Prefabs, Extension Packs, Diagnostics & Updater', () => {
  it('migrates legacy v3 topologies losslessly to v5 with synthesized eth0 interfaces', () => {
    const legacyNode = makeNode({
      id: 'old-r1',
      name: 'OldR1',
      type: 'router',
      ip: '10.1.0.1',
      cidr: '10.1.0.0/24',
      vlanId: 10,
    });
    delete legacyNode.interfaces;
    const migrated = migrateTopologyToV5({
      subnets: [
        {
          id: 's1',
          name: 'S1',
          cidr: '10.1.0.0/24',
          gateway: '10.1.0.1',
          vlanId: 10,
          color: '#2563EB',
          description: '',
        },
      ],
      nodes: [legacyNode],
      links: [],
      walls: [],
    });
    expect(migrated.nodes[0]?.interfaces?.length).toBe(1);
    expect(migrated.nodes[0]?.interfaces?.[0]?.ip).toBe('10.1.0.1');
    expect(migrated.triggers).toEqual([]);
    expect(migrated.assertions).toEqual([]);
    expect(migrated.flows).toEqual([]);
  });

  it('strictly rejects unknown enums, NaN/Infinity coords, bad CIDRs, self-loops & dangling endpoints in JSON import', () => {
    const validNode = makeNode({
      id: 'n1',
      name: 'PC1',
      type: 'pc',
      ip: '192.168.1.10',
      cidr: '192.168.1.0/24',
      x: 10,
      y: 20,
    });
    const validNode2 = makeNode({
      id: 'n2',
      name: 'PC2',
      type: 'pc',
      ip: '192.168.1.11',
      cidr: '192.168.1.0/24',
      x: 100,
      y: 20,
    });
    const validSubnet = {
      id: 's1',
      name: 'LAN',
      cidr: '192.168.1.0/24',
      gateway: '192.168.1.1',
      vlanId: 10,
      color: '#3B82F6',
    };
    const validLink: NetworkLink = {
      id: 'l1',
      sourceId: 'n1',
      targetId: 'n2',
      medium: 'ethernet',
      bandwidthMbps: 1000,
      latencyMs: 1,
      lossRate: 0,
      linkSecurity: 'none',
      active: true,
      jammed: false,
    };

    expect(
      validateTopologyPayload({ subnets: [validSubnet], nodes: [validNode, validNode2], links: [validLink] })
        .ok
    ).toBe(true);
    expect(
      validateTopologyPayload({
        subnets: [validSubnet],
        nodes: [{ ...validNode, type: 'legacy_gw' }],
        links: [],
      }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({
        subnets: [validSubnet],
        nodes: [validNode, validNode2],
        links: [{ ...validLink, medium: 'quantum_cable' }],
      }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({
        subnets: [],
        nodes: [],
        links: [],
        walls: [{ id: 'w1', material: 'vibranium', x1: 0, y1: 0, x2: 10, y2: 10 }],
      }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({ subnets: [], nodes: [{ ...validNode, x: Number.NaN }], links: [] }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({
        subnets: [],
        nodes: [],
        links: [],
        walls: [{ id: 'w1', material: 'concrete', x1: 0, y1: 0, x2: Number.POSITIVE_INFINITY, y2: 10 }],
      }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({ subnets: [{ ...validSubnet, cidr: 'bad-cidr' }], nodes: [], links: [] }).ok
    ).toBe(false);
    expect(
      validateTopologyPayload({ subnets: [], nodes: [validNode], links: [{ ...validLink, targetId: 'n1' }] })
        .ok
    ).toBe(false);
    expect(validateTopologyPayload({ subnets: [], nodes: [validNode], links: [validLink] }).ok).toBe(false);
  });

  it('validates every built-in ScenarioPreset against the strict Topology Schema', () => {
    expect(SCENARIO_PRESETS.length).toBeGreaterThanOrEqual(7);
    for (const preset of SCENARIO_PRESETS) {
      const res = validateTopologyPayload(preset);
      expect(res.ok, `Preset ${preset.id} failed validation: ${res.ok ? '' : res.error}`).toBe(true);
    }
  });

  it('encapsulates selection into Prefab and instantiates repeatedly with conflict-free CIDR & AS remapping', () => {
    const enterprise = createEnterprisePreset();
    const prefab = createPrefabFromSelection({
      name: 'DMZ Block',
      description: 'Test',
      selectedNodeIds: ['fw-blue', 'srv-web'],
      nodes: enterprise.nodes,
      links: enterprise.links,
      subnets: enterprise.subnets,
      walls: [],
    });
    expect(prefab.schema).toBe('netsketch-prefab/v1');
    expect(prefab.nodes.length).toBe(2);
    expect(prefab.links.length).toBe(1);

    const bgpPrefab = BUILTIN_PREFABS[1]!;
    const b1 = instantiatePrefab({
      prefab: bgpPrefab,
      targetX: 600,
      targetY: 300,
      existingNodes: enterprise.nodes,
      existingSubnets: enterprise.subnets,
    });
    const b2 = instantiatePrefab({
      prefab: bgpPrefab,
      targetX: 900,
      targetY: 300,
      existingNodes: [...enterprise.nodes, ...b1.nodes],
      existingSubnets: [...enterprise.subnets, ...b1.subnets],
    });
    expect(b1.allocatedCidrs[0]).not.toBe(b2.allocatedCidrs[0]);
    expect(b1.allocatedAsNumbers[0]).not.toBe(b2.allocatedAsNumbers[0]);
    expect(b1.nodes[0]?.id).not.toBe(b2.nodes[0]?.id);
  });

  it('validates & registers safe Zero-Code ExtensionPacks and blocks XSS or unknown pipeline stages', () => {
    const reg = new PipelineRegistry();
    const goodPack = {
      schema: 'netsketch-pack/v1',
      id: 'pack-waf',
      name: 'Cloud WAF',
      version: '1.0.0',
      author: 'QA',
      description: 'Safe WAF pack',
      devices: [
        {
          id: 'waf_gw',
          label: 'WAF Gateway',
          shortLabel: 'WAF',
          baseType: 'blue_firewall',
          accentColor: '#168A76',
          description: 'WAF',
          stageIds: ['conntrack_acl', 'ips_span'],
        },
      ],
    };
    expect(registerExtensionPack(goodPack, reg).ok).toBe(true);
    expect(reg.getCustomDevice('waf_gw')?.label).toBe('WAF Gateway');

    expect(
      validateExtensionPack({
        ...goodPack,
        devices: [{ ...goodPack.devices[0], iconDataUrl: 'javascript:alert(1)' }],
      }).ok
    ).toBe(false);

    expect(
      validateExtensionPack({
        ...goodPack,
        devices: [{ ...goodPack.devices[0], stageIds: ['eval_arbitrary_js'] }],
      }).ok
    ).toBe(false);
  });

  it('writes rotating structured logs and recursively scrubs Windows paths, secrets, BigInt & circular refs', () => {
    const tmpLogDir = path.resolve(__dirname, '_tmp_diag_test_logs');
    fs.rmSync(tmpLogDir, { recursive: true, force: true });
    try {
      const logger = createDiagnosticsLogger(tmpLogDir, '6.2.0');
      logger.info(
        'test:boot',
        'Loaded from C:\\Users\\AliceSecret\\Desktop\\app token="sk_live_1234567890abcd"'
      );
      const tail = logger.readTail(10);
      expect(tail.length).toBe(1);
      expect(tail[0].message).not.toContain('AliceSecret');
      expect(tail[0].message).not.toContain('sk_live_1234567890abcd');
      expect(tail[0].message).toContain('<USER_HOME>');
      expect(tail[0].message).toContain('<REDACTED>');
      expect(sanitizeString('key is sk_live_1234567890abcd')).toContain('<REDACTED_SECRET>');

      const circ: Record<string, unknown> = {
        filePath: 'C:\\Users\\BobSecret\\Desktop\\crash.json',
        stack: 'Error at C:\\Users\\BobSecret\\src\\main.cjs:42\n  raw="quote\\"inside"',
        big: BigInt('9007199254740993'),
        secret: 'super-secret-value',
      };
      circ.self = circ;
      expect(logger.error('main:crash', 'Uncaught exception', circ)).not.toBeNull();
      const tail2 = logger.readTail(10);
      expect(tail2.length).toBe(2);
      const metaOut = JSON.stringify(tail2[1].meta);
      expect(metaOut).not.toContain('BobSecret');
      expect(metaOut).not.toContain('super-secret-value');
      expect(metaOut).toContain('<USER_HOME>');
      expect(metaOut).toContain('[Circular]');
      expect(metaOut).toContain('9007199254740993');
      expect(sanitizeValue({ token: 'abc' }).token).toBe('<REDACTED>');
      expect(sanitizeString('/Users/bob/project')).toContain('<USER_HOME>');

      const bundle = logger.buildDiagnosticBundle({
        activePresetId: 'enterprise',
        nodes: [],
        links: [],
        subnets: [],
      });
      expect(bundle.schema).toBe('netsketch-diagnostic-bundle/v1');
      expect(bundle.recentLogs.length).toBe(2);
    } finally {
      fs.rmSync(tmpLogDir, { recursive: true, force: true });
    }
  });

  it('supports private intranet JSON/YAML update feeds, semver comparison, SHA-256 & URL scheme allowlist', async () => {
    expect(compareSemver('6.2.0', '6.1.0')).toBe(1);
    expect(compareSemver('6.1.0', '6.1.0')).toBe(0);
    expect(compareSemver('6.0.9', '6.1.0')).toBe(-1);

    const parsedYaml = parseSimpleYamlManifest(
      'version: 6.2.0\npath: NetSketch-Setup-6.2.0.exe\nsha256: abcd1234\n'
    );
    expect(parsedYaml.version).toBe('6.2.0');
    expect(parsedYaml.url).toBe('NetSketch-Setup-6.2.0.exe');

    const payloadBuf = Buffer.from('installer-binary-bytes');
    const goodHash = nodeCrypto.createHash('sha256').update(payloadBuf).digest('hex');
    expect(verifyBufferSha256(payloadBuf, goodHash)).toBe(true);
    expect(verifyBufferSha256(payloadBuf, '0'.repeat(64))).toBe(false);

    const tmpCfgDir = path.resolve(__dirname, '_tmp_updater_test_cfg');
    fs.rmSync(tmpCfgDir, { recursive: true, force: true });
    try {
      const mockFetch = async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            version: '6.2.0',
            url: 'https://updates.corp.internal/6.2.0.exe',
            sha256: goodHash,
          }),
      });
      const upd = createEnterpriseUpdater({
        configDir: tmpCfgDir,
        currentVersion: '6.1.0',
        fetchImpl: mockFetch,
      });
      expect((await upd.checkForUpdates('')).status).toBe('disabled');
      expect(upd.setFeedUrl('https://updates.corp.internal/manifest.json').ok).toBe(true);

      const found = await upd.checkForUpdates();
      expect(found.status).toBe('update_available');
      expect(found.latestVersion).toBe('6.2.0');
      expect(found.downloadUrl).toBe('https://updates.corp.internal/6.2.0.exe');

      const maliciousFetch = async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ version: '6.3.0', url: 'file:///C:/Windows/System32/cmd.exe', sha256: goodHash }),
      });
      const badRes = await createEnterpriseUpdater({
        configDir: tmpCfgDir,
        currentVersion: '6.1.0',
        fetchImpl: maliciousFetch,
      }).checkForUpdates('https://updates.corp.internal/manifest.json');
      expect(badRes.status).toBe('error');
      expect(badRes.error).toContain('unsupported download protocol');

      const relFetch = async () => ({
        ok: true,
        status: 200,
        text: async () => 'version: 6.3.0\npath: NetSketch-Setup-6.3.0.exe\n',
      });
      const relRes = await createEnterpriseUpdater({
        configDir: tmpCfgDir,
        currentVersion: '6.1.0',
        fetchImpl: relFetch,
      }).checkForUpdates('https://updates.corp.internal/releases/latest.yml');
      expect(relRes.status).toBe('update_available');
      expect(relRes.downloadUrl).toBe('https://updates.corp.internal/releases/NetSketch-Setup-6.3.0.exe');
    } finally {
      fs.rmSync(tmpCfgDir, { recursive: true, force: true });
    }
  });
});
