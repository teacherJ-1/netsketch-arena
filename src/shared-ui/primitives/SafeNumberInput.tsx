import React, { useEffect, useState } from 'react';

export interface SafeNumberInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
  onCommit: (next: number) => void;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  testId?: string;
}

/**
 * Draft-buffered numeric input that allows users to type intermediate characters freely
 * and validates/clamps strictly on blur or Enter — preventing keystroke-eating clamps.
 */
export const SafeNumberInput: React.FC<SafeNumberInputProps> = ({
  value,
  min,
  max,
  step,
  integer = true,
  onCommit,
  className = 'sketch-input mono-xs',
  style,
  ariaLabel,
  testId,
}) => {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft.trim());
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, integer ? Math.round(parsed) : parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <input
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      className={className}
      style={style}
      aria-label={ariaLabel}
      data-testid={testId}
      value={draft}
      data-step={step}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          (e.currentTarget as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
        }
      }}
    />
  );
};
