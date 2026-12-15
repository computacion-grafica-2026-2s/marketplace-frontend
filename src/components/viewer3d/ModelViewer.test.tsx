import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModelViewer } from "./ModelViewer";
import type { ViewerEngine } from "./viewerEngine";
import { ViewerLoadError } from "./viewerErrors";

const webgl = vi.hoisted(() => ({ available: true }));
const engines = vi.hoisted(() => ({
  created: [] as unknown[],
  loadImpl: null as unknown,
  createError: null as Error | null,
}));

vi.mock("./webgl", () => ({ isWebGLAvailable: () => webgl.available }));
vi.mock("./viewerEngine", () => ({
  createViewerEngine: vi.fn(() => {
    if (engines.createError) throw engines.createError;
    const engine = {
      load: vi.fn((url: string, signal: AbortSignal) =>
        (engines.loadImpl as (u: string, s: AbortSignal) => Promise<void>)(url, signal),
      ),
      setView: vi.fn(),
      resetView: vi.fn(),
      orbit: vi.fn(),
      zoom: vi.fn(),
      setPartVisible: vi.fn(),
      applyTheme: vi.fn(),
      dispose: vi.fn(),
    };
    engines.created.push(engine);
    return engine;
  }),
}));

const PARTS = [
  { name: "Base_Mesa", label: "Base de la mesa" },
  { name: "Banca_Frontal", label: "Banca delantera" },
  { name: "Tornillo", label: "" },
];

function engineAt(index: number): { [K in keyof ViewerEngine]: ReturnType<typeof vi.fn> } {
  return engines.created[index] as never;
}

beforeEach(() => {
  webgl.available = true;
  engines.created.length = 0;
  engines.createError = null;
  engines.loadImpl = () => Promise.resolve();
});

describe("ModelViewer", () => {
  it("renders nothing when url is null", () => {
    const { container } = render(<ModelViewer url={null} title="Mesa" />);
    expect(container).toBeEmptyDOMElement();
    expect(engines.created).toHaveLength(0);
  });

  it("shows an accessible spinner while loading and then the controls", async () => {
    let finish: () => void = () => {};
    engines.loadImpl = () => new Promise<void>((resolve) => (finish = resolve));
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa exterior" parts={PARTS} />);
    expect(await screen.findByText("Cargando modelo 3D…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Frontal" })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
    expect(screen.queryByText("Cargando modelo 3D…")).not.toBeInTheDocument();
  });

  it("announces a notice through its single live region and then drops the old announcement", async () => {
    const user = userEvent.setup();
    const url = "https://bucket.test/a.glb";
    const { rerender } = render(<ModelViewer url={url} title="Mesa" parts={PARTS} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Frontal" }));
    expect(screen.getByRole("status")).toHaveTextContent(/\S/);
    rerender(
      <ModelViewer url={url} title="Mesa" parts={PARTS} notice="Actualizando la vista 3D…" />,
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Actualizando la vista 3D…");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    rerender(<ModelViewer url={url} title="Mesa" parts={PARTS} notice={null} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
  it("describes the canvas for assistive technology and explains the gestures", async () => {
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa exterior" />);
    const canvas = screen.getByRole("group", { name: "Modelo 3D de Mesa exterior" });
    const help = document.getElementById(canvas.getAttribute("aria-describedby") ?? "");
    expect(help).toHaveTextContent(/Arrastra para girar/);
    expect(help).toHaveTextContent(/rueda/);
    expect(help).toHaveTextContent(/dos dedos/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
  });

  it("lists the parts with a checkbox each and falls back to the name without a label", async () => {
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" parts={PARTS} />);
    const group = screen.getByRole("group", { name: "Piezas" });
    expect(group.tagName).toBe("FIELDSET");
    await waitFor(() => expect(screen.getByLabelText("Base de la mesa")).toBeEnabled());
    expect(screen.getByLabelText("Banca delantera")).toBeChecked();
    expect(screen.getByLabelText("Tornillo")).toBeChecked();
  });

  it("hides and shows parts by their exact node name", async () => {
    const user = userEvent.setup();
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" parts={PARTS} />);
    const checkbox = await screen.findByLabelText("Banca delantera");
    await waitFor(() => expect(checkbox).toBeEnabled());
    await user.click(checkbox);
    expect(engineAt(0)["setPartVisible"]).toHaveBeenLastCalledWith("Banca_Frontal", false);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText("Banca delantera: oculta")).toBeInTheDocument();
    await user.click(checkbox);
    expect(engineAt(0)["setPartVisible"]).toHaveBeenLastCalledWith("Banca_Frontal", true);
    await user.click(screen.getByLabelText("Tornillo"));
    expect(engineAt(0)["setPartVisible"]).toHaveBeenLastCalledWith("Tornillo", false);
  });

  it("has no parts panel without parts", async () => {
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Lateral" })).toBeEnabled());
    expect(screen.queryByRole("group", { name: "Piezas" })).not.toBeInTheDocument();
  });

  it("changes view with the buttons, marks the active one and announces it", async () => {
    const user = userEvent.setup();
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    const buttons = ["Isométrica", "Frontal", "Superior", "Lateral"];
    for (const name of buttons) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    await waitFor(() => expect(screen.getByRole("button", { name: "Superior" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Isométrica" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Superior" }));
    expect(engineAt(0)["setView"]).toHaveBeenLastCalledWith("top");
    expect(screen.getByRole("button", { name: "Superior" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Vista superior")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restablecer vista" }));
    expect(engineAt(0)["resetView"]).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Isométrica" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Vista restablecida")).toBeInTheDocument();
  });

  it("shows a Spanish message and the poster with alt text when the load fails", async () => {
    engines.loadImpl = () => Promise.reject(new Error("HTTP 403"));
    const onError = vi.fn();
    render(
      <ModelViewer
        url="https://bucket.test/a.glb"
        posterUrl="https://bucket.test/a.jpg"
        title="Mesa exterior"
        onError={onError}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo cargar el modelo 3D");
    expect(screen.getByRole("img", { name: "Vista previa de Mesa exterior" })).toHaveAttribute(
      "src",
      "https://bucket.test/a.jpg",
    );
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(engineAt(0)["dispose"]).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Frontal" })).not.toBeInTheDocument();
  });

  it("shows only the message when the load fails and there is no poster", async () => {
    engines.loadImpl = () => Promise.reject(new Error("boom"));
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders a GLB-only model (poster_url null) without a poster image", async () => {
    // On-demand models have no poster: posterUrl arrives as null and the viewer still shows the GLB.
    render(<ModelViewer url="https://bucket.test/a.glb" posterUrl={null} title="Mesa" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
    expect(engineAt(0)["load"]).toHaveBeenCalledWith(
      "https://bucket.test/a.glb",
      expect.anything(),
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("shows only the message when the load fails and the poster is null", async () => {
    engines.loadImpl = () => Promise.reject(new Error("boom"));
    render(<ModelViewer url="https://bucket.test/a.glb" posterUrl={null} title="Mesa" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("without WebGL shows the message and the poster, and never creates an engine", async () => {
    webgl.available = false;
    const onError = vi.fn();
    render(
      <ModelViewer
        url="https://bucket.test/a.glb"
        posterUrl="https://bucket.test/a.jpg"
        title="Mesa"
        onError={onError}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("WebGL no está disponible");
    expect(screen.getByRole("img", { name: "Vista previa de Mesa" })).toBeInTheDocument();
    expect(engines.created).toHaveLength(0);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("releases the engine and aborts the download on unmount", async () => {
    let signal: AbortSignal | undefined;
    engines.loadImpl = (_url: string, s: AbortSignal) => {
      signal = s;
      return new Promise<void>(() => {});
    };
    const { unmount } = render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    await waitFor(() => expect(engines.created).toHaveLength(1));
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
    expect(engineAt(0)["dispose"]).toHaveBeenCalledTimes(1);
  });

  it("disposes the previous engine and starts a new load when the url changes", async () => {
    const signals: AbortSignal[] = [];
    engines.loadImpl = (_url: string, s: AbortSignal) => {
      signals.push(s);
      return Promise.resolve();
    };
    const { rerender } = render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
    rerender(<ModelViewer url="https://bucket.test/b.glb" title="Mesa" />);
    await waitFor(() => expect(engines.created).toHaveLength(2));
    expect(engineAt(0)["dispose"]).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(engineAt(1)["load"]).toHaveBeenCalledWith("https://bucket.test/b.glb", signals[1]);
    expect(engineAt(1)["dispose"]).not.toHaveBeenCalled();
  });

  it("shows the WebGL message with the poster when the renderer cannot be created", async () => {
    engines.createError = new Error("Error creating WebGL context");
    const onError = vi.fn();
    render(
      <ModelViewer
        url="https://bucket.test/a.glb"
        posterUrl="https://bucket.test/a.jpg"
        title="Mesa"
        onError={onError}
      />,
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("WebGL no está disponible");
    expect(alert).not.toHaveTextContent("No se pudo cargar");
    expect(screen.getByRole("img", { name: "Vista previa de Mesa" })).toBeInTheDocument();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["too-large", "El modelo es demasiado grande."],
    ["too-many-triangles", "El modelo es demasiado complejo."],
    ["invalid-url", "La dirección del modelo 3D no es válida."],
    ["invalid-file", "El archivo del modelo 3D no es válido."],
  ] as const)("shows the specific Spanish message for %s", async (code, message) => {
    engines.loadImpl = () => Promise.reject(new ViewerLoadError(code));
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("passes the limits and the test flag to the engine", async () => {
    const { createViewerEngine } = await import("./viewerEngine");
    render(
      <ModelViewer
        url="https://bucket.test/a.glb"
        title="Mesa"
        maxBytes={1234}
        maxTriangles={99}
        debugPreserveBuffer
      />,
    );
    await waitFor(() => expect(createViewerEngine).toHaveBeenCalled());
    expect(vi.mocked(createViewerEngine).mock.calls.at(-1)?.[0]).toMatchObject({
      maxBytes: 1234,
      maxTriangles: 99,
      debugPreserveBuffer: true,
    });
  });

  it.each([
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "blob:https://bucket.test/x",
    "ftp://bucket.test/a.jpg",
  ])("does not render the poster %s in an img", async (posterUrl) => {
    engines.loadImpl = () => Promise.reject(new Error("boom"));
    render(<ModelViewer url="https://bucket.test/a.glb" posterUrl={posterUrl} title="Mesa" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("accepts a relative poster", async () => {
    engines.loadImpl = () => Promise.reject(new Error("boom"));
    render(<ModelViewer url="https://bucket.test/a.glb" posterUrl="/posters/a.jpg" title="Mesa" />);
    const poster = await screen.findByRole("img", { name: "Vista previa de Mesa" });
    expect(poster).toHaveAttribute("src", `${window.location.origin}/posters/a.jpg`);
  });

  describe("keyboard", () => {
    async function focusedViewer() {
      const user = userEvent.setup();
      render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
      const canvas = screen.getByRole("group", { name: "Modelo 3D de Mesa" });
      await waitFor(() => expect(screen.getByRole("button", { name: "Frontal" })).toBeEnabled());
      await user.tab();
      expect(canvas).toHaveFocus();
      return { user, canvas };
    }

    it("makes the canvas focusable and announces the keys on focus", async () => {
      const { canvas } = await focusedViewer();
      expect(canvas).toHaveAttribute("tabindex", "0");
      expect(screen.getByRole("status")).toHaveTextContent(/Flechas para girar/);
      expect(screen.getByRole("status")).toHaveTextContent(/Inicio/);
    });

    it("documents the keyboard in the help text", () => {
      render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
      expect(document.querySelector(".viewer3d-help")).toHaveTextContent(/teclado/);
    });

    it("orbits with the arrow keys", async () => {
      const { user } = await focusedViewer();
      const engine = engineAt(0);
      await user.keyboard("{ArrowLeft}");
      expect(engine["orbit"]).toHaveBeenLastCalledWith(-1, 0);
      await user.keyboard("{ArrowRight}");
      expect(engine["orbit"]).toHaveBeenLastCalledWith(1, 0);
      await user.keyboard("{ArrowUp}");
      expect(engine["orbit"]).toHaveBeenLastCalledWith(0, -1);
      await user.keyboard("{ArrowDown}");
      expect(engine["orbit"]).toHaveBeenLastCalledWith(0, 1);
    });

    it("zooms with + and -", async () => {
      const { user } = await focusedViewer();
      await user.keyboard("+");
      expect(engineAt(0)["zoom"]).toHaveBeenLastCalledWith(1);
      await user.keyboard("-");
      expect(engineAt(0)["zoom"]).toHaveBeenLastCalledWith(-1);
      expect(screen.getByRole("status")).toHaveTextContent("Alejando");
    });

    it("resets the view with Home and 0", async () => {
      const { user } = await focusedViewer();
      await user.keyboard("{Home}");
      await user.keyboard("0");
      expect(engineAt(0)["resetView"]).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Vista restablecida")).toBeInTheDocument();
    });

    it("switches the preset view with 1 to 4", async () => {
      const { user } = await focusedViewer();
      const expected = ["isometric", "front", "top", "side"];
      for (const [index, id] of expected.entries()) {
        await user.keyboard(String(index + 1));
        expect(engineAt(0)["setView"]).toHaveBeenLastCalledWith(id);
      }
      expect(screen.getByRole("button", { name: "Lateral" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    it("does not trap Tab and ignores keys with modifiers or unknown keys", async () => {
      const { user, canvas } = await focusedViewer();
      await user.keyboard("{Control>}+{/Control}");
      await user.keyboard("5a{Enter}");
      expect(engineAt(0)["zoom"]).not.toHaveBeenCalled();
      expect(engineAt(0)["setView"]).not.toHaveBeenCalled();
      const prevented = fireEvent.keyDown(canvas, { key: "Tab" });
      expect(prevented).toBe(true);
      await user.tab();
      expect(screen.getByRole("button", { name: "Isométrica" })).toHaveFocus();
    });

    it("prevents the page scroll for handled keys only", async () => {
      const { canvas } = await focusedViewer();
      expect(fireEvent.keyDown(canvas, { key: "ArrowDown" })).toBe(false);
      expect(fireEvent.keyDown(canvas, { key: "x" })).toBe(true);
    });

    it("ignores keys while the model is loading", () => {
      engines.loadImpl = () => new Promise<void>(() => {});
      render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa" />);
      const canvas = screen.getByRole("group", { name: "Modelo 3D de Mesa" });
      expect(fireEvent.keyDown(canvas, { key: "ArrowLeft" })).toBe(true);
    });
  });

  it("does not report an error for a load cancelled by unmount", async () => {
    let reject: (e: Error) => void = () => {};
    engines.loadImpl = () => new Promise<void>((_, r) => (reject = r));
    const onError = vi.fn();
    const { unmount } = render(
      <ModelViewer url="https://bucket.test/a.glb" title="Mesa" onError={onError} />,
    );
    await waitFor(() => expect(engines.created).toHaveLength(1));
    unmount();
    reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    await Promise.resolve();
    expect(onError).not.toHaveBeenCalled();
  });
});
