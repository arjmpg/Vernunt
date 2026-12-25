import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production';
  }
  return {
  plugins: [
    react(),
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
