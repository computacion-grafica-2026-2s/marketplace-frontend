import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { savePendingConfiguration } from "@/lib/auth/pending-configuration";
import { API, authHandlers, createState, errorBody, server } from "@/test/api-mock";
import {
  VALID,
  catalogHandlers,
  extraParameter,
  invalid,
  parameterFixture,
  productFixture,
} from "@/test/catalog-mock";
import { Configurator } from "./Configurator";
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));
beforeEach(() => nav.push.mockReset());
const DELAY = 15;
const PRODUCT_ID = productFixture.id as string;
function setup(
  options: Parameters<typeof catalogHandlers>[0] = {},
  parameters = parameterFixture,
  delay = DELAY,
) {
  const { mock, handlers } = catalogHandlers({ parameters, ...options });
  server.use(...handlers);
  const view = render(
    <Configurator
      productId={PRODUCT_ID}
      parameters={parameters}
      initialMode="custom"
      validationDelayMs={delay}
    />,
  );
  return { mock, view, user: userEvent.setup() };
}
const submit = () => screen.getByRole("button", { name: "Pedir cotización" });
async function replaceValue(user: ReturnType<typeof userEvent.setup>, el: HTMLElement, v: string) {
  await user.clear(el);
  if (v) await user.type(el, v);
}
describe("rendering from definitions", () => {
  it("renders every parameter type in display_order with defaults, units and limits", async () => {
    setup();
    const width = screen.getByLabelText("Width (mm)");
    expect(width).toHaveAttribute("type", "number");
    expect(width).toHaveValue(1200);
    expect(width).toHaveAttribute("min", "800");
    expect(width).toHaveAttribute("max", "2000");
    expect(width).toHaveAttribute("step", "10");
    expect(width).toHaveAccessibleDescription("800 a 2,000 mm, paso 10 mm");
    expect(screen.getByLabelText("Load (kg)")).toHaveAttribute("step", "12.5");
    expect(screen.getByLabelText("Load (kg)")).toHaveValue(37.5);
    expect(screen.getByLabelText("Number of legs")).toHaveValue(4);
    expect(screen.getByLabelText("Wood finish")).toHaveValue("oak");
    expect(screen.getByRole("switch", { name: "Drawer" })).not.toBeChecked();
    expect(screen.getByLabelText("Control deslizante de Width")).toHaveAttribute("type", "range");
    // Display order: width, load, legs, finish, drawer.
    const order = Array.from(
      document.querySelectorAll("form input[id*='-param-'], form select[id*='-param-']"),
    ).map((el) => el.id.split("-param-")[1]);
    expect(order).toEqual(["width", "load", "legs", "finish", "drawer"]);
    await waitFor(() => expect(submit()).toBeEnabled());
  });
  it("renders a parameter added to the fixture without any code change", async () => {
    const { mock, view } = setup();
    expect(screen.queryByLabelText("Paint sheen")).not.toBeInTheDocument();
    view.rerender(
      <Configurator
        productId={PRODUCT_ID}
        parameters={[...parameterFixture, extraParameter]}
        initialMode="custom"
        validationDelayMs={DELAY}
      />,
    );
    const select = screen.getByLabelText("Paint sheen");
    expect(select).toHaveValue("matte");
    expect(within(select).getByRole("option", { name: "Gloss" })).toBeInTheDocument();
    await waitFor(() =>
      expect(mock.validateBodies.at(-1)).toMatchObject({
        configuration: { paint_sheen: "matte" },
      }),
    );
  });
  it("renders a product with no parameters", () => {
    setup({}, []);
    expect(
      screen.getByText("Este producto no tiene opciones para personalizar."),
    ).toBeInTheDocument();
  });
});
describe("server validation request", () => {
  it("sends numeric values as strings and booleans as booleans", async () => {
    const { mock } = setup();
    await waitFor(() => expect(mock.validateBodies).toHaveLength(1));
    const body = mock.validateBodies[0] as { configuration: Record<string, unknown> };
    expect(body).toEqual({
      configuration: { width: "1200", load: "37.5", legs: "4", finish: "oak", drawer: false },
    });
    expect(typeof body.configuration.width).toBe("string");
    expect(typeof body.configuration.load).toBe("string");
    expect(typeof body.configuration.legs).toBe("string");
  });
  it("sends an edited decimal exactly as typed, never through Number", async () => {
    const { mock, user } = setup();
    await waitFor(() => expect(mock.validateBodies).toHaveLength(1));
    await replaceValue(user, screen.getByLabelText("Load (kg)"), "12.50");
    await waitFor(() =>
      expect(mock.validateBodies.at(-1)).toMatchObject({ configuration: { load: "12.50" } }),
    );
  });
  it("debounces: several keystrokes produce one request", async () => {
    // The debounce timer is faked, so the result does not depend on how fast the machine types.
    const { mock } = setup({}, parameterFixture, 120);
    await waitFor(() => expect(mock.validateBodies).toHaveLength(1));
    const width = screen.getByLabelText("Width (mm)");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      for (const value of ["", "1", "12", "125", "1250"]) {
        fireEvent.change(width, { target: { value } });
      }
      // Five edits happened, no time has passed: nothing was sent and one timer is pending
      // (every earlier timer was cleared by the next keystroke).
      expect(mock.validateBodies).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(1);
      vi.advanceTimersByTime(120);
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(mock.validateBodies).toHaveLength(2));
    expect(mock.validateBodies[1]).toMatchObject({ configuration: { width: "1250" } });
    // Nothing else is scheduled, so no further request can follow.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mock.validateBodies).toHaveLength(2);
  });
  it("omits an emptied optional number from the configuration", async () => {
    const { mock, user } = setup();
    await waitFor(() => expect(mock.validateBodies).toHaveLength(1));
    await replaceValue(user, screen.getByLabelText("Load (kg)"), "");
    await waitFor(() => expect(mock.validateBodies).toHaveLength(2));
    const body = mock.validateBodies[1] as { configuration: Record<string, unknown> };
    expect("load" in body.configuration).toBe(false);
  });
  it("sends the switch as a boolean", async () => {
    const { mock, user } = setup();
    await waitFor(() => expect(mock.validateBodies).toHaveLength(1));
    await user.click(screen.getByRole("switch", { name: "Drawer" }));
    await waitFor(() => expect(mock.validateBodies).toHaveLength(2));
    expect(mock.validateBodies[1]).toMatchObject({ configuration: { drawer: true } });
  });
});
describe("per-parameter server errors are shown inline", () => {
  const cases: { code: string; field: string; label: string; message: string }[] = [
    { code: "REQUIRED", field: "width", label: "Width (mm)", message: "Width is required." },
    { code: "OUT_OF_RANGE", field: "width", label: "Width (mm)", message: "Must be 800 to 2000." },
    {
      code: "NOT_IN_STEP",
      field: "load",
      label: "Load (kg)",
      message: "Must be 0 plus 12.5 steps.",
    },
    { code: "NOT_INTEGER", field: "legs", label: "Number of legs", message: "Whole numbers only." },
    { code: "INVALID_OPTION", field: "finish", label: "Wood finish", message: "Not an option." },
    { code: "WRONG_TYPE", field: "width", label: "Width (mm)", message: "A number is required." },
  ];
  it.each(cases)("$code is tied to its input", async ({ code, field, label, message }) => {
    setup({ validate: () => invalid({ parameter: field, code, message }) });
    const control = screen.getByLabelText(label);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription(expect.stringContaining(message));
    // Other fields stay clean and the submit button stays disabled.
    expect(screen.getByLabelText("Drawer")).not.toHaveAttribute("aria-invalid");
    expect(submit()).toBeDisabled();
  });
  it("uses the code's text when the server sends no message", async () => {
    setup({ validate: () => invalid({ parameter: "width", code: "NOT_IN_STEP", message: "" }) });
    expect(
      await screen.findByText("Este valor no coincide con el incremento permitido."),
    ).toBeVisible();
  });
  it("lists UNKNOWN_PARAMETER errors, which belong to no rendered input", async () => {
    setup({
      validate: () =>
        invalid({ parameter: "ghost", code: "UNKNOWN_PARAMETER", message: "No such parameter." }),
    });
    expect(await screen.findByText("No such parameter.")).toBeInTheDocument();
    expect(screen.getByText("ghost:")).toBeInTheDocument();
  });
  it("clears the error when the next server result is valid", async () => {
    const { user } = setup({
      validate: (config) =>
        config.width === "1205"
          ? invalid({ parameter: "width", code: "NOT_IN_STEP", message: "Use steps of 10." })
          : VALID,
    });
    const width = screen.getByLabelText("Width (mm)");
    await replaceValue(user, width, "1205");
    expect(await screen.findByText("Use steps of 10.")).toBeInTheDocument();
    await replaceValue(user, width, "1210");
    await waitFor(() => expect(screen.queryByText("Use steps of 10.")).not.toBeInTheDocument());
    await waitFor(() => expect(submit()).toBeEnabled());
  });
});
describe("client-side mirror gives immediate feedback", () => {
  // The server delay is long, so only the client mirror can produce these messages.
  async function typeInto(label: string, value: string) {
    const { user } = setup({}, parameterFixture, 60_000);
    const control = screen.getByLabelText(label);
    await replaceValue(user, control, value);
    return control;
  }
  it.each([
    ["Width (mm)", "", "Este campo es obligatorio."],
    ["Width (mm)", "790", "Ingresa un valor de 800 a 2,000 mm."],
    ["Width (mm)", "1205", "Usa incrementos de 10 mm desde 800."],
    ["Number of legs", "5", "Usa incrementos de 2 desde 2."],
    ["Width (mm)", "1e3", "Ingresa un número, por ejemplo 12.5."],
  ])("%s = %j shows %j", async (label, value, message) => {
    const control = await typeInto(label, value);
    expect(control).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(control).toHaveAttribute("aria-invalid", "true");
  });
  it("shows NOT_INTEGER for a fraction in an INTEGER parameter", async () => {
    const { user } = setup(
      {},
      parameterFixture.map((p) => (p.name === "legs" ? { ...p, step_value: null } : p)),
      60_000,
    );
    await replaceValue(user, screen.getByLabelText("Number of legs"), "4.5");
    expect(screen.getByLabelText("Number of legs")).toHaveAccessibleDescription(
      expect.stringContaining("Ingresa un número entero."),
    );
  });
  it("keeps the submit button disabled while the server has not confirmed", async () => {
    setup({}, parameterFixture, 60_000);
    expect(submit()).toBeDisabled();
    expect(screen.getByText("Comprobando la configuración…")).toBeInTheDocument();
  });
  it("lets the server result override the client mirror", async () => {
    // Narrow client-side limits that the server (authoritative) does not share.
    const tighter = parameterFixture.map((p) =>
      p.name === "width" ? { ...p, max_value: "1000" } : p,
    );
    setup({ validate: () => VALID }, tighter);
    await waitFor(() => expect(submit()).toBeEnabled());
    expect(screen.getByLabelText("Width (mm)")).not.toHaveAttribute("aria-invalid");
  });
});
describe("submit gating", () => {
  it("is disabled until valid, disabled again while a changed value is being checked", async () => {
    setup();
    expect(submit()).toBeDisabled();
    await waitFor(() => expect(submit()).toBeEnabled());
    expect(screen.getByText("La configuración es válida.")).toBeInTheDocument();
    // The debounce timer is faked: the changed value stays "being checked" for as long as the test
    // wants, so the assertion does not race against the real timer and the response.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.change(screen.getByLabelText("Width (mm)"), { target: { value: "12000" } });
      expect(submit()).toBeDisabled();
      vi.advanceTimersByTime(DELAY);
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(submit()).toBeEnabled());
  });
  it("stays disabled and offers a retry when the validation request fails", async () => {
    let calls = 0;
    const { handlers } = catalogHandlers({});
    server.use(...handlers);
    server.use(
      http.post(`${API}/products/:id/validate-configuration`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Boom."), { status: 500 })
          : HttpResponse.json(VALID);
      }),
    );
    const user = userEvent.setup();
    render(
      <Configurator
        productId={PRODUCT_ID}
        parameters={parameterFixture}
        initialMode="custom"
        validationDelayMs={DELAY}
      />,
    );
    expect(await screen.findByText("No se pudo comprobar la configuración.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(submit()).toBeEnabled());
  });
});
describe("destination and request quotation", () => {
  async function fillDestination(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Código de país"), "us");
    await user.type(screen.getByLabelText("Ciudad"), " Austin ");
    await user.type(screen.getByLabelText("Código postal"), "73301");
    await user.type(screen.getByLabelText("Dirección"), "1 Main St");
  }
  it("limits lengths with the OpenAPI Destination values", () => {
    setup();
    expect(screen.getByLabelText("Código de país")).toHaveAttribute("maxlength", "2");
    expect(screen.getByLabelText("Ciudad")).toHaveAttribute("maxlength", "120");
    expect(screen.getByLabelText("Código postal")).toHaveAttribute("maxlength", "20");
    expect(screen.getByLabelText("Dirección")).toHaveAttribute("maxlength", "200");
    expect(screen.getByLabelText("Región (opcional)")).not.toBeRequired();
    expect(screen.getByLabelText("Región (opcional)")).toHaveAttribute("maxlength", "20");
  });
  it("posts the quotation with string numbers and navigates to the progress page", async () => {
    const { mock, user } = setup({
      validate: () => ({
        ...VALID,
        normalized_configuration: { ...VALID.normalized_configuration, width: "1200" },
      }),
      quotationId: "55555555-5555-4555-8555-555555555555",
    });
    await waitFor(() => expect(submit()).toBeEnabled());
    await fillDestination(user);
    expect(screen.getByLabelText("Código de país")).toHaveValue("US");
    await user.click(submit());
    await waitFor(() =>
      expect(nav.push).toHaveBeenCalledWith(
        "/quotations/55555555-5555-4555-8555-555555555555/progress",
      ),
    );
    expect(mock.quotationBodies).toEqual([
      {
        product_id: PRODUCT_ID,
        configuration: { width: "1200", load: "37.5", legs: "4", finish: "oak", drawer: false },
        destination: {
          country_code: "US",
          city: "Austin",
          postal_code: "73301",
          address_line: "1 Main St",
        },
      },
    ]);
    const sent = mock.quotationBodies[0] as { configuration: Record<string, unknown> };
    expect(typeof sent.configuration.width).toBe("string");
  });
  it("includes the region when it is filled", async () => {
    const { mock, user } = setup();
    await waitFor(() => expect(submit()).toBeEnabled());
    await fillDestination(user);
    await user.type(screen.getByLabelText("Región (opcional)"), "TX");
    await user.click(submit());
    await waitFor(() => expect(mock.quotationBodies).toHaveLength(1));
    expect(mock.quotationBodies[0]).toMatchObject({ destination: { region_code: "TX" } });
  });
  it("reuses the Idempotency-Key when the same request is retried after a network error", async () => {
    const { handlers } = catalogHandlers({});
    server.use(...handlers);
    const keys: (string | null)[] = [];
    let calls = 0;
    server.use(
      http.post(`${API}/quotations`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        calls += 1;
        if (calls === 1) return HttpResponse.error();
        return HttpResponse.json(
          { id: "66666666-6666-4666-8666-666666666666", status: "PENDING" },
          {
            status: 202,
          },
        );
      }),
    );
    const user = userEvent.setup();
    render(
      <Configurator
        productId={PRODUCT_ID}
        parameters={parameterFixture}
        initialMode="custom"
        validationDelayMs={DELAY}
      />,
    );
    await waitFor(() => expect(submit()).toBeEnabled());
    await fillDestination(user);
    await user.click(submit());
    await waitFor(() => expect(keys).toHaveLength(1));
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());
    await waitFor(() => expect(nav.push).toHaveBeenCalled());
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
  it("shows destination errors and does not post when the destination is incomplete", async () => {
    const { mock, user } = setup();
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());
    expect(await screen.findByText("La ciudad es obligatoria.")).toBeInTheDocument();
    expect(screen.getByLabelText("Ciudad")).toHaveAccessibleDescription(
      expect.stringContaining("La ciudad es obligatoria."),
    );
    expect(screen.getByLabelText("Código de país")).toHaveFocus();
    expect(mock.quotationBodies).toHaveLength(0);
    expect(nav.push).not.toHaveBeenCalled();
  });
  it("shows an invalid country code after leaving the field", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Código de país"), "U");
    await user.tab();
    expect(screen.getByLabelText("Código de país")).toHaveAccessibleDescription(
      expect.stringContaining("Usa dos letras mayúsculas"),
    );
  });
  it("shows the API error and stays on the page when the request fails", async () => {
    const { handlers } = catalogHandlers({});
    server.use(...handlers);
    server.use(
      http.post(`${API}/quotations`, () =>
        HttpResponse.json(errorBody("VALIDATION_FAILED", "The request is invalid."), {
          status: 422,
        }),
      ),
    );
    const user = userEvent.setup();
    render(
      <Configurator
        productId={PRODUCT_ID}
        parameters={parameterFixture}
        initialMode="custom"
        validationDelayMs={DELAY}
      />,
    );
    await waitFor(() => expect(submit()).toBeEnabled());
    await fillDestination(user);
    await user.click(submit());
    expect(await screen.findByText("The request is invalid.")).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
    expect(submit()).toBeEnabled();
  });
});

describe("visitante sin sesión", () => {
  it("al pedir la cotización lleva a /login y guarda solo los valores del producto", async () => {
    server.use(
      ...catalogHandlers({}).handlers,
      ...authHandlers(createState({ refreshValid: false })),
    );
    const user = userEvent.setup();
    window.sessionStorage.clear();
    render(
      <AuthProvider>
        <Configurator
          productId={PRODUCT_ID}
          parameters={parameterFixture}
          initialMode="custom"
          validationDelayMs={DELAY}
        />
      </AuthProvider>,
    );
    expect(await screen.findByText(/te pedimos iniciar sesión/)).toBeInTheDocument();
    await replaceValue(user, screen.getByLabelText("Width (mm)"), "1500");
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());
    expect(nav.push).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent(`/products/${PRODUCT_ID}`)}`,
    );
    const stored = JSON.parse(
      window.sessionStorage.getItem("nexora:pending-configuration") ?? "{}",
    );
    expect(stored.productId).toBe(PRODUCT_ID);
    expect(stored.values.width).toBe("1500");
    expect(JSON.stringify(stored)).not.toMatch(/city|country|address/i);
  });

  it("al volver del inicio de sesión restaura la configuración elegida", async () => {
    server.use(
      ...catalogHandlers({}).handlers,
      ...authHandlers(createState({ refreshValid: true })),
    );
    savePendingConfiguration(PRODUCT_ID, { width: "1500" });
    render(
      <AuthProvider>
        <Configurator
          productId={PRODUCT_ID}
          parameters={parameterFixture}
          validationDelayMs={DELAY}
        />
      </AuthProvider>,
    );
    expect(await screen.findByLabelText("Width (mm)")).toHaveValue(1500);
    expect(window.sessionStorage.getItem("nexora:pending-configuration")).toBeNull();
  });
});
