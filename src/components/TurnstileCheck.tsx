import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

type TurnstileAPI = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: TurnstileAPI } }

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | undefined;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => { script.remove(); scriptPromise = undefined; reject(new Error('Turnstile unavailable')); };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export default function TurnstileCheck({ action, onToken }: { action: 'auth' | 'contact'; onToken: (token: string | null) => void }) {
  const { t, i18n } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let widget: string | undefined;
    callback.current(null);
    setFailed(false);
    const fail = () => { if (!cancelled) { callback.current(null); setFailed(true); } };
    const timeout = window.setTimeout(fail, 15000);
    loadTurnstile().then(() => {
      if (cancelled || !container.current || !window.turnstile) return;
      window.clearTimeout(timeout);
      widget = window.turnstile.render(container.current, {
        sitekey: '0x4AAAAAAGtYYiU4Nmor8Bua',
        action, theme: 'light', size: 'flexible', language: i18n.language.startsWith('it') ? 'it' : 'en',
        callback: (token: string) => { if (!cancelled) { setFailed(false); callback.current(token); } },
        'expired-callback': () => { if (!cancelled) callback.current(null); },
        'error-callback': fail,
        'timeout-callback': fail,
      });
    }).catch(fail);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      callback.current(null);
      if (widget !== undefined) window.turnstile?.remove(widget);
    };
  }, [action, i18n.language, attempt]);
  return (
    <div className="space-y-2 min-w-0" aria-label={t('turnstile.label')}>
      <p className="text-xs text-muted-foreground">{t('turnstile.label')}</p>
      <div ref={container} className="min-h-[65px] w-full" data-testid="turnstile-check" />
      {failed && <div role="alert" className="text-xs text-destructive">
        <p>{t('turnstile.unavailable')}</p>
        <button type="button" className="underline min-h-11" onClick={() => setAttempt(n => n + 1)}>{t('turnstile.retry')}</button>
      </div>}
    </div>
  );
}