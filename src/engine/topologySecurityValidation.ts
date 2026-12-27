import { isSafeRegexPattern, validateDpiAstScript } from './dpi/dpiScriptVm';
import { validateMicroScript } from './sandboxScriptEngine';
import { HostNode, ScenarioTrigger, TopologyAssertion, TrafficFlowSpec } from './types';

const VALID_TEAMS = new Set(['blue', 'red', 'neutral']);
const VALID_STATUSES = new Set(['online', 'under_attack', 'offline', 'quarantined', 'compromised']);
const MAX_ICON_DATA_URL_CHARS = 350_000; // ~256 KB decoded

export function validateNodeSecurityFields(hn: Partial<HostNode>): string | null {
  const id = String(hn.id ?? 'unknown');
  if (hn.team !== undefined && !VALID_TEAMS.has(hn.team)) {
    return `Device ${id} has invalid team: ${String(hn.team)}`;
  }
  if (hn.status !== undefined && !VALID_STATUSES.has(hn.status)) {
    return `Device ${id} has invalid status: ${String(hn.status)}`;
  }
  if (hn.routes !== undefined && !Array.isArray(hn.routes)) {
    return `Device ${id} routes must be an array`;
  }
  if (hn.firewallRules !== undefined && !Array.isArray(hn.firewallRules)) {
    return `Device ${id} firewallRules must be an array`;
  }
  if (hn.services !== undefined && !Array.isArray(hn.services)) {
    return `Device ${id} services must be an array`;
  }
  if (typeof hn.microScript === 'string' && hn.microScript.trim().length > 0) {
    const check = validateMicroScript(hn.microScript);
    if (!check.ok) return `Device ${id} microScript failed validation: ${check.error}`;
  }
  if (hn.customIdsRules !== undefined) {
    if (!Array.isArray(hn.customIdsRules)) return `Device ${id} customIdsRules must be an array`;
    for (const r of hn.customIdsRules) {
      if (!r || typeof r !== 'object' || typeof r.pattern !== 'string') {
        return `Device ${id} contains malformed customIdsRules entry`;
      }
      if (r.pattern.length > 200) {
        return `Device ${id} customIdsRules pattern exceeds 200 chars`;
      }
    }
  }
  if (hn.dpiConfig !== undefined) {
    if (!hn.dpiConfig || typeof hn.dpiConfig !== 'object' || Array.isArray(hn.dpiConfig)) {
      return `Device ${id} dpiConfig must be an object`;
    }
    if (typeof hn.dpiConfig.customScript === 'string' && hn.dpiConfig.customScript.trim().length > 0) {
      const check = validateDpiAstScript(hn.dpiConfig.customScript);
      if (!check.ok) return `Device ${id} dpiConfig.customScript failed security validation: ${check.error}`;
    }
    if (hn.dpiConfig.customRules !== undefined) {
      if (!Array.isArray(hn.dpiConfig.customRules)) {
        return `Device ${id} dpiConfig.customRules must be an array`;
      }
      for (const cr of hn.dpiConfig.customRules) {
        if (!cr || typeof cr !== 'object') return `Device ${id} has invalid custom DPI rule`;
        if (cr.asciiRegex && !isSafeRegexPattern(cr.asciiRegex)) {
          return `Device ${id} custom DPI rule "${String(cr.name)}" has unsafe or invalid regex`;
        }
      }
    }
  }
  return null;
}

export function validateScenarioAutomation(obj: Record<string, unknown>): string | null {
  if (obj.triggers !== undefined) {
    if (!Array.isArray(obj.triggers)) return 'triggers field must be an array';
    for (let i = 0; i < obj.triggers.length; i++) {
      const tr = obj.triggers[i] as Partial<ScenarioTrigger>;
      if (!tr || typeof tr !== 'object' || typeof tr.id !== 'string' || !tr.when || !Array.isArray(tr.actions)) {
        return `triggers[${i}] has invalid structure`;
      }
    }
  }
  if (obj.assertions !== undefined) {
    if (!Array.isArray(obj.assertions)) return 'assertions field must be an array';
    for (let i = 0; i < obj.assertions.length; i++) {
      const asrt = obj.assertions[i] as Partial<TopologyAssertion>;
      if (!asrt || typeof asrt !== 'object' || typeof asrt.id !== 'string' || typeof asrt.kind !== 'string') {
        return `assertions[${i}] has invalid structure`;
      }
    }
  }
  if (obj.flows !== undefined) {
    if (!Array.isArray(obj.flows)) return 'flows field must be an array';
    for (let i = 0; i < obj.flows.length; i++) {
      const fl = obj.flows[i] as Partial<TrafficFlowSpec>;
      if (
        !fl ||
        typeof fl !== 'object' ||
        typeof fl.id !== 'string' ||
        !Array.isArray(fl.sourceIds) ||
        typeof fl.targetId !== 'string' ||
        typeof fl.rateMbps !== 'number' ||
        !Number.isFinite(fl.rateMbps) ||
        fl.rateMbps < 0
      ) {
        return `flows[${i}] has invalid structure or non-finite rateMbps`;
      }
    }
  }
  return null;
}

export function isValidIconDataUrl(url: unknown): boolean {
  return (
    typeof url === 'string' &&
    url.length <= MAX_ICON_DATA_URL_CHARS &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(url)
  );
}
