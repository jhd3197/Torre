/// <reference types="vitest/config" />
import { defineConfig, searchForWorkspaceRoot, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { copyPublic } from './scripts/bot-art.mjs';
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';

// The Python server (torre/server/studio.py) serves the built app from ../torre/ui.
// Built asset paths are relative; studio.py adds a <base href> pointing at the
// app root, so they also work under a proxy prefix such as Vela's /apps/chess/.
const studio = process.env.STUDIO_URL ?? 'http://127.0.0.1:1886';

// In development Vite serves every route at the root, so the app root is "/".
// (In production studio.py writes a relative <base> for each page instead.)
// The coach (Python) speaks lines from the same locale files the interface uses; an installed
// package has no web/ folder, so the build ships a copy next to the app (paths.LOCALES).
const shipLocales: Plugin = {
  name: 'torre-ship-locales',
  apply: 'build',
  closeBundle() {
    copyPublic(resolve(__dirname, 'public'), resolve(__dirname, '../torre/ui'));
    for (const ext of ['js', 'wasm']) {
      cpSync(resolve(__dirname, 'node_modules/stockfish/bin/stockfish-19-lite-single.' + ext),
        resolve(__dirname, '../torre/ui/assets/stockfish-lite-v1900200.' + ext));
    }
    cpSync(resolve(__dirname, 'node_modules/stockfish/Copying.txt'), resolve(__dirname, '../torre/ui/assets/stockfish-license.txt'));
    cpSync(resolve(__dirname, 'src/i18n/locales'), resolve(__dirname, '../torre/ui/locales'), { recursive: true });
  },
};

const devBase: Plugin = {
  name: 'torre-dev-base',
  apply: 'serve',
  transformIndexHtml: html => html.replace('<head>', '<head><base href="/">'),
};

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), devBase, shipLocales],
  resolve: { alias: { '#jdm-reader': resolve(import.meta.dirname, 'src/vendor/jdm/jdm.js') } },
  build: {
    outDir: '../torre/ui',
    emptyOutDir: true,
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        // Pages are lazy route chunks (App.tsx). On top of that: the framework in one long-cached
        // vendor chunk, and each language's UI strings in one chunk (instead of ~30 tiny ones).
        // content.json stays its own chunk per language; it loads only with the data that uses it.
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|i18next|react-i18next)[\\/]/, priority: 2 },
            {
              name: (id: string) => {
                const [, lang, ns] = id.match(/[\\/]i18n[\\/]locales[\\/](\w+)[\\/]([\w-]+)\.json$/) ?? [];
                if (!lang) return null;
                return ns === 'content' ? `content-${lang}` : `i18n-${lang}`;
              },
              priority: 1,
            },
          ],
        },
      },
    },
  },
  // changeOrigin off: the string shorthand rewrites Host to the studio's port, which then no longer
  // matches the page's Origin, and studio.py refuses every POST as cross-origin.
  // /audio is the installed voice packs (studio.py serves them from the data folder).
  // torre/content (grading.json, the opening names) sits beside the Python that reads it too; the dev server may serve it.
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), '../torre/content'] }, proxy: { '/api': { target: studio, changeOrigin: false }, '/pieces': { target: studio, changeOrigin: false }, '/audio': { target: studio, changeOrigin: false } } },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'], css: false },
}));
