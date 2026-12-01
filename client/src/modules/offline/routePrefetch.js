const ROUTE_LOADERS = {
  '/cs': () => import('../../pages/CSPage'),
  '/drills': () => import('../../pages/DrillPage'),
  '/languages': () => import('../../pages/LanguagesPage'),
  '/bodyweight': () => import('../../pages/BodyweightPage'),
  '/chess': () => import('../../pages/ChessPage'),
  '/calendar': () => import('../../pages/CalendarPage'),
  '/settings': () => import('../../pages/SettingsPage'),
  '/ventures': () => import('../conquest/ConquestPage'),
  '/treasury': () => import('../treasury/TreasuryPage'),
  '/reading': () => import('../library/LibraryPage'),
  '/scent-guide': () => import('../scent-lab/ScentLabPage'),
};

const prefetched = new Set();

export function prefetchRouteChunk(routePath) {
  const loader = ROUTE_LOADERS[routePath];
  if (!loader || prefetched.has(routePath)) return;
  prefetched.add(routePath);
  loader().catch(() => {
    prefetched.delete(routePath);
  });
}
