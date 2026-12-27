import React from 'react';
import { Cpu, Lock } from 'lucide-react';
import { HostNode, NetworkLink, RfWall, SubnetZone } from '../../engine/types';
import { DEVICE_CATALOG } from '../../engine/catalog';
import { TerminalContext } from '../../engine/terminalEngine';
import { useUiStore } from '../../store/uiStore';
import { useArenaStore } from '../../store/arenaStore';
import { useBi, useT } from '../../i18n';
import { LinkInspector } from './LinkInspector';
import { WallInspector } from './WallInspector';
import { BatchNodeEditor } from './BatchNodeEditor';
import { HostOverviewTab } from './HostOverviewTab';
import { HostRoutingTab } from './HostRoutingTab';
import { HostSecurityTab } from './HostSecurityTab';
import { HostServicesTab } from './HostServicesTab';
import { HostComputeTab } from './HostComputeTab';
import { HostTerminal } from './HostTerminal';

interface HostInspectorProps {
  node: HostNode | null;
  selectedLink: NetworkLink | null;
  selectedWall?: RfWall | null;
  selectedNodes?: HostNode[];
  allNodes: HostNode[];
  subnets: SubnetZone[];
  onUpdateNode: (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onUpdateWall?: (id: string, patch: Partial<RfWall>) => void;
  onDeleteNode: (id: string) => void;
  onDeleteLink: (id: string) => void;
  onDeleteWall?: (id: string) => void;
  onBatchUpdateNodes?: (ids: string[], patch: Partial<HostNode>) => void;
  onBatchDeleteNodes?: (ids: string[]) => void;
  onReconvergeBgp?: () => void;
  terminalActions: Omit<TerminalContext, 'host' | 'allNodes'>;
}

export const HostInspector: React.FC<HostInspectorProps> = ({
  node,
  selectedLink,
  selectedWall,
  selectedNodes,
  allNodes,
  subnets,
  onUpdateNode,
  onUpdateLink,
  onUpdateWall,
  onDeleteNode,
  onDeleteLink,
  onDeleteWall,
  onBatchUpdateNodes,
  onBatchDeleteNodes,
  onReconvergeBgp,
  terminalActions,
}) => {
  const hostSubTab = useUiStore((s) => s.hostSubTab);
  const setHostSubTab = useUiStore((s) => s.setHostSubTab);
  const t = useT();
  const bi = useBi();

  if (selectedNodes && selectedNodes.length > 1 && onBatchUpdateNodes && onBatchDeleteNodes) {
    return (
      <BatchNodeEditor
        selectedNodes={selectedNodes}
        onBatchUpdateNodes={onBatchUpdateNodes}
        onBatchDeleteNodes={onBatchDeleteNodes}
      />
    );
  }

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

  if (!node && selectedWall && onUpdateWall && onDeleteWall) {
    return (
      <WallInspector
        wall={selectedWall}
        onUpdateWall={onUpdateWall}
        onDeleteWall={onDeleteWall}
      />
    );
  }

  if (!node) {
    return (
      <div className="sketch-card amber-tint">
        <b>{bi('No Host, Link, or Wall Selected', '未选中主机、链路或墙体')}</b>
        <div className="text-xs text-muted" style={{ marginTop: 4 }}>
          {bi(
            'Click any node, link, or RF wall on the canvas (or marquee-select multiple hosts for batch edit) to configure everything.',
            '请在画布中单击任意节点、链路或墙体（或框选多台主机批量配置），即可自由修改全部参数。'
          )}
        </div>
      </div>
    );
  }

  const meta = DEVICE_CATALOG[node.type];

  if (node.sealedBlue) {
    return (
      <div className="sketch-card blue-tint stack-sm" data-testid="sealed-node-lock-card">
        <div className="row-sm">
          <Lock size={18} color="var(--blue)" />
          <div>
            <b>{node.name} ({node.ip})</b>
            <div className="text-xs text-muted">{bi('Cryptographically Sealed Blue Defense Node', '已通过主密钥加密封存的蓝方防御节点')}</div>
          </div>
        </div>
        <div className="text-xs">
          {bi(
            'All ACL rules, Stateful DPI/GFW filters, WAF regexes, internal routes, honeypot markers, and vault secrets are encrypted under Scrypt + XChaCha20-Poly1305. Even after breaching this defense, internal configs remain locked until the Blue owner verifies the Master Key.',
            '该节点的全部防火墙 ACL、状态 DPI/GFW 规则、WAF 正则、内部路由、蜜罐标记与金库配置均采用 Scrypt + XChaCha20-Poly1305 强加密封存。即使红方成功突破防线也无法查看具体配置，唯独核对蓝方主密钥后方可解锁。'
          )}
        </div>
        <button
          className="sketch-btn sm primary"
          onClick={() => useArenaStore.getState().setModalOpen(true)}
        >
          <Lock size={12} /> {bi('Enter Master Key to Unlock Blueprint', '输入主密钥核验解锁')}
        </button>
      </div>
    );
  }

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

      {/* Sticky Compact Sub-Tabs */}
      <div className="host-subtabs" role="tablist" aria-label={bi('Host inspector sections', '主机配置分类')}>
        <button
          role="tab"
          aria-selected={hostSubTab === 'overview'}
          className={`host-subtab ${hostSubTab === 'overview' ? 'active' : ''}`}
          data-testid="host-subtab-overview"
          onClick={() => setHostSubTab('overview')}
        >
          {t.hostOverview}
        </button>
        <button
          role="tab"
          aria-selected={hostSubTab === 'routing'}
          className={`host-subtab ${hostSubTab === 'routing' ? 'active' : ''}`}
          data-testid="host-subtab-routing"
          onClick={() => setHostSubTab('routing')}
        >
          {t.hostRouting}
        </button>
        <button
          role="tab"
          aria-selected={hostSubTab === 'security'}
          className={`host-subtab ${hostSubTab === 'security' ? 'active' : ''}`}
          data-testid="host-subtab-security"
          onClick={() => setHostSubTab('security')}
        >
          {t.hostSecurity}
        </button>
        <button
          role="tab"
          aria-selected={hostSubTab === 'services'}
          className={`host-subtab ${hostSubTab === 'services' ? 'active' : ''}`}
          data-testid="host-subtab-services"
          onClick={() => setHostSubTab('services')}
        >
          {t.hostServices}
        </button>
        <button
          role="tab"
          aria-selected={hostSubTab === 'compute'}
          className={`host-subtab ${hostSubTab === 'compute' ? 'active' : ''}`}
          data-testid="host-subtab-compute"
          onClick={() => setHostSubTab('compute')}
        >
          {bi('App', '程序')}
        </button>
        <button
          role="tab"
          aria-selected={hostSubTab === 'terminal'}
          className={`host-subtab ${hostSubTab === 'terminal' ? 'active' : ''}`}
          data-testid="host-subtab-terminal"
          onClick={() => setHostSubTab('terminal')}
        >
          {bi('CLI', '终端')}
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
        <HostRoutingTab node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} onReconvergeBgp={onReconvergeBgp} />
      )}
      {hostSubTab === 'security' && (
        <HostSecurityTab node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} />
      )}
      {hostSubTab === 'services' && (
        <HostServicesTab node={node} allNodes={allNodes} onUpdateNode={onUpdateNode} />
      )}
      {hostSubTab === 'compute' && <HostComputeTab node={node} allNodes={allNodes} />}
      {hostSubTab === 'terminal' && (
        <HostTerminal node={node} allNodes={allNodes} terminalActions={terminalActions} expanded />
      )}
    </div>
  );
};
