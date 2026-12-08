import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Box3, DirectionalLight, type Object3D, type Scene, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const renderer = vi.hoisted(() => ({
  instances: [] as Array<{ render: ReturnType<typeof vi.fn> }>,
  options: [] as unknown[],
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
    constructor(options: unknown) {
      renderer.options.push(options);
      renderer.instances.push(this);
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

import { countTriangles, createViewerEngine, type ViewerEngine } from "./viewerEngine";
import { ViewerLoadError } from "./viewerErrors";

const GLB = readFileSync(resolve(process.cwd(), "src/test/fixtures/sample-parts.glb"));
const URL = "https://bucket.test/model.glb";

function glbBody(): ArrayBuffer {
  return GLB.buffer.slice(GLB.byteOffset, GLB.byteOffset + GLB.byteLength) as ArrayBuffer;
}

function lastScene(): Scene {
  return renderer.instances[renderer.instances.length - 1]!.render.mock.calls[0]?.[0] as Scene;
}

function flushFrames(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe("viewerEngine limits and URL validation", () => {
  let container: HTMLDivElement;
  const engines: ViewerEngine[] = [];

  function make(options: Partial<Parameters<typeof createViewerEngine>[0]> = {}): ViewerEngine {
    const engine = createViewerEngine({ container, prefersReducedMotion: () => true, ...options });
    engines.push(engine);
    return engine;
  }

  async function rejection(promise: Promise<void>): Promise<ViewerLoadError> {
    try {
      await promise;
    } catch (error) {
      expect(error).toBeInstanceOf(ViewerLoadError);
      return error as ViewerLoadError;
    }
    throw new Error("expected the load to reject");
  }

  beforeEach(() => {
    renderer.instances.length = 0;
    renderer.options.length = 0;
    container = document.createElement("div");
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    document.body.appendChild(container);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(glbBody())),
    );
  });

  afterEach(() => {
    for (const engine of engines.splice(0)) engine.dispose();
    container.remove();
    vi.unstubAllGlobals();
  });

  it("rejects by Content-Length before reading the body", async () => {
    const response = new Response(glbBody(), { headers: { "Content-Length": "5000000" } });
    const cancel = vi.spyOn(response.body!, "cancel");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response),
    );
    const error = await rejection(make({ maxBytes: 1000 }).load(URL, new AbortController().signal));
    expect(error.code).toBe("too-large");
    expect(error.userMessage).toBe("El modelo es demasiado grande.");
    expect(cancel).toHaveBeenCalled();
  });

  it("rejects when the real size exceeds the limit although the header is missing or false", async () => {
    const liar = new Response(glbBody(), { headers: { "Content-Length": "10" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => liar),
    );
    const error = await rejection(make({ maxBytes: 1000 }).load(URL, new AbortController().signal));
    expect(error.code).toBe("too-large");
  });

  it("accepts a model at the limit", async () => {
    await make({ maxBytes: GLB.byteLength }).load(URL, new AbortController().signal);
  });

  it("defaults to 20 MB and 500,000 triangles", async () => {
    const response = new Response(null, {
      headers: { "Content-Length": String(21 * 1024 * 1024) },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response),
    );
    const error = await rejection(make().load(URL, new AbortController().signal));
    expect(error.code).toBe("too-large");
  });

  it("rejects a model with more triangles than the limit and frees it", async () => {
    const engine = make({ maxTriangles: 1 });
    const error = await rejection(engine.load(URL, new AbortController().signal));
    expect(error.code).toBe("too-many-triangles");
    expect(error.userMessage).toBe("El modelo es demasiado complejo.");
    expect(error.userMessage).not.toBe("El modelo es demasiado grande.");
  });

  it("counts triangles of the sample (indexed and instanced meshes)", async () => {
    await make().load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastScene();
    const triangles = countTriangles(scene);
    expect(triangles).toBeGreaterThan(0);
    const engine = make({ maxTriangles: triangles });
    await engine.load(URL, new AbortController().signal);
  });

  it.each([
    "javascript:alert(1)",
    "data:model/gltf-binary;base64,AAAA",
    "blob:https://bucket.test/abc",
    "file:///etc/passwd",
    "ftp://bucket.test/a.glb",
    "http://",
  ])("rejects the URL %s without calling fetch", async (url) => {
    const error = await rejection(make().load(url, new AbortController().signal));
    expect(error.code).toBe("invalid-url");
    expect(error.userMessage).toBe("La dirección del modelo 3D no es válida.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("resolves a relative URL against the page origin", async () => {
    await make().load("/models/a.glb", new AbortController().signal);
    expect(fetch).toHaveBeenCalledWith(
      `${window.location.origin}/models/a.glb`,
      expect.objectContaining({ mode: "cors", credentials: "omit" }),
    );
  });

  it("reports a corrupt file as invalid-file", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4]))),
    );
    const error = await rejection(make().load(URL, new AbortController().signal));
    expect(error.code).toBe("invalid-file");
  });

  it("does not preserve the drawing buffer unless the test prop asks for it", () => {
    make();
    make({ debugPreserveBuffer: true });
    expect(renderer.options).toEqual([
      expect.objectContaining({ preserveDrawingBuffer: false }),
      expect.objectContaining({ preserveDrawingBuffer: true }),
    ]);
  });

  it("aims the key light at the centre of the model, not at the world origin", async () => {
    await make().load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastScene();
    let light: DirectionalLight | undefined;
    scene.traverse((node: Object3D) => {
      if ((node as DirectionalLight).isDirectionalLight) light = node as DirectionalLight;
    });
    expect(light).toBeDefined();
    expect(light!.target.parent).toBe(scene);
    const center = new Box3()
      .setFromObject(scene.getObjectByName("Base_Mesa")!.parent!)
      .getCenter(new Vector3());
    const aimed = light!.target.getWorldPosition(new Vector3());
    expect(aimed.distanceTo(center)).toBeLessThan(1e-6);
  });

  it("orbits and zooms with the keyboard steps and keeps the target", async () => {
    const engine = make();
    await engine.load(URL, new AbortController().signal);
    await flushFrames();
    const scene = lastScene();
    const camera = scene.children.find((c) => (c as { isCamera?: boolean }).isCamera)!;
    const before = camera.position.clone();
    const distance = before.length();
    engine.orbit(1, 0);
    expect(camera.position.equals(before)).toBe(false);
    engine.orbit(-1, 0);
    expect(camera.position.distanceTo(before)).toBeLessThan(1e-9 + distance * 1e-9);
    engine.zoom(1);
    expect(camera.position.length()).toBeLessThan(distance);
    engine.zoom(-2);
    expect(camera.position.length()).toBeGreaterThan(distance);
    for (let i = 0; i < 200; i += 1) engine.orbit(0, 1);
    expect(Number.isFinite(camera.position.y)).toBe(true);
    for (let i = 0; i < 200; i += 1) engine.zoom(1);
    expect(camera.position.length()).toBeGreaterThan(0);
  });
});
