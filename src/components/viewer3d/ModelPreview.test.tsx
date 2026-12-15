import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProductModel } from "@/lib/api/types";
import type { ModelPreview as ModelPreviewState } from "@/lib/catalog/useModelPreview";
import { GENERATING_NOTICE, ModelPreview, PDF_VIEWER_NOTE, UPDATING_NOTICE } from "./ModelPreview";

// jsdom has no WebGL: the viewer engine is covered by its own tests. Here we only check which
// state the preview renders, so a light stand-in that echoes its props is enough.
vi.mock("./ModelViewer", () => ({
  ModelViewer: (props: { url: string | null; title: string; notice?: string | null }) =>
    props.url ? (
      <div data-testid="viewer" data-url={props.url} data-notice={props.notice ?? undefined} />
    ) : null,
}));

const MODEL: ProductModel = {
  catalog_version: "20261215T080000Z-abc1234",
  glb_url: "https://bucket.test/ondemand/desk/160x60.glb?sig=1",
  poster_url: "https://bucket.test/ondemand/desk/160x60.jpg?sig=1",
  expires_at: new Date(Date.now() + 900_000).toISOString(),
  parts: [{ name: "Tablero", label: "Tablero" }],
};

function state(overrides: Partial<ModelPreviewState>): ModelPreviewState {
  return {
    status: "idle",
    model: null,
    refreshing: false,
    error: null,
    retry: vi.fn(),
    reportViewerError: vi.fn(),
    ...overrides,
  };
}

const FALLBACK = <div data-testid="fallback">imagen del producto</div>;

function renderPreview(preview: ModelPreviewState) {
  return render(<ModelPreview preview={preview} title="Escritorio" fallback={FALLBACK} />);
}

describe("ModelPreview", () => {
  it("shows the 'Generando la vista 3D…' status and keeps the fallback while the first model is generated", () => {
    renderPreview(state({ status: "loading" }));
    expect(screen.getByText(GENERATING_NOTICE)).toBeInTheDocument();
    // The spinner renders a role="status" live region that announces the copy to screen readers.
    const live = screen.getByRole("status");
    expect(within(live).getByText(GENERATING_NOTICE)).toBeInTheDocument();
    // The page is not empty: the fallback image is still shown.
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    // No viewer yet (no model) and no updating notice.
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();
    expect(screen.queryByText(UPDATING_NOTICE)).not.toBeInTheDocument();
  });

  it("shows the viewer with the UPDATING_NOTICE while a newer configuration is being requested", () => {
    renderPreview(state({ status: "ready", model: MODEL, refreshing: true }));
    const viewer = screen.getByTestId("viewer");
    expect(viewer).toHaveAttribute("data-url", MODEL.glb_url);
    expect(viewer).toHaveAttribute("data-notice", UPDATING_NOTICE);
    // The copy is also mirrored for sighted users next to the viewer.
    expect(screen.getByText(UPDATING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(GENERATING_NOTICE)).not.toBeInTheDocument();
  });

  it("shows the ready viewer with no notice when it is not refreshing", () => {
    renderPreview(state({ status: "ready", model: MODEL, refreshing: false }));
    const viewer = screen.getByTestId("viewer");
    expect(viewer).toHaveAttribute("data-url", MODEL.glb_url);
    expect(viewer).not.toHaveAttribute("data-notice");
    expect(screen.queryByText(UPDATING_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByText(GENERATING_NOTICE)).not.toBeInTheDocument();
    expect(screen.getByText(PDF_VIEWER_NOTE)).toBeInTheDocument();
  });

  it("shows a recoverable alert with the fallback when the model service fails", () => {
    const retry = vi.fn();
    renderPreview(state({ status: "error", error: new Error("boom"), retry }));
    expect(screen.getByText("No se pudo cargar la vista 3D")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expect(screen.queryByText(GENERATING_NOTICE)).not.toBeInTheDocument();
  });

  it("renders only the fallback for the idle and unavailable states", () => {
    const { rerender } = renderPreview(state({ status: "idle" }));
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expect(screen.queryByText(GENERATING_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();

    rerender(
      <ModelPreview
        preview={state({ status: "unavailable" })}
        title="Escritorio"
        fallback={FALLBACK}
      />,
    );
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("viewer")).not.toBeInTheDocument();
  });
});
