// Links, buttons and labels are words: no arrow is typed or drawn beside them, in any language. ‹ and › may
// stand alone in a button that has a name for screen readers (previous, next). A mark that points down opens a list.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ARROW = /[\u2190-\u21ff\u2794\u2798-\u27af\u27b1-\u27be\u27f0-\u27ff\u25b8-\u25bb\u25c2-\u25c5\u2023\u276e\u276f\u2900-\u297f\u2b00-\u2b11]|&(?:[lrud]|n[ew]|s[ew])arr;/;
/** The step icons, and how each may be used: alone in its button. */
const ICON = /<NavIcon[^>]*\/>|\{(?:BACK|NEXT)_ICON\}/;
const ALONE = new RegExp(`>(?:${ICON.source})</\\w+>`);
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
      if (line.includes('\\s*→\\s*')) return []; // the pattern that reads a route
      return ARROW.test(line) || BESIDE_WORDS.test(line) || (ICON.test(line) && !ALONE.test(line)) ? [`${at + 1}: ${line.trim().slice(0, 120)}`] : [];
    });
}

/** Marks drawn in styles that point left or right: two borders turned on their corner, or a triangle after the words. */
function drawn(css: string) {
  return [...css.matchAll(/([^{};]*)::(before|after)\s*\{([^{}]*)\}/g)].filter(([, name, place, body]) => {
    // A filled shape is the tail of a speech bubble. The key under a board shows the arrows drawn on it.
    if (/background/.test(body) || name.includes('.arrow-key')) return false;
    // Before the words, a triangle is a play sign.
    if (/transparent/.test(body)) return place === 'after' && /border-(?:left|right)(?:-color: ?(?!transparent)|: ?[\d.]+px solid(?! ?transparent))/.test(body);
    const sides = body.match(/border-width: ?([^;]+)/)?.[1].split(' ').map(width => parseFloat(width) > 0)
      ?? ['top', 'right', 'bottom', 'left'].map(side => body.includes(`border-${side}:`));
    const corner = ['1100', '0110', '0011', '1001'].indexOf(sides.map(Number).join('')) * 90 + 45;
    const turn = Number(body.match(/rotate\((-?\d+)deg\)/)?.[1]);
    return corner > 0 && Math.abs(Math.sin((corner + turn) * Math.PI / 180)) > .9;
  }).map(([block]) => block.trim().slice(0, 120));
}

test('no page shows an arrow beside its words', () => {
  const all = files(__dirname);
  expect(all.length).toBeGreaterThan(200);
  expect(all.flatMap(path => {
    const text = readFileSync(path, 'utf8');
    return [...arrows(text), ...(path.endsWith('.scss') ? drawn(text) : [])].map(line => `${relative(__dirname, path)}:${line}`);
  })).toEqual([]);
});

test('the check knows an arrow from a step button', () => {
  for (const bad of ['Manage →', 'More ↗', '<a>← Back</a>', '‹ All bots', '{t("next")} ›', 'content: "›";', '&rarr;', 'Start ▸',
    '<Link to="/"><NavIcon to="previous" />Bots</Link>', '{t("replay")} <NavIcon to="next" /></Link>']) expect(arrows(bad), bad).toHaveLength(1);
  for (const good of ['aria-label={t("prev")}>‹</button>', 'aria-label={t("next")}><NavIcon to="next" size={20} /></button>', '// Settings → AI', '/* ← / → step */', "'chef · Valencia → Madrid',"]) expect(arrows(good), good).toEqual([]);
});

test('the check knows a drawn arrow from a list that opens and a speech bubble', () => {
  for (const bad of ['a::after { border-right: 2px solid; border-top: 2px solid; transform: rotate(45deg); }',
    'a::before { border: solid currentColor; border-width: 0 0 2px 2px; transform: rotate(45deg); }',
    'a::after { border: 5px solid transparent; border-left: 7px solid; }', 'a::after { border: 5px solid transparent; border-left-color: red; }']) expect(drawn(bad), bad).toHaveLength(1);
  for (const good of ['summary::after { border: solid; border-width: 0 2px 2px 0; transform: rotate(45deg); }',
    '.play::before { border: 5px solid transparent; border-left-color: red; }',
    '.bubble::before { background: white; border-left: 1px solid; border-bottom: 1px solid; transform: rotate(45deg); }']) expect(drawn(good), good).toEqual([]);
});
