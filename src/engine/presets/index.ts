import { ScenarioPreset } from '../types';
import { createEnterprisePreset, createOspfStpBackbonePreset } from './enterprise';
import { createAllProtocolPreset, createCryptoLabPreset } from './campusWifi';
import { createBlankPreset } from './blank';
import { createGlobalIspCloudPreset } from './globalIsp';
import { createBgpRouteLeakRtbhPreset, createDmzMultiNicPkiPreset } from './bgpLeak';
import { createGlobalAnycastEcmpLabPreset } from './globalAnycastEcmp';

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
};

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  createGlobalIspCloudPreset(),
  createGlobalAnycastEcmpLabPreset(),
  createBgpRouteLeakRtbhPreset(),
  createDmzMultiNicPkiPreset(),
  createEnterprisePreset(),
  createOspfStpBackbonePreset(),
  createAllProtocolPreset(),
  createCryptoLabPreset(),
  createBlankPreset(),
];
