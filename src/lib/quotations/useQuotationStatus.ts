"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { isApiError } from "@/lib/api/errors";
import { getQuotationStatus } from "@/lib/api/quotations";
import type { QuotationStatus } from "@/lib/api/types";
import { startPolling, TROUBLE_AFTER_FAILURES } from "./poller";
import { isTerminalStatus } from "./status";
export interface QuotationStatusState {
  /** Last status received, null until the first response. */
  status: QuotationStatus | null;
  /** True after repeated failures. Polling continues in the background. */
  trouble: boolean;
  /** The quotation does not exist or is not the user's. Polling has stopped. */
  notFound: boolean;
  /** Last request error, cleared by the next success. */
  error: unknown;
}
/** Polls GET /quotations/{id}/status until a terminal status. See `poller.ts` for the schedule. */
export function useQuotationStatus(id: string): QuotationStatusState {
  const [state, setState] = useState<QuotationStatusState>({
    status: null,
    trouble: false,
    notFound: false,
    error: null,
  });
  const onData = useEffectEvent((status: QuotationStatus) =>
    setState({ status, trouble: false, notFound: false, error: null }),
  );
  const onError = useEffectEvent((error: unknown, info: { failures: number; fatal: boolean }) =>
    setState((previous) => ({
      ...previous,
      error,
      notFound: info.fatal,
      trouble: info.fatal || info.failures >= TROUBLE_AFTER_FAILURES,
    })),
  );
  useEffect(
    () =>
      startPolling<QuotationStatus>({
        fetch: (signal) => getQuotationStatus(id, signal),
        keyOf: (value) => value.status,
        isTerminal: (value) => isTerminalStatus(value.status),
        onData,
        onError,
        isFatal: (error) => isApiError(error) && error.status === 404,
        retryAfterSeconds: (error) => (isApiError(error) ? error.retryAfterSeconds : undefined),
      }),
    [id],
  );
  return state;
}
