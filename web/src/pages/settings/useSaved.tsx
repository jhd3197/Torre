// Choices that the server keeps for an account.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../lib/api';
import { useToast } from '../../state/AppData';

/** Each choice moves at once and saves on its own, or moves back. A server without the address has nothing to choose. */
export function useSaved<T extends object>(path: string, wanted = true) {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [saved, setSaved] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    api<T>(path, undefined, controller.signal).then(answer => setSaved(answer ?? {} as T), (error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 404) setSaved({} as T); else setFailed(true);
    });
    return () => controller.abort();
  }, [path, wanted, attempt]);

  /** Resolves to the server's new state, or to the error. `quiet` leaves the telling to the caller. */
  async function change(choice: Partial<T>, { sent = choice, quiet = false }: { sent?: object; quiet?: boolean } = {}): Promise<T | Error> {
    const before = saved;
    setBusy(true);
    setSaved(old => old && { ...old, ...choice });
    try {
      const now = await api<T>(path, sent);
      setSaved(now);
      return now;
    } catch (error) {
      setSaved(before);
      if (!quiet) toast(t('account.unsaved'));
      return error instanceof Error ? error : new Error();
    } finally {
      setBusy(false);
    }
  }
  const retry = () => { setFailed(false); setAttempt(n => n + 1); };
  return { saved, failed, busy, change, retry };
}

export function Retry({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('settings');
  return (
    <p className="settings-section-note" role="alert">
      {t('account.failed')} <button type="button" className="text-button" onClick={onRetry}>{t('account.retry')}</button>
    </p>
  );
}
