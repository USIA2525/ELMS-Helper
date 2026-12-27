import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const isWatch = process.argv.includes('--watch');
const rootDir = process.cwd();
const publicDir = path.join(rootDir, 'public');
const distDir = path.join(rootDir, 'dist');

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

fs.rmSync(distDir, { recursive: true, force: true });
copyDirRecursive(publicDir, distDir);

const sharedOptions = {
  bundle: true,
  sourcemap: false,
  minify: true,
  target: ['chrome120'],
  logLevel: 'info',
};

// Content scripts must be classic IIFE so Chrome MV3 content_scripts execute cleanly
const iifeConfigs = [
  {
    ...sharedOptions,
    format: 'iife',
    entryPoints: ['src/content/earlyDarkMode.ts'],
    outfile: 'dist/content/earlyDarkMode.js',
  },
  {
    ...sharedOptions,
    format: 'iife',
    entryPoints: ['src/content/index.ts'],
    outfile: 'dist/content/index.js',
  },
];

// Background service worker & extension pages use ESM
const esmConfigs = [
  {
    ...sharedOptions,
    format: 'esm',
    entryPoints: ['src/background/serviceWorker.ts'],
    outfile: 'dist/background/serviceWorker.js',
  },
  {
    ...sharedOptions,
    format: 'esm',
    entryPoints: ['src/popup/popup.ts'],
    outfile: 'dist/popup/popup.js',
  },
  {
    ...sharedOptions,
    format: 'esm',
    entryPoints: ['src/options/options.ts'],
    outfile: 'dist/options/options.js',
  },
];

const allConfigs = [...iifeConfigs, ...esmConfigs];

if (isWatch) {
  const contexts = await Promise.all(allConfigs.map((cfg) => esbuild.context(cfg)));
  await Promise.all(contexts.map((ctx) => ctx.watch()));
  console.log('Watching for changes...');
} else {
  await Promise.all(allConfigs.map((cfg) => esbuild.build(cfg)));
  console.log('Build complete -> dist/');
}
