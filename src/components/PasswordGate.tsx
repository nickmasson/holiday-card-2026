import {useCallback, useEffect, useState, type FormEvent, type ReactNode} from 'react';
import {motion, AnimatePresence} from 'motion/react';
import {Loader2, Lock} from 'lucide-react';
import {BadFormatError, unlockCard} from '../lib/crypto';
import {setPhotoKey} from '../lib/photoStore';
import type {CardData} from '../types';

// --- Unlock-state storage -------------------------------------------------
// Currently kept in the browser session (cleared when the tab/window closes).
// The saved value is the password, used to re-decrypt card.enc on refresh.
// To move to a cookie later, change only these three functions.
const STORAGE_KEY = 'card-pw';

function readSavedPassword(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function savePassword(pw: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, pw);
  } catch {
    /* ignore */
  }
}

function clearSavedPassword() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
// --------------------------------------------------------------------------

type Status = 'idle' | 'busy' | 'wrong' | 'unavailable';

type Props = {
  /** Shown grayscale behind the password box while locked. */
  splash: ReactNode;
  /** Rendered with the decrypted card once unlocked. */
  children: (card: CardData) => ReactNode;
};

export default function PasswordGate({splash, children}: Props) {
  const [card, setCard] = useState<CardData | null>(null);
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [restoring, setRestoring] = useState(() => readSavedPassword() !== null);

  const unlock = useCallback(async (password: string): Promise<boolean> => {
    let buf: ArrayBuffer;
    try {
      const res = await fetch('/card.enc', {cache: 'no-cache'});
      if (!res.ok) throw new BadFormatError('not found');
      buf = await res.arrayBuffer();
    } catch {
      setStatus('unavailable');
      return false;
    }
    try {
      const {card: data, key} = await unlockCard(buf, password);
      setPhotoKey(key);
      savePassword(password);
      setCard(data);
      return true;
    } catch (e) {
      setStatus(e instanceof BadFormatError ? 'unavailable' : 'wrong');
      return false;
    }
  }, []);

  // Restore an earlier unlock from this browser session.
  useEffect(() => {
    const saved = readSavedPassword();
    if (!saved) return;
    unlock(saved).then(ok => {
      if (!ok) clearSavedPassword();
      setStatus('idle');
      setRestoring(false);
    });
  }, [unlock]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value || status === 'busy') return;
    setStatus('busy');
    const ok = await unlock(value);
    if (!ok) setValue('');
  }

  if (card) {
    return (
      <motion.div initial={{opacity: 0}} animate={{opacity: 1}} transition={{duration: 0.7}}>
        {children(card)}
      </motion.div>
    );
  }

  const message =
    status === 'wrong'
      ? 'Incorrect password'
      : status === 'unavailable'
        ? 'Card not available yet'
        : '';

  return (
    <>
      <div
        aria-hidden
        inert
        className="pointer-events-none select-none blur-[2px] grayscale brightness-75"
      >
        {splash}
      </div>

      {restoring && (
        <div role="status" aria-label="Unlocking" className="fixed inset-0 z-20 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-paper/80" aria-hidden />
        </div>
      )}

      <AnimatePresence>
        {!restoring && (
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.4}}
            className="fixed inset-0 z-20 flex items-center justify-center bg-black/30 px-4"
          >
            <motion.form
              onSubmit={submit}
              animate={status === 'wrong' ? {x: [0, -10, 10, -6, 6, 0]} : {x: 0}}
              transition={{duration: 0.4}}
              className="w-full max-w-xs rounded-xl bg-paper/95 p-6 text-center shadow-2xl"
            >
              <Lock className="mx-auto h-6 w-6 text-pine" strokeWidth={1.5} />
              <label htmlFor="pw" className="mt-3 block text-xl text-ink">
                Unlock the Holiday Spirit!
              </label>
              <input
                id="pw"
                type="password"
                autoFocus
                autoComplete="off"
                value={value}
                onChange={e => {
                  setValue(e.target.value);
                  if (status !== 'busy') setStatus('idle');
                }}
                className="mt-4 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-center font-sans text-base outline-none focus:border-pine"
              />
              <p className="mt-2 h-4 font-sans text-xs text-holly">{message}</p>
              <button
                type="submit"
                disabled={status === 'busy'}
                className="mt-2 w-full rounded-md bg-pine px-3 py-2 font-sans text-sm text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {status === 'busy' ? (
                  <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Unlocking…
                  </span>
                ) : (
                  'Unlock'
                )}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
