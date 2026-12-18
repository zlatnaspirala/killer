/**
 * KillerApp — the application host.
 * Subclasses the engine core (killer.Engine) and wires in everything that is NOT engine:
 * DOM/UI, input, audio, demo switching, the FPS arena and the individual demos.
 * It lives outside src/ on purpose and only reaches the core through the `killer` namespace.
 */
import { killer } from '../src/index.js';
import { generateStairs } from '../maps/index.js';
import {
  DEFAULT_DEMO_ID, normalizeDemoId, isMobaDemo, isPongDemo, isRouletteDemo, isPlinkoDemo,
  isSlidingPuzzleDemo, isFpsDemo, isMatrixDemo, isTrefoilStudioDemo, isPbrPreviewDemo
} from '../demos/demoIds.js';

import { RetroSoundSynth } from './audio/RetroSoundSynth.js';
import { WebSpeechAnnouncer } from './audio/WebSpeechAnnouncer.js';
import { registerShowroomUI } from './ui/ShowroomUI.js';
import { registerConsoleTerminalUI } from './ui/ConsoleTerminalUI.js';
import { registerInputController } from './ui/InputController.js';
import { registerWorkspaceUI } from './ui/WorkspaceUI.js';

import { registerFpsArenaSystem } from '../demos/fps/FpsArenaSystem.js';
import { registerFpsRenderer } from '../demos/fps/FpsRenderer.js';
import { registerStudioRenderer } from '../demos/studio/StudioRenderer.js';
import { registerMobaAssets } from '../demos/moba/MobaAssets.js';
import { registerModelAssets } from '../demos/common/ModelAssets.js';
import { createRoulettePrograms } from '../demos/RoulettePrograms.js';


export class KillerApp extends killer.Engine {
  constructor({ installDemoExtension = null, loadDemoExtension = null } = {}) {
    super({ canvas: document.getElementById('engine-canvas') });
    this.loadDemoExtension = loadDemoExtension;
    this._demoExtensionCleanup = typeof installDemoExtension === 'function'
      ? installDemoExtension(this)
      : null;
    this._demoSwitchVersion = 0;
    window.app = this;
    window.startFpsMatch = () => this.startFpsMatch();
    window.hideFpsStartupMenu = () => this.hideFpsStartupMenu();
    window.showFpsStartupMenu = () => this.showFpsStartupMenu();
    window.fireWeaponProjectile = () => this.fireWeaponProjectile();
    window.toggleSkyFX = (mode) => this.toggleSkyFX(mode);

    this.skyPulseTimer = 0.0;
    this.fpsFireOption = 'both'; // 'both' | 'dblclick' | 'click' | 'keys_only'
    this.fpsFireBtnMode = 'auto'; // 'auto' | 'always' | 'hidden'
    this.fpsGameMode = 'single'; // 'single' | 'multiplayer' (Free-Area / FFA only)
    this.lastFpsTapTime = 0;
    this.lastFpsFireTime = 0;
    this.fpsAutoFireInterval = null;

    if (!this.gl) return;

    // Set default global debug flag
    window.DEBUG_RENDER_DATA = false;

    // Detect platform tier & initialize Killer Engine LOD policy
    const detectedTier = killer.KillerEngine.detectPlatformTier();
    const initialLODPolicy = detectedTier === 'mobile'
      ? killer.KillerEngine.LODPolicy.MOBILE_MAX_OPTIMISATION
      : killer.KillerEngine.LODPolicy.DESKTOP_FORCE_QUALITY;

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

    // Game-specific reusable buffers (the core owns matrices / light lists)
    this.gridColor = new Float32Array([0.92, 0.93, 0.96]);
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
    this._projFwd = new Float32Array(3);
    this._projRight = new Float32Array(3);
    this._projUp = new Float32Array(3);
    this.dynamicColliders = this.damageActors;   // core collision system reads this list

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
    this.start();
  }

  // ---- engine hooks -------------------------------------------------------------------------
  getContainer() {
    return this.containerEl || (this.containerEl = document.getElementById('canvas-container'));
  }

  onFrameStart(dt, t) {
    const ds = this.state.demoScene || '';
    const isMoba = isMobaDemo(ds);
    if (!isMoba) {
      if (this.mobaAudioElement && !this.mobaAudioElement.paused) {
        this.mobaAudioElement.pause();
      }
    } else if (!this._mobaMusicInitialized && typeof this.initMobaMusic === 'function') {
      this.initMobaMusic();
    }

    if (this.skyPulseTimer > 0) {
      this.skyPulseTimer = Math.max(0, this.skyPulseTimer - dt * 2.0);
    }

    this.frameCount++;
    if (t - this.lastFpsUpdate >= 500) {
      const fps = (this.frameCount * 1000) / (t - this.lastFpsUpdate);
      const fpsEl = document.getElementById('fps-counter');
      if (fpsEl) fpsEl.textContent = `${fps.toFixed(1)} FPS`;
      const fpsStatusEl = document.getElementById('fps-counter-status');
      if (fpsStatusEl) fpsStatusEl.textContent = `${fps.toFixed(1)} FPS`;
      this.frameCount = 0;
      this.lastFpsUpdate = t;
    }
  }

  getClearColor() {
    const ds = this.state.demoScene || '';
    const isMoba = isMobaDemo(ds);
    const isMobaLobby = isMoba && (!this.mobaState || !this.mobaState.playing);
    if (isMobaLobby) return [0.0, 0.0, 0.0, 1.0];
    if (isMoba) return [0.005, 0.007, 0.012, 1.0];
    if (isFpsDemo(ds) && this.state.fpsSkyFX === 'minimal') return [0.055, 0.065, 0.08, 1.0];
    return [0.04, 0.05, 0.07, 1.0];
  }

  updateScene(dt, timestamp) {
    const ds = this.state.demoScene || '';
    const isStandaloneDemo = typeof this.renderDemoScene === 'function';
    const isFpsMode = (this.state.cameraMode === 3 || this.state.cameraMode === 1) && !isStandaloneDemo;
    const isFpsScene = isFpsDemo(ds) || (isFpsMode && !isStandaloneDemo);

    if (isFpsScene) {
      this.updateProjectilesAndDamage(dt, timestamp);
      this.updateElevators(dt);
      this.updateTeleporters(dt);
      this.updateHzbTelemetry(dt);
      this.tickNetworkSync(timestamp);
    }

    if (typeof this.updateDemo === 'function') this.updateDemo(dt, timestamp);
  }

  applyOrbitInput(dt) {
    const isStandaloneDemo = typeof this.renderDemoScene === 'function';
    if (this.joystickState && this.joystickState.active && !isStandaloneDemo) {
      this.state.camYaw += this.joystickState.dirX * dt * 2.0;
      this.state.camPitch = Math.max(-1.45, Math.min(1.45, this.state.camPitch + this.joystickState.dirY * dt * 2.0));
    }
  }

  moveFirstPerson(dt) {
    const sinY = Math.sin(this.state.camYaw);
    const cosY = Math.cos(this.state.camYaw);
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
  }

  setupLighting(progInfo) {
    if (!isMobaDemo(this.state.demoScene || '')) this.setupDefaultSceneLighting(progInfo);
  }

  renderScene(progInfo, timestamp, dt) {
    const ds = this.state.demoScene || '';
    const isStandaloneDemo = typeof this.renderDemoScene === 'function';
    const isFpsMode = (this.state.cameraMode === 3 || this.state.cameraMode === 1) && !isStandaloneDemo;
    const isFpsScene = isFpsDemo(ds) || (isFpsMode && !isStandaloneDemo);

    if (isFpsScene) {
      this.renderFpsScene(progInfo, timestamp, dt);
    } else if (isMatrixDemo(ds)) {
      this.renderMatrixScene(progInfo, timestamp, dt);
    } else if (isStandaloneDemo) {
      this.renderDemoScene(progInfo, timestamp, dt);
    } else {
      this.renderSingleMeshScene(progInfo, timestamp, dt);
    }
  }

  renderOverlay(timestamp) {
    const ds = this.state.demoScene || '';
    if (isMobaDemo(ds)) return;
    const isFpsScene = isFpsDemo(ds);
    const isMatrix = isMatrixDemo(ds);
    const isStudio = isTrefoilStudioDemo(ds);
    const isSingle = isPbrPreviewDemo(ds);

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
      if (this.fpsGameMode === 'multiplayer' && this.remotePlayers) {
        for (const [peerId, peer] of this.remotePlayers.entries()) {
          if (peerId === this.net?.localPlayerId || !peer.pos) continue;
          items.push({
            pos: [peer.pos[0], peer.pos[1] + 2.1, peer.pos[2]],
            text: `[FFA] ${peer.alias || peerId}`,
            isFocused: true
          });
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

    this.drawBillboardLabels(items);
  }

  isLowFxMode() {
    return isMobaDemo(this.state.demoScene || '') && Boolean(this.state.fpsCheapMaterial);
  }

  isVolumetricAllowed() {
    return Boolean(this.mobaState && this.mobaState.playing);
  }

  onFrameEnd() {
    this.updateDebugOverlay();
  }

  // ---- init overrides -------------------------------------------------------------------------
  initTextures() {
    const textures = {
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
      sky1: '/assets/images/env-maps/sky1.webp'
    };
    super.initTextures(textures);
  }

  initPipeline() {
    super.initPipeline();
    createRoulettePrograms(this);
  }

  initMeshes() {
    super.initMeshes();
    this.updateHUDStats();
    this.initProceduralForestMeshes();
    this.loadSoldierGLB('/assets/models/character2/monster.glb');
    this.loadGunGLB('/assets/models/guns/AK-47/gun.glb');
  }

  // ---- app logic (unchanged from the old EngineApp) ------------------------------------------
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
      this.state.fpsCheapMaterial = false;
      this.state.fpsSkyFX = 'pristine';
      this.setShaderProgram(0); // Full Filament Standard PBR
      if (this.postProcState) {
        this.postProcState.hzb = {
          ...(this.postProcState.hzb || {}),
          enabled: true,
          culling: true,
          ssr: true,
          viewMode: 'none',
          mipLevel: 0,
          steps: 8
        };
        this.postProcState.bloom = {
          ...(this.postProcState.bloom || {}),
          enabled: true,
          threshold: 0.88,
          sensitivity: 0.24,
          intensity: 0.12,
          radius: 0.7,
          passes: 4,
          anamorphic: false,
          chromatic: false
        };
        this.postProcState.fxaa = { enabled: true };
        if (this.postProcState.volumetric) {
          this.postProcState.volumetric.enabled = false;
        }
      }
      if (typeof this.toggleSkyFX === 'function') this.toggleSkyFX('pristine');
      if (typeof this.loadQuakeMap === 'function') this.loadQuakeMap(this.selectedFpsMap || 'q3dm17', true);
      if (typeof this.loadGunGLB === 'function') this.loadGunGLB('/assets/models/guns/AK-47/gun.glb');
      if (typeof this.initFpsStartupMenu === 'function') this.initFpsStartupMenu();
      if (typeof this.sync3DBotsFromLobby === 'function') this.sync3DBotsFromLobby();
      if (typeof this.updateFPSOverlays === 'function') this.updateFPSOverlays();
      if (typeof this.showFpsStartupMenu === 'function') this.showFpsStartupMenu();
      this.log("Loaded FPS Shooter: Full PBR + HZB + Small Bloom + FXAA + AK-47", "info");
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
    } else if (typeof this.activateDemo === 'function') {
      this.activateDemo({ camSelect, isMobile });
    } else {
      this.log(`Loaded Demo: ${this.state.demoScene}`, "info");
    }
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
      const isSlidingPuzzle = isSlidingPuzzleDemo(ds);
      const isPlinko = isPlinkoDemo(ds);
      const isRoulette = isRouletteDemo(ds);
      const isPong = isPongDemo(ds);
      const isMoba = isMobaDemo(ds);
      const isFPS = this.state.cameraMode === 3 && !isSlidingPuzzle && !isPlinko && !isRoulette && !isPong && !isMoba;

      const crosshairEl = document.getElementById('fps-crosshair-overlay');
      const bannerEl = document.getElementById('fps-pointerlock-banner');
      const playerHudEl = document.getElementById('fps-player-hud');
      const weaponHudEl = document.getElementById('fps-weapon-hud');
      const gameplayHubEl = document.getElementById('fps-gameplay-hub');
      const fpHelp = document.getElementById('fp-help');

      const puzzleOverlayEl = document.getElementById('puzzle-overlay');
      const puzzleBannerEl = document.getElementById('puzzle-banner');
      const plinkoOverlayEl = document.getElementById('plinko-overlay');
      const plinkoBannerEl = document.getElementById('plinko-banner');
      const rouletteOverlayEl = document.getElementById('roulette-overlay');
      const rouletteBannerEl = document.getElementById('roulette-banner');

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
      if (playerHudEl) playerHudEl.style.display = isFPS ? 'flex' : 'none';
      if (weaponHudEl) weaponHudEl.style.display = isFPS ? 'flex' : 'none';
      if (gameplayHubEl) gameplayHubEl.style.display = isFPS ? 'flex' : 'none';
      if (fpHelp) fpHelp.style.display = (this.state.cameraMode !== 0 && !isSlidingPuzzle && !isPlinko && !isRoulette && !isPong) ? 'block' : 'none';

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

      if (isSlidingPuzzle || isPlinko || isRoulette || isPong) {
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
      const bannerText = document.getElementById('fps-banner-text');
      if (banner) {
        if (bannerText) {
          bannerText.innerHTML = isLocked
            ? `🎯 <b>Pointer Locked</b> &bull; Direct Mouse-Look &bull; <b>ESC</b> unlock &bull; <b>Click / [E]</b> Shoot`
            : `🎯 <b>FPS Arena</b>: Click / Tap to Shoot &bull; [E] Fire &bull; <b>ESC</b> Menu`;
        }
        if (isLocked) {
          banner.classList.add('locked');
        } else {
          banner.classList.remove('locked');
        }
        showBannerTemporarily(banner);
      }
    });

    canvasContainer.addEventListener('click', (e) => {
      const fpsOverlay = document.getElementById('fps-startup-overlay');
      if (fpsOverlay && fpsOverlay.style.display !== 'none') return;
      if (e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, #puzzle-overlay, #plinko-overlay, .plinko-overlay-panel, .plinko-mobile-fab, .fps-floating-fire-btn, .btn-touch-shoot')) return;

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
      if (e.target.closest && e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, #puzzle-overlay, #plinko-overlay, .plinko-overlay-panel, .plinko-mobile-fab, .fps-floating-fire-btn, .btn-touch-shoot')) return;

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
      if (e.target.closest('#fps-startup-overlay, .modal-overlay, button, input, select, .panel, .showroom-hud-top, .showroom-spec-card, .showroom-hud-bottom, #fps-pointerlock-banner, .plinko-overlay-panel, .plinko-mobile-fab, .puzzle-overlay-panel')) return;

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
      if (e.target.closest && e.target.closest('.plinko-overlay-panel, .puzzle-overlay-panel, #fps-startup-overlay, .modal-overlay, .panel, #moba-shop-modal')) {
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
      demoSelect.addEventListener('change', async (e) => {
        const previousDemo = this.state.demoScene;
        const newDemo = normalizeDemoId(e.target.value);
        const switchVersion = ++this._demoSwitchVersion;

        if (viewportDemoSelect && viewportDemoSelect.value !== newDemo) {
          viewportDemoSelect.value = newDemo;
        }

        if (newDemo === previousDemo) return;

        let installDemoExtension = null;
        try {
          installDemoExtension = await this.loadDemoExtension?.(newDemo);
        } catch (error) {
          if (switchVersion !== this._demoSwitchVersion) return;
          demoSelect.value = previousDemo;
          if (viewportDemoSelect) viewportDemoSelect.value = previousDemo;
          this.log(`Could not load demo [${newDemo}]: ${error.message}`, 'error');
          return;
        }

        if (switchVersion !== this._demoSwitchVersion) return;

        this.destroyDemoMemory(previousDemo, newDemo);
        this._demoExtensionCleanup?.();
        this._demoExtensionCleanup = typeof installDemoExtension === 'function'
          ? installDemoExtension(this)
          : null;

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

    if (typeof this.disposeDemo === 'function') {
      try { this.disposeDemo(); } catch (error) {
        this.log(`Demo cleanup failed: ${error.message}`, 'warning');
      }
    }

    if (this.speechAnnouncer) {
      this.speechAnnouncer.stop();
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
    document.body.classList.remove('moba-active', 'roulette-active', 'plinko-active', 'fps-active', 'pong-active');

    if (typeof window !== 'undefined' && window.gc) {
      try { window.gc(); } catch (e) {}
    }

    this.log(`Memory and transient state cleanly reclaimed for demo [${oldDemo}].`, "success");
  }

  renderCollisionRegister() {
    const tbody = document.getElementById('collision-register-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    this.sceneEntities.forEach((ent) => {
      const row = document.createElement('tr');
      row.id = `col-row-${ent.id}`;
      
      let typeLabel = 'AABB Box';
      if (ent.collider.includes('Sphere')) typeLabel = 'Sphere';
      else if (ent.trigger) typeLabel = 'Trigger Zone';

      row.innerHTML = `
        <td class="font-mono text-cyan-400 font-bold">#${String(ent.id).padStart(2, '0')}</td>
        <td class="font-semibold text-slate-100">${ent.name}</td>
        <td><span class="badge-col-type">${typeLabel}</span></td>
        <td class="font-mono text-slate-300">[${ent.pos.map(v => v.toFixed(1)).join(', ')}]</td>
        <td class="font-mono text-slate-400">[${ent.scale.map(v => (v*0.5).toFixed(1)).join(', ')}]</td>
        <td><span class="badge-layer">${ent.layer}</span></td>
        <td class="text-center">${ent.trigger ? '<span class="text-cyan-400 font-bold">YES</span>' : '<span class="text-slate-500">NO</span>'}</td>
        <td id="col-status-${ent.id}">
          <span class="status-pill status-clear">CLEAR</span>
        </td>
      `;

      tbody.appendChild(row);
    });
  }
}

// Compose the app class from subsystem extensions
registerFpsArenaSystem(KillerApp);
registerFpsRenderer(KillerApp);
registerStudioRenderer(KillerApp);
registerMobaAssets(KillerApp);
registerModelAssets(KillerApp);
registerShowroomUI(KillerApp);
registerConsoleTerminalUI(KillerApp);
registerInputController(KillerApp);
registerWorkspaceUI(KillerApp);
