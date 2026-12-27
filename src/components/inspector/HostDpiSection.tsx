import React, { useEffect, useState } from 'react';
import { Flame, Shield, Sliders } from 'lucide-react';
import { DpiFirewallConfig, HostNode } from '../../engine/types';
import { ENTERPRISE_NGFW_DPI_PROFILE, GFW_CLASS_DPI_PROFILE } from '../../engine/dpiEngine';
import { useBi } from '../../i18n';
import { DpiRuleWorkbenchModal } from './DpiRuleWorkbenchModal';

interface HostDpiSectionProps {
  node: HostNode;
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

const DEFAULT_DISABLED_DPI: DpiFirewallConfig = {
  ...GFW_CLASS_DPI_PROFILE,
  enabled: false,
};

export const HostDpiSection: React.FC<HostDpiSectionProps> = ({ node, onUpdateNode }) => {
  const bi = useBi();
  const dpi = node.dpiConfig ?? DEFAULT_DISABLED_DPI;
  const sniJoined = dpi.blockedSniPatterns.join(', ');
  const [sniDraft, setSniDraft] = useState(sniJoined);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);

  useEffect(() => {
    setSniDraft(sniJoined);
  }, [node.id, sniJoined]);

  const patchDpi = (partial: Partial<DpiFirewallConfig>) => {
    onUpdateNode(node.id, { dpiConfig: { ...dpi, ...partial } });
  };

  return (
    <div className="sketch-card red-tint stack-xs" data-testid="host-dpi-section">
      <div className="section-label">
        <span>
          <Flame size={12} style={{ verticalAlign: -2 }} />{' '}
          {bi('Carrier / GFW-Class Stateful DPI Engine', '国家级 / 运营商状态 DPI 防火墙引擎')}
        </span>
        <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={dpi.enabled}
            onChange={(e) => patchDpi({ enabled: e.target.checked })}
          />
          {dpi.enabled ? bi('ACTIVE', '已启用') : bi('OFF', '关闭')}
        </label>
      </div>

      <div className="row-wrap">
        <button
          className="sketch-btn sm danger"
          onClick={() => {
            const p = { ...GFW_CLASS_DPI_PROFILE };
            setSniDraft(p.blockedSniPatterns.join(', '));
            onUpdateNode(node.id, { dpiConfig: p });
          }}
        >
          <Flame size={11} /> {bi('Load GFW-Class Profile', '一键加载 GFW 级策略')}
        </button>
        <button
          className="sketch-btn sm primary"
          onClick={() => {
            const p = { ...ENTERPRISE_NGFW_DPI_PROFILE };
            setSniDraft(p.blockedSniPatterns.join(', '));
            onUpdateNode(node.id, { dpiConfig: p });
          }}
        >
          <Shield size={11} /> {bi('Load Enterprise NGFW', '一键加载大厂 NGFW')}
        </button>
      </div>

      {dpi.enabled && (
        <div className="stack-xs text-xs">
          <div className="row-wrap">
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.sniInspection} onChange={(e) => patchDpi({ sniInspection: e.target.checked })} />
              {bi('SNI RST Inject', 'SNI 检测+RST 注入')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.ja4StrictFilter} onChange={(e) => patchDpi({ ja4StrictFilter: e.target.checked })} />
              {bi('Strict Browser JA4', '严格浏览器 JA4 指纹')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.entropyFilter} onChange={(e) => patchDpi({ entropyFilter: e.target.checked })} />
              {bi('High-Entropy Filter', '全加密熵值阻断')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.activeProbing} onChange={(e) => patchDpi({ activeProbing: e.target.checked })} />
              {bi('Active Probing', '主动探测识别')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.blockWireguardSig} onChange={(e) => patchDpi({ blockWireguardSig: e.target.checked })} />
              {bi('Block WireGuard Sig', '阻断原生 WG 特征')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.blockQuicUdp} onChange={(e) => patchDpi({ blockQuicUdp: e.target.checked })} />
              {bi('Block QUIC/UDP', '封锁 QUIC/UDP')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={dpi.dnsPoisoning} onChange={(e) => patchDpi({ dnsPoisoning: e.target.checked })} />
              {bi('UDP/53 DNS Poison', '明文 DNS 污染')}
            </label>
          </div>

          <div className="grid-2">
            <div className="field-row">
              <label>{bi('Blocked SNI Domains (comma)', 'SNI 黑名单域名（逗号分隔）')}</label>
              <input
                className="sketch-input mono-xs"
                value={sniDraft}
                onChange={(e) => {
                  setSniDraft(e.target.value);
                  patchDpi({
                    blockedSniPatterns: e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  });
                }}
              />
            </div>
            <div className="field-row">
              <label>{bi(`Entropy Threshold (${dpi.entropyThreshold} b/B)`, `熵值阻断阈值 (${dpi.entropyThreshold} b/B)`)}</label>
              <input
                type="range"
                min={6.8}
                max={7.98}
                step={0.02}
                value={dpi.entropyThreshold}
                onChange={(e) => patchDpi({ entropyThreshold: Number(e.target.value) })}
              />
            </div>
          </div>

          <button
            className="sketch-btn sm primary"
            data-testid="open-dpi-workbench-btn"
            onClick={() => setWorkbenchOpen(true)}
          >
            <Sliders size={12} />{' '}
            {bi(
              `Programmable USENIX-23 / Byte Rules (${dpi.customRules?.length ?? 0}) & JS Inspector`,
              `可编程 USENIX 论文参数 / 自定义字节规则 (${dpi.customRules?.length ?? 0}) & JS 脚本`
            )}
          </button>
        </div>
      )}

      <DpiRuleWorkbenchModal
        open={workbenchOpen}
        nodeName={node.name}
        dpi={dpi}
        onChangeDpi={(next) => onUpdateNode(node.id, { dpiConfig: next })}
        onClose={() => setWorkbenchOpen(false)}
      />
    </div>
  );
};
