/**
 * Pure Web JS Engine Demo Registry & Scene Predicates
 * Maps canonical JavaScript demo identifiers to their modular SRP modules.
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

export const DEMO_SCENES = [
  {
    value: 'glb_character',
    path: 'src/systems/CollisionSystem.js',
    name: 'Demo 01: GLB Character, Collision & Player Controller',
    isDemoScene: true
  },
  {
    value: 'fps_shooter',
    path: 'src/systems/FpsArenaSystem.js',
    name: 'Demo 02: First-Person Shooter & Damage System',
    isDemoScene: true
  },
  {
    value: 'slot_machine',
    path: 'demos/SlotMachineDemo.js',
    name: 'Demo 03: 3D Casino Slot Machine & Particles',
    isDemoScene: true
  },
  {
    value: 'sliding_puzzle',
    path: 'demos/SlidingPuzzleDemo.js',
    name: 'Demo 04: Dynamic Sliding 3D Puzzle',
    isDemoScene: true
  },
  {
    value: 'plinko',
    path: 'demos/PlinkoDemo.js',
    name: 'Demo 05: 3D Plinko Cascade Showcase',
    isDemoScene: true
  },
  {
    value: 'roulette',
    path: 'demos/RouletteDemo.js',
    name: 'Demo 06: 3D Physics-Engine Roulette Wheel',
    isDemoScene: true
  },
  {
    value: 'bingo',
    path: 'demos/BingoDemo.js',
    name: 'Demo 07: 3D Real-Physics Bingo & Diamond Drum',
    isDemoScene: true
  },
  {
    value: 'pong',
    path: 'demos/PongDemo.js',
    name: 'Demo 08: Retro 3D Arcade Pong',
    isDemoScene: true
  },
  {
    value: 'moba',
    path: 'demos/moba/MobaGame.js',
    name: 'Demo 09: MOBA Forest of Hollow Blood',
    isDemoScene: true
  }
];

export function normalizeDemoId(id = '') {
  const s = String(id || '').toLowerCase();
  if (s.includes('moba')) return 'moba';
  if (s.includes('pong')) return 'pong';
  if (s.includes('bingo')) return 'bingo';
  if (s.includes('roulette')) return 'roulette';
  if (s.includes('plinko')) return 'plinko';
  if (s.includes('sliding_puzzle')) return 'sliding_puzzle';
  if (s.includes('slot_machine')) return 'slot_machine';
  if (s.includes('fps')) return 'fps_shooter';
  if (s.includes('glb') || s === 'character') return 'glb_character';
  if (s.includes('metallic') || s === 'matrix') return 'matrix';
  if (s.includes('trefoil') || s === 'studio') return 'studio';
  if (s.includes('pbr') || s === 'single') return 'single';
  return id || DEFAULT_DEMO_ID;
}

export const isMobaDemo = (id) => normalizeDemoId(id) === 'moba';
export const isPongDemo = (id) => normalizeDemoId(id) === 'pong';
export const isBingoDemo = (id) => normalizeDemoId(id) === 'bingo';
export const isRouletteDemo = (id) => normalizeDemoId(id) === 'roulette';
export const isPlinkoDemo = (id) => normalizeDemoId(id) === 'plinko';
export const isSlidingPuzzleDemo = (id) => normalizeDemoId(id) === 'sliding_puzzle';
export const isSlotMachineDemo = (id) => normalizeDemoId(id) === 'slot_machine';
export const isFpsDemo = (id) => normalizeDemoId(id) === 'fps_shooter';
export const isCharacterDemo = (id) => normalizeDemoId(id) === 'glb_character';
export const isMatrixDemo = (id) => normalizeDemoId(id) === 'matrix';
export const isTrefoilStudioDemo = (id) => normalizeDemoId(id) === 'studio';
export const isPbrPreviewDemo = (id) => normalizeDemoId(id) === 'single';
