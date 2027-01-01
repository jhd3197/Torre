// locales/en/content.json is generated from the data files' translatable fields, so the translator
// always works from the real English. Regenerate after editing content:
//   UPDATE_CONTENT=1 npx vitest run src/i18n/content.test.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT_REGISTRY } from './content';
import '../data/bots';
import '../data/botMechanics';
import '../data/openings';
import '../data/openingLines';
import i18n, { language } from './index';
import { botById } from '../data/bots';

const FILE = join(__dirname, 'locales', 'en', 'content.json');

function nested() {
  const out: Record<string, unknown> = {};
  for (const [key, value] of [...CONTENT_REGISTRY.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const parts = key.split('.');
    let node = out;
    for (const part of parts.slice(0, -1)) node = (node[part] ??= {}) as Record<string, unknown>;
    node[parts.at(-1)!] = value;
  }
  return out;
}

test('locales/en/content.json matches the data files', () => {
  const expected = JSON.stringify(nested(), null, 1) + '\n';
  if (process.env.UPDATE_CONTENT) writeFileSync(FILE, expected, 'utf8');
  expect(readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n')).toBe(expected);
});

test('English uses the original content without loading a second copy', () => {
  expect(i18n.getResourceBundle('en', 'content')).toEqual({});
  expect(botById('charlie-scout')!.kind).toBe('scout');
});

test('content follows the language, falling back to English', async () => {
  // A bundle with only the title translated, in place of the real Spanish one for this test.
  const real = i18n.getResourceBundle('es', 'content');
  i18n.removeResourceBundle('es', 'content');
  i18n.addResourceBundle('es', 'content', { bots: { 'charlie-scout': { kind: 'explorador' } } });
  const bot = botById('charlie-scout')!;
  const english = { kind: bot.kind, desc: bot.desc };
  try {
    language.set('es');
    expect(bot.kind).toBe('explorador');
    expect(bot.desc).toBe(english.desc);
    language.set('en');
    expect(bot.kind).toBe(english.kind);
  } finally {
    i18n.removeResourceBundle('es', 'content');
    if (real) i18n.addResourceBundle('es', 'content', real);
  }
});
