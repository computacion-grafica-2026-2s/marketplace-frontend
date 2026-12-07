import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Header } from "@/components/Header";
import { setAccessToken } from "@/lib/api/token-store";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { RequireAdmin } from "@/lib/auth/RequireAdmin";
import { API, authHandlers, createState, testUser } from "@/test/api-mock";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const state = createState();
const server = setupServer(...authHandlers(state));

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  setAccessToken(null);
});
afterAll(() => server.close());

describe("RequireAdmin route guard", () => {
  it("blocks a non-admin customer and hides the Admin nav link", async () => {
    state.refreshValid = true;
    server.use(
      http.get(`${API}/auth/me`, () => HttpResponse.json({ ...testUser, role: "CUSTOMER" })),
    );

    render(
      <AuthProvider>
        <Header />
        <RequireAdmin>
          <p>Secret admin panel</p>
        </RequireAdmin>
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByText("Acceso denegado")).toBeInTheDocument());
    expect(screen.queryByText("Secret admin panel")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Administración" })).not.toBeInTheDocument();
  });

  it("renders admin content and shows the Admin nav link for ADMIN users", async () => {
    state.refreshValid = true;
    server.use(http.get(`${API}/auth/me`, () => HttpResponse.json({ ...testUser, role: "ADMIN" })));

    render(
      <AuthProvider>
        <Header />
        <RequireAdmin>
          <p>Secret admin panel</p>
        </RequireAdmin>
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByText("Secret admin panel")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Administración" })).toHaveAttribute("href", "/admin");
  });
});
