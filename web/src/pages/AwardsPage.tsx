// /awards: a wall with three shelves, one per family of awards. What you have stands there in its metal, what you are
// still working on fills up from its foot. /awards/<id> opens one of them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import '../styles/_awards.scss';
import { AwardCase } from '../components/awards/AwardCase';
import { awardCount, AwardPicture, Standing } from '../components/awards/Standing';
import { Dialog } from '../components/Dialog';
import { PageTools } from '../components/PageTools';
import { PlayerFigure } from '../components/PlayerFace';
import { Mascot } from '../components/Reward';
import { Tally } from '../components/XpMark';
import { usePhone } from '../hooks/usePhone';
import { api } from '../lib/api';
import { awardText, awardWay, closest, FAMILY_TITLES, type Award, type AwardFamily } from '../lib/awards';
import { formatNumber } from '../lib/format';

const FAMILIES = ['milestones', 'tactics', 'strategy'] as const satisfies readonly AwardFamily[];
const EMPTY = Array.from({ length: 8 }, (_, i) => i);

export function AwardsPage() {
  const { t } = useTranslation('awards');
  const { id } = useParams();
  const phone = usePhone();
  const navigate = useNavigate();
  const opened = (useLocation().state as { opened?: boolean } | null)?.opened;
  const [awards, setAwards] = useState<Award[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    api<{ awards: Award[] }>('api/achievements').then(data => setAwards(data.awards), () => setFailed(true));
  }, []);
  useEffect(() => {
    document.body.dataset.page = 'awards';
    load();
    return () => { document.body.dataset.page = 'board'; };
  }, [load]);

  const open = awards?.find(award => award.id === id);
  // Opened from the wall, the way back is one step back; an address opened directly has nothing behind it.
  // Escape reaches here twice (the dialog's cancel and its close), and only one step is wanted.
  const leaving = useRef(false);
  useEffect(() => { leaving.current = false; }, [id]);
  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (opened) navigate(-1); else navigate('/awards', { replace: true });
  }, [navigate, opened]);
  const next = awards && closest(awards);
  const earned = awards?.filter(award => award.level > 0).length ?? 0;
  const total = awards && <Tally className="awards-total" icon={<img src="art/nav/awards.webp" alt="" width="256" height="256" />}
    label={t('earned', { count: earned, total: awards.length })}>{earned} / {awards.length}</Tally>;

  return (
    <section id="awards" className="awards" aria-labelledby="awards-title" aria-busy={!awards && !failed}>
      <h1 className="sr-only" id="awards-title">{t('label')}</h1>
      {phone && total && <PageTools>{total}</PageTools>}
      <div className="awards-top">
        {failed ? (
          <div className="awards-failed" role="alert">
            <Mascot pose="shrug" size={130} />
            <h2>{t('failed')}</h2>
            <button type="button" className="button" onClick={load}>{t('again')}</button>
          </div>
        ) : next ? <Closest award={next} /> : awards ? <h2 className="awards-all">{t('allGold')}</h2> : <p className="sr-only" role="status">{t('loading')}</p>}
        {!phone && total && (
          <div className="awards-you">
            <PlayerFigure mood={earned ? 'yes' : undefined}><Mascot pose={earned ? 'trophy' : 'determined'} size={132} /></PlayerFigure>
            <span className="award-plate">{total}</span>
          </div>
        )}
      </div>
      {!failed && FAMILIES.map(family => (
        <section key={family} className="award-shelf" aria-label={FAMILY_TITLES[family]}>
          <h2>{FAMILY_TITLES[family]}</h2>
          <ul>
            {awards ? awards.filter(award => award.family === family).map(award => <li key={award.id}><Standing award={award} /></li>)
              : EMPTY.map(i => <li key={i} />)}
          </ul>
        </section>
      ))}
      <Dialog id="award-dialog" open={!!open} label={open?.title} onClose={close}>
        {open && <AwardCase key={open.id} award={open} onClose={close} />}
      </Dialog>
    </section>
  );
}

/** The award that needs the least: what is missing and where to get it. */
function Closest({ award }: { award: Award }) {
  const { t } = useTranslation('awards');
  const way = awardWay(award.id);
  const missing = award.next! - award.count;
  return (
    <div className="award-closest">
      <Link className="award" to={`/awards/${award.id}`} state={{ opened: true }} aria-label={award.title} data-tip={award.title}>
        <AwardPicture award={award} />
        <span className="award-plate">{awardCount(award)}</span>
      </Link>
      <div>
        <h2>{t('nearly', { count: missing, value: formatNumber(missing), title: award.title })}</h2>
        <p>{awardText(award)}</p>
        <Link className="button sun" to={way.to}>{t(`way.${way.kind}`)}</Link>
      </div>
    </div>
  );
}
