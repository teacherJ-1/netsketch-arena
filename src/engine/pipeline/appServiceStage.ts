import { PipelineStage, PacketContext, SimWorld, StageOutcome, GeneratedServiceResponse } from './types';
import { evaluateCdnCache, selectLoadBalancerBackend } from '../cloudInfraEngine';
import { HostNode } from '../types';
import { buildHttpServiceResponse } from './httpServiceHandler';

/**
 * Deterministic L4/L7 server state machine generating return packets
 * (ICMP Echo Reply, TCP SYN-ACK/RST-ACK, DNS Answer/NXDOMAIN, HTTP stateful responses).
 */
export function buildServerServiceResponse(
  node: HostNode,
  ctx: PacketContext,
  world: SimWorld
): GeneratedServiceResponse | undefined {
  if (ctx.isReply) return undefined;

  if (ctx.protocol === 'ICMP' || ctx.wirePacket?.l7?.kind === 'icmp') {
    if (node.serviceConfig?.autoReplyIcmp === false) return undefined;
    return {
      protocol: 'ICMP',
      srcPort: 0,
      dstPort: 0,
      payload: `ICMP Echo Reply from ${node.ip} (${node.name}): bytes=${ctx.sizeBytes} ttl=64 time=${Math.max(1, Math.round(2 + ctx.extraLatencyMs))}ms`,
      phaseLabel: 'ICMP REPLY',
      wirePacket: { l7: { kind: 'icmp', rawHexOrText: `Echo Reply seq=1 from ${node.ip}` } },
    };
  }

  const flags = String(ctx.tcpFlags || ctx.wirePacket?.l4?.tcpFlags?.join(',') || '').toUpperCase();
  if ((ctx.protocol === 'TCP' || ctx.protocol === 'SSH') && flags.includes('SYN') && !flags.includes('ACK')) {
    const svc = node.services.find((s) => s.port === ctx.dstPort && s.protocol === 'TCP');
    if (!svc || svc.state !== 'OPEN') {
      return {
        protocol: 'TCP',
        srcPort: ctx.dstPort,
        dstPort: ctx.srcPort,
        tcpFlags: 'RST,ACK',
        payload: `TCP RST,ACK (port ${ctx.dstPort} CLOSED on ${node.name})`,
        phaseLabel: 'TCP RST,ACK',
        wirePacket: {
          l4: {
            srcPort: ctx.dstPort,
            dstPort: ctx.srcPort,
            tcpFlags: ['RST', 'ACK'],
            ack: (ctx.wirePacket?.l4?.seq ?? 1000) + 1,
          },
        },
      };
    }
    return {
      protocol: ctx.protocol,
      srcPort: ctx.dstPort,
      dstPort: ctx.srcPort,
      tcpFlags: 'SYN,ACK',
      payload: `TCP SYN,ACK from ${node.name}:${ctx.dstPort} (${svc.service}${svc.banner ? ` ${svc.banner}` : ''})`,
      phaseLabel: 'TCP SYN,ACK',
      wirePacket: {
        l4: {
          srcPort: ctx.dstPort,
          dstPort: ctx.srcPort,
          tcpFlags: ['SYN', 'ACK'],
          seq: 5000,
          ack: (ctx.wirePacket?.l4?.seq ?? 1000) + 1,
        },
      },
    };
  }

  if (ctx.protocol === 'DNS' || ctx.wirePacket?.l7?.kind === 'dns') {
    const qname = (
      ctx.wirePacket?.l7?.dns?.qname ||
      ctx.payload.replace(/^DNS\s*(QUERY)?\s*/i, '').trim() ||
      'api.corp.internal'
    ).toLowerCase();
    const qtype = ctx.wirePacket?.l7?.dns?.qtype || 'A';
    const customRec = node.serviceConfig?.dnsRecords?.find(
      (r) => r.domain.toLowerCase() === qname && (r.qtype === qtype || qtype === 'A')
    );
    const legacyRec = node.dnsRecords?.find((r) => r.domain.toLowerCase() === qname);
    const hostMatch = world.nodes.find((n) => n.name.toLowerCase() === qname.split('.')[0]);
    const answerVal = customRec?.value || legacyRec?.ip || hostMatch?.ip;
    const body = answerVal
      ? `DNS RESPONSE ${qname} IN ${qtype} ${answerVal} (TTL=300, AA=1, server=${node.name})`
      : `DNS RESPONSE ${qname} IN ${qtype} NXDOMAIN (server=${node.name})`;
    return {
      protocol: 'DNS',
      srcPort: 53,
      dstPort: ctx.srcPort,
      payload: body,
      phaseLabel: answerVal ? 'DNS ANSWER' : 'DNS NXDOMAIN',
      wirePacket: { l7: { kind: 'dns', dns: { qname, qtype, rd: true }, rawHexOrText: body } },
    };
  }

  if (ctx.protocol === 'HTTP' || ctx.protocol === 'HTTPS' || ctx.wirePacket?.l7?.kind === 'http') {
    return buildHttpServiceResponse(node, ctx, world);
  }

  return undefined;
}

/** Stage 6: L7 load balancing, CDN cache hits, honeypot flagging, and server responses. */
export const appServiceStage: PipelineStage = {
  id: 'app_service',
  phase: 'app_service',
  priority: 60,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node) return 'continue';

    if (node.type === 'load_balancer' && node.id === ctx.targetId && !ctx.isReply) {
      const pick = selectLoadBalancerBackend(node, world.nodes, world.links);
      if (pick) {
        node.lbCursor = pick.nextCursor;
        ctx.redirectedTargetId = pick.backend.id;
        ctx.targetId = pick.backend.id;
        ctx.dstIp = pick.backend.ip;
        ctx.trace.push(`LB:${node.name}->${pick.backend.name}`);
        return 'redirect';
      }
    }

    if (
      node.type === 'cdn_edge' &&
      !ctx.isReply &&
      (ctx.protocol === 'HTTP' || ctx.protocol === 'HTTPS' || ctx.protocol === 'CUSTOM')
    ) {
      // RFC 9111: Only cache safe GET/HEAD requests without Authorization or Cookie headers.
      const httpMeta = ctx.wirePacket?.l7?.http;
      const method = (httpMeta?.method || ctx.payload.match(/^(GET|POST|PUT|DELETE|PATCH|HEAD)\s/i)?.[1] || 'GET').toUpperCase();
      const hasAuthOrCookie = Boolean(
        (httpMeta?.headers && Object.keys(httpMeta.headers).some((k) => /^(authorization|cookie)$/i.test(k))) ||
          /^(authorization|cookie)\s*:/im.test(ctx.payload)
      );
      if ((method === 'GET' || method === 'HEAD') && !hasAuthOrCookie) {
        const key = httpMeta?.path
          ? `${ctx.targetId}:${ctx.protocol}:${method} ${httpMeta.path}:${ctx.payload.slice(0, 128)}`
          : `${ctx.targetId}:${ctx.protocol}:${ctx.payload.slice(0, 128)}`;
        const res = evaluateCdnCache(node, key);
        if (res.hit) {
          ctx.cdnHit = true;
          ctx.generatedResponse = {
            protocol: ctx.protocol,
            srcPort: ctx.dstPort || 443,
            dstPort: ctx.srcPort,
            tcpFlags: 'PSH,ACK',
            payload: `HTTP/1.1 200 OK\nX-Cache: HIT (${node.name})\n\n{"cached":true,"edge":"${node.name}"}`,
            phaseLabel: 'CDN HIT 200',
          };
          ctx.trace.push(`CDN_HIT:${node.name}`);
          return 'consume';
        }
        // RFC 9111: Defer cache fill until origin confirms a cacheable 2xx response (never cache 401/403/404/5xx!)
        ctx.pendingCdnCache = { nodeId: node.id, key, updatedCache: res.updatedCache };
        ctx.trace.push(`CDN_MISS:${node.name}`);
      } else {
        ctx.trace.push(`CDN_BYPASS:${node.name}(${method})`);
      }
    }

    if (node.honeypot && node.id === ctx.targetId && ctx.attackKind !== 'none') {
      ctx.trace.push(`HONEYPOT_TRAPPED:${node.name}`);
    }

    if (node.id === ctx.targetId && !ctx.isReply) {
      const resp = buildServerServiceResponse(node, ctx, world);
      if (resp) {
        ctx.generatedResponse = resp;
        ctx.trace.push(`APP_RESP:${node.name}(${resp.phaseLabel})`);
        // Commit deferred CDN cache ONLY for cacheable 2xx responses (never cache 401/403/404/5xx auth failures)
        if (ctx.pendingCdnCache) {
          const isErrorStatus =
            /^HTTP\/1\.[01]\s+[45]\d\d/i.test(resp.payload) ||
            /\b(401|403|404|500|502|503)\b/.test(resp.phaseLabel);
          if (!isErrorStatus) {
            const cdnNode = world.nodes.find((n) => n.id === ctx.pendingCdnCache!.nodeId);
            if (cdnNode) cdnNode.cdnCachedKeys = ctx.pendingCdnCache.updatedCache;
          }
          ctx.pendingCdnCache = undefined;
        }
      }
    }
    return 'continue';
  },
};
