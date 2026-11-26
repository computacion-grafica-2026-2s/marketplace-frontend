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
      { ...productFixture, id: "a", name: "Alpha", description: "First" },
      { ...productFixture, id: "b", name: "Beta", description: null, image_reference: "key-1" },
      { ...productFixture, id: "c", name: "Gamma", description: "Third" },
      { ...productFixture, id: "d", name: "Delta", description: "Fourth" },
    ];
    server.use(...catalogHandlers({ products }).handlers);
    render(<ProductGrid />);
    const list = await screen.findByRole("list", { name: "Products" });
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
  it("loads the product and generates the configurator from the API parameters", async () => {
    server.use(...catalogHandlers({ parameters: [...parameterFixture, extraParameter] }).handlers);
    render(<ProductView productId={productFixture.id as string} validationDelayMs={10} />);
    expect(await screen.findByRole("heading", { name: "Study table" })).toBeInTheDocument();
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
