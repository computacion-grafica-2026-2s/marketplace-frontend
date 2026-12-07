import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { API, errorBody, server } from "@/test/api-mock";
import { page, quotationFixture, quotationHandlers } from "@/test/quotation-mock";
import type { QuotationStatusValue } from "@/lib/api/types";
import { QuotationHistory } from "./QuotationHistory";
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function item(n: number, status: QuotationStatusValue = "SENT", name = `Product ${n}`) {
  return quotationFixture({
    id: ID(n),
    status,
    product: { ...quotationFixture().product!, name },
    // Newer quotations first, as the API returns them.
    created_at: `2026-11-${String(30 - n).padStart(2, "0")}T10:00:00Z`,
  });
}
describe("history list", () => {
  it("lists quotations in the order of the API with status badges, prices and detail links", async () => {
    const statuses: QuotationStatusValue[] = [
      "PENDING",
      "CALCULATING",
      "GENERATING_CAD",
      "GENERATING_PDF",
      "SENDING_EMAIL",
      "SENT",
      "ACCEPTED",
      "EXPIRED",
      "FAILED",
      "REQUIRES_REVIEW",
    ];
    const items = statuses.map((status, index) => item(index + 1, status));
    items[0] = { ...items[0]!, total_price: null };
    const { handlers, requests } = quotationHandlers({ pages: { 1: page(items) } });
    server.use(...handlers);
    render(<QuotationHistory />);
    const list = await screen.findByRole("list", { name: "Cotizaciones" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(10);
    // Same order as returned (newest first).
    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(
      items.map((_, index) => `Product ${index + 1}`),
    );
    const labels = [
      "Pendiente",
      "Calculando",
      "Generando plano CAD",
      "Generando PDF",
      "Enviando correo",
      "Enviada",
      "Aceptada",
      "Vencida",
      "Fallida",
      "En revisión",
    ];
    rows.forEach((row, index) => {
      expect(within(row).getByText(labels[index]!, { selector: ".badge" })).toBeInTheDocument();
      expect(within(row).getByRole("link")).toHaveAttribute("href", `/quotations/${ID(index + 1)}`);
    });
    // A quotation without a price shows no price. The others show it as returned.
    expect(within(rows[0]!).queryByText(/USD/)).not.toBeInTheDocument();
    expect(within(rows[1]!).getByText("248.60 USD")).toBeInTheDocument();
    expect(requests[0]).toBe("?page=1&page_size=10");
  });
  it("shows an empty state with a link to the products", async () => {
    server.use(...quotationHandlers({ pages: { 1: page([]) } }).handlers);
    render(<QuotationHistory />);
    expect(await screen.findByText("Aún no has pedido ninguna cotización.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver productos" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();
  });
  it("shows the API error and retries", async () => {
    let fail = true;
    server.use(
      http.get(`${API}/quotations`, () =>
        fail
          ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Unexpected error."), { status: 500 })
          : HttpResponse.json(page([item(1)])),
      ),
    );
    const user = userEvent.setup();
    render(<QuotationHistory />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Unexpected error.");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("link", { name: "Product 1" })).toBeInTheDocument();
  });
});
describe("pagination", () => {
  const pages = {
    1: page(
      Array.from({ length: 10 }, (_, i) => item(i + 1)),
      1,
      10,
      12,
    ),
    2: page([item(11), item(12)], 2, 10, 12),
  };
  it("requests the next and previous page and disables the buttons at the ends", async () => {
    const { handlers, requests } = quotationHandlers({ pages });
    server.use(...handlers);
    const user = userEvent.setup();
    render(<QuotationHistory />);
    await screen.findByRole("link", { name: "Product 1" });
    let nav = screen.getByRole("navigation", { name: "Paginación" });
    expect(within(nav).getByText("Página 1 (12 cotizaciones)")).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Anterior" })).toBeDisabled();
    await user.click(within(nav).getByRole("button", { name: "Siguiente" }));
    await screen.findByRole("link", { name: "Product 11" });
    expect(screen.queryByRole("link", { name: "Product 1" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    // The list is replaced while a page loads, so look the navigation up again.
    nav = screen.getByRole("navigation", { name: "Paginación" });
    expect(within(nav).getByText("Página 2 (12 cotizaciones)")).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Siguiente" })).toBeDisabled();
    expect(requests).toEqual(["?page=1&page_size=10", "?page=2&page_size=10"]);
    await user.click(within(nav).getByRole("button", { name: "Anterior" }));
    await screen.findByRole("link", { name: "Product 1" });
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2]).toBe("?page=1&page_size=10");
  });
  it("is reachable with the keyboard", async () => {
    server.use(...quotationHandlers({ pages }).handlers);
    const user = userEvent.setup();
    render(<QuotationHistory />);
    await screen.findByRole("link", { name: "Product 1" });
    const next = screen.getByRole("button", { name: "Siguiente" });
    next.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("link", { name: "Product 11" })).toBeInTheDocument();
  });
});
