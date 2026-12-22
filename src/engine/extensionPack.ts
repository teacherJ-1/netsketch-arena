import { ExtensionPack } from './types';
import { validateExtensionPack } from './topologyValidation';
import { defaultPipelineRegistry, PipelineRegistry } from './pipeline/registry';

/**
 * Loads and registers validated Zero-Code JSON Extension Packs into the PipelineRegistry
 * without executing any untrusted code.
 */
export function registerExtensionPack(
  raw: unknown,
  registry: PipelineRegistry = defaultPipelineRegistry
): { ok: true; pack: ExtensionPack } | { ok: false; error: string } {
  const checked = validateExtensionPack(raw);
  if (!checked.ok) return checked;
  const pack = checked.data;
  if (pack.devices) {
    for (const dev of pack.devices) {
      registry.registerCustomDevice(dev);
    }
  }
  return { ok: true, pack };
}
