import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorDelay, pollDelay, startPolling } from "./poller";
import type { PollerOptions } from "./poller";
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
function fakeDocument(initial: "visible" | "hidden" = "visible") {
  const target = new EventTarget();
  let state = initial;
  Object.defineProperty(target, "visibilityState", { get: () => state });
  return {
    doc: target as unknown as Document,
    setVisibility(next: "visible" | "hidden") {
      state = next;
      target.dispatchEvent(new Event("visibilitychange"));
    },
  };
}
interface Reply {
  status?: string;
  error?: unknown;
}
/** Starts a poller whose answers come from a script. The last reply repeats. */
function setup(script: Reply[], overrides: Partial<PollerOptions<string>> = {}) {
  const view = fakeDocument();
  let index = 0;
  const signals: AbortSignal[] = [];
  const fetch = vi.fn((signal: AbortSignal) => {
    signals.push(signal);
    const reply = script[Math.min(index++, script.length - 1)] ?? {};
    return reply.error ? Promise.reject(reply.error) : Promise.resolve(reply.status ?? "PENDING");
  });
  const onData = vi.fn();
  const onError = vi.fn();
  const stop = startPolling<string>({
    fetch,
    keyOf: (value) => value,
    isTerminal: (value) => value === "SENT",
    onData,
    onError,
    document: view.doc,
    ...overrides,
  });
  return { ...view, fetch, onData, onError, stop, signals };
}
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
describe("schedule functions", () => {
  it("waits 3 s for 10 polls, 5 s for 6 polls, then 10 s", () => {
    const waits = Array.from({ length: 19 }, (_, unchanged) => pollDelay(unchanged));
    expect(waits).toEqual([
      ...Array<number>(10).fill(3000),
      ...Array<number>(6).fill(5000),
      10000,
      10000,
      10000,
    ]);
  });
  it("backs off after failures: 3 s, 6 s, then 10 s, and honours a longer Retry-After", () => {
    expect([1, 2, 3, 4, 9].map((n) => errorDelay(n))).toEqual([3000, 6000, 10000, 10000, 10000]);
    expect(errorDelay(1, 20)).toBe(20000);
    expect(errorDelay(1, 1)).toBe(3000);
    expect(errorDelay(1, 3600)).toBe(60000);
  });
});
describe("cadence", () => {
  it("sends the first request at once and then follows the schedule while the status is unchanged", async () => {
    const { fetch } = setup([{ status: "CALCULATING" }]);
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    const waits = [...Array<number>(10).fill(3000), ...Array<number>(6).fill(5000), 10000, 10000];
    let calls = 1;
    for (const wait of waits) {
      await tick(wait - 1);
      expect(fetch).toHaveBeenCalledTimes(calls);
      await tick(1);
      calls += 1;
      expect(fetch).toHaveBeenCalledTimes(calls);
    }
  });
  it("returns to the fast schedule when the status changes", async () => {
    const script: Reply[] = [
      ...Array<Reply>(17).fill({ status: "CALCULATING" }),
      { status: "GENERATING_CAD" },
    ];
    const { fetch } = setup(script);
    await tick(0);
    // 17 responses so far need the waits 10 x 3 s and 6 x 5 s.
    await tick(10 * 3000 + 6 * 5000);
    expect(fetch).toHaveBeenCalledTimes(17);
    // The 17th response was the slow one (10 s). The 18th brings a new status.
    await tick(10_000);
    expect(fetch).toHaveBeenCalledTimes(18);
    await tick(2999);
    expect(fetch).toHaveBeenCalledTimes(18);
    await tick(1);
    expect(fetch).toHaveBeenCalledTimes(19);
  });
  it("passes every response to onData", async () => {
    const { onData } = setup([{ status: "PENDING" }, { status: "CALCULATING" }]);
    await tick(0);
    await tick(3000);
    expect(onData.mock.calls.map(([value]) => value)).toEqual(["PENDING", "CALCULATING"]);
  });
});
describe("stopping", () => {
  it("stops after a terminal status", async () => {
    const { fetch, onData } = setup([{ status: "CALCULATING" }, { status: "SENT" }]);
    await tick(0);
    await tick(3000);
    expect(onData).toHaveBeenLastCalledWith("SENT");
    expect(fetch).toHaveBeenCalledTimes(2);
    await tick(120_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("stop() cancels the timer and aborts the request in flight", async () => {
    const { fetch, stop, signals } = setup([{ status: "PENDING" }]);
    await tick(0);
    expect(vi.getTimerCount()).toBe(1);
    stop();
    expect(vi.getTimerCount()).toBe(0);
    await tick(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(true);
  });
  it("ignores a response that arrives after stop()", async () => {
    let resolve: (value: string) => void = () => undefined;
    const fetch = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    const view = fakeDocument();
    const onData = vi.fn();
    const stop = startPolling<string>({
      fetch,
      keyOf: (v) => v,
      isTerminal: () => false,
      onData,
      onError: vi.fn(),
      document: view.doc,
    });
    stop();
    resolve("SENT");
    await tick(10_000);
    expect(onData).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
describe("hidden tab", () => {
  it("pauses while hidden and polls at once when visible again", async () => {
    const { fetch, setVisibility } = setup([{ status: "PENDING" }]);
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    setVisibility("hidden");
    await tick(120_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    setVisibility("visible");
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(2);
    await tick(3000);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("does not poll at all when it starts hidden, until the tab is visible", async () => {
    const view = fakeDocument("hidden");
    const fetch = vi.fn(() => Promise.resolve("PENDING"));
    startPolling<string>({
      fetch,
      keyOf: (v) => v,
      isTerminal: () => false,
      onData: vi.fn(),
      onError: vi.fn(),
      document: view.doc,
    });
    await tick(60_000);
    expect(fetch).not.toHaveBeenCalled();
    view.setVisibility("visible");
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("does not schedule the next poll when the tab was hidden during the request", async () => {
    const view = fakeDocument();
    let resolve: (value: string) => void = () => undefined;
    const fetch = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    startPolling<string>({
      fetch,
      keyOf: (v) => v,
      isTerminal: () => false,
      onData: vi.fn(),
      onError: vi.fn(),
      document: view.doc,
    });
    view.setVisibility("hidden");
    resolve("PENDING");
    await tick(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    view.setVisibility("visible");
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("does not start a second request while one is in flight", async () => {
    const view = fakeDocument();
    const fetch = vi.fn(() => new Promise<string>(() => undefined));
    startPolling<string>({
      fetch,
      keyOf: (v) => v,
      isTerminal: () => false,
      onData: vi.fn(),
      onError: vi.fn(),
      document: view.doc,
    });
    view.setVisibility("hidden");
    view.setVisibility("visible");
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
describe("errors", () => {
  it("retries with 3 s, 6 s and 10 s waits and reports the failure count", async () => {
    const boom = new Error("network");
    const { fetch, onError } = setup([{ error: boom }]);
    await tick(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await tick(3000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await tick(5999);
    expect(fetch).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    await tick(10_000);
    expect(fetch).toHaveBeenCalledTimes(4);
    await tick(10_000);
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(onError.mock.calls.map(([, info]) => info)).toEqual([
      { failures: 1, fatal: false },
      { failures: 2, fatal: false },
      { failures: 3, fatal: false },
      { failures: 4, fatal: false },
      { failures: 5, fatal: false },
    ]);
  });
  it("resets the failure count after a success", async () => {
    const boom = new Error("network");
    const { onError, onData } = setup([{ error: boom }, { status: "PENDING" }, { error: boom }]);
    await tick(0);
    await tick(3000); // success
    await tick(3000); // failure again
    expect(onData).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls.map(([, info]) => info.failures)).toEqual([1, 1]);
  });
  it("uses the Retry-After hint when it is longer than the backoff", async () => {
    const limited = new Error("rate limited");
    const { fetch } = setup([{ error: limited }], { retryAfterSeconds: () => 30 });
    await tick(0);
    await tick(29_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("stops on a fatal error", async () => {
    const gone = new Error("404");
    const { fetch, onError } = setup([{ error: gone }], { isFatal: () => true });
    await tick(0);
    await tick(120_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(gone, { failures: 1, fatal: true });
  });
});
