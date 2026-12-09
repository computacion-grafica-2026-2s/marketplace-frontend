// Checks that the initial JavaScript of every page does not include Three.js, and reports the size of
// the lazy viewer chunk and of the initial JavaScript of the pages that import the viewer.
// Run after `npm run build`: `npm run check:bundle`.
//
// "Initial JavaScript" of a page is what the browser downloads before any user action:
// - "/": the scripts of its prerendered HTML plus the root files of `build-manifest.json`.
// - every app route: the `entryJSFiles` of its `page_client-reference-manifest.js` plus the root files.
// Three.js must only be in the chunk loaded by `import("./viewerEngine")` after the viewer mounts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Strings that only appear in the Three.js code the viewer engine imports. */
export const THREE_MARKERS = ["WebGLRenderer", "GLTFLoader", "OrbitControls"];
/** A string of the viewer component shell (not of Three.js): a page chunk with it imports the viewer. */
export const VIEWER_SHELL_MARKER = "Visor 3D enfocado";

function chunkPaths(source) {
  return [...source.matchAll(/\/_next\/(static\/[^"'\\\s)]+?\.js)/g)].map((match) => match[1]);
}

function rootFiles(distDir) {
  const manifestPath = join(distDir, "build-manifest.json");
  if (!existsSync(manifestPath)) return [];
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  return manifest.rootMainFiles ?? [];
}

/** Chunks the browser downloads for the route: scripts in its prerendered HTML plus the root files. */
export function initialChunks(distDir, htmlFile = "server/app/index.html") {
  const files = new Set();
  const htmlPath = join(distDir, htmlFile);
  if (existsSync(htmlPath)) {
    chunkPaths(readFileSync(htmlPath, "utf8")).forEach((path) => files.add(path));
  }
  rootFiles(distDir).forEach((file) => files.add(file));
  return [...files];
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

const MANIFEST_NAME = "page_client-reference-manifest.js";

/** Initial chunks of one app route, read from its client reference manifest. */
export function pageChunks(distDir, manifestPath) {
  const text = readFileSync(manifestPath, "utf8");
  const match = /=\s*(\{.*\})\s*;?\s*$/s.exec(text);
  const files = new Set(rootFiles(distDir));
  if (match) {
    const data = JSON.parse(match[1]);
    for (const list of Object.values(data.entryJSFiles ?? {})) list.forEach((f) => files.add(f));
  }
  return [...files];
}

export function containsThree(source) {
  return THREE_MARKERS.some((marker) => source.includes(marker));
}

const sizeOf = (distDir, files) => {
  let bytes = 0;
  let gzip = 0;
  for (const file of files) {
    const content = readFileSync(join(distDir, file));
    bytes += content.length;
    gzip += gzipSync(content).length;
  }
  return { bytes, gzip };
};

/**
 * @returns {{
 *   initial: string[],
 *   offenders: string[],
 *   viewerChunks: {file:string,bytes:number,gzip:number}[],
 *   pages: {route:string, chunks:string[], offenders:string[], usesViewer:boolean, bytes:number, gzip:number}[],
 * }}
 */
export function analyzeBundle(distDir) {
  const initial = initialChunks(distDir);
  if (initial.length === 0) {
    throw new Error(`No hay chunks iniciales en ${distDir}. ¿Ejecutaste npm run build?`);
  }
  const read = (file) => readFileSync(join(distDir, file), "utf8");
  const offenders = new Set(initial.filter((file) => containsThree(read(file))));

  const appDir = join(distDir, "server/app");
  const pages = existsSync(appDir)
    ? walk(appDir)
        .filter((file) => file.endsWith(MANIFEST_NAME))
        .map((manifestPath) => {
          // Route groups such as "(protected)" are not part of the URL.
          const route = `/${relative(appDir, manifestPath).slice(0, -MANIFEST_NAME.length - 1)}`
            .replace(/\([^/]+\)\/?/g, "")
            .replace(/(.)\/$/, "$1");
          const chunks = pageChunks(distDir, manifestPath).filter((f) =>
            existsSync(join(distDir, f)),
          );
          const pageOffenders = chunks.filter((file) => containsThree(read(file)));
          pageOffenders.forEach((file) => offenders.add(file));
          return {
            route,
            chunks,
            offenders: pageOffenders,
            usesViewer: chunks.some((file) => read(file).includes(VIEWER_SHELL_MARKER)),
            ...sizeOf(distDir, chunks),
          };
        })
        .sort((a, b) => a.route.localeCompare(b.route))
    : [];

  const staticDir = join(distDir, "static");
  const viewerChunks = existsSync(staticDir)
    ? walk(staticDir)
        .filter((file) => file.endsWith(".js"))
        .filter((file) => readFileSync(file, "utf8").includes("GLTFLoader"))
        .map((file) => ({
          file: file.slice(distDir.length + 1),
          bytes: statSync(file).size,
          gzip: gzipSync(readFileSync(file)).length,
        }))
    : [];
  return { initial, offenders: [...offenders], viewerChunks, pages };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = analyzeBundle(resolve(process.argv[2] ?? ".next"));
  const kb = (value) => (value / 1024).toFixed(1);
  console.log(`Chunks iniciales de "/": ${result.initial.length}`);
  for (const chunk of result.viewerChunks) {
    console.log(`Chunk del visor: ${chunk.file} ${kb(chunk.bytes)} kB (${kb(chunk.gzip)} kB gzip)`);
  }
  const viewerPages = result.pages.filter((page) => page.usesViewer);
  if (viewerPages.length === 0) {
    console.log("Ninguna página importa el visor.");
  }
  for (const page of viewerPages) {
    // "sin Three.js" is printed only when the check for this page passed.
    const verdict = page.offenders.length === 0 ? "sin Three.js" : "CON Three.js";
    console.log(
      `Página con visor ${page.route}: JS inicial ${kb(page.bytes)} kB (${kb(page.gzip)} kB gzip) en ${page.chunks.length} chunks, ${verdict}`,
    );
  }
  const plain = result.pages.find((page) => page.route === "/");
  if (plain) {
    console.log(
      `Página sin visor "/": JS inicial ${kb(plain.bytes)} kB (${kb(plain.gzip)} kB gzip) en ${plain.chunks.length} chunks`,
    );
  }
  if (viewerPages.length > 0 && result.viewerChunks.length === 0) {
    console.error("Hay páginas con visor pero no hay un chunk diferido de Three.js.");
    process.exit(1);
  }
  if (result.offenders.length > 0) {
    console.error(
      `Three.js está en el bundle inicial de una página: ${result.offenders.join(", ")}`,
    );
    process.exit(1);
  }
  console.log(
    `OK: ninguna de las ${result.pages.length} páginas incluye Three.js en su JS inicial (solo el chunk diferido).`,
  );
}
