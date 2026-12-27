import React, { useMemo } from 'react';
import { Filter, X } from 'lucide-react';
import { validateDisplayFilter } from '../../engine/displayFilterEngine';
import { isWiresharkExpression } from './packetFilter';
import { useBi } from '../../i18n';

interface PacketFilterBarProps {
  value: string;
  onChange: (next: string) => void;
  matchedCount: number;
  totalCount: number;
}

export const PacketFilterBar: React.FC<PacketFilterBarProps> = ({
  value,
  onChange,
  matchedCount,
  totalCount,
}) => {
  const bi = useBi();
  const filterCheck = useMemo(() => validateDisplayFilter(value), [value]);
  const isInvalid = Boolean(value.trim()) && isWiresharkExpression(value) && !filterCheck.ok;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 8px',
        borderBottom: '1.5px solid var(--border-ink)',
        background: 'var(--paper-warm)',
      }}
    >
      <Filter size={12} color={isInvalid ? 'var(--red)' : 'var(--blue)'} />
      <input
        className="sketch-input mono-xs"
        style={{
          flex: 1,
          padding: '2px 6px',
          fontSize: 11,
          borderColor: isInvalid ? 'var(--red)' : undefined,
        }}
        aria-label={bi('Packet display filter', '抓包显示过滤器')}
        aria-invalid={isInvalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={bi(
          'Wireshark filter: ip.src == 10.0.10.2 && tcp.port == 443 && !tls  or  proto:https',
          'Wireshark 过滤：ip.src == 10.0.10.2 && tcp.port == 443 && !tls  或  proto:https'
        )}
      />
      {value && (
        <>
          <span
            className={`tag ${isInvalid ? 'red' : 'blue'}`}
            style={{ fontSize: 10 }}
            title={filterCheck.error}
          >
            {isInvalid ? bi('Syntax Err', '语法错误') : `${matchedCount}/${totalCount}`}
          </span>
          <button
            className="sketch-btn sm"
            style={{ padding: '1px 4px' }}
            onClick={() => onChange('')}
            aria-label={bi('Clear filter', '清除过滤')}
          >
            <X size={11} />
          </button>
        </>
      )}
    </div>
  );
};
