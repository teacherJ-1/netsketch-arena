import React, { useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Compass, Sparkles, X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useUiStore } from '../../store/uiStore';
import { useBi } from '../../i18n';

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onDismissForever: () => void;
  onOpenPostMortem: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  onClose,
  onDismissForever,
  onOpenPostMortem,
}) => {
  const bi = useBi();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const steps = [
    {
      title: bi('1. Draw, Snap & Auto-Layout Topologies', '1. 拖拽构图、智能吸附与一键排布'),
      desc: bi(
        'Drag devices from the left palette or press Ctrl+C / Ctrl+V to clone whole subgraphs (including internal links). Use the top canvas "Snap" & "Auto-Layout" buttons to align tiers cleanly.',
        '从左侧拖拽设备，或框选多个节点按 Ctrl+C / Ctrl+V 连同内部链路整体克隆；点击画布顶部「吸附」与「自动排布」按钮即可自动分层对齐。'
      ),
      actionLabel: bi('Try Auto-Layout Hint', '查看画布布局'),
      onAction: () => useUiStore.getState().requestFitView(),
    },
    {
      title: bi('2. Inspect Hosts & Split Red/Blue CLI', '2. 检查主机状态与双屏红蓝终端'),
      desc: bi(
        'Click any host to inspect its NICs, BGP/OSPF routes, ACLs, and real Linux CLI. Try Unix pipes like "ip route | grep 10 | wc -l", Ctrl+R history search, and "Split CLI" to watch two hosts side-by-side.',
        '点击任意主机查看网卡、BGP/OSPF 路由、防火墙规则与真实终端。支持 "ip route | grep 10 | wc -l" 多级管道、Ctrl+R 历史反搜以及「双屏终端」同时盯红蓝两台主机。'
      ),
      actionLabel: bi('Open Host Terminal Tab', '打开主机终端面板'),
      onAction: () => {
        const u = useUiStore.getState();
        if (u.rightCollapsed) u.toggleRight();
        u.setDockTab('host');
        u.setHostSubTab('terminal');
      },
    },
    {
      title: bi('3. Mini-Wireshark Display Filter & .pcap Replay', '3. Mini-Wireshark 显示过滤与 .pcap 导入'),
      desc: bi(
        'Expand the bottom Capture Drawer to filter frames with Wireshark syntax (e.g. ip.src == 10.0.10.2 && tcp.port == 443 && !tls), click "Follow Stream", or import real .pcap captures.',
        '展开底部抓包抽屉，使用 Wireshark 布尔语法（如 ip.src == 10.0.10.2 && tcp.port == 443 && !tls）精准过滤、点击「追踪流」，或直接导入真实 .pcap 样本。'
      ),
      actionLabel: bi('Expand Capture Drawer', '展开底部抓包器'),
      onAction: () => useUiStore.getState().requestExpandDrawer(),
    },
    {
      title: bi('4. Time-Travel DVR, Post-Mortem & Containerlab Export', '4. 关键帧回放、ATT&CK 复盘与生产导出'),
      desc: bi(
        'Scrub the DVR timeline to inspect historical congestion & SLA keyframes, open the MITRE ATT&CK Post-Mortem Scorecard, or export nftables / Suricata / Nginx / Containerlab configs.',
        '拖动 DVR 时间轴回看历史拥塞与 SLA 关键帧快照，打开 MITRE ATT&CK 赛后评分卡，或一键导出可落地的 nftables / Suricata / Nginx / Containerlab 配置。'
      ),
      actionLabel: bi('Open Post-Mortem Scorecard', '预览赛后复盘评分卡'),
      onAction: () => {
        onClose();
        onOpenPostMortem();
      },
    },
  ];

  const current = steps[stepIdx] ?? steps[0]!;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={bi('Interactive Onboarding Tour', '交互式新手引导闯关')}
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 900, fontSize: 16 }}>
            <Compass size={17} color="var(--blue)" />
            {bi('Quick-Start Interactive Guide', '新手交互式 4 步上手引导')}
          </div>
          <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close', '关闭')}>
            <X size={14} />
          </button>
        </div>

        {/* Step progress pills */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {steps.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStepIdx(idx)}
              style={{
                flex: 1,
                height: 7,
                borderRadius: 99,
                border: '1px solid var(--border-ink)',
                background: idx <= stepIdx ? 'var(--blue)' : 'var(--paper-warm)',
                cursor: 'pointer',
              }}
              aria-label={`Step ${idx + 1}`}
            />
          ))}
        </div>

        <div className="sketch-card blue-tint" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 900, fontSize: 14.5, marginBottom: 6 }}>
            <Sparkles size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
            {current.title}
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--ink)' }}>
            {current.desc}
          </p>
          <button
            type="button"
            className="sketch-btn sm teal"
            onClick={() => {
              current.onAction();
            }}
          >
            <CheckCircle2 size={12} /> {current.actionLabel}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button className="sketch-btn sm" onClick={onDismissForever}>
            {bi("Don't show again", '不再提示')}
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="sketch-btn sm"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={13} /> {bi('Prev', '上一步')}
            </button>
            {stepIdx < steps.length - 1 ? (
              <button
                className="sketch-btn sm primary"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              >
                {bi('Next', '下一步')} <ChevronRight size={13} />
              </button>
            ) : (
              <button className="sketch-btn sm primary" onClick={onDismissForever}>
                {bi('Start Building', '开始演练')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
