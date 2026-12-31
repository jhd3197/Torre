import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { api } from '../../lib/api';

type Offer = { offer: false } | { offer: true; token: string };
const path = 'auth/email-settings';

/** Keep one invitation as a phone switches between its final board and the detailed report. */
export function useRecapInvitation(visible: boolean) {
  const { t } = useTranslation('play', { keyPrefix: 'result.recap' });
  const account = useHostedAccount();
  const request = useRef<Promise<Offer> | null>(null);
  const [token, setToken] = useState('');
  const [state, setState] = useState<'ready' | 'saving' | 'saved' | 'failed' | 'dismissed'>('ready');

  useEffect(() => {
    if (!visible || !account?.emails || state !== 'ready') return;
    let live = true;
    function offer() {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', offer);
      // This POST claims the one offer for this account. Reuse it across effect replays.
      request.current ??= api<Offer>(path, { invitation: 'offer' });
      void request.current.then(answer => {
        if (live && answer?.offer === true && typeof answer.token === 'string') setToken(answer.token);
      }).catch(() => { /* A game result works without email settings. */ });
    }
    if (document.hidden) document.addEventListener('visibilitychange', offer);
    else offer();
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', offer);
    };
  }, [visible, account?.emails, state]);

  if (!visible || !account?.emails || !token || state === 'dismissed') return null;

  async function choose(invitation: 'accept' | 'decline') {
    if (state !== 'ready') return;
    setState(invitation === 'decline' ? 'dismissed' : 'saving');
    const answer = await api<{ weekly: boolean }>(path, { invitation, token }).catch(() => null);
    if (invitation === 'accept') setState(answer?.weekly === true ? 'saved' : 'failed');
  }

  return (
    <div className="recap-invitation" aria-live="polite">
      {state === 'saved' ? t('saved') : state === 'failed' ? (
        <Link to="/settings/emails#setting-emails-weekly">{t('failed')}</Link>
      ) : <>
        <span>{t('question')}</span>
        <div>
          <button type="button" disabled={state === 'saving'} onClick={() => void choose('accept')}>{t('accept')}</button>
          <button type="button" disabled={state === 'saving'} onClick={() => void choose('decline')}>{t('decline')}</button>
        </div>
      </>}
    </div>
  );
}
