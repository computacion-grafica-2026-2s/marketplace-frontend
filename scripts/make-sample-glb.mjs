// Writes a tiny deterministic GLB fixture (three named boxes of different colours, in millimetres)
// to src/test/fixtures/sample-parts.glb. No dependencies: the glTF 2.0 binary is assembled by hand.
// Usage: node scripts/make-sample-glb.mjs [output-path]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = process.argv[2] ?? resolve(root, "src/test/fixtures/sample-parts.glb");

// center and size in mm, glTF space (Y up). A table top and two benches.
const PARTS = [
  { name: "Base_Mesa", color: [0.72, 0.5, 0.28, 1], center: [0, 700, 0], size: [1200, 40, 700] },
  {
    name: "Banca_Frontal",
    color: [0.2, 0.45, 0.8, 1],
    center: [0, 440, 560],
    size: [1200, 40, 300],
  },
  {
    name: "Banca_Trasera",
    color: [0.25, 0.65, 0.35, 1],
    center: [0, 440, -560],
    size: [1200, 40, 300],
  },
];

// Face normal and the two in-plane axes (u x v = normal, so the winding is counter-clockwise).
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

function boxGeometry(center, size) {
  const half = size.map((s) => s / 2);
  const positions = [];
  const normals = [];
  const indices = [];
  FACES.forEach((face, f) => {
    for (const [a, b] of CORNERS) {
      for (let i = 0; i < 3; i += 1) {
        positions.push(center[i] + face.n[i] * half[i] + (face.u[i] * a + face.v[i] * b) * half[i]);
        normals.push(face.n[i]);
      }
    }
    const o = f * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  return { positions, normals, indices };
}

const chunks = [];
let byteLength = 0;
function addChunk(buffer) {
  const offset = byteLength;
  chunks.push(buffer);
  byteLength += buffer.length;
  return { offset, length: buffer.length };
}

const gltf = {
  asset: { version: "2.0", generator: "marketplace-frontend scripts/make-sample-glb.mjs" },
  scene: 0,
  scenes: [{ nodes: PARTS.map((_, i) => i) }],
  nodes: [],
  meshes: [],
  materials: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
};

PARTS.forEach((part, i) => {
  const geometry = boxGeometry(part.center, part.size);
  const positions = Buffer.from(new Float32Array(geometry.positions).buffer);
  const normals = Buffer.from(new Float32Array(geometry.normals).buffer);
  const indices = Buffer.from(new Uint16Array(geometry.indices).buffer);
  const min = [0, 1, 2].map((k) => Math.min(...geometry.positions.filter((_, j) => j % 3 === k)));
  const max = [0, 1, 2].map((k) => Math.max(...geometry.positions.filter((_, j) => j % 3 === k)));

  const views = [
    [positions, 34962],
    [normals, 34962],
    [indices, 34963],
  ].map(([data, target]) => {
    const { offset, length } = addChunk(data);
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: length, target });
    return gltf.bufferViews.length - 1;
  });
  const accessorBase = gltf.accessors.length;
  gltf.accessors.push(
    { bufferView: views[0], componentType: 5126, count: 24, type: "VEC3", min, max },
    { bufferView: views[1], componentType: 5126, count: 24, type: "VEC3" },
    { bufferView: views[2], componentType: 5123, count: 36, type: "SCALAR" },
  );
  gltf.materials.push({
    name: `Material_${part.name}`,
    pbrMetallicRoughness: { baseColorFactor: part.color, metallicFactor: 0, roughnessFactor: 0.8 },
  });
  gltf.meshes.push({
    name: `Malla_${part.name}`,
    primitives: [
      {
        attributes: { POSITION: accessorBase, NORMAL: accessorBase + 1 },
        indices: accessorBase + 2,
        material: i,
      },
    ],
  });
  gltf.nodes.push({ name: part.name, mesh: i });
});
gltf.buffers.push({ byteLength });

function pad(buffer, byte) {
  const extra = (4 - (buffer.length % 4)) % 4;
  return extra ? Buffer.concat([buffer, Buffer.alloc(extra, byte)]) : buffer;
}
const json = pad(Buffer.from(JSON.stringify(gltf), "utf8"), 0x20);
const bin = pad(Buffer.concat(chunks), 0);

const header = Buffer.alloc(12);
header.write("glTF", 0, "ascii");
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(json.length, 0);
jsonHeader.write("JSON", 4, "ascii");
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(bin.length, 0);
binHeader.write("BIN\0", 4, "latin1");

const glb = Buffer.concat([header, jsonHeader, json, binHeader, bin]);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, glb);
console.log(`${outPath}: ${glb.length} bytes, parts: ${PARTS.map((p) => p.name).join(", ")}`);
