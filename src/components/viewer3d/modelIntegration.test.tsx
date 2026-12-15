import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductView } from "@/components/configurator/ProductView";
import { ConfirmOrder } from "@/components/confirmation/ConfirmOrder";
import { QuotationDetail } from "@/components/quotations/QuotationDetail";
import type { ProductModel } from "@/lib/api/types";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { API, authHandlers, createState, errorBody, server } from "@/test/api-mock";
import { VALID, catalogHandlers, productFixture } from "@/test/catalog-mock";
import { TOKEN, confirmationHandlers } from "@/test/order-mock";
import { QUOTATION_ID, quotationHandlers, quotationFixture } from "@/test/quotation-mock";
import { PDF_VIEWER_NOTE } from "./ModelPreview";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));
// jsdom has no WebGL: the viewer itself is covered by its own tests.
vi.mock("./ModelViewer", () => ({
  ModelViewer: (props: {
    url: string | null;
    title: string;
    parts?: { name: string; label: string }[];
    notice?: string | null;
  }) =>
    props.url ? (
      <div
        data-testid="viewer"
        data-notice={props.notice ?? undefined}
        data-url={props.url}
        data-title={props.title}
        data-parts={(props.parts ?? []).map((part) => part.label).join("|")}
      />
    ) : null,
}));

beforeEach(() => nav.push.mockReset());

const MODEL: ProductModel = {
  catalog_version: "20261208T153000Z-ab12cd3",
  glb_url: "https://bucket.test/catalog/v1/mesa/a.glb?sig=1",
  poster_url: "https://bucket.test/catalog/v1/mesa/a.jpg?sig=1",
  expires_at: new Date(Date.now() + 900_000).toISOString(),
  parts: [
    { name: "Base_Mesa", label: "Base de la mesa" },
    { name: "Banca_Frontal", label: "Banca delantera" },
  ],
};

interface ModelMock {
  bodies: Record<string, unknown>[];
}
function modelHandler(
  respond: (configuration: Record<string, unknown>, call: number) => Response = () =>
    HttpResponse.json(MODEL),
): ModelMock {
  const mock: ModelMock = { bodies: [] };
  server.use(
    http.post(`${API}/products/:id/model`, async ({ request }) => {
      const body = (await request.json()) as { configuration: Record<string, unknown> };
      mock.bodies.push(body.configuration);
      return respond(body.configuration, mock.bodies.length);
    }),
  );
  return mock;
}

const noModel = () =>
  HttpResponse.json(errorBody("MODEL_NOT_AVAILABLE", "No hay un modelo 3D."), { status: 404 });
const serviceDown = () =>
  HttpResponse.json(errorBody("MODEL_SERVICE_UNAVAILABLE", "No disponible."), { status: 503 });

function renderProduct() {
  const { handlers } = catalogHandlers({
    validate: (configuration) => ({
      ...VALID,
      normalized_configuration: configuration as Record<string, string | boolean>,
    }),
  });
  // These tests install their own POST /products/:id/model via `modelHandler` (called before this)
  // and record on `mock.bodies`. Drop the catalog mock's default model handler so it does not
  // shadow that per-test handler (MSW resolves the most recently registered first).
  const withoutModel = handlers.filter(
    (handler) => !("path" in handler.info && String(handler.info.path).endsWith("/model")),
  );
  server.use(...withoutModel);
  render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
  return userEvent.setup();
}

describe("product page", () => {
  it("replaces the generic image with the viewer and lists the parts of the endpoint", async () => {
    const mock = modelHandler();
    renderProduct();
    const viewer = await screen.findByTestId("viewer");
    expect(viewer).toHaveAttribute("data-url", MODEL.glb_url);
    expect(viewer).toHaveAttribute("data-title", "Study table");
    expect(viewer).toHaveAttribute("data-parts", "Base de la mesa|Banca delantera");
    expect(screen.queryByTestId("image-placeholder")).not.toBeInTheDocument();
    expect(screen.getByText(PDF_VIEWER_NOTE)).toBeInTheDocument();
    // The request carries the configuration the server accepted.
    expect(mock.bodies[0]).toMatchObject({ width: "1200", finish: "oak" });
  });

  it("shows the viewer for a GLB-only on-demand model without a poster", async () => {
    // A free-measurement configuration is generated on demand: GLB only, poster_url is null.
    modelHandler(() => HttpResponse.json({ ...MODEL, poster_url: null }));
    renderProduct();
    const viewer = await screen.findByTestId("viewer");
    expect(viewer).toHaveAttribute("data-url", MODEL.glb_url);
    expect(screen.queryByTestId("image-placeholder")).not.toBeInTheDocument();
    expect(screen.getByText(PDF_VIEWER_NOTE)).toBeInTheDocument();
  });

  it("asks for another model when an option changes", async () => {
    const mock = modelHandler((config) =>
      HttpResponse.json({
        ...MODEL,
        glb_url: `https://bucket.test/catalog/v1/mesa/${String(config.finish)}.glb?sig=1`,
      }),
    );
    const user = renderProduct();
    await screen.findByTestId("viewer");
    await user.click(screen.getByRole("button", { name: "Personalizar" }));
    await user.selectOptions(await screen.findByLabelText("Wood finish"), "walnut");
    await waitFor(() =>
      expect(screen.getByTestId("viewer")).toHaveAttribute(
        "data-url",
        expect.stringContaining("walnut.glb"),
      ),
    );
    expect(mock.bodies.map((body) => body.finish)).toEqual(["oak", "walnut"]);
  });

  it("says the 3D view is being updated while another configuration is validated", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    modelHandler();
    const user = renderProduct();
    const viewer = await screen.findByTestId("viewer");
    expect(viewer).not.toHaveAttribute("data-notice");
    server.use(
      http.post(`${API}/products/:id/model`, async () => {
        await gate;
        return HttpResponse.json({
          ...MODEL,
          glb_url: "https://bucket.test/catalog/v1/mesa/walnut.glb?sig=1",
        });
      }),
    );
    await user.click(screen.getByRole("button", { name: "Personalizar" }));
    await user.selectOptions(await screen.findByLabelText("Wood finish"), "walnut");
    await waitFor(() =>
      expect(screen.getByTestId("viewer")).toHaveAttribute(
        "data-notice",
        "Actualizando la vista 3D…",
      ),
    );
    // The model on screen is still the previous one.
    expect(screen.getByTestId("viewer")).toHaveAttribute("data-url", MODEL.glb_url);
    release?.();
    await waitFor(() =>
      expect(screen.getByTestId("viewer")).toHaveAttribute(
        "data-url",
        expect.stringContaining("walnut.glb"),
      ),
    );
    expect(screen.getByTestId("viewer")).not.toHaveAttribute("data-notice");
  });
  it("keeps the current UI for a product without a model", async () => {
    const mock = modelHandler(noModel);
    renderProduct();
    expect(await screen.findByTestId("image-placeholder")).toBeInTheDocument();
    await waitFor(() => expect(mock.bodies).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();
    expect(screen.queryByText(PDF_VIEWER_NOTE)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled();
  });

  it("shows a recoverable error with Reintentar and does not block the form", async () => {
    const mock = modelHandler((_config, call) =>
      call === 1 ? serviceDown() : HttpResponse.json(MODEL),
    );
    const user = renderProduct();
    expect(await screen.findByText("No se pudo cargar la vista 3D")).toBeInTheDocument();
    expect(screen.getByTestId("image-placeholder")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByTestId("viewer")).toBeInTheDocument();
    expect(mock.bodies).toHaveLength(2);
    expect(screen.queryByText("No se pudo cargar la vista 3D")).not.toBeInTheDocument();
  });

  it("does not block the form while the model loads", async () => {
    modelHandler(() => new Promise<Response>(() => undefined) as unknown as Response);
    renderProduct();
    const submit = await screen.findByRole("button", { name: "Pedir este modelo" });
    await waitFor(() => expect(submit).toBeEnabled());
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();
  });
});

describe("quotation detail", () => {
  function renderDetail(respond?: Parameters<typeof modelHandler>[0]) {
    const mock = modelHandler(respond);
    const { handlers } = quotationHandlers({ quotation: quotationFixture() });
    server.use(...handlers);
    render(<QuotationDetail id={QUOTATION_ID} />);
    return mock;
  }

  it("shows the model of the stored product and configuration", async () => {
    const mock = renderDetail();
    expect(await screen.findByTestId("viewer")).toHaveAttribute("data-url", MODEL.glb_url);
    expect(screen.getByRole("heading", { name: "Modelo 3D" })).toBeInTheDocument();
    expect(screen.getByText(PDF_VIEWER_NOTE)).toBeInTheDocument();
    expect(mock.bodies[0]).toEqual({ has_drawer: false, table_width: "1200", wood_finish: "oak" });
  });

  it("shows nothing extra when there is no model", async () => {
    // The fixture expires on 2026-12-03: fix the clock before it so no "vencida" alert appears.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-26T04:08:24Z"));
    try {
      const mock = renderDetail(noModel);
      await screen.findByRole("heading", { name: "Interior study" });
      await waitFor(() => expect(mock.bodies).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.queryByRole("heading", { name: "Modelo 3D" })).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("offers Reintentar when the model service fails", async () => {
    renderDetail(serviceDown);
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Configuración" })).toBeInTheDocument();
  });
});

describe("order confirmation", () => {
  function renderConfirm(loggedIn: boolean) {
    const mock = modelHandler();
    const { handlers } = confirmationHandlers({});
    server.use(
      ...authHandlers(createState({ refreshValid: loggedIn })),
      ...handlers,
      http.get(`${API}/products/:id/parameters`, () => HttpResponse.json([])),
    );
    render(
      <AuthProvider>
        <ConfirmOrder token={TOKEN} />
      </AuthProvider>,
    );
    return mock;
  }

  it("shows the model of the quotation to a logged-in customer", async () => {
    const mock = renderConfirm(true);
    expect(await screen.findByTestId("viewer")).toHaveAttribute("data-url", MODEL.glb_url);
    expect(mock.bodies).toHaveLength(1);
  });

  it("does not request the model without a session (the endpoint needs one)", async () => {
    const mock = renderConfirm(false);
    await screen.findByRole("heading", { name: "Interior study" });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(mock.bodies).toHaveLength(0);
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();
  });
});
