import { useEffect, useState } from 'react';
import { useToast } from './Toast';

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Not allowed or not supported here: fall back to copying through a hidden text box.
  }
  const box = document.createElement('textarea');
  box.value = text;
  box.setAttribute('readonly', '');
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  box.setSelectionRange(0, text.length); // needed on iPhone
  const ok = document.execCommand('copy');
  box.remove();
  if (!ok) throw new Error('copy failed');
}

interface Props {
  text: string;
  /** What is being copied, for the screen-reader label and toast, e.g. "username". */
  what: string;
  /** Shows a text button instead of the icon. */
  label?: string;
}

/** Copies text to the clipboard and briefly shows a tick. */
export function CopyButton({ text, what, label }: Props) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = () => {
    copyText(text)
      .then(() => {
        setCopied(true);
        toast(`Copied ${what}`);
      })
      .catch(() => toast(`Couldn't copy. Press and hold the ${what} to copy it.`, true));
  };

  if (label) {
    return <button type="button" className="btn" onClick={copy}>{copied ? 'Copied ✓' : label}</button>;
  }
  return (
    <button type="button" className="copy-btn" onClick={copy} aria-label={`Copy ${what}`} title={`Copy ${what}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {copied ? (
          <path d="M5 12l5 5L20 7" />
        ) : (
          <>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" />
          </>
        )}
      </svg>
    </button>
  );
}
