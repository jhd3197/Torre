import { dropSound, moveSound } from './useSounds';

test('legal placements sound immediately, including en passant and castling', () => {
  const pieces = { e1: 'K', a1: 'R', e5: 'P', d5: 'p', a2: 'p', f3: 'n' };
  expect(['e5e6', 'e5d6', 'f3e5', 'e1c1', 'a2a1n'].map(m => dropSound(pieces, m)))
    .toEqual(['move', 'capture', 'capture', 'castle', 'promote']);
});

test('each move makes its own sound, read from its SAN', () => {
  expect(['e4', 'Nxe5', 'Qh5+', 'Qxf7#', 'O-O', 'O-O-O+', 'e8=Q', 'exd8=N', undefined].map(moveSound))
    .toEqual(['move', 'capture', 'check', 'check', 'castle', 'check', 'promote', 'promote', 'move']);
});
