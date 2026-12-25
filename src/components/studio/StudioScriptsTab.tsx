import React, { useState } from 'react';
import { MICRO_SCRIPT_TEMPLATES, validateMicroScript } from '../../engine/sandboxScriptEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useLocale } from '../../i18n';

const EN_SCRIPT_TEMPLATES: Record<string, { name: string; script: string }> = {
  'modbus-scada': {
    name: '🏭 ICS Modbus-TCP Protocol Guard',
    script: `# Modbus-TCP SCADA Security Guard (Zero-Host Sandbox)
inc state.modbus_seen 1
if pkt.payload contains "FC=0x06" then drop "MODBUS_ILLEGAL_WRITE: Unauthorized PLC register write!"
if pkt.payload contains "FC=0x05" then drop "MODBUS_ILLEGAL_COIL: Blocked illegal coil write!"
if pkt.payload contains "FC=0x03" then reply "MODBUS_RESP FC=0x03 TEMP=42.6C VALVE=OPEN"
trace "MODBUS_OK"`,
  },
  'mini-bbr-pacer': {
    name: '⚡ Mini-BBR Pacer & Burst Limiter',
    script: `# Mini-BBR Pacing & Burst Guard
inc state.burst 1
if state.burst > 6 then drop "BBR_PACER_DROP: Burst threshold exceeded"
if state.burst > 3 then add_latency 18
if state.burst > 3 then trace "BBR_PACING_18MS"`,
  },
};

export const StudioScriptsTab: React.FC = () => {
  const locale = useLocale();
  const bi = useBi();
  const isEn = locale === 'en-US';
  const nodes = useTopologyStore((s) => s.nodes);
  const setNodes = useTopologyStore((s) => s.setNodes);
  const markDirty = useTopologyStore((s) => s.markDirty);

  const defaultTpl = MICRO_SCRIPT_TEMPLATES[0];
  const initialScript =
    (isEn && defaultTpl ? EN_SCRIPT_TEMPLATES[defaultTpl.id]?.script : defaultTpl?.script) ?? '';

  const [scriptNodeId, setScriptNodeId] = useState('');
  const [scriptBody, setScriptBody] = useState(initialScript);
  const [scriptMsg, setScriptMsg] = useState('');

  return (
    <div className="sketch-card teal-tint">
      <div className="section-label">
        <span>
          {bi(
            'Sandboxed Micro-Script Engine (No eval / DOM / Node access, max 128 steps/pkt, && / || supported)',
            '受限沙盒微脚本引擎（无 eval / DOM / Node 权限，单包最多 128 步，支持 && 与 ||）'
          )}
        </span>
      </div>
      <div className="row-wrap" style={{ marginBottom: 8 }}>
        <select
          className="sketch-select"
          style={{ flex: 1 }}
          value={scriptNodeId || nodes[0]?.id || ''}
          onChange={(e) => {
            const nid = e.target.value;
            setScriptNodeId(nid);
            const found = nodes.find((x) => x.id === nid);
            if (found?.microScript) setScriptBody(found.microScript);
          }}
        >
          {nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {bi('Target Node:', '挂载目标节点:')} {n.name} ({n.ip})
              {n.microScript ? bi(' [Mounted]', ' [已挂载]') : ''}
            </option>
          ))}
        </select>
        {MICRO_SCRIPT_TEMPLATES.map((tpl) => {
          const tplName = isEn ? EN_SCRIPT_TEMPLATES[tpl.id]?.name || tpl.name : tpl.name;
          const tplScript = isEn ? EN_SCRIPT_TEMPLATES[tpl.id]?.script || tpl.script : tpl.script;
          return (
            <button
              key={tpl.id}
              className="sketch-btn sm"
              onClick={() => {
                setScriptBody(tplScript);
                setScriptMsg(bi(`Loaded template: ${tplName}`, `已载入模板：${tplName}`));
              }}
            >
              {tplName}
            </button>
          );
        })}
      </div>
      <textarea
        className="sketch-input mono-sm"
        rows={7}
        style={{ marginBottom: 6 }}
        value={scriptBody}
        onChange={(e) => setScriptBody(e.target.value)}
        placeholder={bi(
          'e.g. if pkt.dstPort == 502 || pkt.payload contains "FC=0x06" then drop "MODBUS_DENY"',
          '示例: if pkt.dstPort == 502 || pkt.payload contains "FC=0x06" then drop "MODBUS_DENY"'
        )}
      />
      <div className="row-sm">
        <button
          className="sketch-btn sm primary"
          onClick={() => {
            const targetId = scriptNodeId || nodes[0]?.id;
            if (!targetId) return;
            const check = validateMicroScript(scriptBody);
            if (!check.ok) {
              setScriptMsg(check.error);
              return;
            }
            setNodes((prev) =>
              prev.map((n) => (n.id === targetId ? { ...n, microScript: scriptBody, scriptState: {} } : n))
            );
            markDirty();
            const targetName = nodes.find((x) => x.id === targetId)?.name;
            setScriptMsg(
              bi(`Micro-script safely mounted on ${targetName}`, `已安全挂载微脚本到节点 ${targetName}`)
            );
          }}
        >
          {bi('Validate & Mount to Node', '校验并挂载到节点')}
        </button>
        <button
          className="sketch-btn sm danger"
          onClick={() => {
            const targetId = scriptNodeId || nodes[0]?.id;
            if (!targetId) return;
            setNodes((prev) =>
              prev.map((n) => (n.id === targetId ? { ...n, microScript: undefined, scriptState: {} } : n))
            );
            markDirty();
            setScriptMsg(bi('Unmounted micro-script from node', '已卸载该节点微脚本'));
          }}
        >
          {bi('Unmount Script', '卸载脚本')}
        </button>
        {scriptMsg && (
          <span className="text-xs" style={{ fontWeight: 700 }}>
            {scriptMsg}
          </span>
        )}
      </div>
    </div>
  );
};
