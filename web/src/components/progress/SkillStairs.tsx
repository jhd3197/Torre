// Your skills on a staircase: the higher one stands, the better it goes in your games and puzzles. Pick one and Rooky
// says what it is about, and it can become the weakness you work on with the coach.
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useCoachHome, type CoachHomeData, type SkillRow } from '../CoachHome';
import { Mascot } from '../Reward';
import { api } from '../../lib/api';
import { lessonArt } from '../../lib/art';
import { dayWords } from '../../lib/gameDay';
import { useToast } from '../../state/AppData';
import { room, skyOver, stairs, type Step } from './steps';
import '../../styles/_skills.scss';

export function SkillStairs() {
  const { t } = useTranslation('coach');
  const { home, error, load } = useCoachHome();
  const steps = stairs(home?.skills ?? []);
  const sky = skyOver(steps);
  const climbs = !!home && steps.some(step => step.skills.length > 0);
  return (
    <section className={sky ? 'skills is-open' : 'skills'} style={{ '--sky': `${sky}%` } as CSSProperties} aria-labelledby="skills-title">
      <h2 id="skills-title">{t('skills.title')}</h2>
      {error ? (
        <div className="skills-say" role="alert"><p>{t('skills.failed')}</p>
          <button type="button" className="button" onClick={() => void load()}>{t('fix.retry')}</button></div>
      ) : !home ? <div className="skills-say"><p className="sr-only" role="status">{t('skills.loading')}</p></div>
        : climbs ? <Climb home={home} steps={steps} /> : <Waiting played={home.hasGames} />}
      {!climbs && <Stairs steps={steps} />}
    </section>
  );
}

/** Nothing stands on the steps yet: say why, and what puts something there. */
function Waiting({ played }: { played: boolean }) {
  const { t } = useTranslation('coach');
  return (
    <div className="skills-say">
      <Mascot pose={played ? 'magnify' : 'wave'} size={132} />
      <div>
        <h3>{played ? t('skills.few') : t('skills.never')}</h3>
        <p>{t('skills.appear')}</p>
        <div className="skills-actions">
          <Link className="button primary" to="/play/bots">{t('fix.play')}</Link>
          <Link className="button" to="/import">{t('fix.import')}</Link>
        </div>
      </div>
    </div>
  );
}

function Climb({ home, steps }: { home: CoachHomeData; steps: Step[] }) {
  const { t } = useTranslation('coach');
  const navigate = useNavigate();
  const toast = useToast();
  // The one you work on now is open first, else the lowest.
  const all = steps.flatMap(step => step.skills);
  const [picked, setPicked] = useState(() => (all.find(row => row.skill === home.focus[0]?.skill) ?? all[0]).skill);
  const [busy, setBusy] = useState(false);
  const row = all.find(skill => skill.skill === picked) ?? all[0];
  const fixed = home.graduated.find(done => done.skill === row.skill);
  const now = home.focus[0]?.skill === row.skill;
  const work = () => {
    setBusy(true);
    api('api/coach/focus', { action: 'choose', skill: row.skill }).then(() => navigate('/coach'))
      .catch(error => { toast((error as Error).message); setBusy(false); });
  };
  return (
    <>
      <div className="skills-say" aria-live="polite">
        <Mascot pose={fixed ? 'trophy' : 'point'} size={132} />
        <div>
          <h3>{row.title}</h3>
          <p>{fixed ? t('skills.fixed', { date: dayWords(fixed.on) }) : row.idea}{!fixed && (row.trend === 'better' || row.trend === 'worse') && ` ${t(`skills.${row.trend}`)}`}</p>
          {now ? <Link className="button primary" to="/coach">{t('skills.work')}</Link>
            : <button type="button" className="button primary" disabled={busy} onClick={work}>{t('skills.work')}</button>}
        </div>
      </div>
      <Stairs steps={steps} picked={row.skill} onPick={setPicked} fixed={home.graduated.map(done => done.skill)} />
    </>
  );
}

function Stairs({ steps, picked, onPick, fixed = [] }: { steps: Step[]; picked?: string; onPick?: (skill: string) => void; fixed?: string[] }) {
  const { t } = useTranslation('coach');
  return (
    <ol className="stairs">
      {steps.map(({ level, skills }) => (
        <li key={level} className={`stair is-${level}`} style={{ '--many': room(skills.length) } as CSSProperties}>
          {skills.length > 0 && <ul>{skills.map(row => (
            <li key={row.skill}><Figure row={row} level={t(`skills.levels.${level}`)} picked={row.skill === picked} fixed={fixed.includes(row.skill)} onPick={onPick} /></li>
          ))}</ul>}
          <span className="stair-name">{t(`skills.levels.${level}`)}</span>
        </li>
      ))}
    </ol>
  );
}

function Figure({ row, level, picked, fixed, onPick }: { row: SkillRow; level: string; picked: boolean; fixed: boolean; onPick?: (skill: string) => void }) {
  return (
    <button type="button" className={fixed ? 'skill is-fixed' : 'skill'} aria-pressed={picked} aria-label={`${row.title}: ${level}`} onClick={() => onPick?.(row.skill)}>
      <img src={lessonArt(row.skill, null, { kind: 'session', skill: row.skill, game: null })} alt="" width="96" height="96" loading="lazy" />
      <span>{row.title}</span>
    </button>
  );
}
