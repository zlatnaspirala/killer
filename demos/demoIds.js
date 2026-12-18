/**
 * Core demo ID normalization and predicates. App-level demo metadata and
 * extension loaders live in src/app/DemoRegistry.js.
 */

export function resolveDefaultDemoId() {
  if (typeof window !== 'undefined') {
    try {
      const urlParam = new URLSearchParams(window.location.search).get('demo');
      if (urlParam) return normalizeDemoId(urlParam);
    } catch (e) {}
    if (window.__KILLER_DEMO__) {
      return normalizeDemoId(window.__KILLER_DEMO__);
    }
  }
  return 'moba';
}

export const DEFAULT_DEMO_ID = resolveDefaultDemoId();

export function normalizeDemoId(id = '') {
  const s = String(id || '').toLowerCase();
  if (s.includes('moba')) return 'moba';
  if (s.includes('pong')) return 'pong';
  if (s.includes('roulette')) return 'roulette';
  if (s.includes('plinko')) return 'plinko';
  if (s.includes('sliding_puzzle')) return 'sliding_puzzle';
  if (s.includes('fps')) return 'fps_shooter';
  if (s.includes('slot')) return 'slot_machine';
  if (s.includes('bingo')) return 'bingo';
  if (s === 'glb-character' || s === 'glb_character') return 'glb_character';
  if (s.includes('metallic') || s === 'matrix') return 'matrix';
  if (s.includes('trefoil') || s === 'studio') return 'studio';
  if (s.includes('pbr') || s === 'single') return 'single';
  return id || DEFAULT_DEMO_ID;
}

export const isMobaDemo = (id) => normalizeDemoId(id) === 'moba';
export const isPongDemo = (id) => normalizeDemoId(id) === 'pong';
export const isRouletteDemo = (id) => normalizeDemoId(id) === 'roulette';
export const isPlinkoDemo = (id) => normalizeDemoId(id) === 'plinko';
export const isSlidingPuzzleDemo = (id) => normalizeDemoId(id) === 'sliding_puzzle';
export const isFpsDemo = (id) => normalizeDemoId(id) === 'fps_shooter';
export const isMatrixDemo = (id) => normalizeDemoId(id) === 'matrix';
export const isTrefoilStudioDemo = (id) => normalizeDemoId(id) === 'studio';
export const isPbrPreviewDemo = (id) => normalizeDemoId(id) === 'single';
export const isBingoDemo = (id) => normalizeDemoId(id) === 'bingo';
export const isSlotMachineDemo = (id) => normalizeDemoId(id) === 'slot_machine';
