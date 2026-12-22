import { ScenarioPreset } from '../types';

export function createBlankPreset(): ScenarioPreset {
  return {
    id: 'blank-sketch',
    name: '空白手绘沙盘',
    subtitle: '从零自由搭建专属局域网、子网与墙体',
    description: '一张干净的手账网格画布，自由拖拽设备、划分子网、绘制 RF 墙体并开展攻防实验。',
    subnets: [
      {
        id: 'sub-default',
        name: '默认局域网',
        cidr: '192.168.1.0/24',
        gateway: '192.168.1.1',
        vlanId: 1,
        color: '#2E6BE6',
        description: '默认初始子网，可在子网面板中自由修改或新增多个 CIDR 子网。',
      },
    ],
    nodes: [],
    links: [],
    walls: [],
  };
}
