import React, { useState } from 'react';
import { FileCode2, Play, Download, AlertTriangle } from 'lucide-react';
import { exportTopologyToDsl, parseTopologyDsl } from '../../engine/topologyDsl';
import { ScenarioPreset } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedSubnetName } from '../../i18n/detectLocale';

interface TopologyDslPanelProps {
  onLoadPreset: (preset: ScenarioPreset) => void;
}

const SAMPLE_DSL = `name: Multi-AS-Fabric-Lab
subnets:
  - id: sub-core | name: Core-AS65100 | cidr: 10.10.0.0/24 | gw: 10.10.0.1 | vlan: 10 | as: 65100 | ipv6: 2001:db8:10::/48
  - id: sub-edge | name: Edge-AS65200 | cidr: 192.168.50.0/24 | gw: 192.168.50.1 | vlan: 20 | as: 65200
nodes:
  - id: core-rr | type: router | ip: 10.10.0.1 | cidr: 10.10.0.0/24 | as: 65100 | rr: true | ipv6: 2001:db8:10::1
  - id: srv[1..2] | type: server | ip: 10.10.0.10 | cidr: 10.10.0.0/24 | gw: 10.10.0.1
  - id: edge-nat | type: router | ip: 192.168.50.1 | cidr: 192.168.50.0/24 | as: 65200 | nat: 203.0.113.50
  - id: host[1..6] | type: pc | ip: 192.168.50.10 | cidr: 192.168.50.0/24 | gw: 192.168.50.1
links:
  - core-rr -- edge-nat | medium: fiber_wan | bw: 1000 | latency: 5
  - core-rr -- srv[1..2] | medium: ethernet | bw: 1000 | latency: 1
  - edge-nat -- host[1..6] | medium: ethernet | bw: 100 | latency: 2`;

export const TopologyDslPanel: React.FC<TopologyDslPanelProps> = ({ onLoadPreset }) => {
  const bi = useBi();
  const locale = useLocale();
  const [dslText, setDslText] = useState(SAMPLE_DSL);
  const [error, setError] = useState<string | null>(null);

  const handleExportCurrent = () => {
    const topo = useTopologyStore.getState();
    const localizedSubnets = topo.subnets.map((s) => ({
      ...s,
      name: getLocalizedSubnetName(s.name, locale),
    }));
    setDslText(
      exportTopologyToDsl(topo.activePresetId || 'custom-topology', localizedSubnets, topo.nodes, topo.manualLinks)
    );
    setError(null);
  };

  const handleApplyDsl = () => {
    const parsed = parseTopologyDsl(dslText);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onLoadPreset({
      id: `dsl-${Date.now().toString(36)}`,
      name: parsed.data.name,
      subtitle: `${parsed.data.nodes.length} nodes · ${parsed.data.links.length} links (DSL)`,
      description: 'Generated from declarative Topology-as-Code DSL',
      subnets: parsed.data.subnets,
      nodes: parsed.data.nodes,
      links: parsed.data.links,
      walls: [],
      flows: [],
      triggers: [],
      assertions: [],
    });
  };

  return (
    <div className="sketch-card stack-xs">
      <div className="section-label">
        <span>
          <FileCode2 size={12} style={{ verticalAlign: -2 }} />{' '}
          {bi('Topology-as-Code (YAML / DSL Generator)', '声明式拓扑脚本 (YAML / DSL 一键建网)')}
        </span>
        <span className="tag blue">IaC</span>
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
        {bi(
          'Define large topologies with range expansion (e.g. host[1..20]), BGP AS/RR, NAT, IPv6, and links—or export the live canvas to shareable text.',
          '支持区间批量展开（如 host[1..20]）、BGP AS/RR、NAT、IPv6 与链路定义，一键生成百节点级复杂拓扑，或导出当前画布分享。'
        )}
      </div>

      <textarea
        className="sketch-textarea mono-xs"
        rows={10}
        spellCheck={false}
        value={dslText}
        onChange={(e) => setDslText(e.target.value)}
        style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, lineHeight: 1.4 }}
      />

      {error && (
        <div style={{ color: 'var(--red)', fontSize: 11, fontWeight: 700 }}>
          <AlertTriangle size={12} style={{ verticalAlign: -2 }} /> {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <button className="sketch-btn primary" style={{ flex: 2 }} onClick={handleApplyDsl}>
          <Play size={12} /> {bi('Build Topology from DSL', '按 DSL 一键生成拓扑')}
        </button>
        <button className="sketch-btn" style={{ flex: 1 }} onClick={handleExportCurrent}>
          <Download size={12} /> {bi('Export Canvas', '导出当前画布')}
        </button>
      </div>
    </div>
  );
};
