// What the two welcomes share: the window itself, the languages, and the question at the end.
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { language, LANGUAGE_NAMES, LANGUAGES } from '../../i18n';
import { api } from '../../lib/api';
import { continueNode, nodePath } from '../../lib/nextStep';
import type { LessonCatalog } from '../../types';
import { Flag } from '../Flag';
import { Mascot } from '../Reward';
import { ClockButton, PawnButton } from '../StartButton';

export function WelcomeCard({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="welcome-card">
        <Mascot pose="wave" size={132} />
        <h1 id="welcome-title">{title}</h1>
        <p className="welcome-lead">{lead}</p>
        {children}
      </div>
    </div>
  );
}

export function LanguageChoice() {
  const { t } = useTranslation('setup');
  const lang = language.use();
  return (
    <>
      <h2>{t('language')}</h2>
      <div className="welcome-languages" role="radiogroup" aria-label={t('language')}>
        {LANGUAGES.map(code => (
          <button key={code} type="button" role="radio" aria-checked={lang === code}
            className={`welcome-language${lang === code ? ' chosen' : ''}`} onClick={() => language.set(code)}>
            <Flag lang={code} size={42} />
            <span>{LANGUAGE_NAMES[code]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Where the first lesson is. Until the lessons have answered, the map of the story. */
export function useFirstLesson() {
  const lesson = useRef('/story');
  useEffect(() => {
    api<LessonCatalog>('api/lessons').then(catalog => {
      const next = continueNode(catalog);
      if (next) lesson.current = nodePath(next);
    }).catch(() => { /* The map of the story shows it too. */ });
  }, []);
  return lesson;
}

/** New to chess, or not: the first lesson, or somebody to play. */
export function Starts({ onDone, go }: { onDone: () => void; go: (to: string) => void }) {
  const { t } = useTranslation('setup');
  const lesson = useFirstLesson();
  const start = (to: string) => { go(to); onDone(); };
  return (
    <>
      <h2>{t('question')}</h2>
      <div className="welcome-starts">
        <PawnButton onClick={() => start(lesson.current)}>{t('teach')}</PawnButton>
        <ClockButton cream onClick={() => start('/play/bots')}>{t('play')}</ClockButton>
      </div>
    </>
  );
}
