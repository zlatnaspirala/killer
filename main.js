/**
 * Killer Engine — Pure Web JavaScript Entry Point
 * Dynamically registers only the active demo module on EngineApp before booting.
 */
import { EngineApp } from './src/core/EngineApp.js';
import {
  DEFAULT_DEMO_ID,
  normalizeDemoId,
  isMobaDemo,
  isPongDemo,
  isBingoDemo,
  isRouletteDemo,
  isPlinkoDemo,
  isSlidingPuzzleDemo,
  isSlotMachineDemo
} from './src/core/DemoRegistry.js';

async function loadActiveDemoExtension(demoId) {
  const activeId = normalizeDemoId(demoId || DEFAULT_DEMO_ID);

  if (isMobaDemo(activeId)) {
    const [
      { registerMobaHeroData },
      { registerMobaShop },
      { registerMobaAudio },
      { registerMobaEntities },
      { registerMobaCombat },
      { registerMobaRenderer },
      { registerMobaGame }
    ] = await Promise.all([
      import('./demos/moba/MobaHeroData.js'),
      import('./demos/moba/MobaShop.js'),
      import('./demos/moba/MobaAudio.js'),
      import('./demos/moba/MobaEntities.js'),
      import('./demos/moba/MobaCombat.js'),
      import('./demos/moba/MobaRenderer.js'),
      import('./demos/moba/MobaGame.js')
    ]);
    registerMobaHeroData(EngineApp);
    registerMobaShop(EngineApp);
    registerMobaAudio(EngineApp);
    registerMobaEntities(EngineApp);
    registerMobaCombat(EngineApp);
    registerMobaRenderer(EngineApp);
    registerMobaGame(EngineApp);
  } else if (isPongDemo(activeId)) {
    const { registerPongDemo } = await import('./demos/PongDemo.js');
    registerPongDemo(EngineApp);
  } else if (isBingoDemo(activeId)) {
    const { registerBingoDemo } = await import('./demos/BingoDemo.js');
    registerBingoDemo(EngineApp);
  } else if (isRouletteDemo(activeId)) {
    const { registerRouletteDemo } = await import('./demos/RouletteDemo.js');
    registerRouletteDemo(EngineApp);
  } else if (isPlinkoDemo(activeId)) {
    const { registerPlinkoDemo } = await import('./demos/PlinkoDemo.js');
    registerPlinkoDemo(EngineApp);
  } else if (isSlidingPuzzleDemo(activeId)) {
    const { registerSlidingPuzzleDemo } = await import('./demos/SlidingPuzzleDemo.js');
    registerSlidingPuzzleDemo(EngineApp);
  } else if (isSlotMachineDemo(activeId)) {
    const { registerSlotMachineDemo } = await import('./demos/SlotMachineDemo.js');
    registerSlotMachineDemo(EngineApp);
  }
}

export async function bootEngine() {
  if (window.app) return window.app;
  await loadActiveDemoExtension(DEFAULT_DEMO_ID);
  return new EngineApp();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => { bootEngine(); });
} else {
  bootEngine();
}
