// When Torre runs behind a sign-in gateway (torre.sh), the gateway answers auth/me with the
// signed-in account. Running on your own computer, nothing answers it and this stays null.
import { useEffect, useState } from 'react';
import i18n from 'i18next';

export interface HostedAccount {
  name: string;
  email: string;
  admin: boolean;
  /** The gateway sends practice emails, so Settings offers the choice. */
  emails: boolean;
}

// The menu, the page and its cards all show the account: they share one request, and a page opened
// later has the answer at once.
interface Asked { answer: Promise<HostedAccount | null>; account: HostedAccount | null }
const asked = new Map<string, Asked>();

/** The app says which language it is in, so the gateway writes its emails in it. A page of the gateway asks
 *  at an absolute address, and its own language says nothing about that. */
const load = (url: string) => (url.startsWith('/') ? fetch(url) : fetch(url, { headers: { 'X-Lang': i18n.language || 'en' } }));

function ask(url: string): Asked {
  const before = asked.get(url);
  if (before) return before;
  const request: Asked = {
    account: null,
    answer: load(url)
      .then(response => response.ok && response.headers.get('Content-Type')?.includes('json') ? response.json() : null)
      .then((data: Partial<HostedAccount> | null) => {
        if (data && typeof data.email === 'string') {
          request.account = { name: data.name || data.email, email: data.email, admin: data.admin === true, emails: data.emails === true };
        }
        return request.account;
      })
      .catch(() => { asked.delete(url); return null; }),
  };
  asked.set(url, request);
  return request;
}

/** The account, if it has already been asked for. */
export const knownAccount = (url = 'auth/me') => asked.get(url)?.account ?? null;

/** Each test starts signed out. */
export const forgetAccount = () => asked.clear();

export function useHostedAccount(url = 'auth/me'): HostedAccount | null {
  const [account, setAccount] = useState(() => knownAccount(url));
  useEffect(() => {
    let live = true;
    void ask(url).answer.then(answer => { if (live) setAccount(answer); });
    return () => { live = false; };
  }, [url]);
  return account;
}

/** "Juan Denis" -> "JD", "rooky" -> "R". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0]?.[0] ?? '?').toUpperCase();
}
