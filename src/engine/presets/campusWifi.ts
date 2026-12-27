import { HostNode, NetworkLink, RfWall, ScenarioPreset, SubnetZone } from '../types';
import { makeLink, makeNode } from './helpers';

export function createAllProtocolPreset(): ScenarioPreset {
  const subnets: SubnetZone[] = [
    {
      id: 'sub-iot',
      name: '智能传感网 (Zigbee / BLE)',
      cidr: '192.168.50.0/24',
      gateway: '192.168.50.1',
      vlanId: 50,
      color: '#D97706',
      description: '低功耗 Zigbee 3.0 与蓝牙 5.3 BLE 智能设备区。',
    },
    {
      id: 'sub-5g',
      name: '5G 蜂窝与云端回传网',
      cidr: '172.16.88.0/24',
      gateway: '172.16.88.1',
      vlanId: 88,
      color: '#7B52AB',
      description: '5G NR 宏基站、Wi-Fi 6 热点与云端 MQTT/HTTPS 服务器。',
    },
  ];

  const nodes: HostNode[] = [
    makeNode({
      id: 'iot-lock',
      name: 'Zigbee-SmartLock',
      type: 'iot_hub',
      x: 130,
      y: 195,
      ip: '192.168.50.11',
      cidr: '192.168.50.0/24',
      gateway: '192.168.50.1',
      vlanId: 50,
      wirelessMedium: 'zigbee',
      wirelessRadius: 165,
      defaultCrypto: 'zigbee-ccm',
    }),
    makeNode({
      id: 'ble-watch',
      name: 'BLE-Wearable',
      type: 'pc',
      os: 'BLE 5.3 WearOS',
      x: 140,
      y: 415,
      ip: '192.168.50.12',
      cidr: '192.168.50.0/24',
      gateway: '192.168.50.1',
      vlanId: 50,
      wirelessMedium: 'bluetooth_ble',
      wirelessRadius: 145,
      defaultCrypto: 'ble-sc',
    }),
    makeNode({
      id: 'iot-gw',
      name: 'IoT-MultiProto-GW',
      type: 'iot_hub',
      x: 345,
      y: 305,
      ip: '192.168.50.1',
      cidr: '192.168.50.0/24',
      gateway: '172.16.88.1',
      vlanId: 50,
      wirelessMedium: 'zigbee',
      wirelessRadius: 205,
      defaultCrypto: 'zigbee-ccm',
    }),
    makeNode({
      id: 'ap-home',
      name: 'WiFi7-Edge-AP',
      type: 'wifi_ap',
      x: 540,
      y: 170,
      ip: '192.168.50.2',
      cidr: '192.168.50.0/24',
      gateway: '192.168.50.1',
      vlanId: 50,
      wirelessRadius: 225,
      defaultCrypto: 'wpa3-sae',
    }),
    makeNode({
      id: 'cell-5g',
      name: '5G-NR-gNodeB',
      type: 'cellular_5g',
      x: 690,
      y: 340,
      ip: '172.16.88.1',
      cidr: '172.16.88.0/24',
      gateway: '192.168.50.1',
      vlanId: 88,
      wirelessMedium: 'cellular_5g',
      wirelessRadius: 315,
      defaultCrypto: '5g-nea2',
      routes: [
        { destinationCidr: '172.16.88.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
        { destinationCidr: '192.168.50.0/24', nextHop: '192.168.50.1', interfaceName: 'eth1', metric: 5, proto: 'S' },
      ],
    }),
    makeNode({
      id: 'fw-cloud',
      name: 'Cloud-WAF/IDS',
      type: 'blue_firewall',
      x: 845,
      y: 225,
      ip: '172.16.88.2',
      cidr: '172.16.88.0/24',
      gateway: '172.16.88.1',
      vlanId: 88,
      idsEnabled: true,
    }),
    makeNode({
      id: 'srv-cloud',
      name: 'Cloud-MQTT/API',
      type: 'server',
      x: 975,
      y: 340,
      ip: '172.16.88.10',
      cidr: '172.16.88.0/24',
      gateway: '172.16.88.1',
      vlanId: 88,
      defaultCrypto: 'tls13-chacha20',
    }),
    makeNode({
      id: 'red-rf',
      name: 'RedFox-RF-Sniffer',
      type: 'red_attacker',
      x: 345,
      y: 525,
      ip: '192.168.50.99',
      cidr: '192.168.50.0/24',
      gateway: '192.168.50.1',
      vlanId: 50,
      wirelessRadius: 265,
      sniffing: true,
    }),
  ];

  const links: NetworkLink[] = [
    makeLink('p1', 'iot-lock', 'iot-gw', 'zigbee', 'zigbee-ccm'),
    makeLink('p2', 'ble-watch', 'iot-gw', 'bluetooth_ble', 'ble-sc'),
    makeLink('p3', 'iot-gw', 'ap-home', 'wifi_6', 'wpa3-sae'),
    makeLink('p4', 'ap-home', 'cell-5g', 'cellular_5g', '5g-nea2'),
    makeLink('p5', 'iot-gw', 'cell-5g', 'lorawan', 'aes-128-cbc-hmac'),
    makeLink('p6', 'cell-5g', 'fw-cloud', 'fiber_wan', 'wireguard-noise'),
    makeLink('p7', 'fw-cloud', 'srv-cloud', 'ethernet', 'none'),
  ];

  const walls: RfWall[] = [
    {
      id: 'wall-glass-1',
      name: '办公玻璃隔断',
      material: 'glass',
      x1: 445,
      y1: 110,
      x2: 445,
      y2: 390,
      attenuationDb: 4,
    },
  ];

  return {
    id: 'all-protocol-iot',
    name: '全协议万物互联 + RF 墙体',
    subtitle: 'Zigbee + BLE + Wi-Fi 7 + 5G NR + LoRaWAN + 墙体信号衰减',
    description:
      '体验真实无线物理衰减：可在画布中画出混凝土墙或法拉第金属屏蔽墙，直接阻断下方红狐狸嗅探车的无线窃听！',
    subnets,
    nodes,
    links,
    walls,
  };
}

export function createCryptoLabPreset(): ScenarioPreset {
  const subnets: SubnetZone[] = [
    {
      id: 'sub-lab',
      name: '密码学攻防实验网',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
      vlanId: 10,
      color: '#E59524',
      description: '直观对比明文、AES-256-GCM、ChaCha20、标准国密 SM2/SM3/SM4、RSA-2048 与 Ed25519。',
    },
  ];

  const nodes: HostNode[] = [
    makeNode({
      id: 'alice',
      name: 'Alice-Sender',
      type: 'pc',
      x: 185,
      y: 310,
      ip: '10.10.10.10',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
      defaultCrypto: 'none',
    }),
    makeNode({
      id: 'sw-lab',
      name: 'Lab-Switch',
      type: 'switch',
      x: 520,
      y: 310,
      ip: '10.10.10.1',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
    }),
    makeNode({
      id: 'eve',
      name: 'Eve-MITM',
      type: 'red_attacker',
      x: 520,
      y: 510,
      ip: '10.10.10.66',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
      sniffing: true,
    }),
    makeNode({
      id: 'bob',
      name: 'Bob-Server',
      type: 'server',
      x: 855,
      y: 310,
      ip: '10.10.10.20',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
      defaultCrypto: 'aes-256-gcm',
    }),
    makeNode({
      id: 'blue-audit',
      name: 'Blue-IDS-SOC',
      type: 'blue_firewall',
      x: 520,
      y: 130,
      ip: '10.10.10.254',
      cidr: '10.10.10.0/24',
      gateway: '10.10.10.1',
      idsEnabled: true,
    }),
  ];

  const links: NetworkLink[] = [
    makeLink('c1', 'alice', 'sw-lab', 'ethernet', 'none'),
    makeLink('c2', 'sw-lab', 'bob', 'ethernet', 'none'),
    makeLink('c3', 'eve', 'sw-lab', 'ethernet', 'none'),
    makeLink('c4', 'blue-audit', 'sw-lab', 'ethernet', 'none'),
  ];

  return {
    id: 'crypto-mitm-lab',
    name: '密码学与国密中间人实验室',
    subtitle: 'Alice ↔ Eve(MITM) ↔ Bob · 15 种国际/国密算法实时对照',
    description:
      '支持标准国密 SM2/SM3/SM4 与 AES-GCM/ChaCha20/TLS 1.3 分步握手对比，一键验证篡改拦截与抗重放。',
    subnets,
    nodes,
    links,
    walls: [],
  };
}
