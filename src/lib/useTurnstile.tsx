import { useCallback, useRef, useState } from 'react';
import Turnstile, { type TurnstileHandle } from '../components/Turnstile';
import { turnstileEnabled, type TurnstileAction } from './turnstile';

/**
 * Captcha state for one form. Put `widget` in the form, send `token` as `turnstileToken`,
 * keep submit disabled until `ready`, and call `reset()` after each submit (tokens work once).
 */
export function useTurnstile(action: TurnstileAction) {
  const [token, setToken] = useState<string | null>(null);
  const ref = useRef<TurnstileHandle>(null);
  const reset = useCallback(() => {
    setToken(null);
    ref.current?.reset();
  }, []);

  return {
    token: token ?? undefined,
    ready: !turnstileEnabled || Boolean(token),
    widget: <Turnstile ref={ref} action={action} onToken={setToken} className="mt-3" />,
    reset,
  };
}
