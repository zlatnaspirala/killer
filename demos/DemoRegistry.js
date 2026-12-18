import { normalizeDemoId } from './demoIds.js';

const DEMO_DEFINITIONS = [
  { value: 'fps_shooter', path: 'src/systems/FpsArenaSystem.js', name: 'First-Person Shooter & Damage System', html: 'fps_shooter.html' },
  { value: 'sliding_puzzle', path: 'demos/SlidingPuzzleDemo.js', name: 'Dynamic 3D Sliding Puzzle', html: 'sliding_puzzle.html' },
  { value: 'plinko', path: 'demos/PlinkoDemo.js', name: '3D Plinko Cascade', html: 'plinko.html' },
  { value: 'roulette', path: 'demos/RouletteDemo.js', name: '3D Physics Roulette Wheel', html: 'roulette.html' },
  { value: 'pong', path: 'demos/PongDemo.js', name: 'Retro 3D Arcade Pong', html: 'pong.html' },
  { value: 'moba', path: 'demos/moba/MobaGame.js', name: 'MOBA Forest of Hollow Blood', html: 'moba.html' },
  { value: 'bingo', path: 'demos/BingoDemo.js', name: '3D Diamond Drum Bingo', html: 'bingo.html', selectable: false },
  { value: 'slot_machine', path: 'demos/SlotMachineDemo.js', name: '3D Casino Slot Machine', html: 'slot_machine.html', selectable: false },
  { value: 'matrix', path: 'src/core/EngineApp.js', name: 'Metallic-Roughness Matrix' },
  { value: 'studio', path: 'src/core/EngineApp.js', name: 'Trefoil Knot Studio' },
  { value: 'single', path: 'src/core/EngineApp.js', name: 'Single PBR Material Preview' },
  { value: 'glb_character', path: 'src/core/EngineApp.js', name: 'GLB Character & Collision', html: 'glb_character.html', selectable: false },
];

export const DEMO_SCENES = Object.freeze(
  DEMO_DEFINITIONS
    .filter(({ selectable = true }) => selectable)
    .map(({ value, name, path }) => ({ value, name, path, isDemoScene: true }))
);

export const DEMO_BUILD_TARGETS = Object.freeze(
  Object.fromEntries(
    DEMO_DEFINITIONS
      .filter(({ html }) => html)
      .map(({ value, html }) => [value, html])
  )
);

const extensionLoaders = {
  moba: async () => {
    const [
      { registerMobaHeroData },
      { registerMobaShop },
      { registerMobaAudio },
      { registerMobaEntities },
      { registerMobaCombat },
      { registerMobaRenderer },
      { registerMobaGame },
    ] = await Promise.all([
      import('./moba/MobaHeroData.js'),
      import('./moba/MobaShop.js'),
      import('./moba/MobaAudio.js'),
      import('./moba/MobaEntities.js'),
      import('./moba/MobaCombat.js'),
      import('./moba/MobaRenderer.js'),
      import('./moba/MobaGame.js'),
    ]);
    return [
      registerMobaHeroData,
      registerMobaShop,
      registerMobaAudio,
      registerMobaEntities,
      registerMobaCombat,
      registerMobaRenderer,
      registerMobaGame,
    ];
  },
  pong: async () => [(await import('./PongDemo.js')).registerPongDemo],
  roulette: async () => [(await import('./RouletteDemo.js')).registerRouletteDemo],
  plinko: async () => [(await import('./PlinkoDemo.js')).registerPlinkoDemo],
  sliding_puzzle: async () => [(await import('./SlidingPuzzleDemo.js')).registerSlidingPuzzleDemo],
  bingo: async () => [(await import('./BingoDemo.js')).registerBingoDemo],
  slot_machine: async () => [(await import('./SlotMachineDemo.js')).registerSlotMachineDemo],
};

const installerPromises = new Map();

/** Load a demo's code and return an instance-scoped installer. */
export async function loadDemoExtension(demoId) {
  const id = normalizeDemoId(demoId);
  const loader = extensionLoaders[id];
  if (!loader) return null;

  if (!installerPromises.has(id)) {
    installerPromises.set(id, loader());
  }

  const registerExtensions = await installerPromises.get(id);
  return (target) => {
    const cleanupHandlers = registerExtensions
      .map((registerExtension) => registerExtension(target))
      .filter((cleanup) => typeof cleanup === 'function');

    return () => {
      for (const cleanup of cleanupHandlers.reverse()) cleanup();
    };
  };
}
