import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { analyzeBundle } from "../../../scripts/check-bundle.mjs";

interface Analysis {
  initial: string[];
  offenders: string[];
  viewerChunks: { file: string; bytes: number }[];
}
const analyze = analyzeBundle as (dir: string) => Analysis;

function fakeBuild(initialSource: string): string {
  const dist = mkdtempSync(join(tmpdir(), "bundle-"));
  mkdirSync(join(dist, "server/app"), { recursive: true });
  mkdirSync(join(dist, "static/chunks"), { recursive: true });
  writeFileSync(
    join(dist, "server/app/index.html"),
    '<script src="/_next/static/chunks/app.js" async></script>',
  );
  writeFileSync(join(dist, "static/chunks/app.js"), initialSource);
  writeFileSync(join(dist, "static/chunks/viewer.js"), "class GLTFLoader{}");
  return dist;
}

describe("bundle inicial de /", () => {
  it("detecta Three.js en un chunk inicial", () => {
    expect(analyze(fakeBuild("new WebGLRenderer()")).offenders).toEqual(["static/chunks/app.js"]);
  });

  it("acepta un chunk inicial sin Three.js y mide el chunk del visor aparte", () => {
    const result = analyze(fakeBuild("console.log('hola')"));
    expect(result.offenders).toEqual([]);
    expect(result.viewerChunks.map((chunk) => chunk.file)).toEqual(["static/chunks/viewer.js"]);
  });

  // Needs `npm run build` first; it is skipped on a tree without .next.
  it.skipIf(!existsSync(resolve(process.cwd(), ".next/BUILD_ID")))(
    "el build real no trae Three.js en los chunks iniciales de /",
    () => {
      const result = analyze(resolve(process.cwd(), ".next"));
      expect(result.initial.length).toBeGreaterThan(0);
      expect(result.offenders).toEqual([]);
    },
  );
});
