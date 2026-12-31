// A game under way: one board after another on the whole screen, with Rooky watching.
import { QuickSettings } from '../QuickSettings';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { LEVEL_BOARDS } from '../../lib/minigames';
import { finishRun, startRun, type GamesRecord, type Result } from '../../lib/minigames/record';
import { LIVES, type Plan } from '../../lib/minigames/run';
import type { Choice, Pieces } from '../../lib/minigames/types';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { useWeekBefore } from '../../lib/week';
import { useSounds } from '../../hooks/useSounds';
import { Mascot, type MascotPose } from '../Reward';
import { Toast } from '../Toast';
import { Cross } from './Cross';
import { EndScreen, type Saved } from './EndScreen';
import { manOf, PlayBoard } from './PlayBoard';
import { useRun } from './useRun';

const GLAD: MascotPose[] = ['cheer', 'thumbs-up', 'excited', 'clap', 'proud', 'star', 'wink'];
const WATCHING: MascotPose[] = ['thinking', 'ready', 'neutral', 'calculating', 'determined', 'magnify'];
const SORRY: MascotPose[] = ['dizzy', 'nervous', 'shocked'];
const SECOND_TRY = 2500;
const FACES = [...new Set([...GLAD, ...WATCHING, ...SORRY, 'panic', 'alarm', 'trophy', 'sheepish'])];

function Lives({ left }: { left: number }) {
  const { t } = useTranslation('minigames');
  const set = usePieceSet();
  return (
    <span className="run-lives" role="img" aria-label={t('run.lives', { count: left })}>
      {Array.from({ length: LIVES }, (_, i) => (
        <img key={i} src={pieceSrc('P', set)} alt="" width="40" height="40" data-lost={i >= left || undefined} />
      ))}
    </span>
  );
}

function Choices({ game, choices, live, right, wrong, onPick }: {
  game: string; choices: readonly Choice[]; live: boolean; right?: string; wrong?: string; onPick: (id: string) => void;
}) {
  const { t } = useTranslation(['minigames', 'board']);
  const set = usePieceSet();
  const listed = (pieces: Pieces) => Object.entries(pieces).map(([square, piece]) => t(`board:square.${manOf(piece)}`, { square })).join(', ');
  return (
    <div className="run-choices" data-kind={choices[0].board ? 'board' : choices[0].art ? 'art' : choices[0].piece ? 'piece' : 'word'}
      data-count={choices.length}>
      {choices.map(({ board, ...choice }, i) => {
        const label = board ? t('run.board', { number: i + 1, pieces: listed(board.pieces) })
          : choice.label ? t(`games.${game}.${choice.label}`, choice.values) : t(`men.${manOf(choice.piece!)}`);
        return (
          <button key={choice.id} type="button" className="run-choice" aria-label={label} aria-keyshortcuts={`${i + 1}`} data-right={right === choice.id || undefined}
            data-wrong={wrong === choice.id || undefined} disabled={!live && right !== choice.id && wrong !== choice.id}
            onClick={() => { if (live) onPick(choice.id); }}>
            {board ? <PlayBoard still scene={{ ask: '', seconds: 0, data: null, ...board }} />
              : choice.piece ? <img src={pieceSrc(choice.piece, set)} alt="" width="72" height="72" />
              : choice.art ? <img src={choice.art} alt="" width="160" height="160" /> : <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** After a mistake a tap anywhere goes on. The tap that was the mistake may end over this button and does not count. */
function Skip({ label, onNext }: { label: string; onNext: () => void }) {
  const pressed = useRef(false);
  return (
    <button type="button" className="run-skip" aria-label={label} onPointerDown={() => { pressed.current = true; }}
      onClick={event => { if (pressed.current || !event.detail) onNext(); }} />
  );
}

export function RunScreen({ plan, day, record, onSaved, onAgain, onLevel, onPractise, onExit }: {
  plan: Plan;
  day: string;
  record: GamesRecord;
  onSaved: (record: GamesRecord) => void;
  onAgain: () => void;
  onLevel: (level: number) => void;
  onPractise: (game: string) => void;
  onExit: () => void;
}) {
  const { t } = useTranslation('minigames');
  const set = usePieceSet();
  const sounds = useSounds();
  const { state, act, next, stop, hurry, clock } = useRun(plan);
  const { round, scene, index, phase, lives, solved, misses } = state;
  const { game } = round;
  const words = (key: string, values?: { [name: string]: string | number }) => t(`games.${game.id}.${key}`, values);
  const screen = useRef<HTMLDivElement>(null);
  const keyboard = useRef(false);
  const [saved, setSaved] = useState<Saved>('saving');
  const id = useRef<Promise<string> | null>(null);
  // Without an answer the server is asked again with the next board.
  const begin = useEffectEvent(() => {
    id.current ??= startRun().catch((error: unknown) => { id.current = null; throw error; });
    return id.current;
  });
  useEffect(() => {
    // Rooky's faces come at once when the first board is over.
    for (const face of FACES) new Image().src = `art/mascot/${face}.webp`;
    const { body } = document;
    body.dataset.focus = 'minigame';
    return () => { delete body.dataset.focus; };
  }, []);

  const save = useEffectEvent(() => {
    setSaved('saving');
    const send = () => begin().then(run => finishRun(run, plan, day, state));
    // A server that is only waking up gets a second chance before the player hears of it.
    send().catch(() => new Promise(wait => { setTimeout(wait, SECOND_TRY); }).then(send))
      .then((result: Result) => { setSaved(result); onSaved(result); })
      .catch(() => setSaved('failed'));
  });
  const over = phase === 'over', live = phase === 'play' && !scene.then;
  // The record from before this run: it changes while the end is on screen.
  const [before, setBefore] = useState(record);
  if (!over && before !== record) setBefore(record);
  const week = useWeekBefore(!over);
  useEffect(() => { if (!over) begin().catch(() => { /* the end says it */ }); }, [index, over]);
  // How often the end was sent: once more for every "Try again".
  const [sent, setSent] = useState(1);
  useEffect(() => { if (over) save(); }, [over, sent]);
  useEffect(() => { if (over) sounds.complete(); }, [over, sounds]);

  const leave = () => {
    if (over || plan.kind === 'game' || !solved) onExit();
    else stop();
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    keyboard.current = true;
    if (event.key === 'Escape' && !document.body.querySelector('[role="dialog"]')) leave();
    // The answers under a board are also on the number keys.
    const choice = live && !event.repeat ? scene.choices?.[Number(event.key) - 1] : undefined;
    if (choice) act({ type: 'pick', choice: choice.id });
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    const pointer = () => { keyboard.current = false; };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', pointer);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', pointer); };
  }, []);
  // Somebody who plays with the keys lands in the new board.
  useEffect(() => {
    if (keyboard.current && !over) screen.current?.querySelector<HTMLElement>('.run-play [data-square][tabindex="0"], .run-choice')?.focus();
  }, [index, over]);

  if (over) {
    return (
      <div ref={screen} className="lesson-screen run-screen" data-tone={plan.kind === 'game' ? game.tone : 'mint'} data-over="">
        <EndScreen plan={plan} state={state} before={before} week={week} saved={saved} onRetry={() => setSent(times => times + 1)}
          onAgain={onAgain} onLevel={onLevel} onPractise={onPractise} onExit={onExit} />
        <Toast />
      </div>
    );
  }

  const miss = phase === 'wrong' ? misses[misses.length - 1] : undefined;
  const faster = plan.kind !== 'game' && index > 0 && index % 4 === 0;
  const face: MascotPose = phase === 'right' ? GLAD[solved % GLAD.length] : phase === 'wrong' ? SORRY[lives]
    : hurry ? 'panic' : faster ? 'alarm' : WATCHING[index % WATCHING.length];
  const host = game.host && (phase === 'right' ? game.host.glad : phase === 'wrong' ? game.host.sorry : game.host.calm);
  const picked = (action?: { type: string; choice?: string }) => (action?.type === 'pick' ? action.choice : undefined);

  return (
    <div ref={screen} className="lesson-screen run-screen" data-tone={game.tone} data-phase={phase} data-choices={scene.choices ? '' : undefined}
      data-bare={scene.bare ? (scene.choices?.[0].board ? 'boards' : 'word') : undefined}>
      <h1 className="sr-only">{plan.kind === 'game' ? words('name') : t(plan.kind)}</h1>
      <header className="run-top">
        <button type="button" className="lesson-exit" aria-label={t('run.leave')} title={t('run.leave')} onClick={leave}><Cross /></button>
        {clock ? (
          <span className="run-time" role="img" aria-label={t('run.time')} data-hurry={hurry || undefined}>
            <i key={`${index}-${clock.key}`} data-on={clock.on || undefined}
              style={{ animationDuration: `${clock.total}ms`, animationDelay: `${clock.delay}ms` }} />
          </span>
        ) : (
          <span className="run-pips" role="img" aria-label={t('run.solved', { count: solved })}>
            {Array.from({ length: LEVEL_BOARDS }, (_, i) => <i key={i} data-done={i < solved || undefined} />)}
          </span>
        )}
        <QuickSettings />
        <Lives left={lives} />
      </header>
      <div className="run-body">
        <aside className="run-side">
          {plan.kind !== 'game' && <b className="run-score" key={solved} aria-label={t('run.solved', { count: solved })}>{solved}</b>}
          <div className="run-host">
            {faster && phase === 'play' && <span className="run-bubble">{t('run.faster')}</span>}
            {host ? <img className="mascot run-friend" src={host} alt="" width="260" height="260" /> : <Mascot pose={face} size={260} />}
          </div>
        </aside>
        <section className="run-play" key={index}>
          <p className="run-ask" aria-live="polite">
            {words(scene.ask, { ...scene.values, left: scene.left ?? 0 })}
            {scene.who && <img src={pieceSrc(scene.who, set)} alt={t(`men.${manOf(scene.who)}`)} width="64" height="64" />}
          </p>
          {!scene.bare && (
            <div className="run-room" style={{ '--files': scene.size[0], '--ranks': scene.size[1] } as CSSProperties}>
              <PlayBoard scene={scene} live={live} onAct={act} tried={miss?.tried} answer={miss?.answer}
                solved={phase === 'right'} label={words('name')} />
            </div>
          )}
          {scene.choices && <Choices game={game.id} choices={scene.choices} live={live} onPick={choice => act({ type: 'pick', choice })}
            right={picked(miss?.answer[0])} wrong={picked(miss?.tried)} />}
          <p className="sr-only" role="status">{phase === 'right' ? t('run.right') : phase === 'wrong' ? `${t('run.wrong')} ${t('run.lives', { count: lives })}` : ''}</p>
        </section>
      </div>
      {phase === 'wrong' && <Skip label={t('run.next')} onNext={next} />}
      <Toast />
    </div>
  );
}
