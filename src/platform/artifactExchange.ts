import { TypedEventBus } from '../core/lifecycle';
import type { WorkspaceArtifact, WorkspaceId } from './types';

const STORAGE_KEY = 'netsketch_artifact_exchange_v1';
const MAX_ARTIFACTS = 40;

interface ArtifactBusEvents {
  changed: WorkspaceArtifact[];
}

/**
 * Decoupled Cross-Workspace Artifact Exchange Bus.
 * Workspaces NEVER import one another; instead they publish & consume immutable,
 * deep-cloned JSON artifacts (topologies, custom protocols, DPI profiles, sealed envelopes).
 */
export class ArtifactExchangeBus {
  private readonly events = new TypedEventBus<ArtifactBusEvents>();
  private items: WorkspaceArtifact[] = [];

  constructor() {
    this.items = this.loadPersisted();
  }

  private loadPersisted(): WorkspaceArtifact[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((x): x is WorkspaceArtifact => Boolean(x && typeof x === 'object' && (x as WorkspaceArtifact).schema === 'ns-artifact/v1'))
        .slice(0, MAX_ARTIFACTS);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items.slice(0, MAX_ARTIFACTS)));
      }
    } catch {
      // Ignore QuotaExceededError in constrained browser contexts
    }
  }

  list(kind?: WorkspaceArtifact['kind']): WorkspaceArtifact[] {
    const filtered = kind ? this.items.filter((i) => i.kind === kind) : this.items;
    return structuredClone(filtered);
  }

  publish<T extends WorkspaceArtifact['kind']>(
    kind: T,
    name: string,
    sourceWorkspace: WorkspaceId,
    payload: Extract<WorkspaceArtifact, { kind: T }>['payload']
  ): Extract<WorkspaceArtifact, { kind: T }> {
    const artifact = {
      schema: 'ns-artifact/v1' as const,
      kind,
      id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || kind,
      sourceWorkspace,
      createdAt: Date.now(),
      payload: structuredClone(payload),
    } as unknown as Extract<WorkspaceArtifact, { kind: T }>;
    this.items = [artifact, ...this.items.filter((x) => !(x.kind === kind && x.name === artifact.name))].slice(0, MAX_ARTIFACTS);
    this.persist();
    this.events.emit('changed', this.list());
    return structuredClone(artifact);
  }

  remove(id: string): void {
    this.items = this.items.filter((i) => i.id !== id);
    this.persist();
    this.events.emit('changed', this.list());
  }

  clear(): void {
    this.items = [];
    this.persist();
    this.events.emit('changed', []);
  }

  subscribe(handler: (items: WorkspaceArtifact[]) => void): () => void {
    return this.events.on('changed', handler);
  }
}

export const artifactExchange = new ArtifactExchangeBus();
