// The app's languages. UI strings live in locales/<lang>/<namespace>.json, one namespace per
// area of the app; English is the source. The chosen language is a setting (LANGUAGES below):
// switching it re-renders every t().
//
// Locales load on demand: at startup only the active language's UI namespaces are fetched (one
// chunk per language, see vite.config.ts), another language when the reader switches to it, and
// the large `content` namespace (bot, opening and story copy) only once a data module that uses
// it is imported (requireContent, called by i18n/content.ts). There is no runtime fallback
// language: parity.test.ts keeps every namespace key-for-key with en.
import i18n, { type BackendModule, type FormatterModule, type ReadCallback } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { placeholderText } from '../lib/notation';
import { createSetting } from '../lib/settings';

export const LANGUAGES = ['en', 'es', 'pt', 'de'] as const;
export type Language = typeof LANGUAGES[number];
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch' };
/** Use the same locale for browser narration and the document. */
export const languageTag = (lang: string) => (lang === 'pt' ? 'pt-BR' : lang === 'de' ? 'de-DE' : lang);

// The English content file mirrors the text already in the data modules. Keep it
// for translators and parity checks without shipping a second copy to browsers.
const CONTENT_NS = 'content';
const loaders = import.meta.glob<Record<string, unknown>>(
  ['./locales/*/*.json', '!./locales/en/content.json'], { import: 'default' });

/** Read UI namespaces off the English files. Other languages also load content. */
const uiNamespaces = Object.keys(loaders)
  .map(path => path.match(/^\.\/locales\/en\/([\w-]+)\.json$/)?.[1])
  .filter((ns): ns is string => Boolean(ns));
export const NAMESPACES = [...uiNamespaces, CONTENT_NS];

/** Opening names, part by part ("Najdorf Variation" → "Variante Najdorf"): not UI strings but
 * torre/content/<lang>/openings.json, which torre/tools/opening_names.py writes and the Python reads
 * too. English has no file: the names are English. Loaded on demand; see requireOpeningNames. */
export const OPENING_NAMES_NS = 'openingNames';
const openingLoaders = import.meta.glob<Record<string, string>>('../../../torre/content/*/openings.json', { import: 'default' });

const lazyLocales: BackendModule = {
  type: 'backend',
  init() { /* nothing to configure */ },
  read(lng: string, ns: string, callback: ReadCallback) {
    const openings = ns === OPENING_NAMES_NS;
    const load = openings ? openingLoaders[`../../../torre/content/${lng}/openings.json`] : loaders[`./locales/${lng}/${ns}.json`];
    if (!load) { callback(null, {}); return; }
    load().then(data => callback(null, lng === 'pt' && !openings ? pluralZero(data) : data), (error: Error) => callback(error, false));
  },
};

// The plural rules count 0 as one in Portuguese ("0 partida"), but Brazilians write "0 partidas":
// every plural also gets the "zero" form i18next looks for first.
function pluralZero<T>(node: T): T {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    out[key] = pluralZero(value);
    if (key.endsWith('_other')) out[key.replace(/_other$/, '_zero')] ??= value;
  }
  return out as T;
}

// Every {{value}} passes through here, so a move is written in the reader's piece letters.
const moveFormatter: FormatterModule = {
  type: 'formatter',
  init() { /* nothing to configure */ },
  add() { /* the locales use no named formats */ },
  addCached() { /* the same */ },
  format: (value, _format, lng) => placeholderText(value, lng) as string,
};

const apply = (lang: Language) => {
  void i18n.changeLanguage(lang);
  if (typeof document !== 'undefined') document.documentElement.lang = languageTag(lang);
};
export const language = createSetting<Language>('chess-jd-language', 'en', LANGUAGES, apply);

/** Resolves once the active language's UI namespaces are loaded. */
export const i18nReady: Promise<unknown> = i18n.use(lazyLocales).use(moveFormatter).use(initReactI18next).init({
  lng: language.get(),
  supportedLngs: [...LANGUAGES],
  fallbackLng: false,
  defaultNS: 'common',
  ns: uiNamespaces,
  interpolation: { escapeValue: false, alwaysFormat: true },
  returnNull: false,
  // Re-render t() users when a namespace lands (the content namespace arrives after first paint).
  react: { bindI18nStore: 'added' },
});
if (typeof document !== 'undefined') document.documentElement.lang = languageTag(language.get());

let contentLoading: Promise<unknown> | null = null;

/** Start loading the content namespace (idempotent). Once requested, it also loads on language switches. */
export function requireContent(): Promise<unknown> {
  contentLoading ??= i18nReady.then(() => i18n.loadNamespaces(CONTENT_NS));
  return contentLoading;
}

let openingNamesLoading: Promise<unknown> | null = null;

/** Start loading the opening names (idempotent); like the content namespace, they then follow language switches. */
export function requireOpeningNames(): Promise<unknown> {
  openingNamesLoading ??= i18nReady.then(() => i18n.loadNamespaces(OPENING_NAMES_NS));
  return openingNamesLoading;
}

/** Resolves when the content namespace is loaded, if anything has asked for it; otherwise at once. */
export function contentSettled(): Promise<unknown> {
  return contentLoading ?? Promise.resolve();
}

export default i18n;
