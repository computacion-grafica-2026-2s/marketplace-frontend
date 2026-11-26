// Generates src/lib/api/schema.d.ts from an OpenAPI document.
// OPENAPI_SOURCE may be a file path or an http(s) URL. Default: the committed local draft.
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.env.OPENAPI_SOURCE || "openapi/openapi-draft.yaml";
const input = /^https?:\/\//.test(source) ? source : resolve(root, source);
const output = resolve(root, "src/lib/api/schema.d.ts");
const bin = resolve(root, "node_modules/.bin/openapi-typescript");

console.log(`api:generate source=${source}`);
const result = spawnSync(bin, [input, "--output", output], { stdio: "inherit", cwd: root });
process.exit(result.status ?? 1);
