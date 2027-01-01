import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import esbuild from 'esbuild';

const execFileAsync = promisify(execFile);
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const assetsDir = path.join(distDir, 'assets');

function buildClientDefines() {
  const envObj = {
    BASE_URL: '/',
    MODE: 'production',
    DEV: false,
    PROD: true,
    SSR: false,
  };
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith('VITE_') && v !== undefined) {
      envObj[k] = v;
    }
  }
  const define = {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'import.meta.env': JSON.stringify(envObj),
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.SSR': 'false',
    'import.meta.env.MODE': JSON.stringify('production'),
    'import.meta.env.BASE_URL': JSON.stringify('/'),
  };
  for (const [k, v] of Object.entries(envObj)) {
    if (k.startsWith('VITE_')) {
      define[`import.meta.env.${k}`] = JSON.stringify(v);
    }
  }
  return define;
}

const ignoreCssPlugin = {
  name: 'ignore-root-tailwind-css',
  setup(build) {
    build.onResolve({ filter: /index\.css$/ }, () => ({
      path: 'ignored-index-css',
      namespace: 'empty-css',
    }));
    build.onLoad({ filter: /.*/, namespace: 'empty-css' }, () => ({
      contents: '',
      loader: 'js',
    }));
  },
};

// Replicate Vite's lucide-react tree-shaking safety check so esbuild only parses used icons if needed
async function buildClient() {
  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
    outdir: distDir,
    entryNames: 'assets/[name]-[hash]',
    chunkNames: 'assets/[name]-[hash]',
    assetNames: 'assets/[name]-[hash]',
    publicPath: '/',
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020'],
    jsx: 'automatic',
    minify: true,
    sourcemap: false,
    metafile: true,
    logLevel: 'warning',
    define: buildClientDefines(),
    plugins: [ignoreCssPlugin],
    loader: {
      '.jpg': 'file',
      '.jpeg': 'file',
      '.png': 'file',
      '.webp': 'file',
      '.svg': 'file',
      '.gif': 'file',
      '.ico': 'file',
      '.woff': 'file',
      '.woff2': 'file',
      '.ttf': 'file',
      '.json': 'json',
    },
  });

  let entryFile = '';
  for (const [outPath, meta] of Object.entries(result.metafile.outputs)) {
    if (meta.entryPoint && meta.entryPoint.endsWith('src/main.tsx')) {
      entryFile = path.relative(distDir, path.resolve(rootDir, outPath)).replace(/\\/g, '/');
      break;
    }
  }
  if (!entryFile) {
    throw new Error('Could not locate built client entry bundle for src/main.tsx');
  }
  return entryFile;
}

async function buildCss() {
  const tmpCss = path.join(distDir, '.tw-build.css');
  const tailwindCli = path.join(rootDir, 'node_modules', 'tailwindcss', 'lib', 'cli.js');
  await execFileAsync(process.execPath, [
    tailwindCli,
    '-i', path.join(rootDir, 'src', 'index.css'),
    '-o', tmpCss,
  ], {
    cwd: rootDir,
    env: { ...process.env, NODE_ENV: 'production' },
  });
  const rawCss = fs.readFileSync(tmpCss, 'utf8');
  const minified = esbuild.transformSync(rawCss, { loader: 'css', minify: true }).code;
  const cssBuffer = Buffer.from(minified, 'utf8');
  const hash = crypto.createHash('sha256').update(cssBuffer).digest('hex').slice(0, 8);
  const outName = `index-${hash}.css`;
  fs.writeFileSync(path.join(assetsDir, outName), cssBuffer);
  fs.unlinkSync(tmpCss);
  return `assets/${outName}`;
}

async function buildServer() {
  await esbuild.build({
    entryPoints: [path.join(rootDir, 'server.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    outfile: path.join(distDir, 'server.cjs'),
    logLevel: 'warning',
  });
}

function writeDistIndexHtml(entryJs, entryCss) {
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const scriptTag = `<script type="module" crossorigin src="/${entryJs}"></script>`;
  const styleTag = `<link rel="stylesheet" crossorigin href="/${entryCss}">`;
  let out = htmlSrc.replace(
    /<script\s+type="module"\s+src="\/src\/main\.tsx"\s*><\/script>/i,
    scriptTag
  );
  if (!out.includes(scriptTag)) {
    out = out.replace('</body>', `  ${scriptTag}\n</body>`);
  }
  out = out.replace('</head>', `    ${styleTag}\n  </head>`);
  fs.writeFileSync(path.join(distDir, 'index.html'), out, 'utf8');
}

async function main() {
  const t0 = Date.now();
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  // Run sequentially to keep peak container RSS as low as possible alongside the running dev server
  const entryJs = await buildClient();
  await buildServer();
  const entryCss = await buildCss();

  writeDistIndexHtml(entryJs, entryCss);

  // Mirror static SEO / iOS artifacts after dist/ is ready
  await execFileAsync(process.execPath, [path.join(rootDir, 'scripts', 'generate-sitemap.js')], { cwd: rootDir });
  await execFileAsync(process.execPath, [path.join(rootDir, 'scripts', 'generate-ios-bundle.js')], { cwd: rootDir });

  console.log(`Built client (${entryJs}), CSS (${entryCss}), and server.cjs in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
