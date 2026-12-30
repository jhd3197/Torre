// Focus mode: a step of the Story (a lesson, the gauntlet, a boss) fills the screen. Its exit never leaves
// directly: it opens the exit modal.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../Dialog';
import { Mascot } from '../Reward';
import { Tally, XpMark } from '../XpMark';
import { useProfile } from '../../hooks/useProfile';
import { formatNumber } from '../../lib/format';
import { StreakChip } from './Streak';

/** "Wait, don't go!" — leaving mid-node always goes through this dialog. */
export function ExitModal({ open, onStay, onLeave, streakAtRisk }: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
  /** Days on the line when today's goal isn't met yet; the modal warns about it. */
  streakAtRisk?: number;
}) {
  const { t } = useTranslation('story');
  return (
    <Dialog id="story-exit-dialog" open={open} onClose={onStay}>
      <div className="exit-card">
        <Mascot pose="sad" size={96} />
        <h2>{t('exit.title')}</h2>
        <p>{t('exit.body')}</p>
        {streakAtRisk ? <p className="exit-streak">{t('exit.streak', { count: streakAtRisk })}</p> : null}
        <div className="exit-actions">
          <button type="button" className="button primary squishy" onClick={onStay}>{t('exit.stay')}</button>
          <button type="button" className="text-button" onClick={onLeave}>{t('exit.leave')}</button>
        </div>
      </div>
    </Dialog>
  );
}

/** Inside a bare focus screen: opens the exit modal. Null outside focus mode. */
const FocusExit = createContext<(() => void) | null>(null);
export const useFocusExit = () => useContext(FocusExit);

/** A step of the Story open on the whole screen, without the rail: the step draws its own bar, whose exit asks
 *  `useFocusExit` first. */
export function FocusMode({ onExit, children }: {
  /** Extra cleanup when leaving; the exit itself always returns to /story. */
  onExit?: () => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const profile = useProfile();
  const [exitOpen, setExitOpen] = useState(false);

  // While a node is open, the rail and top bar hide (_story.scss), even on the shared /lessons routes that story
  // lessons reuse.
  useEffect(() => {
    document.body.dataset.focus = 'story';
    return () => { delete document.body.dataset.focus; };
  }, []);

  const streak = profile?.streak;
  const streakAtRisk = streak && !streak.doneToday && streak.count > 0 ? streak.count : undefined;
  return (
    <FocusExit.Provider value={() => setExitOpen(true)}>
      {children}
      <ExitModal open={exitOpen} onStay={() => setExitOpen(false)} onLeave={() => { onExit?.(); navigate('/story'); }} streakAtRisk={streakAtRisk} />
    </FocusExit.Provider>
  );
}

/** What a day of learning is worth, at the end of a step's bar: the streak and the XP. */
export function FocusTally() {
  const { t } = useTranslation('story');
  const profile = useProfile();
  if (!profile) return null;
  return (
    <div className="focus-tally">
      {profile.streak && <StreakChip streak={profile.streak} />}
      <Tally icon={<XpMark size={24} />} label={t('focus.xpTitle', { xp: formatNumber(profile.xp), level: profile.level, into: profile.xpIntoLevel, total: profile.xpForLevel })}>
        {formatNumber(profile.xp)}
      </Tally>
    </div>
  );
}
