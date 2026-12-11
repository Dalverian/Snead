import { useCallback, useEffect, useRef, useState } from 'react';

function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration errors on unsupported browsers or restricted contexts
  }
}

export function hapticRamPickup(): void {
  triggerHaptic([22, 28, 36]);
}

export function hapticRadiationHit(heavy: boolean): void {
  triggerHaptic(heavy ? [75] : [28]);
}

export function hapticLevelClear(): void {
  triggerHaptic([30, 40, 60]);
}

export function hapticDeath(): void {
  triggerHaptic([120, 60, 180]);
}

export function hapticTap(): void {
  triggerHaptic(14);
}

export function useTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    );
  });

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => {
      setIsTouch(mq.matches || navigator.maxTouchPoints > 0);
    };
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  return isTouch;
}

export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) {
      return;
    }

    let cancelled = false;

    const releaseLock = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // ignore release errors
        }
      }
    };

    const requestLock = async () => {
      if (cancelled || !active || document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
        } else {
          sentinelRef.current = sentinel;
        }
      } catch {
        // Wake lock can be rejected on low battery or before user gesture
      }
    };

    if (active) {
      void requestLock();
    } else {
      void releaseLock();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        void requestLock();
      } else {
        void releaseLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseLock();
    };
  }, [active]);
}

export function useFullscreen(): {
  isSupported: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => Promise<void>;
} {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const isSupported =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled) &&
    typeof document.documentElement?.requestFullscreen === 'function';

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!isSupported) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen requests may be denied inside embedded frames
    }
  }, [isSupported]);

  return { isSupported, isFullscreen, toggleFullscreen };
}
