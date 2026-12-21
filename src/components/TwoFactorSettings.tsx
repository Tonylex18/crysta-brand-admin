import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { authAPI } from '../lib/api';
import RecoveryCodes from './RecoveryCodes';

type Status = { enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number };

/**
 * Settings → Security: two-step sign-in status and new recovery codes. There is no switch to
 * turn it off: it is required for every admin (a lost phone is handled by the server-side reset).
 */
export default function TwoFactorSettings() {
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);

  const load = () =>
    authAPI.getTwoFactorStatus().then(setStatus, () => toast.error("Couldn't load two-step sign-in status."));

  useEffect(() => {
    void load();
  }, []);

  if (newCodes) {
    return (
      <RecoveryCodes
        codes={newCodes}
        doneLabel="Done"
        onDone={() => {
          setNewCodes(null);
          void load();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-medium text-gray-900">Two-step sign-in</h3>
        {status ? (
          <p className="mt-1 text-sm text-gray-600">
            On{status.enabledAt ? ` since ${new Date(status.enabledAt).toLocaleDateString()}` : ''}. You have{' '}
            <strong>{status.recoveryCodesLeft}</strong> unused recovery code{status.recoveryCodesLeft === 1 ? '' : 's'}.
          </p>
        ) : (
          <p className="mt-1 text-sm text-gray-500">Loading…</p>
        )}
        {status && status.recoveryCodesLeft <= 3 && (
          <p className="mt-2 text-sm text-amber-700">You're running low on recovery codes. Make a new set below.</p>
        )}
      </div>

      <form
        className="space-y-3 border-t border-gray-100 pt-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            setBusy(true);
            // Asks for the password first if it wasn't confirmed in the last 5 minutes.
            setNewCodes(await authAPI.regenerateRecoveryCodes(code));
          } catch (err) {
            toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Couldn't make new recovery codes.");
          } finally {
            setBusy(false);
            setCode('');
          }
        }}
      >
        <p className="text-sm text-gray-600">
          New recovery codes replace the old ones, which stop working. Enter a code from your authenticator app to continue.
        </p>
        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Authentication code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            autoComplete="one-time-code"
            inputMode="numeric"
            placeholder="123456"
            className="w-40 rounded-lg border border-gray-300 px-4 py-2 tracking-widest focus:outline-none focus:ring-2 focus:ring-[#00CFFF]"
          />
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="rounded-lg bg-[#00CFFF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#00CFFF]/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Please wait...' : 'Make new recovery codes'}
          </button>
        </div>
      </form>
    </div>
  );
}
