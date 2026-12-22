import { DeviceType, MediumType, ServicePort, TeamSide } from '../types';

export interface DeviceMeta {
  type: DeviceType;
  label: string;
  shortLabel: string;
  iconPath: string;
  defaultOs: string;
  defaultTeam: TeamSide;
  defaultRadius: number;
  defaultMedium?: MediumType;
  defaultServices: ServicePort[];
  accentColor: string;
  description: string;
}

export const DEVICE_CATALOG: Record<DeviceType, DeviceMeta> = {
  pc: {
    type: 'pc',
    label: '工作站主机 (PC)',
    shortLabel: '主机 PC',
    iconPath: './assets/devices/pc.png',
    defaultOs: 'Ubuntu 24.04 LTS',
    defaultTeam: 'neutral',
    defaultRadius: 0,
    defaultServices: [
      { port: 22, protocol: 'TCP', service: 'ssh', state: 'OPEN', banner: 'OpenSSH 9.6' },
      { port: 8080, protocol: 'TCP', service: 'http-alt', state: 'OPEN', banner: 'DevClient' },
    ],
    accentColor: '#3B82F6',
    description: '模拟真实终端主机，具备独立 TCP 状态机、ARP 表、路由表、防火墙与交互式 CLI。',
  },
  server: {
    type: 'server',
    label: '业务服务器 (Server)',
    shortLabel: '服务器',
    iconPath: './assets/devices/server.png',
    defaultOs: 'Debian 12 Server',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [
      { port: 22, protocol: 'TCP', service: 'ssh', state: 'OPEN', banner: 'OpenSSH 9.6' },
      { port: 53, protocol: 'UDP', service: 'dns', state: 'OPEN', banner: 'Unbound 1.19' },
      { port: 80, protocol: 'TCP', service: 'http', state: 'OPEN', banner: 'nginx/1.26' },
      { port: 443, protocol: 'TCP', service: 'https', state: 'OPEN', banner: 'TLS 1.3' },
      { port: 1883, protocol: 'TCP', service: 'mqtt', state: 'OPEN', banner: 'Mosquitto 2.0' },
    ],
    accentColor: '#1E3A5F',
    description: '承载 HTTPS/DNS/MQTT/SSH 服务，支持 DNS 权威解析与蜜罐诱捕模式。',
  },
  router: {
    type: 'router',
    label: '核心路由器 (Router)',
    shortLabel: '路由器',
    iconPath: './assets/devices/router.png',
    defaultOs: 'FRRouting / OSPF+NAT',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [
      { port: 22, protocol: 'TCP', service: 'ssh', state: 'OPEN', banner: 'FRR CLI' },
      { port: 67, protocol: 'UDP', service: 'dhcp', state: 'OPEN', banner: 'DHCPd DORA' },
    ],
    accentColor: '#1E9E89',
    description: '支持 OSPF 动态路由 LSA 收敛、最长前缀匹配转发、SNAT/PAT 地址转换与 DHCP 服务器。',
  },
  switch: {
    type: 'switch',
    label: '管理型交换机 (Switch)',
    shortLabel: '交换机',
    iconPath: './assets/devices/switch.png',
    defaultOs: 'SONiC L2/STP NOS',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [{ port: 22, protocol: 'TCP', service: 'ssh', state: 'OPEN', banner: 'Switch CLI' }],
    accentColor: '#5B5EA6',
    description: '支持动态 MAC(CAM) 表学习、VLAN 802.1Q 隔离、STP 生成树防环阻塞与 DAI 防 ARP 欺骗。',
  },
  wifi_ap: {
    type: 'wifi_ap',
    label: 'Wi-Fi 6/7 无线接入点',
    shortLabel: 'Wi-Fi AP',
    iconPath: './assets/devices/wifi_ap.png',
    defaultOs: 'OpenWRT 802.11be',
    defaultTeam: 'blue',
    defaultRadius: 235,
    defaultMedium: 'wifi_6',
    defaultServices: [{ port: 443, protocol: 'TCP', service: 'ap-ctrl', state: 'OPEN', banner: 'WPA3-SAE' }],
    accentColor: '#1E9E89',
    description: '支持 IEEE 802.11ax/be、信道规划与墙体 RSSI 衰减计算的无线接入点。',
  },
  cellular_5g: {
    type: 'cellular_5g',
    label: '5G 蜂窝基站 (gNodeB)',
    shortLabel: '5G 基站',
    iconPath: './assets/devices/cellular_5g.png',
    defaultOs: 'Open5GS gNodeB',
    defaultTeam: 'blue',
    defaultRadius: 345,
    defaultMedium: 'cellular_5g',
    defaultServices: [
      { port: 38412, protocol: 'UDP', service: 'ngap-5g', state: 'OPEN', banner: '3GPP Rel-17' },
    ],
    accentColor: '#7B52AB',
    description: '广域 3GPP 5G NR 蜂窝接入与 5G-AKA / NEA2 加密回传基站。',
  },
  iot_hub: {
    type: 'iot_hub',
    label: 'IoT 网关 / 传感器 (Zigbee/BLE)',
    shortLabel: 'IoT 节点',
    iconPath: './assets/devices/iot_hub.png',
    defaultOs: 'Zephyr RTOS / Zigbee 3.0',
    defaultTeam: 'neutral',
    defaultRadius: 180,
    defaultMedium: 'zigbee',
    defaultServices: [
      { port: 1883, protocol: 'TCP', service: 'mqtt', state: 'OPEN', banner: 'Sensor Telemetry' },
      { port: 5683, protocol: 'UDP', service: 'coap', state: 'OPEN', banner: 'CoAP/DTLS' },
    ],
    accentColor: '#E59524',
    description: '支持 Zigbee 3.0 / BLE 5.3 / LoRaWAN 的智能物联网终端与协议转换网关。',
  },
  red_attacker: {
    type: 'red_attacker',
    label: '红队攻击机 (Red Team)',
    shortLabel: '红队攻击机',
    iconPath: './assets/devices/red_attacker.png',
    defaultOs: 'Kali Linux 2026',
    defaultTeam: 'red',
    defaultRadius: 245,
    defaultMedium: 'wifi_6',
    defaultServices: [
      { port: 4444, protocol: 'TCP', service: 'c2-listener', state: 'OPEN', banner: 'RedOps' },
    ],
    accentColor: '#E04848',
    description: '红队渗透与无线监听终端：被动嗅探、ARP 欺骗/MITM 篡改、端口扫描、SYN 泛洪、重放与 RF 干扰。',
  },
  blue_firewall: {
    type: 'blue_firewall',
    label: '蓝队防火墙 / IDS (Blue Team)',
    shortLabel: '防火墙 IDS',
    iconPath: './assets/devices/blue_firewall.png',
    defaultOs: 'Suricata IPS / nftables',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [{ port: 443, protocol: 'TCP', service: 'siem-ui', state: 'OPEN', banner: 'BlueGuard' }],
    accentColor: '#2E6BE6',
    description: '蓝队边界与内网安全守卫：实时 ACL 过滤、入侵检测告警、IPS 自动封禁与篡改拦截。',
  },
  load_balancer: {
    type: 'load_balancer',
    label: 'L7 负载均衡器 (LB / 反向代理)',
    shortLabel: '负载均衡 LB',
    iconPath: './assets/devices/load_balancer.png',
    defaultOs: 'Envoy / HAProxy 3.0',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [
      { port: 80, protocol: 'TCP', service: 'http-vip', state: 'OPEN', banner: 'L7 VIP' },
      { port: 443, protocol: 'TCP', service: 'https-vip', state: 'OPEN', banner: 'TLS Terminate' },
    ],
    accentColor: '#2563EB',
    description:
      '云原生七层负载均衡与健康检查：按轮询或最小负载将流量分发至后端多台服务器集群，自动摘除故障节点。',
  },
  cdn_edge: {
    type: 'cdn_edge',
    label: 'CDN 边缘缓存节点 (Edge PoP)',
    shortLabel: 'CDN 边缘',
    iconPath: './assets/devices/cdn_edge.png',
    defaultOs: 'CloudEdge CacheOS',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [
      { port: 443, protocol: 'TCP', service: 'cdn-edge', state: 'OPEN', banner: 'HTTP/3 Cache' },
    ],
    accentColor: '#0EA5E9',
    description: '互联网内容分发边缘节点：首次访问回源缓存 (MISS)，后续请求直接边缘极速命中返回 (HIT)。',
  },
  dns_root: {
    type: 'dns_root',
    label: '多级递归 DNS (支持 DNSSEC)',
    shortLabel: '多级 DNS',
    iconPath: './assets/devices/dns_root.png',
    defaultOs: 'BIND 9 / DNSSEC Root',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [{ port: 53, protocol: 'UDP', service: 'dns-root', state: 'OPEN', banner: 'DNSSEC' }],
    accentColor: '#D97706',
    description: '支持根域(.) → 顶级域 → 权威解析的多级 DNS 节点，支持演示 DNS 缓存投毒与 DNSSEC 签名防护。',
  },
  vpn_gateway: {
    type: 'vpn_gateway',
    label: 'Site-to-Site VPN 隧道网关',
    shortLabel: 'VPN 网关',
    iconPath: './assets/devices/vpn_gateway.png',
    defaultOs: 'WireGuard / StrongSwan',
    defaultTeam: 'blue',
    defaultRadius: 0,
    defaultServices: [
      { port: 51820, protocol: 'UDP', service: 'wireguard', state: 'OPEN', banner: 'Noise_IK Tunnel' },
    ],
    accentColor: '#168A76',
    description:
      '跨公网点对点加密隧道网关：自动将两个私网之间的明文流量封装在 WireGuard/IPSec 密文隧道内穿越运营商骨干。',
  },
};
