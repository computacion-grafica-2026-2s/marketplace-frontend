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
import { ProductGrid } from "./ProductGrid";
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
describe("ProductGrid (dashboard)", () => {
  it("shows exactly the products returned by the API with name and description", async () => {
    const products = [
      { ...productFixture, id: "a", name: "Alpha", description: "First", category: "Furniture" },
      {
        ...productFixture,
        id: "b",
        name: "Beta",
        description: null,
        image_reference: "key-1",
        category: "Furniture",
      },
      { ...productFixture, id: "c", name: "Gamma", description: "Third", category: "Furniture" },
      { ...productFixture, id: "d", name: "Delta", description: "Fourth", category: "Furniture" },
    ];
    server.use(...catalogHandlers({ products }).handlers);
    render(<ProductGrid />);
    // All four share one category, so they appear in a single category list.
    const list = await screen.findByRole("list", { name: "Furniture" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(4);
    expect(within(cards[0]!).getByRole("link", { name: "Alpha" })).toHaveAttribute(
      "href",
      "/products/a",
    );
    expect(within(cards[0]!).getByText("First")).toBeInTheDocument();
    // An opaque image key is not turned into an URL.
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getAllByTestId("image-placeholder")).toHaveLength(4);
  });
  it("groups products into separate category sections in a stable order", async () => {
    const products = [
      { ...productFixture, id: "a", name: "Silla ext", category: "MUEBLE_EXTERIOR" },
      { ...productFixture, id: "b", name: "Mesa int", category: "MUEBLE_INTERIOR" },
      { ...productFixture, id: "c", name: "Dron uno", category: "CHASIS_DRON" },
      { ...productFixture, id: "d", name: "Dron dos", category: "CHASIS_DRON" },
    ];
    server.use(...catalogHandlers({ products }).handlers);
    render(<ProductGrid />);
    // Known categories render in the fixed order: interior, exterior, (musical), dron.
    const headings = await screen.findAllByRole("heading", { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      "Mueble interior",
      "Mueble exterior",
      "Chasis dron",
    ]);
    // The two drones share one list.
    const dron = screen.getByRole("list", { name: "Chasis dron" });
    expect(within(dron).getAllByRole("listitem")).toHaveLength(2);
  });
  it("shows an empty state", async () => {
    server.use(...catalogHandlers({ products: [] }).handlers);
    render(<ProductGrid />);
    expect(await screen.findByText(/No products are available/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
  it("shows the API error and retries", async () => {
    let fail = true;
    const { handlers } = catalogHandlers({});
    server.use(...handlers);
    server.use(
      http.get(`${API}/products`, () =>
        fail
          ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Something broke."), { status: 500 })
          : HttpResponse.json([productFixture]),
      ),
    );
    render(<ProductGrid />);
    expect(await screen.findByText("Something broke.")).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Study table" })).toBeInTheDocument();
  });
  it("shows a network error", async () => {
    server.use(http.get(`${API}/products`, () => HttpResponse.error()));
    render(<ProductGrid />);
    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();
  });
});
describe("ProductView (product page)", () => {
  it("starts on the default-model summary and asks only for the destination", async () => {
    server.use(...catalogHandlers({ parameters: [...parameterFixture, extraParameter] }).handlers);
    render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
    expect(await screen.findByRole("heading", { name: "Study table" })).toBeInTheDocument();
    // Default values are shown read-only, not as editable inputs.
    expect(await screen.findByText("Default model")).toBeInTheDocument();
    expect(screen.queryByLabelText("Width (mm)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Paint sheen")).not.toBeInTheDocument();
    // The default model can be requested as is once the server says it is valid.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Request this model" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Customise" })).toBeInTheDocument();
  });
  it("reveals the full configurator after choosing Customise", async () => {
    server.use(...catalogHandlers({ parameters: [...parameterFixture, extraParameter] }).handlers);
    render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
    await screen.findByRole("heading", { name: "Study table" });
    await userEvent.setup().click(await screen.findByRole("button", { name: "Customise" }));
    expect(await screen.findByLabelText("Paint sheen")).toBeInTheDocument();
    expect(screen.getByLabelText("Width (mm)")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Request quotation" })).toBeEnabled(),
    );
  });
  it("shows a not found state for a 404", async () => {
    server.use(
      http.get(`${API}/products/:id`, () =>
        HttpResponse.json(errorBody("NOT_FOUND", "Product not found."), { status: 404 }),
      ),
      http.get(`${API}/products/:id/parameters`, () =>
        HttpResponse.json(errorBody("NOT_FOUND", "Product not found."), { status: 404 }),
      ),
    );
    render(<ProductView productId="missing" />);
    expect(await screen.findByText("Product not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to products" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });
  it("shows other errors with a retry", async () => {
    server.use(
      http.get(`${API}/products/:id`, () =>
        HttpResponse.json(errorBody("INTERNAL_ERROR", "Server trouble."), { status: 500 }),
      ),
      http.get(`${API}/products/:id/parameters`, () => HttpResponse.json([])),
    );
    render(<ProductView productId={productFixture.id as string} />);
    expect(await screen.findByText("Server trouble.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
