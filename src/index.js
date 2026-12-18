/**
 * Killer Engine — the single public entry point of the engine core.
 *
 *   import { killer } from '<path-to>/src/index.js';
 *   class MyGame extends killer.Engine { ... }
 *
 * Everything outside src/ (apps, demos, tools) must go through this object and nothing else.
 * src/ itself never imports from outside src/.
 */

// Math
import { Mat4, mat4_identity, mat4_fromTranslation, mat4_scale, mat3_normalFromMat4 } from './math/Mat4.js';

// Core
import { Engine } from './core/Engine.js';
import { KillerEngine } from './core/KillerEngine.js';

// Loaders & systems (also pre-installed on Engine.prototype)
import { GLBLoaderExtension } from './loaders/GLBLoader.js';
import { CollisionSystemExtension } from './systems/CollisionSystem.js';
import { GpuParticleSystemExtension } from './systems/GpuParticleSystem.js';

// Networking
import { NetworkManager, globalNetworkManager } from './net/NetworkManager.js';
import { NetworkConfig } from './net/network.config.js';

// Geometry
import {
  createTorus, createTrefoilKnot, createCube, createQuad, createPyramid, createIcosahedron,
  createSphere, createSkyDome, createRing, createDisk, createHorizontalCylinder, createPrism
} from './geometry/Primitives.js';
import { parseOBJ } from './geometry/ObjParser.js';

// Shaders
import { VS_COMMON, FS_PBR, FS_WIREFRAME, FS_NORMALS, FS_HOLOGRAM, FS_CHEAP_FPS } from './shaders/PbrShaders.js';
import { VS_SKY, FS_SKY } from './shaders/SkyShaders.js';
import { VS_BILLBOARD, FS_BILLBOARD } from './shaders/BillboardShaders.js';
import { VS_QUAD, FS_POSTPROCESS } from './shaders/PostProcessShaders.js';

export const killer = Object.freeze({
  // Math
  Mat4, mat4_identity, mat4_fromTranslation, mat4_scale, mat3_normalFromMat4,

  // Core
  Engine, KillerEngine,
  GLBLoaderExtension, CollisionSystemExtension, GpuParticleSystemExtension,

  // Networking
  NetworkManager, globalNetworkManager, NetworkConfig,

  // Geometry
  createTorus, createTrefoilKnot, createCube, createQuad, createPyramid, createIcosahedron,
  createSphere, createSkyDome, createRing, createDisk, createHorizontalCylinder, createPrism,
  parseOBJ,

  // Shaders
  VS_COMMON, FS_PBR, FS_WIREFRAME, FS_NORMALS, FS_HOLOGRAM, FS_CHEAP_FPS,
  VS_SKY, FS_SKY, VS_BILLBOARD, FS_BILLBOARD, VS_QUAD, FS_POSTPROCESS
});
