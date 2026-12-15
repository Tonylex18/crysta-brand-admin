import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import axios from "axios";
import { confirmPassword, registerReauthPrompt } from "../lib/api";

/**
 * Sensitive admin actions (deletes, refunds, payment status, shipping prices, creating
 * admins, customer lists) need the password confirmed again. When the API answers
 * REAUTH_REQUIRED, the API client calls the prompt registered here; once the password is
 * confirmed the original request is retried automatically. The grant lasts 5 minutes.
 */
export function ReauthProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  // Several requests can need re-auth at once: they all wait for the same prompt.
  const pendingRef = useRef<Promise<boolean> | null>(null);

  const prompt = useCallback(() => {
    if (!pendingRef.current) {
      pendingRef.current = new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setPassword("");
        setError(null);
        setOpen(true);
      });
    }
    return pendingRef.current;
  }, []);

  useEffect(() => {
    registerReauthPrompt(prompt);
    return () => registerReauthPrompt(null);
  }, [prompt]);

  const finish = (confirmed: boolean) => {
    setOpen(false);
    setPassword("");
    resolverRef.current?.(confirmed);
    resolverRef.current = null;
    pendingRef.current = null;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setSubmitting(true);
    setError(null);
    try {
      await confirmPassword(password);
      finish(true);
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      setError(
        status === 401
          ? "Incorrect password."
          : status === 429
            ? "Too many attempts. Please wait a few minutes."
            : "Couldn't confirm your password. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {children}
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="reauth-title">
          <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h2 id="reauth-title" className="text-lg font-semibold text-gray-900">Confirm your password</h2>
            <p className="mt-1 text-sm text-gray-600">This action needs your password again. You won't be asked again for 5 minutes.</p>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-4 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
              placeholder="Password"
            />
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => finish(false)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={submitting || !password} className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-50">
                {submitting ? "Checking..." : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
