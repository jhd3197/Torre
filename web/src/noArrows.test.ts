// Links, buttons and labels are words: no arrow is typed beside them, in any language. ‹ and › may stand
// alone in a button that has a name for screen readers (previous, next).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ARROW = /[\u2190-\u21ff\u2794\u2798-\u27af\u27b1-\u27be\u27f0-\u27ff\u2900-\u297f\u2b00-\u2b11]|&(?:[lrud]|n[ew]|s[ew])arr;/;
const BESIDE_WORDS = /(?<![>'"])[‹›]|[‹›](?![<'"])|content: ?["'][‹›]/;
/** A traveler's row says "chef · Valencia → Madrid"; data/bots.ts shows it in words. */
const ROUTE = /(?<= · )([^·→"'\n]+) → (?=[^·→"'\n]+["'])/g;
const COMMENTS = /\/\*[\s\S]*?\*\/|(?<=^|[^:'"`])\/\/.*$/gm;

const files = (folder: string): string[] => readdirSync(folder).flatMap(name => {
  const path = join(folder, name);
  return statSync(path).isDirectory() ? files(path) : /\.(tsx?|json|scss)$/.test(name) && !name.includes('.test.') ? [path] : [];
});

function arrows(text: string) {
  return text.replace(COMMENTS, comment => comment.replace(/[^\n]/g, '')).replace(ROUTE, '$1 to ')
    .split('\n').flatMap((line, at) => {
      // The pattern that reads a route, and the two step buttons that name where they go.
      if (line.includes('\\s*→\\s*') || line.includes('{sibling(')) return [];
      return ARROW.test(line) || BESIDE_WORDS.test(line) ? [`${at + 1}: ${line.trim().slice(0, 120)}`] : [];
    });
}

test('no page shows an arrow beside its words', () => {
  const all = files(__dirname);
  expect(all.length).toBeGreaterThan(200);
  expect(all.flatMap(path => arrows(readFileSync(path, 'utf8')).map(line => `${relative(__dirname, path)}:${line}`))).toEqual([]);
});

test('the check knows an arrow from a step button', () => {
  for (const bad of ['Manage →', 'More ↗', '<a>← Back</a>', '‹ All bots', '{t("next")} ›', 'content: "›";', '&rarr;']) expect(arrows(bad), bad).toHaveLength(1);
  for (const good of ['aria-label={t("prev")}>‹</button>', '// Settings → AI', '/* ← / → step */', "'chef · Valencia → Madrid',"]) expect(arrows(good), good).toEqual([]);
});
