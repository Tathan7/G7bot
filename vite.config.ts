import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Keep dist/ lean: copy src/assets if present, and remove duplicated
      // public/assets/aistudio files from dist/ because server.ts parses CSVs
      // lazily with caching and streams reference PDFs on demand via /api/research/assets/*.
      {
        name: 'optimize-dist-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const dupAiStudioAssets = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(dupAiStudioAssets)) {
            fs.rmSync(dupAiStudioAssets, {recursive: true, force: true});
          }
          const dupUploadsAssets = path.resolve(distDir, 'assets/uploads');
          if (fs.existsSync(dupUploadsAssets)) {
            fs.rmSync(dupUploadsAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
