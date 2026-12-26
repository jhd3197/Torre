import { useEffect } from 'react';
import { castlingRook } from '../lib/boardTools';
import type { Verdict } from '../components/VerdictBar';
import { playCheck, playEffect, type MoveSound, type SoundEffect } from '../lib/sounds';
import { lessonSound } from '../lib/audio';

export { playCue, primeMoveSound, resetSounds, soundEffects, SYNTH_CUES, type MoveSound, type SynthCue } from '../lib/sounds';

/** Where a sound plays: anywhere, or inside a lesson (where the lesson's mute applies too). */
export type SoundScope = 'app' | 'lesson';

/** Which sound a move makes, read from its SAN: a check over a capture, castling and promotion their own. */
export function moveSound(san?: string): MoveSound {
  if (!san) return 'move';
  if (/[+#]/.test(san)) return 'check';
  if (san.includes('=')) return 'promote';
  if (san.startsWith('O-O')) return 'castle';
  return san.includes('x') ? 'capture' : 'move';
}
/** Local feedback for a move already on the legal list. Check needs the server's SAN. */
export function dropSound(pieces: Record<string, string>, uci: string): MoveSound {
  const piece = pieces[uci.slice(0, 2)];
  if (uci[4]) return 'promote';
  if (piece && castlingRook(piece, uci)) return 'castle';
  // A diagonal pawn move to an empty square takes a pawn en passant.
  if (pieces[uci.slice(2, 4)] || (piece?.toLowerCase() === 'p' && uci[0] !== uci[2])) return 'capture';
  return 'move';
}

function soundsFor(scope: SoundScope) {
  const audible = () => scope !== 'lesson' || lessonSound.get() !== 'off';
  const play = (kind: SoundEffect) => { if (audible()) playEffect(kind); };
  return {
    move: (san?: string) => play(moveSound(san)),
    drop: (pieces: Record<string, string>, uci: string) => play(dropSound(pieces, uci)),
    check: () => { if (audible()) playCheck(); },
    correct: () => play('correct'),
    wrong: () => play('wrong'),
    complete: () => play('complete'),
  };
}
const SOUNDS: Record<SoundScope, ReturnType<typeof soundsFor>> = { app: soundsFor('app'), lesson: soundsFor('lesson') };

/** The sounds as stable callbacks, safe in effect dependency lists. */
export function useSounds(scope: SoundScope = 'app') {
  return SOUNDS[scope];
}

/** Chimes or buzzes whenever the verdict bar commits; neutral stays silent. */
export function useVerdictSound(verdict: Verdict, scope: SoundScope = 'app') {
  useEffect(() => {
    if (verdict === 'correct') SOUNDS[scope].correct();
    else if (verdict === 'wrong') SOUNDS[scope].wrong();
  }, [verdict, scope]);
}
