import React, { useEffect, useMemo, useRef } from 'react';
import { HostNode, SimPacket } from '../../engine/types';

export interface SettledPacketUpdate {
  id: string;
  status: SimPacket['status'];
}

interface PacketFlightLayerProps {
  packets: SimPacket[];
  nodeMap: Map<string, HostNode>;
  getRenderPos: (n: HostNode) => { x: number; y: number };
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
  ({ packets, nodeMap, getRenderPos, running, speed, onPacketsSettled }) => {
    const inFlightPackets = useMemo(
      () => packets.filter((p) => p.status === 'in_flight' && p.pathNodeIds.length >= 2),
      [packets]
    );

    const flightsRef = useRef<Map<string, ActiveFlightState>>(new Map());
    const elemRefs = useRef<Map<string, SVGGElement>>(new Map());
    const rafIdRef = useRef<number>(0);
    const lastTsRef = useRef<number>(0);
    const nodeMapRef = useRef(nodeMap);
    nodeMapRef.current = nodeMap;
    const getPosRef = useRef(getRenderPos);
    getPosRef.current = getRenderPos;
    const onSettledRef = useRef(onPacketsSettled);
    onSettledRef.current = onPacketsSettled;
    const runningRef = useRef(running);
    runningRef.current = running;
    const speedRef = useRef(speed);
    speedRef.current = speed;

    const tickRef = useRef<(now: number) => void>(() => {});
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
              const finalStatus: SimPacket['status'] =
                p.blockReason === 'SIMULATED_LOSS'
                  ? 'dropped'
                  : p.blockedBy
                    ? 'blocked'
                    : p.crypto.verifyError && !p.crypto.signatureValid
                      ? 'tamper_rejected'
                      : 'delivered';
              settled.push({ id, status: finalStatus });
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
              const px = pa.x + (pb.x - pa.x) * st.progress;
              const py = pa.y + (pb.y - pa.y) * st.progress;
              g.setAttribute('transform', `translate(${px}, ${py})`);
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
          const px = pa.x + (pb.x - pa.x) * prog;
          const py = pa.y + (pb.y - pa.y) * prog;
          const isAttack = pkt.attackKind !== 'none' && pkt.attackKind !== 'sniff';
          const isRouting = pkt.protocol === 'OSPF' || pkt.protocol === 'BGP';
          const isRtx = pkt.phaseLabel?.includes('重传') || pkt.phaseLabel?.includes('丢包');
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
                  fill="#FFFDF7"
                  stroke="#1F2430"
                  strokeWidth={1.2}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={900}
                  fill="#1F2430"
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
