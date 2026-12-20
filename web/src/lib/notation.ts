// Chess moves in the reader's piece letters. The app keeps every move in English notation (Nf3), and so
// do PGN files; only what a Portuguese reader sees changes (Cf3), to match the lessons' text.
import i18n from 'i18next';

/** Piece letters as written in a language, where they differ from English: typed moves take these. */
export const PIECE_LETTERS: Record<string, Record<string, string>> = {
  es: { R: 'K', D: 'Q', T: 'R', A: 'B', C: 'N' },
  pt: { R: 'K', D: 'Q', T: 'R', B: 'B', C: 'N' },
};

/** Languages whose lesson text quotes moves in their own letters, so boards and lists do too. */
const SHOWN: Record<string, Record<string, string>> = {
  pt: Object.fromEntries(Object.entries(PIECE_LETTERS.pt).map(([own, english]) => [english, own])),
};

const PIECE = /\b[KQRBN](?=[a-h]?[1-8]?x?[a-h][1-8])|(?<=[a-h][18]=)[QRBN]/g;

/** English moves in the reader's letters: "Nf3" or "1. Nf3 Nc6" → "1. Cf3 Cc6". Give it English only. */
export function sanText(text: string, lang = i18n.language || 'en'): string {
  const letters = SHOWN[lang.slice(0, 2)];
  return letters ? text.replace(PIECE, piece => letters[piece]) : text;
}

const ONE_MOVE = /^(?:\d+\s*(?:\.{1,3}|…)\s*)?[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?[!?]*$/;

/** A value about to fill a {{placeholder}}: a move is written in the reader's letters. */
export const placeholderText = <T>(value: T, lang?: string): T | string =>
  (typeof value === 'string' && ONE_MOVE.test(value) ? sanText(value, lang) : value);
