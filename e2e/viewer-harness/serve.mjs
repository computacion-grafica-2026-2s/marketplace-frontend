// Builds the test-only viewer page with Vite and serves it on APP_PORT. The sample GLB is served
// from a second port, so the browser loads it cross-origin (CORS), as it will with presigned URLs.
// Nothing here is part of the production app: no route is added to Next.js.
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync, mkdtempSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const appPort = Number(process.env.VIEWER_APP_PORT ?? 4020);
const assetPort = Number(process.env.VIEWER_ASSET_PORT ?? 4021);
const outDir = mkdtempSync(join(tmpdir(), "viewer-harness-"));

await build({
  root: resolve(root, "e2e/viewer-harness"),
  configFile: false,
  logLevel: "warn",
  plugins: [react()],
  resolve: { alias: { "@": resolve(root, "src") } },
  build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
};

function serveFile(res, file, extra = {}) {
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    ...extra,
  });
  createReadStream(file).pipe(res);
}

function safeJoin(base, urlPath) {
  const target = normalize(join(base, decodeURIComponent(urlPath)));
  return target.startsWith(base) ? target : null;
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  const file = safeJoin(outDir, pathname === "/" ? "/index.html" : pathname);
  if (!file) res.writeHead(400).end();
  else serveFile(res, file);
}).listen(appPort);

const fixtures = resolve(root, "src/test/fixtures");
createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  const cors = { "Access-Control-Allow-Origin": `http://localhost:${appPort}` };
  if (pathname === "/ping") res.writeHead(200, cors).end("ok");
  else if (pathname === "/forbidden.glb") res.writeHead(403, cors).end("denied");
  else {
    const file = safeJoin(fixtures, pathname);
    if (!file) res.writeHead(400).end();
    else serveFile(res, file, cors);
  }
}).listen(assetPort);

console.log(`viewer harness on :${appPort}, assets on :${assetPort}`);
