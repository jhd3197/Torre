// What a match's poster looks like: its picture and the color of its paper. The words are in arena.json (shows.<slug>).
export type Paper = 'forest' | 'wine' | 'amber' | 'night' | 'cream';

export const POSTERS: Record<string, { art: string; paper: Paper }> = {
  'the-mate-that-was-not-there': { art: 'qg-two-doors', paper: 'night' },
  'the-queen-was-gone': { art: 'shocked-queen', paper: 'wine' },
  'seventy-one-impossible-moves': { art: 'exploding-board', paper: 'amber' },
  'called-one-move-early': { art: 'qg-tempted-pawn', paper: 'amber' },
  'the-pawn-that-became-a-knight': { art: 'qg-lasker-trap', paper: 'cream' },
  'saved-by-checks': { art: 'alarm-king', paper: 'forest' },
  'seven-knight-moves': { art: 'lightning-knight', paper: 'forest' },
  'one-pawn-traps-a-queen': { art: 'trapped-queen', paper: 'cream' },
  'already-there': { art: 'only-move', paper: 'amber' },
  'the-patient-bishop': { art: 'hanging-bishop', paper: 'wine' },
};

export const posterArt = (slug: string) => `art/video/moment-${POSTERS[slug]?.art ?? 'spotlight-board'}.webp`;
export const posterPaper = (slug: string): Paper => POSTERS[slug]?.paper ?? 'cream';
