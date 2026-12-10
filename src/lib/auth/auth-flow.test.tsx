import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Header } from "@/components/Header";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getAccessToken } from "@/lib/api/token-store";
import { API, authHandlers, createState, server } from "@/test/api-mock";
import { AuthProvider } from "./AuthProvider";
import { RequireAuth } from "./RequireAuth";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  pathname: "/account",
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

beforeEach(() => {
  nav.push.mockReset();
  nav.replace.mockReset();
  nav.pathname = "/account";
  nav.search = "";
});
afterEach(() => vi.restoreAllMocks());

function withAuth(ui: React.ReactNode) {
  return render(<AuthProvider>{ui}</AuthProvider>);
}

describe("route protection", () => {
  it("redirects anonymous users to /login and never renders the protected content", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    withAuth(
      <RequireAuth>
        <p>secret content</p>
      </RequireAuth>,
    );
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/login?next=%2Faccount"));
    expect(screen.queryByText("secret content")).not.toBeInTheDocument();
  });

  it("shows protected content when the refresh cookie restores a session", async () => {
    server.use(...authHandlers(createState({ refreshValid: true })));
    withAuth(
      <RequireAuth>
        <p>secret content</p>
      </RequireAuth>,
    );
    expect(await screen.findByText("secret content")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("token-1");
  });
});

describe("login", () => {
  it("logs in, keeps the token in memory and redirects to the requested page", async () => {
    nav.search = "next=%2Faccount";
    server.use(...authHandlers(createState()));
    withAuth(<LoginForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/account"));
    expect(getAccessToken()).toBe("token-1");
  });

  it("ignores an external next URL", async () => {
    nav.search = "next=https%3A%2F%2Fevil.test";
    server.use(...authHandlers(createState()));
    withAuth(<LoginForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/"));
  });

  it("renders the API error message and correlation id on failure", async () => {
    server.use(...authHandlers(createState()));
    withAuth(<LoginForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid email or password.");
    expect(alert).toHaveTextContent("corr-123");
    expect(getAccessToken()).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("shows a notice after registration", () => {
    nav.search = "registered=1";
    server.use(...authHandlers(createState()));
    withAuth(<LoginForm />);
    expect(screen.getByText("Cuenta creada. Inicia sesión para continuar.")).toBeInTheDocument();
  });
});

describe("register", () => {
  it("registers and sends the user to the login page", async () => {
    server.use(...authHandlers(createState()));
    withAuth(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nombre"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "a-long-password-1");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "a-long-password-1");
    await user.click(screen.getByRole("button", { name: "Registrarse" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/login?registered=1"));
  });

  it("validates the password length before sending anything", async () => {
    server.use(...authHandlers(createState())); // an unexpected request would fail the test
    withAuth(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nombre"), "Ada");
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "short");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "short");
    await user.click(screen.getByRole("button", { name: "Registrarse" }));
    const field = screen.getByLabelText("Contraseña");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Usa al menos 12 caracteres.")).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("shows an accessible error and does not call the API when the passwords differ", async () => {
    const registerCalls = vi.fn();
    server.use(
      http.post(`${API}/auth/register`, () => {
        registerCalls();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    withAuth(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nombre"), "Ada");
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "a-long-password-1");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "a-long-password-2");
    await user.click(screen.getByRole("button", { name: "Registrarse" }));
    const confirm = screen.getByLabelText("Confirmar contraseña");
    const message = screen.getByText("Las contraseñas no coinciden.");
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(confirm).toHaveAttribute("aria-describedby", expect.stringContaining(message.id));
    expect(screen.getByLabelText("Contraseña")).not.toHaveAttribute("aria-invalid");
    expect(confirm).toHaveAttribute("autocomplete", "new-password");
    expect(registerCalls).not.toHaveBeenCalled();
    expect(nav.push).not.toHaveBeenCalled();
  });
  it("does not send the confirmation to the backend", async () => {
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/auth/register`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    withAuth(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nombre"), "Ada");
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "a-long-password-1");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "a-long-password-1");
    await user.click(screen.getByRole("button", { name: "Registrarse" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/login?registered=1"));
    expect(body).toEqual({ name: "Ada", email: "ada@example.com", password: "a-long-password-1" });
  });
  it("renders the server error and correlation id", async () => {
    server.use(...authHandlers(createState()));
    withAuth(<RegisterForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nombre"), "Ada");
    await user.type(screen.getByLabelText("Correo electrónico"), "taken@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "a-long-password-1");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "a-long-password-1");
    await user.click(screen.getByRole("button", { name: "Registrarse" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This email is already registered.");
    expect(alert).toHaveTextContent("corr-123");
  });
});

describe("logout", () => {
  it("revokes the session, clears the in-memory token and goes to /login", async () => {
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state));
    withAuth(<Header />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/login"));
    expect(state.refreshValid).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(await screen.findByRole("link", { name: "Iniciar sesión" })).toBeInTheDocument();
  });
});

describe("logout when the server is unreachable", () => {
  it("stays logged in, explains the problem and lets the user retry", async () => {
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state));
    let failNext = true;
    server.use(
      http.post(`${API}/auth/logout`, () => {
        if (failNext) {
          failNext = false;
          return HttpResponse.error();
        }
        state.refreshValid = false;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    withAuth(<Header />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    expect(await screen.findByText("Tu sesión sigue abierta")).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
    expect(state.refreshValid).toBe(true);

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/login"));
    expect(state.refreshValid).toBe(false);
    expect(screen.queryByText("Tu sesión sigue abierta")).not.toBeInTheDocument();
  });
});

describe("logout from a protected page", () => {
  it("redirects to plain /login, without a next target", async () => {
    server.use(...authHandlers(createState({ refreshValid: true })));
    withAuth(
      <>
        <Header />
        <RequireAuth>
          <p>secret content</p>
        </RequireAuth>
      </>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/login"));
    expect(nav.replace).not.toHaveBeenCalledWith(expect.stringContaining("next="));
  });
});

describe("token storage", () => {
  it("never touches localStorage, sessionStorage or cookies through login and logout", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    server.use(...authHandlers(createState()));
    nav.search = "next=%2F";
    withAuth(
      <>
        <LoginForm />
        <Header />
      </>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Correo electrónico"), "ada@example.com");
    await user.type(screen.getByLabelText("Contraseña"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await user.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/login"));

    expect(setItem).not.toHaveBeenCalled();
    // user-event reads its own "debugLevel" key. Any other key would be app code.
    expect(getItem.mock.calls.filter(([key]) => key !== "debugLevel")).toEqual([]);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });
});
