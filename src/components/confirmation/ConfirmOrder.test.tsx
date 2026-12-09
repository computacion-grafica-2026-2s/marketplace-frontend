import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { authHandlers, createState, server } from "@/test/api-mock";
import {
  ORDER_ID,
  TOKEN,
  confirmationHandlers,
  failure,
  ok,
  orderFixture,
  previewFixture,
} from "@/test/order-mock";
import type { Reply } from "@/test/order-mock";
import {
  PRODUCT_ID,
  QUOTATION_ID,
  definitionsFixture,
  quotationFixture,
} from "@/test/quotation-mock";
import { http, HttpResponse } from "msw";
import { API } from "@/test/api-mock";
import { ConfirmOrder } from "./ConfirmOrder";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));

beforeEach(() => {
  nav.push.mockReset();
  nav.replace.mockReset();
});
afterEach(() => vi.restoreAllMocks());

interface Setup {
  loggedIn?: boolean;
  preview?: Reply;
  confirm?: Reply;
  confirmDelayMs?: number;
}

function setup({ loggedIn = true, ...options }: Setup = {}) {
  const { handlers, calls } = confirmationHandlers(options);
  server.use(
    ...authHandlers(createState({ refreshValid: loggedIn })),
    ...handlers,
    http.get(`${API}/products/:id/parameters`, () => HttpResponse.json(definitionsFixture)),
  );
  render(
    <AuthProvider>
      <ConfirmOrder token={TOKEN} />
    </AuthProvider>,
  );
  return { calls, user: userEvent.setup() };
}

const confirmButton = () => screen.findByRole("button", { name: "Confirmar pedido" });

async function confirm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await confirmButton());
}

describe("preview", () => {
  it("shows the summary, price, delivery estimate with its disclaimer, expiry and the button", async () => {
    // Fix the clock before the fixture's expiry (2026-12-03) so "Vence el" shows regardless of
    // the real date. restoreAllMocks in afterEach undoes this.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T04:08:24.667895Z"));
    setup();
    expect(await screen.findByRole("heading", { name: "Interior study" })).toBeInTheDocument();
    expect(screen.getByText("Precio total:").closest("p")).toHaveTextContent("248.60 USD");
    expect(screen.getByText("9 de diciembre de 2026")).toBeInTheDocument();
    expect(
      screen.getByText(/La fecha de entrega es una estimación en días hábiles/),
    ).toBeInTheDocument();
    expect(screen.getByText("Vence el")).toBeInTheDocument();
    expect(screen.getByText(/Vence en|Vencida/)).toBeInTheDocument();
    expect(await confirmButton()).toBeEnabled();
    // Display names come from the product parameters once the session is known.
    expect(await screen.findByText("Table width")).toBeInTheDocument();
  });

  it("never calls POST on load, not even after waiting", async () => {
    const { calls } = setup();
    await confirmButton();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(calls.GET).toBe(1);
    expect(calls.POST).toBe(0);
  });

  it("does not POST for an anonymous visitor either, and shows the preview", async () => {
    const { calls } = setup({ loggedIn: false });
    expect(await screen.findByRole("heading", { name: "Interior study" })).toBeInTheDocument();
    expect(screen.getByText(/Debes iniciar sesión para confirmar/)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(calls.POST).toBe(0);
  });
});

describe("confirming", () => {
  it("shows the order and a link to it after one click", async () => {
    const { calls, user } = setup();
    await confirm(user);
    expect(await screen.findByText("Tu pedido está confirmado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver tu pedido" })).toHaveAttribute(
      "href",
      `/orders/${ORDER_ID}`,
    );
    expect(screen.getAllByText("Confirmado").length).toBeGreaterThan(0);
    expect(calls.POST).toBe(1);
  });

  it("sends a single POST for a double click", async () => {
    const { calls, user } = setup({ confirmDelayMs: 150 });
    const button = await confirmButton();
    await user.dblClick(button);
    expect(button).toBeDisabled();
    await screen.findByText("Tu pedido está confirmado");
    expect(calls.POST).toBe(1);
  });

  it("sends a single POST when two clicks arrive in the same tick", async () => {
    const { calls } = setup({ confirmDelayMs: 100 });
    const button = await confirmButton();
    button.click();
    button.click();
    await screen.findByText("Tu pedido está confirmado");
    expect(calls.POST).toBe(1);
  });

  it("sends an anonymous visitor to login and returns to the same confirm URL", async () => {
    const { calls, user } = setup({ loggedIn: false });
    await confirm(user);
    expect(nav.push).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/confirm/${TOKEN}`)}`);
    expect(calls.POST).toBe(0);
  });
});

describe("the preview says the quotation cannot be confirmed", () => {
  it("already confirmed: no button, a link to the existing order", async () => {
    const quotation = quotationFixture({ status: "ACCEPTED", order_id: ORDER_ID });
    const { calls } = setup({
      preview: ok(previewFixture({ quotation, can_confirm: false, reason: "ALREADY_CONFIRMED" })),
    });
    expect(await screen.findByText("Este pedido ya está confirmado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver tu pedido" })).toHaveAttribute(
      "href",
      `/orders/${ORDER_ID}`,
    );
    expect(calls.POST).toBe(0);
  });

  it("already confirmed without an order id: links to the quotation", async () => {
    const quotation = quotationFixture({ status: "ACCEPTED", order_id: null });
    setup({
      preview: ok(previewFixture({ quotation, can_confirm: false, reason: "ALREADY_CONFIRMED" })),
    });
    expect(await screen.findByRole("link", { name: "Ver la cotización" })).toHaveAttribute(
      "href",
      `/quotations/${QUOTATION_ID}`,
    );
  });
});

describe("preview errors", () => {
  const cases: [string, Reply, string][] = [
    ["expired", failure(410, "QUOTATION_EXPIRED"), "Esta cotización está vencida"],
    ["revoked", failure(410, "TOKEN_REVOKED"), "Este enlace ya no está activo"],
    ["unknown or foreign", failure(404, "NOT_FOUND"), "Este enlace no es válido"],
    ["unexpected", failure(500, "INTERNAL_ERROR"), "Algo salió mal"],
  ];
  it.each(cases)("%s", async (_name, preview, title) => {
    setup({ preview });
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
    // No technical text from the API is shown.
    expect(screen.queryByText(/Technical message/)).not.toBeInTheDocument();
  });

  it("404 uses the generic copy that does not say which case it is", async () => {
    setup({ preview: failure(404, "NOT_FOUND") });
    expect(
      await screen.findByText(/Este enlace no es válido o pertenece a otra cuenta/),
    ).toBeInTheDocument();
  });

  it("429 shows the Retry-After hint and a retry button that reloads the preview", async () => {
    const { calls, user } = setup({
      preview: failure(429, "RATE_LIMITED", { "Retry-After": "42" }),
    });
    expect(await screen.findByText("Inténtalo de nuevo en 42 segundos.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(calls.GET).toBe(2));
  });

  it("a network error offers a retry", async () => {
    const { calls, user } = setup({ preview: { kind: "network" } });
    expect(await screen.findByText("No pudimos conectar con el servidor")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(calls.GET).toBe(2));
  });
});

describe("confirm errors", () => {
  const finalCases: [string, Reply, string][] = [
    [
      "insufficient stock",
      failure(409, "INSUFFICIENT_STOCK", undefined, [{ field: "WOOD_CHAIR", issue: "short" }]),
      "No tenemos materiales suficientes en este momento",
    ],
    ["invalid status", failure(409, "INVALID_STATUS"), "Esta cotización no se puede confirmar"],
    ["expired", failure(410, "QUOTATION_EXPIRED"), "Esta cotización está vencida"],
    ["revoked", failure(410, "TOKEN_REVOKED"), "Este enlace ya no está activo"],
    ["not found or another account", failure(404, "NOT_FOUND"), "Este enlace no es válido"],
  ];
  it.each(finalCases)("%s ends the flow with friendly copy", async (_name, confirmReply, title) => {
    const { user } = setup({ confirm: confirmReply });
    await confirm(user);
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Technical message|WOOD_CHAIR|INSUFFICIENT_STOCK/),
    ).not.toBeInTheDocument();
  });

  it("insufficient stock says nothing was reserved and links to the product page", async () => {
    const { user } = setup({ confirm: failure(409, "INSUFFICIENT_STOCK") });
    await confirm(user);
    expect(await screen.findByText(/no se reservó ni se cobró nada/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Solicitar una nueva cotización" })).toHaveAttribute(
      "href",
      `/products/${PRODUCT_ID}`,
    );
  });

  it("429 shows the Retry-After hint and lets the customer press the button again", async () => {
    const { calls, user } = setup({
      confirm: failure(429, "RATE_LIMITED", { "Retry-After": "30" }),
    });
    await confirm(user);
    expect(await screen.findByText("Inténtalo de nuevo en 30 segundos.")).toBeInTheDocument();
    await confirm(user);
    await waitFor(() => expect(calls.POST).toBe(2));
  });

  it("a network error keeps the button so the customer can retry", async () => {
    const { calls, user } = setup({ confirm: { kind: "network" } });
    await confirm(user);
    expect(await screen.findByText("No pudimos conectar con el servidor")).toBeInTheDocument();
    await confirm(user);
    await waitFor(() => expect(calls.POST).toBe(2));
  });

  it("an unknown error code gets the safe fallback", async () => {
    const { user } = setup({ confirm: failure(409, "SOMETHING_NEW") });
    await confirm(user);
    expect(await screen.findByText("Algo salió mal")).toBeInTheDocument();
    expect(screen.queryByText(/SOMETHING_NEW|Technical message/)).not.toBeInTheDocument();
  });

  it("a rejected session (401) asks the customer to log in", async () => {
    const { user } = setup({ confirm: failure(401, "UNAUTHENTICATED") });
    await confirm(user);
    expect(await screen.findByText("Inicia sesión para confirmar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent(`/confirm/${TOKEN}`)}`,
    );
  });

  it("shows the order of a repeated confirmation (idempotent 200)", async () => {
    const { user } = setup({ confirm: ok(orderFixture({ status: "IN_PRODUCTION" })) });
    await confirm(user);
    expect(await screen.findByText("Tu pedido está confirmado")).toBeInTheDocument();
    expect(screen.getAllByText("En producción").length).toBeGreaterThan(0);
  });
});

describe("privacy: the token never reaches the console, messages or the title", () => {
  const spiedMethods = ["log", "info", "warn", "error", "debug", "trace"] as const;

  function spy() {
    return spiedMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  }
  const printed = (spies: ReturnType<typeof spy>) =>
    JSON.stringify(spies.flatMap((s) => s.mock.calls.map((call) => call.map(String))));

  const flows: [string, Setup, boolean][] = [
    ["success", {}, true],
    ["insufficient stock", { confirm: failure(409, "INSUFFICIENT_STOCK") }, true],
    ["404 on confirm", { confirm: failure(404, "NOT_FOUND") }, true],
    ["429", { confirm: failure(429, "RATE_LIMITED", { "Retry-After": "5" }) }, true],
    ["network error on confirm", { confirm: { kind: "network" } }, true],
    ["unknown preview", { preview: failure(404, "NOT_FOUND") }, false],
    ["network error on preview", { preview: { kind: "network" } }, false],
  ];
  it.each(flows)("%s", async (_name, options, click) => {
    const spies = spy();
    const { user } = setup(options);
    if (click) await confirm(user);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(printed(spies)).not.toContain(TOKEN);
    expect(document.title).not.toContain(TOKEN);
    expect(document.body.textContent).not.toContain(TOKEN);
  });

  it("the API error raised for a failed request does not carry the token", async () => {
    const { apiFetch } = await import("@/lib/api/client");
    server.use(...confirmationHandlers({ preview: failure(404, "NOT_FOUND") }).handlers);
    const error = await apiFetch(`/confirmations/${TOKEN}`, { auth: false }).catch(
      (e: unknown) => e,
    );
    expect(String((error as Error).message)).not.toContain(TOKEN);
    expect(JSON.stringify(error)).not.toContain(TOKEN);
    server.use(http.get(`${API}/confirmations/:token`, () => HttpResponse.error()));
    const network = await apiFetch(`/confirmations/${TOKEN}`, { auth: false }).catch(
      (e: unknown) => e,
    );
    expect((network as Error).message).not.toContain(TOKEN);
  });
});
