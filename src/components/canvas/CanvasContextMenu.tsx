import React from 'react';
import { DeviceType, HostNode, NetworkLink } from '../../engine/types';
import { MEDIUM_CATALOG } from '../../engine/catalog';
import { CanvasViewMode } from '../../store/uiStore';
import { useBi, useLocale } from '../../i18n';
import { localizeMediumLabel } from '../../i18n/catalogLabels';
import { CanvasTool } from '../layout/DevicePalette';

export type CanvasContextMenuState =
  | { kind: 'node'; nodeId: string; x: number; y: number }
  | { kind: 'link'; linkId: string; x: number; y: number }
  | { kind: 'canvas'; worldX: number; worldY: number; x: number; y: number };

interface CanvasContextMenuProps {
  menu: CanvasContextMenuState;
  nodeMap: Map<string, HostNode>;
  links: NetworkLink[];
  canvasViewMode: CanvasViewMode;
  onClose: () => void;
  onStartConnectFrom: (nodeId: string) => void;
  onChangeTool?: (tool: CanvasTool) => void;
  onNodeQuickAction?: (action: 'compose' | 'host' | 'warfare' | 'packets', nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onToggleQuarantineNode?: (nodeId: string) => void;
  onDeleteNodeById?: (nodeId: string) => void;
  onToggleLinkJammed?: (linkId: string) => void;
  onDeleteLinkById?: (linkId: string) => void;
  onDropDeviceAt?: (type: DeviceType, x: number, y: number) => void;
  onFitView: () => void;
  onToggleMacroView: () => void;
}

export const CanvasContextMenu: React.FC<CanvasContextMenuProps> = React.memo(
  ({
    menu,
    nodeMap,
    links,
    canvasViewMode,
    onClose,
    onStartConnectFrom,
    onChangeTool,
    onNodeQuickAction,
    onDuplicateNode,
    onToggleQuarantineNode,
    onDeleteNodeById,
    onToggleLinkJammed,
    onDeleteLinkById,
    onDropDeviceAt,
    onFitView,
    onToggleMacroView,
  }) => {
    const locale = useLocale();
    const bi = useBi();

    return (
      <div
        className="context-menu-card"
        data-testid="canvas-context-menu"
        style={{ left: menu.x, top: menu.y }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {menu.kind === 'node' &&
          (() => {
            const target = nodeMap.get(menu.nodeId);
            if (!target) return null;
            return (
              <>
                <div className="context-menu-header">
                  <span>{target.name}</span>
                  <span className="mono">{target.ip}</span>
                </div>
                {onNodeQuickAction && (
                  <>
                    <button
                      className="context-menu-item"
                      onClick={() => {
                        onNodeQuickAction('compose', target.id);
                        onClose();
                      }}
                    >
                      <span>📤 {bi('Send Packet from Host', '从此主机发包')}</span>
                    </button>
                    <button
                      className="context-menu-item"
                      onClick={() => {
                        onNodeQuickAction('host', target.id);
                        onClose();
                      }}
                    >
                      <span>⚙️ {bi('Configure NIC / Routing / WAF', '配置接口 / 路由 / WAF')}</span>
                    </button>
                  </>
                )}
                <button
                  className="context-menu-item"
                  onClick={() => {
                    onChangeTool?.('connect');
                    onStartConnectFrom(target.id);
                    onClose();
                  }}
                >
                  <span>🔗 {bi('Draw Link from Node', '从此节点拉出连线')}</span>
                  <span className="context-menu-kbd">C</span>
                </button>
                {onDuplicateNode && (
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      onDuplicateNode(target.id);
                      onClose();
                    }}
                  >
                    <span>📋 {bi('Duplicate Node (Auto IP)', '复制节点（自动分配 IP）')}</span>
                    <span className="context-menu-kbd">Ctrl+D</span>
                  </button>
                )}
                {onToggleQuarantineNode && (
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      onToggleQuarantineNode(target.id);
                      onClose();
                    }}
                  >
                    <span>
                      {target.status === 'quarantined'
                        ? bi('🔓 Release Quarantine', '🔓 解除隔离恢复在线')
                        : bi('🔒 Quarantine Node', '🔒 隔离此节点')}
                    </span>
                  </button>
                )}
                {onDeleteNodeById && (
                  <button
                    className="context-menu-item danger"
                    onClick={() => {
                      onDeleteNodeById(target.id);
                      onClose();
                    }}
                  >
                    <span>🗑️ {bi('Delete Node', '删除节点')}</span>
                    <span className="context-menu-kbd">Del</span>
                  </button>
                )}
              </>
            );
          })()}

        {menu.kind === 'link' &&
          (() => {
            const lk = links.find((x) => x.id === menu.linkId);
            if (!lk) return null;
            return (
              <>
                <div className="context-menu-header">
                  <span>{bi('Link Controls', '链路控制')}</span>
                  <span>{localizeMediumLabel(lk.medium, MEDIUM_CATALOG[lk.medium].label, locale)}</span>
                </div>
                {onToggleLinkJammed && (
                  <button
                    className="context-menu-item"
                    onClick={() => {
                      onToggleLinkJammed(lk.id);
                      onClose();
                    }}
                  >
                    <span>
                      {lk.jammed
                        ? bi('✅ Restore Link', '✅ 解除中断/干扰')
                        : bi('⚡ Jam / Cut Link', '⚡ 模拟断线/干扰')}
                    </span>
                  </button>
                )}
                {onDeleteLinkById && (
                  <button
                    className="context-menu-item danger"
                    onClick={() => {
                      onDeleteLinkById(lk.id);
                      onClose();
                    }}
                  >
                    <span>🗑️ {bi('Delete Link', '删除链路')}</span>
                    <span className="context-menu-kbd">Del</span>
                  </button>
                )}
              </>
            );
          })()}

        {menu.kind === 'canvas' && (
          <>
            <div className="context-menu-header">
              <span>{bi('Canvas Actions', '画布快捷操作')}</span>
              <span className="mono">
                ({menu.worldX}, {menu.worldY})
              </span>
            </div>
            {onDropDeviceAt && (
              <>
                <button
                  className="context-menu-item"
                  onClick={() => {
                    onDropDeviceAt('pc', menu.worldX, menu.worldY);
                    onClose();
                  }}
                >
                  <span>💻 {bi('Add Host PC Here', '在此新建主机 PC')}</span>
                </button>
                <button
                  className="context-menu-item"
                  onClick={() => {
                    onDropDeviceAt('router', menu.worldX, menu.worldY);
                    onClose();
                  }}
                >
                  <span>🔀 {bi('Add Router Here', '在此新建路由器')}</span>
                </button>
                <button
                  className="context-menu-item"
                  onClick={() => {
                    onDropDeviceAt('blue_firewall', menu.worldX, menu.worldY);
                    onClose();
                  }}
                >
                  <span>🛡️ {bi('Add Firewall Here', '在此新建防火墙')}</span>
                </button>
                <button
                  className="context-menu-item"
                  onClick={() => {
                    onDropDeviceAt('server', menu.worldX, menu.worldY);
                    onClose();
                  }}
                >
                  <span>🖥️ {bi('Add Server Here', '在此新建业务服务器')}</span>
                </button>
              </>
            )}
            <button
              className="context-menu-item"
              onClick={() => {
                onFitView();
                onClose();
              }}
            >
              <span>🎯 {bi('Fit All to Canvas', '适应画布居中')}</span>
              <span className="context-menu-kbd">Ctrl+0</span>
            </button>
            <button
              className="context-menu-item"
              onClick={() => {
                onToggleMacroView();
                onClose();
              }}
            >
              <span>
                🌐{' '}
                {canvasViewMode === 'as_macro'
                  ? bi('Switch to Flat Topology', '切回平面拓扑图')
                  : bi('Switch to AS Macro View', '切换 AS 宏观分层视图')}
              </span>
            </button>
          </>
        )}
      </div>
    );
  }
);
