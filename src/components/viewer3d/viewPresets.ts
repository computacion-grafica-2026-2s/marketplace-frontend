/**
 * Predefined camera views. Directions point from the model centre towards the camera and are
 * expressed in glTF space (Y up, front face towards +Z). They mirror the PDF 3D views of the
 * catalog builder (CAD space is Z up and the GLB export maps CAD (x, y, z) to glTF (x, z, -y)):
 * - Isometric: CAD (1, -1.2, 0.9)  ->  glTF (1, 0.9, 1.2)
 * - Front: CAD (0, -1, 0), looking at the front face  ->  glTF (0, 0, 1)
 * - Top: CAD (0, 0, 1)  ->  glTF (0, 1, 0)
 * - Side: CAD (1, 0, 0), from +X  ->  glTF (1, 0, 0)
 */
export type ViewId = "isometric" | "front" | "top" | "side";

export type Vec3 = readonly [number, number, number];

export interface ViewPreset {
  id: ViewId;
  /** Spanish label shown on the button. */
  label: string;
  /** Unit vector from the centre of the model towards the camera. */
  direction: Vec3;
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
}

export const VIEW_PRESETS: readonly ViewPreset[] = [
  { id: "isometric", label: "Isométrica", direction: normalize([1, 0.9, 1.2]) },
  { id: "front", label: "Frontal", direction: normalize([0, 0, 1]) },
  // A tiny +Z component keeps the camera off the pole: OrbitControls keeps the Y axis as "up"
  // and a camera exactly on that axis has no defined screen orientation. With it, the back of
  // the model is at the top of the screen, as in the PDF 3D top view.
  { id: "top", label: "Superior", direction: normalize([0, 1, 0.0005]) },
  { id: "side", label: "Lateral", direction: normalize([1, 0, 0]) },
];

export const DEFAULT_VIEW: ViewId = "isometric";

export function getViewPreset(id: ViewId): ViewPreset {
  const preset = VIEW_PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Unknown view: ${id}`);
  return preset;
}

/** Spanish sentence announced to screen readers after a view change. */
export function viewAnnouncement(id: ViewId): string {
  return `Vista ${getViewPreset(id).label.toLowerCase()}`;
}
