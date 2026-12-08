// Checks that the initial JavaScript of "/" does not include Three.js, and reports the size of the
// lazy viewer chunk when the build contains one. Run after `npm run build`: `npm run check:bundle`.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Strings that only appear in the Three.js code the viewer engine imports. */
export const THREE_MARKERS = ["WebGLRenderer", "GLTFLoader", "OrbitControls"];

function chunkPaths(source) {
  return [...source.matchAll(/\/_next\/(static\/[^"'\\\s)]+?\.js)/g)].map((match) => match[1]);
}

/** Chunks the browser downloads for the route: scripts in its prerendered HTML plus the root files. */
export function initialChunks(distDir, htmlFile = "server/app/index.html") {
  const files = new Set();
  const htmlPath = join(distDir, htmlFile);
  if (existsSync(htmlPath)) {
    chunkPaths(readFileSync(htmlPath, "utf8")).forEach((path) => files.add(path));
  }
  const manifestPath = join(distDir, "build-manifest.json");
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    for (const file of manifest.rootMainFiles ?? []) files.add(file);
  }
  return [...files];
}

export function containsThree(source) {
  return THREE_MARKERS.some((marker) => source.includes(marker));
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

/** @returns {{ initial: string[], offenders: string[], viewerChunks: {file:string,bytes:number,gzip:number}[] }} */
export function analyzeBundle(distDir) {
  const initial = initialChunks(distDir);
  if (initial.length === 0) {
    throw new Error(`No hay chunks iniciales en ${distDir}. ¿Ejecutaste npm run build?`);
  }
  const offenders = initial.filter((file) =>
    containsThree(readFileSync(join(distDir, file), "utf8")),
  );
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
  return { initial, offenders, viewerChunks };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = analyzeBundle(resolve(process.argv[2] ?? ".next"));
  console.log(`Chunks iniciales de "/": ${result.initial.length}`);
  for (const chunk of result.viewerChunks) {
    const kb = (value) => (value / 1024).toFixed(1);
    console.log(`Chunk del visor: ${chunk.file} ${kb(chunk.bytes)} kB (${kb(chunk.gzip)} kB gzip)`);
  }
  if (result.viewerChunks.length === 0) {
    console.log("Ninguna página importa el visor: no hay chunk de Three.js en este build.");
  }
  if (result.offenders.length > 0) {
    console.error(`Three.js está en el bundle inicial de "/": ${result.offenders.join(", ")}`);
    process.exit(1);
  }
  console.log('OK: el bundle inicial de "/" no incluye Three.js.');
}
