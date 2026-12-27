/**
 * Shared lifecycle contracts, bounded LRU container, and strongly-typed event bus
 * for all encapsulated OOP domain runtimes under `src/core/`.
 */

export interface IResettable {
  reset(): void;
}

export interface IDisposableRuntime extends IResettable {
  readonly runtimeId: string;
  dispose(): void;
}

export class LruMap<K, V> {
  private readonly store = new Map<K, V>();
  private readonly maxEntries: number;
  private readonly onEvict?: (key: K, value: V) => void;

  constructor(maxEntries: number, onEvict?: (key: K, value: V) => void) {
    this.maxEntries = Math.max(1, maxEntries);
    this.onEvict = onEvict;
  }

  get size(): number {
    return this.store.size;
  }

  has(key: K): boolean {
    return this.store.has(key);
  }

  peek(key: K): V | undefined {
    return this.store.get(key);
  }

  get(key: K): V | undefined {
    if (!this.store.has(key)) return undefined;
    const val = this.store.get(key)!;
    this.store.delete(key);
    this.store.set(key, val);
    return val;
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, value);
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestVal = this.store.get(oldestKey)!;
      this.store.delete(oldestKey);
      this.onEvict?.(oldestKey, oldestVal);
    }
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  deleteWhere(predicate: (key: K, value: V) => boolean): number {
    let removed = 0;
    for (const [k, v] of Array.from(this.store.entries())) {
      if (predicate(k, v)) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  entries(): IterableIterator<[K, V]> {
    return this.store.entries();
  }

  clear(): void {
    this.store.clear();
  }
}

export type Unsubscribe = () => void;

export class TypedEventBus<EventMap extends { [K in keyof EventMap]: unknown }> {
  private readonly listeners = new Map<keyof EventMap, Set<(payload: never) => void>>();

  on<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): Unsubscribe {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as (payload: never) => void);
    return () => {
      set?.delete(handler as (payload: never) => void);
    };
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of Array.from(set)) {
      (fn as (p: EventMap[K]) => void)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
