import { useEffect, useState } from 'react';

export function useScreenWakeLock(active: boolean): { supported: boolean } {
  const [supported] = useState<boolean>(() => 'wakeLock' in navigator);

  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) {
      return;
    }
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const s = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await s.release();
          return;
        }
        sentinel = s;
      } catch {
        // Older iPadOS or low power mode may decline wakeLock silently
      }
    };

    void acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => undefined);
      }
    };
  }, [active]);

  return { supported };
}
