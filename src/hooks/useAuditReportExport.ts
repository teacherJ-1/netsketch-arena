import { sanitizeDiagnostics } from './sanitizeDiagnostics';
import { useCallback } from 'react';
import { SCENARIO_PRESETS } from '../engine/presets';
import { generateAuditReportMarkdown } from '../engine/missions';
import { exportPacketsToPcap } from '../engine/pcapExporter';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { bi } from '../i18n';
import { getLocalizedPresetName } from '../i18n/detectLocale';

export function useAuditReportExport() {
  const handleExportAuditReport = useCallback(async () => {
    try {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      const allPresets = [...SCENARIO_PRESETS, ...topo.extraPresets];
      const locale = useUiStore.getState().locale;
      const rawPreset = allPresets.find((p) => p.id === topo.activePresetId);
      const presetName = rawPreset
        ? getLocalizedPresetName(rawPreset.id, rawPreset.name, locale)
        : bi('Custom Sandbox', '自定义沙盘');
      const md = generateAuditReportMarkdown({
        presetName,
        subnets: topo.subnets,
        locale,
        ctx: {
          nodes: topo.nodes,
          links: session.effectiveLinks,
          walls: topo.walls,
          mitmSessions: session.mitmSessions,
          packets: session.packets,
          tcpSessions: session.tcpSessions,
          scores: session.scores,
          stp: session.stp,
        },
      });
      const filename = bi(
        `NetSketch-Security-Audit-${topo.activePresetId}.md`,
        `NetSketch-安全审计报告-${topo.activePresetId}.md`
      );
      if (window.netSketchBridge?.isElectron && window.netSketchBridge.saveTextReport) {
        const res = await window.netSketchBridge.saveTextReport(filename, md);
        if (!res.canceled) {
          session.pushEvent('blue', 'success', bi('Security audit report exported', '安全审计报告已导出'), res.filePath || '');
          session.showToast(bi('Security audit report exported', '安全审计报告已导出'), 'success');
        }
        return;
      }
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      session.showToast(bi('Security audit report downloaded', '安全审计报告已下载'), 'success');
    } catch (err) {
      useSessionStore
        .getState()
        .showToast(
          bi(
            `Audit report export failed: ${err instanceof Error ? err.message : String(err)}`,
            `审计报告导出失败: ${err instanceof Error ? err.message : String(err)}`
          ),
          'error'
        );
    }
  }, []);

  const handleExportDiagnostics = useCallback(async () => {
    try {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      const snap = {
        activePresetId: topo.activePresetId,
        subnets: topo.subnets,
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        scores: session.scores,
      };
      if (window.netSketchBridge?.exportDiagnosticBundle) {
        const res = await window.netSketchBridge.exportDiagnosticBundle(snap);
        if (!res.canceled) {
          session.pushEvent('system', 'success', bi('Sanitized diagnostics exported', '已导出脱敏诊断包'), res.filePath || '');
          session.showToast(bi('Sanitized diagnostics exported', '已导出脱敏诊断包'), 'success');
        }
        return;
      }
      const blob = new Blob(
        [
          JSON.stringify(
            { exportedAt: new Date().toISOString(), snapshot: sanitizeDiagnostics(snap) },
            null,
            2
          ),
        ],
        {
          type: 'application/json',
        }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `netsketch-diagnostics-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      session.showToast(bi('Diagnostics downloaded', '诊断包已下载'), 'success');
    } catch (err) {
      useSessionStore
        .getState()
        .showToast(
          bi(
            `Diagnostics export failed: ${err instanceof Error ? err.message : String(err)}`,
            `诊断包导出失败: ${err instanceof Error ? err.message : String(err)}`
          ),
          'error'
        );
    }
  }, []);

  const handleExportPcapQuick = useCallback(async () => {
    const session = useSessionStore.getState();
    if (session.packets.length === 0) {
      session.pushEvent(
        'system',
        'warning',
        bi('No captured packets to export', '暂无抓包可导出'),
        bi('Send at least one packet before exporting .pcap', '请先发送至少一个数据包后再导出 .pcap')
      );
      session.showToast(bi('No captured packets to export', '暂无抓包可导出'), 'error');
      return;
    }
    try {
      const bytes = exportPacketsToPcap(session.packets);
      const filename = `netsketch-capture-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.pcap`;
      if (window.netSketchBridge?.savePcapBinary) {
        const res = await window.netSketchBridge.savePcapBinary(filename, bytes);
        if (!res.canceled) {
          session.pushEvent('system', 'success', bi('Exported standard .pcap', '已导出标准 .pcap'), res.filePath || filename);
          session.showToast(bi(`Exported ${bytes.length} B .pcap`, `已导出 ${bytes.length} B .pcap`), 'success');
        }
        return;
      }
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.tcpdump.pcap' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      session.showToast(bi(`Downloaded ${bytes.length} B .pcap`, `已下载 ${bytes.length} B .pcap`), 'success');
    } catch (err) {
      session.showToast(
        bi(
          `PCAP export failed: ${err instanceof Error ? err.message : String(err)}`,
          `PCAP 导出失败: ${err instanceof Error ? err.message : String(err)}`
        ),
        'error'
      );
    }
  }, []);

  return {
    handleExportAuditReport,
    handleExportDiagnostics,
    handleExportPcapQuick,
  };
}
