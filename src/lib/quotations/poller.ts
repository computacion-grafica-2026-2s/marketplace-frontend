/**
 * Framework-free polling loop for the quotation status (REST polling, no WebSockets).
 *
 * Schedule of the wait between two requests, counted in consecutive responses that returned the
 * same status as the one before (the count restarts when the status changes):
 * - 10 responses at 3 s    (the first 30 s after the start or after a status change)
 * - 6 responses at 5 s     (the next 30 s)
 * - every later response at 10 s
 * The first request is sent immediately. After a failed request the wait is 3 s, 6 s, then 10 s
 * for the third and later consecutive failures (a longer Retry-After from the server wins, up to
 * 60 s). Polling pauses while the tab is hidden and resumes with an immediate request when it is
 * visible again. It stops on a terminal status, on a fatal error and on `stop()`.
 */
export const FAST_POLL_MS = 3_000;
export const FAST_POLL_COUNT = 10;
export const MEDIUM_POLL_MS = 5_000;
export const MEDIUM_POLL_COUNT = 6;
export const SLOW_POLL_MS = 10_000;
export const MAX_RETRY_AFTER_MS = 60_000;
/** Consecutive failures after which the UI shows a visible "trouble" message. */
export const TROUBLE_AFTER_FAILURES = 3;
/** Wait after a successful response. `unchanged` = consecutive responses with the same status. */
export function pollDelay(unchanged: number): number {
  if (unchanged < FAST_POLL_COUNT) return FAST_POLL_MS;
  if (unchanged < FAST_POLL_COUNT + MEDIUM_POLL_COUNT) return MEDIUM_POLL_MS;
  return SLOW_POLL_MS;
}
/** Wait after a failed request. `failures` = consecutive failures including this one. */
export function errorDelay(failures: number, retryAfterSeconds?: number): number {
  const backoff = Math.min(FAST_POLL_MS * 2 ** Math.max(0, failures - 1), SLOW_POLL_MS);
  const hinted = retryAfterSeconds ? Math.min(retryAfterSeconds * 1000, MAX_RETRY_AFTER_MS) : 0;
  return Math.max(backoff, hinted);
}
export interface PollErrorInfo {
  /** Consecutive failures so far. */
  failures: number;
  /** True when polling has stopped because retrying cannot help (for example a 404). */
  fatal: boolean;
}
export interface PollerOptions<T> {
  fetch: (signal: AbortSignal) => Promise<T>;
  /** Change detection: a different key restarts the fast schedule. */
  keyOf: (value: T) => string;
  isTerminal: (value: T) => boolean;
  onData: (value: T) => void;
  onError: (error: unknown, info: PollErrorInfo) => void;
  isFatal?: (error: unknown) => boolean;
  retryAfterSeconds?: (error: unknown) => number | undefined;
  /** Injected for tests. */
  document?: Document;
}
/** Starts polling and returns a function that stops it. */
export function startPolling<T>(options: PollerOptions<T>): () => void {
  const doc = options.document ?? document;
  let stopped = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let lastKey: string | undefined;
  let unchanged = 0;
  let failures = 0;
  const hidden = () => doc.visibilityState === "hidden";
  function clearTimer() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }
  function stop() {
    stopped = true;
    clearTimer();
    controller?.abort();
    doc.removeEventListener("visibilitychange", onVisibility);
  }
  function schedule(delayMs: number) {
    clearTimer();
    if (stopped || hidden()) return; // resumed by onVisibility
    timer = setTimeout(() => void poll(), delayMs);
  }
  async function poll() {
    timer = undefined;
    if (stopped || inFlight) return;
    inFlight = true;
    controller = new AbortController();
    let value: T;
    try {
      value = await options.fetch(controller.signal);
    } catch (error) {
      inFlight = false;
      if (stopped) return;
      failures += 1;
      const fatal = options.isFatal?.(error) ?? false;
      options.onError(error, { failures, fatal });
      if (fatal) return stop();
      schedule(errorDelay(failures, options.retryAfterSeconds?.(error)));
      return;
    }
    inFlight = false;
    if (stopped) return;
    failures = 0;
    const key = options.keyOf(value);
    unchanged = key === lastKey ? unchanged + 1 : 0;
    lastKey = key;
    options.onData(value);
    if (options.isTerminal(value)) return stop();
    schedule(pollDelay(unchanged));
  }
  function onVisibility() {
    if (stopped) return;
    if (hidden()) {
      clearTimer();
    } else if (timer === undefined && !inFlight) {
      void poll();
    }
  }
  doc.addEventListener("visibilitychange", onVisibility);
  if (!hidden()) void poll();
  return stop;
}
