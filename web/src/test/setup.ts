import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { resetSettings } from '../lib/settings';
import { resetSounds } from '../hooks/useSounds';
import { forgetAccount } from '../hooks/useHostedAccount';
import i18n, { i18nReady, language, LANGUAGES, NAMESPACES, OPENING_NAMES_NS } from '../i18n';

// Role queries over a full board (64 buttons plus the layout) are slow in jsdom.
configure({ asyncUtilTimeout: 4000 });

// Locales load lazily in the app; tests get every language and namespace up front, so renders
// and language switches stay synchronous.
beforeAll(async () => {
  await i18nReady;
  await i18n.loadNamespaces([...NAMESPACES, OPENING_NAMES_NS]);
  await i18n.loadLanguages([...LANGUAGES]);
});

// The page of the last test is taken down after the cleanup below. What it still saves or reads back goes here.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetSettings();
});

afterEach(() => {
  resetSounds();
  forgetAccount();
  language.set('en');
  resetSettings();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
