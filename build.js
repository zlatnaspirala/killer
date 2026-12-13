import fs from 'fs';
import path from 'path';

const DEMO_FILES_MAP = {
  moba: ['demos/moba'],
  pong: ['demos/PongDemo.js'],
  bingo: ['demos/BingoDemo.js'],
  roulette: ['demos/RouletteDemo.js'],
  plinko: ['demos/PlinkoDemo.js'],
  sliding_puzzle: ['demos/SlidingPuzzleDemo.js'],
  slot_machine: ['demos/SlotMachineDemo.js'],
  fps_shooter: [],
  glb_character: []
};

function parseDemoArg() {
  const args = process.argv.slice(2);
  let demo = 'moba';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--demo=')) {
      demo = arg.slice('--demo='.length);
    } else if (arg === '--demo' && args[i + 1]) {
      demo = args[++i];
    } else if (!arg.startsWith('-')) {
      demo = arg;
    }
  }
  const normalized = String(demo || 'moba').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DEMO_FILES_MAP, normalized)) {
    console.error(`❌ Unknown demo "${demo}". Available: ${Object.keys(DEMO_FILES_MAP).join(', ')}`);
    process.exit(1);
  }
  return normalized;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyEntry(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    copyDir(src, dest);
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

const targetDemo = parseDemoArg();
const distDir = 'dist';
const htmlSource = path.join('public', `${targetDemo}.html`);

if (!fs.existsSync(htmlSource)) {
  console.error(`❌ Missing per-demo HTML template: ${htmlSource}`);
  process.exit(1);
}

console.log(`🚀 Building Pure Web JS Engine demo: [${targetDemo}] -> /${distDir}...`);

const sharedSources = [
  'main.js',
  'index.js',
  'physics-worker.js',
  'vite.config.js',
  'server.js',
  'network.config.js',
  'sw.js',
  'README.md',
  '.env.example',
  'assets',
  'shaders',
  'src',
  'maps',
  'api'
];

try {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // Per-demo HTML entry -> dist/index.html, and CSS/favicon from public/
  copyEntry(htmlSource, path.join(distDir, 'index.html'));
  copyEntry(path.join('public', 'style.css'), path.join(distDir, 'style.css'));
  copyEntry(path.join('public', 'favicon.ico'), path.join(distDir, 'favicon.ico'));

  // Core shared engine files & assets
  for (const src of sharedSources) {
    copyEntry(src, path.join(distDir, path.basename(src)));
  }

  // Only copy the requested demo module(s) from root demos/
  const demoSources = DEMO_FILES_MAP[targetDemo] || [];
  for (const demoSrc of demoSources) {
    copyEntry(demoSrc, path.join(distDir, demoSrc));
  }

  console.log(`✅ Build succeeded for [${targetDemo}] -> /${distDir}/index.html`);
} catch (err) {
  console.error(`❌ Build failed for [${targetDemo}]:`, err);
  process.exit(1);
}
