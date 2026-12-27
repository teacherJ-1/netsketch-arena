import { Locale } from '../../i18n';

export interface NodeTerminalSession {
  lines: string[];
  cmdHistory: string[];
  locale: Locale;
}

const MAX_CACHED_TERMINALS = 64;
const terminalSessionCache = new Map<string, NodeTerminalSession>();
let cachedScenarioKey = -1;

function buildWelcomeLines(name: string, os: string, ip: string, locale: Locale): string[] {
  return [
    locale === 'en-US'
      ? `Connected to ${name} (${os}) @ ${ip}`
      : `已连接到 ${name} (${os}) @ ${ip}`,
    locale === 'en-US'
      ? `Type 'help' for NetOps commands (Tab complete, ↑/↓ history, Ctrl+R search, Ctrl+L clear, pipes | & &&).`
      : `输入 'help' 查看命令（支持 Tab 补全、↑/↓ 历史、Ctrl+R 反搜、Ctrl+L 清屏、| 管道与 && 串行）。`,
  ];
}

export function syncTerminalScenarioCache(scenarioLoadKey: number): void {
  if (cachedScenarioKey !== scenarioLoadKey) {
    terminalSessionCache.clear();
    cachedScenarioKey = scenarioLoadKey;
  }
}

export function getOrInitTerminalSession(
  id: string,
  name: string,
  os: string,
  ip: string,
  locale: Locale
): NodeTerminalSession {
  const existing = terminalSessionCache.get(id);
  if (existing) {
    if (existing.cmdHistory.length === 0 && existing.locale !== locale) {
      const refreshed: NodeTerminalSession = {
        lines: buildWelcomeLines(name, os, ip, locale),
        cmdHistory: [],
        locale,
      };
      terminalSessionCache.delete(id);
      terminalSessionCache.set(id, refreshed);
      return refreshed;
    }
    terminalSessionCache.delete(id);
    terminalSessionCache.set(id, existing);
    return existing;
  }
  const fresh: NodeTerminalSession = {
    lines: buildWelcomeLines(name, os, ip, locale),
    cmdHistory: [],
    locale,
  };
  terminalSessionCache.set(id, fresh);
  while (terminalSessionCache.size > MAX_CACHED_TERMINALS) {
    const oldest = terminalSessionCache.keys().next().value;
    if (oldest !== undefined) terminalSessionCache.delete(oldest);
    else break;
  }
  return fresh;
}

export function saveTerminalSession(nodeId: string, session: NodeTerminalSession): void {
  if (terminalSessionCache.has(nodeId)) terminalSessionCache.delete(nodeId);
  terminalSessionCache.set(nodeId, session);
}
