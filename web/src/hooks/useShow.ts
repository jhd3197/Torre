// Plays a recorded match (lib/arenaShows.ts) like a film: one beat after another, each for as long as
// there is something to see or read. It waits while nobody can see it, and it ends; it never loops.
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNarration } from './useNarration';
import { REVIEW_RATE } from './useReviewVoice';
import { moveSound } from './useSounds';
import { arenaSound, beatMs, commentOn, momentAt, nextMoment, plyAt, reelOf, triedBy, type Show } from '../lib/arenaShows';
import { openingFamily } from '../lib/commentary';
import { openingName } from '../lib/openingNames';
import { motionReduced } from '../lib/settings';
import { playEffect } from '../lib/sounds';

const FAST = 2; // twice the speed, without the voice

const usePageHidden = () => {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const look = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return hidden;
};

/** `inView`: whether the board is on screen; the match waits when it is not. */
export function useShow(show: Show, inView = true) {
  const { i18n } = useTranslation('commentary');
  const reel = useMemo(() => reelOf(show), [show]);
  const { beats, moves } = reel;
  const last = beats.length - 1;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => !motionReduced());
  const [fast, setFast] = useState(false);
  const hidden = usePageHidden();
  const sound = arenaSound.use();
  const { speak, stop } = useNarration();

  const beat = beats[at];
  const ply = plyAt(beat);
  const ended = at === last;
  const running = playing && inView && !hidden;
  const lines = useMemo(
    () => (ply ? commentOn(reel, ply, name => openingFamily(openingName(name, i18n.language))) : []),
    [reel, ply, i18n.language],
  );
  const attempt = beat.kind === 'try' ? show.impossible[beat.ply][beat.index] : null;
  // While it plays, only words worth stopping for; on a pause, whatever the model said about the move.
  const quote = beat.kind === 'move' && (reel.quotes.has(ply) || !playing || ended) ? show.says[ply] ?? '' : '';
  const wait = beatMs(show, beat, quote, lines.join(' '));

  const sounds = useEffectEvent(() => {
    if (!sound) return;
    if (beat.kind === 'move') playEffect(moveSound(moves[ply - 1].san));
    else if (beat.kind === 'try' && beat.index === 0) playEffect('wrong');
  });
  useEffect(() => { if (running) sounds(); }, [at, running]);

  // The next beat comes when this one has been seen and, with the sound on, said.
  useEffect(() => {
    if (!running) return;
    let seen = false, said = true;
    const next = () => { if (seen && said) setAt(index => Math.min(index + 1, last)); };
    if (sound && !fast && beat.kind === 'move' && lines.length) {
      said = false;
      speak({ parts: lines, rate: REVIEW_RATE }, () => { said = true; next(); });
    }
    const timer = setTimeout(() => { seen = true; next(); }, fast ? wait / FAST : wait);
    return () => { clearTimeout(timer); stop(); };
  }, [at, beat, running, sound, fast, lines, wait, last, speak, stop]);

  const toggle = useCallback(() => {
    if (ended) { setAt(0); setPlaying(true); } else setPlaying(on => !on);
  }, [ended]);
  /** To the position after a move; 0 is the start. */
  const seek = useCallback((to: number) => setAt(to <= 0 ? 0 : beats.findIndex(b => b.kind === 'move' && b.ply === to)), [beats]);
  const upcoming = nextMoment(show, ply);
  /** To the next big moment: one move early, so it is seen coming. */
  const jump = useCallback(() => {
    if (!upcoming) return;
    const first = beats.findIndex(b => b.kind !== 'open' && b.ply === upcoming[0]);
    setAt(now => (now < first - 1 ? first - 1 : first));
    setPlaying(true);
  }, [beats, upcoming]);

  return {
    reel, beat, at, ply, attempt, quote, lines, ended, playing: playing && !ended, fast, sound,
    moment: beat.kind === 'move' ? momentAt(show, ply) : null,
    tried: triedBy(show, beat), hasMoment: !!upcoming,
    toggle, seek, jump, setFast, setSound: arenaSound.set,
  };
}

export type Playback = ReturnType<typeof useShow>;
