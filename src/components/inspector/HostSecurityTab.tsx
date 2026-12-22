import React, { useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { AppProtocol, CustomIdsRule, HostNode } from '../../engine/types';

interface HostSecurityTabProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

export const HostSecurityTab: React.FC<HostSecurityTabProps> = ({ node, allNodes, onUpdateNode }) => {
  const [newAclIp, setNewAclIp] = useState('192.168.10.66');
  const [newAclDstIp, setNewAclDstIp] = useState('ANY');
  const [newAclProto, setNewAclProto] = useState<AppProtocol | 'ANY'>('ANY');
  const [newAclAction, setNewAclAction] = useState<'DENY' | 'ALLOW' | 'RATE_LIMIT' | 'MIRROR_SPAN'>('DENY');
  const [newAclState, setNewAclState] = useState<'ANY' | 'NEW' | 'ESTABLISHED'>('ANY');

  const [wafName, setWafName] = useState('拦截 SQLi / /admin');
  const [wafPhase, setWafPhase] = useState<CustomIdsRule['matchPhase']>('any');
  const [wafPattern, setWafPattern] = useState('UNION SELECT|/admin');
  const [wafAction, setWafAction] = useState<CustomIdsRule['action']>('drop');
  const [wafHoneypotId, setWafHoneypotId] = useState('');

  return (
    <div className="stack-sm">
      {/* Defense toggles & active Conntrack */}
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>主机安全与抗攻击开关</span>
        </div>
        <div className="row-wrap text-xs">
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.daiEnabled}
              onChange={(e) => onUpdateNode(node.id, { daiEnabled: e.target.checked })}
            />
            DAI 防 ARP 欺骗
          </label>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.idsEnabled}
              onChange={(e) => onUpdateNode(node.id, { idsEnabled: e.target.checked })}
            />
            IDS 入侵检测
          </label>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.honeypot}
              onChange={(e) => onUpdateNode(node.id, { honeypot: e.target.checked })}
            />
            蜜罐诱捕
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
          <div className="mono-box mono-xs" style={{ background: '#EEF5FF' }}>
            <b>有状态连接跟踪 (Conntrack · {node.conntrack.length}):</b>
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
            <span>PKI TLS 证书与 Pinning</span>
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
                      issuerCaId: 'ca-corp',
                      validFromTick: 0,
                      validToTick: 5000,
                      revoked: false,
                      pinnedFingerprint: `sha256:${node.keyFingerprint}`,
                    },
                  })
                }
              >
                签发证书
              </button>
            )}
          </div>
          {node.tlsCert && (
            <div className="stack-xs">
              <div className="mono-box">
                CN: <b>{node.tlsCert.subjectCn}</b> | CA: {node.tlsCert.issuerCaId}
                <br />
                有效期: T+{node.tlsCert.validFromTick} ~ T+{node.tlsCert.validToTick}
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
                {node.tlsCert.revoked ? '恢复证书有效' : '模拟吊销证书 (CRL)'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Custom L7 WAF / IDS Rule Engine */}
      <div className="sketch-card blue-tint stack-xs">
        <div className="section-label">
          <span>自定义 L7 WAF / IDS 规则 ({node.customIdsRules?.length || 0})</span>
        </div>
        <div className="grid-2" style={{ gap: 4 }}>
          <input
            className="sketch-input"
            value={wafName}
            onChange={(e) => setWafName(e.target.value)}
            placeholder="规则名称"
          />
          <select
            className="sketch-select"
            value={wafPhase}
            onChange={(e) => setWafPhase(e.target.value as CustomIdsRule['matchPhase'])}
          >
            <option value="any">全报文匹配</option>
            <option value="uri">URI 路径</option>
            <option value="header">HTTP Header</option>
            <option value="payload">Payload 正文</option>
          </select>
        </div>
        <input
          className="sketch-input mono-sm"
          value={wafPattern}
          onChange={(e) => setWafPattern(e.target.value)}
          placeholder="正则或关键词 (如 UNION SELECT|/admin)"
        />
        <div className="row-xs">
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={wafAction}
            onChange={(e) => setWafAction(e.target.value as CustomIdsRule['action'])}
          >
            <option value="drop">直接丢弃 (DROP)</option>
            <option value="alert">仅告警记录 (ALERT)</option>
            <option value="quarantine_src">隔离源主机 (QUARANTINE)</option>
            <option value="redirect_honeypot">静默引流蜜罐 (HONEYPOT)</option>
          </select>
          {wafAction === 'redirect_honeypot' && (
            <select
              className="sketch-select"
              style={{ flex: 1 }}
              value={wafHoneypotId}
              onChange={(e) => setWafHoneypotId(e.target.value)}
            >
              <option value="">自动选蜜罐节点</option>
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
                name: wafName.trim() || '自定义WAF',
                enabled: true,
                matchPhase: wafPhase,
                pattern: wafPattern.trim(),
                action: wafAction,
                honeypotNodeId: wafHoneypotId || undefined,
              };
              onUpdateNode(node.id, { customIdsRules: [...(node.customIdsRules || []), rule] });
            }}
          >
            <Plus size={11} /> 添加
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
            <Shield size={12} style={{ verticalAlign: -2 }} /> 状态防火墙 ACL 规则 (
            {node.firewallRules.length})
          </span>
        </div>
        <div className="row-xs">
          <input
            className="sketch-input mono-sm"
            value={newAclIp}
            onChange={(e) => setNewAclIp(e.target.value)}
            placeholder="源 IP/CIDR/ANY"
          />
          <input
            className="sketch-input mono-sm"
            value={newAclDstIp}
            onChange={(e) => setNewAclDstIp(e.target.value)}
            placeholder="目的 IP/ANY"
          />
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
            <option value="DENY">DENY 拦截</option>
            <option value="ALLOW">ALLOW 放行</option>
            <option value="RATE_LIMIT">RATE_LIMIT 限速</option>
            <option value="MIRROR_SPAN">MIRROR_SPAN 镜像</option>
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
            <option value="ANY">状态:ANY</option>
            <option value="NEW">仅 NEW</option>
            <option value="ESTABLISHED">已建立</option>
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
                    direction: 'IN',
                    sourceIp: newAclIp.trim() || 'ANY',
                    dstIp: newAclDstIp.trim() || 'ANY',
                    protocol: newAclProto,
                    port: 'ANY',
                    connState: newAclState,
                    enabled: true,
                    comment: `${newAclAction} ${newAclIp}`,
                  },
                ],
              })
            }
          >
            <Plus size={12} /> 添加
          </button>
        </div>
        {node.firewallRules.length === 0 ? (
          <div className="text-xs text-muted">暂无自定义规则（默认放行）。</div>
        ) : (
          node.firewallRules.map((r) => (
            <div key={r.id} className="sub-row-card row-between mono-xs" style={{ background: '#fdeaea' }}>
              <span>
                <b>{r.action}</b> {r.sourceIp} [{r.protocol}]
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
