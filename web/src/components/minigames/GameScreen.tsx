// One game before you play it: its board plays the idea, and ten stones lead up through the levels.
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { nextLevel } from '../../lib/minigames/record';
import { LEVELS, type MiniGame } from '../../lib/minigames/types';
import { HOME_ART } from '../../lib/art';
import { Star } from '../Reward';
import { PawnButton } from '../StartButton';
import { Diorama } from './Diorama';

export function GameScreen({ game, stars, onLevel }: { game: MiniGame; stars?: readonly number[]; onLevel: (level: number) => void }) {
  const { t } = useTranslation('minigames');
  const [turn, setTurn] = useState(1);
  const next = nextLevel(stars, LEVELS);
  return (
    <div className="game-screen" data-tone={game.tone}>
      <img className="stage-cloud one" src={HOME_ART.cloudLong} alt="" width="320" height="320" />
      <img className="stage-cloud two" src={HOME_ART.cloudPuff} alt="" width="320" height="320" />
      <div className={game.host ? 'game-show hosted' : 'game-show'} onPointerEnter={() => setTurn(turn + 1)}
        style={{ '--files': game.demo.size[0], '--ranks': game.demo.size[1] } as CSSProperties}>
        <img className="game-friend" src={game.friend} alt="" width="320" height="320" />
        <Diorama demo={game.demo} turn={turn} />
      </div>
      <div className="game-words">
        <h1>{t(`games.${game.id}.name`)}</h1>
        <p>{t(`games.${game.id}.how`)}</p>
      </div>
      <ol className="game-stones">
        {Array.from({ length: LEVELS }, (_, i) => {
          const level = i + 1, won = stars?.[i] ?? 0;
          return (
            <li key={level}>
              <button type="button" className="game-stone" data-next={level === next || undefined} data-won={won || undefined}
                aria-label={won ? t('levelStars', { level, count: won }) : t('level', { level })} onClick={() => onLevel(level)}>
                <b>{level}</b>
                <span>{[1, 2, 3].map(star => <Star key={star} size={16} earned={won >= star} />)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <PawnButton className="game-play" onClick={() => onLevel(next)}>{t('level', { level: next })}</PawnButton>
    </div>
  );
}
