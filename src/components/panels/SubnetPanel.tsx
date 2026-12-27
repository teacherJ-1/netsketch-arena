import React, { useEffect, useState } from 'react';
import { Network, Plus, Trash2, CheckCircle2, Pencil, Check, X } from 'lucide-react';
import { HostNode, SubnetZone } from '../../engine/types';
import { allocateNextIp, parseCidr, parseLanSubnetCidr } from '../../engine/subnet';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedSubnetName } from '../../i18n/detectLocale';

interface SubnetPanelProps {
  subnets: SubnetZone[];
  nodes: HostNode[];
  onAddSubnet: (subnet: SubnetZone) => void;
  onUpdateSubnet?: (id: string, patch: Partial<SubnetZone>) => void;
  onDeleteSubnet: (id: string) => void;
  onAssignHostToSubnet: (hostId: string, subnet: SubnetZone) => void;
}

const SUBNET_COLORS = ['#2563EB', '#168A76', '#D48215', '#7349A6', '#DC3F3F', '#0D9488'];

export const SubnetPanel: React.FC<SubnetPanelProps> = ({
  subnets,
  nodes,
  onAddSubnet,
  onUpdateSubnet,
  onDeleteSubnet,
  onAssignHostToSubnet,
}) => {
  const locale = useLocale();
  const bi = useBi();
  const defaultSubnetName = locale === 'en-US' ? 'R&D Lab Subnet (VLAN 30)' : '研发测试子网 (VLAN 30)';
  const [name, setName] = useState(defaultSubnetName);
  useEffect(() => {
    setName((prev) =>
      prev === 'R&D Lab Subnet (VLAN 30)' || prev === '研发测试子网 (VLAN 30)' ? defaultSubnetName : prev
    );
  }, [defaultSubnetName]);
  const [cidr, setCidr] = useState('172.16.30.0/26');
  const [vlanId, setVlanId] = useState(30);
  const [asNumber, setAsNumber] = useState('');
  const [ipv6Cidr, setIpv6Cidr] = useState('');
  const [color, setColor] = useState<string>(SUBNET_COLORS[2] ?? '#168A76');
  const [assignHostId, setAssignHostId] = useState(nodes[0]?.id || '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    cidr: string;
    gateway: string;
    vlanId: number;
    asNumber: string;
    ipv6Cidr: string;
  } | null>(null);

  useEffect(() => {
    if (nodes.length > 0 && !nodes.some((n) => n.id === assignHostId)) {
      setAssignHostId(nodes[0]?.id || '');
    }
  }, [nodes, assignHostId]);

  useEffect(() => {
    if (editingId && !subnets.some((s) => s.id === editingId)) {
      setEditingId(null);
      setEditDraft(null);
    }
  }, [subnets, editingId]);

  const parsedPreview = parseLanSubnetCidr(cidr);

  const handleCreate = () => {
    if (!parsedPreview) return;
    const parsedAs = Number(asNumber);
    const newZone: SubnetZone = {
      id: `sub-${Date.now()}`,
      name: name.trim() || `${bi('Subnet', '子网')} ${parsedPreview.cidr}`,
      cidr: parsedPreview.cidr,
      gateway: parsedPreview.firstHost,
      vlanId,
      asNumber: Number.isInteger(parsedAs) && parsedAs > 0 ? parsedAs : undefined,
      ipv6Cidr: ipv6Cidr.trim() || undefined,
      color,
      description: bi(
        `${parsedPreview.usableHosts} usable hosts (${parsedPreview.firstHost} - ${parsedPreview.lastHost})`,
        `可用主机 ${parsedPreview.usableHosts} 台 (${parsedPreview.firstHost} - ${parsedPreview.lastHost})`
      ),
    };
    onAddSubnet(newZone);
    setName(bi(`Service Subnet (VLAN ${vlanId + 10})`, `业务子网 (VLAN ${vlanId + 10})`));
    setVlanId(vlanId + 10);
  };

  const beginEdit = (s: SubnetZone) => {
    setEditingId(s.id);
    setEditDraft({
      name: getLocalizedSubnetName(s.name, locale),
      cidr: s.cidr,
      gateway: s.gateway,
      vlanId: s.vlanId,
      asNumber: s.asNumber !== undefined ? String(s.asNumber) : '',
      ipv6Cidr: s.ipv6Cidr ?? '',
    });
  };

  const commitEdit = (id: string) => {
    if (!editDraft || !onUpdateSubnet) return;
    const valid = parseLanSubnetCidr(editDraft.cidr);
    if (!valid) return;
    const parsedAs = Number(editDraft.asNumber);
    onUpdateSubnet(id, {
      name: editDraft.name.trim() || valid.cidr,
      cidr: valid.cidr,
      gateway: editDraft.gateway.trim() || valid.firstHost,
      vlanId: Math.max(1, Math.min(4094, editDraft.vlanId || 1)),
      asNumber: Number.isInteger(parsedAs) && parsedAs > 0 ? parsedAs : undefined,
      ipv6Cidr: editDraft.ipv6Cidr.trim() || undefined,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Create Subnet */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            <Network size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Create Custom CIDR Subnet', '自由划分新 CIDR 子网')}
          </span>
          <span className="tag blue">{bi('VLSM Calculator', 'VLSM 子网计算器')}</span>
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>{bi('Subnet Name', '子网名称')}</label>
          <input className="sketch-input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{bi('CIDR Block (e.g. 10.0.1.0/26)', 'CIDR 网段 (如 10.0.1.0/26)')}</label>
            <input
              className="sketch-input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={cidr}
              onChange={(e) => setCidr(e.target.value)}
            />
          </div>
          <div className="field-row">
            <label>VLAN ID</label>
            <input
              type="number"
              className="sketch-input"
              value={vlanId}
              min={1}
              max={4094}
              onChange={(e) => setVlanId(Number(e.target.value) || 1)}
            />
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{bi('AS Number (optional)', '自治系统 AS#（可选）')}</label>
            <input
              type="number"
              className="sketch-input"
              placeholder="e.g. 65100"
              value={asNumber}
              onChange={(e) => setAsNumber(e.target.value)}
            />
          </div>
          <div className="field-row">
            <label>{bi('IPv6 Prefix (optional)', 'IPv6 前缀（可选）')}</label>
            <input
              className="sketch-input"
              style={{ fontFamily: 'var(--font-mono)' }}
              placeholder="2001:db8:30::/48"
              value={ipv6Cidr}
              onChange={(e) => setIpv6Cidr(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)' }}>
            {bi('Zone Color:', '手绘分区色:')}
          </span>
          {SUBNET_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                background: c,
                border: color === c ? '2.5px solid #1F2430' : '1.5px solid #888',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>

        {parsedPreview ? (
          <div className="mono-box" style={{ marginBottom: 8 }}>
            {bi('Network:', '网络号:')}{' '}
            <b>
              {parsedPreview.networkIp}/{parsedPreview.prefix}
            </b>{' '}
            | {bi('Mask:', '掩码:')} {parsedPreview.netmask}
            <br />
            {bi('Gateway:', '默认网关:')} <b>{parsedPreview.firstHost}</b> | {bi('Broadcast:', '广播:')}{' '}
            {parsedPreview.broadcastIp}
            <br />
            {bi('Usable Hosts', '可用主机')} ({parsedPreview.usableHosts}): {parsedPreview.firstHost} ~{' '}
            {parsedPreview.lastHost}
          </div>
        ) : (
          <div className="tag red" style={{ marginBottom: 8 }}>
            {bi(
              'Invalid CIDR format (use IP/8~30, e.g. 192.168.100.0/24)',
              'CIDR 格式无效（请使用 IP/8~30，如 192.168.100.0/24）'
            )}
          </div>
        )}

        <button
          className="sketch-btn primary"
          style={{ width: '100%' }}
          disabled={!parsedPreview}
          onClick={handleCreate}
        >
          <Plus size={14} /> {bi('Create & Draw Subnet Zone', '创建并绘制子网分区')}
        </button>
      </div>

      {/* Existing Subnets */}
      <div className="section-label">
        <span>
          {bi('Active Subnets', '当前局域网子网表')} ({subnets.length})
        </span>
      </div>

      {subnets.map((s) => {
        const parsed = parseCidr(s.cidr);
        const members = nodes.filter((n) => n.cidr === s.cidr);
        const nextIp = allocateNextIp(
          s.cidr,
          nodes.map((n) => n.ip)
        );
        const isEditing = editingId === s.id && editDraft !== null;
        return (
          <div key={s.id} className="sketch-card" style={{ borderLeft: `6px solid ${s.color}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
              <div style={{ fontWeight: 900, fontSize: 12.5 }}>{getLocalizedSubnetName(s.name, locale)}</div>
              <div className="row-xs">
                {onUpdateSubnet && !isEditing && (
                  <button
                    className="sketch-btn sm"
                    onClick={() => beginEdit(s)}
                    title={bi('Edit subnet', '编辑子网')}
                  >
                    <Pencil size={11} />
                  </button>
                )}
                {subnets.length > 1 && (
                  <button
                    className="sketch-btn sm"
                    onClick={() => onDeleteSubnet(s.id)}
                    title={bi('Delete subnet', '删除子网')}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            {isEditing ? (
              <div className="stack-xs" style={{ marginTop: 6 }}>
                <input
                  className="sketch-input"
                  value={editDraft.name}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  placeholder={bi('Subnet Name', '子网名称')}
                />
                <div className="grid-2">
                  <input
                    className="sketch-input mono-xs"
                    value={editDraft.cidr}
                    onChange={(e) => setEditDraft({ ...editDraft, cidr: e.target.value })}
                    placeholder="CIDR"
                  />
                  <input
                    className="sketch-input mono-xs"
                    value={editDraft.gateway}
                    onChange={(e) => setEditDraft({ ...editDraft, gateway: e.target.value })}
                    placeholder="Gateway"
                  />
                </div>
                <div className="grid-2">
                  <input
                    type="number"
                    min={1}
                    max={4094}
                    className="sketch-input mono-xs"
                    value={editDraft.vlanId}
                    onChange={(e) => setEditDraft({ ...editDraft, vlanId: Number(e.target.value) || 1 })}
                    placeholder="VLAN"
                  />
                  <input
                    type="number"
                    className="sketch-input mono-xs"
                    value={editDraft.asNumber}
                    onChange={(e) => setEditDraft({ ...editDraft, asNumber: e.target.value })}
                    placeholder="AS#"
                  />
                </div>
                <input
                  className="sketch-input mono-xs"
                  value={editDraft.ipv6Cidr}
                  onChange={(e) => setEditDraft({ ...editDraft, ipv6Cidr: e.target.value })}
                  placeholder="IPv6 CIDR (e.g. 2001:db8:1::/48)"
                />
                <div className="row-xs">
                  <button
                    className="sketch-btn sm teal"
                    style={{ flex: 1 }}
                    disabled={!parseLanSubnetCidr(editDraft.cidr)}
                    onClick={() => commitEdit(s.id)}
                  >
                    <Check size={12} /> {bi('Save', '保存')}
                  </button>
                  <button
                    className="sketch-btn sm"
                    onClick={() => {
                      setEditingId(null);
                      setEditDraft(null);
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, marginTop: 4 }}>
                CIDR: <b>{s.cidr}</b> | GW: <b>{s.gateway}</b> | VLAN {s.vlanId}
                {s.asNumber ? ` | AS${s.asNumber}` : ''}
                {s.ipv6Cidr ? (
                  <>
                    <br />
                    IPv6: <b>{s.ipv6Cidr}</b>
                  </>
                ) : null}
                <br />
                {bi('Mask:', '掩码:')} {parsed?.netmask} | {bi('Nodes:', '节点:')}{' '}
                {bi(`${members.length}`, `${members.length} 台`)} | {bi('Next DHCP:', '下一个 DHCP:')} {nextIp}
              </div>
            )}

            {nodes.length > 0 && (
              <div style={{ display: 'flex', gap: 5, marginTop: 7 }}>
                <select
                  className="sketch-select"
                  value={assignHostId || nodes[0]?.id}
                  onChange={(e) => setAssignHostId(e.target.value)}
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.ip})
                    </option>
                  ))}
                </select>
                <button
                  className="sketch-btn sm teal"
                  onClick={() => {
                    const targetHostId = assignHostId || nodes[0]?.id;
                    if (targetHostId) onAssignHostToSubnet(targetHostId, s);
                  }}
                >
                  <CheckCircle2 size={12} /> {bi('Assign Host', '划入此网段')}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
