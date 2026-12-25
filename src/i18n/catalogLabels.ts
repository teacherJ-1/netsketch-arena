import { CryptoMeta } from '../engine/catalog';
import { CustomMissionRule, HashAlgo, MediumType, SignatureMode } from '../engine/types';
import { Locale } from './types';

const CRYPTO_CATEGORY_EN: Record<CryptoMeta['category'], string> = {
  明文: 'Plaintext',
  '对称 AEAD': 'Symmetric AEAD',
  国密标准: 'SM Standard',
  对称分组: 'Symmetric Block',
  '非对称/混合': 'Asymmetric / Hybrid',
  主流协议套件: 'Protocol Suite',
};

const CRYPTO_NAME_EN: Partial<Record<CryptoMeta['id'], string>> = {
  none: 'None (Plaintext)',
  'sm4-cbc': 'SM4-CBC (GB/T 32907)',
  'sm2-ecc': 'SM2 (256-bit ECC)',
};

const SIG_LABEL_EN: Record<SignatureMode, string> = {
  none: 'None (Unsigned)',
  ed25519: 'Ed25519 Digital Signature',
  'ecdsa-p256': 'ECDSA (P-256 / SHA-256)',
  'sm2-sig': 'SM2 + SM3 Signature',
  'hmac-sha256': 'HMAC-SHA256 MAC',
};

const HASH_LABEL_EN: Partial<Record<HashAlgo, string>> = {
  sm3: 'SM3 (GB/T 32905)',
};

const MEDIUM_LABEL_EN: Record<MediumType, string> = {
  ethernet: 'Ethernet (1000BASE-T)',
  fiber_wan: 'Fiber WAN (10GBASE-LR)',
  wifi_6: 'Wi-Fi 6 / 7',
  bluetooth_ble: 'Bluetooth 5.3 / BLE',
  cellular_5g: '5G Cellular (NR)',
  zigbee: 'Zigbee 3.0 Mesh',
  lorawan: 'LoRaWAN Sub-GHz',
};

const DIFFICULTY_EN: Record<'入门' | '进阶' | '专家', string> = {
  入门: 'Starter',
  进阶: 'Intermediate',
  专家: 'Expert',
};

interface MissionTextEn {
  title: string;
  briefing: string;
  objectives: Record<string, { label: string; hint: string }>;
}

const MISSION_TEXT_EN: Record<string, MissionTextEn> = {
  'mission-arp-hardening': {
    title: 'Lab 1 · Blue Team Response: Stop ARP Poisoning & Plaintext Leaks',
    briefing:
      'Red Fox has infiltrated the office subnet 192.168.10.0/24! Enable DAI network-wide to purge poisoned ARP entries, upgrade encryption suites, and deliver at least 1 encrypted packet without plaintext leakage.',
    objectives: {
      o1: {
        label: 'Enable DAI network-wide and purge all poisoned ARP entries',
        hint: 'Open the Duel tab and click "Enable DAI & Purge ARP"',
      },
      o2: {
        label: 'Upgrade office hosts to TLS 1.3 / AES-GCM / SM4',
        hint: 'Open the Duel tab and click "Harden All (TLS1.3+WPA3)"',
      },
      o3: {
        label: 'Complete at least 1 end-to-end encrypted packet delivery',
        hint: 'Open the Send tab, pick any cipher, and send a packet to the core server',
      },
    },
  },
  'mission-ospf-tcp': {
    title: 'Lab 2 · Backbone Failover: OSPF Reconvergence + Full TCP Handshake',
    briefing:
      'Validate enterprise backbone resilience: confirm Layer-2 STP loop blocking is active, jam a primary fiber link to trigger OSPF convergence onto the backup path, and run a complete step-by-step TCP + TLS handshake.',
    objectives: {
      o1: {
        label: 'Verify STP root bridge election and block at least 1 redundant loop link',
        hint: 'Load the "OSPF + STP Backbone" scenario to inspect the STP BLK badge',
      },
      o2: {
        label: 'Disrupt any primary backbone link and trigger OSPF LSA reconvergence',
        hint: 'Click a primary fiber link on the canvas -> click "Jam / Cut Link", then run OSPF LSA Converge',
      },
      o3: {
        label: 'Complete at least 1 TCP 3-way handshake / sliding-window ACK session',
        hint: 'Open the Send tab and click "Run Handshake (TCP 3-Way + Retransmit + TLS)"',
      },
    },
  },
  'mission-rf-shield': {
    title: 'Lab 3 · Physical RF Shielding: Protect 5G/Zigbee IoT with Walls & Crypto',
    briefing:
      'Red Fox sniffing rig is parked outside the IoT zone eavesdropping on wireless channels! Draw a concrete or Faraday metal shield wall to block RF penetration while keeping encrypted IoT-to-cloud telemetry flowing.',
    objectives: {
      o1: {
        label: 'Block at least 1 Red Team wireless sniff with a concrete or Faraday metal wall',
        hint: 'Draw a concrete/metal wall between the IoT zone and Red Fox, then send a wireless packet',
      },
      o2: {
        label: 'Deliver at least 1 encrypted IoT telemetry packet over a wireless medium',
        hint: 'Send an encrypted packet from the Zigbee lock or IoT gateway to Cloud-MQTT/API',
      },
      o3: {
        label: 'Maintain zero plaintext leaks throughout the session',
        hint: 'Avoid sending unencrypted plaintext frames over wireless links',
      },
    },
  },
  'mission-honeypot-trap': {
    title: 'Lab 4 · Active Defense: Honeypot Decoy & IPS Red Team Containment',
    briefing:
      'Go beyond passive defense! Turn a core server into an active honeypot decoy, enable IPS auto-block or push a DENY ACL against the attacker, and quarantine the Red Team host.',
    objectives: {
      o1: {
        label: 'Configure any server as a Blue Team Honeypot decoy',
        hint: 'Select Web-API-Srv or Vault-DB-Srv -> Host -> ACL & WAF -> enable "Honeypot Decoy"',
      },
      o2: {
        label: 'Enable IPS auto-block or add a firewall DENY ACL rule',
        hint: 'Open the Duel tab and click "Enable IPS Auto-Block" or block the attacker IP',
      },
      o3: {
        label: 'Quarantine the Red Team host to neutralize the threat',
        hint: 'Open the Duel tab and click "Quarantine Red Team"',
      },
    },
  },
  'mission-bgp-cloud': {
    title: 'Lab 5 · Internet Defense: Counter BGP Hijack with RPKI + VPN + CDN',
    briefing:
      'Rogue AS65666 threatens the multi-ISP backbone with a BGP prefix hijack! Trigger a hijack, enable RPKI origin validation to purge it, keep the Site-to-Site WireGuard VPN online, and trigger a CDN edge cache HIT.',
    objectives: {
      o1: {
        label: 'Simulate a BGP prefix hijack and defeat it via RPKI ROV validation',
        hint: 'In Labs, click "Launch BGP Hijack", then click "Enable RPKI Everywhere"',
      },
      o2: {
        label: 'Keep the HQ <-> Cloud Site-to-Site WireGuard VPN tunnel online',
        hint: 'Keep both VPN gateways online (green/teal encrypted tunnel arch active)',
      },
      o3: {
        label: 'Trigger at least 1 CDN edge cache HIT acceleration',
        hint: 'Send two identical requests to the CDN edge or cloud backend to observe MISS -> HIT',
      },
    },
  },
};

const CUSTOM_RULE_LABEL_EN: Record<CustomMissionRule['type'], string> = {
  enc_rate_min: 'Encrypted traffic ratio reaches >= 80%',
  zero_plaintext_leak: 'Send >= 1 packet with zero plaintext leaks',
  dai_nodes_min: 'At least 2 devices have DAI enabled',
  no_active_mitm: 'Clear all active ARP MITM sessions',
  rpki_enabled: 'Enable BGP RPKI origin validation',
  vpn_tunnel_active: 'Maintain >= 1 active Site-to-Site VPN tunnel',
  rf_wall_placed: 'Deploy >= 1 physical RF attenuation wall',
  red_quarantined: 'Quarantine >= 1 Red Team attacker host',
  tcp_handshake_done: 'Complete >= 1 full TCP/TLS handshake',
  ospf_converged: 'Trigger >= 1 OSPF dynamic routing convergence',
  cdn_hit_done: 'Trigger >= 1 CDN edge cache HIT',
};

export function localizeCryptoCategory(category: CryptoMeta['category'], locale: Locale): string {
  return locale === 'en-US' ? CRYPTO_CATEGORY_EN[category] : category;
}

export function localizeCryptoName(meta: CryptoMeta, locale: Locale): string {
  return locale === 'en-US' ? (CRYPTO_NAME_EN[meta.id] ?? meta.name) : meta.name;
}

export function localizeSignatureLabel(mode: SignatureMode, fallback: string, locale: Locale): string {
  return locale === 'en-US' ? SIG_LABEL_EN[mode] : fallback;
}

export function localizeHashLabel(algo: HashAlgo, fallback: string, locale: Locale): string {
  return locale === 'en-US' ? (HASH_LABEL_EN[algo] ?? fallback) : fallback;
}

export function localizeMediumLabel(type: MediumType, fallback: string, locale: Locale): string {
  return locale === 'en-US' ? MEDIUM_LABEL_EN[type] : fallback;
}

export function localizeDifficulty(diff: '入门' | '进阶' | '专家', locale: Locale): string {
  return locale === 'en-US' ? DIFFICULTY_EN[diff] : diff;
}

export function localizeMission(
  missionId: string,
  fallback: { title: string; briefing: string },
  locale: Locale
): { title: string; briefing: string } {
  if (locale !== 'en-US') return fallback;
  const en = MISSION_TEXT_EN[missionId];
  return en ? { title: en.title, briefing: en.briefing } : fallback;
}

export function localizeMissionObjective(
  missionId: string,
  objectiveId: string,
  fallback: { label: string; hint: string },
  locale: Locale
): { label: string; hint: string } {
  if (locale !== 'en-US') return fallback;
  return MISSION_TEXT_EN[missionId]?.objectives[objectiveId] ?? fallback;
}

export function localizeCustomRuleTemplate(
  type: CustomMissionRule['type'],
  fallback: string,
  locale: Locale
): string {
  return locale === 'en-US' ? CUSTOM_RULE_LABEL_EN[type] : fallback;
}
