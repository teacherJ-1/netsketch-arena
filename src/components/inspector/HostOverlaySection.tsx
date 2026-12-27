import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { HostNode, OverlayTunnel } from '../../engine/types';
import { useBi } from '../../i18n';

interface HostOverlaySectionProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

export const HostOverlaySection: React.FC<HostOverlaySectionProps> = ({
  node,
  allNodes,
  onUpdateNode,
}) => {
  const bi = useBi();
  const [ovType, setOvType] = useState<'vxlan' | 'mpls'>('vxlan');
  const [ovPeerId, setOvPeerId] = useState('');
  const [ovVni, setOvVni] = useState('10010');

  return (
    <div className="sketch-card blue-tint stack-xs">
      <div className="section-label">
        <span>
          {bi(
            `VXLAN / MPLS Overlay Tunnels (${node.overlayTunnels?.length ?? 0})`,
            `VXLAN / MPLS 隧道封装 (${node.overlayTunnels?.length ?? 0})`
          )}
        </span>
      </div>
      <div className="row-xs">
        <select
          className="sketch-select"
          style={{ width: 76, fontSize: 10.5 }}
          value={ovType}
          onChange={(e) => setOvType(e.target.value as 'vxlan' | 'mpls')}
        >
          <option value="vxlan">VXLAN</option>
          <option value="mpls">MPLS</option>
        </select>
        <select
          className="sketch-select"
          style={{ flex: 1 }}
          value={ovPeerId}
          onChange={(e) => setOvPeerId(e.target.value)}
        >
          <option value="">{bi('-- Select Tunnel Peer --', '-- 选择对端 VTEP/LSR --')}</option>
          {allNodes
            .filter((x) => x.id !== node.id)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.ip})
              </option>
            ))}
        </select>
        <input
          type="number"
          className="sketch-input mono-xs"
          style={{ width: 68 }}
          value={ovVni}
          onChange={(e) => setOvVni(e.target.value)}
          placeholder="VNI/Lbl"
        />
        <button
          className="sketch-btn sm primary"
          onClick={() => {
            const peer = allNodes.find((x) => x.id === ovPeerId);
            const vni = Math.max(1, Number(ovVni) || 10010);
            if (!peer) return;
            const nextTun: OverlayTunnel = {
              id: `ov-${Date.now()}`,
              type: ovType,
              peerNodeId: peer.id,
              vniOrLabel: vni,
              localVtepIp: node.ip,
              remoteVtepIp: peer.ip,
              active: true,
            };
            onUpdateNode(node.id, { overlayTunnels: [...(node.overlayTunnels ?? []), nextTun] });
          }}
        >
          <Plus size={11} />
        </button>
      </div>
      {(node.overlayTunnels ?? []).map((t) => (
        <div key={t.id} className="sub-row-card row-between mono-xs">
          <span>
            <b>{t.type.toUpperCase()}</b> {t.type === 'vxlan' ? `VNI=${t.vniOrLabel}` : `Label=${t.vniOrLabel}`} →{' '}
            {allNodes.find((x) => x.id === t.peerNodeId)?.name ?? t.peerNodeId}
          </span>
          <button
            className="sketch-btn sm danger"
            style={{ padding: '1px 5px' }}
            onClick={() =>
              onUpdateNode(node.id, {
                overlayTunnels: (node.overlayTunnels ?? []).filter((x) => x.id !== t.id),
              })
            }
          >
            <Trash2 size={10} />
          </button>
        </div>
      ))}
    </div>
  );
};
