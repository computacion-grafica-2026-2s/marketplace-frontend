import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModelViewer } from "./ModelViewer";
import type { ViewerEngine } from "./viewerEngine";

const webgl = vi.hoisted(() => ({ available: true }));
const engines = vi.hoisted(() => ({ created: [] as unknown[], loadImpl: null as unknown }));

vi.mock("./webgl", () => ({ isWebGLAvailable: () => webgl.available }));
vi.mock("./viewerEngine", () => ({
  createViewerEngine: vi.fn(() => {
    const engine = {
      load: vi.fn((url: string, signal: AbortSignal) =>
        (engines.loadImpl as (u: string, s: AbortSignal) => Promise<void>)(url, signal),
      ),
      setView: vi.fn(),
      resetView: vi.fn(),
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

  it("describes the canvas for assistive technology and explains the gestures", async () => {
    render(<ModelViewer url="https://bucket.test/a.glb" title="Mesa exterior" />);
    const canvas = screen.getByRole("img", { name: "Modelo 3D de Mesa exterior" });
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
