/// <reference types="vitest/config" />
import { defineConfig, searchForWorkspaceRoot, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { copyPublic } from './scripts/bot-art.mjs';
import { cpSync, existsSync, readdirSync } from 'node:fs';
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
    cpSync(resolve(__dirname, 'src/assets/fonts/Nunito-LICENSE.txt'), resolve(__dirname, '../torre/ui/assets/nunito-license.txt'));
    cpSync(resolve(__dirname, 'src/i18n/locales'), resolve(__dirname, '../torre/ui/locales'), { recursive: true });
  },
};

// Two things make the built page start sooner. Its stylesheets load without holding up the first paint, so the
// mark in #root and the splash show at once; main.tsx waits for them before it draws the app. And the page's
// own code and its language, which would start downloading only once the app's code has run, are asked for at
// once: the language saved in this browser (i18n/index.ts), and Home's code on Home.
const fastStart: Plugin = {
  name: 'torre-fast-start',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const chunks = Object.values(bundle ?? {}).filter(file => file.type === 'chunk');
      const home = chunks.find(chunk => chunk.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/pages/HomePage.tsx'));
      const locale = (lang: string) => chunks.find(chunk => chunk.name === `i18n-${lang}`)?.fileName;
      const languages = Object.fromEntries(readdirSync(resolve(__dirname, 'src/i18n/locales')).map(lang => [lang, locale(lang)]));
      if (!home || Object.values(languages).some(file => !file)) throw new Error('Home or a language has no chunk of its own');
      const needed = new Set<string>();
      const follow = (file: string) => {
        const chunk = chunks.find(item => item.fileName === file);
        if (!chunk || needed.has(file) || html.includes(file)) return;
        needed.add(file);
        chunk.viteMetadata?.importedCss.forEach(style => needed.add(style));
        chunk.imports.forEach(follow);
      };
      follow(home.fileName);
      const page = html.replace(/<link rel="stylesheet"((?: crossorigin)?) href="([^"]+)">/g,
        (_, cors: string, href: string) => `<link rel="preload" as="style"${cors} href="${href}"><link rel="stylesheet"${cors} href="${href}" media="print" onload="this.media='all'" onerror="this.media='all'">`);
      return { html: page, tags: [{
        tag: 'script', injectTo: 'head',
        children: `(function () {
    var languages = ${JSON.stringify(languages)}, home = ${JSON.stringify([...needed])}, lang;
    try { lang = localStorage.getItem('chess-jd-language'); } catch (e) { /* private mode */ }
    var files = [languages[lang] || languages.en].concat(location.pathname === new URL(document.baseURI).pathname ? home : []);
    files.forEach(function (file) {
      var link = document.createElement('link'), style = /css$/.test(file);
      link.rel = style ? 'preload' : 'modulepreload'; link.as = style ? 'style' : 'script';
      link.crossOrigin = ''; link.href = file;
      document.head.appendChild(link);
    });
  })();`,
      }] };
    },
  },
};

const devBase: Plugin = {
  name: 'torre-dev-base',
  apply: 'serve',
  transformIndexHtml: html => html.replace('<head>', '<head><base href="/">'),
};

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), devBase, fastStart, shipLocales],
  // Sitting across the table needs its own pictures, which the public art download does not have.
  // A build without them offers the flat board only, so nobody sees an empty room.
  define: { TABLE_ART: !!process.env.VITEST || existsSync(resolve(import.meta.dirname, 'public/art/story/ride-south/walnut.webp')) },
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
            // The bots' names and looks: large, and the same from one release to the next.
            { name: 'characters', test: /[\\/]src[\\/]data[\\/](characters|botOutfits|botFigures|botQuirks)\.ts$/, priority: 2 },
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
