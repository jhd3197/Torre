import { isHosted } from './lib/studio';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, preloadInitialPage } from './App';
import { applySavedSettings } from './lib/settings';
import { initAudio } from './lib/music';
import { i18nReady } from './i18n';
import './lib/keys';
import './lib/splash';
import './styles/main.scss';

// Vela serves Torre below /apps/chess/, while torre.sh serves it at /. The
// injected <base> keeps one worker confined to the right app in either place.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const script = new URL('sw.js', document.baseURI);
    navigator.serviceWorker.register(script.href).catch(() => {
      // Torre still works online when a browser does not support the worker.
    });
  });
}

applySavedSettings();
// Hosted games use the same built-in loop. Local installs can supply a theme MP3.
initAudio(isHosted() ? null : undefined);
preloadInitialPage();
// The stylesheets load beside the page, not before it (vite.config.ts): those still marked "print" are on their way.
// One that failed is not, and one that hangs gets ten seconds: the app shows without it.
const styled = [...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet][media=print]')]
  .filter(link => new URL(link.href).origin === location.origin)
  .map(link => new Promise(done => {
    link.addEventListener('load', done);
    link.addEventListener('error', done);
    setTimeout(done, 10_000);
  }));
// The app shows once its styles and the active language's strings are in, so nothing flashes unstyled or as raw keys.
void Promise.allSettled([i18nReady, ...styled]).then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
