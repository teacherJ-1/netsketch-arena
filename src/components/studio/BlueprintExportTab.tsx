import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { BlueprintFormat, exportProductionBlueprint } from '../../engine/blueprintExporter';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi, useLocale } from '../../i18n';

const FORMATS: Array<{ id: BlueprintFormat; labelEn: string; labelZh: string }> = [
  { id: 'nftables', labelEn: 'Linux nftables', labelZh: 'Linux nftables 防火墙' },
  { id: 'suricata', labelEn: 'Suricata IDS/IPS', labelZh: 'Suricata IDS/IPS 规则' },
  { id: 'nginx', labelEn: 'Nginx TLS 1.3 + WAF', labelZh: 'Nginx TLS 1.3 + WAF' },
  { id: 'frr', labelEn: 'FRR (OSPF/BGP/RPKI)', labelZh: 'FRR 路由器 (OSPF/BGP/RPKI)' },
  { id: 'wireguard', labelEn: 'WireGuard / AmneziaWG', labelZh: 'WireGuard / AmneziaWG' },
  { id: 'xray', labelEn: 'Xray VLESS-Reality', labelZh: 'Xray VLESS-Reality JSON' },
  { id: 'containerlab', labelEn: 'Containerlab YAML', labelZh: 'Containerlab 拓扑 YAML' },
];

export const BlueprintExportTab: React.FC = () => {
  const bi = useBi();
  const locale = useLocale();
  const nodes = useTopologyStore((s) => s.nodes);
  const subnets = useTopologyStore((s) => s.subnets);
  const manualLinks = useTopologyStore((s) => s.manualLinks);
  const effectiveLinks = useSessionStore((s) => s.effectiveLinks);
  const customProtocols = useProtocolStore((s) => s.customProtocols);
  const [format, setFormat] = useState<BlueprintFormat>('nftables');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    []
  );

  const exportLinks = effectiveLinks.length > 0 ? effectiveLinks : manualLinks;
  const blueprint = useMemo(
    () => exportProductionBlueprint({ format, nodes, subnets, links: exportLinks, customProtocols, locale }),
    [format, nodes, subnets, exportLinks, customProtocols, locale]
  );

  const sealedCount = nodes.filter((n) => n.sealedBlue).length;

  const handleCopy = () => {
    const p = navigator.clipboard?.writeText(blueprint.content);
    if (!p) return;
    p.then(() => {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
    }).catch(() => {
      setCopied(false);
    });
  };

  const handleDownload = () => {
    const blob = new Blob([blueprint.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = blueprint.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stack-sm" data-testid="blueprint-export-tab">
      <div className="sketch-card blue-tint stack-xs">
        <div className="row-between">
          <b className="row-xs">
            <Terminal size={14} /> {bi('Production Defense Blueprint Exporter', '生产级安全架构配置直出器')}
          </b>
          <span className="tag teal">{blueprint.filename}</span>
        </div>
        <div className="text-xs text-muted">
          {bi(
            'Compile your verified NetSketch Arena topology, firewall ACLs, Stateful DPI/WAF signatures, BGP/RPKI policies, and tunnels directly into production-ready config files.',
            '将沙盘中实测通过的防火墙 ACL、状态 DPI/WAF 规则、BGP/RPKI 路由与加密隧道一键编译为可直接部署到真实生产服务器的配置文件。'
          )}
        </div>
        {sealedCount > 0 && (
          <div className="tag amber text-xs">
            {bi(
              `${sealedCount} encrypted Blue node(s) excluded from export (Master Key required).`,
              `已自动跳过 ${sealedCount} 台加密封存的蓝方节点（需核对主密钥解锁后方可导出）。`
            )}
          </div>
        )}
        <div className="row-wrap">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              className={`sketch-btn sm ${format === f.id ? 'primary' : ''}`}
              onClick={() => setFormat(f.id)}
            >
              {bi(f.labelEn, f.labelZh)}
            </button>
          ))}
        </div>
      </div>

      <div className="sketch-card stack-xs">
        <div className="row-between">
          <b className="text-xs">{blueprint.title}</b>
          <div className="row-xs">
            <button className="sketch-btn sm" onClick={handleCopy}>
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? bi('Copied', '已复制') : bi('Copy Config', '复制配置')}
            </button>
            <button className="sketch-btn sm primary" onClick={handleDownload}>
              <Download size={12} /> {bi('Download File', '下载配置文件')}
            </button>
          </div>
        </div>
        <textarea
          readOnly
          aria-label={bi('Exported production configuration', '导出的生产配置文件')}
          className="sketch-input mono-xs selectable"
          style={{ height: 270, whiteSpace: 'pre', fontFamily: 'var(--font-mono)' }}
          value={blueprint.content}
        />
      </div>
    </div>
  );
};
