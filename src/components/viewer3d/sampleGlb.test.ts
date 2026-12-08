// @vitest-environment node
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { setPartVisible } from "./partVisibility";

const FIXTURE = resolve(process.cwd(), "src/test/fixtures/sample-parts.glb");

function load(): Promise<Object3D> {
  const bytes = readFileSync(FIXTURE);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new GLTFLoader().parseAsync(arrayBuffer as ArrayBuffer, "").then((gltf) => gltf.scene);
}

describe("sample GLB fixture", () => {
  it("is tiny", () => {
    expect(statSync(FIXTURE).size).toBeLessThan(50 * 1024);
  });

  it("loads with the real GLTFLoader: three named parts with different colours", async () => {
    const scene = await load();
    const names = ["Base_Mesa", "Banca_Frontal", "Banca_Trasera"];
    const colors = names.map((name) => {
      const mesh = scene.getObjectByName(name) as Mesh;
      expect(mesh.isMesh).toBe(true);
      return (mesh.material as MeshStandardMaterial).color.getHexString();
    });
    expect(new Set(colors).size).toBe(3);
  });

  it("is expressed in millimetres and can be hidden by name", async () => {
    const scene = await load();
    const size = new Box3().setFromObject(scene).getSize(new Vector3());
    expect(size.x).toBeCloseTo(1200);
    expect(setPartVisible(scene, "Base_Mesa", false)).toBe(1);
    const visibleOnly = new Box3();
    scene.traverseVisible((node) => {
      if ((node as Mesh).isMesh) visibleOnly.expandByObject(node);
    });
    expect(visibleOnly.max.y).toBeLessThan(500);
  });
});
