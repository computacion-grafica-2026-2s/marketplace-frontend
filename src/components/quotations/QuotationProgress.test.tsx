import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getQuotationStatus } from "@/lib/api/quotations";
import type { QuotationStatusValue } from "@/lib/api/types";
import { GENERIC_FAILURE_MESSAGE, friendlyFailureMessage } from "@/lib/quotations/failure";
import { QUOTATION_ID, statusFixture } from "@/test/quotation-mock";
import { QuotationProgress } from "./QuotationProgress";
vi.mock("@/lib/api/quotations", () => ({ getQuotationStatus: vi.fn() }));
const mockStatus = vi.mocked(getQuotationStatus);
beforeEach(() => {
  mockStatus.mockReset();
});
afterEach(() => vi.useRealTimers());
function networkFailure() {
  return new ApiError({ status: 0, code: "NETWORK_ERROR", message: "Network error." });
}
const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function showStatus(status: QuotationStatusValue, failureReason: string | null = null) {
  mockStatus.mockResolvedValue(statusFixture(status, { failure_reason: failureReason }));
  render(<QuotationProgress id={QUOTATION_ID} />);
  await screen.findByRole("heading", { name: "Tu cotización" });
  return () => screen.findByRole("list", { name: "Progreso de la cotización" }, { timeout: 2000 });
}
describe("step indicator for in-progress statuses", () => {
  const cases: [QuotationStatusValue, string][] = [
    ["PENDING", "Solicitud recibida"],
    ["CALCULATING", "Calculando precio y entrega"],
    ["GENERATING_CAD", "Generando plano CAD"],
    ["GENERATING_PDF", "Generando PDF de la cotización"],
    ["SENDING_EMAIL", "Enviando correo"],
  ];
  it.each(cases)("%s marks %s as the current step", async (status, label) => {
    const steps = await (await showStatus(status))();
    const items = within(steps).getAllByRole("listitem");
    expect(items).toHaveLength(6);
    const current = items.filter((item) => item.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent(label);
    expect(current[0]).toHaveTextContent("(en curso)");
    // The steps before are completed and the ones after are not started.
    const index = items.indexOf(current[0] as HTMLElement);
    items.slice(0, index).forEach((item) => expect(item).toHaveTextContent("(completado)"));
    items.slice(index + 1).forEach((item) => expect(item).toHaveTextContent("(pendiente)"));
    expect(screen.getByRole("link", { name: "Ver detalle de la cotización" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}`,
    );
  });
  it("announces the status in a polite live region", async () => {
    await (
      await showStatus("GENERATING_CAD")
    )();
    const live = document.querySelector("[aria-live='polite']");
    expect(live).toHaveTextContent("Estado de la cotización: Generando plano CAD");
  });
});
describe("final states", () => {
  it("SENT says the quotation was emailed and links to the detail", async () => {
    const steps = await (await showStatus("SENT"))();
    expect(screen.getByText("La cotización se envió a tu correo")).toBeInTheDocument();
    within(steps)
      .getAllByRole("listitem")
      .forEach((item) => expect(item).toHaveTextContent("(completado)"));
    expect(screen.getByRole("link", { name: "Ver detalle de la cotización" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}`,
    );
  });
  it("ACCEPTED shows the accepted state", async () => {
    await showStatus("ACCEPTED");
    expect(await screen.findByText("Esta cotización fue aceptada")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Progreso de la cotización" }),
    ).not.toBeInTheDocument();
  });
  it("EXPIRED shows the expired state", async () => {
    await showStatus("EXPIRED");
    expect(await screen.findByText("Esta cotización venció")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Progreso de la cotización" }),
    ).not.toBeInTheDocument();
  });
  it("REQUIRES_REVIEW says we are reviewing the request", async () => {
    await showStatus("REQUIRES_REVIEW", "ESTIMATE_UNAVAILABLE");
    expect(await screen.findByText("Estamos revisando tu solicitud")).toBeInTheDocument();
    expect(screen.getByText(/necesita una revisión manual/)).toBeInTheDocument();
    expect(screen.queryByText(/ESTIMATE_UNAVAILABLE/)).not.toBeInTheDocument();
  });
  it("REQUIRES_REVIEW without a reason still renders", async () => {
    await showStatus("REQUIRES_REVIEW");
    expect(await screen.findByText("Estamos revisando tu solicitud")).toBeInTheDocument();
  });
});
describe("FAILED with a stable failure code", () => {
  const codes = [
    "MATERIAL_PRICE_MISSING",
    "MODEL_NOT_FOUND",
    "CATALOG_DISABLED",
    "CATALOG_MISCONFIGURED",
    "CATALOG_ACCESS_DENIED",
    "INVALID_FORMULA",
    "INVALID_PRODUCT_STRUCTURE",
    "PLANNING_DATA_INVALID",
    "CURRENCY_MISMATCH",
    "DURATION_UNKNOWN",
    "CAD_MAPPING_INVALID",
    "ESTIMATE_UNAVAILABLE",
    "CALCULATION_FAILED",
    "CAD_GENERATION_FAILED",
  ];
  it.each(codes)("%s gets a friendly sentence and never the raw code", async (code) => {
    await showStatus("FAILED", code);
    expect(await screen.findByText("No pudimos preparar tu cotización")).toBeInTheDocument();
    const sentence = friendlyFailureMessage(code);
    expect(sentence).not.toBe(GENERIC_FAILURE_MESSAGE);
    expect(sentence).not.toContain(code);
    expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByText(code)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent(code);
    // The reference is the quotation id, which support can look up.
    expect(screen.getByText(QUOTATION_ID)).toBeInTheDocument();
  });
  it("CAD_<category> codes share one CAD sentence", async () => {
    await showStatus("FAILED", "CAD_TIMEOUT");
    expect(await screen.findByText(/plano técnico/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("CAD_TIMEOUT");
  });
  it("an unknown code falls back to the generic sentence", async () => {
    await showStatus("FAILED", "SOMETHING_NEW_AND_STRANGE");
    expect(await screen.findByText(GENERIC_FAILURE_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("SOMETHING_NEW_AND_STRANGE");
  });
  it("a missing code falls back to the generic sentence", async () => {
    await showStatus("FAILED", null);
    expect(await screen.findByText(GENERIC_FAILURE_MESSAGE)).toBeInTheDocument();
  });
  it("MODEL_NOT_FOUND tells the customer to request another configuration", () => {
    expect(friendlyFailureMessage("MODEL_NOT_FOUND")).toBe(
      "Este producto aún no tiene un modelo 3D para la configuración elegida. Pide una nueva cotización con otra configuración.",
    );
  });
  it("does not treat prototype property names as known codes", () => {
    expect(friendlyFailureMessage("toString")).toBe(GENERIC_FAILURE_MESSAGE);
    expect(friendlyFailureMessage("__proto__")).toBe(GENERIC_FAILURE_MESSAGE);
  });
});
describe("polling through the page (fake timers)", () => {
  it("polls every 3 s while in progress, follows the status and stops at a terminal one", async () => {
    vi.useFakeTimers();
    mockStatus
      .mockResolvedValueOnce(statusFixture("PENDING"))
      .mockResolvedValueOnce(statusFixture("CALCULATING"))
      .mockResolvedValueOnce(statusFixture("GENERATING_CAD"))
      .mockResolvedValue(statusFixture("SENT"));
    render(<QuotationProgress id={QUOTATION_ID} />);
    await flush();
    expect(mockStatus).toHaveBeenCalledTimes(1);
    expect(mockStatus.mock.calls[0]?.[0]).toBe(QUOTATION_ID);
    await advance(2999);
    expect(mockStatus).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Paso actual: Calculando precio y entrega/)).toBeInTheDocument();
    await advance(3000);
    expect(screen.getByText(/Paso actual: Generando plano CAD/)).toBeInTheDocument();
    await advance(3000);
    expect(mockStatus).toHaveBeenCalledTimes(4);
    expect(screen.getByText("La cotización se envió a tu correo")).toBeInTheDocument();
    await advance(60_000);
    expect(mockStatus).toHaveBeenCalledTimes(4);
  });
  it("stops polling on unmount", async () => {
    vi.useFakeTimers();
    mockStatus.mockResolvedValue(statusFixture("CALCULATING"));
    const view = render(<QuotationProgress id={QUOTATION_ID} />);
    await flush();
    expect(mockStatus).toHaveBeenCalledTimes(1);
    view.unmount();
    await advance(60_000);
    expect(mockStatus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("passes an AbortSignal that is aborted on unmount", async () => {
    vi.useFakeTimers();
    mockStatus.mockResolvedValue(statusFixture("CALCULATING"));
    const view = render(<QuotationProgress id={QUOTATION_ID} />);
    await flush();
    const signal = mockStatus.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    view.unmount();
    expect(signal?.aborted).toBe(true);
  });
  it("shows a visible message after three failures in a row, keeps trying, and clears it on success", async () => {
    vi.useFakeTimers();
    mockStatus
      .mockRejectedValueOnce(networkFailure())
      .mockRejectedValueOnce(networkFailure())
      .mockRejectedValueOnce(networkFailure())
      .mockResolvedValue(statusFixture("CALCULATING"));
    render(<QuotationProgress id={QUOTATION_ID} />);
    await flush();
    await advance(3000);
    expect(
      screen.queryByText("Tenemos problemas para consultar el estado"),
    ).not.toBeInTheDocument();
    await advance(6000);
    expect(mockStatus).toHaveBeenCalledTimes(3);
    expect(screen.getByText("Tenemos problemas para consultar el estado")).toBeInTheDocument();
    await advance(10_000);
    expect(mockStatus).toHaveBeenCalledTimes(4);
    expect(
      screen.queryByText("Tenemos problemas para consultar el estado"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Paso actual/)).toBeInTheDocument();
  });
  it("a 404 stops polling and shows not found", async () => {
    vi.useFakeTimers();
    mockStatus.mockImplementation(() =>
      Promise.reject(
        new ApiError({ status: 404, code: "NOT_FOUND", message: "Resource not found." }),
      ),
    );
    render(<QuotationProgress id={QUOTATION_ID} />);
    await flush();
    expect(screen.getByText("Cotización no encontrada")).toBeInTheDocument();
    await advance(60_000);
    expect(mockStatus).toHaveBeenCalledTimes(1);
  });
});
