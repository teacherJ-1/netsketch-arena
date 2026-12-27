import { DvrEvent, DvrKeyframe } from '../engine/types';

const MAX_DVR_EVENTS = 1500;
const MAX_DVR_KEYFRAMES = 180;

/**
 * Incremental DVR Event & Keyframe Recorder:
 * Stores lightweight tick-stamped state diffs AND periodic state keyframes
 * (link congestion, CPU pressure, SLA, assertion pass counts) so scrubbing the
 * timeline reconstructs exact historical network telemetry at T+cursor.
 */
export class ReplayRecorder {
  private events: DvrEvent[] = [];
  private keyframes: DvrKeyframe[] = [];
  private seq = 0;

  record(tick: number, kind: DvrEvent['kind'], summary: string, payload?: Record<string, unknown>): DvrEvent {
    const ev: DvrEvent = {
      id: `dvr-${tick}-${++this.seq}`,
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

  recordKeyframe(frame: Omit<DvrKeyframe, 'timestamp'>): DvrKeyframe {
    const full: DvrKeyframe = {
      ...frame,
      timestamp: Date.now(),
      linkLoads: { ...frame.linkLoads },
      nodeCpuOverrides: { ...frame.nodeCpuOverrides },
    };
    const last = this.keyframes[this.keyframes.length - 1];
    if (last && last.tick === frame.tick) {
      this.keyframes[this.keyframes.length - 1] = full;
    } else {
      this.keyframes.push(full);
      if (this.keyframes.length > MAX_DVR_KEYFRAMES) {
        this.keyframes.shift();
      }
    }
    return full;
  }

  getAll(): DvrEvent[] {
    return this.events;
  }

  getRecent(limit = 60): DvrEvent[] {
    return this.events.slice(-limit);
  }

  getKeyframes(limit = 120): DvrKeyframe[] {
    return this.keyframes.slice(-limit);
  }

  getKeyframeAtTick(targetTick: number): DvrKeyframe | null {
    let best: DvrKeyframe | null = null;
    for (const kf of this.keyframes) {
      if (kf.tick <= targetTick) best = kf;
      else break;
    }
    return best;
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
    this.keyframes = [];
    this.seq = 0;
  }
}
