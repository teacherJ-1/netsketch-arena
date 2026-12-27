import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { HostNode, NetworkInterface } from '../../engine/types';
import { useBi } from '../../i18n';

interface HostNicSectionProps {
  node: HostNode;
  nics: NetworkInterface[];
  onUpdateNode: (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => void;
}

export const HostNicSection: React.FC<HostNicSectionProps> = ({ node, nics, onUpdateNode }) => {
  const bi = useBi();

  return (
    <div className="sketch-card">
      <div className="section-label">
        <span>
          {bi('Network Interfaces (Multi-NIC)', '多网卡接口管理')} ({nics.length})
        </span>
        <button
          className="sketch-btn sm primary"
          onClick={() => {
            const idx = nics.length;
            const id = `eth${idx}`;
            onUpdateNode(node.id, {
              interfaces: [
                ...nics,
                {
                  id,
                  name: id,
                  mac: `02:55:${String(idx + 10).padStart(2, '0')}:00:00:0${(idx % 9) + 1}`,
                  ip: `10.${210 + idx}.0.1`,
                  cidr: `10.${210 + idx}.0.0/24`,
                  vlanId: node.vlanId + idx * 10,
                  portMode: 'access',
                  mtu: 1500,
                  capacityMbps: 1000,
                  status: 'UP',
                },
              ],
            });
          }}
        >
          <Plus size={11} /> {bi('Add NIC', '添加网卡')}
        </button>
      </div>
      <div className="stack-xs">
        {nics.map((nic, idx) => (
          <div
            key={nic.id}
            className="sub-row-card stack-xs"
            style={{ background: nic.status === 'DOWN' ? 'var(--red-soft)' : 'var(--paper-card)' }}
          >
            <div className="row-between">
              <b className="mono-xs">{nic.id}</b>
              <div className="row-xs">
                <button
                  className={`sketch-btn sm ${nic.status === 'DOWN' ? 'danger' : 'teal'}`}
                  style={{ padding: '1px 6px', fontSize: 10 }}
                  onClick={() => {
                    const next = nics.map((x, j) =>
                      j === idx
                        ? { ...x, status: (x.status === 'DOWN' ? 'UP' : 'DOWN') as 'UP' | 'DOWN' }
                        : x
                    );
                    onUpdateNode(node.id, { interfaces: next });
                  }}
                >
                  {nic.status === 'DOWN' ? 'DOWN' : 'UP'}
                </button>
                <select
                  className="sketch-select"
                  style={{ width: 72, padding: '1px 4px', fontSize: 10 }}
                  value={nic.portMode}
                  onChange={(e) => {
                    const next = nics.map((x, j) =>
                      j === idx ? { ...x, portMode: e.target.value as 'access' | 'trunk' } : x
                    );
                    onUpdateNode(node.id, { interfaces: next });
                  }}
                >
                  <option value="access">Access</option>
                  <option value="trunk">Trunk</option>
                </select>
                <label className="row-xs mono-xs text-muted" style={{ gap: 2 }}>
                  Area
                  <input
                    type="number"
                    min={0}
                    max={99}
                    title={bi('Per-Interface OSPF Area', '接口级 OSPF Area')}
                    aria-label={bi('Per-Interface OSPF Area', '接口级 OSPF Area')}
                    className="sketch-input mono-xs"
                    style={{ width: 42, padding: '1px 3px', fontSize: 10 }}
                    value={nic.ospfArea ?? node.ospfArea ?? 0}
                    onChange={(e) => {
                      const area = Math.max(0, Number(e.target.value) || 0);
                      const next = nics.map((x, j) => (j === idx ? { ...x, ospfArea: area } : x));
                      onUpdateNode(node.id, { interfaces: next });
                    }}
                  />
                </label>
                {nics.length > 1 && (
                  <button
                    className="sketch-btn sm danger"
                    style={{ padding: '1px 5px' }}
                    onClick={() => onUpdateNode(node.id, { interfaces: nics.filter((_, j) => j !== idx) })}
                  >
                    <Trash2 size={10} />
                  </button>
                )}
              </div>
            </div>
            <div className="grid-2" style={{ gap: 4 }}>
              <input
                className="sketch-input mono-xs"
                style={{ padding: '2px 5px' }}
                value={nic.ip}
                onChange={(e) => {
                  const next = nics.map((x, j) => (j === idx ? { ...x, ip: e.target.value } : x));
                  onUpdateNode(
                    node.id,
                    { interfaces: next, ...(idx === 0 ? { ip: e.target.value } : {}) },
                    { coalesceKey: `nic-ip:${node.id}:${nic.id}` }
                  );
                }}
                placeholder="IP"
              />
              <input
                className="sketch-input mono-xs"
                style={{ padding: '2px 5px' }}
                value={nic.cidr}
                onChange={(e) => {
                  const next = nics.map((x, j) => (j === idx ? { ...x, cidr: e.target.value } : x));
                  onUpdateNode(
                    node.id,
                    { interfaces: next, ...(idx === 0 ? { cidr: e.target.value } : {}) },
                    { coalesceKey: `nic-cidr:${node.id}:${nic.id}` }
                  );
                }}
                placeholder="CIDR"
              />
            </div>
            <div className="row-between mono-xs text-muted" style={{ gap: 4 }}>
              <span className="truncate">{nic.mac}</span>
              <div className="row-xs">
                <label className="row-xs" style={{ gap: 2 }}>
                  MTU
                  <input
                    key={`${node.id}-${nic.id}-${nic.mtu ?? 1500}`}
                    type="number"
                    min={576}
                    max={9000}
                    className="sketch-input mono-xs"
                    style={{ width: 52, padding: '1px 3px', fontSize: 10 }}
                    defaultValue={nic.mtu ?? 1500}
                    onBlur={(e) => {
                      const raw = Number(e.target.value);
                      const mtu = Number.isFinite(raw) ? Math.max(576, Math.min(9000, Math.round(raw))) : 1500;
                      e.target.value = String(mtu);
                      if (mtu !== (nic.mtu ?? 1500)) {
                        const next = nics.map((x, j) => (j === idx ? { ...x, mtu } : x));
                        onUpdateNode(node.id, { interfaces: next }, { coalesceKey: `nic-mtu:${node.id}:${nic.id}` });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    }}
                  />
                </label>
                <span>{nic.capacityMbps ?? 1000}Mbps</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
