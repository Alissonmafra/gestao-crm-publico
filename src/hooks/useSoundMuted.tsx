import { useCallback, useEffect, useState } from 'react';
import { isSoundMuted, setSoundMuted, SOUND_MUTED_EVENT } from '@/lib/notificationSound';

export function useSoundMuted() {
  const [muted, setMutedState] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    const sync = () => setMutedState(isSoundMuted());
    window.addEventListener(SOUND_MUTED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SOUND_MUTED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !isSoundMuted();
    setSoundMuted(next);
    setMutedState(next);
    return next;
  }, []);

  const set = useCallback((next: boolean) => {
    setSoundMuted(next);
    setMutedState(next);
  }, []);

  return { muted, toggle, set };
}
