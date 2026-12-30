// The playground: the mix on the hill, then a walk through a park with every game as a piece of board lying in it.
// Friends with a game of their own stand on the path, and what is played from memory waits for the evening.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GAMES, seedOf } from '../../lib/minigames';
import type { GamesRecord } from '../../lib/minigames/record';
import type { MiniGame } from '../../lib/minigames/types';
import { HOME_ART } from '../../lib/art';
import { Star } from '../Reward';
import { PawnButton } from '../StartButton';
import { Coins } from './Coins';
import { Diorama } from './Diorama';

const FRIENDS = GAMES.filter(game => game.host);
const DARK = GAMES.filter(game => !game.host && ['memory', 'names'].includes(game.family));
const EVENING = DARK.length > 2 ? DARK : [];
const REST = GAMES.filter(game => !FRIENDS.includes(game) && !EVENING.includes(game));
/** Five at a time: a large board that is not higher than it is wide, then four small ones. */
const DAY = Array.from({ length: Math.ceil(REST.length / 5) }, (_, i) => REST.slice(i * 5, i * 5 + 5)).flatMap(five => {
  const large = five.find(({ demo: { size: [files, ranks] } }) => files >= 4 && ranks <= 4) ?? five[0];
  return [large, ...five.filter(game => game !== large)];
});
/** Boards that already show something before they move. */
const STAGED = GAMES.filter(game => Object.keys(game.demo.pieces).length > 2);

/** Today's page of a tear-off calendar: one mix for everybody, new every day. The day is the server's, like the mix. */
function Today({ day, best }: { day: string; best: number }) {
  const { t, i18n } = useTranslation('minigames');
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' }).format(new Date(day));
  return (
    <Link className="today-leaf" to="/minigames/today" data-tip={t('todayTip')} aria-label={`${t('today')}, ${part({ day: 'numeric', month: 'long' })}${best ? `, ${t('end.best', { count: best })}` : ''}`}>
      <span>{part({ month: 'short' })}</span>
      <b>{part({ day: 'numeric' })}</b>
      <em>{best ? <><Star size={18} />{best}</> : t('today')}</em>
    </Link>
  );
}

/** The board on the hill goes through the games one by one, which is what the mix is. */
function MixBoard({ day }: { day: string }) {
  const [turn, setTurn] = useState(1);
  // It begins with another game every day.
  const [at, setAt] = useState(() => seedOf(day) % STAGED.length);
  const game = STAGED[at % STAGED.length];
  const onDone = () => { if (turn < 4) { setAt(at + 1); setTurn(turn + 1); } };
  return (
    <span className="mix-board" onPointerEnter={() => { setAt(at + 1); setTurn(turn + 1); }}>
      <Diorama key={at} demo={game.demo} turn={turn} onDone={onDone} />
    </span>
  );
}

function GameSpot({ game, stars, big = false }: { game: MiniGame; stars?: readonly number[]; big?: boolean }) {
  const { t } = useTranslation('minigames');
  const [turn, setTurn] = useState(0);
  const spot = useRef<HTMLLIElement>(null);
  const play = () => setTurn(now => now + 1);
  // Without a mouse the board shows its idea once, when it comes into view.
  useEffect(() => {
    if (!spot.current || typeof IntersectionObserver === 'undefined' || !matchMedia('(hover: none)').matches) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { play(); observer.disconnect(); } }, { threshold: 1 });
    observer.observe(spot.current);
    return () => observer.disconnect();
  }, []);
  const level = stars?.filter(Boolean).length ?? 0;
  return (
    <li ref={spot} data-big={big || undefined} style={{ '--files': game.demo.size[0], '--ranks': game.demo.size[1] } as CSSProperties}>
      <Link className={game.host ? 'game-spot hosted' : 'game-spot'} to={`/minigames/${game.id}`} onPointerEnter={play} onFocus={play}>
        <img className="game-friend" src={game.friend} alt="" width="320" height="320" loading="lazy" />
        <Diorama demo={game.demo} turn={turn} />
        <strong>{t(`games.${game.id}.name`)}</strong>
        {level > 0 && <small>{t('level', { level: Math.min(10, level + 1) })}</small>}
      </Link>
    </li>
  );
}

export function Lobby({ record }: { record: GamesRecord }) {
  const { t } = useTranslation('minigames');
  return (
    <div className="games-place">
      <h1 className="sr-only">{t('title')}</h1>
      <section className="games-stage">
        <img className="stage-sun" src={HOME_ART.sun} alt="" width="320" height="320" />
        <img className="stage-cloud one" src={HOME_ART.cloudLong} alt="" width="320" height="320" />
        <img className="stage-cloud two" src={HOME_ART.cloudPuff} alt="" width="320" height="320" />
        <img className="stage-balloon" src={HOME_ART.balloon} alt="" width="320" height="320" />
        <svg className="stage-hills" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
          <path className="far" d="M0 150C180 60 330 60 520 130s380 90 560 10 260-60 360-10v170H0z" />
          <path className="near" d="M0 230C260 90 560 60 820 90s420 90 620 150v60H0z" />
        </svg>
        <div className="stage-scene">
          <img className="mascot stage-rooky" src="art/mascot/alarm.webp" alt="" width="384" height="384" fetchPriority="high" />
          <MixBoard day={record.day} />
          <Today day={record.day} best={record.today} />
        </div>
        <div className="stage-go">
          <PawnButton to="/minigames/mix">{t('mix')}</PawnButton>
          <span className="stage-facts">
            {record.best > 0 && <span className="stage-best" data-tip={t('end.best', { count: record.best })} data-tip-side="below"><Star size={26} /><b>{record.best}</b></span>}
            <Coins rounds={record.rounds} tipBelow />
          </span>
        </div>
      </section>
      <h2 className="sr-only">{t('list')}</h2>
      {FRIENDS.length > 0 && (
        <section className="games-friends">
          <svg className="friends-path" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
            <path className="kerb" d="M0 58C190 8 400 66 690 44s520-40 750 6v150c-210 24-470-4-740 8S170 222 0 200z" />
            <path className="path" d="M0 48C190-2 400 56 690 34s520-40 750 6v150c-210 24-470-4-740 8S170 212 0 190z" />
          </svg>
          <ul>{FRIENDS.map(game => <GameSpot key={game.id} game={game} stars={record.games[game.id]} />)}</ul>
        </section>
      )}
      <section className="games-lawn">
        <ul>
          {DAY.map((game, i) => <GameSpot key={game.id} game={game} stars={record.games[game.id]} big={i % 5 === 0} />)}
          <li className="lawn-nap" aria-hidden="true"><img src={HOME_ART.rookNap} alt="" width="320" height="320" loading="lazy" /></li>
        </ul>
      </section>
      {EVENING.length > 0 && (
        <section className="games-night">
          <svg className="night-edge" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 120V48C220 122 440 98 700 58s490 60 740-20v82z" />
          </svg>
          <svg className="night-hill" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 90C300 10 560 0 830 40s430 60 610 10v250H0z" />
          </svg>
          <img className="night-moon" src={HOME_ART.moon} alt="" width="320" height="320" loading="lazy" />
          <ul>
            <li className="night-fire" aria-hidden="true"><img src={HOME_ART.campfire} alt="" width="640" height="640" loading="lazy" /></li>
            {EVENING.map(game => <GameSpot key={game.id} game={game} stars={record.games[game.id]} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
