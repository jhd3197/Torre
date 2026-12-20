import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { gradeIcon, isBadge, type Grade } from '../lib/grades';
import { Dialog } from './Dialog';

/** A local translation, without changing the language of the rest of the game. */
export function BadgeHelp({ grade, children, onReview }: { grade: Grade; children: ReactNode; onReview?: (grade: Grade) => void }) {
  const { t, i18n } = useTranslation('board');
  const [open, setOpen] = useState(false);
  const id = useId();
  const other = i18n.language === 'en' ? 'es' : 'en';
  // Only the reader's own language is loaded up front.
  useEffect(() => { if (open) void i18n.loadLanguages(other); }, [open, i18n, other]);
  const name = t(`games:game.gradeTable.${grade}`);
  if (onReview) {
    const jump = t('reviewLine.jump', { grade: name });
    return <button type="button" className="badge-help" title={jump} aria-label={jump}
      onClick={() => onReview(grade)}>{children}</button>;
  }
  if (!isBadge(grade)) return <>{children}</>;
  const label = t('badgeHelp', { grade: name });
  return (
    <>
      <button type="button" className="badge-help" title={label} aria-label={label} aria-haspopup="dialog"
        onClick={() => setOpen(true)}>{children}</button>
      {open && createPortal(
        <Dialog id={id} open onClose={() => setOpen(false)}>
          <div className="badge-definition">
            <img src={gradeIcon(grade)} width="64" height="64" alt="" />
            <h2>{name}</h2>
            <p>{t(`grades.${grade}.message`)}</p>
            {i18n.exists(`grades.${grade}.message`, { lng: other, ns: 'board' }) && <section lang={other}>
              <h3>{t(`games:game.gradeTable.${grade}`, { lng: other })}</h3>
              <p>{t(`grades.${grade}.message`, { lng: other })}</p>
            </section>}
            <button type="button" className="button primary" onClick={() => setOpen(false)}>{t('badgeClose')}</button>
          </div>
        </Dialog>, document.body,
      )}
    </>
  );
}
