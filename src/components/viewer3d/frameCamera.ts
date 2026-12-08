import type { Vec3 } from "./viewPresets";

export interface BoxLike {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export interface FrameInput {
  box: BoxLike;
  /** Vertical field of view in degrees. */
  fovDeg: number;
  /** Width divided by height of the viewport. */
  aspect: number;
  /** Unit vector from the centre of the box towards the camera. */
  direction: Vec3;
  /** Margin around the bounding sphere (1 = touching the frame). */
  margin?: number;
}

export interface CameraFrame {
  position: Vec3;
  target: Vec3;
  distance: number;
  /** Radius of the bounding sphere of the box. */
  radius: number;
  near: number;
  far: number;
}

const DEFAULT_MARGIN = 1.15;
const FALLBACK_RADIUS = 1;

function finite(box: BoxLike): boolean {
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite);
}

/**
 * Camera placement that fits the bounding sphere of `box` in the viewport for the given
 * direction. An empty, inverted or non finite box falls back to a unit sphere at the origin so
 * the viewer never receives NaN.
 */
export function frameCamera({
  box,
  fovDeg,
  aspect,
  direction,
  margin = DEFAULT_MARGIN,
}: FrameInput): CameraFrame {
  const valid =
    finite(box) && box.max.x >= box.min.x && box.max.y >= box.min.y && box.max.z >= box.min.z;
  const target: Vec3 = valid
    ? [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2]
    : [0, 0, 0];
  let radius = valid
    ? Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) / 2
    : FALLBACK_RADIUS;
  if (!(radius > 1e-9)) radius = FALLBACK_RADIUS;

  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const vfov = (fovDeg * Math.PI) / 180;
  // The narrower of the vertical and horizontal angles decides the fit.
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * safeAspect);
  const limiting = Math.min(vfov, hfov);
  const distance = (radius / Math.sin(limiting / 2)) * margin;

  const length = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const position: Vec3 = [
    target[0] + (direction[0] / length) * distance,
    target[1] + (direction[1] / length) * distance,
    target[2] + (direction[2] / length) * distance,
  ];
  return {
    position,
    target,
    distance,
    radius,
    // Wide range so zooming (between 0.1x and 10x of this distance) never clips the model.
    near: distance / 100,
    far: distance * 20,
  };
}
