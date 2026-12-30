// The first visit, over whatever page opened: a language, the coach's voice, and one question that decides where to
// start. Shown once per data folder; the server remembers that it was answered (POST api/setup).
import { useEffect, useRef, useState } from 'react';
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

export function FirstRun({ go }: Pick<HelloProps, 'go'>) {
  const [show, setShow] = useState(false);
  const saved = useRef(false);
  // Only an explicit "not onboarded" shows the welcome; a server without the endpoint skips it.
  useEffect(() => {
    let live = true;
    api<{ onboarded: boolean }>('api/setup')
      .then(state => { if (live) setShow(state.onboarded === false); })
      .catch(() => { /* no setup endpoint: nothing to ask */ });
    return () => { live = false; };
  }, []);
  // Saved on the side: a tap opens the next page at once, however busy the server still is.
  const save = () => {
    if (saved.current) return;
    saved.current = true;
    api('api/setup', { onboarded: true }).catch(() => { /* the welcome comes back next time */ });
  };
  const done = () => { setShow(false); save(); };
  if (!show) return null;
  return isHosted() ? <Hello onSave={save} onDone={done} go={go} /> : <Welcome onDone={done} go={go} />;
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
