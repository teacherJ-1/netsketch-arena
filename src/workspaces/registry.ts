import React, { lazy } from 'react';
import type { WorkspaceId } from '../platform';
import type { WorkspaceProps } from './catalog';

export type FeatureWorkspaceId = Exclude<WorkspaceId, 'hub'>;

/**
 * Lazy-loaded workspace registry enabling automatic Vite chunk splitting per independent module.
 * Each workspace is physically isolated under src/workspaces/<id>/ with zero sibling imports.
 */
export const WORKSPACE_COMPONENTS: Record<FeatureWorkspaceId, React.LazyExoticComponent<React.FC<WorkspaceProps>>> = {
  'net-sim': lazy(() => import('./net-sim/NetSimWorkspace')),
  'crypto-lab': lazy(() => import('./crypto-lab/CryptoLabWorkspace')),
  'dpi-range': lazy(() => import('./dpi-range/DpiRangeWorkspace')),
  'pvp-arena': lazy(() => import('./pvp-arena/PvpArenaWorkspace')),
  'compute-grid': lazy(() => import('./compute-grid/ComputeGridWorkspace')),
};
