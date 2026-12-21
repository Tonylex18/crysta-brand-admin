import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { useAuth } from '../contexts/AuthContext';
import { authAPI, type Admin, type TwoFactorChallenge } from '../lib/api';
import RecoveryCodes from '../components/RecoveryCodes';

type AuthModalProps = {
  onClose?: () => void;
};

// Sign-in in two steps: the password, then a code from the authenticator app (or a recovery
// code). An admin who hasn't set up two-step sign-in yet does that first.
type Step =
  | { name: 'password' }
  | { name: 'code'; challengeToken: string }
  | { name: 'setup'; challengeToken: string }
  | { name: 'recovery'; codes: string[]; session: { admin: Admin; token: string } };

const inputClass = 'w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00CFFF]';
const buttonClass = (busy: boolean) =>
  `w-full px-6 py-3 text-white font-semibold rounded-lg transition-colors ${busy ? 'bg-[#00CFFF]/70 cursor-not-allowed' : 'bg-[#00CFFF] hover:bg-[#00CFFF]/90'}`;

type ApiError = { response?: { status?: number; data?: { message?: string } } };
const messageOf = (err: unknown) => (err as ApiError)?.response?.data?.message || 'Something went wrong';
const challengeExpired = (err: unknown) => (err as ApiError)?.response?.status === 401 && /expired/i.test(messageOf(err));

export default function Auth({ onClose }: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<Step>({ name: 'password' });
  const { signIn, completeSignIn } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  // Shown on the form rather than as a toast, so the reason stays next to the field until the next try.
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const finish = (session: { admin: Admin; token: string }) => {
    completeSignIn(session);
    toast.success('Signed in successfully');
    navigate(`/admin/${session.admin?.id || 'me'}/dashboard`, { replace: true });
    onClose?.();
  };

  /** Runs a step; a challenge that has expired sends the admin back to the password. */
  const run = async (action: () => Promise<void>) => {
    try {
      setSubmitting(true);
      setError(null);
      await action();
    } catch (err) {
      setError(messageOf(err));
      if (challengeExpired(err)) {
        setPassword('');
        setStep({ name: 'password' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const onPassword = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const challenge: TwoFactorChallenge = await signIn(email, password);
      setStep(challenge.mode === 'setup' ? { name: 'setup', challengeToken: challenge.challengeToken } : { name: 'code', challengeToken: challenge.challengeToken });
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold mb-4 text-[#00CFFF]">Sign In to enewa_collection</h2>
          <p className="text-gray-600 mb-8">
            {step.name === 'password' && 'Enter your credentials to access your account.'}
            {step.name === 'code' && 'Enter the 6-digit code from your authenticator app.'}
            {step.name === 'setup' && 'Set up two-step sign-in to protect this admin account.'}
            {step.name === 'recovery' && 'Two-step sign-in is on. Save your recovery codes.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {step.name === 'password' && (
          <form className="space-y-4" onSubmit={onPassword}>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputClass} placeholder="you@example.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} className={inputClass} placeholder="••••••••" />
            </div>
            <button type="submit" disabled={submitting} className={buttonClass(submitting)}>
              {submitting ? 'Please wait...' : 'Sign In'}
            </button>
          </form>
        )}

        {step.name === 'code' && (
          <CodeStep
            busy={submitting}
            onSubmit={(answer) => run(async () => {
              const session = await authAPI.verifyTwoFactor(step.challengeToken, answer);
              if (typeof session.recoveryCodesLeft === 'number') {
                toast.info(`Recovery code used. ${session.recoveryCodesLeft} left: make new ones in Settings → Security.`);
              }
              finish(session);
            })}
            onBack={() => {
              setError(null);
              setStep({ name: 'password' });
            }}
          />
        )}

        {step.name === 'setup' && (
          <SetupStep
            challengeToken={step.challengeToken}
            busy={submitting}
            onExpired={(message) => {
              setError(message);
              setStep({ name: 'password' });
            }}
            onSubmit={(code) => run(async () => {
              const { recoveryCodes, ...session } = await authAPI.enableTwoFactor(step.challengeToken, code);
              setStep({ name: 'recovery', codes: recoveryCodes, session });
            })}
          />
        )}

        {step.name === 'recovery' && <RecoveryCodes codes={step.codes} doneLabel="Continue to the dashboard" onDone={() => finish(step.session)} />}

        {step.name === 'password' && <p className="mt-6 text-center text-sm text-gray-500">Admin accounts are created by an existing admin.</p>}
      </div>
    </div>
  );
}

function CodeStep({ busy, onSubmit, onBack }: { busy: boolean; onSubmit: (answer: { code: string } | { recoveryCode: string }) => void; onBack: () => void }) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [value, setValue] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(useRecovery ? { recoveryCode: value } : { code: value });
        setValue('');
      }}
    >
      <div>
        <label htmlFor="two-factor-code" className="block text-sm font-medium text-gray-700 mb-2">
          {useRecovery ? 'Recovery code' : 'Authentication code'}
        </label>
        <input
          id="two-factor-code"
          value={value}
          onChange={(e) => setValue(useRecovery ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))}
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode={useRecovery ? 'text' : 'numeric'}
          placeholder={useRecovery ? 'xxxxx-xxxxx' : '123456'}
          className={`${inputClass} tracking-widest`}
        />
      </div>
      <button type="submit" disabled={busy} className={buttonClass(busy)}>
        {busy ? 'Please wait...' : 'Verify'}
      </button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={onBack} className="text-gray-500 hover:text-gray-700">
          Back
        </button>
        <button type="button" onClick={() => { setUseRecovery(!useRecovery); setValue(''); }} className="text-[#0099cc] hover:underline">
          {useRecovery ? 'Use the authenticator app' : 'Use a recovery code instead'}
        </button>
      </div>
    </form>
  );
}

function SetupStep({ challengeToken, busy, onSubmit, onExpired }: { challengeToken: string; busy: boolean; onSubmit: (code: string) => void; onExpired: (message: string) => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  // Kept in a ref so a new render doesn't start set-up again (each start makes a new secret).
  const expired = useRef(onExpired);
  expired.current = onExpired;

  useEffect(() => {
    let cancelled = false;
    authAPI
      .startTwoFactorSetup(challengeToken)
      .then(async ({ secret, otpauthUri }) => {
        // Drawn here in the browser, so the secret never goes to an outside service.
        const qr = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 200 });
        if (!cancelled) setSetup({ secret, qr });
      })
      .catch((err) => {
        if (!cancelled) expired.current(messageOf(err));
      });
    return () => {
      cancelled = true;
    };
  }, [challengeToken]);

  if (!setup) return <p className="text-center text-sm text-gray-500">Preparing…</p>;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(code);
        setCode('');
      }}
    >
      <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-600">
        <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
        <li>Scan this QR code, or enter the key below.</li>
        <li>Type the 6-digit code it shows.</li>
      </ol>
      <img src={setup.qr} alt="QR code for your authenticator app" width={200} height={200} className="mx-auto" />
      <p className="text-center font-mono text-sm break-all text-gray-800" aria-label="Setup key">
        {setup.secret.match(/.{1,4}/g)?.join(' ')}
      </p>
      <div>
        <label htmlFor="setup-code" className="block text-sm font-medium text-gray-700 mb-2">
          Authentication code
        </label>
        <input
          id="setup-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          required
          autoComplete="one-time-code"
          inputMode="numeric"
          placeholder="123456"
          className={`${inputClass} tracking-widest`}
        />
      </div>
      <button type="submit" disabled={busy} className={buttonClass(busy)}>
        {busy ? 'Please wait...' : 'Turn on two-step sign-in'}
      </button>
    </form>
  );
}
