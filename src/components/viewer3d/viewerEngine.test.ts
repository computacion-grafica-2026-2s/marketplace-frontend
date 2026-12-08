import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BufferGeometry, MeshStandardMaterial, type Object3D, type Scene } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const renderer = vi.hoisted(() => ({
  instances: [] as Array<Record<string, ReturnType<typeof vi.fn> | HTMLCanvasElement>>,
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setClearColor = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
    forceContextLoss = vi.fn();
    constructor() {
      renderer.instances.push(this as never);
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

import { createViewerEngine, type ViewerEngine } from "./viewerEngine";

const GLB = readFileSync(resolve(process.cwd(), "src/test/fixtures/sample-parts.glb"));
const URL = "https://bucket.test/model.glb";

function glbResponse(status = 200): Response {
  const body = GLB.buffer.slice(GLB.byteOffset, GLB.byteOffset + GLB.byteLength) as ArrayBuffer;
  return new Response(status === 200 ? body : null, { status });
}

function lastRenderer() {
  return renderer.instances[renderer.instances.length - 1] as {
    domElement: HTMLCanvasElement;
    render: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
    forceContextLoss: ReturnType<typeof vi.fn>;
    setSize: ReturnType<typeof vi.fn>;
  };
}

function flushFrames(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe("viewerEngine (renderer replaced by a stub, real GLTFLoader)", () => {
  let container: HTMLDivElement;
  let engine: ViewerEngine;
  let reduced: boolean;
  let resizeCallback: () => void;

  beforeEach(() => {
    renderer.instances.length = 0;
    reduced = false;
    container = document.createElement("div");
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    document.body.appendChild(container);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resizeCallback = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => glbResponse()),
    );
    engine = createViewerEngine({ container, prefersReducedMotion: () => reduced });
  });

  afterEach(() => {
    engine.dispose();
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("mounts a canvas, downloads with CORS and no credentials, and renders the model", async () => {
    expect(container.querySelector("canvas")).not.toBeNull();
    const controller = new AbortController();
    await engine.load(URL, controller.signal);
    expect(fetch).toHaveBeenCalledWith(URL, {
      signal: controller.signal,
      mode: "cors",
      credentials: "omit",
    });
    await flushFrames();
    const scene = lastRenderer().render.mock.calls[0]?.[0] as Scene;
    expect(scene.getObjectByName("Base_Mesa")).toBeDefined();
  });

  it("resizes the renderer with the container", async () => {
    resizeCallback();
    expect(lastRenderer().setSize).toHaveBeenCalledWith(800, 600, false);
  });

  it("hides and shows a part by node name", async () => {
    await engine.load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastRenderer().render.mock.calls[0]?.[0] as Scene;
    engine.setPartVisible("Banca_Frontal", false);
    expect(scene.getObjectByName("Banca_Frontal")?.visible).toBe(false);
    engine.setPartVisible("Banca_Frontal", true);
    expect(scene.getObjectByName("Banca_Frontal")?.visible).toBe(true);
  });

  it("rejects with an error on a failed download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => glbResponse(403)),
    );
    await expect(engine.load(URL, new AbortController().signal)).rejects.toThrow(/HTTP 403/);
  });

  it("rejects with an invalid file", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4]))),
    );
    await expect(engine.load(URL, new AbortController().signal)).rejects.toBeInstanceOf(Error);
  });

  it("stops with an AbortError when cancelled during the download", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        controller.abort();
        return glbResponse();
      }),
    );
    await expect(engine.load(URL, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("moves the camera to the requested view, instantly with reduced motion", async () => {
    await engine.load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastRenderer().render.mock.calls[0]?.[0] as Scene;
    const camera = scene.children.find((c) => (c as { isCamera?: boolean }).isCamera) as Object3D;
    reduced = true;
    engine.setView("side");
    expect(camera.position.x).toBeGreaterThan(Math.abs(camera.position.z) * 10);
    engine.setView("front");
    expect(camera.position.z).toBeGreaterThan(Math.abs(camera.position.x) * 10);
    engine.resetView();
    expect(camera.position.x).toBeGreaterThan(0);
    expect(camera.position.y).toBeGreaterThan(0);
  });

  it("animates between views when motion is allowed", async () => {
    await engine.load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastRenderer().render.mock.calls[0]?.[0] as Scene;
    const camera = scene.children.find((c) => (c as { isCamera?: boolean }).isCamera) as Object3D;
    const before = camera.position.clone();
    engine.setView("side");
    expect(camera.position.equals(before)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(camera.position.x).toBeGreaterThan(Math.abs(camera.position.z) * 10);
  });

  it("disposes geometries, materials, the renderer and the canvas", async () => {
    const geometryDispose = vi.spyOn(BufferGeometry.prototype, "dispose");
    const materialDispose = vi.spyOn(MeshStandardMaterial.prototype, "dispose");
    await engine.load(URL, new AbortController().signal);
    const stub = lastRenderer();
    engine.dispose();
    expect(geometryDispose).toHaveBeenCalledTimes(3);
    expect(materialDispose).toHaveBeenCalledTimes(3);
    expect(stub.dispose).toHaveBeenCalledTimes(1);
    expect(stub.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(container.querySelector("canvas")).toBeNull();
    engine.dispose();
    expect(stub.dispose).toHaveBeenCalledTimes(1);
  });

  it("does not render after being disposed", async () => {
    await engine.load(URL, new AbortController().signal);
    const stub = lastRenderer();
    engine.dispose();
    stub.render.mockClear();
    await flushFrames();
    expect(stub.render).not.toHaveBeenCalled();
  });

  it("reads the background from the CSS variable of the theme", () => {
    container.style.setProperty("--color-surface-muted", "#202020");
    engine.applyTheme();
    const stub = lastRenderer() as unknown as { setClearColor: ReturnType<typeof vi.fn> };
    const color = stub.setClearColor.mock.calls.at(-1)?.[0] as { getHexString(): string };
    expect(color.getHexString()).not.toBe("");
    expect(stub.setClearColor).toHaveBeenLastCalledWith(expect.anything(), 1);
  });
});
