import React, { useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { AppProtocol, CustomIdsRule, HostNode } from '../../engine/types';
import { useBi, useLocale } from '../../i18n';
import { HostDpiSection } from './HostDpiSection';

interface HostSecurityTabProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

export const HostSecurityTab: React.FC<HostSecurityTabProps> = ({ node, allNodes, onUpdateNode }) => {
  const locale = useLocale();
  const bi = useBi();
  const [newAclIp, setNewAclIp] = useState('192.168.10.66');
  const [newAclDstIp, setNewAclDstIp] = useState('ANY');
  const [newAclProto, setNewAclProto] = useState<AppProtocol | 'ANY'>('ANY');
  const [newAclAction, setNewAclAction] = useState<'DENY' | 'ALLOW' | 'RATE_LIMIT' | 'MIRROR_SPAN'>('DENY');
  const [newAclState, setNewAclState] = useState<'ANY' | 'NEW' | 'ESTABLISHED'>('ANY');
  const [newAclDir, setNewAclDir] = useState<'IN' | 'OUT'>('IN');
  const [newAclPort, setNewAclPort] = useState('ANY');

  const defaultWafName = locale === 'en-US' ? 'Block SQLi / /admin' : '拦截 SQLi / /admin';
  const [wafName, setWafName] = useState(defaultWafName);
  useEffect(() => {
    setWafName((prev) =>
      prev === 'Block SQLi / /admin' || prev === '拦截 SQLi / /admin' ? defaultWafName : prev
    );
  }, [defaultWafName]);
  const [wafPhase, setWafPhase] = useState<CustomIdsRule['matchPhase']>('any');
  const [wafPattern, setWafPattern] = useState('UNION SELECT|/admin');
  const [wafAction, setWafAction] = useState<CustomIdsRule['action']>('drop');
  const [wafHoneypotId, setWafHoneypotId] = useState('');

  return (
    <div className="stack-sm">
      {/* Defense toggles & active Conntrack */}
      <HostDpiSection node={node} onUpdateNode={onUpdateNode} />
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>{bi('Host Defense & Anti-Attack Toggles', '主机安全与抗攻击开关')}</span>
        </div>
        <div className="row-wrap text-xs">
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.daiEnabled}
              onChange={(e) => onUpdateNode(node.id, { daiEnabled: e.target.checked })}
            />
            {bi('DAI (Anti-ARP Spoof)', 'DAI 防 ARP 欺骗')}
          </label>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.idsEnabled}
              onChange={(e) => onUpdateNode(node.id, { idsEnabled: e.target.checked })}
            />
            {bi('IDS Intrusion Detection', 'IDS 入侵检测')}
          </label>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.honeypot}
              onChange={(e) => onUpdateNode(node.id, { honeypot: e.target.checked })}
            />
            {bi('Honeypot Decoy', '蜜罐诱捕')}
          </label>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(node.synCookieEnabled)}
              onChange={(e) => onUpdateNode(node.id, { synCookieEnabled: e.target.checked })}
            />
            SYN Cookie
          </label>
        </div>
        {node.conntrack && node.conntrack.length > 0 && (
          <div className="mono-box mono-xs" style={{ background: 'var(--blue-soft)' }}>
            <b>
              {bi(
                `Stateful Conntrack (${node.conntrack.length}):`,
                `有状态连接跟踪 (Conntrack · ${node.conntrack.length}):`
              )}
            </b>
            {node.conntrack.slice(0, 6).map((ct, idx) => (
              <div key={idx}>
                {ct.fiveTuple} [{ct.state}]
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PKI TLS Certificate & Pinning */}
      {(node.tlsCert ||
        node.type === 'server' ||
        node.type === 'load_balancer' ||
        node.type === 'cdn_edge') && (
        <div className="sketch-card amber-tint stack-xs">
          <div className="section-label">
            <span>{bi('PKI TLS Certificate & Pinning', 'PKI TLS 证书与 Pinning')}</span>
            {node.tlsCert ? (
              <span className={`tag ${node.tlsCert.revoked ? 'red' : 'teal'}`}>
                {node.tlsCert.revoked ? 'REVOKED' : 'VALID'}
              </span>
            ) : (
              <button
                className="sketch-btn sm primary"
                onClick={() =>
                  onUpdateNode(node.id, {
                    tlsCert: {
                      subjectCn: `${node.name.toLowerCase()}.netsketch.local`,
                      issuerCaId: 'corp-pki-root',
                      validFromTick: 0,
                      validToTick: 5000,
                      revoked: false,
                      fingerprint: `sha256:${node.keyFingerprint}`,
                      pinnedFingerprint: `sha256:${node.keyFingerprint}`,
                    },
                  })
                }
              >
                {bi('Issue Cert', '签发证书')}
              </button>
            )}
          </div>
          {node.tlsCert && (
            <div className="stack-xs">
              <div className="mono-box">
                CN: <b>{node.tlsCert.subjectCn}</b> | CA: {node.tlsCert.issuerCaId}
                <br />
                {bi('Validity:', '有效期:')} T+{node.tlsCert.validFromTick} ~ T+{node.tlsCert.validToTick}
                {node.tlsCert.pinnedFingerprint ? ` | Pin: ${node.tlsCert.pinnedFingerprint}` : ''}
              </div>
              <button
                className={`sketch-btn sm ${node.tlsCert.revoked ? 'teal' : 'danger'}`}
                onClick={() =>
                  onUpdateNode(node.id, {
                    tlsCert: { ...node.tlsCert!, revoked: !node.tlsCert!.revoked },
                  })
                }
              >
                {node.tlsCert.revoked
                  ? bi('Restore Certificate', '恢复证书有效')
                  : bi('Revoke Certificate (CRL)', '模拟吊销证书 (CRL)')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Custom L7 WAF / IDS Rule Engine */}
      <div className="sketch-card blue-tint stack-xs">
        <div className="section-label">
          <span>
            {bi('Custom L7 WAF / IDS Rules', '自定义 L7 WAF / IDS 规则')} ({node.customIdsRules?.length || 0})
          </span>
        </div>
        <div className="grid-2" style={{ gap: 4 }}>
          <input
            className="sketch-input"
            value={wafName}
            onChange={(e) => setWafName(e.target.value)}
            placeholder={bi('Rule name', '规则名称')}
          />
          <select
            className="sketch-select"
            value={wafPhase}
            onChange={(e) => setWafPhase(e.target.value as CustomIdsRule['matchPhase'])}
          >
            <option value="any">{bi('Full Packet', '全报文匹配')}</option>
            <option value="uri">{bi('URI Path', 'URI 路径')}</option>
            <option value="header">HTTP Header</option>
            <option value="payload">{bi('Payload Body', 'Payload 正文')}</option>
          </select>
        </div>
        <input
          className="sketch-input mono-sm"
          value={wafPattern}
          onChange={(e) => setWafPattern(e.target.value)}
          placeholder={bi('Regex or keyword (e.g. UNION SELECT|/admin)', '正则或关键词 (如 UNION SELECT|/admin)')}
        />
        <div className="row-xs">
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={wafAction}
            onChange={(e) => setWafAction(e.target.value as CustomIdsRule['action'])}
          >
            <option value="drop">{bi('Drop Packet (DROP)', '直接丢弃 (DROP)')}</option>
            <option value="alert">{bi('Log Alert Only (ALERT)', '仅告警记录 (ALERT)')}</option>
            <option value="quarantine_src">{bi('Quarantine Source (QUARANTINE)', '隔离源主机 (QUARANTINE)')}</option>
            <option value="redirect_honeypot">{bi('Redirect to Honeypot (HONEYPOT)', '静默引流蜜罐 (HONEYPOT)')}</option>
          </select>
          {wafAction === 'redirect_honeypot' && (
            <select
              className="sketch-select"
              style={{ flex: 1 }}
              value={wafHoneypotId}
              onChange={(e) => setWafHoneypotId(e.target.value)}
            >
              <option value="">{bi('Auto-select honeypot', '自动选蜜罐节点')}</option>
              {allNodes
                .filter((x) => x.id !== node.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          )}
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              if (!wafPattern.trim()) return;
              const rule: CustomIdsRule = {
                id: `waf-${Date.now()}`,
                name: wafName.trim() || bi('Custom WAF', '自定义WAF'),
                enabled: true,
                matchPhase: wafPhase,
                pattern: wafPattern.trim(),
                action: wafAction,
                honeypotNodeId: wafHoneypotId || undefined,
              };
              onUpdateNode(node.id, { customIdsRules: [...(node.customIdsRules || []), rule] });
            }}
          >
            <Plus size={11} /> {bi('Add', '添加')}
          </button>
        </div>
        {(node.customIdsRules || []).map((r) => (
          <div key={r.id} className="sub-row-card row-between mono-xs">
            <span>
              <b>[{r.action}]</b> {r.name}: /{r.pattern}/ ({r.matchPhase})
            </span>
            <button
              className="sketch-btn sm danger"
              style={{ padding: '1px 5px' }}
              onClick={() =>
                onUpdateNode(node.id, {
                  customIdsRules: (node.customIdsRules || []).filter((x) => x.id !== r.id),
                })
              }
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* Stateful Firewall ACL Rules */}
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>
            <Shield size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Stateful Firewall ACL Rules', '状态防火墙 ACL 规则')} ({node.firewallRules.length})
          </span>
        </div>
        <div className="row-xs">
          <input
            className="sketch-input mono-sm"
            value={newAclIp}
            onChange={(e) => setNewAclIp(e.target.value)}
            placeholder={bi('Src IP / CIDR / ANY', '源 IP/CIDR/ANY')}
          />
          <input
            className="sketch-input mono-sm"
            value={newAclDstIp}
            onChange={(e) => setNewAclDstIp(e.target.value)}
            placeholder={bi('Dst IP / ANY', '目的 IP/ANY')}
          />
          <input
            className="sketch-input mono-xs"
            style={{ width: 62 }}
            value={newAclPort}
            onChange={(e) => setNewAclPort(e.target.value)}
            placeholder="Port"
          />
          <select
            className="sketch-select"
            style={{ width: 58, fontSize: 10.5 }}
            value={newAclDir}
            onChange={(e) => setNewAclDir(e.target.value as 'IN' | 'OUT')}
          >
            <option value="IN">IN</option>
            <option value="OUT">OUT</option>
          </select>
        </div>
        <div className="row-xs">
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={newAclAction}
            onChange={(e) =>
              setNewAclAction(e.target.value as 'DENY' | 'ALLOW' | 'RATE_LIMIT' | 'MIRROR_SPAN')
            }
          >
            <option value="DENY">{bi('DENY (Block)', 'DENY 拦截')}</option>
            <option value="ALLOW">{bi('ALLOW (Permit)', 'ALLOW 放行')}</option>
            <option value="RATE_LIMIT">{bi('RATE_LIMIT (Throttle)', 'RATE_LIMIT 限速')}</option>
            <option value="MIRROR_SPAN">{bi('MIRROR_SPAN (Mirror)', 'MIRROR_SPAN 镜像')}</option>
          </select>
          <select
            className="sketch-select"
            style={{ width: 72 }}
            value={newAclProto}
            onChange={(e) => setNewAclProto(e.target.value as AppProtocol | 'ANY')}
          >
            <option value="ANY">ANY</option>
            <option value="ICMP">ICMP</option>
            <option value="HTTP">HTTP</option>
            <option value="HTTPS">HTTPS</option>
            <option value="SSH">SSH</option>
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>
          <select
            className="sketch-select"
            style={{ width: 80 }}
            value={newAclState}
            onChange={(e) => setNewAclState(e.target.value as 'ANY' | 'NEW' | 'ESTABLISHED')}
          >
            <option value="ANY">{bi('State: ANY', '状态:ANY')}</option>
            <option value="NEW">{bi('NEW Only', '仅 NEW')}</option>
            <option value="ESTABLISHED">{bi('ESTABLISHED', '已建立')}</option>
          </select>
          <button
            className="sketch-btn sm danger"
            onClick={() =>
              onUpdateNode(node.id, {
                firewallRules: [
                  ...node.firewallRules,
                  {
                    id: `acl-${Date.now()}`,
                    action: newAclAction,
                    direction: newAclDir,
                    sourceIp: newAclIp.trim() || 'ANY',
                    dstIp: newAclDstIp.trim() || 'ANY',
                    protocol: newAclProto,
                    port: /^\d+$/.test(newAclPort.trim()) ? Number(newAclPort.trim()) : 'ANY',
                    connState: newAclState,
                    enabled: true,
                    comment: `${newAclAction} ${newAclDir} ${newAclIp}:${newAclPort}`,
                  },
                ],
              })
            }
          >
            <Plus size={12} /> {bi('Add', '添加')}
          </button>
        </div>
        {node.firewallRules.length === 0 ? (
          <div className="text-xs text-muted">
            {bi('No custom rules (default allow).', '暂无自定义规则（默认放行）。')}
          </div>
        ) : (
          node.firewallRules.map((r) => (
            <div key={r.id} className="sub-row-card row-between mono-xs" style={{ background: 'var(--red-soft)' }}>
              <span>
                <b>
                  {r.action} {r.direction}
                </b>{' '}
                {r.sourceIp}→{r.dstIp || 'ANY'}:{String(r.port)} [{r.protocol}]
              </span>
              <button
                className="sketch-btn sm"
                style={{ padding: '1px 5px' }}
                onClick={() =>
                  onUpdateNode(node.id, { firewallRules: node.firewallRules.filter((x) => x.id !== r.id) })
                }
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
