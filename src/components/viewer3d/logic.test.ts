import {
  BoxGeometry,
  Box3,
  Group,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { disposeObject } from "./disposeObject";
import { frameCamera } from "./frameCamera";
import { applyHiddenParts, hasPart, setPartVisible } from "./partVisibility";
import { DEFAULT_VIEW, VIEW_PRESETS, getViewPreset, viewAnnouncement } from "./viewPresets";
import { isWebGLAvailable } from "./webgl";

function buildScene() {
  const scene = new Scene();
  const names = ["Base_Mesa", "Banca_Frontal", "Banca_Trasera"];
  for (const name of names) {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    mesh.name = name;
    scene.add(mesh);
  }
  return scene;
}

describe("viewPresets", () => {
  it("lists the four views in Spanish with unit directions", () => {
    expect(VIEW_PRESETS.map((p) => p.label)).toEqual([
      "Isométrica",
      "Frontal",
      "Superior",
      "Lateral",
    ]);
    for (const preset of VIEW_PRESETS) {
      expect(Math.hypot(...preset.direction)).toBeCloseTo(1, 10);
    }
    expect(DEFAULT_VIEW).toBe("isometric");
  });

  it("matches the PDF 3D orientation in glTF space", () => {
    const [x, y, z] = getViewPreset("front").direction;
    expect([x, y, z]).toEqual([0, 0, 1]);
    const top = getViewPreset("top").direction;
    expect(top[1]).toBeGreaterThan(0.999);
    expect(getViewPreset("side").direction).toEqual([1, 0, 0]);
    const iso = getViewPreset("isometric").direction;
    expect(iso[0]).toBeGreaterThan(0);
    expect(iso[1]).toBeGreaterThan(0);
    expect(iso[2]).toBeGreaterThan(iso[0]);
  });

  it("announces a view in Spanish", () => {
    expect(viewAnnouncement("top")).toBe("Vista superior");
  });
});

describe("frameCamera", () => {
  const box = new Box3(new Vector3(-600, 0, -350), new Vector3(600, 720, 350));
  const input = { box, fovDeg: 35, aspect: 4 / 3, direction: [0, 0, 1] as const };

  it("looks at the centre of the box from the requested direction", () => {
    const frame = frameCamera(input);
    expect(frame.target).toEqual([0, 360, 0]);
    expect(frame.position[0]).toBeCloseTo(0);
    expect(frame.position[1]).toBeCloseTo(360);
    expect(frame.position[2]).toBeCloseTo(frame.distance);
  });

  it("keeps the whole bounding sphere inside the frustum", () => {
    const frame = frameCamera(input);
    const halfAngle = Math.asin(frame.radius / frame.distance);
    expect(halfAngle).toBeLessThan((35 / 2) * (Math.PI / 180));
    expect(frame.near).toBeLessThan(frame.distance - frame.radius);
    expect(frame.far).toBeGreaterThan(frame.distance + frame.radius);
  });

  it("moves further away in a narrow viewport", () => {
    const wide = frameCamera(input);
    const narrow = frameCamera({ ...input, aspect: 0.5 });
    expect(narrow.distance).toBeGreaterThan(wide.distance);
  });

  it("scales with the size of the model", () => {
    const small = frameCamera({
      ...input,
      box: new Box3(new Vector3(0, 0, 0), new Vector3(1, 1, 1)),
    });
    const big = frameCamera({
      ...input,
      box: new Box3(new Vector3(0, 0, 0), new Vector3(10, 10, 10)),
    });
    expect(big.distance / small.distance).toBeCloseTo(10, 6);
  });

  it("falls back to a unit sphere for an empty or invalid box", () => {
    for (const bad of [new Box3(), new Box3(new Vector3(NaN, 0, 0), new Vector3(1, 1, 1))]) {
      const frame = frameCamera({ ...input, box: bad });
      expect(frame.target).toEqual([0, 0, 0]);
      expect(Number.isFinite(frame.distance)).toBe(true);
      expect(frame.position.every(Number.isFinite)).toBe(true);
    }
  });

  it("survives a zero size box and a zero aspect", () => {
    const point = new Box3(new Vector3(5, 5, 5), new Vector3(5, 5, 5));
    const frame = frameCamera({ ...input, box: point, aspect: 0 });
    expect(frame.distance).toBeGreaterThan(0);
    expect(frame.target).toEqual([5, 5, 5]);
  });
});

describe("partVisibility", () => {
  it("hides and shows a node by its exact name", () => {
    const scene = buildScene();
    expect(setPartVisible(scene, "Banca_Frontal", false)).toBe(1);
    expect(scene.getObjectByName("Banca_Frontal")?.visible).toBe(false);
    expect(scene.getObjectByName("Base_Mesa")?.visible).toBe(true);
    expect(setPartVisible(scene, "Banca_Frontal", true)).toBe(1);
    expect(scene.getObjectByName("Banca_Frontal")?.visible).toBe(true);
  });

  it("does not match partial names and reports zero matches", () => {
    const scene = buildScene();
    expect(setPartVisible(scene, "Banca", false)).toBe(0);
    expect(setPartVisible(scene, "banca_frontal", false)).toBe(0);
    expect(scene.children.every((c) => c.visible)).toBe(true);
    expect(hasPart(scene, "Base_Mesa")).toBe(true);
    expect(hasPart(scene, "Otra")).toBe(false);
  });

  it("hides nested children and every node that shares the name", () => {
    const scene = new Scene();
    const group = new Group();
    group.name = "Sombrilla";
    const child = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    group.add(child);
    const twin = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    twin.name = "Sombrilla";
    scene.add(group, twin);
    expect(setPartVisible(scene, "Sombrilla", false)).toBe(2);
    expect(group.visible).toBe(false);
    expect(twin.visible).toBe(false);
    expect(child.visible).toBe(true);
  });

  it("applies a set of hidden parts", () => {
    const scene = buildScene();
    applyHiddenParts(scene, new Set(["Base_Mesa", "Banca_Trasera"]));
    expect(scene.getObjectByName("Base_Mesa")?.visible).toBe(false);
    expect(scene.getObjectByName("Banca_Trasera")?.visible).toBe(false);
    expect(scene.getObjectByName("Banca_Frontal")?.visible).toBe(true);
  });
});

describe("disposeObject", () => {
  it("disposes geometries, materials and textures once", () => {
    const scene = new Scene();
    const geometry = new BoxGeometry();
    const texture = new Texture();
    const material = new MeshStandardMaterial({ map: texture });
    scene.add(new Mesh(geometry, material), new Mesh(geometry, material));
    const geometryDispose = vi.spyOn(geometry, "dispose");
    const materialDispose = vi.spyOn(material, "dispose");
    const textureDispose = vi.spyOn(texture, "dispose");
    disposeObject(scene);
    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
  });

  it("handles material arrays", () => {
    const first = new MeshStandardMaterial();
    const second = new MeshStandardMaterial();
    const spies = [vi.spyOn(first, "dispose"), vi.spyOn(second, "dispose")];
    disposeObject(new Mesh(new BoxGeometry(), [first, second]));
    spies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
  });
});

describe("isWebGLAvailable", () => {
  it("is false in jsdom, which has no WebGL, and does not throw", () => {
    expect(isWebGLAvailable()).toBe(false);
  });

  it("is false when getContext throws", () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(isWebGLAvailable()).toBe(false);
    spy.mockRestore();
  });

  it("is true when a context is returned and releases it", () => {
    const loseContext = vi.fn();
    const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
      getExtension: () => ({ loseContext }),
    })) as never);
    expect(isWebGLAvailable()).toBe(true);
    expect(loseContext).toHaveBeenCalled();
    spy.mockRestore();
  });
});
