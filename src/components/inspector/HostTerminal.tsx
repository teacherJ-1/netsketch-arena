import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Search, Terminal, X } from 'lucide-react';
import { HostNode } from '../../engine/types';
import { executeHostCommand, TERMINAL_COMMANDS, TerminalContext } from '../../engine/terminalEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useLocale } from '../../i18n';
import {
  getOrInitTerminalSession as getOrInitSession,
  saveTerminalSession as saveSession,
  syncTerminalScenarioCache,
} from './terminalSessionCache';

const HOST_ARG_CMDS = new Set(['ping', 'traceroute', 'tracert', 'nmap', 'send', 'arpspoof', 'ssh']);

interface HostTerminalProps {
  node: HostNode;
  allNodes: HostNode[];
  terminalActions: Omit<TerminalContext, 'host' | 'allNodes'>;
  expanded?: boolean;
  isSecondaryPane?: boolean;
}

export const HostTerminal: React.FC<HostTerminalProps> = ({
  node,
  allNodes,
  terminalActions,
  expanded,
  isSecondaryPane = false,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const scenarioLoadKey = useTopologyStore((s) => s.scenarioLoadKey);
  const activeHostIdRef = useRef(node.id);
  const nodeMetaRef = useRef({ name: node.name, os: node.os, ip: node.ip });

  useEffect(() => {
    activeHostIdRef.current = node.id;
    nodeMetaRef.current = { name: node.name, os: node.os, ip: node.ip };
  }, [node.id, node.name, node.os, node.ip]);

  const [cliInput, setCliInput] = useState('');
  const [cliLines, setCliLines] = useState<string[]>(
    () => getOrInitSession(node.id, node.name, node.os, node.ip, locale).lines
  );
  const [cmdHistory, setCmdHistory] = useState<string[]>(
    () => getOrInitSession(node.id, node.name, node.os, node.ip, locale).cmdHistory
  );
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [reverseSearchOpen, setReverseSearchOpen] = useState(false);
  const [reverseQuery, setReverseQuery] = useState('');
  const [splitNodeId, setSplitNodeId] = useState<string | null>(null);
  const draftRef = useRef('');
  const outRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    syncTerminalScenarioCache(scenarioLoadKey);
    const meta = nodeMetaRef.current;
    const sess = getOrInitSession(node.id, meta.name, meta.os, meta.ip, locale);
    setCliLines(sess.lines);
    setCmdHistory(sess.cmdHistory);
    setHistoryIdx(-1);
    draftRef.current = '';
    setCliInput('');
  }, [node.id, scenarioLoadKey, locale]);

  useEffect(() => {
    if (outRef.current) outRef.current.scrollTop = outRef.current.scrollHeight;
  }, [cliLines]);

  const clearTerminal = () => {
    setCliLines([]);
    saveSession(node.id, { lines: [], cmdHistory, locale });
  };

  const handleRunCli = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = cliInput.trim();
    if (!cmd) return;
    const originNodeId = node.id;
    const originNodeName = node.name;
    setCliInput('');
    setHistoryIdx(-1);
    setReverseSearchOpen(false);
    draftRef.current = '';

    const nextHistory =
      cmdHistory[cmdHistory.length - 1] === cmd ? cmdHistory : [...cmdHistory.slice(-49), cmd];
    setCmdHistory(nextHistory);

    if (cmd.toLowerCase() === 'clear') {
      setCliLines([]);
      saveSession(originNodeId, { lines: [], cmdHistory: nextHistory, locale });
      return;
    }

    const promptLine = `root@${originNodeName.toLowerCase()}:~# ${cmd}`;
    const remoteOut = terminalActions.onRunRemoteCommand
      ? await terminalActions.onRunRemoteCommand(originNodeId, cmd)
      : null;
    const out = remoteOut ?? (await executeHostCommand(cmd, { host: node, allNodes, ...terminalActions }));

    const prevSess = getOrInitSession(originNodeId, originNodeName, node.os, node.ip, locale);
    const merged = [...prevSess.lines.slice(-120), promptLine, ...out];
    saveSession(originNodeId, { lines: merged, cmdHistory: nextHistory, locale });
    if (activeHostIdRef.current === originNodeId) {
      setCliLines(merged);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      clearTerminal();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      setReverseSearchOpen((v) => !v);
      setReverseQuery('');
      return;
    }
    if (e.key === 'ArrowUp') {
      if (cmdHistory.length === 0) return;
      e.preventDefault();
      if (historyIdx === -1) {
        draftRef.current = cliInput;
        const lastIdx = cmdHistory.length - 1;
        setHistoryIdx(lastIdx);
        setCliInput(cmdHistory[lastIdx] ?? '');
      } else if (historyIdx > 0) {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setCliInput(cmdHistory[nextIdx] ?? '');
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      if (historyIdx === -1) return;
      e.preventDefault();
      if (historyIdx < cmdHistory.length - 1) {
        const nextIdx = historyIdx + 1;
        setHistoryIdx(nextIdx);
        setCliInput(cmdHistory[nextIdx] ?? '');
      } else {
        setHistoryIdx(-1);
        setCliInput(draftRef.current);
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const raw = cliInput;
      const trimmed = raw.trimStart();
      if (!trimmed) return;
      const parts = trimmed.split(/\s+/);
      const first = (parts[0] ?? '').toLowerCase();
      const trailingSpace = /\s$/.test(raw);

      if (HOST_ARG_CMDS.has(first) && (parts.length >= 2 || trailingSpace)) {
        const argPrefix = trailingSpace ? '' : (parts[parts.length - 1] ?? '').toLowerCase();
        const candidates = allNodes
          .filter((n) => n.id !== node.id)
          .flatMap((n) => [n.ip, n.name])
          .filter((tok) => tok.toLowerCase().startsWith(argPrefix));
        if (candidates.length > 0) {
          const baseParts = trailingSpace ? parts : parts.slice(0, -1);
          setCliInput(`${baseParts.join(' ')} ${candidates[0]}`);
        }
        return;
      }

      const lower = trimmed.toLowerCase();
      const match = TERMINAL_COMMANDS.find((c) => c.startsWith(lower));
      if (match) setCliInput(match);
    }
  };

  const matchedHistoryCmd = reverseQuery.trim()
    ? [...cmdHistory].reverse().find((h) => h.toLowerCase().includes(reverseQuery.trim().toLowerCase()))
    : cmdHistory[cmdHistory.length - 1];
  const otherNodes = allNodes.filter((n) => n.id !== node.id);
  const splitNode =
    splitNodeId && splitNodeId !== node.id
      ? otherNodes.find((n) => n.id === splitNodeId) ?? otherNodes[0] ?? null
      : null;
  const peerIp = otherNodes[0]?.ip ?? '10.0.20.10';
  const presetCmds = [
    'ip route | grep 10',
    'tcpdump | head -n 5',
    `curl -v http://${peerIp}/`,
    'dig +trace api.corp.internal',
    'ss -tulnp',
    'iptables -L',
  ];

  return (
    <div>
      <div className="section-label">
        <span>
          <Terminal size={12} style={{ verticalAlign: -2 }} />{' '}
          {isSecondaryPane
            ? bi(`Split CLI: ${node.name}`, `分屏终端：${node.name}`)
            : bi('Interactive Host CLI Shell', '主机交互式终端 (CLI Shell)')}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {!isSecondaryPane && otherNodes.length > 0 && (
            <button
              type="button"
              className={`sketch-btn sm ${splitNode ? 'teal' : ''}`}
              style={{ padding: '1px 6px', fontSize: 10 }}
              onClick={() => setSplitNodeId(splitNode ? null : (otherNodes[0]?.id ?? null))}
              title={bi('Toggle dual split terminal (watch Red & Blue simultaneously)', '开启/关闭双终端分屏（同时盯红蓝两台主机）')}
            >
              <Columns2 size={11} /> {splitNode ? bi('Unsplit', '关分屏') : bi('Split CLI', '双屏终端')}
            </button>
          )}
          <span className="tag gray">KeyFP: {node.keyFingerprint}</span>
        </div>
      </div>

      <div className="host-terminal">
        <div
          className="terminal-output selectable"
          ref={outRef}
          style={expanded && !isSecondaryPane ? { minHeight: 240, maxHeight: 360 } : isSecondaryPane ? { minHeight: 140, maxHeight: 200 } : undefined}
        >
          {cliLines.join('\n')}
        </div>

        {reverseSearchOpen && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 8px',
              background: '#1e293b',
              borderTop: '1px solid #334155',
              color: '#e2e8f0',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
            }}
          >
            <Search size={11} color="#60a5fa" />
            <span>(reverse-i-search):</span>
            <input
              autoFocus
              value={reverseQuery}
              onChange={(e) => setReverseQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matchedHistoryCmd) {
                  e.preventDefault();
                  setCliInput(matchedHistoryCmd);
                  setReverseSearchOpen(false);
                } else if (e.key === 'Escape') {
                  setReverseSearchOpen(false);
                }
              }}
              style={{
                background: '#0f172a',
                color: '#f8fafc',
                border: '1px solid #475569',
                borderRadius: 4,
                padding: '1px 5px',
                fontSize: 11,
                width: 120,
              }}
            />
            <span style={{ color: '#94a3b8', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {matchedHistoryCmd ?? bi('(no match)', '(无匹配)')}
            </span>
            <button
              type="button"
              onClick={() => setReverseSearchOpen(false)}
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            gap: 4,
            flexWrap: 'wrap',
            padding: '4px 8px',
            borderTop: '1px solid #262e40',
            background: '#161b26',
          }}
        >
          {presetCmds.map(
            (presetCmd) => (
              <button
                key={presetCmd}
                type="button"
                onClick={() => setCliInput(presetCmd)}
                style={{
                  border: '1px solid #39445c',
                  background: '#1f2637',
                  color: '#cbd5e1',
                  borderRadius: 5,
                  padding: '1px 5px',
                  fontSize: 10,
                  fontFamily: 'var(--font-mono)',
                  cursor: 'pointer',
                }}
                title={bi(`Insert "${presetCmd}"`, `填入命令「${presetCmd}」`)}
              >
                {presetCmd}
              </button>
            )
          )}
        </div>
        <form className="terminal-input-row" onSubmit={handleRunCli}>
          <span style={{ color: '#60a5fa', fontWeight: 700 }}>$</span>
          <input
            aria-label={bi('Host CLI input', '主机终端命令输入')}
            value={cliInput}
            onChange={(e) => {
              setCliInput(e.target.value);
              setHistoryIdx(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={bi(
              'ip route | grep 10 | wc -l · Ctrl+R history · Ctrl+L clear',
              'ip route | grep 10 | wc -l · Ctrl+R 反搜 · Ctrl+L 清屏'
            )}
          />
          <button type="submit" className="sketch-btn sm primary" style={{ padding: '2px 7px' }}>
            {bi('Run', '执行')}
          </button>
        </form>
      </div>

      {!isSecondaryPane && splitNode && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1.5px dashed var(--border-ink)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 800 }}>
              {bi('Pinned Peer Host:', '分屏对照主机：')}
            </span>
            <select
              className="sketch-select"
              style={{ fontSize: 11, padding: '2px 6px', flex: 1 }}
              value={splitNode.id}
              onChange={(e) => setSplitNodeId(e.target.value)}
            >
              {otherNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.ip})
                </option>
              ))}
            </select>
          </div>
          <HostTerminal
            node={splitNode}
            allNodes={allNodes}
            terminalActions={terminalActions}
            isSecondaryPane
          />
        </div>
      )}
    </div>
  );
};
