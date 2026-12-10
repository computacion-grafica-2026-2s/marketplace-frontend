import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { authHandlers, createState, server } from "@/test/api-mock";
import { Header } from "./Header";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

function renderHeader() {
  return render(
    <AuthProvider>
      <Header />
    </AuthProvider>,
  );
}

function expectBrand() {
  const banner = screen.getByRole("banner");
  const brand = within(banner).getByRole("link", { name: "Nexora, ir al catálogo" });
  expect(brand).toHaveAttribute("href", "/");
  expect(brand.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  expect(banner).not.toHaveTextContent(/marketplace/i);
}

describe("Header brand", () => {
  it("shows a logo link to the catalog for anonymous users", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    renderHeader();
    expect(await screen.findByRole("link", { name: "Iniciar sesión" })).toBeInTheDocument();
    expectBrand();
    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: "Mis cotizaciones" })).not.toBeInTheDocument();
  });

  it("keeps the logo link separate from the Home link when signed in", async () => {
    server.use(...authHandlers(createState({ refreshValid: true })));
    renderHeader();
    expect(await screen.findByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
    expectBrand();
    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  });

  it("alterna entre los temas oscuro y claro en escala de grises", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    document.documentElement.dataset.theme = "dark";
    renderHeader();

    const user = userEvent.setup();
    const lightThemeButton = await screen.findByRole("button", { name: "Cambiar a tema claro" });
    await user.click(lightThemeButton);
    expect(document.documentElement).toHaveAttribute("data-theme", "light");

    await user.click(screen.getByRole("button", { name: "Cambiar a tema oscuro" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("guarda el tema elegido en localStorage", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    document.documentElement.dataset.theme = "dark";
    window.localStorage.removeItem("theme");
    renderHeader();

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cambiar a tema claro" }));
    expect(window.localStorage.getItem("theme")).toBe("light");
  });

  it("muestra el tema ya aplicado a la página (guardado o del sistema)", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    document.documentElement.dataset.theme = "light";
    renderHeader();

    expect(
      await screen.findByRole("button", { name: "Cambiar a tema oscuro" }),
    ).toBeInTheDocument();
    document.documentElement.dataset.theme = "dark";
  });
});
