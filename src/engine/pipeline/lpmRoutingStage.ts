import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { computeEcmpFiveTupleHash, longestPrefixMatch, parseCidr, isIpInCidr } from '../subnet';
import { longestPrefixMatchV6 } from '../ipv6';
import { RouteEntry } from '../types';

/**
 * Stage 3 (L3 Control-Plane Routing):
 * - Checks RTBH (Remotely Triggered Black Hole, BGP community 65535:666) BEFORE forwarding
 * - Multi-interface Connected routes + Static + OSPF + BGP unified LPM
 * - ECMP deterministic 5-tuple hash tie-breaking across equal-cost next-hops
 * - Decrements TTL and drops on TTL <= 0
 */
export const lpmRoutingStage: PipelineStage = {
  id: 'lpm_routing',
  phase: 'routing_lpm',
  priority: 30,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || node.id === ctx.targetId) return 'continue';

    ctx.ttl -= 1;
    if (ctx.ttl <= 0) {
      ctx.dropReason = `TTL_EXCEEDED: ${node.name} TTL reached zero (hop limit exceeded / L3 routing loop)`;
      ctx.droppedByNodeId = node.id;
      ctx.generatedResponse = {
        protocol: 'ICMP',
        srcPort: 0,
        dstPort: 0,
        payload: `ICMP Time Exceeded (Type=11 Code=0) from ${node.ip} (${node.name}) — TTL expired in transit`,
        phaseLabel: 'ICMP TTL=0',
        wirePacket: { l7: { kind: 'icmp', rawHexOrText: `ICMP Time Exceeded from ${node.ip}` } },
      };
      ctx.trace.push(`TTL_EXCEEDED:${node.name}`);
      return 'drop';
    }

    // 1. Build unified L3 RIB from UP multi-NIC connected interfaces + routes + BGP RIB
    const unified: RouteEntry[] = [...node.routes];
    if (node.interfaces) {
      for (const nic of node.interfaces) {
        if (nic.status === 'DOWN') continue;
        if (!unified.some((r) => r.proto === 'C' && r.destinationCidr === nic.cidr)) {
          unified.push({
            destinationCidr: nic.cidr,
            nextHop: '0.0.0.0',
            interfaceName: nic.id,
            metric: 0,
            proto: 'C',
          });
        }
      }
    }
    if (node.bgpTable) {
      for (const b of node.bgpTable) {
        if (b.hijacked && b.nextHopNodeId === node.id) continue;
        unified.push({
          destinationCidr: b.prefix,
          nextHop: b.nextHopIp,
          interfaceName: 'bgp0',
          metric: b.asPath.length,
          proto: 'B',
        });
      }
    }

    // Dual-stack LPM: route IPv6 destinations with longestPrefixMatchV6, IPv4 with longestPrefixMatch.
    const isV6Dst = ctx.dstIp.includes(':');
    const best = isV6Dst
      ? longestPrefixMatchV6(ctx.dstIp, unified)
      : longestPrefixMatch(ctx.dstIp, unified);
    if (!best) {
      ctx.dropReason = `NO_ROUTE_TO_HOST: ${node.name} has no route matching ${ctx.dstIp}`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    // 2. Check BGP RTBH Blackhole respecting LPM (only blackhole if RTBH prefix >= best valid prefix length).
    if (!isV6Dst && node.bgpTable && node.bgpTable.length > 0) {
      const bestPfxLen = parseCidr(best.destinationCidr)?.prefix ?? 0;
      const rtbhHits = node.bgpTable.filter(
        (b) => b.blackholed && isIpInCidr(ctx.dstIp, b.prefix) && (parseCidr(b.prefix)?.prefix ?? 0) >= bestPfxLen
      );
      if (rtbhHits.length > 0) {
        rtbhHits.sort((a, b) => (parseCidr(b.prefix)?.prefix ?? 0) - (parseCidr(a.prefix)?.prefix ?? 0));
        ctx.dropReason = `RTBH_BLACKHOLED: ${node.name} matched BGP 65535:666 blackhole (${rtbhHits[0]?.prefix ?? ''})`;
        ctx.droppedByNodeId = node.id;
        return 'drop';
      }
    }

    // 3. ECMP: if multiple unique next-hops share identical longest prefix & best metric, hash 5-tuple across them
    const bestPrefix = isV6Dst ? Number(best.destinationCidr.split('/')[1] ?? 0) : (parseCidr(best.destinationCidr)?.prefix ?? 0);
    const ecmpCandidates = isV6Dst
      ? [best]
      : unified.filter(
          (r) =>
            isIpInCidr(ctx.dstIp, r.destinationCidr) &&
            (parseCidr(r.destinationCidr)?.prefix ?? 0) === bestPrefix &&
            r.proto === best.proto &&
            r.metric === best.metric
        );
    const uniqueEcmp = ecmpCandidates.filter(
      (r, idx, arr) => arr.findIndex((x) => x.nextHop === r.nextHop) === idx
    );
    const hash = computeEcmpFiveTupleHash(ctx.srcIp, ctx.dstIp, ctx.srcPort, ctx.dstPort, ctx.protocol);
    const chosen = (uniqueEcmp.length > 1 ? uniqueEcmp[hash % uniqueEcmp.length] : best) ?? best;

    if (chosen.proto === 'C' || chosen.nextHop === '0.0.0.0' || chosen.nextHop === '::') {
      ctx.nextHopNodeId = ctx.targetId;
      ctx.egressIf = node.interfaces?.find(
        (nic) => nic.status !== 'DOWN' && (nic.id === chosen.interfaceName || nic.cidr === chosen.destinationCidr)
      );
    } else {
      const nh = world.nodes.find(
        (n) =>
          n.id !== node.id &&
          (n.ip === chosen.nextHop ||
            n.ipv6 === chosen.nextHop ||
            n.interfaces?.some((nic) => nic.status !== 'DOWN' && nic.ip === chosen.nextHop))
      );
      if (!nh) {
        ctx.dropReason = `GATEWAY_UNREACHABLE: ${node.name} next hop ${chosen.nextHop} unreachable`;
        ctx.droppedByNodeId = node.id;
        return 'drop';
      }
      ctx.nextHopNodeId = nh.id;
    }

    ctx.trace.push(`L3:${node.name}->${chosen.destinationCidr}(${chosen.proto})`);
    return 'continue';
  },
};
