/**
 * Killer Engine — Root Namespace & Modular Export Registry
 * Single Responsibility Engine entry providing the universal `killer` object.
 * All core references, math routines, loaders, systems, and demos are accessible
 * via `killer.some_reference`.
 */

export const killer = {};

// Math
import { Mat4, mat4_identity, mat4_fromTranslation, mat4_scale, mat3_normalFromMat4 } from './src/math/Mat4.js';

// Core Engine & Entities
import { EngineApp } from './src/core/EngineApp.js';
import { KillerEngine, Hero } from './src/core/KillerEngine.js';
import {
  ProceduralGeometryFactory,
  ProceduralForestLayoutEngine,
  globalForestLayoutEngine
} from './src/core/ProceduralGeometryFactory.js';
import { SacredGeometryFactory } from './src/core/SacredGeometryFactory.js';

// Demo Registry & Scene Predicates
import {
  DEFAULT_DEMO_ID,
  DEMO_SCENES,
  normalizeDemoId,
  isMobaDemo,
  isPongDemo,
  isBingoDemo,
  isRouletteDemo,
  isPlinkoDemo,
  isSlidingPuzzleDemo,
  isSlotMachineDemo,
  isFpsDemo,
  isCharacterDemo,
  isMatrixDemo,
  isTrefoilStudioDemo,
  isPbrPreviewDemo
} from './src/core/DemoRegistry.js';

// Networking
import { NetworkManager, globalNetworkManager } from './src/net/NetworkManager.js';

// Audio Synthesizers & Voice
import { RetroSoundSynth } from './src/audio/RetroSoundSynth.js';
import { WebSpeechAnnouncer, VOICE_PROFILES } from './src/audio/WebSpeechAnnouncer.js';

// Loaders & Systems
import { GLBLoaderExtension, registerGLBLoader } from './src/loaders/GLBLoader.js';
import { CollisionSystemExtension, registerCollisionSystem } from './src/systems/CollisionSystem.js';
import { FpsArenaExtension, registerFpsArenaSystem } from './src/systems/FpsArenaSystem.js';
import { GpuParticleSystemExtension, registerGpuParticleSystem } from './src/systems/GpuParticleSystem.js';

// UI Controllers
import { ShowroomUIExtension, registerShowroomUI } from './src/ui/ShowroomUI.js';
import { ConsoleTerminalUIExtension, registerConsoleTerminalUI } from './src/ui/ConsoleTerminalUI.js';
import { InputControllerExtension, registerInputController } from './src/ui/InputController.js';
import { WorkspaceUIExtension, registerWorkspaceUI } from './src/ui/WorkspaceUI.js';

// Geometry Primitives & Parsers
import {
  createTorus,
  createTrefoilKnot,
  createCube,
  createQuad,
  createPyramid,
  createIcosahedron,
  createSphere,
  createSkyDome,
  createRing,
  createDisk,
  createHorizontalCylinder
} from './src/geometry/Primitives.js';
import { parseOBJ } from './src/geometry/ObjParser.js';

// Maps & Catalogs
import { generateStairs } from './maps/utils.js';
import {
  MAP_DEFINITIONS,
  QUAKE_MAP_DEFINITIONS,
  getMap,
  getAllMapKeys,
  FILAMENT_MATERIALS_CATALOG,
  ELEMENTAL_ITEMS_CATALOG
} from './maps/index.js';

// Shaders
import { VS_COMMON, FS_PBR, FS_WIREFRAME, FS_NORMALS, FS_HOLOGRAM, FS_CHEAP_FPS } from './src/shaders/PbrShaders.js';
import { VS_SKY, FS_SKY } from './src/shaders/SkyShaders.js';
import { VS_BILLBOARD, FS_BILLBOARD } from './src/shaders/BillboardShaders.js';
import { VS_QUAD, FS_POSTPROCESS } from './src/shaders/PostProcessShaders.js';

// Demos
import { SlotMachineDemoExtension, registerSlotMachineDemo } from './demos/SlotMachineDemo.js';
import { SlidingPuzzleDemoExtension, registerSlidingPuzzleDemo } from './demos/SlidingPuzzleDemo.js';
import { PlinkoDemoExtension, registerPlinkoDemo } from './demos/PlinkoDemo.js';
import { RouletteDemoExtension, registerRouletteDemo } from './demos/RouletteDemo.js';
import { BingoDemoExtension, registerBingoDemo } from './demos/BingoDemo.js';
import { PongDemoExtension, registerPongDemo } from './demos/PongDemo.js';
import { MobaHeroDataExtension, registerMobaHeroData } from './demos/moba/MobaHeroData.js';
import { MobaShopExtension, registerMobaShop } from './demos/moba/MobaShop.js';
import { MobaAudioExtension, registerMobaAudio } from './demos/moba/MobaAudio.js';
import { MobaEntitiesExtension, registerMobaEntities } from './demos/moba/MobaEntities.js';
import { MobaCombatExtension, registerMobaCombat } from './demos/moba/MobaCombat.js';
import { MobaRendererExtension, registerMobaRenderer } from './demos/moba/MobaRenderer.js';
import { MobaGameExtension, registerMobaGame } from './demos/moba/MobaGame.js';

// Populate universal killer object using lazy getters to prevent Temporal Dead Zone (TDZ)
// issues during circular ES module dependency evaluation.
const killerProps = {
  // Math
  Mat4: () => Mat4,
  mat4_identity: () => mat4_identity,
  mat4_fromTranslation: () => mat4_fromTranslation,
  mat4_scale: () => mat4_scale,
  mat3_normalFromMat4: () => mat3_normalFromMat4,

  // Core & Engine
  EngineApp: () => EngineApp,
  KillerEngine: () => KillerEngine,
  Hero: () => Hero,
  ProceduralGeometryFactory: () => ProceduralGeometryFactory,
  ProceduralForestLayoutEngine: () => ProceduralForestLayoutEngine,
  globalForestLayoutEngine: () => globalForestLayoutEngine,
  SacredGeometryFactory: () => SacredGeometryFactory,

  // Demo Registry
  DEFAULT_DEMO_ID: () => DEFAULT_DEMO_ID,
  DEMO_SCENES: () => DEMO_SCENES,
  normalizeDemoId: () => normalizeDemoId,
  isMobaDemo: () => isMobaDemo,
  isPongDemo: () => isPongDemo,
  isBingoDemo: () => isBingoDemo,
  isRouletteDemo: () => isRouletteDemo,
  isPlinkoDemo: () => isPlinkoDemo,
  isSlidingPuzzleDemo: () => isSlidingPuzzleDemo,
  isSlotMachineDemo: () => isSlotMachineDemo,
  isFpsDemo: () => isFpsDemo,
  isCharacterDemo: () => isCharacterDemo,
  isMatrixDemo: () => isMatrixDemo,
  isTrefoilStudioDemo: () => isTrefoilStudioDemo,
  isPbrPreviewDemo: () => isPbrPreviewDemo,

  // Networking
  NetworkManager: () => NetworkManager,
  globalNetworkManager: () => globalNetworkManager,

  // Audio
  RetroSoundSynth: () => RetroSoundSynth,
  WebSpeechAnnouncer: () => WebSpeechAnnouncer,
  VOICE_PROFILES: () => VOICE_PROFILES,

  // Systems & Loaders
  GLBLoaderExtension: () => GLBLoaderExtension,
  registerGLBLoader: () => registerGLBLoader,
  CollisionSystemExtension: () => CollisionSystemExtension,
  registerCollisionSystem: () => registerCollisionSystem,
  FpsArenaExtension: () => FpsArenaExtension,
  registerFpsArenaSystem: () => registerFpsArenaSystem,
  GpuParticleSystemExtension: () => GpuParticleSystemExtension,
  registerGpuParticleSystem: () => registerGpuParticleSystem,

  // UI
  ShowroomUIExtension: () => ShowroomUIExtension,
  registerShowroomUI: () => registerShowroomUI,
  ConsoleTerminalUIExtension: () => ConsoleTerminalUIExtension,
  registerConsoleTerminalUI: () => registerConsoleTerminalUI,
  InputControllerExtension: () => InputControllerExtension,
  registerInputController: () => registerInputController,
  WorkspaceUIExtension: () => WorkspaceUIExtension,
  registerWorkspaceUI: () => registerWorkspaceUI,

  // Geometry
  createTorus: () => createTorus,
  createTrefoilKnot: () => createTrefoilKnot,
  createCube: () => createCube,
  createQuad: () => createQuad,
  createPyramid: () => createPyramid,
  createIcosahedron: () => createIcosahedron,
  createSphere: () => createSphere,
  createSkyDome: () => createSkyDome,
  createRing: () => createRing,
  createDisk: () => createDisk,
  createHorizontalCylinder: () => createHorizontalCylinder,
  parseOBJ: () => parseOBJ,

  // Maps & Materials
  generateStairs: () => generateStairs,
  MAP_DEFINITIONS: () => MAP_DEFINITIONS,
  QUAKE_MAP_DEFINITIONS: () => QUAKE_MAP_DEFINITIONS,
  getMap: () => getMap,
  getAllMapKeys: () => getAllMapKeys,
  FILAMENT_MATERIALS_CATALOG: () => FILAMENT_MATERIALS_CATALOG,
  ELEMENTAL_ITEMS_CATALOG: () => ELEMENTAL_ITEMS_CATALOG,

  // Shaders
  VS_COMMON: () => VS_COMMON,
  FS_PBR: () => FS_PBR,
  FS_WIREFRAME: () => FS_WIREFRAME,
  FS_NORMALS: () => FS_NORMALS,
  FS_HOLOGRAM: () => FS_HOLOGRAM,
  FS_CHEAP_FPS: () => FS_CHEAP_FPS,
  VS_SKY: () => VS_SKY,
  FS_SKY: () => FS_SKY,
  VS_BILLBOARD: () => VS_BILLBOARD,
  FS_BILLBOARD: () => FS_BILLBOARD,
  VS_QUAD: () => VS_QUAD,
  FS_POSTPROCESS: () => FS_POSTPROCESS,

  // Demos
  SlotMachineDemoExtension: () => SlotMachineDemoExtension,
  registerSlotMachineDemo: () => registerSlotMachineDemo,
  SlidingPuzzleDemoExtension: () => SlidingPuzzleDemoExtension,
  registerSlidingPuzzleDemo: () => registerSlidingPuzzleDemo,
  PlinkoDemoExtension: () => PlinkoDemoExtension,
  registerPlinkoDemo: () => registerPlinkoDemo,
  RouletteDemoExtension: () => RouletteDemoExtension,
  registerRouletteDemo: () => registerRouletteDemo,
  BingoDemoExtension: () => BingoDemoExtension,
  registerBingoDemo: () => registerBingoDemo,
  PongDemoExtension: () => PongDemoExtension,
  registerPongDemo: () => registerPongDemo,
  MobaHeroDataExtension: () => MobaHeroDataExtension,
  registerMobaHeroData: () => registerMobaHeroData,
  MobaShopExtension: () => MobaShopExtension,
  registerMobaShop: () => registerMobaShop,
  MobaAudioExtension: () => MobaAudioExtension,
  registerMobaAudio: () => registerMobaAudio,
  MobaEntitiesExtension: () => MobaEntitiesExtension,
  registerMobaEntities: () => registerMobaEntities,
  MobaCombatExtension: () => MobaCombatExtension,
  registerMobaCombat: () => registerMobaCombat,
  MobaRendererExtension: () => MobaRendererExtension,
  registerMobaRenderer: () => registerMobaRenderer,
  MobaGameExtension: () => MobaGameExtension,
  registerMobaGame: () => registerMobaGame
};

for (const [propName, getterFn] of Object.entries(killerProps)) {
  Object.defineProperty(killer, propName, {
    get: getterFn,
    enumerable: true,
    configurable: true
  });
}

// Provide browser window hook for developer console inspection
if (typeof window !== 'undefined') {
  window.killer = killer;
}

export default killer;
