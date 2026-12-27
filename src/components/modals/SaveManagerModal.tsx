import React, { useEffect, useRef, useState } from 'react';
import { Save, FolderOpen, Trash2, X, CheckCircle2, RefreshCw, HardDrive } from 'lucide-react';
import { SavedScenarioSlot } from '../../engine/types';
import { getSavesFolderPath } from '../../engine/saveStorage';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBi, useLocale } from '../../i18n';

interface SaveManagerModalProps {
  open: boolean;
  onClose: () => void;
  saves: SavedScenarioSlot[];
  activeSaveId: string | null;
  currentNodeCount: number;
  currentSubnetCount: number;
  currentLinkCount: number;
  currentWallCount: number;
  onSaveAsNew: (name: string, description: string) => Promise<void>;
  onOverwriteSave: (slot: SavedScenarioSlot) => Promise<void>;
  onLoadSave: (slot: SavedScenarioSlot) => void;
  onDeleteSave: (id: string) => Promise<void>;
}

export const SaveManagerModal: React.FC<SaveManagerModalProps> = ({
  open,
  onClose,
  saves,
  activeSaveId,
  currentNodeCount,
  currentSubnetCount,
  currentLinkCount,
  currentWallCount,
  onSaveAsNew,
  onOverwriteSave,
  onLoadSave,
  onDeleteSave,
}) => {
  const locale = useLocale();
  const bi = useBi();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [savesDir, setSavesDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setConfirmDeleteId(null);
      const now = new Date();
      const stampEn = `${now.getMonth() + 1}-${now.getDate()}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const stampZh = `${now.getMonth() + 1}月${now.getDate()}日_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      setName(locale === 'en-US' ? `Custom_Topology_${stampEn}` : `我的自定义拓扑_${stampZh}`);
      setDesc(
        locale === 'en-US'
          ? `${currentNodeCount} hosts, ${currentSubnetCount} subnets, ${currentLinkCount} links`
          : `含 ${currentNodeCount} 台主机、${currentSubnetCount} 个子网、${currentLinkCount} 条链路`
      );
      void getSavesFolderPath().then(setSavesDir);
    }
  }, [open, currentNodeCount, currentSubnetCount, currentLinkCount, locale]);

  if (!open) return null;

  const activeSlot = saves.find((s) => s.id === activeSaveId) || null;

  const handleSaveNew = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSaveAsNew(name.trim(), desc.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={bi('Local Saves & Custom Scenario Library', '本地存档与自定义场景库')}
        style={{ width: 'min(740px, 94vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>
              {bi('💾 Local Saves & Custom Scenario Library', '💾 本地存档与自定义场景库')}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
              <HardDrive size={11} style={{ verticalAlign: -1 }} /> {bi('Storage path:', '磁盘持久化路径:')}{' '}
              <code>{savesDir || 'saves/'}</code>{' '}
              {bi(
                '(auto-save is enabled and resumes on next launch)',
                '（同时已开启退出自动暂存，下次打开自动续接）'
              )}
            </div>
          </div>
          <button className="sketch-btn sm" onClick={onClose}>
            <X size={14} /> {bi('Close', '关闭')}
          </button>
        </div>

        {/* Save Current Canvas Card */}
        <div className="sketch-card teal-tint" style={{ marginBottom: 14 }}>
          <div className="section-label">
            <span>{bi('Save Current Canvas (Ctrl+S)', '保存当前画布到存档库 (Ctrl+S)')}</span>
            <span className="tag teal">
              {bi(
                `Current: ${currentNodeCount} Hosts · ${currentLinkCount} Links · ${currentSubnetCount} Subnets · ${currentWallCount} Walls`,
                `当前: ${currentNodeCount} 主机 · ${currentLinkCount} 链路 · ${currentSubnetCount} 子网 · ${currentWallCount} 墙体`
              )}
            </span>
          </div>

          <div className="grid-2" style={{ marginBottom: 8 }}>
            <div className="field-row">
              <label>{bi('Save Name', '存档名称')}</label>
              <input
                className="sketch-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={bi('e.g. Campus Multi-Subnet ARP Lab', '例如：校园网多子网防ARP演练')}
              />
            </div>
            <div className="field-row">
              <label>{bi('Notes (Optional)', '场景备注 (可选)')}</label>
              <input
                className="sketch-input"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder={bi(
                  'Document topology purpose, CIDR plan, or red-blue goals...',
                  '记录本拓扑的用途、子网规划或攻防目标...'
                )}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="sketch-btn primary" disabled={busy || !name.trim()} onClick={handleSaveNew}>
              <Save size={14} /> {bi('Save as New Slot', '存为新存档')}
            </button>
            {activeSlot && (
              <button
                className="sketch-btn amber"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onOverwriteSave(activeSlot);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <RefreshCw size={14} />{' '}
                {bi(`Overwrite "${activeSlot.name}"`, `覆盖更新当前存档「${activeSlot.name}」`)}
              </button>
            )}
          </div>
        </div>

        {/* Saved Slots List */}
        <div className="section-label">
          <span>
            {bi(
              `Saved Custom Scenarios (${saves.length}) — also switchable from the top dropdown`,
              `已保存的自定义场景 (${saves.length}) — 也可直接从顶部下拉菜单一键切换`
            )}
          </span>
        </div>

        {saves.length === 0 ? (
          <div className="sketch-card amber-tint" style={{ textAlign: 'center', padding: 20 }}>
            <b>{bi('No named save slots yet', '还没有手动命名的存档')}</b>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
              {bi(
                'Arrange hosts, subnets, RF walls, and firewall rules on the canvas, then click "Save as New Slot" above to persist locally.',
                '你可以自由在画布部署主机、子网、墙体和防火墙规则，然后点击上方「存为新存档」永久保存到本地硬盘！'
              )}
            </div>
          </div>
        ) : (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}
          >
            {saves.map((s) => {
              const isCurrent = s.id === activeSaveId;
              return (
                <div
                  key={s.id}
                  className={`sketch-card ${isCurrent ? 'blue-tint' : ''}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <b style={{ fontSize: 13.5 }}>{s.name}</b>
                      {isCurrent && (
                        <span className="tag blue">
                          <CheckCircle2 size={11} /> {bi('Active', '当前使用中')}
                        </span>
                      )}
                    </div>
                    {s.description && (
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {s.description}
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: 11,
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--ink-muted)',
                        marginTop: 3,
                      }}
                    >
                      {bi(
                        `${s.nodes.length} Hosts · ${s.links.length} Links · ${s.subnets.length} Subnets · ${(s.walls || []).length} Walls · Saved ${new Date(s.updatedAt).toLocaleString('en-US')}`,
                        `${s.nodes.length} 主机 · ${s.links.length} 链路 · ${s.subnets.length} 子网 · ${(s.walls || []).length} 墙体 · 保存于 ${new Date(s.updatedAt).toLocaleString('zh-CN')}`
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                    <button
                      className="sketch-btn sm primary"
                      disabled={busy}
                      onClick={() => {
                        onLoadSave(s);
                        onClose();
                      }}
                    >
                      <FolderOpen size={12} /> {bi('Load', '载入继续')}
                    </button>
                    <button
                      className="sketch-btn sm teal"
                      disabled={busy}
                      title={bi('Overwrite this slot with current canvas', '用当前画布内容覆盖此存档')}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onOverwriteSave(s);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <RefreshCw size={12} /> {bi('Overwrite', '覆盖')}
                    </button>
                    {confirmDeleteId === s.id ? (
                      <>
                        <button
                          className="sketch-btn sm danger"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onDeleteSave(s.id);
                              setConfirmDeleteId(null);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {bi('Confirm', '确认删除')}
                        </button>
                        <button
                          className="sketch-btn sm"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {bi('Cancel', '取消')}
                        </button>
                      </>
                    ) : (
                      <button
                        className="sketch-btn sm danger"
                        disabled={busy}
                        title={bi('Delete this save slot', '删除此存档')}
                        onClick={() => setConfirmDeleteId(s.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
