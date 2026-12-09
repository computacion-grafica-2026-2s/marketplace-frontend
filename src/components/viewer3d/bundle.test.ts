import { spawnSync } from "node:child_process";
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
  pages: { route: string; offenders: string[]; usesViewer: boolean }[];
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

  it("revisa el JS inicial de cada página (manifiesto de cliente) y detecta las que importan el visor", () => {
    const dist = fakeBuild("console.log('hola')");
    mkdirSync(join(dist, "server/app/(protected)/products/[id]"), { recursive: true });
    mkdirSync(join(dist, "server/app/(protected)/orders"), { recursive: true });
    writeFileSync(join(dist, "static/chunks/shell.js"), "x='Visor 3D enfocado'");
    writeFileSync(join(dist, "static/chunks/plain.js"), "x=1");
    const manifest = (files: string[]) =>
      `globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};\nglobalThis.__RSC_MANIFEST["/p"] = ${JSON.stringify({ entryJSFiles: { page: files } })};\n`;
    writeFileSync(
      join(dist, "server/app/(protected)/products/[id]/page_client-reference-manifest.js"),
      manifest(["static/chunks/shell.js"]),
    );
    writeFileSync(
      join(dist, "server/app/(protected)/orders/page_client-reference-manifest.js"),
      manifest(["static/chunks/plain.js"]),
    );
    const result = analyze(dist);
    expect(result.offenders).toEqual([]);
    const byRoute = Object.fromEntries(result.pages.map((page) => [page.route, page.usesViewer]));
    expect(byRoute).toEqual({ "/products/[id]": true, "/orders": false });
  });

  it("falla si Three.js llega al JS inicial de una página que no es la raíz", () => {
    const dist = fakeBuild("console.log('hola')");
    mkdirSync(join(dist, "server/app/quotations/[id]"), { recursive: true });
    writeFileSync(join(dist, "static/chunks/leak.js"), "new WebGLRenderer()");
    writeFileSync(
      join(dist, "server/app/quotations/[id]/page_client-reference-manifest.js"),
      `globalThis.__RSC_MANIFEST["/q"] = ${JSON.stringify({ entryJSFiles: { page: ["static/chunks/leak.js"] } })};`,
    );
    const result = analyze(dist);
    expect(result.offenders).toEqual(["static/chunks/leak.js"]);
    expect(result.pages[0]?.offenders).toEqual(["static/chunks/leak.js"]);
  });

  it("el comando imprime «sin Three.js» solo si la página pasa la comprobación", () => {
    const script = resolve(process.cwd(), "scripts/check-bundle.mjs");
    const run = (chunkSource: string) => {
      const dist = fakeBuild("console.log('hola')");
      mkdirSync(join(dist, "server/app/products/[id]"), { recursive: true });
      writeFileSync(join(dist, "static/chunks/page.js"), chunkSource);
      writeFileSync(
        join(dist, "server/app/products/[id]/page_client-reference-manifest.js"),
        `globalThis.__RSC_MANIFEST["/p"] = ${JSON.stringify({ entryJSFiles: { page: ["static/chunks/page.js"] } })};`,
      );
      return spawnSync(process.execPath, [script, dist], { encoding: "utf8" });
    };
    const ok = run("x='Visor 3D enfocado'");
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain("sin Three.js");
    const leak = run("x='Visor 3D enfocado'; new WebGLRenderer()");
    expect(leak.status).toBe(1);
    expect(leak.stdout).not.toContain("sin Three.js");
    expect(leak.stdout).toContain("CON Three.js");
    expect(leak.stdout).not.toContain("OK:");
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
  it.skipIf(!existsSync(resolve(process.cwd(), ".next/BUILD_ID")))(
    "en el build real, las páginas con visor son las tres previstas y ninguna trae Three.js",
    () => {
      const result = analyze(resolve(process.cwd(), ".next"));
      const withViewer = result.pages.filter((page) => page.usesViewer).map((page) => page.route);
      expect(withViewer.sort()).toEqual(["/confirm/[token]", "/products/[id]", "/quotations/[id]"]);
      expect(result.pages.flatMap((page) => page.offenders)).toEqual([]);
      expect(result.viewerChunks.length).toBeGreaterThan(0);
    },
  );
});
