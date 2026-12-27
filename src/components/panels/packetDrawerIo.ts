import { HostNode, SimPacket } from '../../engine/types';
import { exportPacketsToPcap } from '../../engine/pcapExporter';
import { importPcapBytes, importedFramesToSimPackets } from '../../engine/pcapImporter';
import { useSessionStore } from '../../store/sessionStore';
import { bi } from '../../i18n';

export async function importPcapFileToSession(
  file: File,
  nodes: HostNode[]
): Promise<{ ok: boolean; hint: string }> {
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const res = importPcapBytes(buf, 200);
    if (!res.ok || res.frames.length === 0) {
      return {
        ok: false,
        hint: bi(res.error ?? 'No valid frames in .pcap/.pcapng', res.error ?? '未解析到有效 .pcap/.pcapng 帧'),
      };
    }
    const imported = importedFramesToSimPackets(res.frames, nodes);
    const flagged = imported.filter((p) => p.status !== 'delivered').length;
    useSessionStore.getState().setPackets((prev) => [...imported, ...prev].slice(0, 300));
    return {
      ok: true,
      hint:
        flagged > 0
          ? bi(
              `Imported ${imported.length} frames (${flagged} blocked by sandbox rules)`,
              `已导入 ${imported.length} 帧（${flagged} 帧命中沙盘防火墙/DPI拦截）`
            )
          : bi(`Imported ${imported.length} frames`, `已导入 ${imported.length} 帧`),
    };
  } catch {
    return { ok: false, hint: bi('Failed to read .pcap/.pcapng file', '读取 .pcap/.pcapng 文件失败') };
  }
}

export async function exportSessionPacketsToPcap(packets: SimPacket[]): Promise<string | null> {
  if (packets.length === 0) return null;
  const bytes = exportPacketsToPcap(packets);
  const filename = `netsketch-capture-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.pcap`;
  if (window.netSketchBridge?.savePcapBinary) {
    const res = await window.netSketchBridge.savePcapBinary(filename, bytes);
    if (res.canceled) return null;
    return bi(`Exported ${bytes.length} B .pcap`, `已导出 ${bytes.length} B .pcap`);
  }
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.tcpdump.pcap' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return bi(`Downloaded ${bytes.length} B .pcap`, `已下载 ${bytes.length} B .pcap`);
}
