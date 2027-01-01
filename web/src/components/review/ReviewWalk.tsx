// Going over the game you just played. It runs across the board once under Rooky's looking glass while it is
// analysed; then Rooky takes you through the few moves that decided it, and a slip can be tried again on the board.
import '../../styles/_walk.scss';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '../../data/bots';
import { cachedBoard, fetchPosition, judgeMove, playMove, type PlyEval } from '../../hooks/useChess';
import { useShort, useStacked } from '../../hooks/usePhone';
import { useSounds } from '../../hooks/useSounds';
import type { Sharer } from '../../hooks/useShare';
import xpCoin from '../../assets/xp-coin.webp';
import { finishReview } from '../../lib/gameReview';
import { GRADE_INFO, gradeIcon } from '../../lib/grades';
import { sanText } from '../../lib/notation';
import { isYours, mateFor, moveNumber, rightMoves, squaresOf, standing, tell, worth, type Walk } from '../../lib/reviewWalk';
import { motionReduced } from '../../lib/settings';
import type { BoardState, Color, EngineLine, GameDetail, Grade } from '../../types';
import { Glyph } from '../Glyph';
import { NavIcon } from '../NavIcon';
import { FullPage } from '../over/GameOver';
import { Backdrop } from '../over/stage';
import { MoreMenu } from '../PageTools';
import type { ShareRequest } from '../../lib/share';
import { EvalLine } from './EvalLine';
import { SlideBoard, type Marks } from './SlideBoard';

/** What you have looked at and put right in a game stays, however often you open its review. */
const visits = new Map<string, { shown: boolean; seen: Set<number>; fixed: Set<number> }>();
const visit = (id: string) => {
  let kept = visits.get(id);
  if (!kept) visits.set(id, kept = { shown: false, seen: new Set(), fixed: new Set() });
  return kept;
};
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type Mode = 'scan' | 'ready' | 'walk' | 'play' | 'try' | 'done';
interface Act { label: string; run: () => void; main?: boolean }
interface Talk { pose?: string; title: string; text?: string; brief?: string; icon?: string; acts?: Act[] }
interface View {
  mode: Mode; walk: Walk | null;
  ply: number; pieces: Record<string, string>; ms: number;
  marks: Marks; coin: { square: string; grade: Grade } | null; arrow: [string, string] | null; lens: { square: string; found: boolean } | null;
  /** The key move being talked about, and the one on its way. */
  cur: number | null; going: number | null;
  talk: Talk | 'still';
  /** How far the graph is drawn, the key moves on it, and where the newest coin came from. */
  reach: number; found: number[]; from: DOMRect | null;
}
const CLEAR = { coin: null, arrow: null, lens: null } as const;

export interface ReviewWalkProps {
  id: string; game: GameDetail; you: Color;
  bot?: Bot; botName: string;
  /** The key moves, once every position has been looked at. */
  walk: Walk | null;
  evals: (PlyEval | null)[];
  reviewing: boolean; done: number;
  accuracy: number | null;
  sharer: Sharer; share: (() => ShareRequest) | null; onCopy: () => void;
  onBack: () => void;
  /** The whole review, with every move and its numbers, or its coach. */
  onAll: (coach?: boolean) => void;
}

export function ReviewWalk(props: ReviewWalkProps) {
  const { id, game, you, bot, botName, evals, sharer } = props;
  const { t } = useTranslation('games');
  const phone = useStacked(), short = useShort(), sounds = useSounds();
  const { initialFen, moves } = game, last = moves.length, coach = !!bot?.coach;
  const own = visit(id);
  const say = useCallback((key: string, values?: Record<string, string | number>) => String(t(`walk.${key}` as 'walk.title', values as never)), [t]);

  const [view, setView] = useState<View>(() => ({
    mode: 'scan', walk: null, ply: 0, pieces: cachedBoard(initialFen, moves, 0)?.pieces ?? piecesOf(initialFen), ms: 0, marks: {}, ...CLEAR,
    cur: null, going: null, talk: { pose: 'magnify', title: say('scan'), text: say('scanText') }, reach: 0, found: [], from: null,
  }));
  const [flipped, setFlipped] = useState(you === 'black');
  const live = useRef(view), latest = useRef(props), run = useRef(0), tries = useRef(0), paying = useRef<ReturnType<typeof finishReview> | null>(null), cheered = useRef(false);
  latest.current = props;
  const put = (patch: Partial<View>) => { live.current = { ...live.current, ...patch }; setView(live.current); };
  const alive = (me: number) => me === run.current;
  const lit = (ply: number): Marks => { if (!ply) return {}; const [from, to] = squaresOf(moves[ply - 1].uci); return { from: [from], to: [to] }; };
  const calm = motionReduced();
  const speed = (ms: number) => calm ? 0 : ms;
  const boardAt = (walk: Walk, ply: number, ms: number): Partial<View> => ({ ...CLEAR, ply, pieces: walk.boards[ply].pieces, ms: speed(ms) });

  // ---- the game goes over the board once ----
  async function scan() {
    const me = ++run.current, beat = Math.max(70, Math.min(150, 4600 / last));
    await wait(650);
    for (let ply = 1; ply <= last; ply++) {
      if (!alive(me)) return;
      const board: BoardState | null = cachedBoard(initialFen, moves, ply)
        ?? await fetchPosition(initialFen, moves.slice(0, ply).map(m => m.uci)).catch(() => null);
      if (!alive(me)) return;
      if (!board) break;
      const to = squaresOf(moves[ply - 1].uci)[1];
      put({ ply, pieces: board.pieces, ms: beat * 1.15, marks: lit(ply), lens: { square: to, found: false }, reach: ply });
      await wait(beat);
      const walk = latest.current.walk, grade = walk?.grades[ply];
      if (!alive(me) || !walk?.stops.includes(ply) || !grade) continue;
      const talk = live.current.talk as Talk;
      put({ coin: { square: to, grade }, lens: { square: to, found: true }, talk: { ...talk, pose: walk.slips.includes(ply) ? 'shocked' : 'proud' } });
      await wait(430);
      if (!alive(me)) return;
      put({ from: page.current?.querySelector('.r-coin')?.getBoundingClientRect() ?? null, found: [...live.current.found, ply], coin: null, talk: { ...talk, pose: 'magnify' } });
    }
    await wait(500);
    if (alive(me)) void settle();
  }
  /** Rooky keeps looking until every position has been analysed. */
  async function settle() {
    const me = ++run.current;
    let idle = 0;
    while (!latest.current.walk) {
      // The engine gave up or is not there: the full page says so and still shows the moves.
      if (!latest.current.reviewing && ++idle > 8) return props.onAll();
      if (live.current.talk !== 'still') put({ talk: 'still', reach: last });
      await wait(200);
      if (!alive(me)) return;
    }
    ready(latest.current.walk);
  }
  function ready(walk: Walk) {
    run.current++;
    own.shown = true;
    const slips = walk.slips.length, good = walk.stops.length > slips, accuracy = latest.current.accuracy;
    put({
      ...boardAt(walk, last, 200), marks: lit(last), walk, mode: 'ready', cur: null, going: null, reach: last, found: walk.stops,
      talk: { pose: 'idea', title: accuracy == null ? say('done') : say('accuracy', { n: Math.round(accuracy) }),
        text: slips ? say(good ? 'foundBoth' : 'found', { count: slips }) : say(good ? 'foundGood' : 'foundNone') },
    });
  }

  // ---- going from one key move to the next ----
  /** Goes to a key move, playing what lies between on the way. */
  async function travel(walk: Walk, stop: number) {
    const me = ++run.current, { ply } = live.current;
    let at = ply > stop || ply === last ? Math.max(0, stop - 7) : Math.min(ply, stop - 1);
    const jump = at !== ply;
    put({ ...(jump ? { ...boardAt(walk, at, 260), marks: lit(at) } : CLEAR), mode: 'walk', cur: null, going: stop,
      talk: { pose: 'host', title: say('onTo', { n: moveNumber(game, stop) }) } });
    if (!calm) {
      await wait(jump ? 320 : 180);
      const gap = Math.max(55, Math.min(230, 1500 / Math.max(1, stop - at)));
      while (++at < stop) {
        if (!alive(me)) return;
        put({ ...boardAt(walk, at, gap * 1.3), marks: lit(at) });
        await wait(gap);
      }
      await wait(260);
    }
    if (alive(me)) land(walk, stop);
  }
  function land(walk: Walk, stop: number) {
    run.current++;
    tries.current = 0;
    own.seen.add(stop);
    const slip = walk.slips.includes(stop), squares = squaresOf(moves[stop - 1].uci), grade = walk.grades[stop]!;
    sounds.move(moves[stop - 1].san);
    put({ ...boardAt(walk, stop, 320), mode: 'walk', cur: stop, going: null, marks: { [slip ? 'bad' : 'good']: squares }, coin: { square: squares[1], grade },
      talk: { ...tell(walk, stop, coach ? null : botName, say), icon: gradeIcon(grade),
        acts: slip ? [{ label: say('try'), run: () => attempt(walk, stop), main: true }, { label: say('show'), run: () => void reveal(walk, stop) }] : undefined } });
    // Having seen them all is what counts: going back to the result now pays just like finishing here.
    if (walk.stops.every(ply => own.seen.has(ply))) void pay();
  }
  function show(walk: Walk, ply: number, ms = 260, passing = false) {
    if (walk.stops.includes(ply) && !passing) return land(walk, ply);
    const grade = walk.grades[ply], white = game.initialFen.split(' ')[1] === 'b' ? ply % 2 === 0 : ply % 2 === 1;
    put({ ...boardAt(walk, ply, ms), marks: lit(ply), cur: null, going: null, mode: live.current.mode === 'play' ? 'play' : 'walk',
      talk: !ply || !grade ? { pose: 'host', title: say('start'), text: say('startText') }
        : { pose: 'host', title: `${moveNumber(game, ply)}${white ? '.' : '...'} ${sanText(moves[ply - 1].san)}`, icon: gradeIcon(grade),
          text: isYours(game, you, ply) ? GRADE_INFO[grade].message : coach ? say('coachPlayed') : say('theirs', { name: botName }) } });
  }
  function stop() {
    run.current++;
    if (live.current.mode !== 'scan') put({ mode: 'walk', cur: /ready|done/.test(live.current.mode) ? null : live.current.cur });
  }
  function step(by: number) {
    const { walk, going, ply, mode } = live.current;
    if (!walk) return;
    stop();
    if (going) return land(walk, going);
    const to = Math.max(0, Math.min(last, ply + by));
    if (to === ply && mode === 'walk') return;
    if (to && !walk.stops.includes(to)) sounds.move(moves[to - 1].san);
    show(walk, to);
  }
  async function auto(walk: Walk) {
    stop();
    const me = run.current;
    put({ mode: 'play' });
    while (live.current.ply < last) {
      await wait(live.current.ply ? 620 : 250);
      if (!alive(me)) return;
      const ply = live.current.ply + 1;
      if (walk.stops.includes(ply)) return land(walk, ply);
      sounds.move(moves[ply - 1].san);
      show(walk, ply, 300);
    }
    put({ mode: 'walk' });
  }
  function onward() {
    const { mode, walk, going, cur, ply } = live.current;
    if (mode === 'scan') return void settle();
    if (mode === 'done' || !walk) return props.onBack();
    if (going) return land(walk, going);
    const from = mode === 'ready' ? -1 : cur ?? ply;
    const to = walk.stops.find(x => x > from) ?? walk.stops.find(x => !own.seen.has(x));
    if (to != null && (mode === 'ready' || to !== from)) return void travel(walk, to);
    void finish(walk);
  }

  // ---- a better move, on the board itself ----
  const picked = useRef<string | null>(null);
  function attempt(walk: Walk, stop: number, talk?: Talk, hint?: string) {
    run.current++;
    picked.current = null;
    put({ ...boardAt(walk, stop - 1, 320), mode: 'try', cur: stop, marks: { ...lit(stop - 1), ...(hint ? { hint: [hint] } : {}) },
      talk: { pose: 'point-board', title: say('yourTurn'), text: say('press'), ...talk, acts: [{ label: say('show'), run: () => void reveal(walk, stop) }] } });
  }
  function press(square: string) {
    const { walk, cur } = live.current;
    if (!walk || !cur) return;
    const board = walk.boards[cur - 1], from = picked.current;
    const to = from && (board.legal.find(uci => uci === from + square + 'q') ?? board.legal.find(uci => uci.startsWith(from + square)));
    if (to) return void answer(walk, cur, to);
    const piece = board.pieces[square], yours = piece && (piece === piece.toUpperCase()) === (you === 'white');
    picked.current = yours && from !== square ? square : null;
    const ends = picked.current ? board.legal.filter(uci => uci.startsWith(picked.current!)).map(uci => uci.slice(2, 4)) : [];
    put({ marks: { ...lit(cur - 1), ...(picked.current ? { pick: [picked.current], dot: ends.filter(s => !board.pieces[s]), ring: ends.filter(s => board.pieces[s]) } : {}) } });
  }
  async function answer(walk: Walk, stop: number, uci: string) {
    const me = ++run.current, before = moves.slice(0, stop - 1), right = rightMoves(walk, stop), best = right[0] ?? walk.results[stop - 1]?.lines[0];
    const same = uci === moves[stop - 1].uci, squares = squaresOf(uci);
    sounds.drop(walk.boards[stop - 1].pieces, uci);
    put({ mode: 'walk', marks: { from: [squares[0]], to: [squares[1]] } });
    let played;
    try { played = await playMove(initialFen, before, uci); } catch { if (alive(me)) attempt(walk, stop); return; }
    if (!alive(me)) return;
    put({ pieces: played.pieces, ms: speed(240) });
    const line = right.find(known => known.uci[0].slice(0, 4) === uci.slice(0, 4));
    // A move the analysis did not list may be just as good: the engine has the last word.
    const good = !!line || (!same && !!best && (await judgeMove(initialFen, before, uci, best.uci[0]).catch(() => null))?.verdict === 'good');
    if (!alive(me)) return;
    put({ marks: { [good ? 'good' : 'bad']: squares } });
    if (good) {
      own.fixed.add(stop);
      sounds.correct();
      const mate = mateFor(line, you);
      return put({ coin: { square: squares[1], grade: 'best' }, talk: { pose: 'cheer', title: say('yes', { move: played.san }), icon: gradeIcon('best'),
        text: mate ? say('startsMate', { n: mate }) : say(`keep.${standing(worth(line ?? best, you))}`),
        acts: line && [{ label: say('follows'), run: () => void reveal(walk, stop, line) }] } });
    }
    tries.current++;
    sounds.wrong();
    await wait(750);
    if (!alive(me)) return;
    const from = tries.current > 1 && best ? squaresOf(best.uci[0])[0] : undefined, piece = from && walk.boards[stop - 1].pieces[from];
    attempt(walk, stop, { pose: from ? 'idea' : 'thinking', title: same ? say('same') : say('not', { move: played.san }),
      text: from && piece ? say('look', { piece: say('piece.' + piece.toLowerCase()), square: from }) : say('stronger') }, from);
  }
  /** The move that was there, and what follows from it. */
  async function reveal(walk: Walk, stop: number, line: EngineLine | undefined = rightMoves(walk, stop)[0] ?? walk.results[stop - 1]?.lines[0]) {
    if (!line) return;
    const me = ++run.current, mate = mateFor(line, you), before = moves.slice(0, stop - 1).map(m => m.uci);
    put({ ...boardAt(walk, stop - 1, 320), mode: 'walk', cur: stop, marks: {}, talk: { pose: 'point', title: say('was', { move: line.moves[0] }), icon: gradeIcon('best'),
      text: mate ? say('startsMate', { n: mate }) : say(`keep.${standing(worth(line, you))}`) } });
    await wait(420);
    if (!alive(me)) return;
    put({ arrow: squaresOf(line.uci[0]) });
    await wait(900);
    for (const [k, uci] of line.uci.slice(0, mate ? Math.min(7, mate * 2 - 1) : 3).entries()) {
      const board = await fetchPosition(initialFen, [...before, ...line.uci.slice(0, k + 1)]).catch(() => null);
      if (!alive(me) || !board) return;
      const [from, to] = squaresOf(uci);
      sounds.move(line.moves[k]);
      put({ ...CLEAR, pieces: board.pieces, ms: speed(320), marks: k % 2 ? { from: [from], to: [to] } : { good: [from, to] } });
      await wait(820);
      if (!alive(me)) return;
    }
  }

  // ---- the end ----
  function pay() {
    return paying.current ??= finishReview(id).then(answer => { if (!answer) paying.current = null; return answer; });
  }
  async function finish(walk: Walk) {
    const me = ++run.current, { length: slips } = walk.slips, right = walk.slips.filter(ply => own.fixed.has(ply)).length;
    const extra = !right ? '' : slips === 1 ? say('fixedAll') : say('fixedOf', { n: right, total: slips });
    put({ ...boardAt(walk, last, 320), mode: 'done', cur: null, going: null, marks: lit(last),
      talk: { pose: 'happy', title: say('end'), text: extra || say(walk.stops.length ? 'sawAll' : 'sawNone') } });
    if (cheered.current) return;
    const answer = await pay();
    if (!alive(me) || !answer?.earned) return;
    cheered.current = true;
    sounds.complete();
    put({ talk: { pose: 'trophy', title: say('points', { n: answer.earned }), icon: xpCoin, text: extra || say(walk.stops.length ? 'sawAll' : 'sawNone') } });
  }

  const page = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null), next = useRef<HTMLButtonElement>(null), speech = useRef<HTMLDivElement>(null), host = useRef<HTMLImageElement>(null);
  const flow = useRef({ scan, settle, step });
  flow.current = { scan, settle, step };
  useEffect(() => {
    const token = run;
    heading.current?.focus({ preventScroll: true });
    if (visit(id).shown || motionReduced()) void flow.current.settle(); else void flow.current.scan();
    return () => { token.current++; };
  }, [id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element).closest?.('input, [role=menu]') || /scan|try/.test(live.current.mode)) return;
      const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (by) { event.preventDefault(); flow.current.step(by); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const { mode, walk, ply, cur, going } = view;
  const scanning = mode === 'scan', idle = mode === 'ready' || mode === 'done';
  useEffect(() => { if (idle) next.current?.focus({ preventScroll: true }); }, [idle, mode]);
  const talk: Talk = view.talk === 'still' ? { pose: 'magnify', title: say('still'), text: say('stillText', { done: Math.min(props.done, last), total: last }) } : view.talk;
  useLayoutEffect(() => {
    // The button you pressed may be gone with the words it stood under.
    if (!document.activeElement || document.activeElement === document.body) speech.current?.focus({ preventScroll: true });
    if (!motionReduced()) host.current?.animate?.([{ transform: 'none' }, { transform: 'translateY(-6%) scale(1.04)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }, [talk.title]);

  const stops = walk?.stops ?? [], at = idle ? -1 : stops.indexOf(going ?? cur ?? ply);
  const more = stops.some(stop => !own.seen.has(stop) || stop > (cur ?? ply));
  const number = moveNumber(game, Math.max(1, ply)), total = moveNumber(game, last);
  const keys = walk ?? props.walk;
  const graph = <EvalLine values={keys?.values ?? evals.map(e => e && worth(e, you))} reach={view.reach} ply={ply} current={cur ?? going} from={view.from}
    coins={keys ? view.found.map(stop => ({ ply: stop, grade: keys.grades[stop]! })) : []} disabled={!walk}
    label={say('slider')} valueText={ply ? `${number}. ${sanText(moves[ply - 1].san)}` : say('start')}
    onSlide={to => { if (walk) { stop(); show(walk, to, 140, true); } }} onRest={to => { if (walk?.stops.includes(to) && live.current.cur !== to) land(walk, to); }} />;
  return (
    <FullPage className={`rev ${phone ? 'phone' : 'pc'}`} labelledBy="review-title" data-mode={mode}>
      {phone ? <button type="button" className="o-back" aria-label={say('back')} onClick={props.onBack}><NavIcon to="previous" size={24} /></button>
        : <button type="button" className="o-back" title={say('back')} onClick={props.onBack}>{say('result')}</button>}
      <div className="o-more"><MoreMenu label={t('game.more')}>
        <button type="button" role="menuitem" onClick={() => setFlipped(!flipped)}>{say('turn')}</button>
        <button type="button" role="menuitem" onClick={props.onCopy}>{t('game.copyPgn')}</button>
        {props.share && sharer.hosted && <button type="button" role="menuitem" disabled={sharer.busy} onClick={() => void sharer.share(props.share!())}>{t('common:share.game')}</button>}
        <button type="button" role="menuitem" onClick={() => props.onAll()}>{say('all')}</button>
        {props.share && <button type="button" role="menuitem" onClick={() => props.onAll(true)}>{say('coach')}</button>}
      </MoreMenu></div>
      <div className="r-scene" ref={page}>
        <Backdrop bot={bot} />
        <div className="r-head">
          <h1 id="review-title" tabIndex={-1} ref={heading}>{say('title', { name: botName })}</h1>
          <p className="r-sub">{scanning ? say('moveOf', { n: number, total }) : <>
            {stops.map((stop, i) => <i key={stop} className={[own.seen.has(stop) && 'seen', i === at && 'now'].filter(Boolean).join(' ')} />)}
            {stops.length > 0 && <span>{at < 0 ? say('seen', { n: stops.filter(stop => own.seen.has(stop)).length, total: stops.length }) : say('keyOf', { n: at + 1, total: stops.length })}</span>}
          </>}</p>
        </div>
        <div className="r-floor"><div className="r-stand">
          <SlideBoard pieces={view.pieces} flipped={flipped} ms={view.ms} marks={view.marks} coin={view.coin} arrow={view.arrow} lens={view.lens} onSquare={mode === 'try' ? press : undefined} />
        </div></div>
      </div>
      <div className="r-sheet">
        <div className="r-talk">
          <img ref={host} src={`art/mascot/${talk.pose ?? 'host'}.webp`} alt="" width="384" height="384" />
          <div className="r-say" aria-live="polite" tabIndex={-1} ref={speech}>
            <div className="r-line">{talk.icon && <img src={talk.icon} alt="" width="30" height="30" />}<strong>{talk.title}</strong></div>
            {talk.text && <p>{((phone || short) && talk.brief) || talk.text}</p>}
            {talk.acts && <div className="r-acts">{talk.acts.map(act => <button key={act.label} type="button" className={act.main ? 'main' : undefined} onClick={act.run}>{act.label}</button>)}</div>}
          </div>
        </div>
        {phone ? <section className="r-went">{graph}</section> : <>
          <section className="r-went"><h2>{say('how')}</h2>{graph}</section>
          {!!keys?.stops.length && <section><h2>{say('keys')}</h2>
            <ol className="r-list">{keys.stops.map(stop => (
              <li key={stop} className={view.found.includes(stop) ? 'found' : undefined}>
                <button type="button" disabled={!walk} className={own.seen.has(stop) ? 'seen' : undefined} aria-current={stop === stops[at] ? 'step' : undefined} onClick={() => { if (walk) void travel(walk, stop); }}>
                  <img src={gradeIcon(keys.grades[stop]!)} alt="" width="34" height="34" />
                  <span><strong>{say('keyMove', { n: moveNumber(game, stop), move: moves[stop - 1].san })}</strong>
                    <small>{own.fixed.has(stop) ? say('fixed') : t(`game.gradeTable.${keys.grades[stop]!}`)}</small></span>
                  <Glyph name="check" size={20} />
                </button>
              </li>
            ))}</ol>
          </section>}
        </>}
        <div className="r-controls">
          <button type="button" className="r-step" aria-label={say('previous')} disabled={scanning || ply === 0} onClick={() => step(-1)}><NavIcon to="previous" size={26} /></button>
          <button type="button" className="r-step" aria-label={say(mode === 'play' ? 'pause' : 'play')} disabled={!walk || scanning || (ply === last && mode !== 'play')}
            onClick={() => { if (mode === 'play') stop(); else if (walk) void auto(walk); }}><Glyph name={mode === 'play' ? 'pause' : 'play'} size={26} /></button>
          <button type="button" className="r-step" aria-label={say('forward')} disabled={scanning || ply === last} onClick={() => step(1)}><NavIcon to="next" size={26} /></button>
          <button type="button" className="r-next" ref={next} onClick={onward}>{say(scanning ? 'skip' : mode === 'ready' && stops.length ? 'show' : mode === 'done' ? 'seeResult' : more ? 'next' : 'finish')}</button>
        </div>
      </div>
    </FullPage>
  );
}

/** The men of a position before the server has been asked for it. */
function piecesOf(fen: string) {
  const pieces: Record<string, string> = {};
  fen.split(' ')[0].split('/').forEach((row, i) => {
    let file = 0;
    for (const char of row) { if (/\d/.test(char)) file += Number(char); else pieces['abcdefgh'[file++] + (8 - i)] = char; }
  });
  return pieces;
}
