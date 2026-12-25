import React from 'react';
import { Cpu } from 'lucide-react';
import { HostNode, NetworkLink, SubnetZone } from '../../engine/types';
import { DEVICE_CATALOG } from '../../engine/catalog';
import { TerminalContext } from '../../engine/terminalEngine';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';
import { LinkInspector } from './LinkInspector';
import { HostOverviewTab } from './HostOverviewTab';
import { HostRoutingTab } from './HostRoutingTab';
import { HostSecurityTab } from './HostSecurityTab';
import { HostServicesTab } from './HostServicesTab';

interface HostInspectorProps {
  node: HostNode | null;
  selectedLink: NetworkLink | null;
  allNodes: HostNode[];
  subnets: SubnetZone[];
  onUpdateNode: (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onDeleteNode: (id: string) => void;
  onDeleteLink: (id: string) => void;
  onReconvergeBgp?: () => void;
  terminalActions: Omit<TerminalContext, 'host' | 'allNodes'>;
}

export const HostInspector: React.FC<HostInspectorProps> = ({
  node,
  selectedLink,
  allNodes,
  subnets,
  onUpdateNode,
  onUpdateLink,
  onDeleteNode,
  onDeleteLink,
  onReconvergeBgp,
  terminalActions,
}) => {
  const hostSubTab = useUiStore((s) => s.hostSubTab);
  const setHostSubTab = useUiStore((s) => s.setHostSubTab);
  const t = useT();
  const bi = useBi();

  if (!node && selectedLink) {
    return (
      <LinkInspector
        link={selectedLink}
        allNodes={allNodes}
        onUpdateLink={onUpdateLink}
        onDeleteLink={onDeleteLink}
      />
    );
  }

  if (!node) {
    return (
      <div className="sketch-card amber-tint">
        <b>{bi('No Host or Link Selected', '未选中主机或链路')}</b>
        <div className="text-xs text-muted" style={{ marginTop: 4 }}>
          {bi(
            'Click any node or link on the canvas to edit IPs, subnets, multi-NICs, routing/BGP policies, firewall ACLs, WAF rules, or run commands in the host CLI.',
            '请在画布中单击任意节点或链路，即可编辑 IP/子网/多网卡、查看路由与 BGP 策略、配置防火墙 ACL 与 WAF，并在终端中执行命令。'
          )}
        </div>
      </div>
    );
  }

  const meta = DEVICE_CATALOG[node.type];

  return (
    <div className="stack-sm">
      {/* Compact Host Identity Header */}
      <div className="sketch-card" style={{ padding: '8px 10px' }}>
        <div className="row-sm" style={{ gap: 9 }}>
          <img src={meta.iconPath} alt={node.name} style={{ width: 40, height: 40, objectFit: 'contain' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-between">
              <b className="truncate" style={{ fontSize: 13.5 }}>
                {node.name}
              </b>
              <div className="row-xs">
                {node.anycastIp && <span className="tag teal">{node.anycastIp}</span>}
                <span
                  className={`tag ${
                    node.status === 'online' ? 'teal' : node.status === 'quarantined' ? 'red' : 'amber'
                  }`}
                >
                  {node.status.toUpperCase()}
                </span>
              </div>
            </div>
            <div className="mono-xs text-muted">
              {node.ip} · {node.os} · {node.mac}
            </div>
            <div className="row-sm" style={{ marginTop: 4 }}>
              <Cpu size={11} />
              <div
                style={{
                  flex: 1,
                  height: 6,
                  background: 'var(--paper-warm)',
                  border: '1px solid var(--border-ink)',
                  borderRadius: 99,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, node.cpuLoad)}%`,
                    height: '100%',
                    background: node.cpuLoad > 75 ? 'var(--red)' : 'var(--teal)',
                  }}
                />
              </div>
              <span className="mono-xs">CPU {node.cpuLoad}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Sticky Compact Sub-Tabs */}
      <div className="host-subtabs" role="tablist" aria-label={bi('Host inspector sections', '主机配置分类')}>
        <button
          className={`host-subtab ${hostSubTab === 'overview' ? 'active' : ''}`}
          data-testid="host-subtab-overview"
          onClick={() => setHostSubTab('overview')}
        >
          {t.hostOverview}
        </button>
        <button
          className={`host-subtab ${hostSubTab === 'routing' ? 'active' : ''}`}
          data-testid="host-subtab-routing"
          onClick={() => setHostSubTab('routing')}
        >
          {t.hostRouting}
        </button>
        <button
          className={`host-subtab ${hostSubTab === 'security' ? 'active' : ''}`}
          data-testid="host-subtab-security"
          onClick={() => setHostSubTab('security')}
        >
          {t.hostSecurity}
        </button>
        <button
          className={`host-subtab ${hostSubTab === 'services' ? 'active' : ''}`}
          data-testid="host-subtab-services"
          onClick={() => setHostSubTab('services')}
        >
          {t.hostServices}
        </button>
      </div>

      {hostSubTab === 'overview' && (
        <HostOverviewTab
          node={node}
          allNodes={allNodes}
          subnets={subnets}
          onUpdateNode={onUpdateNode}
          onDeleteNode={onDeleteNode}
          terminalActions={terminalActions}
        />
      )}
      {hostSubTab === 'routing' && (
        <HostRoutingTab node={node} onUpdateNode={onUpdateNode} onReconvergeBgp={onReconvergeBgp} />
      )}
      {hostSubTab === 'security' && (
        <HostSecurityTab node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} />
      )}
      {hostSubTab === 'services' && (
        <HostServicesTab node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} />
      )}
    </div>
  );
};
