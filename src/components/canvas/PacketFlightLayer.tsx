import React, { useEffect, useMemo, useRef } from 'react';
import { HostNode, SimPacket } from '../../engine/types';
import type { LinkCurveMode } from './CanvasLinkLayer';

export interface SettledPacketUpdate {
  id: string;
  status: SimPacket['status'];
}

function interpolateHopPoint(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  t: number,
  mode: LinkCurveMode
): { x: number; y: number } {
  const u = Math.max(0, Math.min(1, t));
  if (mode === 'straight') {
    return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u };
  }
  if (mode === 'orthogonal') {
    const mx = (ax + bx) / 2;
    if (u < 1 / 3) {
      const k = u * 3;
      return { x: ax + (mx - ax) * k, y: ay };
    }
    if (u < 2 / 3) {
      const k = (u - 1 / 3) * 3;
      return { x: mx, y: ay + (by - ay) * k };
    }
    const k = (u - 2 / 3) * 3;
    return { x: mx + (bx - mx) * k, y: by };
  }
  // Cubic Bezier matching buildLinkPath() in CanvasLinkLayer
  const dx = bx - ax;
  const dy = by - ay;
  const c1x = ax + dx * 0.4;
  const c1y = ay + dy * 0.08;
  const c2x = bx - dx * 0.4;
  const c2y = by - dy * 0.08;
  const inv = 1 - u;
  const x =
    inv * inv * inv * ax +
    3 * inv * inv * u * c1x +
    3 * inv * u * u * c2x +
    u * u * u * bx;
  const y =
    inv * inv * inv * ay +
    3 * inv * inv * u * c1y +
    3 * inv * u * u * c2y +
    u * u * u * by;
  return { x, y };
}

function classifyTerminalStatus(p: SimPacket): SimPacket['status'] {
  if (p.blockReason === 'SIMULATED_LOSS' || p.blockReason?.startsWith('TAIL_DROP')) {
    return 'dropped';
  }
  if (p.blockedBy) return 'blocked';
  if (p.crypto.verifyError && !p.crypto.signatureValid) return 'tamper_rejected';
  return 'delivered';
}

interface PacketFlightLayerProps {
  packets: SimPacket[];
  nodeMap: Map<string, HostNode>;
  getRenderPos: (n: HostNode) => { x: number; y: number };
  curveMode?: LinkCurveMode;
  running: boolean;
  speed: number;
  onPacketsSettled: (updates: SettledPacketUpdate[]) => void;
}

interface ActiveFlightState {
  pkt: SimPacket;
  hopIndex: number;
  progress: number;
}

/**
 * Isolated 60 FPS SVG packet flight layer.
 * Drives packet transforms via direct SVG DOM ref mutation (`setAttribute('transform', ..)`),
 * causing ZERO React re-renders in App.tsx or NetworkCanvas while packets are in flight.
 * React state is notified ONLY once per packet upon terminal settlement (delivered/blocked/dropped/tamper_rejected).
 */
export const PacketFlightLayer: React.FC<PacketFlightLayerProps> = React.memo(
  ({ packets, nodeMap, getRenderPos, curveMode = 'curved', running, speed, onPacketsSettled }) => {
    const inFlightPackets = useMemo(
      () => packets.filter((p) => p.status === 'in_flight' && p.pathNodeIds.length >= 2),
      [packets]
    );

    const flightsRef = useRef<Map<string, ActiveFlightState>>(new Map());
    const elemRefs = useRef<Map<string, SVGGElement>>(new Map());
    const rafIdRef = useRef<number>(0);
    const lastTsRef = useRef<number>(0);
    const nodeMapRef = useRef(nodeMap);
    const getPosRef = useRef(getRenderPos);
    const curveModeRef = useRef<LinkCurveMode>(curveMode);
    const onSettledRef = useRef(onPacketsSettled);
    const runningRef = useRef(running);
    const speedRef = useRef(speed);

    useEffect(() => {
      nodeMapRef.current = nodeMap;
      getPosRef.current = getRenderPos;
      curveModeRef.current = curveMode;
      onSettledRef.current = onPacketsSettled;
      runningRef.current = running;
      speedRef.current = speed;
    }, [nodeMap, getRenderPos, curveMode, onPacketsSettled, running, speed]);

    // Immediately settle <2-hop in_flight packets (e.g. local/zero-hop drops) so they never get stuck.
    useEffect(() => {
      const zeroHop = packets.filter((p) => p.status === 'in_flight' && p.pathNodeIds.length < 2);
      if (zeroHop.length > 0) {
        onSettledRef.current(zeroHop.map((p) => ({ id: p.id, status: classifyTerminalStatus(p) })));
      }
    }, [packets]);

    const tickRef = useRef<(now: number) => void>(() => {});
    useEffect(() => {
      tickRef.current = (now: number) => {
        const dt = Math.min(0.08, (now - lastTsRef.current) / 1000);
        lastTsRef.current = now;
        const settled: SettledPacketUpdate[] = [];
        const hopSpeed = 1.75 * speedRef.current;

        if (runningRef.current) {
          for (const [id, st] of flightsRef.current.entries()) {
            const p = st.pkt;
            st.progress += dt * hopSpeed;
            const maxHop = Math.max(0, p.pathNodeIds.length - 2);
            if (st.progress >= 1) {
              if (st.hopIndex < maxHop) {
                st.hopIndex += 1;
                st.progress = 0;
              } else {
                settled.push({ id, status: classifyTerminalStatus(p) });
                flightsRef.current.delete(id);
                continue;
              }
            }

            const g = elemRefs.current.get(id);
            if (g) {
              const fromId = p.pathNodeIds[Math.min(st.hopIndex, p.pathNodeIds.length - 2)];
              const toId = p.pathNodeIds[Math.min(st.hopIndex + 1, p.pathNodeIds.length - 1)];
              const a = fromId ? nodeMapRef.current.get(fromId) : undefined;
              const b = toId ? nodeMapRef.current.get(toId) : undefined;
              if (a && b) {
                const pa = getPosRef.current(a);
                const pb = getPosRef.current(b);
                const pt = interpolateHopPoint(pa.x, pa.y, pb.x, pb.y, st.progress, curveModeRef.current);
                g.setAttribute('transform', `translate(${pt.x}, ${pt.y})`);
              }
            }
          }
        }

        if (settled.length > 0) {
          onSettledRef.current(settled);
        }

        if (flightsRef.current.size > 0 && runningRef.current) {
          rafIdRef.current = requestAnimationFrame((ts) => tickRef.current(ts));
        } else {
          rafIdRef.current = 0;
        }
      };
    }, []);

    const ensureRafRunning = () => {
      if (runningRef.current && flightsRef.current.size > 0 && rafIdRef.current === 0) {
        lastTsRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame((ts) => tickRef.current(ts));
      }
    };

    // Synchronize active flight entries WITHOUT cancelling/restarting an already-running RAF loop.
    useEffect(() => {
      const currentIds = new Set(inFlightPackets.map((p) => p.id));
      for (const id of flightsRef.current.keys()) {
        if (!currentIds.has(id)) flightsRef.current.delete(id);
      }
      for (const p of inFlightPackets) {
        if (!flightsRef.current.has(p.id)) {
          flightsRef.current.set(p.id, { pkt: p, hopIndex: p.hopIndex, progress: p.progress });
        }
      }
      ensureRafRunning();
    }, [inFlightPackets]);

    // Start/stop RAF cleanly ONLY when `hasInFlight` boolean or `running` changes (or on unmount)
    const hasInFlight = inFlightPackets.length > 0;
    useEffect(() => {
      if (hasInFlight && running) {
        ensureRafRunning();
      } else if (rafIdRef.current !== 0) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      return () => {
        if (rafIdRef.current !== 0) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = 0;
        }
      };
    }, [hasInFlight, running]);

    return (
      <>
        {inFlightPackets.map((pkt) => {
          const st = flightsRef.current.get(pkt.id);
          const hopIdx = st ? st.hopIndex : pkt.hopIndex;
          const prog = st ? st.progress : pkt.progress;
          const fromId = pkt.pathNodeIds[Math.min(hopIdx, pkt.pathNodeIds.length - 2)];
          const toId = pkt.pathNodeIds[Math.min(hopIdx + 1, pkt.pathNodeIds.length - 1)];
          const a = fromId ? nodeMap.get(fromId) : undefined;
          const b = toId ? nodeMap.get(toId) : undefined;
          if (!a || !b) return null;
          const pa = getRenderPos(a);
          const pb = getRenderPos(b);
          const { x: px, y: py } = interpolateHopPoint(pa.x, pa.y, pb.x, pb.y, prog, curveMode);
          const isAttack = pkt.attackKind !== 'none' && pkt.attackKind !== 'sniff';
          const isRouting = pkt.protocol === 'OSPF' || pkt.protocol === 'BGP';
          const isRtx = /重传|丢包|retrans|drop|lost/i.test(pkt.phaseLabel ?? '');
          const isEncrypted = pkt.crypto.algorithm !== 'none';
          const fill =
            isAttack || isRtx ? '#DC3F3F' : isRouting ? '#7349A6' : isEncrypted ? '#2563EB' : '#D48215';
          const label = pkt.phaseLabel || pkt.protocol;

          return (
            <g
              key={pkt.id}
              ref={(el) => {
                if (el) elemRefs.current.set(pkt.id, el);
                else elemRefs.current.delete(pkt.id);
              }}
              transform={`translate(${px}, ${py})`}
              style={{ pointerEvents: 'none' }}
            >
              <rect
                x={-16}
                y={-11}
                width={32}
                height={22}
                rx={6}
                fill={fill}
                stroke="#1F2430"
                strokeWidth={1.8}
              />
              <text x={0} y={3} textAnchor="middle" fontSize={11} fill="#fff" fontWeight={900}>
                {isAttack ? '⚡' : isRtx ? '🔁' : isRouting ? '🌐' : isEncrypted ? '🔒' : '✉️'}
              </text>
              <g transform="translate(0, -18)">
                <rect
                  x={-Math.max(24, label.length * 4 + 8)}
                  y={-10}
                  width={Math.max(48, label.length * 8 + 16)}
                  height={15}
                  rx={5}
                  fill="var(--canvas-card-bg)"
                  stroke="var(--border-ink)"
                  strokeWidth={1.2}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={900}
                  fill="var(--ink)"
                  fontFamily="var(--font-mono)"
                >
                  {label}
                </text>
              </g>
            </g>
          );
        })}
      </>
    );
  }
);
