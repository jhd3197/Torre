// "Email me tomorrow's puzzle", under a finished set: only on torre.sh, and only for players who do not get that email yet.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { api } from '../../lib/api';
import { mailChoice } from '../../lib/dailyMail';

export function DailyMail() {
  const { t } = useTranslation('puzzles');
  const account = useHostedAccount();
  const [state, setState] = useState<'hidden' | 'offer' | 'busy' | 'done' | 'failed'>('hidden');
  const possible = !!account?.emails;
  useEffect(() => {
    if (!possible) return;
    const controller = new AbortController();
    api<{ daily?: boolean }>('auth/email-settings', undefined, controller.signal)
      .then(choices => { if (choices.daily === false) setState('offer'); }, () => { /* No offer then. */ });
    return () => controller.abort();
  }, [possible]);

  async function ask() {
    setState('busy');
    try {
      await api('auth/email-settings', mailChoice('daily', true));
      setState('done');
    } catch { setState('failed'); }
  }

  if (state === 'hidden') return null;
  return (
    <p className="puzzle-mail" role="status">
      {state === 'done' ? t('today.mailDone') : <>
        {state === 'failed' && <>{t('today.mailFailed')} </>}
        <button type="button" className="lesson-soft-button" disabled={state === 'busy'} onClick={() => void ask()}>{t('today.mail')}</button>
      </>}
    </p>
  );
}
