import { useState } from 'react';
import { toast } from 'react-toastify';

/**
 * Shows a set of recovery codes once, with copy and download, and asks the admin to confirm
 * they saved them before going on. The codes are never shown again.
 */
export default function RecoveryCodes({ codes, onDone, doneLabel }: { codes: string[]; onDone: () => void; doneLabel: string }) {
  const [saved, setSaved] = useState(false);
  const text = `enewa_collection admin recovery codes\nEach code works once. Keep them somewhere safe and offline.\n\n${codes.join('\n')}\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Recovery codes copied');
    } catch {
      toast.error("Couldn't copy. Please write the codes down or download them.");
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'enewa-admin-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        If you lose your phone, each of these codes lets you sign in once. They are shown only now: save them offline (print
        them or keep them in a password manager).
      </p>
      <ul aria-label="Recovery codes" className="grid grid-cols-2 gap-2 rounded-lg bg-gray-50 p-4 font-mono text-sm text-gray-900">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button type="button" onClick={copy} className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50">
          Copy
        </button>
        <button type="button" onClick={download} className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50">
          Download
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I've saved these codes somewhere safe
      </label>
      <button
        type="button"
        disabled={!saved}
        onClick={onDone}
        className="w-full rounded-lg bg-[#00CFFF] px-6 py-3 font-semibold text-white hover:bg-[#00CFFF]/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {doneLabel}
      </button>
    </div>
  );
}
