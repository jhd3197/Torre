// The clock and the pauses around a run: when time starts, when the next board comes, when the other side moves.
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { createRun, type Plan } from '../../lib/minigames/run';
import type { Action } from '../../lib/minigames/types';
import { useSounds } from '../../hooks/useSounds';

/** Time to read the task before the clock starts, and to see what happened before the next board. */
const READ = 900, RIGHT = 620, WRONG = 1900;
/** The last part of the time, when Rooky gets nervous. */
const HURRY = 0.3;

const usePageHidden = () => {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const look = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return hidden;
};

export function useRun(plan: Plan) {
  const [run] = useState(() => createRun(plan));
  const [state, setState] = useState(run.state);
  const sounds = useSounds();
  const hidden = usePageHidden();
  const clocked = plan.kind !== 'game' || !!plan.game.quick;
  const total = state.round.seconds * 1000;
  const left = useRef(total + READ);
  const [clock, setClock] = useState({ key: 0, delay: READ, on: false });
  const [hurry, setHurry] = useState(false);
  const { index, phase, scene } = state;
  const waits = !!scene.then;

  const expire = useEffectEvent(() => { sounds.wrong(); setState(run.expire()); });
  const settle = useEffectEvent(() => {
    const answered = run.state.scene.then?.scene.moved;
    if (answered) sounds.move();
    setState(run.settle());
  });
  const next = useCallback(() => setState(run.next()), [run]);

  useEffect(() => { left.current = run.state.round.seconds * 1000 + READ; setHurry(false); }, [index, run]);

  useEffect(() => {
    if (!clocked || phase !== 'play' || waits || hidden) return;
    const began = performance.now();
    const over = setTimeout(() => expire(), left.current);
    const soon = setTimeout(() => setHurry(true), Math.max(0, left.current - total * HURRY));
    setClock({ key: began, delay: left.current - total, on: true });
    return () => {
      clearTimeout(over);
      clearTimeout(soon);
      left.current -= performance.now() - began;
      setClock(now => ({ ...now, on: false }));
    };
  }, [clocked, index, phase, waits, hidden, total]);

  useEffect(() => {
    if (!scene.then || phase !== 'play') return;
    const timer = setTimeout(() => settle(), scene.then.ms);
    return () => clearTimeout(timer);
  }, [scene, phase]);

  // The next board is made in a quiet moment of this one.
  useEffect(() => {
    if (phase !== 'play') return;
    const timer = setTimeout(() => run.prepare(), 350);
    return () => clearTimeout(timer);
  }, [run, index, phase]);

  useEffect(() => {
    if (phase !== 'right' && phase !== 'wrong') return;
    const timer = setTimeout(next, phase === 'right' ? RIGHT : WRONG);
    return () => clearTimeout(timer);
  }, [phase, index, next]);

  function act(action: Action) {
    if (run.state.phase !== 'play') return;
    const { pieces } = run.state.scene;
    const after = run.act(action);
    if (action.type === 'move') sounds.drop(pieces, action.from + action.to);
    if (after.phase === 'right') sounds.correct();
    else if (after.phase === 'wrong') sounds.wrong();
    else if (action.type !== 'move') sounds.move();
    setState(after);
  }

  return { state, act, next, stop: () => setState(run.stop()), hurry: hurry && phase === 'play', clock: clocked ? { ...clock, total } : null };
}
