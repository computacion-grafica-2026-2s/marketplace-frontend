import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { ProductView } from "@/components/configurator/ProductView";
import { API, errorBody, server } from "@/test/api-mock";
import {
  catalogHandlers,
  extraParameter,
  parameterFixture,
  productFixture,
} from "@/test/catalog-mock";
import { CategoryGrid } from "./CategoryGrid";
import { CategoryProductList } from "./CategoryProductList";
import { ProductImage, usableImageSrc } from "./ProductImage";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
describe("usableImageSrc", () => {
  it("accepts absolute http(s) URLs and absolute paths only", () => {
    expect(usableImageSrc("https://cdn.example.com/a.png")).toBe("https://cdn.example.com/a.png");
    expect(usableImageSrc("/images/a.png")).toBe("/images/a.png");
  });
  it.each([
    null,
    undefined,
    "",
    "   ",
    "products/table-001",
    "table.png",
    "//evil.test/a.png",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
  ])("rejects %j", (value) => {
    expect(usableImageSrc(value)).toBeNull();
  });
});
describe("ProductImage", () => {
  it("renders a neutral placeholder without an image", () => {
    render(<ProductImage reference={null} name="Study table" />);
    expect(screen.getByTestId("image-placeholder")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });
  it("renders the image for a usable URL and falls back when it fails to load", () => {
    render(<ProductImage reference="https://cdn.example.com/a.png" name="Study table" />);
    const img = document.querySelector("img");
    expect(img).toHaveAttribute("src", "https://cdn.example.com/a.png");
    img?.dispatchEvent(new Event("error"));
    return waitFor(() => expect(screen.getByTestId("image-placeholder")).toBeInTheDocument());
  });
});
describe("CategoryGrid (nivel 1: categorías)", () => {
  it("muestra una tarjeta por categoría con su etiqueta y conteo, en orden", async () => {
    const products = [
      { ...productFixture, id: "a", name: "Mesa int", category: "MUEBLE_INTERIOR" },
      { ...productFixture, id: "b", name: "Dron uno", category: "CHASIS_DRON" },
      { ...productFixture, id: "c", name: "Dron dos", category: "CHASIS_DRON" },
    ];
    server.use(...catalogHandlers({ products }).handlers);
    render(<CategoryGrid />);
    const list = await screen.findByRole("list", { name: "Categorías" });
    const cards = within(list).getAllByRole("listitem");
    // Known order: Mueble interior before Chasis dron.
    expect(cards).toHaveLength(2);
    const interior = within(cards[0]!);
    expect(interior.getByRole("link", { name: "Mueble interior" })).toHaveAttribute(
      "href",
      "/categorias/mueble-interior",
    );
    expect(interior.getByText("1 producto")).toBeInTheDocument();
    const dron = within(cards[1]!);
    expect(dron.getByRole("link", { name: "Chasis dron" })).toHaveAttribute(
      "href",
      "/categorias/chasis-dron",
    );
    expect(dron.getByText("2 productos")).toBeInTheDocument();
    // Both categories have a mapped image.
    expect(cards[1]!.querySelector("img")).toHaveAttribute("src", "/categorias/chasis-dron.png");
    expect(cards[0]!.querySelector("img")).toHaveAttribute(
      "src",
      "/categorias/mueble-interior.png",
    );
    expect(within(cards[0]!).queryByTestId("image-placeholder")).not.toBeInTheDocument();
  });
  it("muestra el estado vacío", async () => {
    server.use(...catalogHandlers({ products: [] }).handlers);
    render(<CategoryGrid />);
    expect(await screen.findByText(/No hay productos disponibles/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
  it("muestra el error de la API y reintenta", async () => {
    let fail = true;
    server.use(
      http.get(`${API}/products`, () =>
        fail
          ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Algo falló."), { status: 500 })
          : HttpResponse.json([{ ...productFixture, category: "MUEBLE_INTERIOR" }]),
      ),
    );
    render(<CategoryGrid />);
    expect(await screen.findByText("Algo falló.")).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("link", { name: "Mueble interior" })).toBeInTheDocument();
  });
});
describe("CategoryProductList (nivel 2: productos de una categoría)", () => {
  it("lista solo los productos de la categoría, con medidas por defecto", async () => {
    const products = [
      { ...productFixture, id: "a", name: "Dron uno", category: "CHASIS_DRON" },
      { ...productFixture, id: "b", name: "Mesa int", category: "MUEBLE_INTERIOR" },
    ];
    server.use(...catalogHandlers({ products }).handlers);
    render(<CategoryProductList slug="chasis-dron" />);
    expect(await screen.findByRole("heading", { name: "Chasis dron" })).toBeInTheDocument();
    const list = await screen.findByRole("list", { name: /Productos de Chasis dron/ });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByRole("link", { name: "Dron uno" })).toHaveAttribute(
      "href",
      "/products/a",
    );
    // The numeric defaults appear as measures (parameterFixture has Width 1200 mm, Load, legs).
    expect(within(rows[0]!).getByText(/Width: 1,?200 mm/)).toBeInTheDocument();
    // There is a link back to the categories.
    expect(screen.getByRole("link", { name: /Todas las categorías/ })).toHaveAttribute("href", "/");
  });
  it("muestra el estado vacío cuando la categoría no tiene productos", async () => {
    server.use(
      ...catalogHandlers({ products: [{ ...productFixture, category: "OTRA" }] }).handlers,
    );
    render(<CategoryProductList slug="chasis-dron" />);
    expect(await screen.findByText("No hay productos en esta categoría.")).toBeInTheDocument();
  });
});
describe("ProductView (nivel 3: página de producto)", () => {
  it("abre en el resumen del modelo por defecto y solo pide el destino", async () => {
    server.use(...catalogHandlers({ parameters: [...parameterFixture, extraParameter] }).handlers);
    render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
    expect(await screen.findByRole("heading", { name: "Study table" })).toBeInTheDocument();
    expect(await screen.findByText("Modelo por defecto")).toBeInTheDocument();
    // In summary mode the parameters are read-only, not editable inputs.
    expect(screen.queryByLabelText("Width (mm)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Paint sheen")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Personalizar" })).toBeInTheDocument();
  });
  it("muestra las opciones completas tras elegir Personalizar", async () => {
    server.use(...catalogHandlers({ parameters: [...parameterFixture, extraParameter] }).handlers);
    render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
    await screen.findByRole("heading", { name: "Study table" });
    await userEvent.setup().click(await screen.findByRole("button", { name: "Personalizar" }));
    expect(await screen.findByLabelText("Paint sheen")).toBeInTheDocument();
    expect(screen.getByLabelText("Width (mm)")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Pedir cotización" })).toBeEnabled(),
    );
  });
  it("muestra el estado de no encontrado para un 404", async () => {
    server.use(
      http.get(`${API}/products/:id`, () =>
        HttpResponse.json(errorBody("NOT_FOUND", "Product not found."), { status: 404 }),
      ),
      http.get(`${API}/products/:id/parameters`, () =>
        HttpResponse.json(errorBody("NOT_FOUND", "Product not found."), { status: 404 }),
      ),
    );
    render(<ProductView productId="missing" />);
    expect(await screen.findByText("Producto no encontrado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a las categorías" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });
  it("muestra otros errores con un botón de reintento", async () => {
    server.use(
      http.get(`${API}/products/:id`, () =>
        HttpResponse.json(errorBody("INTERNAL_ERROR", "Server trouble."), { status: 500 }),
      ),
      http.get(`${API}/products/:id/parameters`, () => HttpResponse.json([])),
    );
    render(<ProductView productId={productFixture.id as string} />);
    expect(await screen.findByText("Server trouble.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });
});
