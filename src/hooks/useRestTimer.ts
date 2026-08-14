/**
 * Rest timer.
 *
 * Counts down from a target in seconds. Timing is derived from wall-clock
 * timestamps rather than accumulated ticks, so the countdown stays accurate if
 * the tab is backgrounded and throttled.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export interface RestTimer {
  /** Whole seconds remaining; 0 when idle or finished. */
  remaining: number;
  running: boolean;
  /** Total seconds the current countdown started from. */
  target: number;
  start: (seconds: number) => void;
  stop: () => void;
  /** Adds (or with a negative value, removes) seconds mid-countdown. */
  adjust: (seconds: number) => void;
}

export function useRestTimer(onComplete?: () => void): RestTimer {
  const [remaining, setRemaining] = useState(0);
  const [target, setTarget] = useState(0);
  const [running, setRunning] = useState(false);
  const endsAt = useRef<number | null>(null);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  useEffect(() => {
    if (!running) return;

    const tick = () => {
      if (endsAt.current === null) return;
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setRunning(false);
        endsAt.current = null;
        completeRef.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running]);

  const start = useCallback((seconds: number) => {
    endsAt.current = Date.now() + seconds * 1000;
    setTarget(seconds);
    setRemaining(seconds);
    setRunning(true);
  }, []);

  const stop = useCallback(() => {
    endsAt.current = null;
    setRunning(false);
    setRemaining(0);
  }, []);

  const adjust = useCallback((seconds: number) => {
    if (endsAt.current === null) return;
    endsAt.current = Math.max(Date.now(), endsAt.current + seconds * 1000);
    setTarget((t) => Math.max(0, t + seconds));
  }, []);

  return { remaining, running, target, start, stop, adjust };
}

/**
 * A short two-tone chime via the Web Audio API — no asset to load, and no
 * network request. Silently does nothing if audio is unavailable or blocked.
 */
export function playRestComplete(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;

    for (const [index, frequency] of [660, 880].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const at = now + index * 0.16;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.32);
    }

    window.setTimeout(() => void ctx.close(), 900);
  } catch {
    // Audio unavailable — the visual timer is the primary signal anyway.
  }
}
