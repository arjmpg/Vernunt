import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function collectUsedLucideIcons(srcDir: string): Set<string> | null {
  const used = new Set<string>();
  const stack = [srcDir];
  const importBlockRe = /import\s*\{([\s\S]*?)\}\s*from\s*['"]lucide-react['"]/g;
  const unsafeImportRe = /import\s+(?:\*\s+as|[^'"{]*\bicons\b)[^;]*from\s*['"]lucide-react['"]/g;

  while (stack.length > 0) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (!/\.(?:tsx?|jsx?|mjs)$/.test(entry.name)) continue;
      const content = fs.readFileSync(fullPath, 'utf8');
      if (!content.includes('lucide-react')) continue;
      if (unsafeImportRe.test(content)) return null;
      unsafeImportRe.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = importBlockRe.exec(content)) !== null) {
        const specifiers = match[1].split(',');
        for (const rawSpec of specifiers) {
          const cleaned = rawSpec.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
          if (!cleaned || /^type\s+/.test(cleaned)) continue;
          const imported = cleaned.split(/\s+as\s+/)[0].trim();
          if (imported === 'icons' || imported === 'createLucideIcon') return null;
          if (imported) used.add(imported);
        }
      }
      importBlockRe.lastIndex = 0;
    }
  }
  return used;
}

function pruneLucideBarrelPlugin(): Plugin {
  const barrelSuffix = '/lucide-react/dist/esm/lucide-react.js';
  let usedIcons: Set<string> | null = null;

  return {
    name: 'prune-lucide-barrel',
    enforce: 'pre',
    apply: 'build',
    buildStart() {
      usedIcons = collectUsedLucideIcons(path.resolve(process.cwd(), 'src'));
    },
    load(id) {
      if (!usedIcons || usedIcons.size === 0) return null;
      const normalized = id.replace(/\\/g, '/').split('?')[0];
      if (!normalized.endsWith(barrelSuffix)) return null;

      let source: string;
      try {
        source = fs.readFileSync(normalized, 'utf8');
      } catch {
        return null;
      }
      const lines = source.split('\n');
      const kept: string[] = [];
      for (const line of lines) {
        if (!line.startsWith('export { default as ')) continue;
        const fromIdx = line.indexOf('} from ');
        if (fromIdx === -1) continue;
        const inner = line.slice('export { '.length, fromIdx);
        const parts = inner.split(',');
        const matched = parts.filter((part) => {
          const asParts = part.trim().split(/\s+as\s+/);
          const exportName = asParts[1]?.trim();
          return exportName ? usedIcons!.has(exportName) : false;
        });
        if (matched.length > 0) {
          kept.push(`export { ${matched.join(', ')} ${line.slice(fromIdx)}`);
        }
      }
      return kept.length > 0 ? kept.join('\n') : null;
    },
  };
}

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';
  if (isBuild) {
    process.env.NODE_ENV = 'production';
  }
  return {
  esbuild: isBuild ? { jsx: 'automatic' } : undefined,
  plugins: [
    ...(isBuild ? [pruneLucideBarrelPlugin()] : [react()]),
    {
      name: 'apk-mime-type',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url && (req.url.endsWith('.apk') || req.url.includes('android-apk'))) {
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader('Content-Disposition', 'attachment; filename="vernunt-app.apk"');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Transfer-Encoding', 'binary');
          }
          next();
        });
      },
    },
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
  server: {
    port: 3000,
    host: true,
    hmr: false,
    watch: {
      ignored: [
        '**/dist/**',
        '**/data/**',
        '**/uploads/**',
        '**/public/sitemap*.xml',
        '**/public/vernunt-indexnow-key.txt',
        '**/public/vernunt-ios-project.zip',
        '**/public/vernunt.mobileconfig',
      ],
    },
  },
  build: {
    copyPublicDir: false,
    emptyOutDir: true,
    modulePreload: false,
    target: 'es2020',
    minify: 'esbuild',
    cssMinify: 'esbuild',
    reportCompressedSize: false,
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      treeshake: {
        propertyReadSideEffects: false,
        tryCatchDeoptimization: false,
        unknownGlobalSideEffects: false,
        moduleSideEffects: (id) => {
          if (/\.(?:css|scss|sass|less)(?:\?|$)/i.test(id)) return true;
          if (id.includes('node_modules')) {
            if (
              id.includes('lucide-react') ||
              id.includes('recharts') ||
              id.includes('d3-') ||
              id.includes('framer-motion') ||
              id.includes('lodash') ||
              id.includes('date-fns')
            ) {
              return false;
            }
            return true;
          }
          if (id.includes('/src/main.tsx') || id.endsWith('index.html')) return true;
          return false;
        },
      },
      output: {
        manualChunks(id) {
          if (id.includes('/src/data/')) {
            return 'app-data';
          }
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('@google/genai')) {
              return 'vendor-genai';
            }
            if (id.includes('framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('canvas-confetti')) {
              return 'vendor-confetti';
            }
            if (id.includes('recharts')) {
              return 'vendor-charts';
            }
            if (id.includes('react-markdown') || id.includes('remark') || id.includes('rehype') || id.includes('unified') || id.includes('micromark')) {
              return 'vendor-markdown';
            }
            if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('pdf-parse')) {
              return 'vendor-pdf';
            }
            if (id.includes('tesseract')) {
              return 'vendor-ocr';
            }
            if (id.includes('qrcode') || id.includes('jsqr')) {
              return 'vendor-qr';
            }
          }
        },
      },
    },
  },
  };
});
