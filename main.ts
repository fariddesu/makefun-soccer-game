// Solstice Derby — make.fun "Make the best soccer game" hand-in entrypoint (Node 22, stdlib only).
// Copies static game/ and screenshots/ into /output (or MAKEFUN_OUTPUT_DIR locally) and builds
// /output/dossier.json deterministically via the unchanged kit library vendor/makefun-game.ts.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const entryRoot = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(targetDir, { recursive: true });
cpSync(join(entryRoot, 'game'), join(targetDir, 'game'), { recursive: true });
mkdirSync(join(targetDir, 'screenshots'), { recursive: true });
if (existsSync(join(entryRoot, 'screenshots'))) {
  cpSync(join(entryRoot, 'screenshots'), join(targetDir, 'screenshots'), { recursive: true });
}

const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierBytes = buildDossier(targetDir, dossierCaps);
  writeFileSync(join(targetDir, 'dossier.json'), dossierBytes);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(buildRefusalSummary(targetDir, dossierCaps, err));
  process.exitCode = 1;
}

function inspectEntryRefusals(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const maxFiles = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPathBytes = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };

  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory');
  } else {
    let entryCount = 0;
    let totalBytes = 0;
    let indexBytes: number | null = null;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const full = rel === '' ? gameDir : join(gameDir, rel);
      for (const item of readdirSync(full, { withFileTypes: true })) {
        const sub = rel === '' ? item.name : `${rel}/${item.name}`;
        entryCount += 1;
        const pBytes = Buffer.byteLength(sub);
        if (pBytes > maxPathBytes) {
          problems.push(`dossier cap: game/${sub} path is ${fmt(pBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }
        const st = lstatSync(join(gameDir, sub));
        if (st.isDirectory()) {
          stack.push(sub);
        } else if (st.isFile()) {
          totalBytes += st.size;
          if (sub === 'index.html') indexBytes = st.size;
        } else {
          problems.push(`dossier: game/${sub} must be a regular file or directory`);
        }
      }
    }
    if (entryCount > maxFiles) {
      problems.push(`dossier cap: game/ has ${fmt(entryCount)} entries (max ${fmt(maxFiles)})`);
    }
    if (totalBytes > maxBytes) {
      problems.push(`dossier cap: game/ is ${fmt(totalBytes)} bytes (max ${fmt(maxBytes)})`);
    }
    if (indexBytes === null) {
      problems.push('dossier: game/index.html is missing');
    } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) problems.push('dossier: screenshots/ has no images');
    if (names.length > maxShots) problems.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)})`);
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const full = join(shotsDir, name);
      const size = lstatSync(full).size;
      if (size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(full, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngSig);
      const isJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpg) {
        problems.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return problems;
}

function buildRefusalSummary(dir: string, caps: DossierCaps, err: Error): string {
  const issues = inspectEntryRefusals(dir, caps);
  if (issues.length === 0) return `main.ts: buildDossier failed: ${err.message}`;
  return [
    `main.ts: buildDossier refused entry (${issues.length} issue${issues.length === 1 ? '' : 's'}):`,
    ...issues.map((line) => `  - ${line}`),
    `(first error: ${err.message})`,
  ].join('\n');
}
