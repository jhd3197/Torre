// Home on a phone: the next step, the game you left, four places to go, today's short list and your last games.
// Every part has its place from the start, so nothing moves when an answer comes in late.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePosition } from '../../hooks/useChess';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { useProfile } from '../../hooks/useProfile';
import { ANALYSIS_ART, PAGE_ART } from '../../lib/art';
import { sideToMove } from '../../lib/format';
import { keepAnswer, lastAnswer } from '../../lib/lastAnswer';
import { actionLabel, continueNode, nodeLine, nodePath, nodeTitle, otherStep, todayText, type HomeProps } from '../../lib/nextStep';
import { gamePath, puzzlePath, PUZZLE_TODAY } from '../../lib/routes';
import type { PlaySave } from '../../lib/storage';
import { isHosted } from '../../lib/studio';
import { useGameData } from '../../state/AppData';
import type { GameSummary } from '../../types';
import { Glyph } from '../Glyph';
import { MiniBoard } from '../MiniBoard';
import { resumeStep } from '../story/lessonResume';
import { Mascot } from '../Reward';
import { FlameIcon } from '../story/Streak';
import { StudioSlot } from '../StudioSlot';

const GEAR = (
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

const greeting = (date = new Date()) => date.getHours() < 5 ? 'evening' : date.getHours() < 12 ? 'morning' : date.getHours() < 18 ? 'afternoon' : 'evening';

/** Rooky with the next step, and one button to take it. */
function PhoneHero({ catalog, boss, name, today }: HomeProps & { name: string | null }) {
  const { t } = useTranslation('home');
  const { t: tPuzzles } = useTranslation('puzzles');
  const hello = name ? t(`phone.hello.${greeting()}`, { name }) : t(`phone.helloPlain.${greeting()}`);
  const current = catalog && catalog !== 'failed' ? continueNode(catalog) : null;
  const begun = !!resumeStep(current?.node.lesson);
  const [title, detail, to, button] = today ? [tPuzzles('today.title'), todayText(tPuzzles, today), puzzlePath(PUZZLE_TODAY), tPuzzles(today.done ? 'today.resume' : 'today.start')]
    : catalog === 'failed' ? [t('hero.failedTitle'), t('hero.failedText'), '/story', t('hero.openStory')]
      : !catalog ? [t('hero.loading'), null, null, null]
        : !current ? [t('hero.doneTitle'), t('hero.doneText'), '/story', t('hero.revisit')]
          : begun ? [nodeTitle(current, t, boss), actionLabel(current.node, t), nodePath(current), tPuzzles('today.resume')]
            : [nodeTitle(current, t, boss), nodeLine(current, t), nodePath(current),
              current.node.kind === 'lesson' ? tPuzzles('today.start') : actionLabel(current.node, t)];
  return (
    <section className={`phone-hero${current && !today ? ` unit-${current.chapter.category}` : ''}`} aria-label={t('hero.label')} aria-busy={!today && !catalog}>
      <p className="phone-hero-hello">{hello}</p>
      <h1>{title}</h1>
      {detail && <p className="phone-hero-detail">{detail}</p>}
      {to && <Link className="phone-hero-go" to={to}>{button}</Link>}
      <span className="phone-hero-rooky" aria-hidden="true"><Mascot pose={today ? 'ready' : catalog === 'failed' ? 'shrug' : catalog && !current ? 'trophy' : 'wave'} size={104} /></span>
    </section>
  );
}

/** The game you left, its position in a corner: one tap back to the board. */
function PhoneResume({ saved, bot }: { saved: PlaySave; bot: string }) {
  const { t } = useTranslation('home');
  const { board } = usePosition(saved.initialFen, saved.moves);
  const ply = saved.moves.length;
  const whiteToMove = (ply % 2 === 0) === (sideToMove(saved.initialFen) === 'white');
  const yourTurn = whiteToMove === (saved.playerColor === 'white');
  return (
    <Link className="phone-resume" to="/play">
      <span className="phone-resume-board">{board && <MiniBoard fen={board.fen} />}</span>
      <span className="phone-resume-text">
        <strong>{t('phone.vs', { name: bot })}</strong>
        <span>{t('phone.move', { move: Math.floor(ply / 2) + 1 })} · {yourTurn ? t('phone.yourTurn') : t('phone.theirTurn', { name: bot })}</span>
      </span>
      <b>{t('resume.continue')}</b>
    </Link>
  );
}

function Door({ to, art, title }: { to: string; art: string; title: string }) {
  return <Link className="phone-door" to={to} viewTransition><img src={art} alt="" width="84" height="84" /><span>{title}</span></Link>;
}

function Row({ to, art, title, detail, action, done }: { to: string; art: string; title: string; detail: string; action?: string; done?: boolean }) {
  return (
    <Link className={`phone-row${done ? ' done' : ''}`} to={to}>
      <img src={art} alt="" width="42" height="42" />
      <span><strong>{title}</strong><small>{detail}</small></span>
      <b>{done ? <Glyph name="check" /> : action}</b>
    </Link>
  );
}

/** What else there is to do today. torre.sh adds the daily chest, and a new message above everything. */
function PhoneToday(props: HomeProps) {
  const { t } = useTranslation('home');
  const { t: tPuzzles } = useTranslation('puzzles');
  const { catalog, puzzles, today } = props;
  const other = otherStep(props, t, tPuzzles);
  const set = puzzles?.today;
  const done = !today && set && set.done >= set.total;
  const waiting = !other && !done && !catalog;
  if (!other && !done && !waiting && !isHosted()) return null;
  return (
    <section className="phone-today" aria-labelledby="phone-today-title">
      <div className="phone-section-head"><h2 id="phone-today-title">{t('today.label')}</h2></div>
      <div className="phone-rows">
        <StudioSlot name="news" />
        {waiting && <span className="phone-row waiting" aria-hidden="true"><i /><span><strong /><small /></span></span>}
        {other && <Row to={other.to} art={other.art} title={other.title} detail={other.short ?? other.detail} action={tPuzzles(other.begun ? 'today.resume' : 'today.start')} />}
        {done && <Row to={puzzlePath(PUZZLE_TODAY)} art={PAGE_ART.Puzzles} title={tPuzzles('today.title')} detail={tPuzzles('today.cardDone')} done />}
        <StudioSlot name="today" />
      </div>
    </section>
  );
}

const resultOf = (game: GameSummary) => game.user_result === 1 ? 'won' : game.user_result === 0 ? 'lost' : game.user_result === 0.5 ? 'drew' : null;

/** Your last few games, each opening its review. */
function PhoneRecent({ games }: { games: GameSummary[] }) {
  const { t, i18n } = useTranslation('home');
  if (!games.length) return null;
  // PGN dates ("2026.10.10") are calendar days: read them as local dates, not UTC midnight.
  const day = (date?: string) => {
    const [y, m, d] = (date ?? '').split(/[.-]/).map(Number);
    return y && m && d ? new Date(y, m - 1, d).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) : null;
  };
  return (
    <section className="phone-recent" aria-labelledby="phone-recent-title">
      <div className="phone-section-head"><h2 id="phone-recent-title">{t('phone.recent')}</h2><Link to="/games">{t('phone.seeAll')}</Link></div>
      <ul className="phone-rows">{games.slice(0, 3).map(game => {
        const result = resultOf(game);
        return (
          <li key={game.id}><Link className="phone-row" to={gamePath(String(game.id))}>
            <span className={`phone-result ${result ?? 'unknown'}`}>{t(`phone.result.${result ?? 'unknown'}`)}</span>
            <span>
              <strong>{t('phone.vs', { name: game.opponent ?? '?' })}</strong>
              <small>{[day(game.date), game.plies ? t('phone.moves', { count: Math.ceil(game.plies / 2) }) : null].filter(Boolean).join(' · ')}</small>
            </span>
            {game.user_accuracy != null && <span className="phone-recent-score" title={t('phone.accuracy')}>{Math.round(game.user_accuracy)}%</span>}
          </Link></li>
        );
      })}</ul>
    </section>
  );
}

export function PhoneHome({ saved, savedBot, games, ...props }: HomeProps & { saved: PlaySave | null; savedBot?: string; games: GameSummary[] }) {
  const { t } = useTranslation('home');
  const profile = useProfile();
  const account = useHostedAccount();
  const { insights } = useGameData();
  const known = account?.name || insights?.user;
  useEffect(() => { if (known) keepAnswer('name', known); }, [known]);
  const name = known || lastAnswer<string>('name')?.data || null;
  const streak = profile?.streak?.count ?? 0;
  const latest = [...games].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    <section id="home" className="phone-home" aria-label={t('label')}>
      <header className="phone-home-head">
        {/* The green tile, as on torre.sh: the cream mark alone is drawn for the dark rail. */}
        <img src="art/logo/app-icon-64.png" alt="" width="34" height="34" />
        <span className="phone-home-brand">TORRE</span>
        <Link className={`phone-streak${streak ? '' : ' cold'}`} to="/profile" aria-label={t('today.streak', { count: streak })}>
          <FlameIcon lit={streak > 0} size={15} />{t('phone.days', { count: streak })}
        </Link>
        <StudioSlot name="inbox" />
        <Link className="phone-icon-button" to="/settings" aria-label={t('phone.settings')}>{GEAR}</Link>
      </header>
      <PhoneHero {...props} name={name} />
      {saved && savedBot && <PhoneResume saved={saved} bot={savedBot} />}
      <nav className="phone-doors" aria-label={t('practice.label')}>
        <Door to="/play/bots" art={PAGE_ART.Bots} title={t('phone.doors.bots')} />
        {/* Friends play on torre.sh only, so there the arena is one tap further, under More. */}
        {isHosted() ? <StudioSlot name="play-actions" /> : <Door to="/arena" art={PAGE_ART.Arena} title={t('phone.doors.arena')} />}
        <Door to="/puzzles" art={PAGE_ART.Puzzles} title={t('practice.puzzles.title')} />
        <Door to={latest.length ? gamePath(String(latest[0].id)) : '/games'} art={latest.length ? ANALYSIS_ART : PAGE_ART.Games} title={t('phone.doors.review')} />
      </nav>
      <PhoneToday {...props} />
      <PhoneRecent games={latest} />
    </section>
  );
}
