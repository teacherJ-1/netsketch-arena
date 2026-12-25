import React from 'react';
import { useBi } from '../../i18n';

export type CrafterL7Kind = 'raw' | 'http' | 'dns' | 'icmp';
export type CrafterHttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type CrafterDnsQtype = 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX';
export type CrafterTcpFlag = 'SYN' | 'ACK' | 'FIN' | 'RST' | 'PSH' | 'URG';

interface PacketCrafterFormProps {
  spoofedSrcIp: string;
  onChangeSpoofedSrcIp: (v: string) => void;
  customTtl: number;
  onChangeCustomTtl: (v: number) => void;
  customSrcPort: number;
  onChangeCustomSrcPort: (v: number) => void;
  l7Kind: CrafterL7Kind;
  onChangeL7Kind: (v: CrafterL7Kind) => void;
  tcpFlags: CrafterTcpFlag[];
  onToggleTcpFlag: (flag: CrafterTcpFlag, checked: boolean) => void;
  httpMethod: CrafterHttpMethod;
  onChangeHttpMethod: (v: CrafterHttpMethod) => void;
  httpPath: string;
  onChangeHttpPath: (v: string) => void;
  httpHeadersText: string;
  onChangeHttpHeadersText: (v: string) => void;
  httpBody: string;
  onChangeHttpBody: (v: string) => void;
  dnsQname: string;
  onChangeDnsQname: (v: string) => void;
  dnsQtype: CrafterDnsQtype;
  onChangeDnsQtype: (v: CrafterDnsQtype) => void;
}

export const PacketCrafterForm: React.FC<PacketCrafterFormProps> = React.memo(
  ({
    spoofedSrcIp,
    onChangeSpoofedSrcIp,
    customTtl,
    onChangeCustomTtl,
    customSrcPort,
    onChangeCustomSrcPort,
    l7Kind,
    onChangeL7Kind,
    tcpFlags,
    onToggleTcpFlag,
    httpMethod,
    onChangeHttpMethod,
    httpPath,
    onChangeHttpPath,
    httpHeadersText,
    onChangeHttpHeadersText,
    httpBody,
    onChangeHttpBody,
    dnsQname,
    onChangeDnsQname,
    dnsQtype,
    onChangeDnsQtype,
  }) => {
    const bi = useBi();
    return (
      <div className="stack-sm">
        <div className="grid-2">
          <div className="field-row">
            <label>{bi('L3 Spoofed Src IP (blank = real)', 'L3 伪造源 IP (留空=真实)')}</label>
            <input
              className="sketch-input mono-sm"
              value={spoofedSrcIp}
              onChange={(e) => onChangeSpoofedSrcIp(e.target.value)}
              placeholder={bi('e.g. 10.99.99.99', '如 10.99.99.99')}
            />
          </div>
          <div className="field-row">
            <label>{bi('L3 TTL (1 = Time Exceeded)', 'L3 TTL (设 1 测路由超时)')}</label>
            <input
              type="number"
              min={1}
              max={255}
              className="sketch-input mono-sm"
              value={customTtl}
              onChange={(e) => onChangeCustomTtl(Math.max(1, Math.min(255, Number(e.target.value) || 64)))}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('L4 Src Port (0 = ephemeral)', 'L4 源端口 (0=随机)')}</label>
            <input
              type="number"
              min={0}
              max={65535}
              className="sketch-input mono-sm"
              value={customSrcPort}
              onChange={(e) => onChangeCustomSrcPort(Number(e.target.value) || 0)}
            />
          </div>
          <div className="field-row">
            <label>{bi('L7 Structured Payload', 'L7 结构化载荷')}</label>
            <select
              className="sketch-select"
              value={l7Kind}
              onChange={(e) => onChangeL7Kind(e.target.value as CrafterL7Kind)}
            >
              <option value="raw">{bi('Raw Text / Payload', 'Raw 自由文本/载荷')}</option>
              <option value="http">{bi('HTTP/HTTPS Request Builder', 'HTTP/HTTPS 请求构造器')}</option>
              <option value="dns">{bi('DNS Query Builder', 'DNS 报文构造器')}</option>
              <option value="icmp">ICMP Ping / Echo</option>
            </select>
          </div>
        </div>

        <div>
          <label className="text-xs" style={{ fontWeight: 700, display: 'block', marginBottom: 3 }}>
            {bi('L4 TCP Flags (blank = default):', 'L4 TCP Flags (留空默认):')}
          </label>
          <div className="row-wrap text-xs">
            {(['SYN', 'ACK', 'FIN', 'RST', 'PSH', 'URG'] as const).map((fl) => (
              <label key={fl} className="row-xs mono-xs" style={{ gap: 2, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={tcpFlags.includes(fl)}
                  onChange={(e) => onToggleTcpFlag(fl, e.target.checked)}
                />
                {fl}
              </label>
            ))}
          </div>
        </div>

        {l7Kind === 'http' && (
          <div className="stack-xs">
            <div className="row-xs">
              <select
                className="sketch-select"
                style={{ width: 82 }}
                value={httpMethod}
                onChange={(e) => onChangeHttpMethod(e.target.value as CrafterHttpMethod)}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                className="sketch-input mono-sm"
                value={httpPath}
                onChange={(e) => onChangeHttpPath(e.target.value)}
                placeholder="/api/admin"
              />
            </div>
            <textarea
              className="sketch-textarea mono-xs"
              rows={2}
              value={httpHeadersText}
              onChange={(e) => onChangeHttpHeadersText(e.target.value)}
              placeholder="Headers (Key: Value)"
            />
            <textarea
              className="sketch-textarea mono-xs"
              rows={2}
              value={httpBody}
              onChange={(e) => onChangeHttpBody(e.target.value)}
              placeholder={bi('HTTP Body (JSON or SQLi probe)', 'HTTP Body (可测试 JSON 或 SQLi)')}
            />
          </div>
        )}

        {l7Kind === 'dns' && (
          <div className="grid-2">
            <input
              className="sketch-input mono-sm"
              value={dnsQname}
              onChange={(e) => onChangeDnsQname(e.target.value)}
              placeholder="api.corp.internal"
            />
            <select
              className="sketch-select"
              value={dnsQtype}
              onChange={(e) => onChangeDnsQtype(e.target.value as CrafterDnsQtype)}
            >
              <option value="A">A</option>
              <option value="AAAA">AAAA</option>
              <option value="CNAME">CNAME</option>
              <option value="TXT">TXT</option>
              <option value="MX">MX</option>
            </select>
          </div>
        )}
      </div>
    );
  }
);
