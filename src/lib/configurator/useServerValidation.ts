"use client";
import { useCallback, useEffect, useState } from "react";
import { validateConfiguration } from "@/lib/api/catalog";
import type { ConfigurationValidation } from "@/lib/api/types";
import type { Configuration } from "./model";
export const DEFAULT_VALIDATION_DELAY_MS = 400;
export type ServerValidation =
  | { status: "checking" }
  | { status: "error"; error: unknown; retry: () => void }
  | { status: "done"; result: ConfigurationValidation };
interface Outcome {
  key: string;
  result?: ConfigurationValidation;
  error?: unknown;
}
/**
 * Debounced POST /products/{id}/validate-configuration. The result belongs to the exact
 * configuration it was requested for: while the configuration changes the status is "checking",
 * so a stale "valid" never enables the submit button. Older requests are aborted.
 */
export function useServerValidation(
  productId: string,
  configuration: Configuration,
  delayMs: number = DEFAULT_VALIDATION_DELAY_MS,
): ServerValidation {
  const key = JSON.stringify(configuration);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const requestId = `${productId}:${key}#${attempt}`;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      validateConfiguration(productId, JSON.parse(key) as Configuration, controller.signal).then(
        (result) => {
          if (!controller.signal.aborted) setOutcome({ key: requestId, result });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setOutcome({ key: requestId, error });
        },
      );
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [productId, key, requestId, delayMs]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (!outcome || outcome.key !== requestId) return { status: "checking" };
  if (outcome.result) return { status: "done", result: outcome.result };
  return { status: "error", error: outcome.error, retry };
}
