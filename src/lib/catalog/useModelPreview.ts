"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchProductModel, type ServerClock } from "@/lib/api/catalog";
import { isApiError } from "@/lib/api/errors";
import type { ProductModel } from "@/lib/api/types";
import type { Configuration } from "@/lib/configurator/model";
import { DEFAULT_VALIDATION_DELAY_MS } from "@/lib/configurator/useServerValidation";

/** Same debounce as the server validation of the configurator. */
export const DEFAULT_MODEL_DELAY_MS = DEFAULT_VALIDATION_DELAY_MS;
/** The URL is renewed after this share of its remaining lifetime has passed. */
export const RENEW_FRACTION = 0.8;
/** Never schedule a renewal sooner than this, so a short TTL cannot cause a request storm. */
export const MIN_RENEW_DELAY_MS = 5_000;
const MAX_TIMER_MS = 2_147_000_000;

export type ModelPreviewStatus = "idle" | "loading" | "ready" | "unavailable" | "error";

export interface ModelPreview {
  /**
   * "ready": `model` can be shown (also while a newer one is being requested, see `refreshing`).
   * "unavailable": the product has no 3D model for this configuration (not an error).
   * "error": the model service failed. `retry` asks again.
   */
  status: ModelPreviewStatus;
  /** The last valid model. It stays in place while another configuration is being checked. */
  model: ProductModel | null;
  /** A request for a newer configuration is pending and `model` is the previous one. */
  refreshing: boolean;
  error: unknown;
  retry: () => void;
  /** Call when the viewer failed to load `model`. Renews the URLs once per model (expired link). */
  reportViewerError: () => void;
}

interface Base {
  productId: string;
  /** Request identity: product, configuration and retry counter. */
  key: string;
  configKey: string;
}
type Outcome =
  | (Base & {
      kind: "model";
      /** What the viewer shows. Kept on a silent renewal so the viewer is not remounted. */
      model: ProductModel;
      /** The newest answer. It drives the renewal timer. */
      latest: ProductModel;
      viewerRetried: boolean;
      /** Server clock reading of `latest`, when the response had a `Date` header. */
      clock: ServerClock | null;
    })
  | (Base & { kind: "unavailable" })
  | (Base & { kind: "error"; error: unknown });

/** 404 means "no 3D view" (MODEL_NOT_AVAILABLE). Failures that can pass are errors with a retry. */
function isRecoverable(error: unknown): boolean {
  if (!isApiError(error)) return true;
  return error.status === 0 || error.status === 429 || error.status >= 500;
}

/** Milliseconds until the renewal, or null when there is no valid, future expiry. */
export function renewDelay(
  expiresAt: string,
  now: number,
  minDelayMs: number = MIN_RENEW_DELAY_MS,
  clock: ServerClock | null = null,
): number | null {
  const expires = Date.parse(expiresAt);
  if (Number.isNaN(expires)) return null;
  let remaining = expires - now;
  // A client clock that runs ahead makes a fresh link look expired (or about to). Measure the
  // lifetime on the server clock instead, moved forward by the time since the response arrived.
  if (remaining < MIN_RENEW_DELAY_MS && clock) {
    remaining = expires - (clock.serverNow + (now - clock.receivedAt));
  }
  if (remaining <= 0) return null;
  return Math.min(Math.max(remaining * RENEW_FRACTION, minDelayMs), MAX_TIMER_MS);
}

function sameObject(a: string, b: string): boolean {
  try {
    const first = new URL(a);
    const second = new URL(b);
    return first.origin + first.pathname === second.origin + second.pathname;
  } catch {
    return a === b;
  }
}

/**
 * Asks `POST /products/{id}/model` for the model of a valid configuration.
 *
 * - `configuration` is `null` while the configuration is not known to be valid. Nothing is
 *   requested and the last answer stays on screen.
 * - Requests are debounced by `delayMs`. A stale request is aborted when the configuration
 *   changes and when the component unmounts.
 * - The last valid model is kept while the next one is being requested.
 * - The presigned URLs are renewed silently after 80 % of their lifetime, using `expires_at`.
 *   A renewal for the same object keeps the displayed URL, so the viewer does not reload.
 */
export function useModelPreview(
  productId: string,
  configuration: Configuration | null,
  options: {
    delayMs?: number;
    enabled?: boolean;
    minRenewDelayMs?: number;
    /** The configuration is being checked by the server, so the model shown may be out of date. */
    validating?: boolean;
  } = {},
): ModelPreview {
  const delayMs = options.delayMs ?? DEFAULT_MODEL_DELAY_MS;
  const enabled = options.enabled ?? true;
  const minRenewDelayMs = options.minRenewDelayMs ?? MIN_RENEW_DELAY_MS;
  const validating = options.validating ?? false;
  const configKey = enabled && configuration ? JSON.stringify(configuration) : null;
  const [attempt, setAttempt] = useState(0);
  const [renewFailures, setRenewFailures] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const requestKey = `${productId}:${configKey}#${attempt}`;

  useEffect(() => {
    if (configKey === null) return;
    const controller = new AbortController();
    const base = { productId, key: requestKey, configKey };
    const timer = setTimeout(() => {
      fetchProductModel(productId, JSON.parse(configKey) as Configuration, controller.signal).then(
        ({ model, clock }) => {
          if (controller.signal.aborted) return;
          setOutcome({ ...base, kind: "model", model, latest: model, viewerRetried: false, clock });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setOutcome(
            isRecoverable(error)
              ? { ...base, kind: "error", error }
              : { ...base, kind: "unavailable" },
          );
        },
      );
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [productId, configKey, requestKey, delayMs]);

  const current = outcome && outcome.productId === productId ? outcome : null;
  const shown = current?.kind === "model" ? current : null;

  // Silent renewal of the presigned URLs before they expire.
  useEffect(() => {
    if (!shown) return;
    const delay = renewDelay(shown.latest.expires_at, Date.now(), minRenewDelayMs, shown.clock);
    if (delay === null) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchProductModel(
        shown.productId,
        JSON.parse(shown.configKey) as Configuration,
        controller.signal,
      ).then(
        ({ model: fresh, clock }) => {
          if (controller.signal.aborted) return;
          setOutcome((now) => {
            if (now !== shown) return now;
            const sameFile = sameObject(now.model.glb_url, fresh.glb_url);
            return { ...now, latest: fresh, clock, model: sameFile ? now.model : fresh };
          });
        },
        () => {
          // Keep what is on screen. Try again while the link is still valid.
          if (!controller.signal.aborted) setRenewFailures((count) => count + 1);
        },
      );
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [shown, renewFailures, minRenewDelayMs]);

  const viewerAbort = useRef<AbortController | null>(null);
  useEffect(() => () => viewerAbort.current?.abort(), []);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  const reportViewerError = useCallback(() => {
    const target = shownRef.current;
    if (!target || target.viewerRetried) return;
    viewerAbort.current?.abort();
    const controller = new AbortController();
    viewerAbort.current = controller;
    setOutcome((now) => (now === target ? { ...now, viewerRetried: true } : now));
    fetchProductModel(
      target.productId,
      JSON.parse(target.configKey) as Configuration,
      controller.signal,
    ).then(
      ({ model: fresh, clock }) => {
        if (controller.signal.aborted) return;
        setOutcome((now) =>
          now && now.kind === "model" && now.key === target.key
            ? { ...now, latest: fresh, clock, model: fresh, viewerRetried: true }
            : now,
        );
      },
      () => {
        // The viewer keeps showing its own error message and the poster.
      },
    );
  }, []);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  const pending = configKey !== null && current?.key !== requestKey;
  const base = { retry, reportViewerError };
  if (shown) {
    // The model on screen is the previous one while a newer one is requested or being validated.
    const refreshing = pending || validating;
    return { ...base, status: "ready", model: shown.model, refreshing, error: null };
  }
  if (pending) {
    return { ...base, status: "loading", model: null, refreshing: false, error: null };
  }
  if (current?.kind === "error") {
    return { ...base, status: "error", model: null, refreshing: false, error: current.error };
  }
  if (current?.kind === "unavailable") {
    return { ...base, status: "unavailable", model: null, refreshing: false, error: null };
  }
  return { ...base, status: "idle", model: null, refreshing: false, error: null };
}
