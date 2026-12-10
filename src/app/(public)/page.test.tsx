import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { authHandlers, createState, server } from "@/test/api-mock";
import { catalogHandlers } from "@/test/catalog-mock";
import HomePage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function renderHome() {
  server.use(...catalogHandlers({}).handlers);
  return render(
    <AuthProvider>
      <HomePage />
    </AuthProvider>,
  );
}

describe("página de inicio pública", () => {
  it("sin sesión presenta Nexora, las categorías y las llamadas a la acción", async () => {
    server.use(...authHandlers(createState({ refreshValid: false })));
    renderHome();
    expect(await screen.findByRole("heading", { name: "Productos a tu medida" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver productos" })).toHaveAttribute(
      "href",
      "#categorias",
    );
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Registrarse" })).toHaveAttribute("href", "/register");
    expect(await screen.findByRole("list", { name: "Categorías" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Mis cotizaciones" })).not.toBeInTheDocument();
  });

  it("con sesión saluda por el nombre y enlaza a cotizaciones y pedidos", async () => {
    server.use(...authHandlers(createState({ refreshValid: true })));
    renderHome();
    expect(await screen.findByRole("heading", { name: "Bienvenido, Ada Lovelace" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Mis cotizaciones" })).toHaveAttribute(
      "href",
      "/quotations",
    );
    expect(screen.getByRole("link", { name: "Mis pedidos" })).toHaveAttribute("href", "/orders");
    expect(screen.queryByRole("link", { name: "Registrarse" })).not.toBeInTheDocument();
  });
});
