import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API, server } from "@/test/api-mock";
import { ORDER_ID, failure, ok, orderFixture } from "@/test/order-mock";
import type { Reply } from "@/test/order-mock";
import { QUOTATION_ID, quotationFixture, quotationHandlers } from "@/test/quotation-mock";
import { QuotationDetail } from "./QuotationDetail";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));

beforeEach(() => {
  nav.push.mockReset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-26T04:08:24.667895Z"));
});
afterEach(() => vi.useRealTimers());

function setup(overrides: Parameters<typeof quotationFixture>[0] = {}, reply?: Reply) {
  const calls = { POST: 0 };
  const { handlers } = quotationHandlers({
    quotation: quotationFixture(overrides),
    definitions: [],
  });
  server.use(
    ...handlers,
    http.post(`${API}/quotations/:id/confirm`, async ({ params }) => {
      calls.POST++;
      expect(params.id).toBe(QUOTATION_ID);
      const answer = reply ?? ok(orderFixture());
      if (answer.kind === "network") return HttpResponse.error();
      return HttpResponse.json(answer.body as never, {
        status: answer.status,
        headers: answer.headers,
      });
    }),
  );
  render(<QuotationDetail id={QUOTATION_ID} />);
  return { calls, user: userEvent.setup() };
}

const openButton = () => screen.findByRole("button", { name: "Confirmar pedido" });

describe("confirm from the quotation page", () => {
  it("shows the button for a quotation that can be confirmed, without creating anything", async () => {
    const { calls } = setup();
    expect(await openButton()).toBeInTheDocument();
    expect(calls.POST).toBe(0);
  });

  it("asks for an explicit confirmation with price, term and validity before sending", async () => {
    const { calls, user } = setup();
    await user.click(await openButton());

    const step = screen.getByRole("heading", { name: "Confirma tu pedido" }).closest("section");
    expect(step).not.toBeNull();
    const panel = within(step as HTMLElement);
    expect(panel.getByText("Precio total").nextSibling).toHaveTextContent("248.60 USD");
    expect(panel.getByText("Plazo").nextSibling).toHaveTextContent("10 días hábiles");
    expect(panel.getByText("Plazo").nextSibling).toHaveTextContent("9 de diciembre de 2026");
    expect(panel.getByText("Vigencia").nextSibling).toHaveTextContent(/diciembre de 2026/);
    expect(calls.POST).toBe(0);

    await user.click(panel.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("heading", { name: "Confirma tu pedido" })).not.toBeInTheDocument();
    expect(await openButton()).toBeInTheDocument();
    expect(calls.POST).toBe(0);
  });

  it("creates the order once and goes to it", async () => {
    const { calls, user } = setup();
    await user.click(await openButton());
    const send = screen.getByRole("button", { name: "Sí, confirmar pedido" });
    await user.dblClick(send);

    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith(`/orders/${ORDER_ID}`));
    expect(calls.POST).toBe(1);
  });

  it.each([
    ["QUOTATION_EXPIRED", 410, "Esta cotización está vencida"],
    ["INVALID_STATUS", 409, "Esta cotización no se puede confirmar"],
    ["INSUFFICIENT_STOCK", 409, "No tenemos materiales suficientes en este momento"],
  ])("shows the final message for %s and offers no new attempt", async (code, status, title) => {
    const { user } = setup({}, failure(status, code));
    await user.click(await openButton());
    await user.click(screen.getByRole("button", { name: "Sí, confirmar pedido" }));

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sí, confirmar pedido" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(code))).not.toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("lets the customer retry after a network failure", async () => {
    const { user } = setup({}, { kind: "network" });
    await user.click(await openButton());
    await user.click(screen.getByRole("button", { name: "Sí, confirmar pedido" }));

    expect(await screen.findByText("No pudimos conectar con el servidor")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sí, confirmar pedido" })).toBeEnabled();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("says the quotation is not the customer's on a 404", async () => {
    const { user } = setup({}, failure(404, "NOT_FOUND"));
    await user.click(await openButton());
    await user.click(screen.getByRole("button", { name: "Sí, confirmar pedido" }));

    expect(await screen.findByText("No encontramos esta cotización")).toBeInTheDocument();
    expect(screen.queryByText(/enlace/)).not.toBeInTheDocument();
  });
});

describe("no button", () => {
  it("is not shown when the API says it cannot be confirmed", async () => {
    setup({ can_confirm: false });
    await screen.findByRole("heading", { name: "Interior study" });
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
  });

  it("is not shown for an expired quotation, which says so", async () => {
    setup({ status: "EXPIRED", can_confirm: false });
    expect(await screen.findByText("Esta cotización está vencida")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
  });

  it("is not shown when the expiry has passed on the browser clock", async () => {
    vi.setSystemTime(new Date("2026-12-03T04:08:24.667895Z"));
    setup({ status: "SENT", can_confirm: true });
    expect(await screen.findByText("Esta cotización está vencida")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
  });

  it("is not shown for an already confirmed quotation, which says so", async () => {
    setup({ status: "ACCEPTED", order_id: ORDER_ID, can_confirm: false });
    expect(await screen.findByText("Este pedido ya está confirmado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver tu pedido" })).toBeInTheDocument();
  });
});
