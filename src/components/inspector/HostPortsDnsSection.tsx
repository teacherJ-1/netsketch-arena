import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { HostNode, ServicePort } from '../../engine/types';
import { useBi } from '../../i18n';

interface HostPortsDnsSectionProps {
  node: HostNode;
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
}

export const HostPortsDnsSection: React.FC<HostPortsDnsSectionProps> = ({ node, onUpdateNode }) => {
  const bi = useBi();
  const [portNum, setPortNum] = useState('8080');
  const [portProto, setPortProto] = useState<'TCP' | 'UDP'>('TCP');
  const [portSvc, setPortSvc] = useState('http-api');
  const [portState, setPortState] = useState<ServicePort['state']>('OPEN');

  const [dnsDomain, setDnsDomain] = useState('app.custom.net');
  const [dnsIp, setDnsIp] = useState(node.ip);

  useEffect(() => {
    setDnsIp(node.ip);
  }, [node.id, node.ip]);

  return (
    <div className="stack-sm">
      {/* Editable Open Ports / Services */}
      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>
            {bi(`Open Ports & Services (${node.services.length})`, `开放端口与监听服务 (${node.services.length})`)}
          </span>
        </div>

        <div className="row-xs">
          <input
            type="number"
            min={1}
            max={65535}
            className="sketch-input mono-xs"
            style={{ width: 64 }}
            value={portNum}
            onChange={(e) => setPortNum(e.target.value)}
            placeholder="Port"
          />
          <select
            className="sketch-select"
            style={{ width: 64, fontSize: 10.5 }}
            value={portProto}
            onChange={(e) => setPortProto(e.target.value as 'TCP' | 'UDP')}
          >
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>
          <input
            className="sketch-input mono-xs"
            style={{ flex: 1 }}
            value={portSvc}
            onChange={(e) => setPortSvc(e.target.value)}
            placeholder="service"
          />
          <select
            className="sketch-select"
            style={{ width: 76, fontSize: 10.5 }}
            value={portState}
            onChange={(e) => setPortState(e.target.value as ServicePort['state'])}
          >
            <option value="OPEN">OPEN</option>
            <option value="FILTERED">FILTERED</option>
            <option value="CLOSED">CLOSED</option>
          </select>
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              const p = Math.max(1, Math.min(65535, Number(portNum) || 0));
              if (!p) return;
              const next: ServicePort[] = [
                ...node.services.filter((s) => !(s.port === p && s.protocol === portProto)),
                { port: p, protocol: portProto, service: portSvc.trim() || 'custom', state: portState },
              ];
              onUpdateNode(node.id, { services: next });
            }}
          >
            <Plus size={11} />
          </button>
        </div>

        <div className="stack-xs">
          {node.services.map((s, idx) => (
            <div key={`${s.port}-${s.protocol}-${idx}`} className="sub-row-card row-between mono-xs">
              <span>
                <b>
                  {s.port}/{s.protocol}
                </b>{' '}
                {s.service} [{s.state}]
              </span>
              <button
                className="sketch-btn sm danger"
                style={{ padding: '1px 5px' }}
                onClick={() =>
                  onUpdateNode(node.id, { services: node.services.filter((_, j) => j !== idx) })
                }
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Editable DNS Records (Servers & DNS Nodes) */}
      {(node.type === 'server' || node.type === 'dns_root' || (node.dnsRecords && node.dnsRecords.length > 0)) && (
        <div className="sketch-card stack-xs">
          <div className="section-label">
            <span>
              {bi(
                `Authoritative DNS Records (${node.dnsRecords?.length ?? 0})`,
                `DNS 权威解析记录 (${node.dnsRecords?.length ?? 0})`
              )}
            </span>
          </div>
          <div className="row-xs">
            <input
              className="sketch-input mono-xs"
              style={{ flex: 1 }}
              value={dnsDomain}
              onChange={(e) => setDnsDomain(e.target.value)}
              placeholder="api.example.com"
            />
            <input
              className="sketch-input mono-xs"
              style={{ width: 105 }}
              value={dnsIp}
              onChange={(e) => setDnsIp(e.target.value)}
              placeholder="10.0.20.10"
            />
            <button
              className="sketch-btn sm primary"
              onClick={() => {
                const dom = dnsDomain.trim().toLowerCase();
                const ip = dnsIp.trim();
                if (!dom || !ip) return;
                const prev = node.dnsRecords ?? [];
                onUpdateNode(node.id, {
                  dnsRecords: [...prev.filter((r) => r.domain !== dom), { domain: dom, ip }],
                });
              }}
            >
              <Plus size={11} />
            </button>
          </div>
          {(node.dnsRecords ?? []).map((rec) => (
            <div key={rec.domain} className="sub-row-card row-between mono-xs">
              <span>
                <b>{rec.domain}</b> → {rec.ip}
              </span>
              <button
                className="sketch-btn sm danger"
                style={{ padding: '1px 5px' }}
                onClick={() =>
                  onUpdateNode(node.id, {
                    dnsRecords: (node.dnsRecords ?? []).filter((r) => r.domain !== rec.domain),
                  })
                }
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
