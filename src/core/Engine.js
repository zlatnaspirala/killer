/**
 * Killer Engine core — WebGL2 renderer, post-processing, mesh/texture management and the frame loop.
 *
 * Game-agnostic: no DOM ids, no demo/game code. A game subclasses Engine and overrides the hooks below:
 *   onFrameStart(dt, t)      beginning of every frame
 *   getClearColor()          [r,g,b,a]
 *   updateScene(dt, t)       simulate / animate (runs before the camera is resolved)
 *   applyOrbitInput(dt)      extra input while in orbit camera mode
 *   moveFirstPerson(dt)      movement while in a first-person camera mode
 *   setupLighting(prog)      per-frame light uniforms (default: scene entity lights)
 *   renderScene(prog, t, dt) draw the world
 *   renderOverlay(t)         draw billboards / labels (blend state is yours)
 *   isLowFxMode()            true -> skip post-processing
 *   isVolumetricAllowed()    gate for volumetric light shafts
 *   onFrameEnd(dt, t)        end of every frame
 */
import { KillerEngine } from './KillerEngine.js';
import { Mat4 } from '../math/Mat4.js';
import { VS_COMMON, FS_PBR, FS_WIREFRAME, FS_NORMALS, FS_HOLOGRAM, FS_CHEAP_FPS } from '../shaders/PbrShaders.js';
import { VS_BILLBOARD, FS_BILLBOARD } from '../shaders/BillboardShaders.js';
import { VS_SKY, FS_SKY } from '../shaders/SkyShaders.js';
import { VS_QUAD, FS_POSTPROCESS } from '../shaders/PostProcessShaders.js';
import {
  createTorus, createTrefoilKnot, createCube, createQuad, createPyramid,
  createIcosahedron, createSphere, createSkyDome, createRing, createDisk, createPrism
} from '../geometry/Primitives.js';
import { parseOBJ } from '../geometry/ObjParser.js';
import { registerGLBLoader } from '../loaders/GLBLoader.js';
import { registerCollisionSystem } from '../systems/CollisionSystem.js';
import { registerGpuParticleSystem } from '../systems/GpuParticleSystem.js';

export class Engine {
  constructor({ canvas = null } = {}) {
    this.running = true;
    this.canvas = canvas;
    this.offscreenCanvas = null;
    this.gl = null;
    this.containerEl = null;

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

    const tier = KillerEngine.detectPlatformTier();
    this.state = {
      lodPolicy: tier === 'mobile' ? KillerEngine.LODPolicy.MOBILE_MAX_OPTIMISATION : KillerEngine.LODPolicy.DESKTOP_FORCE_QUALITY,
      lodTier: tier,
      activeMesh: 0,
      activeShader: 0,
      fpsCheapMaterial: false,
      roughness: 0.25,
      metallic: 0.15,
      speed: 0.8,
      autoRotate: false,
      depthTest: true,
      cullFace: true,
      baseColor: [0.28, 0.12, 0.06],
      cameraMode: 0,            // 0 orbit, anything else = first-person style (see moveFirstPerson)
      camYaw: 0.0,
      camPitch: 0.88,
      camRadius: 7.2,
      camPos: new Float32Array([0.0, 4.5, 5.5]),
      camTarget: new Float32Array([0.0, 0.15, 0.0]),
      camFront: new Float32Array([0.0, 0.0, -1.0]),
      camRight: new Float32Array([1.0, 0.0, 0.0])
    };

    this.sceneEntities = [];
    this.dynamicColliders = [];       // optional: extra movers for resolvePlayerCollision
    this.rawMeshes = [];

    // Reusable buffers (zero heap allocations per frame)
    this.modelMatrix = Mat4.create();
    this.instanceMatrix = Mat4.create();
    this.viewMatrix = Mat4.create();
    this.projMatrix = Mat4.create();
    this.viewProjMatrix = Mat4.create();
    this.normalMatrix = new Float32Array(9);
    this.upVec = new Float32Array([0, 1, 0]);
    this._pointLightsList = [];
    this._spotLightsList = [];
    this._spotNormDir = new Float32Array(3);
    this._cUp = new Float32Array(3);
    this._colResult = { isGrounded: false };
    this._renderLoopBound = this.renderLoop.bind(this);

    this.lastTime = performance.now();
    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();
  }

  // ---- overridable hooks (all no-ops / sensible defaults) -------------------------------------
  log(msg, type = 'info') { if (type === 'error') console.error(msg); }
  updateBackendDisplay(_name) {}
  onFrameStart(_dt, _t) {}
  onFrameEnd(_dt, _t) {}
  updateScene(_dt, _t) {}
  applyOrbitInput(_dt) {}
  moveFirstPerson(_dt) {}
  renderScene(_progInfo, _t, _dt) {}
  renderOverlay(_t) {}
  setupLighting(_progInfo) {}
  getClearColor() { return [0.04, 0.05, 0.07, 1.0]; }
  isLowFxMode() { return false; }
  isVolumetricAllowed() { return true; }
  getContainer() { return this.containerEl || (this.canvas && this.canvas.parentElement) || null; }

  start() { requestAnimationFrame(this._renderLoopBound); }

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

  /** Loads a { key: url } map into this.textureCatalog and creates the 1x1 fallback textures. */
  initTextures(textureUrls = {}) {
    const gl = this.gl;
    if (!gl) return;
    this.textureCatalog = {};

    Object.keys(textureUrls).forEach(key => {
      const url = textureUrls[key];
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
      uSceneAlreadyTonemapped: gl.getUniformLocation(prog, "u_sceneAlreadyTonemapped"),
      uCamPos: gl.getUniformLocation(prog, "u_camPos"),
      uSunScreenPos: gl.getUniformLocation(prog, "u_sunScreenPos"),
      uTime: gl.getUniformLocation(prog, "u_time"),
      uHzbEnabled: gl.getUniformLocation(prog, "u_hzbEnabled"),
      uHzbViewMode: gl.getUniformLocation(prog, "u_hzbViewMode"),
      uHzbMipLevel: gl.getUniformLocation(prog, "u_hzbMipLevel"),
      uHzbSteps: gl.getUniformLocation(prog, "u_hzbSteps"),
      uFxaaEnabled: gl.getUniformLocation(prog, "u_fxaaEnabled"),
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
    gl.bindTexture(gl.TEXTURE_2D, null);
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
      createPyramid(1.0, 1.0),
      createPrism(0.7, 2.2)
    ];

    this.meshBuffers = this.rawMeshes.map(data => this.buildMeshBuffer(data));
    this.meshBuffers[0] = this.sphereLODs[0];
    this.prismMesh = this.meshBuffers[10];

    this.skyDomeData = createSkyDome(1.0, 64, 64);
    this.skyMesh = this.buildMeshBuffer(this.skyDomeData);

  }

  getSphereLOD(isSmallHolder = false) {
    const isMobile = KillerEngine.detectPlatformTier() === 'mobile';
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

  onResize() {
    const container = this.getContainer();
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

  /** Orbit / first-person view matrix. Movement itself is the game's job (moveFirstPerson). */
  updateCamera(dt) {
    const s = this.state;
    if (s.cameraMode === 0) {
      this.applyOrbitInput(dt);
      s.camPos[0] = s.camTarget[0] + s.camRadius * Math.cos(s.camPitch) * Math.sin(s.camYaw);
      s.camPos[1] = s.camTarget[1] + s.camRadius * Math.sin(s.camPitch);
      s.camPos[2] = s.camTarget[2] + s.camRadius * Math.cos(s.camPitch) * Math.cos(s.camYaw);
      Mat4.lookAt(this.viewMatrix, s.camPos, s.camTarget, this.upVec);
      return;
    }

    const cosP = Math.cos(s.camPitch), sinP = Math.sin(s.camPitch);
    const cosY = Math.cos(s.camYaw), sinY = Math.sin(s.camYaw);

    s.camFront[0] = -sinY * cosP;
    s.camFront[1] = sinP;
    s.camFront[2] = -cosY * cosP;
    const fLen = Math.hypot(s.camFront[0], s.camFront[1], s.camFront[2]) || 1;
    s.camFront[0] /= fLen; s.camFront[1] /= fLen; s.camFront[2] /= fLen;

    s.camRight[0] = cosY;
    s.camRight[1] = 0;
    s.camRight[2] = -sinY;
    const rLen = Math.hypot(s.camRight[0], s.camRight[2]) || 1;
    s.camRight[0] /= rLen; s.camRight[2] /= rLen;

    this.moveFirstPerson(dt);

    s.camTarget[0] = s.camPos[0] + s.camFront[0];
    s.camTarget[1] = s.camPos[1] + s.camFront[1];
    s.camTarget[2] = s.camPos[2] + s.camFront[2];
    Mat4.lookAt(this.viewMatrix, s.camPos, s.camTarget, this.upVec);
  }

  /** Uploads point/spot lights found in this.sceneEntities (isLight / Layer_Light). */
  uploadSceneLights(progInfo) {
    const gl = this.gl;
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
  }

  /** Full-screen post-process pass (HZB / FXAA / bloom / volumetrics) or plain framebuffer reset. */
  compositePostProcess(targetFbo, timestamp, progInfo, width, height) {
    const gl = this.gl;
    const lowFx = this.isLowFxMode();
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
        if (this.postProcProg.uSceneAlreadyTonemapped) {
          gl.uniform1i(this.postProcProg.uSceneAlreadyTonemapped, progInfo === this.programs[0] ? 1 : 0);
        }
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
        const fxaa = this.postProcState ? this.postProcState.fxaa : null;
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

        const fxaaActive = (!lowFx && (!fxaa || fxaa.enabled)) ? 1 : 0;
        if (this.postProcProg.uFxaaEnabled) gl.uniform1i(this.postProcProg.uFxaaEnabled, fxaaActive);

        const bloomActive = bloom.enabled ? 1 : 0;
        const bloomIntensity = lowFx ? 0.95 : (bloom.intensity !== undefined ? bloom.intensity : 0.38);
        const bloomRadius = lowFx ? 1.05 : (bloom.radius !== undefined ? bloom.radius : 0.95);
        if (this.postProcProg.uBloomEnabled) gl.uniform1i(this.postProcProg.uBloomEnabled, bloomActive);
        if (this.postProcProg.uBloomThreshold) gl.uniform1f(this.postProcProg.uBloomThreshold, bloom.threshold !== undefined ? bloom.threshold : 0.72);
        if (this.postProcProg.uBloomSensitivity) gl.uniform1f(this.postProcProg.uBloomSensitivity, bloom.sensitivity !== undefined ? bloom.sensitivity : 0.45);
        if (this.postProcProg.uBloomIntensity) gl.uniform1f(this.postProcProg.uBloomIntensity, bloomIntensity);
        if (this.postProcProg.uBloomRadius) gl.uniform1f(this.postProcProg.uBloomRadius, bloomRadius);
        if (this.postProcProg.uBloomAnamorphic) gl.uniform1i(this.postProcProg.uBloomAnamorphic, (bloom.anamorphic && !lowFx) ? 1 : 0);
        if (this.postProcProg.uBloomChromatic) gl.uniform1i(this.postProcProg.uBloomChromatic, (bloom.chromatic && !lowFx) ? 1 : 0);

        const isLobby = !this.isVolumetricAllowed();
        const volActive = (vol.enabled && !isLobby && !lowFx) ? 1 : 0;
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
  }

  renderLoop(timestamp) {
    if (this.running === false) return;
    try {
      const dt = Math.min((timestamp - this.lastTime) * 0.001, 0.1);
      this.lastTime = timestamp;
      this.onFrameStart(dt, timestamp);

      this.onResize();
      this.resizePostProcFBO();

      const gl = this.gl;
      const width = this.canvas.width;
      const height = this.canvas.height;

      const lowFx = this.isLowFxMode();
      const usePostProc = Boolean(
        !lowFx &&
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

      const cc = this.getClearColor();
      gl.clearColor(cc[0], cc[1], cc[2], cc[3]);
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

      this.updateScene(dt, timestamp);
      this.updateCamera(dt);
      Mat4.multiply(this.viewProjMatrix, this.projMatrix, this.viewMatrix);

      let activeShaderIdx = this.state.activeShader;
      if (activeShaderIdx < 0 || activeShaderIdx >= this.programs.length) activeShaderIdx = 0;
      const progInfo = this.programs[activeShaderIdx] || this.programs[0];
      if (!progInfo) return; // `finally` re-arms the next frame

      gl.useProgram(progInfo.prog);
      gl.uniformMatrix4fv(progInfo.uViewProj, false, this.viewProjMatrix);
      if (progInfo.uCamPos) gl.uniform3fv(progInfo.uCamPos, this.state.camPos);
      if (progInfo.uTime) gl.uniform1f(progInfo.uTime, timestamp * 0.001);

      this.setupLighting(progInfo);
      this.uploadSceneLights(progInfo);

      this.renderScene(progInfo, timestamp, dt);
      gl.bindVertexArray(null);

      this.renderOverlay(timestamp);

      this.compositePostProcess(targetFbo, timestamp, progInfo, width, height);

      this.onFrameEnd(dt, timestamp);
    } catch (renderErr) {
      console.error("[WebGL RenderLoop Error]:", renderErr);
    } finally {
      if (this.running !== false) {
        requestAnimationFrame(this._renderLoopBound);
      }
    }
  }

  /** Draws world-space text labels: items = [{ pos:[x,y,z], text, isFocused }] */
  drawBillboardLabels(items) {
    const gl = this.gl;
    if (this.state.depthTest) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    if (this.textTextureCache && Object.keys(this.textTextureCache).length > 150) {
      Object.values(this.textTextureCache).forEach(entry => gl.deleteTexture(entry.texture));
      this.textTextureCache = {};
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

registerGLBLoader(Engine);
registerCollisionSystem(Engine);
registerGpuParticleSystem(Engine);
