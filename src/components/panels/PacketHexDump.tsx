import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { SimPacket } from '../../engine/types';
import { buildPacketWireFrame } from '../../engine/pcapExporter';
import { useBi } from '../../i18n';

interface PacketHexDumpProps {
  packet: SimPacket;
}

export function formatHexAsciiRows(bytes: Uint8Array, maxBytes = 512): string[] {
  const slice = bytes.subarray(0, maxBytes);
  const rows: string[] = [];
  for (let offset = 0; offset < slice.length; offset += 16) {
    const offStr = offset.toString(16).padStart(4, '0');
    const hexParts: string[] = [];
    let ascii = '';
    for (let i = 0; i < 16; i++) {
      if (i === 8) hexParts.push('');
      const idx = offset + i;
      if (idx < slice.length) {
        const b = slice[idx] ?? 0;
        hexParts.push(b.toString(16).padStart(2, '0'));
        ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
        ascii += ' ';
      }
    }
    rows.push(`${offStr}  ${hexParts.join(' ')}  |${ascii}|`);
  }
  if (bytes.length > maxBytes) {
    rows.push(`... (${bytes.length - maxBytes} more bytes truncated; export .pcap for full frame)`);
  }
  return rows;
}

export const PacketHexDump: React.FC<PacketHexDumpProps> = React.memo(({ packet }) => {
  const bi = useBi();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  const wireBytes = useMemo(() => buildPacketWireFrame(packet, 0), [packet]);
  const rows = useMemo(() => formatHexAsciiRows(wireBytes), [wireBytes]);

  const handleCopyHex = () => {
    const hex = Array.from(wireBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(hex)
        .then(() => {
          setCopied(true);
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
        })
        .catch(() => {});
    }
  };

  return (
    <div className="mono-box stack-xs" style={{ fontSize: 10.5, lineHeight: 1.45 }}>
      <div className="row-between">
        <b>
          {bi(
            `Wire Frame Hex + ASCII (${wireBytes.length} bytes, Ethernet II)`,
            `线缆帧 Hex + ASCII 字节转储（${wireBytes.length} 字节，Ethernet II）`
          )}
        </b>
        <button className="sketch-btn sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={handleCopyHex}>
          {copied ? <Check size={10} /> : <Copy size={10} />}{' '}
          {copied ? bi('Copied', '已复制') : bi('Copy Hex', '复制 Hex')}
        </button>
      </div>
      <pre
        className="selectable"
        style={{
          margin: 0,
          overflowX: 'auto',
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          whiteSpace: 'pre',
        }}
      >
        {rows.join('\n')}
      </pre>
    </div>
  );
});
