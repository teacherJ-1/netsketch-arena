import { ScenarioPreset } from '../types';
import { makeLink, makeNode } from './helpers';

/**
 * Blank Enterprise Penetration-Testing Arena:
 * Gives Blue Team a clean enterprise VPC with a Crown Jewel Flag target to architect & harden
 * from scratch during Prep, and Red Team an external penetration-testing staging zone.
 */
export function createBlankRedBlueArenaPreset(): ScenarioPreset {
  return {
    id: 'blank-redblue-arena',
    name: '空白实战演练场：大厂安全架构 vs 专业红队渗透',
    subtitle: 'Prep 自由从零布防 · 真实 Linux/NetOps 终端 · 战争迷雾 · 核心靶标 Flag 攻防',
    description:
      '专为局域网红蓝对抗设计的全自由空白沙盘！蓝方拥有纯净的企业内网 VPC 与核心数据金库靶标（含 /root/flag.txt 与 /admin），可在准备阶段自由部署防火墙、交换机、WAF、蜜罐、RPKI、VPN 与 RF 屏蔽墙；红方在公网渗透区自由搭建攻击阵地与载荷。准备就绪后立即进入实时对抗！',
    subnets: [
      {
        id: 'sub-arena-blue-corp',
        name: '蓝方大厂内网布防区 (Blue Corp VPC)',
        cidr: '10.10.0.0/24',
        gateway: '10.10.0.1',
        vlanId: 10,
        asNumber: 65100,
        color: '#2563EB',
        x: 70,
        y: 80,
        width: 500,
        height: 360,
        description: '蓝方自由架构区：可从左侧拖入防火墙、路由器、服务器、CDN、负载均衡与屏蔽墙自由布防。',
      },
      {
        id: 'sub-arena-red-ext',
        name: '红方专业渗透阵地 (Red External Rig)',
        cidr: '198.51.100.0/24',
        gateway: '198.51.100.1',
        vlanId: 99,
        asNumber: 65666,
        color: '#DC2626',
        x: 660,
        y: 80,
        width: 390,
        height: 360,
        description: '红方公网攻击阵地：可在准备阶段部署跳板机、扫描节点与 MITM/组包策略，开战后全速渗透。',
      },
    ],
    walls: [],
    nodes: [
      makeNode({
        id: 'blue-vault-flag',
        name: 'Crown-Vault-Srv',
        type: 'server',
        team: 'blue',
        x: 190,
        y: 250,
        ip: '10.10.0.50',
        cidr: '10.10.0.0/24',
        gateway: '10.10.0.1',
        vlanId: 10,
        asNumber: 65100,
        os: 'Ubuntu 24.04 LTS (Hardened)',
        defaultCrypto: 'none',
        routes: [
          { destinationCidr: '10.10.0.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
          { destinationCidr: '0.0.0.0/0', nextHop: '10.10.0.1', interfaceName: 'eth0', metric: 10, proto: 'S' },
        ],
        services: [
          { port: 22, protocol: 'TCP', service: 'openssh', state: 'OPEN', banner: 'OpenSSH_9.6p1 Ubuntu' },
          { port: 80, protocol: 'TCP', service: 'nginx', state: 'OPEN', banner: 'nginx/1.26.2' },
          { port: 443, protocol: 'TCP', service: 'vault-api', state: 'OPEN', banner: 'CorpVault/2.1' },
        ],
        serviceConfig: {
          httpRoutes: [
            {
              id: 'flag-admin',
              method: 'GET',
              path: '/admin',
              statusCode: 200,
              responseBody: '{"vault_secret":"FLAG{NETSKETCH_CROWN_JEWEL_BREACHED}","status":"EXFILTRATED"}',
            },
            {
              id: 'health-ok',
              method: 'GET',
              path: '/health',
              statusCode: 200,
              responseBody: '{"status":"healthy","service":"Crown-Vault-Srv"}',
            },
          ],
        },
      }),
      makeNode({
        id: 'blue-edge-gw',
        name: 'Blue-Edge-FW',
        type: 'blue_firewall',
        team: 'blue',
        x: 455,
        y: 250,
        ip: '10.10.0.1',
        cidr: '10.10.0.0/24',
        gateway: '198.51.100.1',
        vlanId: 10,
        asNumber: 65100,
        os: 'NetSketch-NGFW 4.2 (Linux 6.8)',
        routes: [
          { destinationCidr: '10.10.0.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
          { destinationCidr: '198.51.100.0/24', nextHop: '198.51.100.1', interfaceName: 'wan0', metric: 5, proto: 'S' },
          { destinationCidr: '0.0.0.0/0', nextHop: '198.51.100.1', interfaceName: 'wan0', metric: 10, proto: 'S' },
        ],
      }),
      makeNode({
        id: 'red-ops-rig',
        name: 'Red-Kali-Ops',
        type: 'red_attacker',
        team: 'red',
        x: 785,
        y: 250,
        ip: '198.51.100.1',
        cidr: '198.51.100.0/24',
        gateway: '10.10.0.1',
        vlanId: 99,
        asNumber: 65666,
        os: 'Kali Linux 2026.2 (6.8-kali)',
        routes: [
          { destinationCidr: '198.51.100.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
          { destinationCidr: '10.10.0.0/24', nextHop: '10.10.0.1', interfaceName: 'eth0', metric: 5, proto: 'S' },
          { destinationCidr: '0.0.0.0/0', nextHop: '10.10.0.1', interfaceName: 'eth0', metric: 10, proto: 'S' },
        ],
      }),
    ],
    links: [
      makeLink('ba-1', 'blue-vault-flag', 'blue-edge-gw', 'ethernet', 'none', { capacityMbps: 1000 }),
      makeLink('ba-2', 'blue-edge-gw', 'red-ops-rig', 'fiber_wan', 'none', { capacityMbps: 500, latencyMs: 8 }),
    ],
    flows: [],
    triggers: [],
    assertions: [],
  };
}
