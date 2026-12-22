import { DvrEvent } from '../engine/types';

const MAX_DVR_EVENTS = 1500;

/**
 * Incremental DVR Event Recorder:
 * Stores lightweight tick-stamped state diffs (link down, BGP announce, congestion spikes,
 * assertion flips, cert revocations) instead of heavyweight full-canvas snapshots.
 * Enables scrubbing/replaying entire BGP Route Leaks or DDoS scrubbing incidents with tiny memory footprint.
 */
export class ReplayRecorder {
  private events: DvrEvent[] = [];

  record(tick: number, kind: DvrEvent['kind'], summary: string, payload?: Record<string, unknown>): DvrEvent {
    const ev: DvrEvent = {
      id: `dvr-${tick}-${this.events.length}`,
      tick,
      timestamp: Date.now(),
      kind,
      summary,
      payload,
    };
    this.events.push(ev);
    if (this.events.length > MAX_DVR_EVENTS) {
      this.events.shift();
    }
    return ev;
  }

  getAll(): DvrEvent[] {
    return this.events;
  }

  getRecent(limit = 60): DvrEvent[] {
    return this.events.slice(-limit);
  }

  getEventsUpToTick(targetTick: number): DvrEvent[] {
    return this.events.filter((e) => e.tick <= targetTick);
  }

  getTickRange(): { minTick: number; maxTick: number } {
    const first = this.events[0];
    const last = this.events[this.events.length - 1];
    if (!first || !last) return { minTick: 0, maxTick: 0 };
    return {
      minTick: first.tick,
      maxTick: last.tick,
    };
  }

  clear(): void {
    this.events = [];
  }
}
