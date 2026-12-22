import React from 'react';
import { Sparkles, X, Shield, Radio, KeyRound, Swords } from 'lucide-react';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { ScenarioPreset } from '../../engine/types';

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onPickPreset: (preset: ScenarioPreset) => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ open, onClose, onPickPreset }) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>欢迎来到 NetSketch Arena · 网绘沙盘</h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              手绘漫画风网络架构、协议与密码学可视化攻防教学沙盘
            </div>
          </div>
          <button className="sketch-btn sm" onClick={onClose}>
            <X size={15} /> 进入沙盘
          </button>
        </div>

        <div className="banner-frame">
          <img src="./assets/comic_banner.png" alt="NetSketch Arena Comic Illustration" />
        </div>

        <div className="grid-2" style={{ marginBottom: 14 }}>
          <div className="sketch-card teal-tint" style={{ fontSize: 12 }}>
            <b>
              <Radio size={13} style={{ verticalAlign: -2 }} /> 7 大传输介质 + 12 种主流协议
            </b>
            <div style={{ color: 'var(--ink-muted)', marginTop: 3 }}>
              以太网、10G 光纤、Wi-Fi 6/7、蓝牙 5.3 BLE、5G NR 蜂窝、Zigbee 3.0、LoRaWAN
              自由混组，拖动节点实时响应无线覆盖半径。
            </div>
          </div>
          <div className="sketch-card amber-tint" style={{ fontSize: 12 }}>
            <b>
              <KeyRound size={13} style={{ verticalAlign: -2 }} /> 14 种真实可执行加密套件与签名
            </b>
            <div style={{ color: 'var(--ink-muted)', marginTop: 3 }}>
              AES-256-GCM、ChaCha20-Poly1305、SM4、RSA-2048-OAEP、X25519 ECDH、TLS
              1.3、WireGuard、WPA3、Ed25519、SHA3/BLAKE2b 真实运算。
            </div>
          </div>
          <div className="sketch-card red-tint" style={{ fontSize: 12 }}>
            <b>
              <Swords size={13} style={{ verticalAlign: -2 }} /> 红队渗透 × 蓝队守卫实时对抗
            </b>
            <div style={{ color: 'var(--ink-muted)', marginTop: 3 }}>
              红狐狸支持无线嗅探、ARP 欺骗中间人篡改、nmap 扫描、SYN 泛洪、重放与 RF 干扰；蓝猫头鹰支持防火墙
              ACL、DAI、IDS/IPS 与一键 TLS 加固。
            </div>
          </div>
          <div className="sketch-card blue-tint" style={{ fontSize: 12 }}>
            <b>
              <Shield size={13} style={{ verticalAlign: -2 }} /> 真实感主机 + 交互式 CLI + 抓包器
            </b>
            <div style={{ color: 'var(--ink-muted)', marginTop: 3 }}>
              自由划分 CIDR 子网，每台主机拥有独立路由表、ARP 缓存、开放端口与终端 Shell，底部内置类 Wireshark
              逐层密文/明文对比视图。
            </div>
          </div>
        </div>

        <div className="section-label">
          <span>
            <Sparkles size={12} style={{ verticalAlign: -2 }} /> 选择一个演练场景立刻开始
          </span>
        </div>
        <div className="grid-2">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className="sketch-card"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
              onClick={() => {
                onPickPreset(preset);
                onClose();
              }}
            >
              <div style={{ fontWeight: 900, fontSize: 13.5 }}>{preset.name}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--blue)' }}>{preset.subtitle}</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
