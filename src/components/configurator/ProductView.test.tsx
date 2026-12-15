import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  VALID,
  catalogHandlers,
  interiorMeasureFixture,
  productFixture,
} from "@/test/catalog-mock";
import { server } from "@/test/api-mock";
import { ProductView } from "./ProductView";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
}));
// jsdom has no WebGL: the three.js viewer is covered by its own tests.
vi.mock("@/components/viewer3d/ModelViewer", () => ({
  ModelViewer: (props: { url: string | null }) =>
    props.url ? <div data-testid="viewer" data-url={props.url} /> : null,
}));

beforeEach(() => {
  nav.push.mockReset();
  nav.replace.mockReset();
});

const PRODUCT_ID = productFixture.id as string;

/** The server echoes the received configuration as valid, so the model request carries it. */
function renderProduct() {
  const { mock, handlers } = catalogHandlers({
    parameters: interiorMeasureFixture,
    validate: (configuration) => ({
      ...VALID,
      normalized_configuration: configuration as Record<string, string | boolean>,
    }),
  });
  server.use(...handlers);
  render(<ProductView productId={PRODUCT_ID} validationDelayMs={10} />);
  return { mock, user: userEvent.setup() };
}

async function openEditor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Personalizar" }));
}

describe("ProductView free measures", () => {
  it("renders largo and ancho as numeric inputs with their cm range, step 1 and a slider", async () => {
    const { user } = renderProduct();
    await openEditor(user);

    const largo = screen.getByLabelText("Largo (cm)");
    expect(largo).toHaveAttribute("type", "number");
    expect(largo).toHaveValue(160);
    expect(largo).toHaveAttribute("min", "80");
    expect(largo).toHaveAttribute("max", "200");
    expect(largo).toHaveAttribute("step", "1");
    expect(largo).toHaveAccessibleDescription(expect.stringContaining("cm"));

    const ancho = screen.getByLabelText("Ancho (cm)");
    expect(ancho).toHaveAttribute("type", "number");
    expect(ancho).toHaveValue(60);
    expect(ancho).toHaveAttribute("min", "40");
    expect(ancho).toHaveAttribute("max", "100");
    expect(ancho).toHaveAttribute("step", "1");

    // Each measure has a range slider next to its number input.
    const largoSlider = screen.getByLabelText("Control deslizante de Largo");
    const anchoSlider = screen.getByLabelText("Control deslizante de Ancho");
    expect(largoSlider).toHaveAttribute("type", "range");
    expect(anchoSlider).toHaveAttribute("type", "range");
    expect(largoSlider).toHaveAttribute("step", "1");
  });

  it("requests the on-demand model for the default measures and again when a measure changes", async () => {
    const { mock, user } = renderProduct();

    // The default configuration (160 x 60) is validated and its 3D model requested.
    await waitFor(() => expect(mock.modelBodies).toHaveLength(1));
    expect(mock.modelBodies[0]).toMatchObject({ configuration: { largo: "160", ancho: "60" } });

    await openEditor(user);
    const largo = screen.getByLabelText("Largo (cm)");
    await user.clear(largo);
    await user.type(largo, "180");

    // Changing largo to another in-range value sends a new POST with the updated configuration.
    await waitFor(() =>
      expect(mock.modelBodies.at(-1)).toMatchObject({
        configuration: { largo: "180", ancho: "60" },
      }),
    );
    expect(mock.modelBodies.length).toBeGreaterThanOrEqual(2);
  });
});
