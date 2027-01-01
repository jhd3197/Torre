import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { canMeasureBot, measureBot } from '../../lib/botMeasures';
import type { PlaySave } from '../../lib/storage';

const choices = ['too_easy', 'just_right', 'too_hard'] as const;

/** The games already judged. The question is asked once, however often the details are opened. */
const judged = new Set<string>();

export function BotDifficultyVote({ game }: { game: PlaySave }) {
  const { t } = useTranslation('play', { keyPrefix: 'result.difficulty' });
  const [answered, setAnswered] = useState(false);
  const [asked] = useState(() => !judged.has(game.gameId ?? ''));
  // There's nothing to judge if the player resigned before making a move.
  if (!asked || !canMeasureBot() || game.moves.length <= (game.playerColor === 'black' ? 1 : 0)) return null;
  return (
    <div className="bot-difficulty" aria-live="polite">
      {answered ? <span>{t('thanks')}</span> : <>
        <span id="difficulty-question">{t('question')}</span>
        <div role="group" aria-labelledby="difficulty-question">
          {choices.map(answer => (
            <button type="button" key={answer} onClick={() => {
              setAnswered(true);
              if (game.gameId) judged.add(game.gameId);
              measureBot(answer, game);
            }}>{t(answer)}</button>
          ))}
        </div>
      </>}
    </div>
  );
}
