import type { BufferGeometry, Material, Object3D, Texture } from "three";

interface Disposable {
  dispose(): void;
}

function isTexture(value: unknown): value is Texture {
  return !!value && (value as Texture).isTexture === true;
}

function disposeMaterial(material: Material, seen: Set<unknown>): void {
  for (const value of Object.values(material)) {
    if (isTexture(value) && !seen.has(value)) {
      seen.add(value);
      value.dispose();
    }
  }
  material.dispose();
}

/**
 * Releases the GPU resources of every geometry, material and texture under `root`.
 * Shared resources are disposed once. The caller removes `root` from its parent.
 */
export function disposeObject(root: Object3D): void {
  const seen = new Set<unknown>();
  root.traverse((node) => {
    const mesh = node as Object3D & {
      geometry?: BufferGeometry & Disposable;
      material?: Material | Material[];
    };
    if (mesh.geometry && !seen.has(mesh.geometry)) {
      seen.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      disposeMaterial(material, seen);
    }
  });
}
