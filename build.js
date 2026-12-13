import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild } from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const DEMO_FILES_MAP = {
  moba: 'moba.html',
  pong: 'pong.html',
  roulette: 'roulette.html',
  plinko: 'plinko.html',
  sliding_puzzle: 'sliding_puzzle.html',
  fps_shooter: 'fps_shooter.html',
};

function parseArgs(args) {
  const options = { demo: 'moba', mode: 'production' };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--demo=')) {
      options.demo = arg.slice('--demo='.length);
    } else if (arg === '--demo' && args[i + 1]) {
      options.demo = args[++i];
    } else if (arg.startsWith('--mode=')) {
      options.mode = arg.slice('--mode='.length);
    } else if (arg === '--mode' && args[i + 1]) {
      options.mode = args[++i];
    } else if (arg === '--dev') {
      options.mode = 'development';
    } else if (arg === '--prod') {
      options.mode = 'production';
    } else if (!arg.startsWith('-')) {
      options.demo = arg;
    }
  }

  options.demo = String(options.demo || 'moba').trim().toLowerCase();
  options.mode = ['dev', 'development'].includes(String(options.mode).toLowerCase())
    ? 'development'
    : 'production';

  if (!Object.hasOwn(DEMO_FILES_MAP, options.demo)) {
    throw new Error(`Unknown demo "${options.demo}". Available: ${Object.keys(DEMO_FILES_MAP).join(', ')}`);
  }

  return options;
}

function copyEntry(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.cpSync(src, dest, { recursive: true });
}

function copyStaticFiles(demo, mode) {
  const publicDir = path.join(ROOT_DIR, 'public');
  const html = fs.readFileSync(path.join(publicDir, DEMO_FILES_MAP[demo]), 'utf8');
  const bundlePath = mode === 'production'
    ? './bundles/main.min.js'
    : './bundles/main.js';
  const serviceWorkerPath = mode === 'production' ? '/sw.min.js' : '/sw.js';
  const builtHtml = html.replace(
    /<script\s+type="module"\s+src="main\.js"><\/script>/,
    `<script type="module" src="${bundlePath}"></script>`
  ).replace(
    'navigator.serviceWorker.register("/sw.js")',
    `navigator.serviceWorker.register("${serviceWorkerPath}")`
  );

  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), builtHtml);
  copyEntry(path.join(publicDir, 'style.css'), path.join(DIST_DIR, 'style.css'));
  copyEntry(path.join(publicDir, 'favicon.ico'), path.join(DIST_DIR, 'favicon.ico'));
  copyEntry(path.join(ROOT_DIR, 'assets'), path.join(DIST_DIR, 'assets'));
}

async function main() {
  const { demo, mode } = parseArgs(process.argv.slice(2));
  const isProduction = mode === 'production';
  const htmlSource = path.join(ROOT_DIR, 'public', DEMO_FILES_MAP[demo]);

  if (!fs.existsSync(htmlSource)) {
    throw new Error(`Missing per-demo HTML template: ${htmlSource}`);
  }

  console.log(`Building ${demo} (${mode}) into dist/`);

  await viteBuild({
    configFile: path.join(ROOT_DIR, 'vite.config.js'),
    mode,
    define: {
      __KILLER_PHYSICS_WORKER_URL__: JSON.stringify(
        isProduction ? './bundles/physics-worker.min.js' : './bundles/physics-worker.js'
      ),
    },
    build: {
      outDir: DIST_DIR,
      emptyOutDir: true,
      copyPublicDir: false,
      minify: isProduction ? 'esbuild' : false,
      sourcemap: !isProduction,
      assetsDir: 'bundles',
      rollupOptions: {
        input: {
          main: path.join(ROOT_DIR, 'main.js'),
          'physics-worker': path.join(ROOT_DIR, 'physics-worker.js'),
          sw: path.join(ROOT_DIR, 'sw.js'),
        },
        output: {
          entryFileNames: ({ name }) => {
            const extension = isProduction ? '.min.js' : '.js';
            return name === 'sw' ? `sw${extension}` : `bundles/${name}${extension}`;
          },
          chunkFileNames: isProduction ? 'bundles/[name].min.js' : 'bundles/[name].js',
        },
      },
    },
  });

  copyStaticFiles(demo, mode);
  console.log(`Build succeeded: dist/index.html (${demo}, ${mode})`);
}

main().catch((error) => {
  console.error('Build failed:', error);
  process.exitCode = 1;
});
