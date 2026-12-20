// An opening's name in the reader's language, for showing and saying it. The English name stays the
// key everywhere else (the opening book, storyFor, grouping, PGN files), so translate only at the
// point of display. Each part between ": " and ", " is looked up on its own in
// torre/content/<lang>/openings.json, as translations.opening_name does in Python; a part the table
// does not know stays English.
import i18n, { OPENING_NAMES_NS, requireOpeningNames } from '../i18n';

void requireOpeningNames();

/** "Sicilian Defense: Najdorf Variation" → "Defensa Siciliana: Variante Najdorf" for a Spanish reader. */
export function openingName(name: string, lang: string = i18n.language): string {
  if (!name || lang === 'en') return name;
  return name.split(/(: |, )/).map((part, i) => (i % 2 ? part
    : (i18n.getResource(lang, OPENING_NAMES_NS, part, { keySeparator: false }) as string | undefined) ?? part)).join('');
}
