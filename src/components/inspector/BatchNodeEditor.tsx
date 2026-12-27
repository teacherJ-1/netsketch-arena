import React, { useState } from 'react';
import { Layers, Shield, Trash2 } from 'lucide-react';
import { CryptoAlgorithm, HostNode } from '../../engine/types';
import { CRYPTO_CATALOG } from '../../engine/catalog';
import { useBi, useLocale } from '../../i18n';
import { localizeCryptoName } from '../../i18n/catalogLabels';

interface BatchNodeEditorProps {
  selectedNodes: HostNode[];
  onBatchUpdateNodes: (ids: string[], patch: Partial<HostNode>) => void;
  onBatchDeleteNodes: (ids: string[]) => void;
}

export const BatchNodeEditor: React.FC<BatchNodeEditorProps> = ({
  selectedNodes,
  onBatchUpdateNodes,
  onBatchDeleteNodes,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const ids = selectedNodes.map((n) => n.id);

  const [cipher, setCipher] = useState<CryptoAlgorithm>('tls13-aes-256-gcm');
  const [vlanId, setVlanId] = useState(10);
  const [ospfArea, setOspfArea] = useState(0);
  const [asNumber, setAsNumber] = useState('');

  return (
    <div className="stack-sm">
      <div className="sketch-card blue-tint stack-xs">
        <div className="section-label">
          <span>
            <Layers size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi(`Batch Edit (${selectedNodes.length} Hosts Selected)`, `多选批量配置（已选中 ${selectedNodes.length} 台主机）`)}
          </span>
          <span className="tag blue">{selectedNodes.length}</span>
        </div>

        <div className="mono-box mono-xs" style={{ maxHeight: 62, overflowY: 'auto' }}>
          {selectedNodes.map((n) => `${n.name} (${n.ip})`).join(' · ')}
        </div>

        <div className="row-xs">
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={cipher}
            onChange={(e) => setCipher(e.target.value as CryptoAlgorithm)}
          >
            {Object.values(CRYPTO_CATALOG).map((c) => (
              <option key={c.id} value={c.id}>
                {localizeCryptoName(c, locale)}
              </option>
            ))}
          </select>
          <button
            className="sketch-btn sm primary"
            onClick={() => onBatchUpdateNodes(ids, { defaultCrypto: cipher })}
          >
            {bi('Apply Cipher', '批量设加密')}
          </button>
        </div>

        <div className="grid-2">
          <div className="row-xs">
            <input
              type="number"
              min={1}
              max={4094}
              className="sketch-input mono-xs"
              value={vlanId}
              onChange={(e) => setVlanId(Math.max(1, Math.min(4094, Number(e.target.value) || 1)))}
              placeholder="VLAN"
            />
            <button className="sketch-btn sm" onClick={() => onBatchUpdateNodes(ids, { vlanId })}>
              VLAN
            </button>
          </div>
          <div className="row-xs">
            <input
              type="number"
              min={0}
              max={99}
              className="sketch-input mono-xs"
              value={ospfArea}
              onChange={(e) => setOspfArea(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Area"
            />
            <button className="sketch-btn sm" onClick={() => onBatchUpdateNodes(ids, { ospfArea })}>
              OSPF
            </button>
          </div>
        </div>

        <div className="row-xs">
          <input
            type="number"
            className="sketch-input mono-xs"
            style={{ flex: 1 }}
            value={asNumber}
            onChange={(e) => setAsNumber(e.target.value)}
            placeholder={bi('Autonomous System AS# (e.g. 65100)', '自治系统号 AS#（如 65100）')}
          />
          <button
            className="sketch-btn sm"
            onClick={() => {
              const num = Number(asNumber);
              if (Number.isInteger(num) && num > 0) {
                onBatchUpdateNodes(ids, { asNumber: num, bgpEnabled: true });
              }
            }}
          >
            {bi('Apply AS#', '批量设 AS')}
          </button>
        </div>
      </div>

      <div className="sketch-card stack-xs">
        <div className="section-label">
          <span>
            <Shield size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Batch Security & State Controls', '批量安全与状态操作')}
          </span>
        </div>
        <div className="grid-2">
          <button
            className="sketch-btn sm teal"
            onClick={() => onBatchUpdateNodes(ids, { daiEnabled: true, idsEnabled: true, synCookieEnabled: true })}
          >
            {bi('Enable DAI + IDS + SYN', '批量开 DAI+IDS+SYN')}
          </button>
          <button
            className="sketch-btn sm teal"
            onClick={() => onBatchUpdateNodes(ids, { rpkiEnabled: true })}
          >
            {bi('Enable RPKI ROV', '批量开 RPKI')}
          </button>
          <button
            className="sketch-btn sm amber"
            onClick={() => onBatchUpdateNodes(ids, { status: 'quarantined' })}
          >
            {bi('Quarantine All', '批量隔离')}
          </button>
          <button
            className="sketch-btn sm"
            onClick={() => onBatchUpdateNodes(ids, { status: 'online' })}
          >
            {bi('Restore Online', '批量恢复在线')}
          </button>
        </div>
        <button className="sketch-btn sm danger" onClick={() => onBatchDeleteNodes(ids)}>
          <Trash2 size={12} /> {bi(`Delete ${selectedNodes.length} Selected Nodes`, `批量删除所选 ${selectedNodes.length} 个节点`)}
        </button>
      </div>
    </div>
  );
};
