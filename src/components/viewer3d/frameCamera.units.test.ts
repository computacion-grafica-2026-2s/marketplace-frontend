import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { frameCamera } from "./frameCamera";
import { VIEW_PRESETS } from "./viewPresets";

/** A table-like box centred on (cx, cy, cz), `scale` units per metre (1 = metres, 1000 = mm). */
function tableBox(scale: number, offset: [number, number, number] = [0, 0, 0]): Box3 {
  const half = new Vector3(1.2, 0.4, 0.8).multiplyScalar(scale);
  const center = new Vector3(...offset).multiplyScalar(scale);
  return new Box3(center.clone().sub(half), center.clone().add(half));
}

describe("frameCamera is independent of the model units (m or mm)", () => {
  const SCALE = 1000;
  const viewer = { fovDeg: 35, aspect: 4 / 3 };

  it.each(VIEW_PRESETS)(
    "frames a ~2 m model and the same model in ~2000 mm alike ($id)",
    (preset) => {
      const metres = frameCamera({ ...viewer, box: tableBox(1), direction: preset.direction });
      const millimetres = frameCamera({
        ...viewer,
        box: tableBox(SCALE),
        direction: preset.direction,
      });
      expect(millimetres.distance / metres.distance).toBeCloseTo(SCALE, 6);
      expect(millimetres.near / metres.near).toBeCloseTo(SCALE, 6);
      expect(millimetres.far / metres.far).toBeCloseTo(SCALE, 6);
      expect(millimetres.near / millimetres.far).toBeCloseTo(metres.near / metres.far, 9);
      for (let axis = 0; axis < 3; axis += 1) {
        expect(millimetres.position[axis]! / SCALE).toBeCloseTo(metres.position[axis]!, 6);
      }
    },
  );

  it("keeps the whole model between the near and far planes in both units", () => {
    for (const scale of [1, SCALE]) {
      const box = tableBox(scale, [50, 0, -30]);
      const frame = frameCamera({ ...viewer, box, direction: VIEW_PRESETS[0]!.direction });
      const radius = frame.radius;
      expect(frame.near).toBeGreaterThan(0);
      expect(frame.near).toBeLessThan(frame.distance - radius);
      expect(frame.far).toBeGreaterThan(frame.distance + radius);
      // The depth ratio is what limits z-fighting; it must not change with the unit.
      expect(frame.far / frame.near).toBeCloseTo(2000, 6);
    }
  });
});
