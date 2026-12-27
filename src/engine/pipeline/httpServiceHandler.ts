import { HostNode } from '../types';
import { GeneratedServiceResponse, PacketContext, SimWorld } from './types';

function makeSessionToken(nodeId: string, username: string, tick: number): string {
  let h = 2166136261;
  const seed = `${nodeId}:${username}:${tick}`;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `ns_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function extractSessionToken(headers: Map<string, string>): string | null {
  const cookie = headers.get('cookie') || '';
  const cm = cookie.match(/netsketch_sid=([a-zA-Z0-9_-]+)/);
  if (cm?.[1]) return cm[1];
  const auth = headers.get('authorization') || '';
  const am = auth.match(/Bearer\s+([a-zA-Z0-9_.-]+)/i);
  if (am?.[1]) return am[1];
  return null;
}

function toHttpMethod(m: string): 'GET' | 'POST' | 'PUT' | 'DELETE' {
  const upper = m.toUpperCase();
  if (upper === 'POST' || upper === 'PUT' || upper === 'DELETE') return upper;
  return 'GET';
}

export function parseRawHttp(payload: string): {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  headers: Record<string, string>;
  body: string;
} {
  const lines = payload.split(/\r?\n/);
  const first = (lines[0] || '').trim();
  const m = first.match(/^(GET|POST|PUT|DELETE|PATCH|HEAD)\s+(\S+)/i);
  const method = toHttpMethod(m?.[1] ?? 'GET');
  const path = m?.[2] ?? '/';
  const headers: Record<string, string> = {};
  let bodyStart = lines.length;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (line.trim() === '') {
      bodyStart = i + 1;
      break;
    }
    const colon = line.indexOf(':');
    if (colon > 0) {
      headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }
  const body = bodyStart < lines.length ? lines.slice(bodyStart).join('\n') : Object.keys(headers).length === 0 ? lines.slice(1).join('\n') : '';
  return { method, path, headers, body };
}

export function buildHttpServiceResponse(
  node: HostNode,
  ctx: PacketContext,
  world: SimWorld
): GeneratedServiceResponse | undefined {
  const parsed = ctx.wirePacket?.l7?.http
    ? {
        method: ctx.wirePacket.l7.http.method,
        path: ctx.wirePacket.l7.http.path,
        headers: ctx.wirePacket.l7.http.headers || {},
        body: ctx.wirePacket.l7.http.body || '',
      }
    : parseRawHttp(ctx.payload);

  const cleanPath = parsed.path.split('?')[0] || '/';
  const routes = node.serviceConfig?.httpRoutes || [];
  const matched = [...routes].sort((a, b) => b.path.length - a.path.length).find(
    (r) =>
      (r.method === 'ANY' || r.method === parsed.method) &&
      (r.path === cleanPath ||
        (r.path.endsWith('/') && cleanPath.startsWith(r.path)) ||
        (!r.path.endsWith('/') && cleanPath.startsWith(`${r.path}/`)))
  );

  const headerKeysLower = new Map(Object.entries(parsed.headers).map(([k, v]) => [k.toLowerCase(), v]));
  const extractedToken = extractSessionToken(headerKeysLower);

  if (matched) {
    const sqliPattern = /('\s*or\s*1\s*=\s*1|union\s+select|--\s*$|;\s*drop\s+table)/i;
    if (matched.issueSessionCookie) {
      if (!node.sessionTable) node.sessionTable = [];
      const username = matched.sessionUsername || 'alice';
      const role = matched.sessionRole || 'admin';
      const token = makeSessionToken(node.id, username, world.tick);
      node.sessionTable = [
        ...node.sessionTable.filter((s) => s.token !== token).slice(-15),
        { token, username, role, issuedAt: world.tick, expiresAt: world.tick + 2000, sourceIp: ctx.srcIp },
      ];
      world.sessionDirtyNodeIds?.add(node.id);
      ctx.trace.push(`SESSION_ISSUED:${node.name}(${username})`);
      const cookieHdr = `netsketch_sid=${token}; Path=/; HttpOnly`;
      const respBody =
        matched.responseBody || `{"login":"ok","user":"${username}","role":"${role}","sid":"${token}"}`;
      return {
        protocol: ctx.protocol,
        srcPort: ctx.dstPort || 443,
        dstPort: ctx.srcPort,
        tcpFlags: 'PSH,ACK',
        payload: `HTTP/1.1 200 OK\nServer: ${node.name}\nSet-Cookie: ${cookieHdr}\nContent-Type: application/json\n\n${respBody}`,
        phaseLabel: 'HTTP 200 (Set-Cookie)',
        wirePacket: {
          l7: {
            kind: 'http',
            http: {
              method: parsed.method,
              path: parsed.path,
              headers: { Server: node.name, 'Set-Cookie': cookieHdr, 'Content-Type': 'application/json' },
              body: respBody,
            },
          },
        },
      };
    }

    if (matched.requireAuthHeader) {
      const activeSessions = (node.sessionTable || []).filter((s) => s.expiresAt >= world.tick);
      const matchedSession = extractedToken
        ? activeSessions.find((s) => s.token === extractedToken)
        : undefined;
      if (!matchedSession) {
        const respText = `HTTP/1.1 401 Unauthorized\nServer: ${node.name}\nWWW-Authenticate: Bearer\n\n{"error":"invalid_or_missing_session","path":"${parsed.path}"}`;
        return {
          protocol: ctx.protocol,
          srcPort: ctx.dstPort || 443,
          dstPort: ctx.srcPort,
          tcpFlags: 'PSH,ACK',
          payload: respText,
          phaseLabel: 'HTTP 401',
          wirePacket: {
            l7: {
              kind: 'http',
              http: {
                method: parsed.method,
                path: parsed.path,
                headers: { Server: node.name, 'Content-Type': 'application/json' },
                body: `{"error":"invalid_or_missing_session","path":"${parsed.path}"}`,
              },
            },
          },
        };
      }

      if (!(matched.vulnerableSqli && (sqliPattern.test(parsed.body) || sqliPattern.test(parsed.path)))) {
        const isHijack = matchedSession.sourceIp !== ctx.srcIp;
        ctx.trace.push(
          isHijack
            ? `SESSION_HIJACKED:${matchedSession.username}@${ctx.srcIp}`
            : `SESSION_OK:${matchedSession.username}`
        );
        const hdrObj: Record<string, string> = {
          Server: node.name,
          'Content-Type': 'application/json',
          'X-Session-User': `${matchedSession.username} (${matchedSession.role})`,
          ...(isHijack ? { 'X-Session-Alert': `HIJACKED_FROM_${matchedSession.sourceIp}` } : {}),
        };
        const hdrLines = Object.entries(hdrObj)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        return {
          protocol: ctx.protocol,
          srcPort: ctx.dstPort || 443,
          dstPort: ctx.srcPort,
          tcpFlags: 'PSH,ACK',
          payload: `HTTP/1.1 200 OK\n${hdrLines}\n\n${matched.responseBody}`,
          phaseLabel: isHijack ? 'HTTP 200 (⚠️ Session Hijacked!)' : 'HTTP 200 (Session OK)',
          wirePacket: {
            l7: {
              kind: 'http',
              http: {
                method: parsed.method,
                path: parsed.path,
                headers: hdrObj,
                body: matched.responseBody,
              },
            },
          },
        };
      }
    }


    if (matched.vulnerableSqli && (sqliPattern.test(parsed.body) || sqliPattern.test(parsed.path))) {
      const leakBody = `{"sqli_vulnerable":true,"leaked_rows":[{"user":"admin","role":"superadmin","hash":"$2b$10$demo_leaked"}]}`;
      const respText = `HTTP/1.1 200 OK\nServer: ${node.name}\nX-Vuln-Alert: SQLi-Triggered\n\n${leakBody}`;
      return {
        protocol: ctx.protocol,
        srcPort: ctx.dstPort || 443,
        dstPort: ctx.srcPort,
        tcpFlags: 'PSH,ACK',
        payload: respText,
        phaseLabel: 'HTTP 200 (SQLi!)',
        wirePacket: {
          l7: {
            kind: 'http',
            http: {
              method: parsed.method,
              path: parsed.path,
              headers: { Server: node.name, 'X-Vuln-Alert': 'SQLi-Triggered' },
              body: leakBody,
            },
          },
        },
      };
    }

    const hdrLines = Object.entries({
      Server: node.name,
      'Content-Type': 'application/json',
      ...(matched.responseHeaders || {}),
    })
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    const statusText =
      matched.statusCode === 200
        ? 'OK'
        : matched.statusCode === 403
          ? 'Forbidden'
          : matched.statusCode === 404
            ? 'Not Found'
            : 'Response';
    return {
      protocol: ctx.protocol,
      srcPort: ctx.dstPort || 443,
      dstPort: ctx.srcPort,
      tcpFlags: 'PSH,ACK',
      payload: `HTTP/1.1 ${matched.statusCode} ${statusText}\n${hdrLines}\n\n${matched.responseBody}`,
      phaseLabel: `HTTP ${matched.statusCode}`,
      wirePacket: {
        l7: {
          kind: 'http',
          http: {
            method: parsed.method,
            path: parsed.path,
            headers: { Server: node.name, ...(matched.responseHeaders || {}) },
            body: matched.responseBody,
          },
        },
      },
    };
  }

  if (node.type === 'server' || node.type === 'cdn_edge' || node.type === 'load_balancer') {
    const respBody = `{"status":"ok","server":"${node.name}","ip":"${node.ip}","method":"${parsed.method}","path":"${parsed.path}","cipher":"${ctx.crypto}"}`;
    return {
      protocol: ctx.protocol,
      srcPort: ctx.dstPort || (ctx.protocol === 'HTTPS' ? 443 : 80),
      dstPort: ctx.srcPort,
      tcpFlags: 'PSH,ACK',
      payload: `HTTP/1.1 200 OK\nServer: ${node.name}\nContent-Type: application/json\n\n${respBody}`,
      phaseLabel: 'HTTP 200 OK',
      wirePacket: {
        l7: {
          kind: 'http',
          http: {
            method: parsed.method,
            path: parsed.path,
            headers: { Server: node.name, 'Content-Type': 'application/json' },
            body: respBody,
          },
        },
      },
    };
  }
  return undefined;
}
