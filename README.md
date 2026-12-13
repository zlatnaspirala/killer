# Killer

**Pure Web JavaScript WebGL2 3D Engine — Modular Single Responsibility Architecture**

Killer is a browser-native ES-module 3D rendering, physics, audio, and multiplayer game engine built directly on **WebGL 2.0**, **GLSL ES shaders**, **Web Workers**, **Web Audio / Web Speech**, and **WebSockets / WebRTC**, running on a lightweight **Node.js** backend.

<img src="https://raw.githubusercontent.com/zlatnaspirala/killer/refs/heads/main/logo.jpeg" width="320" />

Live Workbench: https://killer-engine.ai.studio/

---

## Design Philosophy: Pure Web JS + Single Responsibility Principle (SRP)

Rather than mixing rendering, math, physics, asset loading, networking, UI overlays, and game rules into one monolithic file, the engine is split into clean ES modules where every module owns a single concern:

- **`main.js`** — Slim bootstrap entry point that instantiates `EngineApp` when the DOM is ready.
- **No C++ toolchain or build step required to run** — Browser ES modules execute natively over Node HTTP/Vite with zero CMake, Emscripten, or WASM compilation steps.

---

## Project Architecture

```text
.
├── main.js                           # Slim bootstrap entry point (instantiates EngineApp)
├── index.js                          # Unified engine root namespace export (`killer` object)
├── physics-worker.js                 # Dedicated Web Worker for rigid-body & analytical physics
├── server.js                         # Production Node HTTP + WebSocket server (MOBA parties, Roulette backend, WebRTC signaling)
├── network.config.js                 # Client multiplayer & signaling transport configuration
├── vite.config.js                    # Vite config mounting api/backend-middleware.js
├── build.js                          # Vite development and production build entry -> dist/
├── sw.js                             # Service Worker caching heavy .glb / .mp3 assets
├── api/
│   └── backend-middleware.js         # Vite dev middleware (/api/health, /api/webrtc/signal, /api/matchmaking/lobby, /ws)
├── shaders/
│   ├── pbr.vert.glsl                 # Standalone PBR vertex shader reference
│   └── pbr.frag.glsl                 # Standalone PBR fragment shader reference
├── maps/
│   ├── index.js                      # Map registry, materials catalog & stair generators
│   ├── catalog.js                    # Elemental & pickup item catalog
│   ├── q3dm17.js                     # Space arena map geometry, jump pads & spawns
│   ├── ztn.js                        # Industrial arena map definition
│   └── utils.js                      # Arena map builder utilities
├── public/                           # Standalone per-demo HTML pages & shared style.css
│   ├── moba.html                     # Default MOBA HTML entry
│   ├── pong.html                     # Retro 3D Arcade Pong HTML entry
│   ├── roulette.html                 # 3D Physics Roulette HTML entry
│   ├── plinko.html                   # 3D Plinko Cascade HTML entry
│   ├── sliding_puzzle.html           # 3D Sliding Puzzle HTML entry
│   ├── fps_shooter.html              # Quake Arena FPS HTML entry
│   └── style.css                     # Viewport, HUD, MOBA & workbench styles
├── demos/                            # Root modular demo extensions (importing { killer } from '../index.js')
│   ├── SlidingPuzzleDemo.js          # Dynamic UV-split 3D tile puzzle with shuffle & solver state
│   ├── PlinkoDemo.js                 # Worker-driven pin cascade board with impact rings & trails
│   ├── RouletteDemo.js               # Synchronized 3D Roulette wheel, physics ball & live countdown
│   ├── PongDemo.js                   # Retro 3D neon arcade Pong with AI/2P paddles & synth SFX
│   └── moba/
│       ├── MobaHeroData.js           # Hero roster (Arissa, Bot, Erika, Monster, Skeletonz, Woman Mobile) & abilities
│       ├── MobaShop.js               # Gold economy, item shop & potion inventory
│       ├── MobaAudio.js              # MOBA background music tracks & ability audio cues
│       ├── MobaEntities.js           # Towers, Nexus, lane creep waves & jungle/forest layout
│       ├── MobaCombat.js             # Basic attacks, Q/W/E/R spell execution & damage popups
│       ├── MobaRenderer.js           # 3D lane rendering, spell VFX, minimap & health bars
│       └── MobaGame.js               # MOBA party lobby, match lifecycle, HUD bindings & win conditions
└── src/
    ├── app/
    │   └── DemoRegistry.js           # App demo catalog, lazy extension loaders & build targets
    ├── core/
    │   ├── DemoRegistry.js           # Core demo ID normalization & predicates
    │   ├── EngineApp.js              # Central WebGL2 render pipeline & subsystem coordinator
    │   ├── KillerEngine.js           # Platform tier detection & LOD policy
    │   ├── ProceduralGeometryFactory.js # MOBA forest layout & procedural mesh helpers
    │   └── SacredGeometryFactory.js  # Sacred & showcase geometric structures
    ├── math/
    │   └── Mat4.js                   # Column-major 4x4 matrix, camera view/projection & vector math
    ├── shaders/
    │   ├── BillboardShaders.js       # 3D-to-screen billboard sprite & health-bar shaders
    │   ├── PbrShaders.js             # Cook-Torrance PBR, wireframe, normals, hologram & fast FPS shaders
    │   ├── PostProcessShaders.js     # Fullscreen post-processing pass (bloom & crepuscular god rays)
    │   └── SkyShaders.js             # Procedural animated sky dome shader
    ├── geometry/
    │   ├── ObjParser.js              # Wavefront .OBJ mesh parser
    │   └── Primitives.js             # Torus, Trefoil knot, Cube, Sphere, Ring, Disk, Pyramid & SkyDome
    ├── loaders/
    │   └── GLBLoader.js              # Binary glTF 2.0 (.glb) mesh, node & skeletal animation parser/skinning
    ├── audio/
    │   ├── RetroSoundSynth.js        # Procedural Web Audio API synthesizer for SFX & arcade stingers
    │   └── WebSpeechAnnouncer.js     # Dual-profile Web Speech API announcer with 4-variant action lines
    ├── net/
    │   ├── NetworkManager.js         # Lobby state, peer sync & transport facade
    │   └── transports/               # WebSocket, WebRTC peer & adapter implementations
    ├── systems/
    │   ├── CollisionSystem.js        # Swept capsule kinematics, AABB/sphere world & jump-pad solver
    │   ├── FpsArenaSystem.js         # FPS weapons, projectile simulation, bot AI & item pickups
    │   └── GpuParticleSystem.js      # GPU particle emitter & instanced spark/trail renderer
    └── ui/
        ├── ConsoleTerminalUI.js      # Engine log stream & backend shell terminal panel
        ├── InputController.js        # Keyboard, pointer lock, orbit/pan, virtual joystick & canvas clicks
        ├── ShowroomUI.js             # Showroom controls, debug overlays & status indicators
        └── WorkspaceUI.js            # Project subtabs, scene hierarchy, demo switcher & GLB/OBJ export
```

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

- **WebGL 2.0 Pipeline (`src/core/EngineApp.js` & `src/shaders/`)**:
  - PBR Cook-Torrance GGX / Schlick-Smith shader (`PbrShaders.js`) and fast mobile Blinn-Lambert material mode (`FS_CHEAP_FPS`).
  - Offscreen framebuffer post-processing with thresholded bloom & screen-space crepuscular god rays (`PostProcessShaders.js`).
  - Adaptive Level-of-Detail policy (`KillerEngine.js`) tuned for desktop and mobile GPUs.
- **Worker-Threaded Physics (`physics-worker.js`)**:
  - Runs simulation loops off the main render thread for Plinko, Roulette wheel/ball dynamics, and collision queries.
- **Audio & Speech (`src/audio/`)**:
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
- `npm run lint` — Runs `node --check` syntax validation across all JavaScript modules in `src/`, `api/`, `maps/`, and root scripts.

---

## License & Asset Attributions

- **Engine Code**: MIT License.
- **3D Models & Audio**:
  - Soldier / Hero `.glb` characters & animations courtesy of **Mixamo** (`soldier.glb` & hero rigs).
  - **Towers WoW** by CGArt ([Sketchfab](https://skfb.ly/6XtCI)) — CC BY 4.0.
  - **Djinn Bestiary — Ancient Oddities Vol. 1** potion icons.
  - **BLACK FLY** by Audionautix — CC BY-SA 3.0; additional tracks by Dvir Silverstone & Emmraan via Pixabay.
