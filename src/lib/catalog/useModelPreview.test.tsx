import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductModel } from "@/lib/api/types";
import { API, errorBody, server } from "@/test/api-mock";
import { renewDelay, useModelPreview } from "./useModelPreview";

const PRODUCT = "22222222-2222-4222-8222-222222222222";
const CONFIG_A = { forma: "rectangular", capacidad: "6" };
const CONFIG_B = { forma: "hexagonal", capacidad: "6" };

function modelFixture(overrides: Partial<ProductModel> = {}): ProductModel {
  return {
    catalog_version: "20261208T153000Z-ab12cd3",
    glb_url: "https://bucket.test/catalog/v1/mesa/a.glb?sig=1",
    poster_url: "https://bucket.test/catalog/v1/mesa/a.jpg?sig=1",
    expires_at: new Date(Date.now() + 900_000).toISOString(),
    parts: [{ name: "Base_Mesa", label: "Base de la mesa" }],
    ...overrides,
  };
}

interface Recorder {
  bodies: { configuration: Record<string, unknown> }[];
  signals: AbortSignal[];
}

/** Answers every request with `respond(configuration, callNumber)` and records what arrived. */
function useModelHandler(
  respond: (configuration: Record<string, unknown>, call: number) => Response | Promise<Response>,
): Recorder {
  const recorder: Recorder = { bodies: [], signals: [] };
  server.use(
    http.post(`${API}/products/:id/model`, async ({ request }) => {
      const body = (await request.json()) as { configuration: Record<string, unknown> };
      recorder.bodies.push(body);
      recorder.signals.push(request.signal);
      return respond(body.configuration, recorder.bodies.length);
    }),
  );
  return recorder;
}

const serviceDown = () =>
  HttpResponse.json(errorBody("MODEL_SERVICE_UNAVAILABLE", "El visor 3D no está disponible."), {
    status: 503,
  });

afterEach(() => {
  vi.useRealTimers();
});

describe("useModelPreview", () => {
  it("requests the model of a valid configuration and returns it", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(modelFixture()));
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0 }));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.model?.parts).toEqual([{ name: "Base_Mesa", label: "Base de la mesa" }]);
    expect(result.current.model?.glb_url).toContain("a.glb");
    expect(recorder.bodies).toEqual([{ configuration: CONFIG_A }]);
  });

  it("does not request anything while the configuration is null or the hook is disabled", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(modelFixture()));
    const first = renderHook(() => useModelPreview(PRODUCT, null, { delayMs: 0 }));
    const second = renderHook(() =>
      useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0, enabled: false }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(recorder.bodies).toHaveLength(0);
    expect(first.result.current.status).toBe("idle");
    expect(second.result.current.status).toBe("idle");
  });

  it("treats 404 MODEL_NOT_AVAILABLE as 'no 3D view', not as an error", async () => {
    useModelHandler(() =>
      HttpResponse.json(errorBody("MODEL_NOT_AVAILABLE", "No hay un modelo 3D."), { status: 404 }),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0 }));
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current.model).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("treats 503 MODEL_SERVICE_UNAVAILABLE as a recoverable error and retry asks again", async () => {
    const recorder = useModelHandler((_config, call) =>
      call === 1 ? serviceDown() : HttpResponse.json(modelFixture()),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0 }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.model).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(recorder.bodies).toHaveLength(2);
  });

  it("debounces fast changes and only requests the last configuration", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(modelFixture()));
    const { result, rerender } = renderHook(
      ({ config }) => useModelPreview(PRODUCT, config, { delayMs: 60 }),
      { initialProps: { config: CONFIG_A as Record<string, string> } },
    );
    rerender({ config: { ...CONFIG_A, capacidad: "8" } });
    rerender({ config: CONFIG_B });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(recorder.bodies).toEqual([{ configuration: CONFIG_B }]);
  });

  it("aborts the request of a stale configuration", async () => {
    let release: (() => void) | undefined;
    const recorder = useModelHandler(async (config) => {
      if (config.forma === "rectangular") {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return HttpResponse.json(
        modelFixture({ glb_url: `https://bucket.test/${String(config.forma)}.glb?sig=1` }),
      );
    });
    const { result, rerender } = renderHook(
      ({ config }) => useModelPreview(PRODUCT, config, { delayMs: 0 }),
      { initialProps: { config: CONFIG_A as Record<string, string> } },
    );
    await waitFor(() => expect(recorder.bodies).toHaveLength(1));
    rerender({ config: CONFIG_B });
    await waitFor(() => expect(result.current.model?.glb_url).toContain("hexagonal.glb"));
    expect(recorder.signals[0]?.aborted).toBe(true);
    release?.();
    await new Promise((resolve) => setTimeout(resolve, 30));
    // The late answer of the stale request never replaces the current model.
    expect(result.current.model?.glb_url).toContain("hexagonal.glb");
  });

  it("keeps the last valid model while the next configuration is requested", async () => {
    let release: (() => void) | undefined;
    useModelHandler(async (config) => {
      if (config.forma === "hexagonal") {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return HttpResponse.json(
        modelFixture({ glb_url: `https://bucket.test/${String(config.forma)}.glb?sig=1` }),
      );
    });
    const { result, rerender } = renderHook(
      ({ config }) => useModelPreview(PRODUCT, config, { delayMs: 0 }),
      { initialProps: { config: CONFIG_A as Record<string, string> } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ config: CONFIG_B });
    await waitFor(() => expect(result.current.refreshing).toBe(true));
    expect(result.current.status).toBe("ready");
    expect(result.current.model?.glb_url).toContain("rectangular.glb");
    await waitFor(() => expect(release).toBeDefined());
    release?.();
    await waitFor(() => expect(result.current.model?.glb_url).toContain("hexagonal.glb"));
    expect(result.current.refreshing).toBe(false);
  });

  it("keeps the model while the configuration is null (being validated)", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(modelFixture()));
    const { result, rerender } = renderHook(
      ({ config }: { config: Record<string, string> | null }) =>
        useModelPreview(PRODUCT, config, { delayMs: 0 }),
      { initialProps: { config: CONFIG_A as Record<string, string> | null } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ config: null });
    expect(result.current.status).toBe("ready");
    expect(result.current.refreshing).toBe(false);
    expect(recorder.bodies).toHaveLength(1);
  });

  it("marks the model as refreshing while the new configuration is being validated", async () => {
    useModelHandler(() => HttpResponse.json(modelFixture()));
    const { result, rerender } = renderHook(
      ({ config, validating }: { config: Record<string, string> | null; validating: boolean }) =>
        useModelPreview(PRODUCT, config, { delayMs: 0, validating }),
      { initialProps: { config: CONFIG_A as Record<string, string> | null, validating: false } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.refreshing).toBe(false);
    rerender({ config: null, validating: true });
    expect(result.current.status).toBe("ready");
    expect(result.current.refreshing).toBe(true);
    rerender({ config: CONFIG_A, validating: false });
    await waitFor(() => expect(result.current.refreshing).toBe(false));
  });

  it("drops the previous model when the new configuration has none", async () => {
    useModelHandler((config) =>
      config.forma === "rectangular"
        ? HttpResponse.json(modelFixture())
        : HttpResponse.json(errorBody("MODEL_NOT_AVAILABLE", "No hay un modelo 3D."), {
            status: 404,
          }),
    );
    const { result, rerender } = renderHook(
      ({ config }) => useModelPreview(PRODUCT, config, { delayMs: 0 }),
      { initialProps: { config: CONFIG_A as Record<string, string> } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ config: CONFIG_B });
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current.model).toBeNull();
  });

  it("aborts the request in flight when it unmounts", async () => {
    const recorder = useModelHandler(
      () => new Promise<Response>(() => undefined), // never answers
    );
    const { unmount } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0 }));
    await waitFor(() => expect(recorder.bodies).toHaveLength(1));
    unmount();
    await waitFor(() => expect(recorder.signals[0]?.aborted).toBe(true));
  });

  it("does not request anything when it unmounts during the debounce", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(modelFixture()));
    const { unmount } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 80 }));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(recorder.bodies).toHaveLength(0);
  });
});

describe("renewal of the presigned URLs", () => {
  it("computes the delay as 80 % of the remaining lifetime, with a floor and no past dates", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(renewDelay("2026-12-08T10:15:00Z", now)).toBe(720_000);
    expect(renewDelay("2026-12-08T10:00:02Z", now)).toBe(5_000);
    expect(renewDelay("2026-12-08T09:59:00Z", now)).toBeNull();
    expect(renewDelay("not a date", now)).toBeNull();
  });

  it("uses the server clock when the client clock is ahead of the expiry", () => {
    const server = Date.parse("2026-12-08T10:00:00Z");
    const expires = "2026-12-08T10:15:00Z";
    const received = server + 20 * 60_000; // client 20 min ahead
    const clock = { serverNow: server, receivedAt: received };
    expect(renewDelay(expires, received, 5_000)).toBeNull();
    expect(renewDelay(expires, received, 5_000, clock)).toBe(720_000);
    // Time elapsed since the response counts: 3 min later 12 min remain.
    expect(renewDelay(expires, received + 180_000, 5_000, clock)).toBe(576_000);
    // Less than 5 s left on the client clock also falls back to the server clock.
    expect(
      renewDelay(expires, Date.parse("2026-12-08T10:14:57Z"), 5_000, {
        serverNow: server,
        receivedAt: Date.parse("2026-12-08T10:14:57Z"),
      }),
    ).toBe(720_000);
    // With a correct client clock the server clock is not consulted.
    expect(
      renewDelay(expires, server, 5_000, { serverNow: server + 600_000, receivedAt: server }),
    ).toBe(720_000);
  });

  // Real timers: the page lifetime is shortened (600 ms) and the minimum delay removed, so the
  // renewal fires at 80 % (480 ms).
  const SHORT = { delayMs: 0, minRenewDelayMs: 0 };
  const shortLived = (extra: Partial<ProductModel> = {}) =>
    modelFixture({ expires_at: new Date(Date.now() + 600).toISOString(), ...extra });

  it("requests a new URL at 80 % of the lifetime without remounting the viewer", async () => {
    const recorder = useModelHandler((_config, call) =>
      HttpResponse.json(
        shortLived({ glb_url: `https://bucket.test/catalog/v1/mesa/a.glb?sig=${call}` }),
      ),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(recorder.bodies).toHaveLength(1); // not before 80 %
    await waitFor(() => expect(recorder.bodies).toHaveLength(2));
    expect(recorder.bodies[1]).toEqual({ configuration: CONFIG_A });
    // Same object, new signature: the viewer keeps its URL and does not reload.
    expect(result.current.model?.glb_url).toContain("sig=1");
    expect(result.current.status).toBe("ready");
  });

  it("swaps the URL when the renewal points to another file (new catalog version)", async () => {
    const recorder = useModelHandler((_config, call) =>
      HttpResponse.json(
        shortLived({ glb_url: `https://bucket.test/catalog/v${call}/mesa/a.glb?sig=1` }),
      ),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await waitFor(() => expect(recorder.bodies.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(result.current.model?.glb_url).toContain("/catalog/v2/"));
  });

  it("keeps the model on screen when a renewal fails", async () => {
    const recorder = useModelHandler((_config, call) =>
      call === 1 ? HttpResponse.json(shortLived()) : serviceDown(),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await waitFor(() => expect(recorder.bodies.length).toBeGreaterThanOrEqual(2));
    expect(result.current.status).toBe("ready");
    expect(result.current.model).not.toBeNull();
  });

  // The client clock runs 60 s ahead of the server: `expires_at` looks expired on arrival.
  const skewedModel = () => {
    const serverNow = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    return {
      serverNow,
      model: modelFixture({ expires_at: new Date(serverNow + 700).toISOString() }),
    };
  };

  it("renews on the server clock when the client clock is ahead and the response has a Date header", async () => {
    const { serverNow, model } = skewedModel();
    const recorder = useModelHandler(() =>
      HttpResponse.json(model, { headers: { Date: new Date(serverNow).toUTCString() } }),
    );
    const { result, unmount } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await waitFor(() => expect(recorder.bodies.length).toBeGreaterThanOrEqual(2));
    unmount();
  });

  it("does not renew with an ahead client clock when there is no Date header", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(skewedModel().model));
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(recorder.bodies).toHaveLength(1);
  });

  it("stops renewing when it unmounts before the timer", async () => {
    const recorder = useModelHandler(() => HttpResponse.json(shortLived()));
    const { result, unmount } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, SHORT));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(recorder.bodies).toHaveLength(1);
  });

  it("renews once when the viewer reports a failure (expired link), and only once", async () => {
    const recorder = useModelHandler((_config, call) =>
      HttpResponse.json(
        modelFixture({ glb_url: `https://bucket.test/catalog/v1/mesa/a.glb?sig=${call}` }),
      ),
    );
    const { result } = renderHook(() => useModelPreview(PRODUCT, CONFIG_A, { delayMs: 0 }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.reportViewerError());
    await waitFor(() => expect(result.current.model?.glb_url).toContain("sig=2"));
    expect(recorder.bodies).toHaveLength(2);
    act(() => result.current.reportViewerError());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(recorder.bodies).toHaveLength(2);
  });
});
