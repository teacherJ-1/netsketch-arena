import React, { useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { useTopologyStore } from '../../store/topologyStore';

const SAMPLE_WAF_PACK = {
  schema: 'netsketch-pack/v1',
  id: 'community-waf-scrubber',
  name: '社区 WAF 与抗 DDoS 清洗包',
  version: '1.0.0',
  author: 'NetSketch Community',
  description: '声明式 JSON 扩展包：新增云端 WAF 清洗器与流量探针设备模板',
  devices: [
    {
      id: 'waf_scrubber',
      label: 'WAF 流量清洗器',
      shortLabel: 'WAF 清洗',
      baseType: 'blue_firewall',
      stageIds: ['l2_vlan_dai', 'conntrack_acl', 'lpm_routing', 'ips_span', 'link_queue'],
      defaultServices: [{ port: 443, protocol: 'HTTPS', service: 'WAF-Reverse-Proxy', state: 'open' }],
      description: '专注 L4/L7 清洗与 SYN Cookie 缓解的自定义设备',
    },
  ],
};

interface StudioPacksTabProps {
  onImportExtensionPack: (rawJson: string) => { ok: boolean; message: string };
}

export const StudioPacksTab: React.FC<StudioPacksTabProps> = ({ onImportExtensionPack }) => {
  const extensionPacks = useTopologyStore((s) => s.extensionPacks);
  const [packJson, setPackJson] = useState('');
  const [packMsg, setPackMsg] = useState('');

  return (
    <div className="sketch-card">
      <div className="section-label">
        <span>JSON 扩展包 (.netsketch-pack.json · 白名单声明，无任意代码执行)</span>
        <button
          className="sketch-btn sm teal"
          onClick={() => {
            const res = onImportExtensionPack(JSON.stringify(SAMPLE_WAF_PACK));
            setPackMsg(res.message);
          }}
        >
          <Plus size={12} /> 安装示例 WAF 扩展包
        </button>
      </div>
      <textarea
        className="sketch-input mono-sm"
        rows={4}
        style={{ marginBottom: 6 }}
        value={packJson}
        onChange={(e) => setPackJson(e.target.value)}
        placeholder="粘贴 netsketch-pack/v1 JSON，或将 .netsketch-pack.json 放入便携版 plugins/ 目录自动加载..."
      />
      <div className="row-sm" style={{ marginBottom: 8 }}>
        <button
          className="sketch-btn sm primary"
          onClick={() => {
            const res = onImportExtensionPack(packJson);
            setPackMsg(res.message);
            if (res.ok) setPackJson('');
          }}
        >
          <Upload size={12} /> 校验并安装扩展包
        </button>
        {packMsg && (
          <span className="text-xs" style={{ fontWeight: 700 }}>
            {packMsg}
          </span>
        )}
      </div>
      <div className="stack-xs">
        {extensionPacks.map((ep) => (
          <div key={ep.id} className="sub-row-card" style={{ background: '#EEF5FF' }}>
            <b>{ep.name}</b> v{ep.version} · by {ep.author}
            <div className="text-xs text-muted">{ep.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
