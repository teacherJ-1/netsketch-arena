import { ScenarioPreset } from '../types';
import { createEnterprisePreset, createOspfStpBackbonePreset } from './enterprise';
import { createAllProtocolPreset, createCryptoLabPreset } from './campusWifi';
import { createBlankPreset } from './blank';
import { createGlobalIspCloudPreset } from './globalIsp';
import { createBgpRouteLeakRtbhPreset, createDmzMultiNicPkiPreset } from './bgpLeak';
import { createGlobalAnycastEcmpLabPreset } from './globalAnycastEcmp';
import { createDesDistributedCrackPreset } from './desChallenge';
import { createBlankRedBlueArenaPreset } from './blankRedBlueArena';
import { createEnterpriseZeroTrustPreset } from './enterpriseZeroTrust';
import { createGfwDpiLabPreset } from './gfwDpiLab';

export {
  createEnterprisePreset,
  createOspfStpBackbonePreset,
  createAllProtocolPreset,
  createCryptoLabPreset,
  createBlankPreset,
  createGlobalIspCloudPreset,
  createBgpRouteLeakRtbhPreset,
  createDmzMultiNicPkiPreset,
  createGlobalAnycastEcmpLabPreset,
  createDesDistributedCrackPreset,
  createBlankRedBlueArenaPreset,
  createEnterpriseZeroTrustPreset,
  createGfwDpiLabPreset,
};

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  createGlobalIspCloudPreset(),
  createEnterpriseZeroTrustPreset(),
  createGfwDpiLabPreset(),
  createBlankRedBlueArenaPreset(),
  createGlobalAnycastEcmpLabPreset(),
  createBgpRouteLeakRtbhPreset(),
  createDmzMultiNicPkiPreset(),
  createDesDistributedCrackPreset(),
  createEnterprisePreset(),
  createOspfStpBackbonePreset(),
  createAllProtocolPreset(),
  createCryptoLabPreset(),
  createBlankPreset(),
];
