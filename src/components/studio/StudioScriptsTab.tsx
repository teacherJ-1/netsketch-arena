import React, { useState } from 'react';
import { MICRO_SCRIPT_TEMPLATES, validateMicroScript } from '../../engine/sandboxScriptEngine';
import { useTopologyStore } from '../../store/topologyStore';

export const StudioScriptsTab: React.FC = () => {
  const nodes = useTopologyStore((s) => s.nodes);
  const setNodes = useTopologyStore((s) => s.setNodes);
  const markDirty = useTopologyStore((s) => s.markDirty);

  const [scriptNodeId, setScriptNodeId] = useState('');
  const [scriptBody, setScriptBody] = useState(MICRO_SCRIPT_TEMPLATES[0]?.script ?? '');
  const [scriptMsg, setScriptMsg] = useState('');

  return (
    <div className="sketch-card teal-tint">
      <div className="section-label">
        <span>受限沙盒微脚本引擎（无 eval / DOM / Node 权限，单包最多 128 步，支持 &amp;&amp; 与 ||）</span>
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
              挂载目标节点: {n.name} ({n.ip}){n.microScript ? ' [已挂载]' : ''}
            </option>
          ))}
        </select>
        {MICRO_SCRIPT_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            className="sketch-btn sm"
            onClick={() => {
              setScriptBody(tpl.script);
              setScriptMsg(`已载入模板：${tpl.name}`);
            }}
          >
            {tpl.name}
          </button>
        ))}
      </div>
      <textarea
        className="sketch-input mono-sm"
        rows={7}
        style={{ marginBottom: 6 }}
        value={scriptBody}
        onChange={(e) => setScriptBody(e.target.value)}
        placeholder='示例: if pkt.dstPort == 502 || pkt.payload contains "FC=0x06" then drop "MODBUS_DENY"'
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
            setScriptMsg(`已安全挂载微脚本到节点 ${nodes.find((x) => x.id === targetId)?.name}`);
          }}
        >
          校验并挂载到节点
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
            setScriptMsg('已卸载该节点微脚本');
          }}
        >
          卸载脚本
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
