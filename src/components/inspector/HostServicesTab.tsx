import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { HostNode, HttpServiceRoute } from '../../engine/types';
import { defaultPipelineRegistry } from '../../engine/pipeline/registry';
import { useBi } from '../../i18n';
import { HostOverlaySection } from './HostOverlaySection';

const ALL_STAGES = [
  { id: 'l2_vlan_dai', en: 'L2 VLAN / DAI', zh: 'L2 VLAN / DAI' },
  { id: 'conntrack_acl', en: 'Stateful Conntrack Firewall', zh: 'Conntrack 状态防火墙' },
  { id: 'lpm_routing', en: 'L3 LPM / RTBH Routing', zh: 'L3 LPM / RTBH 路由' },
  { id: 'nat_pat', en: 'NAT / PAT Translation', zh: 'NAT / PAT 映射' },
  { id: 'vpn_crypto', en: 'VPN / PKI Certificate Verify', zh: 'VPN / PKI 证书校验' },
  { id: 'app_service', en: 'L7 Service / Session / LB / CDN', zh: 'L7 服务 / Session / LB / CDN' },
  { id: 'custom_script', en: 'Sandboxed Micro-Script Engine', zh: '沙盒微脚本引擎 (Custom Script)' },
  { id: 'ips_span', en: 'WAF / IPS / SPAN Mirror', zh: 'WAF / IPS / SPAN 镜像' },
  { id: 'link_queue', en: 'Link Queue Congestion / TAIL_DROP', zh: '链路队列拥塞 / TAIL_DROP' },
];

interface HostServicesTabProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

export const HostServicesTab: React.FC<HostServicesTabProps> = ({ node, allNodes, onUpdateNode }) => {
  const bi = useBi();
  const [routeMethod, setRouteMethod] = useState<HttpServiceRoute['method']>('GET');
  const [routePath, setRoutePath] = useState('/admin');
  const [routeAuth, setRouteAuth] = useState(true);
  const [routeIssueCookie, setRouteIssueCookie] = useState(false);
  const [routeSqli, setRouteSqli] = useState(false);
  const [routeBody, setRouteBody] = useState('{"secret":"flag{netsketch}"}');

  const activeStages =
    node.customStageIds !== undefined
      ? node.customStageIds
      : defaultPipelineRegistry.getStageIdsForNode(node);

  const toggleStage = (sid: string) => {
    const next = activeStages.includes(sid) ? activeStages.filter((x) => x !== sid) : [...activeStages, sid];
    onUpdateNode(node.id, { customStageIds: next });
  };

  const moveStage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeStages.length) return;
    const next = [...activeStages];
    const a = next[idx];
    const b = next[target];
    if (a !== undefined && b !== undefined) {
      next[idx] = b;
      next[target] = a;
    }
    onUpdateNode(node.id, { customStageIds: next });
  };

  return (
    <div className="stack-sm">
      {/* L7 HTTP Routes & Cookie Session Table */}
      {(node.type === 'server' || node.type === 'cdn_edge' || node.type === 'pc') && (
        <div className="sketch-card amber-tint stack-xs">
          <div className="section-label">
            <span>
              {bi('Server HTTP Routes & Responses', '服务端双向路由响应表')} (
              {node.serviceConfig?.httpRoutes?.length || 0})
            </span>
          </div>
          <div className="row-xs">
            <select
              className="sketch-select"
              style={{ width: 72 }}
              value={routeMethod}
              onChange={(e) => setRouteMethod(e.target.value as HttpServiceRoute['method'])}
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="ANY">ANY</option>
            </select>
            <input
              className="sketch-input mono-sm"
              style={{ flex: 1 }}
              value={routePath}
              onChange={(e) => setRoutePath(e.target.value)}
              placeholder="/api/login"
            />
          </div>
          <input
            className="sketch-input mono-xs"
            value={routeBody}
            onChange={(e) => setRouteBody(e.target.value)}
            placeholder='{"ok":true}'
          />
          <div className="row-wrap text-xs">
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={routeAuth} onChange={(e) => setRouteAuth(e.target.checked)} />
              {bi('Require Auth / Session', '需鉴权/Session')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={routeIssueCookie}
                onChange={(e) => setRouteIssueCookie(e.target.checked)}
              />
              {bi('Issue Cookie', '签发 Cookie')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={routeSqli} onChange={(e) => setRouteSqli(e.target.checked)} />
              {bi('SQLi Lab', 'SQLi 演练')}
            </label>
            <button
              className="sketch-btn sm primary"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                const nextRoute: HttpServiceRoute = {
                  id: `rt-${Date.now()}`,
                  method: routeMethod,
                  path: routePath.trim() || '/',
                  statusCode: 200,
                  requireAuthHeader: routeAuth,
                  issueSessionCookie: routeIssueCookie,
                  sessionUsername: 'alice',
                  sessionRole: 'admin',
                  vulnerableSqli: routeSqli,
                  responseBody: routeBody,
                };
                onUpdateNode(node.id, {
                  serviceConfig: {
                    ...node.serviceConfig,
                    httpRoutes: [...(node.serviceConfig?.httpRoutes || []), nextRoute],
                  },
                });
              }}
            >
              <Plus size={11} /> {bi('Add Route', '新增路由')}
            </button>
          </div>
          {node.sessionTable && node.sessionTable.length > 0 && (
            <div className="mono-box mono-xs" style={{ background: 'var(--teal-soft)' }}>
              <div className="row-between">
                <b>
                  {bi(
                    `Active Sessions (${node.sessionTable.length}):`,
                    `活跃会话表 (${node.sessionTable.length}):`
                  )}
                </b>
                <button
                  className="sketch-btn sm"
                  style={{ padding: '1px 5px', fontSize: 9.5 }}
                  onClick={() => onUpdateNode(node.id, { sessionTable: [] })}
                >
                  {bi('Clear', '清空会话')}
                </button>
              </div>
              {node.sessionTable.slice(-3).map((s) => (
                <div key={s.token}>
                  {s.username} ({s.role}) | sid=<b>{s.token}</b> | src={s.sourceIp}
                </div>
              ))}
            </div>
          )}
          {(node.serviceConfig?.httpRoutes || []).map((rt) => (
            <div key={rt.id} className="sub-row-card row-between mono-xs">
              <span>
                <b>{rt.method}</b> {rt.path} {rt.requireAuthHeader ? '[Auth]' : ''}{' '}
                {rt.vulnerableSqli ? '[SQLi]' : ''}
              </span>
              <button
                className="sketch-btn sm"
                style={{ padding: '1px 5px' }}
                onClick={() =>
                  onUpdateNode(node.id, {
                    serviceConfig: {
                      ...node.serviceConfig,
                      httpRoutes: (node.serviceConfig?.httpRoutes || []).filter((x) => x.id !== rt.id),
                    },
                  })
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Cloud-Native Infrastructure Panels */}
      {node.type === 'load_balancer' && (
        <div className="sketch-card blue-tint">
          <div className="section-label">
            <span>{bi('L7 Load Balancing Policy', 'L7 负载均衡策略')}</span>
            <span className="tag blue">{bi('Health Check: ON', '健康检查: 开')}</span>
          </div>
          <select
            className="sketch-select"
            value={node.lbAlgorithm || 'round_robin'}
            onChange={(e) =>
              onUpdateNode(node.id, { lbAlgorithm: e.target.value as 'round_robin' | 'least_load' })
            }
          >
            <option value="round_robin">{bi('Round-Robin', '轮询分发 (Round-Robin)')}</option>
            <option value="least_load">{bi('Least CPU Load First', '最小 CPU 负载优先 (Least-Load)')}</option>
          </select>
        </div>
      )}

      {node.type === 'cdn_edge' && (
        <div className="sketch-card teal-tint">
          <div className="section-label">
            <span>
              {bi(
                `CDN Edge Cache (${node.cdnCachedKeys?.length || 0} items)`,
                `CDN 边缘缓存 (${node.cdnCachedKeys?.length || 0} 项)`
              )}
            </span>
            <button className="sketch-btn sm" onClick={() => onUpdateNode(node.id, { cdnCachedKeys: [] })}>
              {bi('Purge Cache', '清空缓存')}
            </button>
          </div>
          <div className="mono-box">
            {node.cdnCachedKeys && node.cdnCachedKeys.length > 0
              ? node.cdnCachedKeys.join('\n')
              : bi(
                  'Cache empty (send identical payloads twice through this node to observe MISS -> HIT).',
                  '缓存为空（连续发送相同载荷经过本节点即可触发 MISS → HIT）'
                )}
          </div>
        </div>
      )}

      {node.type === 'dns_root' && (
        <div className="sketch-card amber-tint">
          <div className="section-label">
            <span>{bi('Recursive DNS & DNSSEC', '多级递归 DNS 与 DNSSEC')}</span>
          </div>
          <label className="row-sm text-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(node.dnssecEnabled)}
              onChange={(e) => onUpdateNode(node.id, { dnssecEnabled: e.target.checked })}
            />
            {bi(
              'Enable DNSSEC signature validation (prevents DNS cache poisoning)',
              '启用 DNSSEC 数字签名校验（抵御 DNS 缓存投毒）'
            )}
          </label>
        </div>
      )}

      {node.type === 'vpn_gateway' && (
        <div className="sketch-card teal-tint">
          <div className="section-label">
            <span>{bi('Site-to-Site VPN Tunnel Pairing', 'Site-to-Site VPN 加密隧道配对')}</span>
          </div>
          <div className="field-row">
            <label>{bi('Peer VPN Gateway', '对端 VPN 网关')}</label>
            <select
              className="sketch-select"
              value={node.vpnPeerNodeId || ''}
              onChange={(e) => onUpdateNode(node.id, { vpnPeerNodeId: e.target.value || undefined })}
            >
              <option value="">{bi('Unpaired', '未配对隧道')}</option>
              {allNodes
                .filter((x) => x.type === 'vpn_gateway' && x.id !== node.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.ip})
                  </option>
                ))}
            </select>
          </div>
        </div>
      )}

      <HostOverlaySection node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} />

      {/* 9-Stage Pipeline Composer & Micro-Script Status */}
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>
            {bi(
              `Packet Pipeline Composer (${activeStages.length}/9 stages)`,
              `节点数据包管线自由组装 (${activeStages.length}/9 阶段)`
            )}
          </span>
          {node.customStageIds !== undefined && (
            <button
              className="sketch-btn sm"
              style={{ padding: '1px 6px', fontSize: 10 }}
              onClick={() => onUpdateNode(node.id, { customStageIds: undefined })}
            >
              {bi('Reset', '恢复默认')}
            </button>
          )}
        </div>
        {node.microScript && (
          <div className="mono-box mono-xs row-between">
            <b>
              {bi(
                `Micro-Script Mounted (${node.microScript.split('\n').length} lines)`,
                `已挂载微脚本 (${node.microScript.split('\n').length} 行)`
              )}
            </b>
            <button
              className="sketch-btn sm danger"
              style={{ padding: '1px 6px', fontSize: 10 }}
              onClick={() => onUpdateNode(node.id, { microScript: undefined, scriptState: undefined })}
            >
              {bi('Unload', '卸载脚本')}
            </button>
          </div>
        )}
        <div className="stack-xs">
          {[
            ...activeStages
              .map((sid) => ALL_STAGES.find((st) => st.id === sid))
              .filter((st): st is (typeof ALL_STAGES)[number] => Boolean(st)),
            ...ALL_STAGES.filter((st) => !activeStages.includes(st.id)),
          ].map((st) => {
            const idx = activeStages.indexOf(st.id);
            const checked = idx >= 0;
            return (
              <div
                key={st.id}
                className="row-between text-xs"
                style={{
                  padding: '2px 5px',
                  borderRadius: 5,
                  background: checked ? 'var(--paper-warm)' : 'transparent',
                }}
              >
                <label className="row-xs" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={checked} onChange={() => toggleStage(st.id)} />
                  <span>{checked ? `#${idx + 1} ` : ''}{bi(st.en, st.zh)}</span>
                </label>
                {checked && (
                  <div className="row-xs" style={{ gap: 2 }}>
                    <button
                      className="sketch-btn sm"
                      style={{ padding: '1px 4px' }}
                      onClick={() => moveStage(idx, -1)}
                    >
                      <ArrowUp size={10} />
                    </button>
                    <button
                      className="sketch-btn sm"
                      style={{ padding: '1px 4px' }}
                      onClick={() => moveStage(idx, 1)}
                    >
                      <ArrowDown size={10} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
