import { useTranslation } from 'react-i18next';
import { meetings, modes, requiredStars, streak, type RivalMode } from '../../lib/rivalry';
import '../../styles/_rivalry.scss';

/** On-device form is separate from the complete, paginated game archive. */
export function Rivalry({ id }: { id: string }) {
  const { t } = useTranslation('play');
  const recent = meetings(id);
  if (!recent.length) return null;
  const { outcome, count } = streak(recent);
  return <div className="rivalry-form">
    <span>{count > 1 ? t(`rivalry.streak.${outcome}`, { count }) : t('rivalry.recent')}</span>
    <ol aria-label={t('rivalry.order')}>
      {recent.reverse().map(row => (
        <li key={row.id} data-outcome={row.outcome} title={t(`rivalry.outcome.${row.outcome}`)}>
          <span aria-hidden="true">{t(`rivalry.letter.${row.outcome}`)}</span>
          <span className="sr-only">{t(`rivalry.outcome.${row.outcome}`)}</span>
        </li>
      ))}
    </ol>
  </div>;
}

export function RivalOptions({ id, mode, stars, onChange }: {
  id: string; mode: RivalMode; stars: number; onChange: (mode: RivalMode) => void;
}) {
  const { t } = useTranslation('play');
  return <div className="rival-options">
    <Rivalry id={id} />
    <label>
      <span>{t('rivalry.mode')}</span>
      <select value={mode} onChange={event => onChange(event.target.value as RivalMode)}>
        {modes.map(key => {
          const locked = stars < requiredStars[key];
          return <option key={key} value={key} disabled={locked}>
            {t(`rivalry.names.${key}`)}{locked ? ` · ${t('rivalry.requires', { count: requiredStars[key] })}` : ''}
          </option>;
        })}
      </select>
    </label>
    {mode !== 'classic' && <p className="bot-option-note">{t(`rivalry.notes.${mode}`)}</p>}
  </div>;
}
