import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BgpPeerConfig, BgpRelationship, DnatRule, HostNode, RouteEntry } from '../../engine/types';
import { useBi } from '../../i18n';

interface HostBgpNatSectionProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
  onReconvergeBgp?: () => void;
}

export const HostBgpNatSection: React.FC<HostBgpNatSectionProps> = ({
  node,
  allNodes,
  onUpdateNode,
  onReconvergeBgp,
}) => {
  const bi = useBi();

  // Manual Static Route inputs
  const [rtCidr, setRtCidr] = useState('10.99.0.0/24');
  const [rtNextHop, setRtNextHop] = useState(node.gateway);
  const [rtMetric, setRtMetric] = useState(10);

  // Manual BGP Peer inputs
  const [peerNodeId, setPeerNodeId] = useState('');
  const [peerRel, setPeerRel] = useState<BgpRelationship>('peer');
  const [peerRrClient, setPeerRrClient] = useState(false);

  // DNAT Port Forwarding inputs
  const [dnatExtPort, setDnatExtPort] = useState('8080');
  const [dnatIntIp, setDnatIntIp] = useState('192.168.10.10');
  const [dnatIntPort, setDnatIntPort] = useState('80');
  const [dnatProto, setDnatProto] = useState<'TCP' | 'UDP' | 'ANY'>('TCP');

  useEffect(() => {
    setRtNextHop(node.gateway);
    setPeerNodeId('');
    setPeerRrClient(false);
  }, [node.id, node.gateway]);

  const candidatePeers = allNodes.filter((n) => n.id !== node.id && n.asNumber !== undefined);

  return (
    <div className="stack-sm">
      {/* Editable Static Routes */}
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>{bi(`Static & Dynamic Routes (${node.routes.length})`, `静态与动态路由表 (${node.routes.length})`)}</span>
        </div>
        <div className="row-xs">
          <input
            className="sketch-input mono-xs"
            style={{ flex: 1 }}
            value={rtCidr}
            onChange={(e) => setRtCidr(e.target.value)}
            placeholder="Dst CIDR"
          />
          <input
            className="sketch-input mono-xs"
            style={{ width: 92 }}
            value={rtNextHop}
            onChange={(e) => setRtNextHop(e.target.value)}
            placeholder="Next Hop"
          />
          <input
            type="number"
            min={1}
            max={255}
            className="sketch-input mono-xs"
            style={{ width: 46 }}
            value={rtMetric}
            onChange={(e) => setRtMetric(Math.max(1, Number(e.target.value) || 10))}
          />
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              const dst = rtCidr.trim();
              const nh = rtNextHop.trim();
              if (!dst || !nh) return;
              const entry: RouteEntry = {
                destinationCidr: dst,
                nextHop: nh,
                interfaceName: 'eth0',
                metric: rtMetric,
                proto: 'S',
              };
              onUpdateNode(node.id, {
                routes: [...node.routes.filter((r) => !(r.proto === 'S' && r.destinationCidr === dst)), entry],
              });
            }}
          >
            <Plus size={11} />
          </button>
        </div>
        <div className="stack-xs" style={{ maxHeight: 130, overflowY: 'auto' }}>
          {node.routes.map((r, i) => (
            <div key={`${r.destinationCidr}-${r.nextHop}-${i}`} className="sub-row-card row-between mono-xs">
              <span>
                <b>[{r.proto || 'S'}]</b> {r.destinationCidr} via {r.nextHop} (m={r.metric})
              </span>
              <button
                className="sketch-btn sm danger"
                style={{ padding: '1px 5px' }}
                onClick={() => onUpdateNode(node.id, { routes: node.routes.filter((_, j) => j !== i) })}
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Editable SNAT / PAT + DNAT Port Forwarding */}
      <div className="sketch-card amber-tint stack-xs">
        <div className="section-label">
          <span>{bi('NAT / PAT & DNAT Port Forwarding', 'NAT 出口与 DNAT 端口映射')}</span>
          <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(node.natEnabled)}
              onChange={(e) =>
                onUpdateNode(node.id, {
                  natEnabled: e.target.checked,
                  natPublicIp: node.natPublicIp || '203.0.113.10',
                })
              }
            />
            {bi('Enable SNAT', '启用 SNAT')}
          </label>
        </div>

        <div className="field-row">
          <label>{bi('NAT Public Exit IPv4', 'NAT 公网出口 IP')}</label>
          <input
            className="sketch-input mono-xs"
            value={node.natPublicIp || ''}
            onChange={(e) => onUpdateNode(node.id, { natPublicIp: e.target.value.trim() || undefined })}
            placeholder="203.0.113.10"
          />
        </div>

        <div className="field-row">
          <label>{bi('Add DNAT Port Forward (ExtPort -> IntIP:IntPort)', '新增 DNAT 端口映射 (公网端口 → 内网IP:端口)')}</label>
          <div className="row-xs">
            <input
              type="number"
              className="sketch-input mono-xs"
              style={{ width: 56 }}
              value={dnatExtPort}
              onChange={(e) => setDnatExtPort(e.target.value)}
              placeholder="Ext"
            />
            <input
              className="sketch-input mono-xs"
              style={{ flex: 1 }}
              value={dnatIntIp}
              onChange={(e) => setDnatIntIp(e.target.value)}
              placeholder="192.168.10.10"
            />
            <input
              type="number"
              className="sketch-input mono-xs"
              style={{ width: 52 }}
              value={dnatIntPort}
              onChange={(e) => setDnatIntPort(e.target.value)}
              placeholder="Int"
            />
            <select
              className="sketch-select"
              style={{ width: 56, fontSize: 10 }}
              value={dnatProto}
              onChange={(e) => setDnatProto(e.target.value as 'TCP' | 'UDP' | 'ANY')}
            >
              <option value="TCP">TCP</option>
              <option value="UDP">UDP</option>
              <option value="ANY">ANY</option>
            </select>
            <button
              className="sketch-btn sm primary"
              onClick={() => {
                const ep = Number(dnatExtPort);
                const ip = dnatIntIp.trim();
                const ipPort = Number(dnatIntPort);
                if (!ep || !ip || !ipPort) return;
                const rule: DnatRule = {
                  id: `dnat-${Date.now()}`,
                  externalPort: ep,
                  internalIp: ip,
                  internalPort: ipPort,
                  protocol: dnatProto,
                  enabled: true,
                };
                onUpdateNode(node.id, { dnatRules: [...(node.dnatRules ?? []), rule] });
              }}
            >
              <Plus size={11} />
            </button>
          </div>
        </div>

        {(node.dnatRules ?? []).map((dr) => (
          <div key={dr.id} className="sub-row-card row-between mono-xs">
            <span>
              <b>DNAT [{dr.protocol}]</b> :{dr.externalPort} → {dr.internalIp}:{dr.internalPort}
            </span>
            <button
              className="sketch-btn sm danger"
              style={{ padding: '1px 5px' }}
              onClick={() =>
                onUpdateNode(node.id, { dnatRules: (node.dnatRules ?? []).filter((x) => x.id !== dr.id) })
              }
            >
              <Trash2 size={10} />
            </button>
          </div>
        ))}
      </div>

      {/* Add BGP Peer / iBGP Route Reflector */}
      <div className="sketch-card teal-tint stack-xs">
        <div className="section-label">
          <span>{bi('Add eBGP / iBGP Peer & RR', '手动添加 BGP 邻居与路由反射器 (RR)')}</span>
          <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(node.bgpRouteReflector)}
              onChange={(e) => {
                onUpdateNode(node.id, { bgpRouteReflector: e.target.checked, bgpEnabled: true });
                onReconvergeBgp?.();
              }}
            />
            {bi('iBGP RR', '启用 RR')}
          </label>
        </div>

        <div className="row-xs">
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={peerNodeId}
            onChange={(e) => setPeerNodeId(e.target.value)}
          >
            <option value="">{bi('-- Select BGP Peer Node --', '-- 选择对端 BGP 节点 --')}</option>
            {candidatePeers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (AS{p.asNumber})
              </option>
            ))}
          </select>
          <select
            className="sketch-select"
            style={{ width: 84, fontSize: 10.5 }}
            value={peerRel}
            onChange={(e) => setPeerRel(e.target.value as BgpRelationship)}
          >
            <option value="customer">Customer</option>
            <option value="peer">Peer</option>
            <option value="provider">Provider</option>
          </select>
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              const target = candidatePeers.find((p) => p.id === peerNodeId);
              if (!target || !target.asNumber) return;
              const nextPeer: BgpPeerConfig = {
                peerNodeId: target.id,
                peerAs: target.asNumber,
                relationship: peerRel,
                enforceValleyFree: true,
                isRouteReflectorClient: peerRrClient,
                acceptRtbhCommunity: true,
              };
              const prev = node.bgpPeers ?? [];
              onUpdateNode(node.id, {
                bgpEnabled: true,
                bgpPeers: [...prev.filter((bp) => bp.peerNodeId !== target.id), nextPeer],
              });
              onReconvergeBgp?.();
            }}
          >
            <Plus size={11} />
          </button>
        </div>

        <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={peerRrClient} onChange={(e) => setPeerRrClient(e.target.checked)} />
          {bi('Mark new peer as iBGP Route-Reflector Client', '将新邻居设为 iBGP 路由反射客户端')}
        </label>
      </div>
    </div>
  );
};
