import React from 'react';
import { AlertTriangle, RotateCcw, Download } from 'lucide-react';
import { bi } from '../../i18n';

interface PanelErrorBoundaryProps {
  panelName: string;
  children: React.ReactNode;
  onReset?: () => void;
  onExportDiagnostics?: () => void;
}

interface PanelErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
}

/**
 * Per-panel fault-isolation boundary:
 * Ensures a malformed edge case in any single panel (Inspector / Wireshark / Canvas / Palette)
 * degrades ONLY that panel instead of crashing the entire desktop window into a blank screen.
 */
export class PanelErrorBoundary extends React.Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  constructor(props: PanelErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
    };
  }

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || bi('Unknown rendering error', '未知渲染异常'),
      errorStack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const payload = {
      panel: this.props.panelName,
      message: error?.message || String(error),
      componentStack: info?.componentStack?.slice(0, 1200) || '',
    };
    if (typeof window !== 'undefined' && window.netSketchBridge?.logEvent) {
      void window.netSketchBridge.logEvent(
        'error',
        `ui:${this.props.panelName}`,
        error?.message || 'Panel crash',
        payload
      );
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', errorStack: '' });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        data-testid={`error-boundary-${this.props.panelName}`}
        style={{
          margin: 10,
          padding: 16,
          background: 'var(--paper-card)',
          color: 'var(--ink)',
          border: '2px solid #DC3F3F',
          borderRadius: 12,
          boxShadow: '3px 3px 0 #1F2430',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          overflow: 'auto',
          flex: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 900,
            color: '#DC3F3F',
            fontSize: 13.5,
          }}
        >
          <AlertTriangle size={18} />
          <span>
            {bi(
              `Fault Isolation: "${this.props.panelName}" encountered a render error`,
              `局部熔断保护：「${this.props.panelName}」面板发生渲染异常`
            )}
          </span>
        </div>
        <div style={{ fontSize: 12, color: '#4B5563', lineHeight: 1.5 }}>
          {bi(
            'This panel fault has been isolated without affecting canvas state or other panels. Details:',
            '已隔离该面板故障，画布数据与其他功能区不受影响。错误信息：'
          )}
          <code
            style={{
              display: 'block',
              marginTop: 6,
              padding: '6px 8px',
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              borderRadius: 6,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#991B1B',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </code>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="sketch-btn sm primary" onClick={this.handleReset}>
            <RotateCcw size={13} /> {bi('Reset Panel', '重置当前面板')}
          </button>
          {this.props.onExportDiagnostics && (
            <button className="sketch-btn sm" onClick={this.props.onExportDiagnostics}>
              <Download size={13} /> {bi('Export Diagnostics', '导出脱敏诊断包')}
            </button>
          )}
        </div>
      </div>
    );
  }
}
