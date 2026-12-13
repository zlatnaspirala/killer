/**
 * Pure Web JavaScript High-Performance 3D Graphics Pipeline & Application Controller
 * Enforces Single Responsibility Principle by composing modular subsystems, shaders,
 * geometry builders, audio synthesizers, UI controllers, and interactive 3D demos.
 */

import { FILAMENT_MATERIALS_CATALOG, generateStairs } from '../../maps/index.js';
import { ProceduralGeometryFactory, globalForestLayoutEngine } from './ProceduralGeometryFactory.js';
import { SacredGeometryFactory } from './SacredGeometryFactory.js';
import { KillerEngine } from './KillerEngine.js';
import {
  DEFAULT_DEMO_ID,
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
} from './DemoRegistry.js';

import { Mat4 } from '../math/Mat4.js';
import { VS_COMMON, FS_PBR, FS_WIREFRAME, FS_NORMALS, FS_HOLOGRAM, FS_CHEAP_FPS } from '../shaders/PbrShaders.js';
import { VS_BILLBOARD, FS_BILLBOARD } from '../shaders/BillboardShaders.js';
import { VS_SKY, FS_SKY } from '../shaders/SkyShaders.js';
import { VS_QUAD, FS_POSTPROCESS } from '../shaders/PostProcessShaders.js';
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
  createDisk
} from '../geometry/Primitives.js';
import { parseOBJ } from '../geometry/ObjParser.js';
import { RetroSoundSynth } from '../audio/RetroSoundSynth.js';
import { WebSpeechAnnouncer } from '../audio/WebSpeechAnnouncer.js';

import { registerGLBLoader } from '../loaders/GLBLoader.js';
import { registerCollisionSystem } from '../systems/CollisionSystem.js';
import { registerFpsArenaSystem } from '../systems/FpsArenaSystem.js';
import { registerGpuParticleSystem } from '../systems/GpuParticleSystem.js';
import { registerShowroomUI } from '../ui/ShowroomUI.js';
import { registerConsoleTerminalUI } from '../ui/ConsoleTerminalUI.js';
import { registerInputController } from '../ui/InputController.js';
import { registerWorkspaceUI } from '../ui/WorkspaceUI.js';

export class EngineApp {
  constructor() {
    this.running = true;
    window.app = this;
    window.startFpsMatch = () => this.startFpsMatch();
    window.hideFpsStartupMenu = () => this.hideFpsStartupMenu();
    window.showFpsStartupMenu = () => this.showFpsStartupMenu();
    window.fireWeaponProjectile = () => this.fireWeaponProjectile();
    window.toggleSkyFX = (mode) => this.toggleSkyFX(mode);

    this.skyPulseTimer = 0.0;
    this.fpsFireOption = 'both'; // 'both' | 'dblclick' | 'click' | 'keys_only'
    this.fpsFireBtnMode = 'auto'; // 'auto' | 'always' | 'hidden'
    this.lastFpsTapTime = 0;
    this.lastFpsFireTime = 0;
    this.fpsAutoFireInterval = null;

    this.canvas = document.getElementById('engine-canvas');
    this.offscreenCanvas = null;

    if (this.canvas) {
      try {
        this.gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false });
      } catch (e) {
        console.warn("Failed to initialize WebGL2 context:", e);
      }
    }

    if (!this.gl) {
      console.error("WebGL2 / OpenGL ES 3.0 is not supported on this browser.");
      return;
    }

    // Set default global debug flag
    window.DEBUG_RENDER_DATA = false;

    // Detect platform tier & initialize Killer Engine LOD policy
    const detectedTier = KillerEngine.detectPlatformTier();
    const initialLODPolicy = detectedTier === 'mobile'
      ? KillerEngine.LODPolicy.MOBILE_MAX_OPTIMISATION
      : KillerEngine.LODPolicy.DESKTOP_FORCE_QUALITY;

    this.state = {
      DEBUG_RENDER_DATA: false,
      lodPolicy: initialLODPolicy,
      lodTier: detectedTier,
      demoScene: DEFAULT_DEMO_ID,
      activeMesh: 0,
      activeShader: 4, // Default to Mobile Cheap Material for MOBA
      fpsCheapMaterial: true,
      fpsSkyFX: 'crazy',
      roughness: 0.25,
      metallic: 0.15,
      speed: 0.8,
      autoRotate: false,
      depthTest: true,
      cullFace: true,
      baseColor: [0.28, 0.12, 0.06],
      physicsEngine: 'ammo',
      materialOverrides: {},

      // Showroom state
      showroomLayout: 'circular',
      showroomMesh: 0,
      showroomTurntable: true,
      showroomSpeed: 0.75,
      showroomFocusedMatKey: 'wood',

      // Camera & Input state
      cameraMode: 0, // 0: Orbit, 1: FP Drag Look, 2: Free-Fly, 3: FPS Shooter
      invertMouseX: true,
      invertMouseY: false,
      camYaw: 0.0,
      camPitch: 0.88,
      camRadius: 7.2,
      camPos: new Float32Array([0.0, 4.5, 5.5]),
      camTarget: new Float32Array([0.0, 0.15, 0.0]),
      camFront: new Float32Array([0.0, 0.0, -1.0]),
      camRight: new Float32Array([1.0, 0.0, 0.0]),
      moveSpeed: 6.5,

      // First-Person Kinematic Jumping & Gravity State
      fpsVelocityY: 0.0,
      fpsIsGrounded: true,

      // Input bitmasks & drag tracking
      isDragging: false,
      mouseButton: 0,
      lastMouseX: 0,
      lastMouseY: 0,
      keys: {
        w: false, a: false, s: false, d: false,
        q: false, e: false, space: false, shift: false
      }
    };

    // Damage System & DAMAGE Group Actors
    this.damageActors = [
      {
        id: 101,
        name: "Target_Drone_Alpha",
        damageGroup: "Enemies",
        type: "Airborne Drone Target",
        pos: [0.0, 2.8, -10.0],
        scale: [0.7, 0.7, 0.7],
        color: [0.95, 0.25, 0.35],
        radius: 0.7,
        health: 100.0,
        maxHealth: 100.0,
        alive: true,
        respawnTimer: 0.0,
        respawnDelay: 3.5,
        hitFlashTimer: 0.0,
        collider: "Sphere (r=0.7m)",
        layer: "Layer_Damageable"
      },
      {
        id: 102,
        name: "Target_Monolith_Beta",
        damageGroup: "Destructibles",
        type: "Fortified Monolith Turret",
        pos: [-5.0, 1.6, -9.0],
        scale: [1.2, 2.2, 1.2],
        color: [0.95, 0.55, 0.15],
        radius: 1.1,
        health: 150.0,
        maxHealth: 150.0,
        alive: true,
        respawnTimer: 0.0,
        respawnDelay: 4.0,
        hitFlashTimer: 0.0,
        collider: "AABB Box (1.2x2.2x1.2m)",
        layer: "Layer_Damageable"
      },
      {
        id: 103,
        name: "Target_Sphere_Gamma",
        damageGroup: "Targets",
        type: "Kinetic Energy Core",
        pos: [5.0, 2.0, -9.0],
        scale: [0.9, 0.9, 0.9],
        color: [0.85, 0.30, 0.95],
        radius: 0.8,
        health: 80.0,
        maxHealth: 80.0,
        alive: true,
        respawnTimer: 0.0,
        respawnDelay: 3.0,
        hitFlashTimer: 0.0,
        collider: "Sphere (r=0.8m)",
        layer: "Layer_Damageable"
      },
      {
        id: 104,
        name: "Explosive_Crate_Delta",
        damageGroup: "Destructibles",
        type: "Volatile Munitions Crate",
        pos: [0.0, 0.8, 6.0],
        scale: [1.0, 1.0, 1.0],
        color: [0.95, 0.85, 0.15],
        radius: 0.7,
        health: 50.0,
        maxHealth: 50.0,
        alive: true,
        respawnTimer: 0.0,
        respawnDelay: 3.0,
        hitFlashTimer: 0.0,
        collider: "AABB Box (1.0x1.0x1.0m)",
        layer: "Layer_Damageable"
      }
    ];

    // Projectile Pool (64 fixed size pool, zero allocation during combat)
    this.projectilePool = [];
    for (let i = 0; i < 64; i++) {
      this.projectilePool.push({
        id: i + 1,
        active: false,
        pos: [0, 0, 0],
        prevPos: [0, 0, 0],
        velocity: [0, 0, 0],
        speed: 50.0,
        damage: 25.0,
        lifetime: 3.0,
        age: 0.0,
        radius: 0.18,
        color: [0.06, 0.85, 0.95]
      });
    }

    // Blood Spray Particles Pool (256 fixed size pool)
    this.bloodParticlePool = [];
    for (let i = 0; i < 256; i++) {
      this.bloodParticlePool.push({
        active: false,
        pos: [0, 0, 0],
        velocity: [0, 0, 0],
        color: [0.65, 0.02, 0.04],
        size: 0.1,
        lifetime: 0.6,
        age: 0.0
      });
    }

    // Active Weapon Configuration
    this.weaponConfig = {
      type: 'plasma',
      name: 'High-Yield Plasma Bolt',
      damage: 25.0,
      speed: 50.0,
      lifetime: 3.0,
      color: [0.06, 0.85, 0.95]
    };

    // First-Person Weapon Viewmodel Animation State
    this.weaponState = {
      bobTimer: 0.0,
      recoil: 0.0,
      muzzleFlash: 0.0
    };

    this.isMatchActive = false;

    // Initialize Active 3D AI Combat Bots & Bot Projectiles Pool
    this.init3DBots();

    this.damageEvents = [];
    this.totalDamageDealt = 0;

    // Web Audio Synthesizer
    this.synth = new RetroSoundSynth();
    this.masterMusicVolume = 0.45;

    // Cross-Platform Web Speech Voice Announcer Subsystem
    this.speechAnnouncer = new WebSpeechAnnouncer(this);
    this.announcedMatchStart = false;

    // Map & Items Systems State
    this.currentMapId = 'q3dm17';
    this.activeCategoryFilter = 'all';

    // Player Status & Inventory State
    this.playerHealth = 100.0;
    this.playerMaxHealth = 100.0;
    this.playerArmor = 50.0;
    this.playerMaxArmor = 100.0;
    this.playerArmorType = 'green';
    this.playerAmmo = {
      plasma: 100,
      slugs: 60,
      rockets: 20,
      railgun: 15
    };
    this.activePowerups = {
      quad: { active: false, timer: 0.0, maxTime: 30.0 },
      haste: { active: false, timer: 0.0, maxTime: 25.0 },
      regen: { active: false, timer: 0.0, maxTime: 30.0 }
    };

    this.spawnPoints = [];
    this.itemPickups = [];

    // Scene Entity Hierarchy
    this.sceneEntities = [
      { id: 0, name: "Player_Character", type: "Kinematic Character", materialKey: "metal", pos: [0.0, 0.0, 2.0], scale: [1.6, 1.8, 1.6], roughness: 0.30, metallic: 0.85, color: [0.15, 0.40, 0.95], collider: "Swept Capsule (r=0.55m, h=1.8m)", layer: "Layer_Player", trigger: false, badge: "Kinematic", contact: false },
      { id: 1, name: "Ground_Floor", type: "Static Environment", materialKey: "rock", pos: [0.0, -0.5, 0.0], scale: [36.0, 0.5, 36.0], roughness: 0.88, metallic: 0.0, color: [0.32, 0.32, 0.35], collider: "AABB Box (36x0.5x36m)", layer: "Layer_Ground", trigger: false, badge: "Static AABB", contact: true },
      { id: 2, name: "Pillar_North", type: "Monolith Obstacle", materialKey: "wood", pos: [0.0, 2.5, -12.0], scale: [1.6, 5.0, 1.6], roughness: 0.48, metallic: 0.0, color: [0.38, 0.22, 0.12], collider: "AABB Box (1.6x5x1.6m)", layer: "Layer_Obstacle", trigger: false, badge: "Static AABB", contact: false },
      { id: 3, name: "Pillar_West", type: "Monolith Obstacle", materialKey: "rust", pos: [-10.0, 2.0, 0.0], scale: [1.8, 4.0, 1.8], roughness: 0.82, metallic: 0.35, color: [0.65, 0.28, 0.16], collider: "AABB Box (1.8x4x1.8m)", layer: "Layer_Obstacle", trigger: false, badge: "Static AABB", contact: false },
      { id: 4, name: "Pillar_East", type: "Monolith Obstacle", materialKey: "marble", pos: [10.0, 2.0, 0.0], scale: [1.8, 4.0, 1.8], roughness: 0.28, metallic: 0.0, color: [0.92, 0.92, 0.94], collider: "AABB Box (1.8x4x1.8m)", layer: "Layer_Obstacle", trigger: false, badge: "Static AABB", contact: false },
      { id: 5, name: "Platform_High", type: "Jump Platform Floor", materialKey: "metal", pos: [0.0, 1.8, 10.0], scale: [6.0, 0.4, 6.0], roughness: 0.24, metallic: 0.96, color: [0.72, 0.76, 0.82], collider: "AABB Box (6x0.4x6m)", layer: "Layer_Obstacle", trigger: false, badge: "Platform Floor", contact: false },
      { id: 6, name: "Platform_Catwalk_West", type: "Upper Catwalk", materialKey: "metal", pos: [-7.0, 1.8, 10.0], scale: [8.0, 0.4, 3.5], roughness: 0.25, metallic: 0.90, color: [0.65, 0.70, 0.78], collider: "AABB Box (8x0.4x3.5m)", layer: "Layer_Obstacle", trigger: false, badge: "Catwalk", contact: false },
      ...generateStairs(50, "West_Wall_Stairs", -11.0, 3.0, 10.0, 0.0, 1.8, 8, 3.5, [0.55, 0.58, 0.65]),
      { id: 20, name: "Sphere_Boulder_1", type: "Physical Prop", materialKey: "magma", pos: [-5.5, 1.2, -6.0], scale: [1.2, 1.2, 1.2], roughness: 0.65, metallic: 0.0, color: [0.85, 0.25, 0.05], collider: "Sphere (r=1.2m)", layer: "Layer_Obstacle", trigger: false, badge: "Static Sphere", contact: false },
      { id: 21, name: "Sphere_Boulder_2", type: "Physical Prop", materialKey: "car_paint", pos: [5.5, 1.2, -6.0], scale: [1.2, 1.2, 1.2], roughness: 0.20, metallic: 0.85, color: [0.85, 0.15, 0.20], collider: "Sphere (r=1.2m)", layer: "Layer_Obstacle", trigger: false, badge: "Static Sphere", contact: false },
      { id: 22, name: "Gem_Trigger_North", type: "Trigger Collectible", materialKey: "hologram", pos: [0.0, 1.5, -12.0], scale: [0.6, 0.6, 0.6], roughness: 0.10, metallic: 0.0, color: [0.10, 0.90, 0.85], collider: "AABB Trigger (0.6x0.6x0.6m)", layer: "Layer_Trigger", trigger: true, badge: "Trigger Gem", contact: false },
      { id: 23, name: "Gem_Trigger_Platform", type: "Trigger Collectible", materialKey: "neon", pos: [0.0, 2.6, 10.0], scale: [0.6, 0.6, 0.6], roughness: 0.05, metallic: 0.0, color: [0.95, 0.20, 0.80], collider: "AABB Trigger (0.6x0.6x0.6m)", layer: "Layer_Trigger", trigger: true, badge: "Trigger Gem", contact: false }
    ];

    // Player Controller Locomotion & Physics Simulation State
    this.playerController = {
      pos: [0.0, 0.0, 2.0],
      prevPos: [0.0, 0.0, 2.0],
      velocity: [0.0, 0.0, 0.0],
      yaw: 0.0,
      pitch: 0.0,
      isGrounded: true,
      state: 'IDLE',
      activeAnim: 'Idle',
      animTime: 0.0,
      coyoteTimer: 0.15,
      groundNormal: [0.0, 1.0, 0.0],
      walkSpeed: 5.5,
      sprintSpeed: 11.0,
      jumpForce: 8.5,
      gravity: -22.0,
      characterRadius: 0.80,
      characterHeight: 1.8,
      cameraViewMode: 'third-person',
      camDistance: 5.0,
      camPitch: 0.25,
      camYaw: 0.0,
      debugColliders: true
    };
    this.selectedEntityIndex = 0;

    // Reusable buffers (ZERO heap allocations per frame)
    this.modelMatrix = Mat4.create();
    this.instanceMatrix = Mat4.create();
    this.viewMatrix = Mat4.create();
    this.projMatrix = Mat4.create();
    this.viewProjMatrix = Mat4.create();
    this.normalMatrix = new Float32Array(9);
    this.upVec = new Float32Array([0, 1, 0]);
    this.gridColor = new Float32Array([0.92, 0.93, 0.96]);

    // Pre-allocated lighting and ray vectors
    this._pointLightsList = [];
    this._spotLightsList = [];
    this._spotNormDir = new Float32Array(3);
    this._sunWorld = new Float32Array(4);
    this._sunClip = new Float32Array(4);
    this._cUp = new Float32Array(3);
    this._cU = this._cUp;
    this._gunAnchor = new Float32Array(3);
    this._pEye = new Float32Array(3);
    this._pFeet = new Float32Array(3);
    this._botEye = new Float32Array(3);
    this._botDir = new Float32Array(3);
    this._hitPos = [0, 0, 0];
    this._hitNorm = [0, 1, 0];
    this._netPos = [0, 0, 0];
    this._netRot = [0, 0, 0];
    this._colResult = { isGrounded: false };
    this._renderLoopBound = this.renderLoop.bind(this);
    this.containerEl = null;

    this.lastTime = performance.now();
    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();

    this.cmdHistory = [];
    this.cmdHistoryIndex = -1;
    this.isExecutingCmd = false;

    this.rawMeshes = [];
    this.initTextures();
    this.initPipeline();
    this.initMeshes();
    this.initUI();
    this.bindEvents();
    this.initBackendInterconnection();
    this.initMobileJoystick();
    this.preventBrowserZoom();
    this.initProjectWorkspace();
    this.initShowroomUI();
    this.initNetworkSystem();
    this.initFpsStartupMenu();

    if (this.speechAnnouncer && this.state.demoScene) {
      this.speechAnnouncer.adaptForDemo(this.state.demoScene);
    }
    this.applyDemoInitialConfig(this.state.demoScene);

    this.log("Pure Web JavaScript 3D Engine (WebGL2 / WebGPU) SRP pipeline initialized.", "success");
    this.log("First-Person & Orbit Camera bitmask input listeners ACTIVE.", "success");
    this.log("Mobile virtual joystick & touch controller pipeline ACTIVE.", "success");

    this.initWebGpuBackend();
    requestAnimationFrame(this._renderLoopBound);
  }

  applyDemoInitialConfig(demoId) {
    const newDemo = normalizeDemoId(demoId || this.state.demoScene);
    this.state.demoScene = newDemo;
    const camSelect = document.getElementById('camera-mode-select');
    const isMobile = typeof this.isMobileDevice === 'function' ? this.isMobileDevice() : false;

    if (isFpsDemo(newDemo)) {
      this.state.cameraMode = 3;
      if (camSelect) camSelect.value = "3";
      this.state.camPos[0] = 0.0;
      this.state.camPos[1] = 1.7;
      this.state.camPos[2] = 5.0;
      this.state.camYaw = 0.0;
      this.state.camPitch = 0.0;
      if (typeof this.initFpsStartupMenu === 'function') this.initFpsStartupMenu();
      if (typeof this.sync3DBotsFromLobby === 'function') this.sync3DBotsFromLobby();
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      if (typeof this.showFpsStartupMenu === 'function') this.showFpsStartupMenu();
      this.log("Loaded Demo 02: First-Person Shooter & Damage System", "info");
    } else if (isMatrixDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 9.5;
      this.state.camPitch = 0.15;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0; this.state.camTarget[1] = 0; this.state.camTarget[2] = 0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded PBR 5x5 Metallic vs Roughness Matrix", "info");
    } else if (isTrefoilStudioDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.activeMesh = 3;
      this.state.camRadius = 5.0;
      this.state.camPitch = 0.3;
      this.state.roughness = 0.15;
      this.state.metallic = 0.95;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Trefoil Knot Multi-Light Studio", "info");
    } else if (isPbrPreviewDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 4.5;
      this.state.camTarget[0] = 0; this.state.camTarget[1] = 0; this.state.camTarget[2] = 0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Single Object PBR Material Inspector", "info");
    } else if (isCharacterDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 5.5;
      this.state.camPitch = 0.25;
      if (this.playerController && this.playerController.pos) {
        this.state.camTarget[0] = this.playerController.pos[0];
        this.state.camTarget[1] = this.playerController.pos[1] + 1.0;
        this.state.camTarget[2] = this.playerController.pos[2];
      }
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 01: GLB Character, Collision & Player Controller", "info");
    } else if (isSlotMachineDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 5.2;
      this.state.camPitch = 0.15;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 0.2;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 03: 3D Casino Slot Machine & Gold Coins Showcase", "info");
      if (typeof this.initSlotMachineDemo === 'function') this.initSlotMachineDemo();
    } else if (isSlidingPuzzleDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 4.2;
      this.state.camPitch = 0.0;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 1.3;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 04: Dynamic 3D Sliding Puzzle & UV Splitter", "info");
      if (typeof this.initSlidingPuzzleDemo === 'function') this.initSlidingPuzzleDemo();
    } else if (isPlinkoDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = isMobile ? 5.2 : 4.6;
      this.state.camPitch = isMobile ? 0.08 : 0.1;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 1.35;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 05: 3D Plinko Cascade Showcase & Physics Engine", "info");
      if (typeof this.initPlinkoDemo === 'function') this.initPlinkoDemo();
    } else if (isRouletteDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = isMobile ? 6.4 : 5.4;
      this.state.camPitch = 0.76;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.15;
      this.state.camTarget[1] = 0.0;
      this.state.camTarget[2] = 0.05;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 06: 3D Physics-Engine Roulette Wheel Showcase", "info");
      if (typeof this.initRouletteDemo === 'function') this.initRouletteDemo();
    } else if (isBingoDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = isMobile ? 6.8 : 5.2;
      this.state.camPitch = 0.32;
      this.state.camYaw = 0.22;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 1.15;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 07: 3D Real-Physics Bingo & Diamond Drum Showcase", "info");
      if (typeof this.initBingoDemo === 'function') this.initBingoDemo();
    } else if (isMobaDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = 16.0;
      this.state.camPitch = 1.05;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 0.0;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.setShaderProgram(4);
      this.log("Loaded Demo 09: MOBA Forest of Hollow Blood", "info");
      if (typeof this.initMobaDemo === 'function') this.initMobaDemo();
    } else if (isPongDemo(newDemo)) {
      this.state.cameraMode = 0;
      if (camSelect) camSelect.value = "0";
      this.state.camRadius = isMobile ? 8.4 : 7.2;
      this.state.camPitch = 0.88;
      this.state.camYaw = 0.0;
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = 0.15;
      this.state.camTarget[2] = 0.0;
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      this.log("Loaded Demo 08: Retro 3D Arcade Pong Showcase", "info");
      if (typeof this.initPongDemo === 'function') this.initPongDemo();
    } else {
      this.log(`Loaded Demo: ${this.state.demoScene}`, "info");
    }
  }

  parseOBJ(objText) {
    return parseOBJ(objText);
  }

  async initWebGpuBackend() {
    this.webgpu = {
      supported: false,
      adapter: null,
      device: null,
      info: null
    };

    if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (adapter) {
          const device = await adapter.requestDevice();
          let adapterInfo = null;
          try {
            adapterInfo = adapter.info || (await adapter.requestAdapterInfo?.()) || null;
          } catch (e) {
            adapterInfo = null;
          }

          this.webgpu.supported = true;
          this.webgpu.adapter = adapter;
          this.webgpu.device = device;
          this.webgpu.info = adapterInfo;
          this.graphicsBackend = 'webgpu';
          window.webgpu = this.webgpu;

          const gpuDesc = (adapterInfo && (adapterInfo.description || adapterInfo.architecture || adapterInfo.vendor)) || 'Hardware GPU';
          this.log(`WebGPU Hardware Backend active: ${gpuDesc}`, "success");
          this.updateBackendDisplay('WebGPU + WebGL2');
          return;
        }
      } catch (err) {
        console.warn('[WebGPU] Hardware init note, falling back to WebGL2:', err);
      }
    }

    this.graphicsBackend = 'webgl2';
    this.log("WebGL2 / GLES3.0 JS pipeline active (WebGPU not enabled on this environment).", "info");
    this.updateBackendDisplay('WebGL2 / GLES3 (JS)');
  }

  updateBackendDisplay(backendName) {
    const hudPipeline = document.getElementById('hud-pipeline');
    if (hudPipeline) {
      hudPipeline.textContent = backendName;
      if (backendName.includes('WebGPU')) {
        hudPipeline.style.color = '#38bdf8';
        hudPipeline.style.textShadow = '0 0 8px rgba(56, 189, 248, 0.6)';
      }
    }
    const enginePerfDesc = document.getElementById('engine-perf-desc');
    if (enginePerfDesc) {
      enginePerfDesc.textContent = backendName.includes('WebGPU')
        ? 'Real-time frames rendered by the pure JavaScript WebGPU / WebGL2 engine.'
        : 'Real-time frames rendered by the pure JavaScript WebGL2 / GLES3 engine.';
    }
  }

  compileShader(type, src) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  initTextures() {
    const gl = this.gl;
    if (!gl) return;
    this.textureCatalog = {};

    const texturesToLoad = {
      metal1: '/assets/textures/metal/metal1.webp',
      metal2: '/assets/textures/metal/metal2.webp',
      rust: '/assets/textures/rust.jpg',
      wood: '/assets/textures/wal1.webp',
      tex01: '/assets/textures/tex01.webp',
      tex02: '/assets/textures/tex02.webp',
      whiteMetal: '/assets/textures/white-metal.png',
      whiteMetal2: '/assets/textures/white-metal2.webp',
      matrix1: '/assets/textures/matrix1.webp',
      red1: '/assets/textures/red1.webp',
      xrp: '/assets/textures/xrp.webp',
      star1: '/assets/textures/star1.png',
      starFantazy: '/assets/textures/star-fantazy.png',
      pushBtn: '/assets/textures/pushBtn.webp',
      darkRock: '/assets/textures/dark-rock.webp',
      floor1: '/assets/textures/floor1.webp',
      gold2: '/assets/textures/gold-2.webp',
      sky1: '/assets/images/env-maps/sky1.webp',
      slotReel: '/assets/textures/slot/reel1-lod0.webp'
    };

    Object.keys(texturesToLoad).forEach(key => {
      const url = texturesToLoad[key];
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([120, 120, 120, 255]));

      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      };
      img.onerror = () => {
        console.warn(`[Texture] Failed to load ${url}`);
      };
      img.src = url;
      this.textureCatalog[key] = tex;
    });

    const make1x1 = (rgba) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      return tex;
    };

    this.dummyTextures = {
      white: make1x1([255, 255, 255, 255]),
      normal: make1x1([128, 128, 255, 255]),
      pbr: make1x1([255, 0, 255, 255]),
      black: make1x1([0, 0, 0, 255])
    };
  }

  createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      console.error("[WebGL] Failed to compile shaders for program:", { vs: !!vs, fs: !!fs });
      return null;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return null;
    }
    return {
      prog,
      uModel: gl.getUniformLocation(prog, "u_model"),
      uViewProj: gl.getUniformLocation(prog, "u_viewProj"),
      uNormalMatrix: gl.getUniformLocation(prog, "u_normalMatrix"),
      uCamPos: gl.getUniformLocation(prog, "u_camPos"),
      uBaseColor: gl.getUniformLocation(prog, "u_baseColor"),
      uRoughness: gl.getUniformLocation(prog, "u_roughness"),
      uMetallic: gl.getUniformLocation(prog, "u_metallic"),
      uTime: gl.getUniformLocation(prog, "u_time"),
      uAlpha: gl.getUniformLocation(prog, "u_alpha"),
      uMatType: gl.getUniformLocation(prog, "u_matType"),
      uNoiseScale: gl.getUniformLocation(prog, "u_noiseScale"),
      uClearCoat: gl.getUniformLocation(prog, "u_clearCoat"),
      uAnisotropy: gl.getUniformLocation(prog, "u_anisotropy"),
      uBumpStrength: gl.getUniformLocation(prog, "u_bumpStrength"),
      uUseTexMaps: gl.getUniformLocation(prog, "u_useTexMaps") || gl.getUniformLocation(prog, "uUseTexMaps"),
      uUvScale: gl.getUniformLocation(prog, "u_uvScale") || gl.getUniformLocation(prog, "uUvScale"),
      uUvOffset: gl.getUniformLocation(prog, "u_uvOffset") || gl.getUniformLocation(prog, "uUvOffset"),
      uAlbedoMap: gl.getUniformLocation(prog, "u_albedoMap") || gl.getUniformLocation(prog, "uAlbedoMap"),
      uNormalMap: gl.getUniformLocation(prog, "u_normalMap") || gl.getUniformLocation(prog, "uNormalMap"),
      uPbrMap: gl.getUniformLocation(prog, "u_pbrMap") || gl.getUniformLocation(prog, "uPbrMap"),
      uEmissiveMap: gl.getUniformLocation(prog, "u_emissiveMap") || gl.getUniformLocation(prog, "uEmissiveMap"),
      uLightDir: gl.getUniformLocation(prog, "u_lightDir"),
      uLightColor: gl.getUniformLocation(prog, "u_lightColor"),
      uFillLightDir: gl.getUniformLocation(prog, "u_fillLightDir"),
      uFillLightColor: gl.getUniformLocation(prog, "u_fillLightColor"),
      uNumPointLights: gl.getUniformLocation(prog, "u_numPointLights"),
      uNumSpotLights: gl.getUniformLocation(prog, "u_numSpotLights"),
      pointLights: Array.from({ length: 6 }, (_, i) => ({
        pos: gl.getUniformLocation(prog, `u_pointLights[${i}].pos`),
        color: gl.getUniformLocation(prog, `u_pointLights[${i}].color`),
        intensity: gl.getUniformLocation(prog, `u_pointLights[${i}].intensity`),
        radius: gl.getUniformLocation(prog, `u_pointLights[${i}].radius`)
      })),
      spotLights: Array.from({ length: 4 }, (_, i) => ({
        pos: gl.getUniformLocation(prog, `u_spotLights[${i}].pos`),
        dir: gl.getUniformLocation(prog, `u_spotLights[${i}].dir`),
        color: gl.getUniformLocation(prog, `u_spotLights[${i}].color`),
        intensity: gl.getUniformLocation(prog, `u_spotLights[${i}].intensity`),
        cutoff: gl.getUniformLocation(prog, `u_spotLights[${i}].cutoff`),
        outerCutoff: gl.getUniformLocation(prog, `u_spotLights[${i}].outerCutoff`)
      }))
    };
  }

  bindMaterialTextures(progInfo, texObj = null, normalObj = null, pbrObj = null, emissiveObj = null) {
    const gl = this.gl;
    if (!gl || !this.dummyTextures) return;

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texObj || this.dummyTextures.white);
    if (progInfo.uAlbedoMap) gl.uniform1i(progInfo.uAlbedoMap, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, normalObj || this.dummyTextures.normal);
    if (progInfo.uNormalMap) gl.uniform1i(progInfo.uNormalMap, 3);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, pbrObj || this.dummyTextures.pbr);
    if (progInfo.uPbrMap) gl.uniform1i(progInfo.uPbrMap, 4);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, emissiveObj || this.dummyTextures.black);
    if (progInfo.uEmissiveMap) gl.uniform1i(progInfo.uEmissiveMap, 5);

    if (progInfo.uUseTexMaps) {
      gl.uniform1i(progInfo.uUseTexMaps, texObj ? 1 : 0);
    }
  }

  initPipeline() {
    const gl = this.gl;
    this.programs = [
      this.createProgram(VS_COMMON, FS_PBR),
      this.createProgram(VS_COMMON, FS_WIREFRAME),
      this.createProgram(VS_COMMON, FS_NORMALS),
      this.createProgram(VS_COMMON, FS_HOLOGRAM),
      this.createProgram(VS_COMMON, FS_CHEAP_FPS)
    ];

    const vsB = this.compileShader(gl.VERTEX_SHADER, VS_BILLBOARD);
    const fsB = this.compileShader(gl.FRAGMENT_SHADER, FS_BILLBOARD);
    if (vsB && fsB) {
      const progB = gl.createProgram();
      gl.attachShader(progB, vsB);
      gl.attachShader(progB, fsB);
      gl.linkProgram(progB);
      this.billboardProg = {
        prog: progB,
        uModel: gl.getUniformLocation(progB, "u_model"),
        uViewProj: gl.getUniformLocation(progB, "u_viewProj"),
        uTextTexture: gl.getUniformLocation(progB, "u_textTexture")
      };
    }

    const vsSky = this.compileShader(gl.VERTEX_SHADER, VS_SKY);
    const fsSky = this.compileShader(gl.FRAGMENT_SHADER, FS_SKY);
    if (vsSky && fsSky) {
      const progSky = gl.createProgram();
      gl.attachShader(progSky, vsSky);
      gl.attachShader(progSky, fsSky);
      gl.linkProgram(progSky);
      this.skyProg = {
        prog: progSky,
        uModel: gl.getUniformLocation(progSky, "u_model"),
        uViewProj: gl.getUniformLocation(progSky, "u_viewProj"),
        uCamPos: gl.getUniformLocation(progSky, "u_camPos"),
        uTime: gl.getUniformLocation(progSky, "u_time"),
        uSkyPulse: gl.getUniformLocation(progSky, "u_skyPulse"),
        uSkyMode: gl.getUniformLocation(progSky, "u_skyMode"),
        uSkyTex: gl.getUniformLocation(progSky, "u_skyTex")
      };
    }

    const vsActSrc = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 2) in vec2 a_uv;
uniform mat4 u_model;
uniform mat4 u_viewProj;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_viewProj * u_model * vec4(a_position, 1.0);
}
`;
    const fsActSrc = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec3 u_color;
uniform float u_alpha;
uniform float u_borderWidth;
uniform vec3 u_borderColor;
out vec4 fragColor;
void main() {
  float d = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));
  if (u_borderWidth > 0.0001 && d < u_borderWidth) {
    fragColor = vec4(u_borderColor, min(1.0, u_alpha * 2.2 + 0.35));
  } else {
    fragColor = vec4(u_color, u_alpha);
  }
}
`;
    const vsAct = this.compileShader(gl.VERTEX_SHADER, vsActSrc);
    const fsAct = this.compileShader(gl.FRAGMENT_SHADER, fsActSrc);
    if (vsAct && fsAct) {
      const progAct = gl.createProgram();
      gl.attachShader(progAct, vsAct);
      gl.attachShader(progAct, fsAct);
      gl.linkProgram(progAct);
      this.rouletteActorProg = {
        prog: progAct,
        uModel: gl.getUniformLocation(progAct, "u_model"),
        uViewProj: gl.getUniformLocation(progAct, "u_viewProj"),
        uColor: gl.getUniformLocation(progAct, "u_color"),
        uAlpha: gl.getUniformLocation(progAct, "u_alpha"),
        uBorderWidth: gl.getUniformLocation(progAct, "u_borderWidth"),
        uBorderColor: gl.getUniformLocation(progAct, "u_borderColor")
      };
    }

    const vsFeltSrc = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 2) in vec2 a_uv;
uniform mat4 u_model;
uniform mat4 u_viewProj;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_viewProj * u_model * vec4(a_position, 1.0);
}
`;
    const fsFeltSrc = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_feltTexture;
uniform float u_brightness;
uniform int u_mirrorUv;
out vec4 fragColor;
void main() {
  vec2 uv = v_uv;
  if (u_mirrorUv == 1) {
    uv.x = 1.0 - uv.x;
  } else if (u_mirrorUv == 2) {
    uv.y = 1.0 - uv.y;
  } else if (u_mirrorUv == 3) {
    uv.x = 1.0 - uv.x;
    uv.y = 1.0 - uv.y;
  }
  vec4 tex = texture(u_feltTexture, uv);
  vec2 cUv = uv - vec2(0.5, 0.5);
  float vignette = 1.0 - dot(cUv, cUv) * 0.12;
  fragColor = vec4(tex.rgb * vignette * u_brightness, 1.0);
}
`;
    const vsFelt = this.compileShader(gl.VERTEX_SHADER, vsFeltSrc);
    const fsFelt = this.compileShader(gl.FRAGMENT_SHADER, fsFeltSrc);
    if (vsFelt && fsFelt) {
      const progFelt = gl.createProgram();
      gl.attachShader(progFelt, vsFelt);
      gl.attachShader(progFelt, fsFelt);
      gl.linkProgram(progFelt);
      this.rouletteFeltProg = {
        prog: progFelt,
        uModel: gl.getUniformLocation(progFelt, "u_model"),
        uViewProj: gl.getUniformLocation(progFelt, "u_viewProj"),
        uFeltTexture: gl.getUniformLocation(progFelt, "u_feltTexture"),
        uBrightness: gl.getUniformLocation(progFelt, "u_brightness"),
        uMirrorUv: gl.getUniformLocation(progFelt, "u_mirrorUv")
      };
    }

    this.initPostProcessing();
  }

  initPostProcessing() {
    const gl = this.gl;

    const quadVerts = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1
    ]);
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    const quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const vs = this.compileShader(gl.VERTEX_SHADER, VS_QUAD);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FS_POSTPROCESS);
    if (!vs || !fs) {
      console.error("[WebGL] Failed to compile post-processing quad shaders");
      return;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Post-Processing Master Shader Link Error:", gl.getProgramInfoLog(prog));
    }

    this.postProcProg = {
      prog,
      uSceneColor: gl.getUniformLocation(prog, "u_sceneColor"),
      uSceneDepth: gl.getUniformLocation(prog, "u_sceneDepth"),
      uResolution: gl.getUniformLocation(prog, "u_resolution"),
      uCamPos: gl.getUniformLocation(prog, "u_camPos"),
      uSunScreenPos: gl.getUniformLocation(prog, "u_sunScreenPos"),
      uTime: gl.getUniformLocation(prog, "u_time"),
      uHzbEnabled: gl.getUniformLocation(prog, "u_hzbEnabled"),
      uHzbViewMode: gl.getUniformLocation(prog, "u_hzbViewMode"),
      uHzbMipLevel: gl.getUniformLocation(prog, "u_hzbMipLevel"),
      uHzbSteps: gl.getUniformLocation(prog, "u_hzbSteps"),
      uBloomEnabled: gl.getUniformLocation(prog, "u_bloomEnabled"),
      uBloomThreshold: gl.getUniformLocation(prog, "u_bloomThreshold"),
      uBloomSensitivity: gl.getUniformLocation(prog, "u_bloomSensitivity"),
      uBloomIntensity: gl.getUniformLocation(prog, "u_bloomIntensity"),
      uBloomRadius: gl.getUniformLocation(prog, "u_bloomRadius"),
      uBloomAnamorphic: gl.getUniformLocation(prog, "u_bloomAnamorphic"),
      uBloomChromatic: gl.getUniformLocation(prog, "u_bloomChromatic"),
      uVolumetricEnabled: gl.getUniformLocation(prog, "u_volumetricEnabled"),
      uVolumetricSamples: gl.getUniformLocation(prog, "u_volumetricSamples"),
      uVolumetricDensity: gl.getUniformLocation(prog, "u_volumetricDensity"),
      uVolumetricDecay: gl.getUniformLocation(prog, "u_volumetricDecay"),
      uVolumetricWeight: gl.getUniformLocation(prog, "u_volumetricWeight"),
      uVolumetricColor: gl.getUniformLocation(prog, "u_volumetricColor")
    };

    this.resizePostProcFBO();
  }

  resizePostProcFBO() {
    const gl = this.gl;
    const w = Math.max(1, this.canvas.width || 1280);
    const h = Math.max(1, this.canvas.height || 720);
    if (this.fboWidth === w && this.fboHeight === h && this.sceneFbo) return;

    this.fboWidth = w;
    this.fboHeight = h;

    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.sceneColorTex) gl.deleteTexture(this.sceneColorTex);
    if (this.sceneDepthTex) gl.deleteTexture(this.sceneDepthTex);

    this.sceneColorTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.sceneDepthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneDepthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneColorTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sceneDepthTex, 0);

    const fboStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (fboStatus !== gl.FRAMEBUFFER_COMPLETE) {
      console.warn("[WebGL] Scene FBO not complete, falling back to direct canvas framebuffer:", fboStatus);
      gl.deleteFramebuffer(this.sceneFbo);
      this.sceneFbo = null;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  buildMeshBuffer(data, isDynamic = false) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const usage = isDynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;

    const vboPos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.positions), usage);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const vboNorm = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), usage);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const vboUV = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboUV);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.uvs), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    const vboBary = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vboBary);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.barys), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const hasUint32Indices = data.indices.some(idx => idx > 65535);
    const indexType = hasUint32Indices ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    const indicesTypedArray = hasUint32Indices ? new Uint32Array(data.indices) : new Uint16Array(data.indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indicesTypedArray, gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    return {
      vao,
      vboPos,
      vboNorm,
      ibo,
      name: data.name,
      indexCount: data.indices.length,
      vertexCount: data.positions.length / 3,
      triangleCount: data.indices.length / 3,
      indexType
    };
  }

  initMeshes() {
    const sphereLOD0Data = createSphere(1.0, 24, 24);
    sphereLOD0Data.name = "Sphere LOD0 High";
    const sphereLOD1Data = createSphere(1.0, 14, 14);
    sphereLOD1Data.name = "Sphere LOD1 Medium";
    const sphereLOD2Data = createSphere(1.0, 6, 6);
    sphereLOD2Data.name = "Sphere LOD2 Decimated";

    this.sphereLODs = [
      this.buildMeshBuffer(sphereLOD0Data),
      this.buildMeshBuffer(sphereLOD1Data),
      this.buildMeshBuffer(sphereLOD2Data)
    ];

    this.rawMeshes = [
      sphereLOD0Data,
      createCube(1.0),
      createIcosahedron(1.4),
      createTrefoilKnot(120, 20, 0.28),
      createTorus(0.28, 1.1, 96, 48),
      createQuad(1.0),
      createRing(0.82, 1.0, 48),
      createDisk(1.0, 48),
      sphereLOD2Data,
      createPyramid(1.0, 1.0)
    ];

    this.meshBuffers = this.rawMeshes.map(data => this.buildMeshBuffer(data));
    this.meshBuffers[0] = this.sphereLODs[0];

    this.skyDomeData = createSkyDome(1.0, 64, 64);
    this.skyMesh = this.buildMeshBuffer(this.skyDomeData);

    this.updateHUDStats();
    this.initProceduralForestMeshes();
    this.loadSoldierGLB('/assets/models/character2/monster.glb');
  }

  initProceduralForestMeshes() {
    if (this._proceduralForestMeshesInitialized) return;
    this._proceduralForestMeshesInitialized = true;

    globalForestLayoutEngine.initMapLayout();

    const branchedTrunkData = ProceduralGeometryFactory.createBranchedTreeTrunk();
    branchedTrunkData.name = "ProceduralBranchedTreeTrunk";
    this.mobaBranchedTrunkMesh = this.buildMeshBuffer(branchedTrunkData);
    this.mobaBranchTips = branchedTrunkData.branchTips || [];

    const trunkData = ProceduralGeometryFactory.createCylinder(0.11, 0.22, 2.2, 12, 4, true);
    trunkData.name = "ProceduralTreeTrunk";
    this.mobaTreeTrunkMesh = this.buildMeshBuffer(trunkData);

    const sharpBranchesData = ProceduralGeometryFactory.createSharpDarkBranches(42);
    sharpBranchesData.name = "ProceduralSharpDarkBranches";
    this.mobaSharpBranchesMesh = this.buildMeshBuffer(sharpBranchesData);
    this.mobaOakCanopyMesh = this.mobaSharpBranchesMesh;

    const sharpSpireData = ProceduralGeometryFactory.createSharpSpireBranches(88);
    sharpSpireData.name = "ProceduralSharpSpireBranches";
    this.mobaSharpSpireBranchesMesh = this.buildMeshBuffer(sharpSpireData);
    this.mobaPineCanopyMesh = this.mobaSharpSpireBranchesMesh;

    const ravenFlyingData = ProceduralGeometryFactory.createRavenFlyingMesh();
    ravenFlyingData.name = "ProceduralRavenFlying";
    this.mobaRavenFlyingMesh = this.buildMeshBuffer(ravenFlyingData);

    const ravenPerchedData = ProceduralGeometryFactory.createRavenPerchedMesh();
    ravenPerchedData.name = "ProceduralRavenPerched";
    this.mobaRavenPerchedMesh = this.buildMeshBuffer(ravenPerchedData);

    const boulderData = ProceduralGeometryFactory.createBoulder(1.0, 77);
    boulderData.name = "ProceduralBoulder";
    this.mobaBoulderMesh = this.buildMeshBuffer(boulderData);

    const grassData = ProceduralGeometryFactory.createCurvedGrassTuft(5);
    grassData.name = "ProceduralCurvedGrass";
    this.mobaGrassMesh = this.buildMeshBuffer(grassData);

    const wheatGrassData = ProceduralGeometryFactory.createWheatGrassTuft(6);
    wheatGrassData.name = "ProceduralWheatGrass";
    this.mobaWheatGrassMesh = this.buildMeshBuffer(wheatGrassData);

    const cloverData = ProceduralGeometryFactory.createCloverGroundPatch(5);
    cloverData.name = "ProceduralCloverGround";
    this.mobaCloverMesh = this.buildMeshBuffer(cloverData);

    const reedData = ProceduralGeometryFactory.createRiverReedTuft(5);
    reedData.name = "ProceduralRiverReed";
    this.mobaRiverReedMesh = this.buildMeshBuffer(reedData);

    const waterLilyData = ProceduralGeometryFactory.createWaterLilyPad();
    waterLilyData.name = "ProceduralWaterLily";
    this.mobaWaterLilyMesh = this.buildMeshBuffer(waterLilyData);

    const wildFlowerData = ProceduralGeometryFactory.createWildFlowerTuft(4);
    wildFlowerData.name = "ProceduralWildflower";
    this.mobaWildflowerMesh = this.buildMeshBuffer(wildFlowerData);

    const frogData = ProceduralGeometryFactory.createLittleFrog();
    frogData.name = "ProceduralLittleFrog";
    this.mobaFrogMesh = this.buildMeshBuffer(frogData);

    const roadData = ProceduralGeometryFactory.createProceduralRoadRibbon(globalForestLayoutEngine.lanePaths);
    roadData.name = "ProceduralOrganicRoad";
    this.mobaRoadMesh = this.buildMeshBuffer(roadData);

    const riverData = ProceduralGeometryFactory.createProceduralRiverRibbon(globalForestLayoutEngine.riverPath);
    riverData.name = "ProceduralRiverRibbon";
    this.mobaRiverMesh = this.buildMeshBuffer(riverData);

    const terrainData = ProceduralGeometryFactory.createProceduralTerrainGrid(
      150,
      75,
      (x, z) => globalForestLayoutEngine.getTerrainHeight(x, z)
    );
    terrainData.name = "ProceduralTerrainGrid";
    this.mobaTerrainMesh = this.buildMeshBuffer(terrainData);
  }

  initSacredGeometryMeshes() {
    if (this._sacredMeshesInitialized) return;
    this._sacredMeshesInitialized = true;

    try {
      this.sacredHeroMeshes = {
        Arissa: this.buildMeshBuffer(SacredGeometryFactory.createPentagramCircle(1.2)),
        Erika: this.buildMeshBuffer(SacredGeometryFactory.createHexagramCircle(1.2)),
        ErikaSpiral: this.buildMeshBuffer(SacredGeometryFactory.createSpiralVortexCircle(1.2)),
        Monster: this.buildMeshBuffer(SacredGeometryFactory.createTripleTriangleCircle(1.25)),
        Bot: this.buildMeshBuffer(SacredGeometryFactory.createOctagramCircle(1.2)),
        Skeletonz: this.buildMeshBuffer(SacredGeometryFactory.createHeptagramCircle(1.2)),
        'Woman Mobile': this.buildMeshBuffer(SacredGeometryFactory.createMetatronCircle(1.2))
      };

      this.sacredSpellMeshes = {
        nova: this.buildMeshBuffer(SacredGeometryFactory.createSacredNovaMesh(1.0)),
        shieldDome: this.buildMeshBuffer(SacredGeometryFactory.createSacredShieldDome(1.6)),
        ultimateCircle: this.buildMeshBuffer(SacredGeometryFactory.createSacredUltimateCircle(1.0)),
        volumetricCylinder: this.buildMeshBuffer(SacredGeometryFactory.createVolumetricHoloCylinder(1.0, 3.4, 7, 32)),
        volumetricMandala: this.buildMeshBuffer(SacredGeometryFactory.createVolumetricHoloMandala(1.2, 4)),
        holoGimbal: this.buildMeshBuffer(SacredGeometryFactory.createHolographicGimbal(0.52, 0.026))
      };
      this.log("Sacred Geometry mathematical glyphs and ritual circles initialized.", "success");
    } catch (err) {
      console.warn("[initSacredGeometryMeshes] Error generating sacred meshes:", err);
    }
  }

  getSphereLOD(isSmallHolder = false) {
    const isMobile = this.isMobileDevice();
    const policy = this.state.lodPolicy || (isMobile ? 'mobile_max_optimisation' : 'desktop_force_quality');

    if (policy === 'desktop_force_quality') {
      if (isSmallHolder) return this.sphereLODs[1];
      return this.sphereLODs[0];
    }

    if (policy === 'mobile_max_optimisation' || isMobile) {
      if (isSmallHolder) {
        return this.sphereLODs[2];
      }
      return this.sphereLODs[1];
    }

    return isSmallHolder ? this.sphereLODs[2] : this.sphereLODs[0];
  }

  updateHUDStats() {
    const current = this.meshBuffers[this.state.activeMesh];
    if (!current) return;

    const vertEl = document.getElementById('hud-vertices');
    const triEl = document.getElementById('hud-triangles');
    const drawEl = document.getElementById('hud-drawcalls');

    if (isRouletteDemo(this.state.demoScene)) {
      const isMobile = this.isMobileDevice();
      const policy = this.state.lodPolicy || (isMobile ? 'mobile_max_optimisation' : 'desktop_force_quality');
      const holderSphere = (policy === 'mobile_max_optimisation' || isMobile)
        ? (this.sphereLODs ? this.sphereLODs[2] : current)
        : (this.sphereLODs ? this.sphereLODs[1] : current);
      const cubeMesh = this.meshBuffers[1];
      const diskMesh = this.meshBuffers[7] || current;
      const torusMesh = this.meshBuffers[4] || current;

      const totalTris = (holderSphere.triangleCount * 37) + (cubeMesh.triangleCount * (37 + 37 + 8 + 4 + 10)) + (diskMesh.triangleCount * 6) + (torusMesh.triangleCount * 2);
      const totalVerts = (holderSphere.vertexCount * 37) + (cubeMesh.vertexCount * (37 + 37 + 8 + 4 + 10)) + (diskMesh.vertexCount * 6) + (torusMesh.vertexCount * 2);
      if (vertEl) vertEl.textContent = totalVerts.toLocaleString();
      if (triEl) triEl.textContent = totalTris.toLocaleString();
      if (drawEl) drawEl.textContent = (policy === 'mobile_max_optimisation' || isMobile) ? "14 (Batched)" : "22 (LOD)";
    } else if (isMatrixDemo(this.state.demoScene)) {
      const totalTris = current.triangleCount * 25;
      const totalVerts = current.vertexCount * 25;
      if (vertEl) vertEl.textContent = totalVerts.toLocaleString();
      if (triEl) triEl.textContent = totalTris.toLocaleString();
      if (drawEl) drawEl.textContent = "25";
    } else {
      if (vertEl) vertEl.textContent = current.vertexCount.toLocaleString();
      if (triEl) triEl.textContent = current.triangleCount.toLocaleString();
      if (drawEl) drawEl.textContent = "1";
    }
  }

  project3DToScreen(
    pos3D,
    viewProj = this.viewProjMatrix,
    canvasWidth = this.canvas ? this.canvas.clientWidth || 1 : 1,
    canvasHeight = this.canvas ? this.canvas.clientHeight || 1 : 1
  ) {
    if (!viewProj || !pos3D) return null;
    const x = pos3D[0];
    const y = pos3D[1];
    const z = pos3D[2];

    const w = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
    if (w <= 0.001) return null;

    const xp = (viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12]) / w;
    const yp = (viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13]) / w;

    const screenX = (xp * 0.5 + 0.5) * canvasWidth;
    const screenY = (1.0 - (yp * 0.5 + 0.5)) * canvasHeight;

    return { x: screenX, y: screenY };
  }

  calculateMemoryAllocation() {
    let meshBytes = 0;
    if (this.rawMeshes) {
      this.rawMeshes.forEach(m => {
        if (m.positions) meshBytes += m.positions.length * 4;
        if (m.normals) meshBytes += m.normals.length * 4;
        if (m.uvs) meshBytes += m.uvs.length * 4;
        if (m.barys) meshBytes += m.barys.length * 4;
        if (m.indices) meshBytes += m.indices.length * 2;
      });
    }

    const width = this.canvas ? this.canvas.width : window.innerWidth;
    const height = this.canvas ? this.canvas.height : window.innerHeight;
    const fboBytes = width * height * 4 * 2;
    const textureBytes = 8 * 1024 * 1024 * 4;

    return meshBytes + fboBytes + textureBytes;
  }

  updateDebugFooterUIVisibility() {
    const isDebug = !!(window.DEBUG_RENDER_DATA || (this.state && this.state.DEBUG_RENDER_DATA));
    this._lastDebugState = isDebug;

    const btnJoy = document.getElementById('btn-toggle-joystick');
    const btnConsole = document.getElementById('btn-toggle-console');
    const btnResetCam = document.getElementById('btn-reset-cam');
    const toolbarRight = document.getElementById('viewport-toolbar-right');
    const consoleCard = document.getElementById('viewport-console-card');

    const displayVal = isDebug ? '' : 'none';

    if (btnJoy) btnJoy.style.display = displayVal;
    if (btnConsole) btnConsole.style.display = displayVal;
    if (btnResetCam) btnResetCam.style.display = displayVal;
    if (toolbarRight) toolbarRight.style.display = isDebug ? 'flex' : 'none';

    if (!isDebug && consoleCard) {
      consoleCard.classList.add('minimized');
    }
  }

  updateDebugOverlay() {
    const overlay = document.getElementById('debug-overlay-canvas');
    const hud = document.getElementById('viewport-stats-hud');
    if (!overlay) return;

    const isDebug = !!(window.DEBUG_RENDER_DATA || this.state.DEBUG_RENDER_DATA);

    if (this._lastDebugState !== isDebug) {
      this.updateDebugFooterUIVisibility();
    }

    if (!isDebug) {
      overlay.style.display = 'none';
      if (hud) hud.style.display = 'none';
      return;
    }

    overlay.style.display = 'block';
    if (hud) hud.style.display = 'flex';

    this.updateHUDStats();

    const memAlloc = this.calculateMemoryAllocation();
    const memEl = document.getElementById('hud-memory');
    if (memEl) {
      if (memAlloc > 1024 * 1024) {
        memEl.textContent = `${(memAlloc / (1024 * 1024)).toFixed(2)} MB`;
      } else {
        memEl.textContent = `${(memAlloc / 1024).toFixed(0)} KB`;
      }
    }

    const currentMeshIndex = this.state.activeMesh || 0;
    const rawMesh = this.rawMeshes[currentMeshIndex];
    if (!rawMesh || !rawMesh.positions) return;

    const positions = rawMesh.positions;
    const indices = rawMesh.indices;
    const vertexCount = rawMesh.vertexCount || (positions.length / 3);
    const triangleCount = rawMesh.triangleCount || (indices ? indices.length / 3 : 0);

    const width = this.canvas.width;
    const height = this.canvas.height;
    const clientWidth = this.canvas.clientWidth;
    const clientHeight = this.canvas.clientHeight;

    const scaleX = clientWidth / width;
    const scaleY = clientHeight / height;

    let html = '';
    const modelMat = this.instanceMatrix || new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

    const step = Math.max(1, Math.floor(vertexCount / 6));
    const labelIndices = [];
    for (let i = 0; i < vertexCount; i += step) {
      if (labelIndices.length < 6) labelIndices.push(i);
    }

    labelIndices.forEach((vIdx) => {
      const vx = positions[vIdx * 3];
      const vy = positions[vIdx * 3 + 1];
      const vz = positions[vIdx * 3 + 2];

      if (vx === undefined || vy === undefined || vz === undefined) return;

      const wx = modelMat[0] * vx + modelMat[4] * vy + modelMat[8] * vz + modelMat[12];
      const wy = modelMat[1] * vx + modelMat[5] * vy + modelMat[9] * vz + modelMat[13];
      const wz = modelMat[2] * vx + modelMat[6] * vy + modelMat[10] * vz + modelMat[14];

      const screenPos = this.project3DToScreen([wx, wy, wz], this.viewProjMatrix, width, height);
      if (screenPos) {
        const x2d = screenPos.x * scaleX;
        const y2d = screenPos.y * scaleY;

        if (x2d >= 0 && x2d <= clientWidth && y2d >= 0 && y2d <= clientHeight) {
          html += `
            <div style="position: absolute; left: ${x2d}px; top: ${y2d}px; transform: translate(-50%, -50%); pointer-events: auto; z-index: 10;">
              <div class="debug-node-dot" style="width: 8px; height: 8px; background: #38bdf8; border: 1.5px solid #ffffff; border-radius: 50%; box-shadow: 0 0 6px #38bdf8; cursor: pointer; position: relative;">
                <div class="debug-popup-label" style="position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(56, 189, 248, 0.4); border-radius: 6px; padding: 4px 8px; color: #f8fafc; font-family: monospace; font-size: 9px; white-space: nowrap; pointer-events: none; opacity: 0.9; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
                  <div style="font-weight: bold; color: #38bdf8;">VERTEX #${vIdx}</div>
                  <div>Loc: [${vx.toFixed(2)}, ${vy.toFixed(2)}, ${vz.toFixed(2)}]</div>
                  <div>World: [${wx.toFixed(1)}, ${wy.toFixed(1)}, ${wz.toFixed(1)}]</div>
                </div>
              </div>
            </div>
          `;
        }
      }
    });

    if (indices && indices.length > 0) {
      const triStep = Math.max(1, Math.floor(triangleCount / 3));
      const labelTriangles = [];
      for (let i = 0; i < triangleCount; i += triStep) {
        if (labelTriangles.length < 3) labelTriangles.push(i);
      }

      labelTriangles.forEach((tIdx) => {
        const idx0 = indices[tIdx * 3];
        const idx1 = indices[tIdx * 3 + 1];
        const idx2 = indices[tIdx * 3 + 2];

        if (idx0 === undefined || idx1 === undefined || idx2 === undefined) return;

        const v0x = positions[idx0 * 3], v0y = positions[idx0 * 3 + 1], v0z = positions[idx0 * 3 + 2];
        const v1x = positions[idx1 * 3], v1y = positions[idx1 * 3 + 1], v1z = positions[idx1 * 3 + 2];
        const v2x = positions[idx2 * 3], v2y = positions[idx2 * 3 + 1], v2z = positions[idx2 * 3 + 2];

        if (v0x === undefined || v1x === undefined || v2x === undefined) return;

        const cx = (v0x + v1x + v2x) / 3;
        const cy = (v0y + v1y + v2y) / 3;
        const cz = (v0z + v1z + v2z) / 3;

        const wcx = modelMat[0] * cx + modelMat[4] * cy + modelMat[8] * cz + modelMat[12];
        const wcy = modelMat[1] * cx + modelMat[5] * cy + modelMat[9] * cz + modelMat[13];
        const wcz = modelMat[2] * cx + modelMat[6] * cy + modelMat[10] * cz + modelMat[14];

        const screenPos = this.project3DToScreen([wcx, wcy, wcz], this.viewProjMatrix, width, height);
        if (screenPos) {
          const x2d = screenPos.x * scaleX;
          const y2d = screenPos.y * scaleY;

          if (x2d >= 0 && x2d <= clientWidth && y2d >= 0 && y2d <= clientHeight) {
            html += `
              <div style="position: absolute; left: ${x2d}px; top: ${y2d}px; transform: translate(-50%, -50%); pointer-events: auto; z-index: 9;">
                <div class="debug-tri-dot" style="width: 8px; height: 8px; background: #fbbf24; border: 1.5px solid #ffffff; border-radius: 50%; box-shadow: 0 0 6px #fbbf24; cursor: pointer; position: relative;">
                  <div class="debug-popup-label" style="position: absolute; top: 12px; left: 50%; transform: translateX(-50%); background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(251, 191, 36, 0.4); border-radius: 6px; padding: 4px 8px; color: #f8fafc; font-family: monospace; font-size: 9px; white-space: nowrap; pointer-events: none; opacity: 0.9; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
                    <div style="font-weight: bold; color: #fbbf24;">TRIANGLE #${tIdx}</div>
                    <div>Vertices: [${idx0}, ${idx1}, ${idx2}]</div>
                    <div>Mesh: ${rawMesh.name || 'Active Specimen'}</div>
                  </div>
                </div>
              </div>
            `;
          }
        }
      });
    }

    overlay.innerHTML = html;
  }

  initUI() {
    if (typeof this.initPongDOMEvents === 'function') {
      this.initPongDOMEvents();
    }
  }

  bindEvents() {
    const canvasContainer = document.getElementById('canvas-container');
    if (!canvasContainer) return;

    let bannerTimeout = null;
    const showBannerTemporarily = (banner) => {
      if (!banner) return;
      if (bannerTimeout) {
        clearTimeout(bannerTimeout);
      }
      banner.style.opacity = '1';
      banner.style.pointerEvents = 'auto';
      banner.style.transform = 'translateX(-50%) translateY(0)';

      bannerTimeout = setTimeout(() => {
        banner.style.opacity = '0';
        banner.style.pointerEvents = 'none';
        banner.style.transform = 'translateX(-50%) translateY(-10px)';
      }, 3000);
    };

    const updateFPSOverlays = () => {
      const ds = this.state.demoScene;
      const isSlotMachine = isSlotMachineDemo(ds);
      const isSlidingPuzzle = isSlidingPuzzleDemo(ds);
      const isPlinko = isPlinkoDemo(ds);
      const isRoulette = isRouletteDemo(ds);
      const isBingo = isBingoDemo(ds);
      const isPong = isPongDemo(ds);
      const isMoba = isMobaDemo(ds);
      const isFPS = this.state.cameraMode === 3 && !isSlotMachine && !isSlidingPuzzle && !isPlinko && !isRoulette && !isBingo && !isPong && !isMoba;

      const crosshairEl = document.getElementById('fps-crosshair-overlay');
      const bannerEl = document.getElementById('fps-pointerlock-banner');
      const weaponHudEl = document.getElementById('fps-weapon-hud');
      const fpHelp = document.getElementById('fp-help');

      const slotOverlayEl = document.getElementById('slot-machine-overlay');
      const slotBannerEl = document.getElementById('slot-machine-banner');
      const puzzleOverlayEl = document.getElementById('puzzle-overlay');
      const puzzleBannerEl = document.getElementById('puzzle-banner');
      const plinkoOverlayEl = document.getElementById('plinko-overlay');
      const plinkoBannerEl = document.getElementById('plinko-banner');
      const rouletteOverlayEl = document.getElementById('roulette-overlay');
      const rouletteBannerEl = document.getElementById('roulette-banner');
      const bingoOverlayEl = document.getElementById('bingo-overlay');
      const bingoBannerEl = document.getElementById('bingo-banner');
      const bingoFabEl = document.getElementById('bingo-mobile-fab');
      const bingoDesktopBtnEl = document.getElementById('bingo-desktop-show-btn');
      const bingoControlsPanel = document.getElementById('bingo-controls-panel');

      if (crosshairEl) crosshairEl.style.display = isFPS ? 'flex' : 'none';
      if (bannerEl) {
        if (isFPS) {
          bannerEl.style.display = 'flex';
          showBannerTemporarily(bannerEl);
        } else {
          bannerEl.style.display = 'none';
          if (bannerTimeout) {
            clearTimeout(bannerTimeout);
            bannerTimeout = null;
          }
        }
      }
      if (weaponHudEl) weaponHudEl.style.display = 'none';
      if (fpHelp) fpHelp.style.display = (this.state.cameraMode !== 0 && !isSlotMachine && !isSlidingPuzzle && !isPlinko && !isRoulette && !isBingo && !isPong) ? 'block' : 'none';

      const slotMobileBarEl = document.getElementById('slot-mobile-bar');
      const slotDesktopBtnEl = document.getElementById('slot-desktop-show-btn');
      const isMobileDevice = this.isMobileDevice() || window.innerWidth <= 768;

      if (slotOverlayEl) {
        slotOverlayEl.style.display = isSlotMachine ? 'flex' : 'none';
        if (!isSlotMachine) slotOverlayEl.classList.remove('mobile-minimized');
      }
      if (slotBannerEl) {
        slotBannerEl.style.display = isSlotMachine ? 'flex' : 'none';
        if (!isSlotMachine) slotBannerEl.classList.remove('panel-closed');
      }
      if (slotMobileBarEl && !isSlotMachine) slotMobileBarEl.style.display = 'none';
      if (slotDesktopBtnEl && !isSlotMachine) slotDesktopBtnEl.style.display = 'none';
      if (isSlotMachine && slotOverlayEl && slotOverlayEl.classList.contains('mobile-minimized')) {
        if (isMobileDevice && slotMobileBarEl) slotMobileBarEl.style.display = 'flex';
        if (!isMobileDevice && slotDesktopBtnEl) slotDesktopBtnEl.style.display = 'flex';
      }

      if (puzzleOverlayEl) puzzleOverlayEl.style.display = isSlidingPuzzle ? 'flex' : 'none';
      if (puzzleBannerEl) puzzleBannerEl.style.display = isSlidingPuzzle ? 'block' : 'none';

      const plinkoFabEl = document.getElementById('plinko-mobile-fab');
      if (plinkoOverlayEl) {
        plinkoOverlayEl.style.display = isPlinko ? 'flex' : 'none';
        if (!isPlinko) plinkoOverlayEl.classList.remove('mobile-minimized');
      }
      if (plinkoBannerEl) plinkoBannerEl.style.display = isPlinko ? 'flex' : 'none';
      if (plinkoFabEl && !isPlinko) plinkoFabEl.style.display = 'none';
      if (!isPlinko && this.plinkoState && this.plinkoState.restoreTimeout) {
        clearTimeout(this.plinkoState.restoreTimeout);
        this.plinkoState.restoreTimeout = null;
      }

      const rouletteFabEl = document.getElementById('roulette-mobile-fab');
      const rouletteDesktopBtnEl = document.getElementById('roulette-desktop-show-btn');
      if (rouletteOverlayEl) rouletteOverlayEl.style.display = isRoulette ? 'flex' : 'none';
      if (rouletteBannerEl) rouletteBannerEl.style.display = isRoulette ? 'flex' : 'none';
      if (rouletteFabEl && !isRoulette) rouletteFabEl.style.display = 'none';
      if (rouletteDesktopBtnEl && !isRoulette) rouletteDesktopBtnEl.style.display = 'none';

      if (bingoOverlayEl) {
        bingoOverlayEl.style.display = isBingo ? 'flex' : 'none';
        if (!isBingo) {
          bingoOverlayEl.classList.remove('mobile-minimized');
          bingoOverlayEl.classList.remove('minimized');
        }
      }
      if (bingoBannerEl) bingoBannerEl.style.display = isBingo ? 'flex' : 'none';
      if (bingoFabEl && !isBingo) bingoFabEl.style.display = 'none';
      if (bingoDesktopBtnEl && !isBingo) bingoDesktopBtnEl.style.display = 'none';
      if (bingoControlsPanel) bingoControlsPanel.style.display = isBingo ? 'block' : 'none';

      const pongBannerEl = document.getElementById('pong-banner');
      const pongSeatsEl = document.getElementById('pong-video-seats-container');
      const pongModalEl = document.getElementById('pong-mode-modal');
      if (pongBannerEl) {
        if (isPong) {
          pongBannerEl.style.removeProperty('display');
          pongBannerEl.style.display = 'flex';
        } else {
          pongBannerEl.style.setProperty('display', 'none', 'important');
        }
      }
      if (!isPong) {
        if (pongSeatsEl) pongSeatsEl.style.setProperty('display', 'none', 'important');
        if (pongModalEl) {
          pongModalEl.classList.remove('active');
          pongModalEl.style.setProperty('display', 'none', 'important');
        }
        if (this.pongState) {
          this.pongState.active = false;
          this.pongState.isModalOpen = false;
        }
      }

      if (isSlotMachine || isSlidingPuzzle || isPlinko || isRoulette || isBingo || isPong) {
        const startupOverlay = document.getElementById('fps-startup-overlay');
        if (startupOverlay) startupOverlay.style.display = 'none';
      }

      const floatingFireBtn = document.getElementById('fps-floating-fire-btn');
      const touchShootBtn = document.getElementById('btn-touch-shoot');
      if (floatingFireBtn) {
        const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth <= 900);
        const shouldShow = isFPS && (this.fpsFireBtnMode === 'always' || (this.fpsFireBtnMode === 'auto' && isTouch));
        floatingFireBtn.style.display = shouldShow ? 'flex' : 'none';
      }
      if (touchShootBtn) {
        touchShootBtn.style.display = isFPS ? 'flex' : 'none';
      }

      const mobaOverlay = document.getElementById('moba-overlay');
      const mobaStartupMenu = document.getElementById('moba-startup-menu');
      if (isMoba) {
        const startupOverlay = document.getElementById('fps-startup-overlay');
        if (startupOverlay) startupOverlay.style.display = 'none';

        const isPlaying = this.mobaState && this.mobaState.playing;
        if (mobaOverlay) mobaOverlay.style.display = isPlaying ? 'block' : 'none';
        if (mobaStartupMenu) mobaStartupMenu.style.display = isPlaying ? 'none' : 'block';
      } else {
        if (mobaOverlay) mobaOverlay.style.display = 'none';
        if (mobaStartupMenu) mobaStartupMenu.style.display = 'none';
        if (this.mobaState && this.mobaState.activePartyId) {
          this.leaveMobaParty();
        }
      }

      document.body.classList.toggle('moba-active', Boolean(isMoba));
      document.body.classList.toggle('roulette-active', Boolean(isRoulette));

      const joyLeftContainer = document.getElementById('joystick-left-container');
      const mobileTouchOverlay = document.getElementById('mobile-touch-overlay');
      const joyToggleBtn = document.getElementById('btn-toggle-joystick');
      if (isMoba || isRoulette) {
        if (joyLeftContainer) joyLeftContainer.style.display = 'none';
        if (mobileTouchOverlay) mobileTouchOverlay.classList.add('hidden');
        if (joyToggleBtn) joyToggleBtn.style.display = 'none';
        if (this.joystickState) {
          this.joystickState.active = false;
          this.joystickState.touchId = null;
          this.joystickState.dirX = 0;
          this.joystickState.dirY = 0;
        }
      } else {
        if (joyLeftContainer) joyLeftContainer.style.display = '';
        if (typeof this.updateOverlayVisibility === 'function') {
          this.updateOverlayVisibility();
        }
      }

      if (typeof this.updateProjectTabs === 'function') {
        this.updateProjectTabs();
      }
    };

    this.updateFPSOverlays = updateFPSOverlays;
    updateFPSOverlays();

    canvasContainer.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      const isLocked = document.pointerLockElement === this.canvas || document.pointerLockElement === canvasContainer;
      const banner = document.getElementById('fps-pointerlock-banner');
      if (banner) {
        if (isLocked) {
          banner.innerHTML = `<span>🎯 <b>Pointer Locked</b> &bull; Direct Mouse-Look active &bull; Press <b>ESC</b> to unlock &bull; <b>L-Click / Dbl-Click / [E]</b> to Shoot &bull; <b>Space</b> to Jump</span>`;
          banner.classList.add('locked');
        } else {
          banner.innerHTML = `<span>🎯 <b>FPS Shooter Active</b>: Click, Double-Click / Touch / Tap to Shoot &bull; Key [E] or [Enter] &bull; Press <b>ESC</b> for Menu</span>`;
          banner.classList.remove('locked');
        }
        showBannerTemporarily(banner);
      }
    });

    canvasContainer.addEventListener('click', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;
      if (e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, #puzzle-overlay, #slot-machine-overlay, #slot-mobile-bar, #slot-mobile-fab, #slot-mobile-spin-fab, .slot-mobile-fab, .slot-mobile-spin-fab, #slot-desktop-show-btn, .slot-desktop-show-btn, #plinko-overlay, .plinko-overlay-panel, .plinko-mobile-fab, #bingo-overlay, .bingo-overlay-panel, .bingo-mobile-fab, #bingo-banner, .bingo-banner-hud, #bingo-desktop-show-btn, .bingo-card, .bingo-cell, .fps-floating-fire-btn, .btn-touch-shoot')) return;

      if (isRouletteDemo(this.state.demoScene) || (this.rouletteState && this.rouletteState.active)) {
        if (typeof this.handleRouletteClick === 'function') {
          this.handleRouletteClick(e.clientX, e.clientY);
        }
        return;
      }

      const isFPS = (this.state.cameraMode === 3) || isFpsDemo(this.state.demoScene);
      if (isFPS) {
        if (document.pointerLockElement !== this.canvas && document.pointerLockElement !== canvasContainer) {
          try {
            this.canvas.requestPointerLock?.();
          } catch (err) {}
        }
      } else if (isSlidingPuzzleDemo(this.state.demoScene) && this.puzzleState) {
        if (typeof this.raycastSlidingPuzzle === 'function' && typeof this.handleSlidingPuzzleClick === 'function') {
          const hit = this.raycastSlidingPuzzle(e.clientX, e.clientY);
          if (hit) {
            this.handleSlidingPuzzleClick(hit.r, hit.c);
          }
        }
      }
    });

    canvasContainer.addEventListener('dblclick', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;
      if (e.target.closest && e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, #puzzle-overlay, #slot-machine-overlay, #slot-mobile-bar, #slot-mobile-fab, #slot-mobile-spin-fab, .slot-mobile-fab, .slot-mobile-spin-fab, #slot-desktop-show-btn, .slot-desktop-show-btn, #plinko-overlay, .plinko-overlay-panel, .plinko-mobile-fab, #bingo-overlay, .bingo-overlay-panel, .bingo-mobile-fab, #bingo-banner, .bingo-banner-hud, #bingo-desktop-show-btn, .bingo-card, .bingo-cell, .fps-floating-fire-btn, .btn-touch-shoot')) return;

      const isFPS = (this.state.cameraMode === 3) || isFpsDemo(this.state.demoScene);
      if (isFPS && this.fpsFireOption === 'dblclick') {
        e.preventDefault();
        this.fireWeaponProjectile();
      }
    });

    canvasContainer.addEventListener('mousedown', (e) => {
      const isFPS = (this.state.cameraMode === 3) || isFpsDemo(this.state.demoScene);
      const isLocked = document.pointerLockElement === this.canvas || document.pointerLockElement === canvasContainer;

      if (isFPS && e.button === 0) {
        if (this.fpsFireOption !== 'dblclick' && this.fpsFireOption !== 'keys_only') {
          this.fireWeaponProjectile();
          if (isLocked) {
            e.preventDefault();
            return;
          }
        }
      }

      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;
      if (e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, .plinko-overlay-panel, .plinko-mobile-fab, .slot-machine-overlay-panel, #slot-mobile-bar, #slot-mobile-fab, #slot-mobile-spin-fab, .slot-mobile-fab, .slot-mobile-spin-fab, #slot-desktop-show-btn, .slot-desktop-show-btn, .puzzle-overlay-panel, .bingo-overlay-panel, .bingo-mobile-fab, #bingo-overlay, #bingo-banner, .bingo-banner-hud, #bingo-desktop-show-btn, .bingo-card, .bingo-cell')) return;

      if (isMobaDemo(this.state.demoScene)) return;

      this.state.isDragging = true;
      this.state.mouseButton = e.button;
      this.state.lastMouseX = e.clientX;
      this.state.lastMouseY = e.clientY;
      canvasContainer.focus();
    });

    window.addEventListener('mousemove', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;

      const invX = this.state.invertMouseX ? -1 : 1;
      const invY = this.state.invertMouseY ? -1 : 1;

      if (this.state.cameraMode === 3) {
        const isLocked = document.pointerLockElement === this.canvas || document.pointerLockElement === canvasContainer;
        const dx = (isLocked && e.movementX !== undefined) ? e.movementX : (e.clientX - this.state.lastMouseX);
        const dy = (isLocked && e.movementY !== undefined) ? e.movementY : (e.clientY - this.state.lastMouseY);
        this.state.lastMouseX = e.clientX;
        this.state.lastMouseY = e.clientY;

        this.state.camYaw += dx * 0.0032 * invX;
        this.state.camPitch = Math.max(-1.48, Math.min(1.48, this.state.camPitch - dy * 0.0032 * invY));
        return;
      }

      if (!this.state.isDragging) {
        if (isPongDemo(this.state.demoScene)) {
          const pongModal = document.getElementById('pong-mode-modal');
          if (!pongModal || pongModal.style.display === 'none') {
            this.updatePongPointerMove(e);
          }
        } else if (isRouletteDemo(this.state.demoScene) || (this.rouletteState && this.rouletteState.active)) {
          this.updateRouletteHover(e.clientX, e.clientY);
        } else if (isSlidingPuzzleDemo(this.state.demoScene) && this.puzzleState) {
          this.updatePuzzleHover(e.clientX, e.clientY);
        }
        return;
      }

      if (isPongDemo(this.state.demoScene)) {
        const pongModal = document.getElementById('pong-mode-modal');
        if (!pongModal || pongModal.style.display === 'none') {
          this.updatePongPointerMove(e);
        }
      }

      const dx = e.clientX - this.state.lastMouseX;
      const dy = e.clientY - this.state.lastMouseY;
      this.state.lastMouseX = e.clientX;
      this.state.lastMouseY = e.clientY;

      if (this.state.cameraMode === 0) {
        if (isPongDemo(this.state.demoScene)) {
          if (this.state.mouseButton === 0) {
            const pongModal = document.getElementById('pong-mode-modal');
            if (!pongModal || pongModal.style.display === 'none') {
              this.updatePongPointerMove(e);
            }
            return;
          }
        }
        if (this.state.mouseButton === 0 && !e.shiftKey) {
          this.state.camYaw += dx * 0.006 * invX;
          this.state.camPitch = Math.max(-1.45, Math.min(1.45, this.state.camPitch + dy * 0.006 * invY));
        } else if (this.state.mouseButton === 2 || (this.state.mouseButton === 0 && e.shiftKey) || this.state.mouseButton === 1) {
          const panSpeed = this.state.camRadius * 0.0015;
          const rightX = Math.cos(this.state.camYaw);
          const rightZ = -Math.sin(this.state.camYaw);
          this.state.camTarget[0] -= rightX * dx * panSpeed;
          this.state.camTarget[2] -= rightZ * dx * panSpeed;
          this.state.camTarget[1] += dy * panSpeed;
        }
      } else {
        this.state.camYaw += dx * 0.004 * invX;
        this.state.camPitch = Math.max(-1.5, Math.min(1.5, this.state.camPitch - dy * 0.004 * invY));
      }
    });

    window.addEventListener('mouseup', () => {
      this.state.isDragging = false;
    });

    canvasContainer.addEventListener('wheel', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;
      if (e.target.closest && e.target.closest('.plinko-overlay-panel, .slot-machine-overlay-panel, .puzzle-overlay-panel, .bingo-overlay-panel, #fps-startup-overlay, .modal-overlay, .panel, #moba-shop-modal')) {
        return;
      }
      e.preventDefault();

      const isMoba = isMobaDemo(this.state.demoScene) && this.mobaState && this.mobaState.playing;
      if (isMoba) {
        if (this.mobaState.zoomLevel === undefined) {
          this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
        }
        this.mobaState.zoomLevel = Math.max(1.8, Math.min(32.0, this.mobaState.zoomLevel + e.deltaY * 0.015));
        return;
      }

      const isRoulette = isRouletteDemo(this.state.demoScene) || (this.rouletteState && this.rouletteState.active);
      if (this.state.cameraMode === 0 || isRoulette) {
        const minRad = isRoulette ? 0.20 : 0.5;
        this.state.camRadius = Math.max(minRad, Math.min(30.0, this.state.camRadius + e.deltaY * 0.004));
      } else {
        this.state.moveSpeed = Math.max(0.5, Math.min(30.0, this.state.moveSpeed * (e.deltaY > 0 ? 0.9 : 1.1)));
        this.log(`FP Camera Speed: ${this.state.moveSpeed.toFixed(1)} u/s`, "info");
      }
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      const isTyping = activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA';
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      const isOverlayOpen = fpsOverlay && fpsOverlay.style.display !== 'none';

      if (e.key === 'Escape' || e.code === 'Escape') {
        if (isOverlayOpen) {
          this.hideFpsStartupMenu();
          return;
        } else if (this.state.cameraMode === 3) {
          this.showFpsStartupMenu();
          return;
        }
      }

      if (isTyping || isOverlayOpen) return;

      const k = e.key.toLowerCase();
      if (e.key === 'ArrowUp') {
        this.state.keys.arrowUp = true;
        if (isPongDemo(this.state.demoScene)) e.preventDefault();
      }
      if (e.key === 'ArrowDown') {
        this.state.keys.arrowDown = true;
        if (isPongDemo(this.state.demoScene)) e.preventDefault();
      }
      if (e.key === 'ArrowLeft') {
        this.state.keys.arrowLeft = true;
        if (isPongDemo(this.state.demoScene)) e.preventDefault();
      }
      if (e.key === 'ArrowRight') {
        this.state.keys.arrowRight = true;
        if (isPongDemo(this.state.demoScene)) e.preventDefault();
      }
      if (k === 'w') this.state.keys.w = true;
      if (k === 'a') this.state.keys.a = true;
      if (k === 's') this.state.keys.s = true;
      if (k === 'd') this.state.keys.d = true;
      if (k === 'q') this.state.keys.q = true;
      if (k === 'e') this.state.keys.e = true;
      if (e.code === 'Space') {
        this.state.keys.space = true;
      }
      if (e.shiftKey) this.state.keys.shift = true;
      if (k === 'f' && !e.repeat) {
        this.toggleFlashlight();
      }

      if (isPongDemo(this.state.demoScene) && (k === 'r' || k === 't') && !e.repeat) {
        if (this.pongState) {
          this.pongState.tableRotY = 0.0;
          this.pongState.tableTiltX = 0.0;
          this.pongState.tableTiltZ = 0.0;
          this.pongState.tableRotVelY = 0.0;
          if (typeof this.updatePongHUD === 'function') this.updatePongHUD();
          this.log("Proffi Pong: Table rotation & tilt reset to 0°.", "info");
        }
      }

      const isFPS = (this.state.cameraMode === 3) || isFpsDemo(this.state.demoScene);
      if (isFPS) {
        if (k === 'e' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Control') {
          if (!e.repeat) {
            this.fireWeaponProjectile();
          }
        }
      }

      const isMoba = (this.state.cameraMode === 4) || isMobaDemo(this.state.demoScene);
      if (isMoba && this.mobaState && this.mobaState.playing) {
        if (!e.repeat) {
          if (k === 'q' || k === '1') { if (typeof this.castMobaSpell === 'function') this.castMobaSpell(0); e.preventDefault(); }
          else if (k === 'w' || k === '2') { if (typeof this.castMobaSpell === 'function') this.castMobaSpell(1); e.preventDefault(); }
          else if (k === 'e' || k === '3') { if (typeof this.castMobaSpell === 'function') this.castMobaSpell(2); e.preventDefault(); }
          else if (k === 'r' || k === '4') { if (typeof this.castMobaSpell === 'function') this.castMobaSpell(3); e.preventDefault(); }
          else if (k === 'a' || e.code === 'Space') { if (typeof this.mobaTriggerPlayerAttack === 'function') this.mobaTriggerPlayerAttack(); e.preventDefault(); }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      const isOverlayOpen = fpsOverlay && fpsOverlay.style.display !== 'none';

      if (isOverlayOpen) {
        this.state.keys.w = false;
        this.state.keys.a = false;
        this.state.keys.s = false;
        this.state.keys.d = false;
        this.state.keys.q = false;
        this.state.keys.e = false;
        this.state.keys.space = false;
        this.state.keys.shift = false;
        return;
      }

      const k = e.key.toLowerCase();
      if (e.key === 'ArrowUp') this.state.keys.arrowUp = false;
      if (e.key === 'ArrowDown') this.state.keys.arrowDown = false;
      if (e.key === 'ArrowLeft') this.state.keys.arrowLeft = false;
      if (e.key === 'ArrowRight') this.state.keys.arrowRight = false;
      if (k === 'w') this.state.keys.w = false;
      if (k === 'a') this.state.keys.a = false;
      if (k === 's') this.state.keys.s = false;
      if (k === 'd') this.state.keys.d = false;
      if (k === 'q') this.state.keys.q = false;
      if (k === 'e') this.state.keys.e = false;
      if (e.code === 'Space') this.state.keys.space = false;
      if (!e.shiftKey) this.state.keys.shift = false;
    });

    const debugPill = document.getElementById('debug-toggle-pill');
    if (debugPill) {
      debugPill.onclick = () => {
        window.DEBUG_RENDER_DATA = !window.DEBUG_RENDER_DATA;
        this.state.DEBUG_RENDER_DATA = window.DEBUG_RENDER_DATA;
        const dot = document.getElementById('debug-toggle-dot');
        const status = document.getElementById('debug-toggle-status');
        if (dot && status) {
          if (window.DEBUG_RENDER_DATA) {
            dot.style.background = '#10b981';
            dot.style.boxShadow = '0 0 8px #10b981';
            status.textContent = 'ON';
            status.style.color = '#34d399';
            debugPill.style.borderColor = 'rgba(16, 185, 129, 0.4)';
            debugPill.style.background = 'rgba(16, 185, 129, 0.08)';
            this.log("Real-time 3D Vertex, Triangle, and GPU Memory Diagnostic Telemetry active!", "success");
          } else {
            dot.style.background = '#ef4444';
            dot.style.boxShadow = '0 0 8px #ef4444';
            status.textContent = 'OFF';
            status.style.color = '#fca5a5';
            debugPill.style.borderColor = 'rgba(56, 189, 248, 0.35)';
            debugPill.style.background = 'rgba(56, 189, 248, 0.08)';
            this.log("Telemetry HUD hidden.", "info");
          }
        }
        this.updateDebugFooterUIVisibility();
      };
    }

    this.updateDebugFooterUIVisibility();

    const lodPill = document.getElementById('lod-toggle-pill');
    const updateLODPillUI = () => {
      const dot = document.getElementById('lod-toggle-dot');
      const status = document.getElementById('lod-toggle-status');
      if (!dot || !status || !lodPill) return;
      const policy = this.state.lodPolicy;
      if (policy === 'mobile_max_optimisation') {
        dot.style.background = '#10b981';
        dot.style.boxShadow = '0 0 8px #10b981';
        status.textContent = 'MOBILE (DECIMATED)';
        status.style.color = '#34d399';
        lodPill.style.borderColor = 'rgba(16, 185, 129, 0.45)';
        lodPill.style.background = 'rgba(16, 185, 129, 0.12)';
      } else {
        dot.style.background = '#38bdf8';
        dot.style.boxShadow = '0 0 8px #38bdf8';
        status.textContent = 'DESKTOP (QUALITY)';
        status.style.color = '#7dd3fc';
        lodPill.style.borderColor = 'rgba(56, 189, 248, 0.45)';
        lodPill.style.background = 'rgba(56, 189, 248, 0.12)';
      }
    };
    updateLODPillUI();

    if (lodPill) {
      lodPill.onclick = () => {
        if (this.state.lodPolicy === 'mobile_max_optimisation') {
          this.state.lodPolicy = 'desktop_force_quality';
          this.log("Killer Engine LOD: Switched to DESKTOP FORCE QUALITY (High-fidelity meshes)", "info");
        } else {
          this.state.lodPolicy = 'mobile_max_optimisation';
          this.log("Killer Engine LOD: Switched to MOBILE MAX OPTIMISATION (Decimated geometry & material batching)", "success");
        }
        updateLODPillUI();
        this.updateHUDStats();
      };
    }

    // Demo Scene Switcher
    const demoSelect = document.getElementById('demo-scene-select');
    const viewportDemoSelect = document.getElementById('viewport-demo-scene-select');

    if (viewportDemoSelect && demoSelect) {
      viewportDemoSelect.addEventListener('change', (e) => {
        if (demoSelect.value !== e.target.value) {
          demoSelect.value = e.target.value;
          demoSelect.dispatchEvent(new Event('change'));
        }
      });
    }

    if (demoSelect) {
      demoSelect.addEventListener('change', (e) => {
        const previousDemo = this.state.demoScene;
        const newDemo = normalizeDemoId(e.target.value);

        this.destroyDemoMemory(previousDemo, newDemo);

        if (viewportDemoSelect && viewportDemoSelect.value !== newDemo) {
          viewportDemoSelect.value = newDemo;
        }
        this.applyDemoInitialConfig(newDemo);

        if (this.speechAnnouncer) {
          this.speechAnnouncer.adaptForDemo(newDemo);
          this.speechAnnouncer.announceDemoLoad(newDemo);
        }
        this.updateHUDStats();
        this.updateSceneEntitiesForActiveDemo();
      });
    }

    const camSelect = document.getElementById('camera-mode-select');
    if (camSelect) {
      camSelect.addEventListener('change', (e) => {
        this.state.cameraMode = parseInt(e.target.value, 10);
        const modeName = e.target.options[e.target.selectedIndex].text;
        this.log(`Camera Controller switched to: [${modeName}]`, "info");
        updateFPSOverlays();
        this.updateMobileActionButtonsVisibility();
      });
    }

    const chkInvX = document.getElementById('chk-invert-mouse-x');
    if (chkInvX) {
      chkInvX.checked = this.state.invertMouseX;
      chkInvX.addEventListener('change', (e) => {
        this.state.invertMouseX = e.target.checked;
        this.log(`Invert Mouse Look Horizontal (Left/Right): ${this.state.invertMouseX ? 'ON' : 'OFF'}`, "info");
      });
    }

    const chkInvY = document.getElementById('chk-invert-mouse-y');
    if (chkInvY) {
      chkInvY.checked = this.state.invertMouseY;
      chkInvY.addEventListener('change', (e) => {
        this.state.invertMouseY = e.target.checked;
        this.log(`Invert Mouse Look Vertical (Up/Down): ${this.state.invertMouseY ? 'ON' : 'OFF'}`, "info");
      });
    }

    document.querySelectorAll('.btn-mesh').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.btn-mesh').forEach(b => b.classList.remove('active'));
        const target = e.currentTarget;
        target.classList.add('active');
        this.state.activeMesh = parseInt(target.dataset.mesh, 10);
        this.updateHUDStats();
        this.log(`Active procedural mesh set to ID #${this.state.activeMesh} (${this.rawMeshes[this.state.activeMesh]?.name})`, "info");
      });
    });

    const shaderSelect = document.getElementById('shader-select');
    if (shaderSelect) {
      shaderSelect.value = String(this.state.activeShader);
      shaderSelect.addEventListener('change', (e) => {
        this.setShaderProgram(e.target.value);
      });
    }

    const btnCheapMat = document.getElementById('btn-fps-cheap-mat-toggle');
    if (btnCheapMat) {
      btnCheapMat.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleCheapMaterial();
      });
    }

    const sliderRoughness = document.getElementById('slider-roughness');
    const valRoughness = document.getElementById('val-roughness');
    if (sliderRoughness && valRoughness) {
      sliderRoughness.addEventListener('input', (e) => {
        this.state.roughness = parseFloat(e.target.value);
        valRoughness.textContent = this.state.roughness.toFixed(2);
      });
    }

    const sliderMetallic = document.getElementById('slider-metallic');
    const valMetallic = document.getElementById('val-metallic');
    if (sliderMetallic && valMetallic) {
      sliderMetallic.addEventListener('input', (e) => {
        this.state.metallic = parseFloat(e.target.value);
        valMetallic.textContent = this.state.metallic.toFixed(2);
      });
    }

    const sliderSpeed = document.getElementById('slider-speed');
    const valSpeed = document.getElementById('val-speed');
    if (sliderSpeed && valSpeed) {
      sliderSpeed.addEventListener('input', (e) => {
        this.state.speed = parseFloat(e.target.value);
        valSpeed.textContent = this.state.speed.toFixed(2);
      });
    }

    document.querySelectorAll('.color-dot').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.color-dot').forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const rgb = e.currentTarget.dataset.color.split(',').map(Number);
        this.state.baseColor = rgb;
        this.log(`Albedo updated: rgb(${rgb.map(c => c.toFixed(2)).join(',')})`, "info");
      });
    });

    document.getElementById('toggle-autorotate')?.addEventListener('change', (e) => {
      this.state.autoRotate = e.target.checked;
    });
    document.getElementById('toggle-depth')?.addEventListener('change', (e) => {
      this.state.depthTest = e.target.checked;
    });
    document.getElementById('toggle-cull')?.addEventListener('change', (e) => {
      this.state.cullFace = e.target.checked;
    });

    document.getElementById('btn-reset-cam')?.addEventListener('click', () => {
      this.state.camYaw = 0.0;
      this.state.camPitch = 0.25;
      this.state.camRadius = isMatrixDemo(this.state.demoScene) ? 9.5 : 4.5;
      this.state.camPos[0] = 0; this.state.camPos[1] = 1.2; this.state.camPos[2] = this.state.camRadius;
      this.state.camTarget[0] = 0; this.state.camTarget[1] = 0; this.state.camTarget[2] = 0;
      this.log("Camera pose reset to origin lookAt.", "info");
    });

    document.getElementById('btn-clear-log')?.addEventListener('click', () => {
      const box = document.getElementById('console-logs');
      if (box) box.innerHTML = '';
    });

    document.getElementById('btn-export-obj')?.addEventListener('click', () => this.exportActiveMeshOBJ());
    document.getElementById('btn-export-shot')?.addEventListener('click', () => this.exportSnapshotPNG());
    document.getElementById('btn-export-json')?.addEventListener('click', () => this.exportSceneJSON());

    const mainTabsNav = document.getElementById('app-tabs-nav');
    if (mainTabsNav) {
      mainTabsNav.addEventListener('wheel', (e) => {
        if (e.deltaY !== 0) {
          e.preventDefault();
          mainTabsNav.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }

    const projectSubnav = document.getElementById('project-subnav');
    if (projectSubnav) {
      projectSubnav.addEventListener('wheel', (e) => {
        if (e.deltaY !== 0) {
          e.preventDefault();
          projectSubnav.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }

    document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn[data-tab]').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const tabId = `tab-${e.currentTarget.dataset.tab}`;
        const targetTab = document.getElementById(tabId);
        if (targetTab) {
          targetTab.classList.add('active');
          if (e.currentTarget.dataset.tab === 'viewport') {
            setTimeout(() => this.onResize(), 10);
            canvasContainer.focus();
          }
          if (e.currentTarget.dataset.tab === 'project') {
            if (typeof this.updateProjectTabs === 'function') {
              this.updateProjectTabs();
            }
          }
        }
      });
    });

    const consoleCard = document.getElementById('viewport-console-card');
    const btnToggleConsole = document.getElementById('btn-toggle-console');
    const btnMinimizeConsole = document.getElementById('btn-minimize-console');

    if (btnToggleConsole && consoleCard) {
      btnToggleConsole.addEventListener('click', () => {
        consoleCard.classList.toggle('minimized');
        setTimeout(() => this.onResize(), 20);
      });
    }

    if (btnMinimizeConsole && consoleCard) {
      btnMinimizeConsole.addEventListener('click', () => {
        consoleCard.classList.add('minimized');
        setTimeout(() => this.onResize(), 20);
      });
    }

    const toggleFullscreen = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if (document.documentElement.webkitRequestFullscreen) {
          document.documentElement.webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      }
      setTimeout(() => {
        this.onResize();
        const tabViewport = document.getElementById('tab-viewport');
        if (tabViewport && tabViewport.classList.contains('active')) {
          canvasContainer.focus();
        }
      }, 60);
    };
    document.getElementById('btn-fullscreen')?.addEventListener('click', toggleFullscreen);
    document.getElementById('btn-tab-fullscreen')?.addEventListener('click', toggleFullscreen);

    const handleFullscreenChange = () => {
      setTimeout(() => {
        this.onResize();
        const tabViewport = document.getElementById('tab-viewport');
        if (tabViewport && tabViewport.classList.contains('active')) {
          canvasContainer.focus();
        }
      }, 50);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    document.addEventListener('visibilitychange', () => {
      if (!this.mobaState) return;
      if (document.visibilityState === 'hidden') {
        this.mobaState.inactive = true;
        this.log("Tab minimized/unfocused: Your hero is now INACTIVE. Incoming damage halved.", "info");
        if (this.mobaState.activePartyId && this.net) {
          this.net.send('moba:action', {
            partyId: this.mobaState.activePartyId,
            action: { type: 'set_inactive', playerId: this.net.localPlayerId, inactive: true }
          });
        }
      } else {
        this.mobaState.inactive = false;
        this.log("Tab focused: Your hero is active again!", "success");
        if (this.mobaState.activePartyId && this.net) {
          this.net.send('moba:action', {
            partyId: this.mobaState.activePartyId,
            action: { type: 'set_inactive', playerId: this.net.localPlayerId, inactive: false }
          });
        }
      }
    });

    window.addEventListener('resize', this.onResize.bind(this));
  }

  exportActiveMeshOBJ() {
    const raw = this.rawMeshes[this.state.activeMesh];
    if (!raw) return;

    let obj = `# Wavefront OBJ exported from Pure Web JS 3D Engine\n# Mesh: ${raw.name}\n`;
    for (let i = 0; i < raw.positions.length; i += 3) {
      obj += `v ${raw.positions[i].toFixed(4)} ${raw.positions[i + 1].toFixed(4)} ${raw.positions[i + 2].toFixed(4)}\n`;
    }
    for (let i = 0; i < raw.normals.length; i += 3) {
      obj += `vn ${raw.normals[i].toFixed(4)} ${raw.normals[i + 1].toFixed(4)} ${raw.normals[i + 2].toFixed(4)}\n`;
    }
    for (let i = 0; i < raw.uvs.length; i += 2) {
      obj += `vt ${raw.uvs[i].toFixed(4)} ${raw.uvs[i + 1].toFixed(4)}\n`;
    }
    for (let i = 0; i < raw.indices.length; i += 3) {
      const a = raw.indices[i] + 1;
      const b = raw.indices[i + 1] + 1;
      const c = raw.indices[i + 2] + 1;
      obj += `f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}\n`;
    }

    const blob = new Blob([obj], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${raw.name.toLowerCase()}_mesh.obj`;
    a.click();
    URL.revokeObjectURL(url);
    this.log(`Exported Wavefront OBJ: [${raw.name}.obj] (${(obj.length / 1024).toFixed(1)} KB)`, "success");
  }

  exportSnapshotPNG() {
    const url = this.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `killer_engine_preview_${Date.now()}.png`;
    a.click();
    this.log("High-resolution PNG render snapshot saved.", "success");
  }

  exportSceneJSON() {
    const data = {
      engine: "Killer Pure Web JS 3D Engine (WebGL2 / WebGPU Pipeline)",
      timestamp: new Date().toISOString(),
      activeDemo: this.state.demoScene,
      camera: {
        mode: this.state.cameraMode === 0 ? "OrbitArc" : "FirstPerson",
        yaw: this.state.camYaw,
        pitch: this.state.camPitch,
        radius: this.state.camRadius,
        position: Array.from(this.state.camPos),
        target: Array.from(this.state.camTarget)
      },
      material: {
        activeShader: this.state.activeShader,
        albedo: this.state.baseColor,
        roughness: this.state.roughness,
        metallic: this.state.metallic
      },
      geometry: {
        activeMeshId: this.state.activeMesh,
        meshName: this.rawMeshes[this.state.activeMesh]?.name,
        vertices: this.rawMeshes[this.state.activeMesh]?.positions.length / 3,
        triangles: this.rawMeshes[this.state.activeMesh]?.indices.length / 3
      }
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `killer_scene_manifest_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.log("Scene Manifest JSON config exported.", "success");
  }

  destroyDemoMemory(oldDemo, newDemo) {
    if (!oldDemo) return;
    this.log(`Purging and releasing demo memory for [${oldDemo}]...`, "info");

    if (this.speechAnnouncer) {
      this.speechAnnouncer.stop();
    }

    if (this.mobaAudioElement) {
      try {
        this.mobaAudioElement.pause();
        this.mobaAudioElement.src = '';
        this.mobaAudioElement.load();
      } catch (e) {}
      this.mobaAudioElement = null;
    }
    if (this._mobaAudioCtx && this._mobaAudioCtx.state !== 'closed') {
      try {
        this._mobaAudioCtx.suspend?.();
      } catch (e) {}
    }

    if (this.synth && typeof this.synth.stopAll === 'function') {
      this.synth.stopAll();
    }

    if (this.physicsWorker) {
      try {
        this.physicsWorker.terminate();
      } catch (e) {}
      this.physicsWorker = null;
      this._physicsWorkerTickPending = false;
    }

    if (typeof this.leaveRouletteMultiplayer === 'function') {
      try { this.leaveRouletteMultiplayer(); } catch (e) {}
    }
    if (typeof this.leavePlinkoMultiplayer === 'function') {
      try { this.leavePlinkoMultiplayer(); } catch (e) {}
    }
    if (typeof this.leaveMobaParty === 'function') {
      try { this.leaveMobaParty(); } catch (e) {}
    }
    if (typeof this.leavePongMultiplayer === 'function') {
      try { this.leavePongMultiplayer(); } catch (e) {}
    }

    if (this.mobaState || isMobaDemo(oldDemo)) {
      if (this.mobaState) {
        this.mobaState.playing = false;
        this.mobaState.projectiles = [];
        this.mobaState.creeps = [];
        this.mobaState.players = [];
        this.mobaState.lobbyHeroes = [];
        this.mobaState.plants = [];
        this.mobaState.vfxBursts = [];
        this.mobaState.combatTexts = [];
        this.mobaState.inventory = [null, null, null, null, null, null];
        this.mobaState = null;
      }
      const mobaHud = document.getElementById('moba-hud');
      if (mobaHud) mobaHud.style.display = 'none';
      const mobaStartupModal = document.getElementById('moba-startup-modal');
      if (mobaStartupModal) mobaStartupModal.style.display = 'none';
      const mobaStartupMenu = document.getElementById('moba-startup-menu');
      if (mobaStartupMenu) mobaStartupMenu.style.display = 'none';
      const mobaShop = document.getElementById('moba-shop-modal');
      if (mobaShop) mobaShop.style.display = 'none';
      const mobaResp = document.getElementById('moba-respawn-overlay');
      if (mobaResp) mobaResp.classList.add('hidden');
    }

    if (this.rouletteTimerInterval) {
      clearInterval(this.rouletteTimerInterval);
      this.rouletteTimerInterval = null;
    }
    if (this.rouletteState) {
      this.rouletteState.active = false;
      this.rouletteState.spinning = false;
      this.rouletteState.ball = null;
      this.rouletteState.trail = [];
      this.rouletteState = null;
    }
    this.rouletteChips = [];
    if (this.rouletteActors) {
      this.rouletteActors.forEach(a => { if (a) a.betTotal = 0; });
    }
    const rOverlay = document.getElementById('roulette-overlay');
    if (rOverlay) rOverlay.style.display = 'none';
    const rBanner = document.getElementById('roulette-banner');
    if (rBanner) rBanner.style.display = 'none';
    const rFab = document.getElementById('roulette-mobile-fab');
    if (rFab) rFab.style.display = 'none';
    const rBtn = document.getElementById('roulette-desktop-show-btn');
    if (rBtn) rBtn.style.display = 'none';

    if (this.gl) {
      if (this.rouletteTableTexture) {
        try { this.gl.deleteTexture(this.rouletteTableTexture); } catch (e) {}
        this.rouletteTableTexture = null;
      }
      if (this.rouletteWheelTexture) {
        try { this.gl.deleteTexture(this.rouletteWheelTexture); } catch (e) {}
        this.rouletteWheelTexture = null;
      }
      if (this.casinoFloorTexture) {
        try { this.gl.deleteTexture(this.casinoFloorTexture); } catch (e) {}
        this.casinoFloorTexture = null;
      }
    }

    if (this.plinkoState) {
      if (this.plinkoState.restoreTimeout) {
        clearTimeout(this.plinkoState.restoreTimeout);
        this.plinkoState.restoreTimeout = null;
      }
      this.plinkoState.balls = [];
      this.plinkoState.particles = [];
      this.plinkoState.shockwaveRings = [];
      this.plinkoState.pegs = [];
      this.plinkoState = null;
    }
    const plinkoOverlay = document.getElementById('plinko-overlay');
    if (plinkoOverlay) plinkoOverlay.style.display = 'none';
    const plinkoBanner = document.getElementById('plinko-banner');
    if (plinkoBanner) plinkoBanner.style.display = 'none';

    if (this.slotMachine) {
      this.slotMachine.coins = [];
      this.slotMachine.autoSpin = false;
      this.slotMachine = null;
    }

    if (this.puzzleState) {
      this.puzzleState = null;
    }

    if (this.bingoState) {
      if (this.bingoState.autoDrawTimer) {
        clearInterval(this.bingoState.autoDrawTimer);
        this.bingoState.autoDrawTimer = null;
      }
      this.bingoState.autoDraw = false;
      this.bingoState.balls = [];
      this.bingoState.drawnBalls = [];
      this.bingoState = null;
    }

    if (this.pongState) {
      this.pongState.active = false;
      this.pongState.gameStarted = false;
      this.pongState = null;
    }

    if (this.fpsAutoFireInterval) {
      clearInterval(this.fpsAutoFireInterval);
      this.fpsAutoFireInterval = null;
    }
    if (isFpsDemo(oldDemo)) {
      if (document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (e) {}
      }
      this.bots = [];
      this.active3DBots = [];
      this.projectiles = [];
      this.activeDecals = [];
      this.damageNumbers = [];
    }
    const fpsStartupOverlay = document.getElementById('fps-startup-overlay');
    if (fpsStartupOverlay && !isFpsDemo(newDemo)) {
      fpsStartupOverlay.style.display = 'none';
    }

    this.updateFPSOverlays();
    document.body.classList.remove('moba-active', 'roulette-active', 'plinko-active', 'fps-active', 'bingo-active', 'pong-active', 'slot-active');

    if (typeof window !== 'undefined' && window.gc) {
      try { window.gc(); } catch (e) {}
    }

    this.log(`Memory and transient state cleanly reclaimed for demo [${oldDemo}].`, "success");
  }

  onResize() {
    if (!this.containerEl) {
      this.containerEl = document.getElementById('canvas-container');
    }
    const container = this.containerEl;
    if (!container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 800;
    const maxDpr = (this.state.fpsCheapMaterial || isMobile) ? 1.0 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (this.canvas && (this.canvas.width !== targetW || this.canvas.height !== targetH)) {
      try {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      } catch (e) {
        if (this.offscreenCanvas) {
          this.offscreenCanvas.width = targetW;
          this.offscreenCanvas.height = targetH;
        }
      }
    }
  }

  renderLoop(timestamp) {
    if (this.running === false) return;
    try {
      const ds = this.state.demoScene || '';
      const isMoba = isMobaDemo(ds);
      if (!isMoba) {
        if (this.mobaAudioElement && !this.mobaAudioElement.paused) {
          this.mobaAudioElement.pause();
        }
      } else if (!this._mobaMusicInitialized && typeof this.initMobaMusic === 'function') {
        this.initMobaMusic();
      }

      const dt = Math.min((timestamp - this.lastTime) * 0.001, 0.1);
      this.lastTime = timestamp;

      if (this.skyPulseTimer > 0) {
        this.skyPulseTimer = Math.max(0, this.skyPulseTimer - dt * 2.0);
      }

      this.frameCount++;
      if (timestamp - this.lastFpsUpdate >= 500) {
        const fps = (this.frameCount * 1000) / (timestamp - this.lastFpsUpdate);
        const fpsEl = document.getElementById('fps-counter');
        if (fpsEl) fpsEl.textContent = `${fps.toFixed(1)} FPS`;
        const fpsStatusEl = document.getElementById('fps-counter-status');
        if (fpsStatusEl) fpsStatusEl.textContent = `${fps.toFixed(1)} FPS`;
        this.frameCount = 0;
        this.lastFpsUpdate = timestamp;
      }

      this.onResize();
      this.resizePostProcFBO();

      const gl = this.gl;
      const width = this.canvas.width;
      const height = this.canvas.height;

      const isMobaCheap = isMoba && Boolean(this.state.fpsCheapMaterial);
      const usePostProc = Boolean(
        !isMobaCheap &&
        this.sceneFbo &&
        this.postProcProg &&
        this.postProcProg.prog &&
        this.quadVao &&
        this.sceneColorTex &&
        this.sceneDepthTex
      );
      this._usePostProcActive = usePostProc;
      const targetFbo = usePostProc ? this.sceneFbo : null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
      gl.viewport(0, 0, width, height);

      gl.depthMask(true);
      gl.disable(gl.BLEND);

      const isMobaLobby = isMoba && (!this.mobaState || !this.mobaState.playing);
      if (isMobaLobby) {
        gl.clearColor(0.0, 0.0, 0.0, 1.0);
      } else if (isMoba) {
        gl.clearColor(0.005, 0.007, 0.012, 1.0);
      } else {
        gl.clearColor(0.04, 0.05, 0.07, 1.0);
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (this.state.depthTest) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
      } else {
        gl.disable(gl.DEPTH_TEST);
      }

      if (this.state.cullFace) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      } else {
        gl.disable(gl.CULL_FACE);
      }

      const aspect = width / (height || 1);
      Mat4.perspective(this.projMatrix, (45 * Math.PI) / 180, aspect, 0.1, 150.0);

      const isStandaloneDemo = isRouletteDemo(ds) || isMoba || isPlinkoDemo(ds) || isPongDemo(ds) || isBingoDemo(ds) || isSlidingPuzzleDemo(ds) || isSlotMachineDemo(ds);
      const isFpsMode = (this.state.cameraMode === 3 || this.state.cameraMode === 1) && !isStandaloneDemo;
      const isCharDemo = isCharacterDemo(ds) && !isFpsMode;
      const isFpsScene = isFpsDemo(ds) || (isFpsMode && !isCharDemo && !isStandaloneDemo);

      if (isFpsScene) {
        this.updateProjectilesAndDamage(dt, timestamp);
        this.updateElevators(dt);
        this.updateTeleporters(dt);
        this.updateHzbTelemetry(dt);
        this.tickNetworkSync(timestamp);
      }

      if (isMoba && typeof this.updateMobaGame === 'function') {
        this.updateMobaGame(dt);
      }

      if (isCharDemo) {
        const pc = this.playerController;
        let inForward = 0.0;
        let inRight = 0.0;
        if (this.state.keys.w) inForward -= 1.0;
        if (this.state.keys.s) inForward += 1.0;
        if (this.state.keys.a) inRight -= 1.0;
        if (this.state.keys.d) inRight += 1.0;

        if (this.joystickState && this.joystickState.active) {
          inForward += this.joystickState.dirY;
          inRight += this.joystickState.dirX;
        }

        const isSprinting = this.state.keys.shift;
        const targetSpeed = isSprinting ? pc.sprintSpeed : pc.walkSpeed;

        const inputMag = Math.hypot(inForward, inRight);
        let moveDirX = 0, moveDirZ = 0;

        if (inputMag > 0.001) {
          const normF = inForward / inputMag;
          const normR = inRight / inputMag;
          const sinY = Math.sin(this.state.camYaw);
          const cosY = Math.cos(this.state.camYaw);

          moveDirX = normR * cosY + normF * sinY;
          moveDirZ = -normR * sinY + normF * cosY;
          pc.yaw = Math.atan2(moveDirX, moveDirZ);
        }

        const targetVx = moveDirX * targetSpeed;
        const targetVz = moveDirZ * targetSpeed;
        const accel = pc.isGrounded ? 16.0 : 4.0;
        pc.velocity[0] += (targetVx - pc.velocity[0]) * Math.min(1.0, accel * dt);
        pc.velocity[2] += (targetVz - pc.velocity[2]) * Math.min(1.0, accel * dt);

        if (this.state.keys.space && pc.isGrounded) {
          pc.velocity[1] = pc.jumpForce;
          pc.isGrounded = false;
          if (this.speechAnnouncer) {
            this.speechAnnouncer.triggerActionVoice('jump');
          }
        } else {
          pc.velocity[1] += pc.gravity * dt;
        }

        pc.pos[0] += pc.velocity[0] * dt;
        pc.pos[1] += pc.velocity[1] * dt;
        pc.pos[2] += pc.velocity[2] * dt;

        const colResult = this.resolvePlayerCollision(pc.pos, pc.velocity, pc.characterRadius, pc.characterHeight);
        pc.isGrounded = colResult.isGrounded;

        const horizontalSpeed = Math.hypot(pc.velocity[0], pc.velocity[2]);
        if (!pc.isGrounded) {
          pc.state = pc.velocity[1] > 0 ? 'JUMPING' : 'FALLING';
          pc.activeAnim = 'Jump';
        } else if (horizontalSpeed > 6.0) {
          pc.state = 'SPRINTING';
          pc.activeAnim = 'Run';
          if (this.speechAnnouncer) this.speechAnnouncer.notifyPlayerMove();
        } else if (horizontalSpeed > 0.2) {
          pc.state = 'WALKING';
          pc.activeAnim = 'Walk';
          if (this.speechAnnouncer) this.speechAnnouncer.notifyPlayerMove();
        } else {
          pc.state = 'IDLE';
          pc.activeAnim = 'Idle';
        }

        pc.animTime += dt * (pc.activeAnim === 'Run' ? 2.2 : (pc.activeAnim === 'Walk' ? 1.4 : 0.8));
        this.sceneEntities[0].pos = [pc.pos[0], pc.pos[1], pc.pos[2]];

        if (pc.cameraViewMode === 'first-person') {
          this.state.camPos[0] = pc.pos[0];
          this.state.camPos[1] = pc.pos[1] + 1.6;
          this.state.camPos[2] = pc.pos[2];

          this.state.camTarget[0] = this.state.camPos[0] - Math.sin(this.state.camYaw) * Math.cos(this.state.camPitch);
          this.state.camTarget[1] = this.state.camPos[1] + Math.sin(this.state.camPitch);
          this.state.camTarget[2] = this.state.camPos[2] - Math.cos(this.state.camYaw) * Math.cos(this.state.camPitch);
        } else {
          const charLookAtY = pc.pos[1] + 1.2;
          this.state.camTarget[0] = pc.pos[0];
          this.state.camTarget[1] = charLookAtY;
          this.state.camTarget[2] = pc.pos[2];

          const camDist = pc.camDistance;
          const cosP = Math.cos(this.state.camPitch);
          const sinP = Math.sin(this.state.camPitch);
          const sinY = Math.sin(this.state.camYaw);
          const cosY = Math.cos(this.state.camYaw);

          this.state.camPos[0] = pc.pos[0] + sinY * cosP * camDist;
          this.state.camPos[1] = charLookAtY + sinP * camDist + 0.5;
          this.state.camPos[2] = pc.pos[2] + cosY * cosP * camDist;
        }

        Mat4.lookAt(this.viewMatrix, this.state.camPos, this.state.camTarget, this.upVec);

        const telemState = document.getElementById('telem-state');
        const telemGrounded = document.getElementById('telem-grounded');
        const telemSpeed = document.getElementById('telem-speed');
        const telemVy = document.getElementById('telem-vy');
        const telemAnim = document.getElementById('telem-anim');
        const telemCoyote = document.getElementById('telem-coyote');
        const telemPos = document.getElementById('telem-pos-vec');
        const telemRot = document.getElementById('telem-rot-vec');
        const telemNorm = document.getElementById('telem-normal-vec');

        if (telemState) {
          telemState.textContent = pc.state;
          telemState.style.color = pc.state === 'SPRINTING' ? '#06b6d4' : (pc.state === 'WALKING' ? '#3b82f6' : (pc.state === 'JUMPING' ? '#f59e0b' : '#94a3b8'));
        }
        if (telemGrounded) {
          telemGrounded.textContent = pc.isGrounded ? 'TRUE' : 'FALSE';
          telemGrounded.style.color = pc.isGrounded ? '#10b981' : '#f43f5e';
        }
        if (telemSpeed) telemSpeed.textContent = `${horizontalSpeed.toFixed(2)} m/s`;
        if (telemVy) telemVy.textContent = `${pc.velocity[1] >= 0 ? '+' : ''}${pc.velocity[1].toFixed(2)} m/s`;
        if (telemAnim) telemAnim.textContent = `${pc.activeAnim} (${(pc.animTime % 1.0).toFixed(2)}s)`;
        if (telemCoyote) telemCoyote.textContent = pc.isGrounded ? '0.150s (Ready)' : '0.000s';
        if (telemPos) telemPos.textContent = `Vec3(${pc.pos[0].toFixed(2)}, ${pc.pos[1].toFixed(2)}, ${pc.pos[2].toFixed(2)})`;
        if (telemRot) telemRot.textContent = `Yaw: ${(pc.yaw * 180 / Math.PI).toFixed(1)}° | Cam: ${(this.state.camYaw * 180 / Math.PI).toFixed(1)}°`;
        if (telemNorm) telemNorm.textContent = `Vec3(0.00, 1.00, 0.00)`;

        this.sceneEntities.forEach(ent => {
          const statusEl = document.getElementById(`col-status-${ent.id}`);
          if (statusEl) {
            if (ent.contact) {
              if (ent.trigger) {
                statusEl.innerHTML = `<span class="status-pill status-contact" style="background: rgba(6,182,212,0.2); color: #06b6d4; border-color: #06b6d4;">TRIGGER ACTIVE</span>`;
              } else if (ent.layer === 'Layer_Ground') {
                statusEl.innerHTML = `<span class="status-pill status-contact" style="background: rgba(16,185,129,0.2); color: #10b981; border-color: #10b981;">GROUND CONTACT</span>`;
              } else {
                statusEl.innerHTML = `<span class="status-pill status-contact" style="background: rgba(245,158,11,0.2); color: #f59e0b; border-color: #f59e0b;">OBSTACLE CONTACT</span>`;
              }
            } else {
              statusEl.innerHTML = `<span class="status-pill status-clear">CLEAR</span>`;
            }
          }
        });

      } else if (this.state.cameraMode === 0) {
        if (this.joystickState && this.joystickState.active && !isStandaloneDemo) {
          this.state.camYaw += this.joystickState.dirX * dt * 2.0;
          this.state.camPitch = Math.max(-1.45, Math.min(1.45, this.state.camPitch + this.joystickState.dirY * dt * 2.0));
        }

        const eyeX = this.state.camTarget[0] + this.state.camRadius * Math.cos(this.state.camPitch) * Math.sin(this.state.camYaw);
        const eyeY = this.state.camTarget[1] + this.state.camRadius * Math.sin(this.state.camPitch);
        const eyeZ = this.state.camTarget[2] + this.state.camRadius * Math.cos(this.state.camPitch) * Math.cos(this.state.camYaw);
        this.state.camPos[0] = eyeX;
        this.state.camPos[1] = eyeY;
        this.state.camPos[2] = eyeZ;

        Mat4.lookAt(this.viewMatrix, this.state.camPos, this.state.camTarget, this.upVec);
      } else {
        const cosP = Math.cos(this.state.camPitch);
        const sinP = Math.sin(this.state.camPitch);
        const cosY = Math.cos(this.state.camYaw);
        const sinY = Math.sin(this.state.camYaw);

        this.state.camFront[0] = -sinY * cosP;
        this.state.camFront[1] = sinP;
        this.state.camFront[2] = -cosY * cosP;

        const fLen = Math.hypot(this.state.camFront[0], this.state.camFront[1], this.state.camFront[2]) || 1;
        this.state.camFront[0] /= fLen;
        this.state.camFront[1] /= fLen;
        this.state.camFront[2] /= fLen;

        this.state.camRight[0] = cosY;
        this.state.camRight[1] = 0;
        this.state.camRight[2] = -sinY;
        const rLen = Math.hypot(this.state.camRight[0], this.state.camRight[2]) || 1;
        this.state.camRight[0] /= rLen;
        this.state.camRight[2] /= rLen;

        let joyF = 0, joyR = 0;
        if (this.joystickState && this.joystickState.active) {
          joyF = this.joystickState.dirY;
          joyR = this.joystickState.dirX;
        }

        const fwdX = -sinY;
        const fwdZ = -cosY;
        const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
        const normFwdX = fwdX / fwdLen;
        const normFwdZ = fwdZ / fwdLen;

        const hasteMult = (this.activePowerups && this.activePowerups.haste && this.activePowerups.haste.active) ? 1.45 : 1.0;
        const moveSpeed = this.state.moveSpeed * (this.state.keys.shift ? 2.2 : 1.0) * hasteMult * dt;
        if (this.state.keys.w || joyF < -0.2) {
          if (this.state.cameraMode === 2) {
            this.state.camPos[0] += this.state.camFront[0] * moveSpeed;
            this.state.camPos[1] += this.state.camFront[1] * moveSpeed;
            this.state.camPos[2] += this.state.camFront[2] * moveSpeed;
          } else {
            this.state.camPos[0] += normFwdX * moveSpeed;
            this.state.camPos[2] += normFwdZ * moveSpeed;
          }
        }
        if (this.state.keys.s || joyF > 0.2) {
          if (this.state.cameraMode === 2) {
            this.state.camPos[0] -= this.state.camFront[0] * moveSpeed;
            this.state.camPos[1] -= this.state.camFront[1] * moveSpeed;
            this.state.camPos[2] -= this.state.camFront[2] * moveSpeed;
          } else {
            this.state.camPos[0] -= normFwdX * moveSpeed;
            this.state.camPos[2] -= normFwdZ * moveSpeed;
          }
        }
        if (this.state.keys.d || joyR > 0.2) {
          this.state.camPos[0] += this.state.camRight[0] * moveSpeed;
          this.state.camPos[2] += this.state.camRight[2] * moveSpeed;
        }
        if (this.state.keys.a || joyR < -0.2) {
          this.state.camPos[0] -= this.state.camRight[0] * moveSpeed;
          this.state.camPos[2] -= this.state.camRight[2] * moveSpeed;
        }

        const isPlayerMoving = this.state.keys.w || this.state.keys.s || this.state.keys.a || this.state.keys.d ||
                               (this.joystickState && this.joystickState.active && (Math.abs(joyF) > 0.15 || Math.abs(joyR) > 0.15));
        if (isPlayerMoving && this.speechAnnouncer) {
          this.speechAnnouncer.notifyPlayerMove();
        }

        if (this.state.cameraMode === 2) {
          if (this.state.keys.e || this.state.keys.space) this.state.camPos[1] += moveSpeed;
          if (this.state.keys.q) this.state.camPos[1] -= moveSpeed;
        } else {
          const jumpForce = this.playerController ? this.playerController.jumpForce : 8.5;
          const gravity = this.playerController ? this.playerController.gravity : -22.0;

          if (this.state.keys.space && this.state.fpsIsGrounded) {
            this.state.fpsVelocityY = jumpForce;
            this.state.fpsIsGrounded = false;
            if (this.speechAnnouncer) this.speechAnnouncer.triggerActionVoice('jump');
          } else if (!this.state.fpsIsGrounded) {
            this.state.fpsVelocityY += gravity * dt;
          }

          this.state.camPos[1] += this.state.fpsVelocityY * dt;

          const eyeHeight = 1.7;
          const feetPos = [this.state.camPos[0], this.state.camPos[1] - eyeHeight, this.state.camPos[2]];
          const fpsVel = [0, this.state.fpsVelocityY, 0];
          const colRadius = 0.55;
          const colResult = this.resolvePlayerCollision(feetPos, fpsVel, colRadius, 1.8);

          this.state.camPos[0] = feetPos[0];
          this.state.camPos[2] = feetPos[2];
          this.state.camPos[1] = feetPos[1] + eyeHeight;
          this.state.fpsVelocityY = fpsVel[1];
          this.state.fpsIsGrounded = colResult.isGrounded;

          if (this.state.fpsIsGrounded && this.state.fpsVelocityY < 0) {
            this.state.fpsVelocityY = 0;
          }
        }

        this.state.camTarget[0] = this.state.camPos[0] + this.state.camFront[0];
        this.state.camTarget[1] = this.state.camPos[1] + this.state.camFront[1];
        this.state.camTarget[2] = this.state.camPos[2] + this.state.camFront[2];

        Mat4.lookAt(this.viewMatrix, this.state.camPos, this.state.camTarget, this.upVec);
      }

      Mat4.multiply(this.viewProjMatrix, this.projMatrix, this.viewMatrix);

      let activeShaderIdx = this.state.activeShader;
      if (activeShaderIdx < 0 || activeShaderIdx >= this.programs.length) {
        activeShaderIdx = 0;
      }
      const progInfo = this.programs[activeShaderIdx] || this.programs[0];
      if (!progInfo) {
        requestAnimationFrame(this._renderLoopBound);
        return;
      }

      gl.useProgram(progInfo.prog);
      gl.uniformMatrix4fv(progInfo.uViewProj, false, this.viewProjMatrix);
      if (progInfo.uCamPos) gl.uniform3fv(progInfo.uCamPos, this.state.camPos);
      if (progInfo.uTime) gl.uniform1f(progInfo.uTime, timestamp * 0.001);

      if (!isMoba) {
        this.setupDefaultSceneLighting(progInfo);
      }

      this._pointLightsList.length = 0;
      this._spotLightsList.length = 0;

      const numEntities = this.sceneEntities ? this.sceneEntities.length : 0;
      for (let i = 0; i < numEntities; i++) {
        const ent = this.sceneEntities[i];
        if (ent.isLight || ent.layer === 'Layer_Light') {
          if (ent.lightType === 'spot' && this._spotLightsList.length < 4) {
            this._spotLightsList.push(ent);
          } else if ((ent.lightType === 'point' || !ent.lightType) && this._pointLightsList.length < 6) {
            this._pointLightsList.push(ent);
          }
        }
      }

      if (progInfo.uNumPointLights) {
        gl.uniform1i(progInfo.uNumPointLights, this._pointLightsList.length);
        for (let i = 0; i < 6; i++) {
          const u = progInfo.pointLights ? progInfo.pointLights[i] : null;
          if (!u) continue;
          if (i < this._pointLightsList.length) {
            const l = this._pointLightsList[i];
            if (u.pos) gl.uniform3fv(u.pos, l.pos);
            if (u.color) gl.uniform3fv(u.color, l.color || [1, 1, 1]);
            if (u.intensity) gl.uniform1f(u.intensity, l.intensity !== undefined ? l.intensity : 15.0);
            if (u.radius) gl.uniform1f(u.radius, l.radius !== undefined ? l.radius : 10.0);
          } else {
            if (u.intensity) gl.uniform1f(u.intensity, 0.0);
          }
        }
      }

      if (progInfo.uNumSpotLights) {
        gl.uniform1i(progInfo.uNumSpotLights, this._spotLightsList.length);
        for (let i = 0; i < 4; i++) {
          const u = progInfo.spotLights ? progInfo.spotLights[i] : null;
          if (!u) continue;
          if (i < this._spotLightsList.length) {
            const l = this._spotLightsList[i];
            if (!l.target && l.pos && l.lightDir) {
              l.target = [l.pos[0] + l.lightDir[0] * 6.0, l.pos[1] + l.lightDir[1] * 6.0, l.pos[2] + l.lightDir[2] * 6.0];
            }
            let dir = l.lightDir;
            if (l.target && l.pos) {
              dir = [l.target[0] - l.pos[0], l.target[1] - l.pos[1], l.target[2] - l.pos[2]];
            } else if (!dir) {
              dir = [0, -1, 0];
            }
            const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
            this._spotNormDir[0] = dir[0] / len;
            this._spotNormDir[1] = dir[1] / len;
            this._spotNormDir[2] = dir[2] / len;
            l.lightDir = [this._spotNormDir[0], this._spotNormDir[1], this._spotNormDir[2]];

            if (u.pos) gl.uniform3fv(u.pos, l.pos);
            if (u.dir) gl.uniform3fv(u.dir, this._spotNormDir);
            if (u.color) gl.uniform3fv(u.color, l.color || [1, 1, 1]);
            if (u.intensity) gl.uniform1f(u.intensity, l.intensity !== undefined ? l.intensity : 20.0);
            if (u.cutoff) gl.uniform1f(u.cutoff, l.spotCutoff !== undefined ? l.spotCutoff : Math.cos(35 * Math.PI / 180));
            if (u.outerCutoff) gl.uniform1f(u.outerCutoff, l.outerCutoff !== undefined ? l.outerCutoff : Math.cos(45 * Math.PI / 180));
          } else {
            if (u.intensity) gl.uniform1f(u.intensity, 0.0);
          }
        }
      }

      if (isCharDemo) {
        const cubeMesh = this.meshBuffers[1];
        const sphereMesh = this.meshBuffers[0];
        const icosaMesh = this.meshBuffers[4];
        const pyramidMesh = this.meshBuffers[9];

        this.renderSkyDome(gl, this.viewProjMatrix, this.state.camPos, timestamp);
        gl.useProgram(progInfo.prog);

        this.sceneEntities.forEach(ent => {
          if (ent.id === 0) return;

          let meshToDraw = cubeMesh;
          if (ent.collider && ent.collider.includes('Sphere')) meshToDraw = sphereMesh;
          else if (ent.meshType === 'pyramid' || (ent.collider && ent.collider.includes('Pyramid'))) meshToDraw = pyramidMesh;
          else if (ent.trigger) meshToDraw = icosaMesh;

          if (!meshToDraw) return;
          gl.bindVertexArray(meshToDraw.vao);

          const posX = ent.pos[0];
          const posY = ent.pos[1];
          const posZ = ent.pos[2];
          const scaX = ent.scale[0];
          const scaY = ent.scale[1];
          const scaZ = ent.scale[2];

          let rotY = 0;
          let floatY = posY;
          if (ent.trigger) {
            rotY = timestamp * 0.002;
            floatY = posY + Math.sin(timestamp * 0.003 + ent.id) * 0.15;
          }

          const cosR = Math.cos(rotY);
          const sinR = Math.sin(rotY);

          this.instanceMatrix[0] = cosR * scaX;
          this.instanceMatrix[1] = 0;
          this.instanceMatrix[2] = -sinR * scaX;
          this.instanceMatrix[3] = 0;

          this.instanceMatrix[4] = 0;
          this.instanceMatrix[5] = scaY;
          this.instanceMatrix[6] = 0;
          this.instanceMatrix[7] = 0;

          this.instanceMatrix[8] = sinR * scaZ;
          this.instanceMatrix[9] = 0;
          this.instanceMatrix[10] = cosR * scaZ;
          this.instanceMatrix[11] = 0;

          this.instanceMatrix[12] = posX;
          this.instanceMatrix[13] = floatY;
          this.instanceMatrix[14] = posZ;
          this.instanceMatrix[15] = 1;

          Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

          const mat = (ent.materialKey && FILAMENT_MATERIALS_CATALOG[ent.materialKey]) || null;
          const matType = mat ? (mat.matTypeId !== undefined ? mat.matTypeId : 0) : 0;
          const noiseScale = mat ? (mat.noiseScale || 1.0) : 1.0;
          const clearCoat = mat ? (mat.clearCoat || 0.0) : 0.0;
          const anisotropy = mat ? (mat.anisotropy || 0.0) : 0.0;
          const bumpStrength = mat ? (mat.bumpStrength || 0.0) : 0.0;

          const texKey = (mat && mat.textureKey) ? mat.textureKey : null;
          const texObj = (texKey && this.textureCatalog) ? this.textureCatalog[texKey] : null;
          this.bindMaterialTextures(progInfo, texObj);

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, ent.color);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, ent.roughness !== undefined ? ent.roughness : 0.35);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, ent.metallic !== undefined ? ent.metallic : 0.8);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
          if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, noiseScale);
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
          if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, anisotropy);
          if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, bumpStrength);

          gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
        });

        const pc = this.playerController;
        const isThirdPerson = this.state.cameraMode === 0 && pc && pc.cameraViewMode !== 'first-person';
        if (isThirdPerson && pc) {
          const charPos = pc.pos;
          const charYaw = pc.yaw;
          const animT = pc.animTime;
          const swingAngle = Math.sin(animT * 6.0) * (pc.activeAnim === 'Run' ? 0.75 : (pc.activeAnim === 'Walk' ? 0.45 : 0.05));

          const drawPart = (mesh, offsetX, offsetY, offsetZ, sizeX, sizeY, sizeZ, color, rough, metal, pitch = 0, pMatType = 0, pClearCoat = 0.15) => {
            if (!mesh) return;
            gl.bindVertexArray(mesh.vao);

            const cy = Math.cos(charYaw);
            const sy = Math.sin(charYaw);
            const cp = Math.cos(pitch);
            const sp = Math.sin(pitch);

            const wx = charPos[0] + (offsetX * cy + offsetZ * sy);
            const wy = charPos[1] + offsetY;
            const wz = charPos[2] + (-offsetX * sy + offsetZ * cy);

            this.instanceMatrix[0] = cy * sizeX;
            this.instanceMatrix[1] = 0;
            this.instanceMatrix[2] = -sy * sizeX;
            this.instanceMatrix[3] = 0;

            this.instanceMatrix[4] = -sy * sp * sizeY;
            this.instanceMatrix[5] = cp * sizeY;
            this.instanceMatrix[6] = -cy * sp * sizeY;
            this.instanceMatrix[7] = 0;

            this.instanceMatrix[8] = sy * cp * sizeZ;
            this.instanceMatrix[9] = sp * sizeZ;
            this.instanceMatrix[10] = cy * cp * sizeZ;
            this.instanceMatrix[11] = 0;

            this.instanceMatrix[12] = wx;
            this.instanceMatrix[13] = wy;
            this.instanceMatrix[14] = wz;
            this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, pMatType);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, pClearCoat);
            if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);

            gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
          };

          if (this.soldierMesh) {
            if (this.soldierSkeletonData) {
              const isMoving = Math.hypot(pc.velocity[0], pc.velocity[2]) > 0.25;
              const animName = isMoving ? 'walk' : 'idle';
              const skinMatrices = this.evaluateSoldierSkeleton(pc.animTime || timestamp * 0.002, animName);
              if (skinMatrices) {
                this.updateSoldierMeshBuffer(skinMatrices);
              }
            }
            this.drawBotMeshPart(progInfo, this.soldierMesh, charPos, charYaw, 0, 0, 0, 1.0, 1.0, 1.0, [0.95, 0.95, 0.98], 0.35, 0.2, 0, 0.1);
          } else {
            drawPart(cubeMesh, 0, 1.1, 0, 0.45, 0.6, 0.25, [0.15, 0.45, 0.95], 0.25, 0.85, 0, 3, 0.5);
            drawPart(sphereMesh, 0, 1.65, 0, 0.28, 0.28, 0.28, [0.95, 0.75, 0.60], 0.35, 0.10, 0, 0, 0.0);
            drawPart(cubeMesh, 0, 1.68, 0.2, 0.24, 0.12, 0.1, [0.06, 0.85, 0.95], 0.05, 0.95, 0, 11, 0.9);
            drawPart(cubeMesh, -0.32, 1.05 + Math.sin(swingAngle) * 0.1, Math.sin(swingAngle) * 0.3, 0.15, 0.5, 0.15, [0.15, 0.45, 0.95], 0.25, 0.85, swingAngle, 3, 0.3);
            drawPart(cubeMesh, 0.32, 1.05 - Math.sin(swingAngle) * 0.1, -Math.sin(swingAngle) * 0.3, 0.15, 0.5, 0.15, [0.15, 0.45, 0.95], 0.25, 0.85, -swingAngle, 3, 0.3);
            drawPart(cubeMesh, -0.16, 0.45 - Math.sin(swingAngle) * 0.08, -Math.sin(swingAngle) * 0.35, 0.18, 0.6, 0.18, [0.12, 0.15, 0.20], 0.45, 0.30, -swingAngle * 0.8, 5, 0.8);
            drawPart(cubeMesh, 0.16, 0.45 + Math.sin(swingAngle) * 0.08, Math.sin(swingAngle) * 0.35, 0.18, 0.6, 0.18, [0.12, 0.15, 0.20], 0.45, 0.30, swingAngle * 0.8, 5, 0.8);
          }
        }
      } else if (isFpsScene) {
        const cubeMesh = this.meshBuffers[1];
        const sphereMesh = this.meshBuffers[0];
        const icosaMesh = this.meshBuffers[4];
        const pyramidMesh = this.meshBuffers[9];

        this.renderSkyDome(gl, this.viewProjMatrix, this.state.camPos, timestamp);
        gl.useProgram(progInfo.prog);

        const numSceneEnts = this.sceneEntities ? this.sceneEntities.length : 0;
        for (let i = 0; i < numSceneEnts; i++) {
          const ent = this.sceneEntities[i];
          if (ent.id === 0) continue;

          let meshToDraw = cubeMesh;
          if (ent.collider && ent.collider.includes('Sphere')) meshToDraw = sphereMesh;
          else if (ent.meshType === 'pyramid' || (ent.collider && ent.collider.includes('Pyramid'))) meshToDraw = pyramidMesh;
          else if (ent.trigger) meshToDraw = icosaMesh;

          if (!meshToDraw) continue;
          gl.bindVertexArray(meshToDraw.vao);

          const posX = ent.pos[0], posY = ent.pos[1], posZ = ent.pos[2];
          const scaX = ent.scale[0], scaY = ent.scale[1], scaZ = ent.scale[2];

          this.instanceMatrix[0] = scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = scaZ; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = posZ; this.instanceMatrix[15] = 1;

          Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

          const mat = (ent.materialKey && FILAMENT_MATERIALS_CATALOG[ent.materialKey]) || null;
          const matType = mat ? (mat.matTypeId !== undefined ? mat.matTypeId : 0) : 0;
          const noiseScale = mat ? (mat.noiseScale || 1.0) : 1.0;
          const clearCoat = mat ? (mat.clearCoat || 0.0) : 0.0;
          const bumpStrength = mat ? (mat.bumpStrength || 0.0) : 0.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, ent.color);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, ent.roughness !== undefined ? ent.roughness : 0.4);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, ent.metallic !== undefined ? ent.metallic : 0.3);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
          if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, noiseScale);
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
          if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, bumpStrength);

          gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        const numDmgActors = this.damageActors ? this.damageActors.length : 0;
        for (let i = 0; i < numDmgActors; i++) {
          const actor = this.damageActors[i];
          let meshToDraw = cubeMesh;
          if (actor.collider && actor.collider.includes('Sphere')) meshToDraw = sphereMesh;

          if (!meshToDraw) continue;
          gl.bindVertexArray(meshToDraw.vao);

          const posX = actor.pos[0];
          let posY = actor.pos[1];
          const posZ = actor.pos[2];
          const scaX = actor.scale[0];
          let scaY = actor.scale[1];
          const scaZ = actor.scale[2];

          let rotY = 0;
          if (actor.name.includes('Drone') && actor.alive) {
            posY += Math.sin(timestamp * 0.003 + actor.id) * 0.25;
            rotY = timestamp * 0.0015;
          } else if (actor.name.includes('Sphere') && actor.alive) {
            rotY = timestamp * 0.002;
          }

          const cosR = Math.cos(rotY);
          const sinR = Math.sin(rotY);
          if (!actor.alive) scaY *= 0.35;

          this.instanceMatrix[0] = cosR * scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * scaX; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinR * scaZ; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * scaZ; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = posZ; this.instanceMatrix[15] = 1;

          Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

          let drawColor = actor.color;
          let actMatType = 0, actBump = 0.0, actNoise = 1.0;

          if (actor.name.includes('Drone')) { actMatType = 3; actBump = 1.2; }
          else if (actor.name.includes('Monolith')) { actMatType = 2; actBump = 2.4; actNoise = 16.0; }
          else if (actor.name.includes('Sphere')) { actMatType = 7; actBump = 2.0; actNoise = 20.0; }
          else if (actor.name.includes('Crate')) { actMatType = 1; actBump = 1.6; actNoise = 22.0; }

          if (!actor.alive) {
            drawColor = [0.25, 0.25, 0.28];
            actMatType = 6;
            actBump = 2.0;
          } else if (actor.hitFlashTimer > 0) {
            drawColor = [1.0, 0.35, 0.35];
          }

          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, drawColor);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, actor.alive ? 0.20 : 0.85);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, actor.alive ? 0.90 : 0.10);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, actMatType);
          if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, actNoise);
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
          if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, actBump);

          gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        if (sphereMesh && this.projectilePool) {
          gl.bindVertexArray(sphereMesh.vao);
          const numProj = this.projectilePool.length;
          for (let pi = 0; pi < numProj; pi++) {
            const p = this.projectilePool[pi];
            if (!p.active) continue;

            const r = p.radius || 0.18;
            this.instanceMatrix[0] = r; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = r; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = r; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = p.pos[0]; this.instanceMatrix[13] = p.pos[1]; this.instanceMatrix[14] = p.pos[2]; this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, p.color);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        if (this.active3DBots && cubeMesh && sphereMesh) {
          const numBots = this.active3DBots.length;
          for (let bi = 0; bi < numBots; bi++) {
            const bot = this.active3DBots[bi];
            if (!bot.alive && bot.respawnTimer < 1.2) continue;

            if (bot.alive) {
              const dx = this.state.camPos[0] - bot.pos[0];
              const dy = (this.state.camPos[1] - 0.2) - (bot.pos[1] + 1.2);
              const dz = this.state.camPos[2] - bot.pos[2];
              const dist = Math.hypot(dx, dz);
              if (dist > 0.05) {
                const targetYaw = Math.atan2(dx, dz);
                let diff = targetYaw - (bot.yaw || 0);
                while (diff < -Math.PI) diff += Math.PI * 2;
                while (diff > Math.PI) diff -= Math.PI * 2;
                bot.yaw = (bot.yaw || 0) + diff * 0.25;
                const targetPitch = Math.max(-0.6, Math.min(0.6, Math.atan2(-dy, dist)));
                bot.pitch = (bot.pitch || 0) + (targetPitch - (bot.pitch || 0)) * 0.25;
              }
            }

            const charYaw = bot.yaw || 0;
            const charPitch = bot.pitch || 0;
            const charPos = bot.pos;
            const swingAngle = Math.sin(timestamp * 0.008 + bot.id) * 0.45;
            const drawCol = bot.hitFlashTimer > 0 ? [1.0, 0.3, 0.3] : (bot.alive ? bot.color : [0.6, 0.2, 0.2]);

            if (this.soldierMesh) {
              if (this.soldierSkeletonData) {
                let skinMatrices = null;
                if (!bot.alive) {
                  const deathTime = Math.min(2.35, Math.max(0, 4.0 - bot.respawnTimer));
                  skinMatrices = this.evaluateSoldierSkeleton(deathTime, 'dead');
                } else {
                  const animTime = timestamp * 0.0012 + bot.id * 1.35;
                  const isMoving = Math.hypot(bot.velocity[0], bot.velocity[2]) > 0.25;
                  const isAttacking = bot.fireTimer < 0.35;
                  const animToPlay = isAttacking ? 'attack' : (isMoving ? 'walk' : 'idle');
                  skinMatrices = this.evaluateSoldierSkeleton(animTime, animToPlay);
                }
                if (skinMatrices) {
                  this.updateSoldierMeshBuffer(skinMatrices);
                }
              }
              const isMoving = bot.alive && Math.hypot(bot.velocity[0], bot.velocity[2]) > 0.25;
              const bob = isMoving ? Math.abs(Math.sin(timestamp * 0.008 + bot.id)) * 0.08 : 0;
              this.drawBotMeshPart(progInfo, this.soldierMesh, charPos, charYaw, 0, bob, 0, 1.0, 1.0, 1.0, drawCol, 0.3, 0.1, 3, 0.1, charPitch);
            } else {
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0, 1.1, 0, 0.45, 0.6, 0.25, drawCol, 0.25, 0.85, 3, 0.5, charPitch);
              this.drawBotMeshPart(progInfo, sphereMesh, charPos, charYaw, 0, 1.65, 0, 0.28, 0.28, 0.28, [0.85, 0.85, 0.88], 0.35, 0.10, 0, 0.0, charPitch);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0, 1.68, 0.2, 0.24, 0.12, 0.1, [0.06, 0.85, 0.95], 0.05, 0.95, 12, 0.9, charPitch);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, -0.32, 1.05 + Math.sin(swingAngle) * 0.08, Math.sin(swingAngle) * 0.2, 0.15, 0.5, 0.15, drawCol, 0.25, 0.85, 3, 0.3, charPitch);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.32, 1.05 - Math.sin(swingAngle) * 0.08, -Math.sin(swingAngle) * 0.2, 0.15, 0.5, 0.15, drawCol, 0.25, 0.85, 3, 0.3, charPitch);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, -0.16, 0.45 - Math.sin(swingAngle) * 0.06, -Math.sin(swingAngle) * 0.25, 0.18, 0.6, 0.18, [0.15, 0.18, 0.22], 0.45, 0.30, 5, 0.8, 0);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.16, 0.45 + Math.sin(swingAngle) * 0.06, Math.sin(swingAngle) * 0.25, 0.18, 0.6, 0.18, [0.15, 0.18, 0.22], 0.45, 0.30, 5, 0.8, 0);
              this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.35, 1.1, 0.35, 0.12, 0.15, 0.60, [0.2, 0.2, 0.25], 0.15, 0.9, 3, 0.2, charPitch);
            }
          }
        }

        if (this.botProjectilePool && sphereMesh) {
          gl.bindVertexArray(sphereMesh.vao);
          const numBotProj = this.botProjectilePool.length;
          for (let bpi = 0; bpi < numBotProj; bpi++) {
            const bp = this.botProjectilePool[bpi];
            if (!bp.active) continue;
            const r = bp.radius || 0.22;
            this.instanceMatrix[0] = r; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = r; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = r; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = bp.pos[0]; this.instanceMatrix[13] = bp.pos[1]; this.instanceMatrix[14] = bp.pos[2]; this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, bp.color || [1, 0.2, 0.2]);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        if (this.bloodParticlePool && sphereMesh) {
          gl.bindVertexArray(sphereMesh.vao);
          const numP = this.bloodParticlePool.length;
          for (let pi = 0; pi < numP; pi++) {
            const bp = this.bloodParticlePool[pi];
            if (!bp.active) continue;

            const lifeFrac = Math.max(0.01, 1.0 - (bp.age / bp.lifetime));
            const r = bp.size * lifeFrac;

            this.instanceMatrix[0] = r; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = r; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = r; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = bp.pos[0]; this.instanceMatrix[13] = bp.pos[1]; this.instanceMatrix[14] = bp.pos[2]; this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

            const col = [bp.color[0] * lifeFrac, bp.color[1] * lifeFrac, bp.color[2] * lifeFrac];
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, col);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.45);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 3);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.5);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        if (this.itemPickups && this.itemPickups.length > 0) {
          const torusMesh = this.meshBuffers[3];
          const numItems = this.itemPickups.length;
          for (let i = 0; i < numItems; i++) {
            const item = this.itemPickups[i];
            if (!item.active) continue;

            let meshToDraw = cubeMesh;
            if (item.meshType === 'sphere' && sphereMesh) meshToDraw = sphereMesh;
            else if (item.meshType === 'torus' && torusMesh) meshToDraw = torusMesh;
            else if (item.meshType === 'icosa' && icosaMesh) meshToDraw = icosaMesh;
            else if (item.meshType === 'cube' && cubeMesh) meshToDraw = cubeMesh;

            if (!meshToDraw) continue;
            gl.bindVertexArray(meshToDraw.vao);

            const rotY = timestamp * 0.0028 + (item.id * 1.3);
            const floatY = item.pos[1] + Math.sin(timestamp * 0.0035 + item.id) * 0.12;
            const cosR = Math.cos(rotY);
            const sinR = Math.sin(rotY);
            const scaX = item.scale[0] || 0.45;
            const scaY = item.scale[1] || 0.45;
            const scaZ = item.scale[2] || 0.45;

            this.instanceMatrix[0] = cosR * scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * scaX; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sinR * scaZ; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * scaZ; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = item.pos[0]; this.instanceMatrix[13] = floatY; this.instanceMatrix[14] = item.pos[2]; this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, item.color || [1, 1, 1]);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.85);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.8);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
            gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        if (this.spawnPoints && this.spawnPoints.length > 0 && cubeMesh) {
          gl.bindVertexArray(cubeMesh.vao);
          const numSpawn = this.spawnPoints.length;
          for (let i = 0; i < numSpawn; i++) {
            const sp = this.spawnPoints[i];
            this.instanceMatrix[0] = 0.9; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.9; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = sp.pos[0]; this.instanceMatrix[13] = sp.pos[1] + 0.02; this.instanceMatrix[14] = sp.pos[2]; this.instanceMatrix[15] = 1;

            Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, [0.20, 0.65, 0.95]);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.2);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.9);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 11);
            if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 20.0);
            if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
            if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
            gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        if (cubeMesh && sphereMesh) {
          const bobT = this.weaponState ? this.weaponState.bobTimer : 0;
          const recoil = this.weaponState ? this.weaponState.recoil : 0;
          const mFlash = this.weaponState ? this.weaponState.muzzleFlash : 0;

          const bobX = Math.cos(bobT * 0.5) * 0.012;
          const bobY = Math.sin(bobT) * 0.008;

          const cF = this.state.camFront;
          const cR = this.state.camRight;
          this._cUp[0] = cR[1] * cF[2] - cR[2] * cF[1];
          this._cUp[1] = cR[2] * cF[0] - cR[0] * cF[2];
          this._cUp[2] = cR[0] * cF[1] - cR[1] * cF[0];

          const forwardDist = 0.42 - recoil * 0.05;
          const rightDist = 0.17 + bobX;
          const upDist = -0.13 + bobY + recoil * 0.015;

          this._gunAnchor[0] = this.state.camPos[0] + cF[0] * forwardDist + cR[0] * rightDist + this._cUp[0] * upDist;
          this._gunAnchor[1] = this.state.camPos[1] + cF[1] * forwardDist + cR[1] * rightDist + this._cUp[1] * upDist;
          this._gunAnchor[2] = this.state.camPos[2] + cF[2] * forwardDist + cR[2] * rightDist + this._cUp[2] * upDist;

          const wColor = this.weaponConfig ? this.weaponConfig.color : [0.06, 0.85, 0.95];

          this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.0, 0.0, 0.0, 0.065, 0.075, 0.22, [0.12, 0.14, 0.18], 0.30, 0.85, 5, 45.0, 0.9, 1.6);
          this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, -0.05, 0.0, -0.065, 0.045, 0.08, 0.05, [0.08, 0.09, 0.12], 0.60, 0.20, 14, 28.0, 0.1, 1.8);
          this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.14, 0.0, 0.015, 0.045, 0.045, 0.16, [0.18, 0.22, 0.28], 0.20, 0.95, 3, 35.0, 0.0, 1.4);
          this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.02, 0.0, 0.028, 0.035, 0.035, 0.12, wColor, 0.05, 0.95, 12, 1.0, 0.0, 0.0);
          this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.23, 0.0, 0.015, 0.055, 0.055, 0.04, [0.30, 0.32, 0.38], 0.15, 0.95, 3, 35.0, 0.0, 1.2);

          if (mFlash > 0.05) {
            const flashScale = 0.08 * mFlash;
            this.drawGunPart(progInfo, sphereMesh, this._gunAnchor, cF, cR, this._cUp, 0.28, 0.0, 0.015, flashScale, flashScale, flashScale, [1.0, 0.95, 0.6], 0.0, 1.0, 12, 1.0, 0.0, 0.0);
          }
        }
      } else if (isMatrixDemo(ds)) {
        const mesh = this.meshBuffers[this.state.activeMesh];
        if (mesh) {
          gl.bindVertexArray(mesh.vao);
          const rows = 5, cols = 5;
          const spacing = 1.35;
          const offsetX = (cols - 1) * spacing * 0.5;
          const offsetY = (rows - 1) * spacing * 0.5;
          const angle = (this.state.rotationAngle || 0);
          const cosY = Math.cos(angle * 0.5), sinY = Math.sin(angle * 0.5);

          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
          if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
          if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
          if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);

          for (let r = 0; r < rows; r++) {
            const roughness = 0.05 + (r / (rows - 1)) * 0.95;
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, roughness);

            for (let c = 0; c < cols; c++) {
              const metallic = c / (cols - 1);
              if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metallic);
              if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this.gridColor);

              const posX = c * spacing - offsetX;
              const posY = (rows - 1 - r) * spacing - offsetY;

              this.instanceMatrix[0] = cosY * 0.65; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinY * 0.65; this.instanceMatrix[3] = 0;
              this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.65; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
              this.instanceMatrix[8] = sinY * 0.65; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosY * 0.65; this.instanceMatrix[11] = 0;
              this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1;

              Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
              gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
              if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
              gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
            }
          }
        }
      } else if (isSlotMachineDemo(ds)) {
        if (typeof this.updateSlotMachinePhysics === 'function') this.updateSlotMachinePhysics(dt);
        if (typeof this.render3DSlotMachine === 'function') this.render3DSlotMachine(progInfo, timestamp);
      } else if (isSlidingPuzzleDemo(ds)) {
        if (typeof this.render3DSlidingPuzzle === 'function') this.render3DSlidingPuzzle(progInfo, timestamp);
      } else if (isPlinkoDemo(ds)) {
        if (typeof this.updatePlinkoPhysics === 'function') this.updatePlinkoPhysics(dt);
        if (typeof this.render3DPlinko === 'function') this.render3DPlinko(progInfo, timestamp);
      } else if (isRouletteDemo(ds)) {
        if (typeof this.updateRoulettePhysics === 'function') this.updateRoulettePhysics(dt);
        if (typeof this.render3DRoulette === 'function') this.render3DRoulette(progInfo, timestamp);
      } else if (isBingoDemo(ds)) {
        if (typeof this.updateBingoPhysics === 'function') this.updateBingoPhysics(dt);
        if (typeof this.render3DBingo === 'function') this.render3DBingo(progInfo, timestamp);
      } else if (isPongDemo(ds)) {
        if (typeof this.updatePongPhysics === 'function') this.updatePongPhysics(dt);
        if (typeof this.render3DPong === 'function') this.render3DPong(progInfo, timestamp);
      } else if (isMoba) {
        if (typeof this.renderMobaScene === 'function') this.renderMobaScene(progInfo, timestamp);
      } else {
        const mesh = this.meshBuffers[this.state.activeMesh];
        if (mesh) {
          gl.bindVertexArray(mesh.vao);
          if (this.state.autoRotate) {
            this.state.rotationAngle = (this.state.rotationAngle || 0) + dt * this.state.speed;
          }
          const angle = this.state.rotationAngle || 0;

          const cx = Math.cos(0.25), sx = Math.sin(0.25);
          const cy = Math.cos(angle), sy = Math.sin(angle);
          this.modelMatrix[0] = cy; this.modelMatrix[1] = sx * sy; this.modelMatrix[2] = -cx * sy; this.modelMatrix[3] = 0;
          this.modelMatrix[4] = 0; this.modelMatrix[5] = cx; this.modelMatrix[6] = sx; this.modelMatrix[7] = 0;
          this.modelMatrix[8] = sy; this.modelMatrix[9] = -sx * cy; this.modelMatrix[10] = cx * cy; this.modelMatrix[11] = 0;
          this.modelMatrix[12] = 0; this.modelMatrix[13] = 0; this.modelMatrix[14] = 0; this.modelMatrix[15] = 1;

          Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

          const mat = (this.activeTunedMaterial && FILAMENT_MATERIALS_CATALOG[this.activeTunedMaterial]) || null;
          const matType = mat ? (mat.matTypeId !== undefined ? mat.matTypeId : 0) : 0;
          const noiseScale = mat ? (mat.noiseScale || 1.0) : 1.0;
          const clearCoat = mat ? (mat.clearCoat || 0.0) : 0.0;
          const anisotropy = mat ? (mat.anisotropy || 0.0) : 0.0;
          const bumpStrength = mat ? (mat.bumpStrength || 1.2) : 0.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, (mat && mat.color) ? mat.color : this.state.baseColor);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, (mat && mat.roughness !== undefined) ? mat.roughness : this.state.roughness);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, (mat && mat.metallic !== undefined) ? mat.metallic : this.state.metallic);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
          if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, noiseScale);
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
          if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, anisotropy);
          if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, bumpStrength);

          gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }

      gl.bindVertexArray(null);

      this.renderBillboardLabels(timestamp);

      if (targetFbo && this._usePostProcActive && this.postProcProg && this.quadVao && this.sceneColorTex && this.sceneDepthTex) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);

        gl.useProgram(this.postProcProg.prog);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
        if (this.postProcProg.uSceneColor) gl.uniform1i(this.postProcProg.uSceneColor, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.sceneDepthTex);
        if (this.postProcProg.uSceneDepth) gl.uniform1i(this.postProcProg.uSceneDepth, 1);

        if (this.postProcProg.uResolution) gl.uniform2f(this.postProcProg.uResolution, width, height);
        if (this.postProcProg.uTime) gl.uniform1f(this.postProcProg.uTime, timestamp * 0.001);
        if (this.postProcProg.uCamPos) gl.uniform3fv(this.postProcProg.uCamPos, this.state.camPos);

        const sunWorld = [
          this.state.camPos[0] - 30.0,
          this.state.camPos[1] + 45.0,
          this.state.camPos[2] + 25.0,
          1.0
        ];
        const sunClip = [
          this.viewProjMatrix[0] * sunWorld[0] + this.viewProjMatrix[4] * sunWorld[1] + this.viewProjMatrix[8] * sunWorld[2] + this.viewProjMatrix[12] * sunWorld[3],
          this.viewProjMatrix[1] * sunWorld[0] + this.viewProjMatrix[5] * sunWorld[1] + this.viewProjMatrix[9] * sunWorld[2] + this.viewProjMatrix[13] * sunWorld[3],
          this.viewProjMatrix[2] * sunWorld[0] + this.viewProjMatrix[6] * sunWorld[1] + this.viewProjMatrix[10] * sunWorld[2] + this.viewProjMatrix[14] * sunWorld[3],
          this.viewProjMatrix[3] * sunWorld[0] + this.viewProjMatrix[7] * sunWorld[1] + this.viewProjMatrix[11] * sunWorld[2] + this.viewProjMatrix[15] * sunWorld[3]
        ];
        let sunScreenX = -10.0;
        let sunScreenY = -10.0;
        let sunVisibility = 0.0;
        if (sunClip[3] > 0.1) {
          sunScreenX = (sunClip[0] / sunClip[3]) * 0.5 + 0.5;
          sunScreenY = (sunClip[1] / sunClip[3]) * 0.5 + 0.5;
          const edgeDistX = Math.abs(sunScreenX - 0.5);
          const edgeDistY = Math.abs(sunScreenY - 0.5);
          const fadeX = Math.max(0.0, 1.0 - Math.max(0.0, edgeDistX - 0.4) * 2.5);
          const fadeY = Math.max(0.0, 1.0 - Math.max(0.0, edgeDistY - 0.4) * 2.5);
          sunVisibility = Math.min(1.0, fadeX * fadeY);
        }
        if (this.postProcProg.uSunScreenPos) gl.uniform3f(this.postProcProg.uSunScreenPos, sunScreenX, sunScreenY, sunVisibility);

        const hzb = this.postProcState ? this.postProcState.hzb : {};
        const bloom = this.postProcState ? this.postProcState.bloom : {};
        const vol = this.postProcState ? this.postProcState.volumetric : {};

        const viewModeMap = {
          'none': 0,
          'depth-mips': 1,
          'linear-depth': 2,
          'occlusion-boxes': 3,
          'hiz-raymarch': 4,
          'split-view': 5
        };
        const hzbModeInt = viewModeMap[hzb.viewMode] !== undefined ? viewModeMap[hzb.viewMode] : 0;

        if (this.postProcProg.uHzbEnabled) gl.uniform1i(this.postProcProg.uHzbEnabled, hzb.enabled ? 1 : 0);
        if (this.postProcProg.uHzbViewMode) gl.uniform1i(this.postProcProg.uHzbViewMode, hzbModeInt);
        if (this.postProcProg.uHzbMipLevel) gl.uniform1i(this.postProcProg.uHzbMipLevel, Math.floor(hzb.mipLevel !== undefined ? hzb.mipLevel : 0));
        if (this.postProcProg.uHzbSteps) gl.uniform1i(this.postProcProg.uHzbSteps, hzb.steps !== undefined ? hzb.steps : 8);

        const bloomActive = bloom.enabled ? 1 : 0;
        const bloomIntensity = isMobaCheap ? 0.95 : (bloom.intensity !== undefined ? bloom.intensity : 2.10);
        const bloomRadius = isMobaCheap ? 1.05 : (bloom.radius !== undefined ? bloom.radius : 1.75);
        if (this.postProcProg.uBloomEnabled) gl.uniform1i(this.postProcProg.uBloomEnabled, bloomActive);
        if (this.postProcProg.uBloomThreshold) gl.uniform1f(this.postProcProg.uBloomThreshold, bloom.threshold !== undefined ? bloom.threshold : 0.38);
        if (this.postProcProg.uBloomSensitivity) gl.uniform1f(this.postProcProg.uBloomSensitivity, bloom.sensitivity !== undefined ? bloom.sensitivity : 0.65);
        if (this.postProcProg.uBloomIntensity) gl.uniform1f(this.postProcProg.uBloomIntensity, bloomIntensity);
        if (this.postProcProg.uBloomRadius) gl.uniform1f(this.postProcProg.uBloomRadius, bloomRadius);
        if (this.postProcProg.uBloomAnamorphic) gl.uniform1i(this.postProcProg.uBloomAnamorphic, (bloom.anamorphic && !isMobaCheap) ? 1 : 0);
        if (this.postProcProg.uBloomChromatic) gl.uniform1i(this.postProcProg.uBloomChromatic, (bloom.chromatic && !isMobaCheap) ? 1 : 0);

        const isLobby = (!this.mobaState || !this.mobaState.playing);
        const volActive = (vol.enabled && !isLobby && !isMobaCheap) ? 1 : 0;
        if (this.postProcProg.uVolumetricEnabled) gl.uniform1i(this.postProcProg.uVolumetricEnabled, volActive);
        if (this.postProcProg.uVolumetricSamples) gl.uniform1i(this.postProcProg.uVolumetricSamples, vol.samples !== undefined ? vol.samples : 32);
        if (this.postProcProg.uVolumetricDensity) gl.uniform1f(this.postProcProg.uVolumetricDensity, vol.density !== undefined ? vol.density : 0.95);
        if (this.postProcProg.uVolumetricDecay) gl.uniform1f(this.postProcProg.uVolumetricDecay, vol.decay !== undefined ? vol.decay : 0.965);
        if (this.postProcProg.uVolumetricWeight) gl.uniform1f(this.postProcProg.uVolumetricWeight, vol.weight !== undefined ? vol.weight : 0.65);
        if (this.postProcProg.uVolumetricColor) gl.uniform3fv(this.postProcProg.uVolumetricColor, vol.color || [1.0, 0.85, 0.45]);

        gl.bindVertexArray(this.quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindVertexArray(null);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      this.updateDebugOverlay();
    } catch (renderErr) {
      console.error("[WebGL RenderLoop Error]:", renderErr);
    } finally {
      if (this.running !== false) {
        requestAnimationFrame(this._renderLoopBound);
      }
    }
  }

  renderBillboardLabels() {
    const ds = this.state.demoScene || '';
    if (isMobaDemo(ds)) return;

    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const isSlotMachine = isSlotMachineDemo(ds);
    const isFpsMode = (this.state.cameraMode === 3 || this.state.cameraMode === 1) && !isSlotMachine && !isRouletteDemo(ds) && !isMobaDemo(ds);
    const isCharScene = isCharacterDemo(ds) && !isFpsMode;
    const isFpsScene = isFpsDemo(ds);
    const isMatrix = isMatrixDemo(ds);
    const isStudio = isTrefoilStudioDemo(ds);
    const isSingle = isPbrPreviewDemo(ds);

    if (this.textTextureCache && Object.keys(this.textTextureCache).length > 150) {
      Object.values(this.textTextureCache).forEach(entry => gl.deleteTexture(entry.texture));
      this.textTextureCache = {};
    }

    const items = [];

    if (isMatrix) {
      const rows = 5, cols = 5;
      const spacing = 1.35;
      const offsetX = (cols - 1) * spacing * 0.5;
      const offsetY = (rows - 1) * spacing * 0.5;
      for (let r = 0; r < rows; r++) {
        const roughness = 0.05 + (r / (rows - 1)) * 0.95;
        for (let c = 0; c < cols; c++) {
          const metallic = c / (cols - 1);
          const posX = c * spacing - offsetX;
          const posY = (rows - 1 - r) * spacing - offsetY;
          items.push({
            pos: [posX, posY + 0.65, 0],
            text: `M: ${metallic.toFixed(2)} | R: ${roughness.toFixed(2)}`,
            isFocused: false
          });
        }
      }
    } else if (isFpsScene) {
      if (this.active3DBots) {
        for (let i = 0; i < this.active3DBots.length; i++) {
          const bot = this.active3DBots[i];
          if (bot.alive) {
            items.push({
              pos: [bot.pos[0], bot.pos[1] + 2.0, bot.pos[2]],
              text: `${bot.team} - ${bot.alias} (${bot.health.toFixed(0)} HP)`,
              isFocused: bot.team === 'Red'
            });
          }
        }
      }
      if (this.itemPickups) {
        for (let i = 0; i < this.itemPickups.length; i++) {
          const item = this.itemPickups[i];
          if (item.active) {
            items.push({
              pos: [item.pos[0], item.pos[1] + 0.8, item.pos[2]],
              text: `${item.icon || '📦'} ${item.name}`,
              isFocused: false
            });
          } else {
            items.push({
              pos: [item.pos[0], item.pos[1] + 0.8, item.pos[2]],
              text: `⏳ Respawning (${item.respawnTimer.toFixed(0)}s)`,
              isFocused: false
            });
          }
        }
      }
      if (this.damageActors) {
        for (let i = 0; i < this.damageActors.length; i++) {
          const actor = this.damageActors[i];
          const height = actor.scale ? actor.scale[1] : 1.5;
          items.push({
            pos: [actor.pos[0], actor.pos[1] + height + 0.3, actor.pos[2]],
            text: `🎯 ${actor.name} (${actor.alive ? actor.health.toFixed(0) + ' HP' : 'DESTROYED'})`,
            isFocused: actor.alive
          });
        }
      }
      if (this.spawnPoints) {
        for (let i = 0; i < this.spawnPoints.length; i++) {
          const sp = this.spawnPoints[i];
          items.push({
            pos: [sp.pos[0], sp.pos[1] + 0.15, sp.pos[2]],
            text: `SPAWN PAD ${i + 1}`,
            isFocused: false
          });
        }
      }
    } else if (isCharScene) {
      if (this.playerController) {
        items.push({
          pos: [this.playerController.pos[0], this.playerController.pos[1] + 2.0, this.playerController.pos[2]],
          text: `👤 Gladiator (YOU) - ACTIVE`,
          isFocused: true
        });
      }
      if (this.sceneEntities) {
        for (let i = 0; i < this.sceneEntities.length; i++) {
          const ent = this.sceneEntities[i];
          if (ent.id > 1) {
            const height = ent.scale ? ent.scale[1] : 1.0;
            items.push({
              pos: [ent.pos[0], ent.pos[1] + height + 0.3, ent.pos[2]],
              text: `🧱 ${ent.name || 'Structure'}`,
              isFocused: false
            });
          }
        }
      }
    } else if (isSlotMachine) {
      items.push({
        pos: [0, 1.9, 0],
        text: `🎰 3D Cyber Slot Reels (Drag to Rotate)`,
        isFocused: true
      });
    } else if (isStudio) {
      items.push({
        pos: [0, 1.4, 0],
        text: `🧬 Trefoil Knot Studio Specimen`,
        isFocused: true
      });
    } else if (isSingle) {
      items.push({
        pos: [0, 1.4, 0],
        text: `🔮 PBR Material Specimen`,
        isFocused: true
      });
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const pos = item.pos;
      const dx = pos[0] - this.state.camPos[0];
      const dy = pos[1] - this.state.camPos[1];
      const dz = pos[2] - this.state.camPos[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 35.0) continue;

      const clipW = this.viewProjMatrix[3] * pos[0] + this.viewProjMatrix[7] * pos[1] + this.viewProjMatrix[11] * pos[2] + this.viewProjMatrix[15];
      if (clipW <= 0.1) continue;

      this.drawBillboardText(item.text, pos, item.isFocused);
    }

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    if (this.state.depthTest) {
      gl.enable(gl.DEPTH_TEST);
    }
  }

  drawBillboardText(text, pos, isFocused = false) {
    const gl = this.gl;
    const texData = this.getTextTexture(text, isFocused);
    if (!texData || !this.billboardProg) return;

    const labelHeight = 0.26;
    const labelWidth = labelHeight * texData.aspect;

    const cF = this.state.camFront;
    const cR = this.state.camRight;
    const cU = this._cUp;

    this.instanceMatrix[0] = cR[0] * labelWidth;
    this.instanceMatrix[1] = cR[1] * labelWidth;
    this.instanceMatrix[2] = cR[2] * labelWidth;
    this.instanceMatrix[3] = 0;

    this.instanceMatrix[4] = cU[0] * labelHeight;
    this.instanceMatrix[5] = cU[1] * labelHeight;
    this.instanceMatrix[6] = cU[2] * labelHeight;
    this.instanceMatrix[7] = 0;

    this.instanceMatrix[8] = -cF[0];
    this.instanceMatrix[9] = -cF[1];
    this.instanceMatrix[10] = -cF[2];
    this.instanceMatrix[11] = 0;

    this.instanceMatrix[12] = pos[0];
    this.instanceMatrix[13] = pos[1];
    this.instanceMatrix[14] = pos[2];
    this.instanceMatrix[15] = 1;

    const progInfo = this.billboardProg;
    gl.useProgram(progInfo.prog);
    gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
    gl.uniformMatrix4fv(progInfo.uViewProj, false, this.viewProjMatrix);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texData.texture);
    gl.uniform1i(progInfo.uTextTexture, 0);

    const quadMesh = this.meshBuffers[5];
    if (quadMesh) {
      gl.bindVertexArray(quadMesh.vao);
      gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }
  }

  getTextTexture(text, isFocused = false) {
    if (!this.textTextureCache) {
      this.textTextureCache = {};
    }
    const cacheKey = `${text}_${isFocused}`;
    if (this.textTextureCache[cacheKey]) {
      return this.textTextureCache[cacheKey];
    }

    const gl = this.gl;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    ctx.font = "bold 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    const textMetrics = ctx.measureText(text.replace(/<[^>]*>/g, ''));

    const paddingX = 24;
    const paddingY = 16;
    const textWidth = Math.max(64, textMetrics.width);
    const textHeight = 24;

    const canvasWidth = this.nextPowerOfTwo(textWidth + paddingX * 2);
    const canvasHeight = this.nextPowerOfTwo(textHeight + paddingY * 2);

    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    const rx = 4, ry = 4;
    const rw = canvasWidth - 8;
    const rh = canvasHeight - 8;
    const radius = 12;

    ctx.beginPath();
    ctx.moveTo(rx + radius, ry);
    ctx.lineTo(rx + rw - radius, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + radius);
    ctx.lineTo(rx + rw, ry + rh - radius);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - radius, ry + rh);
    ctx.lineTo(rx + radius, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - radius);
    ctx.lineTo(rx, ry + radius);
    ctx.quadraticCurveTo(rx, ry, rx + radius, ry);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = isFocused ? "rgba(6, 182, 212, 0.95)" : "rgba(255, 255, 255, 0.25)";
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const cleanText = text.replace(/<[^>]*>/g, '');
    ctx.fillText(cleanText, canvasWidth / 2, canvasHeight / 2);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    const textureData = {
      texture: tex,
      width: canvasWidth,
      height: canvasHeight,
      aspect: canvasWidth / canvasHeight
    };

    this.textTextureCache[cacheKey] = textureData;
    return textureData;
  }

  nextPowerOfTwo(val) {
    let p = 1;
    while (p < val) {
      p *= 2;
    }
    return p;
  }
}

// Compose EngineApp prototype from Single Responsibility Subsystem Extensions
registerGLBLoader(EngineApp);
registerCollisionSystem(EngineApp);
registerFpsArenaSystem(EngineApp);
registerGpuParticleSystem(EngineApp);
registerShowroomUI(EngineApp);
registerConsoleTerminalUI(EngineApp);
registerInputController(EngineApp);
registerWorkspaceUI(EngineApp);

export { EngineApp as NativeApp };
