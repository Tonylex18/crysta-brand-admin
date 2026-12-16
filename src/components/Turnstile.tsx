import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { loadTurnstile, TURNSTILE_SITE_KEY, turnstileEnabled, type TurnstileAction } from '../lib/turnstile';

export type TurnstileHandle = { reset: () => void };

type TurnstileProps = {
  action: TurnstileAction;
  onToken: (token: string | null) => void;
  className?: string;
};

/**
 * Cloudflare Turnstile widget. Only shows a challenge when Cloudflare needs one ("interaction-only");
 * most visitors see nothing. Renders nothing when no site key is configured.
 */
const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile({ action, onToken, className }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useImperativeHandle(
    ref,
    () => ({
      // Tokens work once, so the form asks for a new one after every submit.
      reset: () => {
        onTokenRef.current(null);
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
      },
    }),
    [],
  );

  useEffect(() => {
    if (!turnstileEnabled) return;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          appearance: 'interaction-only',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
        onTokenRef.current(null);
      });
    return () => {
      cancelled = true;
      onTokenRef.current(null);
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, [action]);

  if (!turnstileEnabled) return null;
  return (
    <div className={className}>
      <div ref={containerRef} />
      {loadFailed && (
        <p className="mt-2 text-xs text-red-600">
          The security check couldn&apos;t load. Please disable any content blocker for this site and reload the page.
        </p>
      )}
    </div>
  );
});

export default Turnstile;
