import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from 'lucide-react';
import { HostNode } from '../../engine/types';
import { executeHostCommand, TERMINAL_COMMANDS, TerminalContext } from '../../engine/terminalEngine';
import { useBi } from '../../i18n';

interface NodeTerminalSession {
  lines: string[];
  cmdHistory: string[];
}

const MAX_CACHED_TERMINALS = 64;
const terminalSessionCache = new Map<string, NodeTerminalSession>();

function getOrInitSession(id: string, name: string, os: string, ip: string): NodeTerminalSession {
  const existing = terminalSessionCache.get(id);
  if (existing) {
    terminalSessionCache.delete(id);
    terminalSessionCache.set(id, existing);
    return existing;
  }
  const fresh: NodeTerminalSession = {
    lines: [
      `Connected to ${name} (${os}) @ ${ip}`,
      `Type 'help' for NetOps commands (Tab to complete, ↑/↓ for history).`,
    ],
    cmdHistory: [],
  };
  terminalSessionCache.set(id, fresh);
  while (terminalSessionCache.size > MAX_CACHED_TERMINALS) {
    const oldest = terminalSessionCache.keys().next().value;
    if (oldest !== undefined) terminalSessionCache.delete(oldest);
    else break;
  }
  return fresh;
}

function saveSession(nodeId: string, session: NodeTerminalSession) {
  if (terminalSessionCache.has(nodeId)) terminalSessionCache.delete(nodeId);
  terminalSessionCache.set(nodeId, session);
}

const HOST_ARG_CMDS = new Set(['ping', 'traceroute', 'tracert', 'nmap', 'send', 'arpspoof']);

interface HostTerminalProps {
  node: HostNode;
  allNodes: HostNode[];
  terminalActions: Omit<TerminalContext, 'host' | 'allNodes'>;
}

export const HostTerminal: React.FC<HostTerminalProps> = ({ node, allNodes, terminalActions }) => {
  const bi = useBi();
  const nodeMetaRef = useRef({ name: node.name, os: node.os, ip: node.ip });
  nodeMetaRef.current = { name: node.name, os: node.os, ip: node.ip };

  const [cliInput, setCliInput] = useState('');
  const [cliLines, setCliLines] = useState<string[]>(
    () => getOrInitSession(node.id, node.name, node.os, node.ip).lines
  );
  const [cmdHistory, setCmdHistory] = useState<string[]>(
    () => getOrInitSession(node.id, node.name, node.os, node.ip).cmdHistory
  );
  const [historyIdx, setHistoryIdx] = useState(-1);
  const draftRef = useRef('');
  const outRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const meta = nodeMetaRef.current;
    const sess = getOrInitSession(node.id, meta.name, meta.os, meta.ip);
    setCliLines(sess.lines);
    setCmdHistory(sess.cmdHistory);
    setHistoryIdx(-1);
    draftRef.current = '';
    setCliInput('');
  }, [node.id]);

  useEffect(() => {
    if (outRef.current) outRef.current.scrollTop = outRef.current.scrollHeight;
  }, [cliLines]);

  const handleRunCli = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = cliInput.trim();
    if (!cmd) return;
    setCliInput('');
    setHistoryIdx(-1);
    draftRef.current = '';

    const nextHistory =
      cmdHistory[cmdHistory.length - 1] === cmd ? cmdHistory : [...cmdHistory.slice(-49), cmd];
    setCmdHistory(nextHistory);

    if (cmd.toLowerCase() === 'clear') {
      setCliLines([]);
      saveSession(node.id, { lines: [], cmdHistory: nextHistory });
      return;
    }

    const promptLine = `root@${node.name.toLowerCase()}:~# ${cmd}`;
    const out = await executeHostCommand(cmd, { host: node, allNodes, ...terminalActions });
    setCliLines((prev) => {
      const next = [...prev.slice(-120), promptLine, ...out];
      saveSession(node.id, { lines: next, cmdHistory: nextHistory });
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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

  return (
    <div>
      <div className="section-label">
        <span>
          <Terminal size={12} style={{ verticalAlign: -2 }} />{' '}
          {bi('Interactive Host CLI Shell', '主机交互式终端 (CLI Shell)')}
        </span>
        <span className="tag gray">KeyFP: {node.keyFingerprint}</span>
      </div>
      <div className="host-terminal">
        <div className="terminal-output selectable" ref={outRef}>
          {cliLines.join('\n')}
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
              'show bgp | traceroute 10.0.20.10 | show conntrack (Tab / ↑↓)',
              'show bgp | traceroute 10.0.20.10 | show conntrack（支持 Tab 补全 / ↑↓ 历史）'
            )}
          />
          <button type="submit" className="sketch-btn sm primary" style={{ padding: '2px 7px' }}>
            {bi('Run', '执行')}
          </button>
        </form>
      </div>
    </div>
  );
};
