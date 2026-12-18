#!/usr/bin/env node
/**
 * Enforces the engine-core boundary:
 *   1. src/ never imports anything from outside src/        (core is self-contained)
 *   2. Outside src/, the ONLY importable core file is src/index.js  (single `killer` namespace)
 *   3. Every relative import in the repo resolves
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const ENTRY = path.join(SRC, 'index.js');
const SKIP = new Set(['node_modules', '.git', 'dist', 'assets']);
const inside = (dir, file) => file === dir || file.startsWith(dir + path.sep);

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
  }
})(ROOT);

const problems = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g)) {
    const spec = m[1];
    const target = path.resolve(path.dirname(file), spec);
    const rel = path.relative(ROOT, file);
    if (!fs.existsSync(target)) { problems.push(`${rel}: broken import "${spec}"`); continue; }
    if (inside(SRC, file) && !inside(SRC, target)) {
      problems.push(`${rel}: core imports outside src/ -> "${spec}"`);
    }
    if (!inside(SRC, file) && inside(SRC, target) && target !== ENTRY) {
      problems.push(`${rel}: reaches into core internals "${spec}" (use \`killer\` from src/index.js)`);
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n') + `\n\n${problems.length} boundary problem(s).`);
  process.exit(1);
}
console.log(`core boundary OK (${files.length} files checked)`);
