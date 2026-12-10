import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDateOnly } from "@/lib/datetime";
import { server } from "@/test/api-mock";
import {
  QUOTATION_ID,
  definitionsFixture,
  quotationHandlers,
  quotationFixture,
} from "@/test/quotation-mock";
import { QuotationDetail } from "./QuotationDetail";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => vi.useRealTimers());
async function renderDetail(
  overrides: Parameters<typeof quotationFixture>[0] = {},
  definitions: Parameters<typeof quotationHandlers>[0]["definitions"] = definitionsFixture,
) {
  const { handlers } = quotationHandlers({ quotation: quotationFixture(overrides), definitions });
  server.use(...handlers);
  render(<QuotationDetail id={QUOTATION_ID} />);
  return screen.findByRole("heading", { name: "Interior study" });
}
function card(title: string) {
  return screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
}
describe("a calculated quotation", () => {
  it("shows product, configuration with display names, price, breakdown and durations", async () => {
    await renderDetail();
    expect(screen.getByText("Enviada")).toBeInTheDocument();
    const config = card("Configuración");
    expect(within(config).getByText("Table width")).toBeInTheDocument();
    expect(within(config).getByText("1,200 mm")).toBeInTheDocument();
    expect(within(config).getByText("Wood finish")).toBeInTheDocument();
    expect(within(config).getByText("Oak")).toBeInTheDocument();
    expect(within(config).getByText("Drawer")).toBeInTheDocument();
    expect(within(config).getByText("No")).toBeInTheDocument();
    // Definitions give the order: table width (10), wood finish (20), drawer (30).
    const labels = within(config)
      .getAllByRole("term")
      .map((t) => t.textContent);
    expect(labels).toEqual(["Table width", "Wood finish", "Drawer"]);
    expect(screen.getByText("Precio total:").closest("p")).toHaveTextContent("248.60 USD");
    const rows = within(screen.getByRole("table", { name: "Desglose del precio" })).getAllByRole(
      "row",
    );
    // Header plus the eight lines as returned, zero lines included.
    expect(rows).toHaveLength(9);
    expect(rows[1]).toHaveTextContent("Materiales43.60 USD");
    expect(rows[6]).toHaveTextContent("Costos indirectos0.00 USD");
    expect(rows[8]).toHaveTextContent("Impuestos0.00 USD");
    const stages = card("Estimación de entrega");
    expect(within(stages).getByText("Abastecimiento").nextSibling).toHaveTextContent(
      "0 días hábiles",
    );
    expect(within(stages).getByText("Fabricación").nextSibling).toHaveTextContent("5 días hábiles");
    expect(within(stages).getByText("Ensamble").nextSibling).toHaveTextContent("1 día hábil");
    expect(within(stages).getByText("Empaque").nextSibling).toHaveTextContent("1 día hábil");
    expect(within(stages).getByText("Transporte").nextSibling).toHaveTextContent("3 días hábiles");
    expect(within(stages).getByText("Total").nextSibling).toHaveTextContent("10 días hábiles");
    expect(within(stages).getByText("9 de diciembre de 2026")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ver tu pedido" })).not.toBeInTheDocument();
  });
  it("shows the disclaimer text exactly as the API sent it", async () => {
    const text = "Custom disclaimer from the API (not the default one). Dates may move.";
    await renderDetail({ estimate_disclaimer: text });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(
      screen.queryByText(/La fecha de entrega es una estimación en días hábiles/),
    ).not.toBeInTheDocument();
  });
  it("shows the known English estimate notice in Spanish", async () => {
    await renderDetail();
    expect(
      screen.getByText(/La fecha de entrega es una estimación en días hábiles/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Planning estimate/)).not.toBeInTheDocument();
  });
  it("falls back to raw parameter names and values when definitions cannot be loaded", async () => {
    await renderDetail({}, null);
    const config = card("Configuración");
    const labels = within(config)
      .getAllByRole("term")
      .map((t) => t.textContent);
    // No definitions: sorted by name, raw values.
    expect(labels).toEqual(["has_drawer", "table_width", "wood_finish"]);
    expect(within(config).getByText("1200")).toBeInTheDocument();
    expect(within(config).getByText("oak")).toBeInTheDocument();
    expect(within(config).getByText("No")).toBeInTheDocument();
  });
  it("links to the order when order_id is present", async () => {
    await renderDetail({ order_id: "9d0f8a3c-1111-4222-8333-444455556666", status: "ACCEPTED" });
    expect(screen.getByRole("link", { name: "Ver tu pedido" })).toHaveAttribute(
      "href",
      "/orders/9d0f8a3c-1111-4222-8333-444455556666",
    );
    expect(screen.getByText("Aceptada", { selector: ".badge" })).toBeInTheDocument();
  });
});
describe("numbers are displayed as returned and never recomputed", () => {
  it("shows values that would reveal floating point arithmetic or Number() conversion", async () => {
    await renderDetail({
      // 0.1 + 0.2 is 0.30000000000000004 in floating point, and the amount below does not even fit
      // in a double. The lines do not add up to the total on purpose: the UI must not sum them.
      total_price: { amount: "0.30", currency: "USD" },
      price_breakdown: [
        { label: "Materials", amount: "0.10" },
        { label: "Manufacturing", amount: "0.20" },
        { label: "Margin", amount: "9007199254740993.10" },
        { label: "Tax", amount: "1234567890123456789.12345" },
      ],
      stage_durations: {
        procurement: "0.1",
        fabrication: "0.2",
        assembly: "1",
        packaging: "1",
        transportation: "3",
        // Not the sum of the stages. Shown as is.
        total: "0.30000000000000004",
      },
      estimated_delivery_date: "2026-01-01",
    });
    expect(screen.getByText("Precio total:").closest("p")).toHaveTextContent("0.30 USD");
    const table = screen.getByRole("table", { name: "Desglose del precio" });
    expect(within(table).getByText("9,007,199,254,740,993.10 USD")).toBeInTheDocument();
    expect(within(table).getByText("1,234,567,890,123,456,789.12345 USD")).toBeInTheDocument();
    expect(within(table).getByText("0.10 USD")).toBeInTheDocument();
    expect(within(table).getByText("0.20 USD")).toBeInTheDocument();
    const stages = card("Estimación de entrega");
    expect(within(stages).getByText("Abastecimiento").nextSibling).toHaveTextContent(
      "0.1 días hábiles",
    );
    expect(within(stages).getByText("Total").nextSibling).toHaveTextContent(
      "0.30000000000000004 días hábiles",
    );
    // The date is the API's date, not shifted by the time zone of the browser.
    expect(within(stages).getByText("1 de enero de 2026")).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });
  it("formats a plain date without changing the day, whatever the time zone", () => {
    expect(formatDateOnly("2026-01-01")).toBe("1 de enero de 2026");
    expect(formatDateOnly("2026-12-31")).toBe("31 de diciembre de 2026");
    expect(formatDateOnly("not a date", "en-US")).toBe("not a date");
  });
});
describe("estimate unavailable", () => {
  it("says so, shows no date and still shows the disclaimer", async () => {
    await renderDetail({
      status: "REQUIRES_REVIEW",
      estimate_status: "UNAVAILABLE",
      estimated_delivery_date: null,
      stage_durations: null,
      total_price: null,
      price_breakdown: [],
    });
    const estimate = card("Estimación de entrega");
    expect(within(estimate).getByText("Estimación no disponible")).toBeInTheDocument();
    expect(within(estimate).queryByText(/Entrega estimada/)).not.toBeInTheDocument();
    expect(within(estimate).queryByLabelText("Días hábiles por etapa")).not.toBeInTheDocument();
    expect(
      within(estimate).getByText(/La fecha de entrega es una estimación en días hábiles/),
    ).toBeInTheDocument();
    expect(screen.getByText("El precio aún no está disponible.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Estamos revisando tu solicitud")).toBeInTheDocument();
  });
  it("says the estimate is not ready while it is pending", async () => {
    await renderDetail({
      status: "CALCULATING",
      estimate_status: "PENDING",
      estimated_delivery_date: null,
      stage_durations: null,
      total_price: null,
      price_breakdown: [],
    });
    expect(screen.getByText("La estimación aún no está lista.")).toBeInTheDocument();
    expect(screen.queryByText("Estimación no disponible")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver el progreso" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}/progress`,
    );
  });
});
describe("expiration", () => {
  it("shows the expiry with its time zone and a countdown for a valid quotation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T04:08:24.667895Z"));
    await renderDetail();
    const validity = card("Vigencia");
    expect(within(validity).getByText("Vence el")).toBeInTheDocument();
    // Date, time and a zone name such as UTC, GMT+1 or EST.
    expect(
      within(validity).getByText(/\d+ de diciembre de 2026(,| a las) \d+:\d{2}\s?[A-Z+\-0-9:]+/),
    ).toBeInTheDocument();
    expect(within(validity).getByText("Vence en 7 días 0 horas")).toBeInTheDocument();
    expect(within(validity).queryByText("Vencida")).not.toBeInTheDocument();
  });
  it("shows the Expired badge for an EXPIRED quotation", async () => {
    await renderDetail({ status: "EXPIRED" });
    const validity = card("Vigencia");
    expect(within(validity).getByText("Venció el")).toBeInTheDocument();
    expect(within(validity).getByText("Vencida")).toBeInTheDocument();
    expect(within(validity).queryByText(/Vence en/)).not.toBeInTheDocument();
    expect(screen.getByText("Vencida", { selector: ".detail-header .badge" })).toBeInTheDocument();
  });
  it("shows the Expired badge when the expiry time has passed on the browser clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T04:08:24.667895Z"));
    await renderDetail({ status: "SENT" });
    const validity = card("Vigencia");
    expect(within(validity).getByText("Vencida")).toBeInTheDocument();
    expect(within(validity).queryByText(/Vence en/)).not.toBeInTheDocument();
  });
  it("shows the countdown in smaller units close to the expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T01:00:00Z"));
    await renderDetail();
    expect(within(card("Vigencia")).getByText("Vence en 3 horas 8 minutos")).toBeInTheDocument();
  });
  it("does not show a countdown or an expired badge for an accepted quotation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T00:00:00Z"));
    await renderDetail({ status: "ACCEPTED" });
    const validity = card("Vigencia");
    expect(within(validity).queryByText("Vencida")).not.toBeInTheDocument();
    expect(within(validity).getByText("Aceptada")).toBeInTheDocument();
  });
});
describe("load errors", () => {
  it("shows not found for an unknown quotation", async () => {
    const { handlers } = quotationHandlers({});
    server.use(...handlers);
    render(<QuotationDetail id="00000000-0000-4000-8000-000000000000" />);
    expect(await screen.findByText("Cotización no encontrada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mis cotizaciones" })).toHaveAttribute(
      "href",
      "/quotations",
    );
  });
});
