// The first visit, over whatever page opened: a language, the coach's voice, and one question that decides where to
// start. Shown once per data folder; the server remembers that it was answered (POST api/setup).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FirstRunContext } from './FirstRunContext';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { language } from '../i18n';
import { isHosted } from '../lib/studio';
import { usePacks, VoicePackList } from './VoicePacks';
import { Hello } from './welcome/Hello';
import { LanguageChoice, Starts, WelcomeCard } from './welcome/parts';

export interface HelloProps {
  /** The first choice is made: this does not come back, even if the player leaves now. */
  onSave: () => void;
  onDone: () => void;
  /** Opens a page of the app. */
  go: (to: string) => void;
}

export function FirstRun({ go, children }: Pick<HelloProps, 'go'> & { children?: ReactNode }) {
  const [show, setShow] = useState<boolean>();
  const saved = useRef(false);
  // Only an explicit "not onboarded" shows the welcome; a server without the endpoint skips it.
  useEffect(() => {
    const controller = new AbortController();
    // A stalled studio must eventually yield to the page. Ignore any late response.
    const timer = window.setTimeout(() => { controller.abort(); setShow(false); }, 10_000);
    api<{ onboarded: boolean }>('api/setup', undefined, controller.signal)
      .then(state => state.onboarded === false, () => false)
      .then(fresh => {
        window.clearTimeout(timer);
        if (!controller.signal.aborted) setShow(fresh);
      });
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, []);
  // Saved on the side: a tap opens the next page at once, however busy the server still is.
  const save = () => {
    if (saved.current) return;
    saved.current = true;
    api('api/setup', { onboarded: true }).catch(() => { /* the welcome comes back next time */ });
  };
  const done = () => { setShow(false); save(); };
  return <FirstRunContext.Provider value={show !== false}>
    {children}
    {show && (isHosted() ? <Hello onSave={save} onDone={done} go={go} /> : <Welcome onDone={done} go={go} />)}
  </FirstRunContext.Provider>;
}

function Welcome({ onDone, go }: Omit<HelloProps, 'onSave'>) {
  const { t } = useTranslation('setup');
  const lang = language.use();
  const packs = usePacks();
  const offered = packs.state?.packs.some(pack => pack.lang === lang) ?? true;
  return (
    <WelcomeCard title={t('title')} lead={t('lead')}>
      <LanguageChoice />
      <h2>{t('voice')}</h2>
      {offered && <p className="welcome-note">{t('voiceNote')}</p>}
      <VoicePackList lang={lang} packs={packs} />
      <Starts onDone={onDone} go={go} />
    </WelcomeCard>
  );
}
