# Killer

**Pure Web JavaScript WebGL2 3D Engine — Modular Single Responsibility Architecture**

Performance before everything. Killer JS engine is not classic library.
Lib supports better full custom solutions. Is is most powerfull but also
you need to be aware of all parts of program.

Killer is a browser-native ES-module 3D rendering, physics, audio, and multiplayer game engine built directly on **WebGL 2.0**, **GLSL ES shaders**, **Web Workers**, **Web Audio / Web Speech**, and **WebSockets / WebRTC**, running on a lightweight **Node.js** backend.Done with google studio ai and claude ai.

<img src="https://raw.githubusercontent.com/zlatnaspirala/killer/refs/heads/main/logo.jpeg" width="320" />

### MOBA is main game template:

### Live Workbench:

https://forestofhollow.ai.studio

https://zlatnaspirala.github.io/killer


---

## Design Philosophy: Pure Web JS + Single Responsibility Principle (SRP)

Rather than mixing rendering, math, physics, asset loading, networking, UI overlays, and game rules into one monolithic file, the engine is split into clean ES modules where every module owns a single concern:

- **`main.js`** — Slim bootstrap entry point that boots `KillerApp` (the app host that subclasses `killer.Engine`) when the DOM is ready.
- **No C++ toolchain or build step required to run** — Browser ES modules execute natively over Node HTTP/Vite with zero CMake, Emscripten, or WASM compilation steps.

---

## Project Architecture

```text
.
├── src/                              # ENGINE CORE ONLY — game-agnostic, imports nothing from outside src/
│   ├── index.js                      # The single public export: `export const killer = { Engine, Mat4, ... }`
│   ├── core/
│   │   ├── Engine.js                 # WebGL2 renderer, post-processing, camera, frame loop + overridable hooks
│   │   └── KillerEngine.js           # Platform tier detection & LOD policy
│   ├── math/Mat4.js                  # Column-major 4x4 matrix, camera view/projection & vector math
│   ├── geometry/                     # Primitives.js (torus, knot, cube, sphere, ...) & ObjParser.js
│   ├── shaders/                      # PBR, wireframe/normals/hologram, billboard, sky & post-process GLSL
│   ├── loaders/GLBLoader.js          # Generic glTF 2.0 / GLB mesh + skeletal animation + skinning
│   ├── systems/                      # CollisionSystem.js (capsule/AABB/sphere), GpuParticleSystem.js
│   └── net/                          # NetworkManager, transports (WebSocket/WebRTC/Geckos/OpenVidu/Kurento), network.config.js
│
├── app/                              # App host (NOT engine): DOM, UI, input, audio
│   ├── KillerApp.js                  # class KillerApp extends killer.Engine — wires UI, input, demos, FPS arena
│   ├── ui/                           # ConsoleTerminalUI, InputController, ShowroomUI, WorkspaceUI
│   └── audio/                        # RetroSoundSynth, WebSpeechAnnouncer
│
├── demos/                            # Demos & game code — `import { killer } from '../src/index.js'`
│   ├── DemoRegistry.js               # Demo catalog, lazy extension loaders & build targets
│   ├── demoIds.js                    # Demo id normalization & predicates
│   ├── physicsWorkerUrl.js           # Physics worker URL (injected by build.js)
│   ├── registerExtension.js
│   ├── SlidingPuzzleDemo.js / PlinkoDemo.js / RouletteDemo.js / PongDemo.js / BingoDemo.js / SlotMachineDemo.js
│   ├── RoulettePrograms.js           # Roulette felt/actor GL programs
│   ├── common/ModelAssets.js         # Soldier / monster / hero / tower / gun model loading
│   ├── studio/StudioRenderer.js      # PBR matrix, trefoil studio & single-material scenes
│   ├── fps/                          # FpsArenaSystem.js (weapons, bots, pickups), FpsRenderer.js
│   └── moba/                         # Hero data, shop, audio, entities, combat, renderer, game,
│                                     # ProceduralGeometryFactory (forest layout), SacredGeometryFactory, Hero, MobaAssets
│
├── maps/                             # Quake-style maps, materials catalog & item catalog
├── tools/check-core.mjs              # Enforces the core boundary (see below)
├── main.js                           # Bootstrap entry point (boots KillerApp)
├── physics-worker.js                 # Dedicated Web Worker for rigid-body & analytical physics
├── server.js                         # Node HTTP + WebSocket server (MOBA parties, Roulette backend, WebRTC signaling)
├── vite.config.js / build.js         # Vite dev & production build -> dist/
├── sw.js                             # Service Worker caching heavy .glb / .mp3 assets
├── api/                              # Backend middleware
└── public/                           # Per-demo HTML entries & style.css
```

### The core boundary

- `src/` contains **only** engine core. No demos, no game rules, no DOM ids, no asset paths.
- `src/index.js` exports **one** object, `killer`. Everything outside `src/` talks to the engine through it:

  ```js
  import { killer } from '../src/index.js';
  const { Mat4 } = killer;
  class MyGame extends killer.Engine {
    updateScene(dt, t)        { /* simulate */ }
    renderScene(prog, t, dt)  { /* draw   */ }
  }
  ```
- `npm run check:core` (also runs before `npm run build`) fails if `src/` imports anything outside `src/`, or if any file outside `src/` imports a core file other than `src/index.js`.


---

## Included Interactive 3D Demos & Games

Switch workbench scenes from the top **LIVE** dropdown. Bingo and Slot Machine also have standalone pages and build targets:

| ID | Scene | Highlighted Systems |
| --- | --- | --- |
| `moba` | **MOBA Forest of Hollow Blood** | 3-lane map, WebSocket parties, 6 animated `.glb` champions, Q/W/E/R spells, creeps, towers, item shop, voice announcer |
| `pong` | **Retro 3D Arcade Pong** | 3D neon court, AI / local opponent, procedural synth SFX |
| `roulette` | **3D Physics Roulette Wheel** | Worker ball/wheel physics, chip betting table, server-synchronized countdown (`server.js`) |
| `plinko` | **3D Plinko Cascade** | Web Worker rigid-body cascade, multiplier slots, pulse impact rings & trails |
| `sliding_puzzle` | **Dynamic 3D Sliding Puzzle** | Real-time UV tile slicing, custom image/texture upload, move tracking |
| `fps_shooter` | **Quake Arena FPS & Lobby** | Swept capsule kinematics, Q3DM17 / ZTN maps, jump pads, AI bots & WebRTC/WS lobby |
| `matrix` | **Metallic-Roughness Matrix** | PBR shader grid inspecting roughness & metallic steps |
| `studio` | **Trefoil Knot Studio** | High-poly procedural torus/trefoil turntable with post-processing bloom |
| `single` | **Single PBR Material Preview** | Interactive Cook-Torrance PBR, wireframe, normal visualizer & hologram inspector |
| `bingo` | **3D Diamond Drum Bingo** | Physics-driven bingo drum and standalone game UI |
| `slot_machine` | **3D Casino Slot Machine** | Three-reel slot game and standalone casino UI |
| `glb_character` | **GLB Character & Collision** | Standalone character and collision workbench |

---

## Rendering & Physics Highlights

- **WebGL 2.0 Pipeline (`src/core/Engine.js` & `src/shaders/`)**:
  - PBR Cook-Torrance GGX / Schlick-Smith shader (`PbrShaders.js`) and fast mobile Blinn-Lambert material mode (`FS_CHEAP_FPS`).
  - Offscreen framebuffer post-processing with thresholded bloom & screen-space crepuscular god rays (`PostProcessShaders.js`).
  - Adaptive Level-of-Detail policy (`KillerEngine.js`) tuned for desktop and mobile GPUs.
- **Worker-Threaded Physics (`physics-worker.js`)**:
  - Runs simulation loops off the main render thread for Plinko, Roulette wheel/ball dynamics, and collision queries.
- **Audio & Speech (`app/audio/`)**:
  - Procedural Web Audio synthesizer (`RetroSoundSynth.js`) with zero external SFX dependencies for UI/combat cues.
  - Web Speech API voice announcer (`WebSpeechAnnouncer.js`) with dual voice profiles and customizable 4-case action voice triggers.

---

## Getting Started

### Requirements
- **Node.js 18+**

### Install & Run
```bash
npm install
npm run dev
```
Open `http://localhost:3000/` in a modern WebGL 2.0 browser.

### Scripts
- `npm run dev` — Starts the Node HTTP & WebSocket server (`server.js`) on port `3000`.
- `npm run start` — Starts the production Node server (`server.js`).
- `npm run build` / `npm run build:prod` — Bundles and minifies the MOBA app into `dist/`; JavaScript bundles use `.min.js` filenames.
- `npm run build:dev` — Bundles the MOBA app without minification and includes source maps.
- Add `-- --demo=pong` (or another supported build target) to either build command to select a page, for example `npm run build:prod -- --demo=pong`.
- `npm run lint` — Runs `node --check` syntax validation across all JavaScript modules in `src/`, `app/`, `demos/`, `api/`, `maps/`, `tools/`, and root scripts.

---

## License & Asset Attributions

- **Engine Code**: MIT License.
- **3D Models & Audio**:
  - Soldier / Hero `.glb` characters & animations courtesy of **Mixamo** (`soldier.glb` & hero rigs).
  - **Towers WoW** by CGArt ([Sketchfab](https://skfb.ly/6XtCI)) — CC BY 4.0.
  - **Djinn Bestiary — Ancient Oddities Vol. 1** potion icons.
  - **BLACK FLY** by Audionautix — CC BY-SA 3.0; additional tracks by Dvir Silverstone & Emmraan via Pixabay.
