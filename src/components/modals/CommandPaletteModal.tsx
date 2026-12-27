import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Server,
  Layers,
  Zap,
  Download,
  Shield,
  Maximize2,
  Compass,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { HostNode, SubnetZone } from '../../engine/types';
import { useUiStore } from '../../store/uiStore';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useT } from '../../i18n';
import { buildCommandPaletteItems, PaletteItem } from './commandPaletteItems';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  nodes: HostNode[];
  subnets: SubnetZone[];
  uiMode: 'standard' | 'architect';
  canvasViewMode: 'flat' | 'as_macro';
  onFocusNode: (nodeId: string) => void;
  onDrillDownSubnet: (subnetId: string) => void;
  onToggleUiMode: () => void;
  onToggleMacroView: () => void;
  onFitView: () => void;
  onEnableRpkiAll: () => void;
  onTriggerOspf: () => void;
  onTriggerBgp: () => void;
  onOpenStudio: () => void;
  onExportPcap: () => void;
  onExportDiagnostics: () => void;
  onResetLayout: () => void;
  onClearPackets: () => void;
  onLoadBlankPreset: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  nodes,
  subnets,
  uiMode,
  canvasViewMode,
  onFocusNode,
  onDrillDownSubnet,
  onToggleUiMode,
  onToggleMacroView,
  onFitView,
  onEnableRpkiAll,
  onTriggerOspf,
  onTriggerBgp,
  onOpenStudio,
  onExportPcap,
  onExportDiagnostics,
  onResetLayout,
  onClearPackets,
  onLoadBlankPreset,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const listRef = useRef<HTMLDivElement | null>(null);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const locale = useUiStore((s) => s.locale);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const t = useT();

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo(
    () =>
      buildCommandPaletteItems({
        nodes,
        subnets,
        uiMode,
        canvasViewMode,
        theme,
        locale,
        query,
        toggleTheme,
        toggleLocale,
        onFocusNode,
        onDrillDownSubnet,
        onToggleUiMode,
        onToggleMacroView,
        onFitView,
        onEnableRpkiAll,
        onTriggerOspf,
        onTriggerBgp,
        onOpenStudio,
        onExportPcap,
        onExportDiagnostics,
        onResetLayout,
        onClearPackets,
        onLoadBlankPreset,
      }),
    [
      canvasViewMode,
      locale,
      nodes,
      onClearPackets,
      onDrillDownSubnet,
      onEnableRpkiAll,
      onExportDiagnostics,
      onExportPcap,
      onFitView,
      onFocusNode,
      onLoadBlankPreset,
      onOpenStudio,
      onResetLayout,
      onToggleMacroView,
      onToggleUiMode,
      onTriggerBgp,
      onTriggerOspf,
      query,
      subnets,
      theme,
      toggleLocale,
      toggleTheme,
      uiMode,
    ]
  );

  useEffect(() => {
    setSelectedIdx((idx) => (items.length === 0 ? 0 : Math.min(idx, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.children[selectedIdx] as HTMLElement | undefined;
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, selectedIdx]);

  if (!open) return null;

  const executeItem = (item?: PaletteItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="modal-backdrop"
      style={{ alignItems: 'flex-start', paddingTop: '11vh', zIndex: 180 }}
      onMouseDown={onClose}
      data-testid="command-palette-modal"
    >
      <div
        ref={dialogRef}
        className="cmd-palette-card"
        role="dialog"
        aria-modal="true"
        aria-label={t.cmdPlaceholder}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '2px solid var(--border-ink)',
            background: 'var(--paper-warm)',
          }}
        >
          <Search size={16} color="var(--blue)" />
          <input
            ref={inputRef}
            data-testid="command-palette-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(items[selectedIdx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={t.cmdPlaceholder}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: 13.5,
              fontWeight: 700,
              color: 'var(--ink)',
              fontFamily: 'var(--font-ui)',
            }}
          />
          <span className="context-menu-kbd">ESC</span>
        </div>

        <div ref={listRef} style={{ overflowY: 'auto', maxHeight: '56vh' }}>
          {items.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 12.5 }}>
              {locale === 'en-US'
                ? 'No matching nodes, subnets, or commands.'
                : '未找到匹配的节点、子网或命令。'}
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                data-testid={`cmd-item-${item.id}`}
                className={`cmd-palette-item ${idx === selectedIdx ? 'selected' : ''}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => executeItem(item)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  {item.category === 'node' ? (
                    <Server size={15} color="#2563EB" />
                  ) : item.category === 'subnet' ? (
                    <Layers size={15} color="#168A76" />
                  ) : item.id === 'act-rpki' ? (
                    <Shield size={15} color="#168A76" />
                  ) : item.id === 'act-pcap' ? (
                    <Download size={15} color="#2563EB" />
                  ) : item.id === 'act-fit' ? (
                    <Maximize2 size={15} color="#D48215" />
                  ) : item.id === 'act-mode' ? (
                    <Compass size={15} color="#D48215" />
                  ) : item.id === 'act-blank' ? (
                    <Sparkles size={15} color="#7C3AED" />
                  ) : item.id === 'act-clear-pkt' ? (
                    <Trash2 size={15} color="#DC3F3F" />
                  ) : (
                    <Zap size={15} color="#7C3AED" />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 800,
                        color: 'var(--ink)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--ink-muted)',
                        fontFamily: 'var(--font-mono)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                {item.badge && (
                  <span
                    className={`tag ${item.category === 'node' ? 'blue' : item.category === 'subnet' ? 'teal' : 'amber'}`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        <div
          style={{
            padding: '6px 12px',
            background: 'var(--paper-warm)',
            borderTop: '1px solid rgba(36, 41, 54, 0.16)',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 10.5,
            color: 'var(--ink-muted)',
          }}
        >
          <span>
            {locale === 'en-US' ? '↑↓ Navigate · Enter Jump / Run' : '↑↓ 选择 · Enter 飞行定位 / 执行'}
          </span>
          <span>
            {locale === 'en-US'
              ? 'Shortcuts: V Select · C Link · M Box · Space Pan · Ctrl+D Dup · Ctrl+0 Fit'
              : '快捷键：V选择 · C连线 · M框选 · Space平移 · Ctrl+D复制 · Ctrl+0居中'}
          </span>
        </div>
      </div>
    </div>
  );
};
