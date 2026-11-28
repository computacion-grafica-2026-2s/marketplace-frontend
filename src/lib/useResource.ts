"use client";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
export type ResourceState<T> =
  /** `previous` is the last successful data (from any key), so callers can keep it on screen. */
  | { status: "loading"; previous?: T }
  | { status: "error"; error: unknown; reload: () => void }
  | { status: "ready"; data: T; reload: () => void };
interface Settled<T> {
  id: string;
  data?: T;
  error?: unknown;
  failed: boolean;
}
/**
 * Loads data when `key` changes. `load` receives an AbortSignal that is aborted on unmount and
 * when the key changes. Loading is derived (the last settled result belongs to another key),
 * so no state is set synchronously inside the effect.
 */
export function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
): ResourceState<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const [lastData, setLastData] = useState<{ data: T } | null>(null);
  const id = `${key}#${attempt}`;
  const run = useEffectEvent(load);
  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setSettled({ id, data, failed: false });
          setLastData({ data });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setSettled({ id, error, failed: true });
      },
    );
    return () => controller.abort();
  }, [id]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  if (!settled || settled.id !== id) {
    return lastData ? { status: "loading", previous: lastData.data } : { status: "loading" };
  }
  if (settled.failed) return { status: "error", error: settled.error, reload };
  return { status: "ready", data: settled.data as T, reload };
}
