// Every namespace must carry exactly the English keys in each language: a key only in en shows English
// to everyone else, and a key only in a translation is a leftover from something renamed or removed.
import { LANGUAGES } from './index';

const files = import.meta.glob<{ default: Record<string, unknown> }>('./locales/*/*.json', { eager: true });

function byLanguage(lang: string): Map<string, Record<string, unknown>> {
  const namespaces = new Map<string, Record<string, unknown>>();
  for (const [path, module] of Object.entries(files)) {
    const [, fileLang, ns] = path.match(/\.\/locales\/(\w+)\/([\w-]+)\.json$/) ?? [];
    if (fileLang === lang && ns) namespaces.set(ns, module.default);
  }
  return namespaces;
}

/** Dotted paths to every leaf; arrays count as one leaf (their length may differ by language). */
function keys(value: unknown, prefix = '', out: string[] = []): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) keys(child, prefix ? `${prefix}.${key}` : key, out);
  } else {
    out.push(prefix);
  }
  return out;
}

const en = byLanguage('en');

describe.each(LANGUAGES.filter(lang => lang !== 'en'))('%s', lang => {
  const translated = byLanguage(lang);

  test('has the same namespaces as en', () => {
    expect([...translated.keys()].sort()).toEqual([...en.keys()].sort());
  });

  test.each([...en.keys()].sort())('the %s namespace has the same keys as en', ns => {
    const english = new Set(keys(en.get(ns)));
    const own = new Set(keys(translated.get(ns) ?? {}));
    expect({
      missing: [...english].filter(key => !own.has(key)),
      onlyHere: [...own].filter(key => !english.has(key)),
    }).toEqual({ missing: [], onlyHere: [] });
  });
});
