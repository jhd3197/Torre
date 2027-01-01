// The mini-games: the playground, one game before you play it, and a run on the whole screen.
import '../styles/_lesson-screen.scss';
import '../styles/_minigames.scss';
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { GameScreen } from '../components/minigames/GameScreen';
import { Lobby } from '../components/minigames/Lobby';
import { RunScreen } from '../components/minigames/RunScreen';
import { gameById, seedOf } from '../lib/minigames';
import { oldNames } from '../lib/minigames/extra';
import { useRecord, utcDay } from '../lib/minigames/record';
import type { Plan } from '../lib/minigames/run';
import { LEVELS } from '../lib/minigames/types';

const chance = () => Math.floor(Math.random() * 2 ** 32);

export function MiniGamesPage() {
  const { game: id, level } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { record, update } = useRecord();
  // Each run gets its own seed; playing again draws a new one. Today's mix keeps the day's.
  const [run, setRun] = useState(0);
  const [today] = useState(utcDay);
  const game = gameById(id);
  const plan = useMemo<Plan | null>(() => {
    if (id === 'mix') return { kind: 'mix', seed: chance() };
    if (id === 'today') return { kind: 'today', seed: seedOf(`mix ${today}`) };
    const step = Number(level);
    return game && step >= 1 && step <= LEVELS ? { kind: 'game', game, level: Math.floor(step), seed: chance() } : null;
    // A new run is a new plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, level, game, today, run]);

  if (plan) {
    const home = plan.kind === 'game' ? `/minigames/${plan.game.id}` : '/minigames';
    return (
      <RunScreen key={`${id}-${level}-${run}`} plan={plan} day={today} record={record} onSaved={update}
        onAgain={() => setRun(run + 1)} onExit={() => navigate(home)}
        onLevel={next => navigate(`${home}/${next}`, { replace: true })}
        onPractise={other => navigate(`/minigames/${other}`)} />
    );
  }
  if (game) return <GameScreen key={game.id} game={game} stars={record.games[game.id]} onLevel={next => navigate(`/minigames/${game.id}/${next}`)} />;
  if (id) return <Navigate to="/minigames" replace />;
  const name = hash.slice(1), old = Object.hasOwn(oldNames, name) && oldNames[name];
  if (old) return <Navigate to={`/minigames/${old}`} replace />;
  return <Lobby record={record} />;
}
