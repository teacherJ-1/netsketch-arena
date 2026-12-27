import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_SRC = path.join(ROOT, 'dist');
const ELECTRON_DIST = path.join(ROOT, 'node_modules', 'electron', 'dist');
const ICON_PATH = path.join(ROOT, 'public', 'assets', 'app_icon.ico');
const OUT_APP_DIR = path.join(ROOT, 'release', 'NetSketch Arena');

const require = createRequire(path.join(ROOT, 'package.json'));
const { rcedit } = require('rcedit');
const esbuild = require('esbuild');

async function main() {
  if (!fs.existsSync(path.join(ELECTRON_DIST, 'electron.exe'))) {
    throw new Error(`Missing electron.exe in ${ELECTRON_DIST}`);
  }
  if (!fs.existsSync(path.join(DIST_SRC, 'index.html'))) {
    throw new Error(`Missing compiled frontend in ${DIST_SRC}. Run "npm run build" first.`);
  }

  const existingSavesDir = path.join(OUT_APP_DIR, 'saves');
  const preservedSaves = [];
  if (fs.existsSync(existingSavesDir)) {
    for (const name of fs.readdirSync(existingSavesDir)) {
      const full = path.join(existingSavesDir, name);
      if (fs.statSync(full).isFile()) {
        preservedSaves.push({ name, data: fs.readFileSync(full) });
      }
    }
  }

  fs.rmSync(OUT_APP_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_APP_DIR, { recursive: true });

  console.log('[1/4] Copying Electron runtime...');
  fs.cpSync(ELECTRON_DIST, OUT_APP_DIR, { recursive: true });
  fs.mkdirSync(existingSavesDir, { recursive: true });
  for (const item of preservedSaves) {
    fs.writeFileSync(path.join(existingSavesDir, item.name), item.data);
  }

  const oldExe = path.join(OUT_APP_DIR, 'electron.exe');
  const newExe = path.join(OUT_APP_DIR, 'NetSketch Arena.exe');
  fs.renameSync(oldExe, newExe);

  const defaultAsar = path.join(OUT_APP_DIR, 'resources', 'default_app.asar');
  if (fs.existsSync(defaultAsar)) fs.unlinkSync(defaultAsar);

  console.log('[2/4] Bundling Electron backend & frontend into resources/app...');
  const appDir = path.join(OUT_APP_DIR, 'resources', 'app');
  fs.mkdirSync(path.join(appDir, 'electron'), { recursive: true });

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const prodPkg = {
    name: pkg.name,
    productName: 'NetSketch Arena',
    version: pkg.version,
    description: pkg.description,
    main: 'electron/main.cjs',
  };
  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(prodPkg, null, 2), 'utf8');

  const electronDir = path.join(ROOT, 'electron');
  // cryptoBackend.cjs is bundled via esbuild with its internal crypto helper modules inlined.
  const BUNDLED_CRYPTO_MODULES = new Set([
    'cryptoBackend.cjs',
    'cryptoKeys.cjs',
    'cryptoCcm.cjs',
    'cryptoSignatures.cjs',
  ]);
  const electronFiles = fs
    .readdirSync(electronDir)
    .filter((f) => f.endsWith('.cjs') && !BUNDLED_CRYPTO_MODULES.has(f));
  for (const f of electronFiles) {
    fs.copyFileSync(path.join(electronDir, f), path.join(appDir, 'electron', f));
  }
  await esbuild.build({
    entryPoints: [path.join(electronDir, 'cryptoBackend.cjs')],
    outfile: path.join(appDir, 'electron', 'cryptoBackend.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
  });
  for (const f of electronFiles) {
    const src = fs.readFileSync(path.join(electronDir, f), 'utf8');
    for (const match of src.matchAll(/require\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)) {
      const target = path.resolve(appDir, 'electron', match[1]);
      if (!fs.existsSync(target)) {
        throw new Error(`Bundled electron/${f} requires missing relative module: ${match[1]}`);
      }
    }
  }
  fs.cpSync(DIST_SRC, path.join(appDir, 'dist'), { recursive: true });

  console.log('[3/4] Stamping custom icon & version info...');
  await rcedit(newExe, {
    icon: ICON_PATH,
    'file-version': `${pkg.version}.0`,
    'product-version': `${pkg.version}.0`,
    'version-string': {
      ProductName: 'NetSketch Arena',
      FileDescription: 'NetSketch Arena — Hand-drawn Network Protocol, Cryptography & Cyber Warfare Sandbox',
      CompanyName: 'NetSketch Studio',
      OriginalFilename: 'NetSketch Arena.exe',
      InternalName: 'NetSketchArena',
    },
  });

  console.log(`[4/4] Done! Portable Windows build ready at:\n  ${newExe}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
