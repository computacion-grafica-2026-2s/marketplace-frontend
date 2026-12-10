// Minimal stand-in for the backend auth and catalog contract (openapi-draft.yaml), used by the
// Playwright tests when no real backend is configured. The catalog mirrors the seeded
// placeholder products of marketplace-backend (decimal strings for numbers). Run: node e2e/mock-api.mjs
// Env: MOCK_API_PORT (default 4010), MOCK_ALLOWED_ORIGIN (default http://localhost:3000).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT || 4010);
const ORIGIN = process.env.MOCK_ALLOWED_ORIGIN || "http://localhost:3000";
const BASE = "/api/v1";

const users = new Map([
  [
    "admin@example.com",
    {
      id: "00000000-0000-4000-8000-000000000001",
      name: "Admin User",
      email: "admin@example.com",
      role: "ADMIN",
      password: "admin-password-123",
    },
  ],
]); // email -> { id, name, email, role, password }
const adminMaterials = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    code: "WOOD_TABLE",
    name: "Table wood",
    unit: "kg",
    on_hand_quantity: "100.0000",
    reserved_quantity: "0.0000",
    available_quantity: "100.0000",
    procurement_lead_time_days: "3",
    is_active: true,
    current_price: { unit_price: "2.50", currency: "USD", effective_from: "2026-01-01T00:00:00Z" },
  },
];
const adminPrices = new Map([
  [
    "11111111-1111-4111-8111-111111111101",
    [
      {
        id: "22222222-2222-4222-8222-222222222201",
        material_id: "11111111-1111-4111-8111-111111111101",
        unit_price: "2.50",
        currency: "USD",
        effective_from: "2026-01-01T00:00:00Z",
        created_at: "2026-01-01T00:00:00Z",
        created_by: "00000000-0000-4000-8000-000000000001",
        note: null,
      },
    ],
  ],
]);
const accessTokens = new Map(); // token -> email
const refreshTokens = new Map(); // refresh token -> email

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Access-Control-Allow-Origin": ORIGIN,
    "Access-Control-Allow-Credentials": "true",
    "Content-Type": "application/json",
    ...headers,
  });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function fail(res, status, code, message) {
  send(res, status, { error: { code, message, correlation_id: randomUUID(), details: [] } });
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function cookie(req, name) {
  const found = (req.headers.cookie || "").split(";").map((c) => c.trim().split("="));
  return found.find(([key]) => key === name)?.[1];
}

function issue(res, email) {
  const access = randomUUID();
  const refresh = randomUUID();
  accessTokens.set(access, email);
  refreshTokens.set(refresh, email);
  send(
    res,
    200,
    { access_token: access, token_type: "bearer", expires_in: 900 },
    { "Set-Cookie": `refresh_token=${refresh}; Path=/api/v1/auth; HttpOnly; SameSite=Lax` },
  );
}

const num = (name, display, def, min, max, step, unit, order, required = true) => ({
  name,
  display_name: display,
  data_type: "NUMBER",
  default_value: def,
  min_value: min,
  max_value: max,
  step_value: step,
  unit,
  options: null,
  is_required: required,
  display_order: order,
});
const enumParam = (name, display, def, options, order) => ({
  name,
  display_name: display,
  data_type: "ENUM",
  default_value: def,
  min_value: null,
  max_value: null,
  step_value: null,
  unit: null,
  options: options.map(([value, label]) => ({ value, label })),
  is_required: true,
  display_order: order,
});
const bool = (name, display, order) => ({
  name,
  display_name: display,
  data_type: "BOOLEAN",
  default_value: false,
  min_value: null,
  max_value: null,
  step_value: null,
  unit: null,
  options: null,
  is_required: false,
  display_order: order,
});
const product = (id, code, name, description, category) => ({
  id,
  code,
  name,
  description,
  category,
  image_reference: null,
});
const PRODUCTS = [
  product(
    "25bf9209-aebf-4536-8757-9dd44f3259c0",
    "DRONE_CHASSIS",
    "Drone chassis",
    "PLACEHOLDER quadcopter frame.",
    "CHASIS_DRON",
  ),
  product(
    "21af2718-1779-4290-b730-a7e72f3dea49",
    "EXTERIOR_STUDY",
    "Exterior study",
    "PLACEHOLDER garden studio.",
    "MUEBLE_EXTERIOR",
  ),
  product(
    "49646096-de4f-4813-9975-ebf75121cfd0",
    "INTERIOR_STUDY",
    "Interior study",
    "PLACEHOLDER study table with a chair.",
    "MUEBLE_INTERIOR",
  ),
  product(
    "d3b497d5-832b-46d2-a6bf-766da1b3ad17",
    "MUSIC_BOX",
    "Music box",
    "PLACEHOLDER wooden music box.",
    "CAJA_MUSICAL",
  ),
];
const PARAMETERS = {
  "25bf9209-aebf-4536-8757-9dd44f3259c0": [
    num("arm_length", "Arm length (PLACEHOLDER)", "250", "100", "400", "10", "mm", 10),
    {
      ...num("arm_count", "Number of arms (PLACEHOLDER)", "4", "4", "8", "2", null, 20, false),
      data_type: "INTEGER",
    },
    enumParam(
      "frame_material",
      "Frame material (PLACEHOLDER)",
      "carbon_fiber",
      [
        ["carbon_fiber", "Carbon fiber"],
        ["aluminium", "Aluminium"],
      ],
      30,
    ),
  ],
  "21af2718-1779-4290-b730-a7e72f3dea49": [
    num("wall_length", "Wall length (PLACEHOLDER)", "3000", "2000", "6000", "50", "mm", 10),
    enumParam(
      "roof_style",
      "Roof style (PLACEHOLDER)",
      "flat",
      [
        ["flat", "Flat"],
        ["pitched", "Pitched"],
      ],
      20,
    ),
  ],
  "49646096-de4f-4813-9975-ebf75121cfd0": [
    num("table_width", "Table width (PLACEHOLDER)", "1200", "800", "2000", "10", "mm", 10),
    enumParam(
      "wood_finish",
      "Wood finish (PLACEHOLDER)",
      "oak",
      [
        ["oak", "Oak"],
        ["walnut", "Walnut"],
      ],
      20,
    ),
    bool("has_drawer", "Drawer (PLACEHOLDER)", 30),
  ],
  "d3b497d5-832b-46d2-a6bf-766da1b3ad17": [
    num("box_width", "Box width (PLACEHOLDER)", "120", "80", "200", "5", "mm", 10),
    enumParam(
      "tune",
      "Tune (PLACEHOLDER)",
      "waltz",
      [
        ["waltz", "Waltz"],
        ["lullaby", "Lullaby"],
        ["march", "March"],
      ],
      20,
    ),
    bool("engraving", "Engraving (PLACEHOLDER)", 30),
  ],
};
// Exact decimal arithmetic on strings (BigInt), like the real validator.
function parseDec(text) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const frac = m[3] || "";
  const units = BigInt(m[2] + frac);
  return { units: m[1] ? -units : units, scale: frac.length };
}
function scaled(d, scale) {
  return d.units * 10n ** BigInt(scale - d.scale);
}
function canonical(text) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  const integer = m[2].replace(/^0+(?=\d)/, "");
  const frac = (m[3] || "").replace(/0+$/, "");
  return `${integer === "0" && !frac ? "" : m[1]}${integer}${frac ? `.${frac}` : ""}`;
}
function validateConfig(defs, config) {
  const errors = [];
  const names = new Set(defs.map((d) => d.name));
  for (const key of Object.keys(config)) {
    if (!names.has(key))
      errors.push({
        parameter: key,
        code: "UNKNOWN_PARAMETER",
        message: "This parameter does not exist.",
      });
  }
  const normalized = {};
  for (const def of defs) {
    const value = config[def.name];
    const err = (code, message) => errors.push({ parameter: def.name, code, message });
    if (value === undefined || value === null) {
      if (def.is_required) err("REQUIRED", "This parameter is required.");
      else if (def.default_value !== null) normalized[def.name] = def.default_value;
      continue;
    }
    if (def.data_type === "BOOLEAN") {
      if (typeof value !== "boolean") err("WRONG_TYPE", "A boolean is required.");
      else normalized[def.name] = value;
    } else if (def.data_type === "ENUM") {
      if (typeof value !== "string") err("WRONG_TYPE", "A string is required.");
      else if (!def.options.some((o) => o.value === value))
        err("INVALID_OPTION", "Choose one of the listed options.");
      else normalized[def.name] = value;
    } else {
      const v = typeof value === "string" ? parseDec(value) : null;
      if (!v) {
        err("WRONG_TYPE", "A number is required.");
        continue;
      }
      const min = parseDec(def.min_value);
      const max = parseDec(def.max_value);
      const step = parseDec(def.step_value);
      const scale = Math.max(v.scale, min.scale, max.scale, step.scale);
      const x = scaled(v, scale);
      if (def.data_type === "INTEGER" && x % 10n ** BigInt(scale) !== 0n)
        err("NOT_INTEGER", "A whole number is required.");
      else if (x < scaled(min, scale) || x > scaled(max, scale))
        err("OUT_OF_RANGE", `The value must be between ${def.min_value} and ${def.max_value}.`);
      else if ((x - scaled(min, scale)) % scaled(step, scale) !== 0n)
        err(
          "NOT_IN_STEP",
          `The value must be ${def.min_value} plus a multiple of ${def.step_value}.`,
        );
      else normalized[def.name] = canonical(value);
    }
  }
  return errors.length
    ? { valid: false, normalized_configuration: null, errors }
    : { valid: true, normalized_configuration: normalized, errors: [] };
}
// Quotations. The pipeline is scripted by the number of status requests so tests stay fast and
// deterministic: PENDING, CALCULATING, GENERATING_CAD, GENERATING_PDF, SENDING_EMAIL, SENT.
// The destination country selects the scenario: "XF" ends in FAILED (MATERIAL_PRICE_MISSING),
// "XR" ends in REQUIRES_REVIEW (ESTIMATE_UNAVAILABLE), anything else ends in SENT.
// The values are those of the seeded INTERIOR_STUDY with table_width 1200.
const quotations = [];
const PIPELINE = [
  "PENDING",
  "CALCULATING",
  "GENERATING_CAD",
  "GENERATING_PDF",
  "SENDING_EMAIL",
  "SENT",
];
function currentStatus(q) {
  if (q.country === "XF" && q.polls >= 2) return "FAILED";
  if (q.country === "XR" && q.polls >= 2) return "REQUIRES_REVIEW";
  return PIPELINE[Math.min(q.polls, PIPELINE.length - 1)];
}
const expiresAt = (q) => new Date(q.createdAt.getTime() + 7 * 24 * 3600 * 1000).toISOString();
function statusBody(q) {
  const status = currentStatus(q);
  return {
    id: q.id,
    status,
    progress_step: Math.max(1, PIPELINE.indexOf(status) + 1),
    failure_reason:
      status === "FAILED"
        ? "MATERIAL_PRICE_MISSING"
        : status === "REQUIRES_REVIEW"
          ? "ESTIMATE_UNAVAILABLE"
          : null,
    expires_at: expiresAt(q),
    updated_at: new Date().toISOString(),
  };
}
function detailBody(q) {
  const status = currentStatus(q);
  const calculated = !["PENDING", "CALCULATING", "FAILED", "REQUIRES_REVIEW"].includes(status);
  return {
    id: q.id,
    product: q.product,
    status,
    configuration: q.configuration,
    total_price: calculated ? { amount: "248.60", currency: "USD" } : null,
    price_breakdown: calculated
      ? [
          ["Materials", "43.60"],
          ["Manufacturing", "160.00"],
          ["Assembly", "20.00"],
          ["Packaging", "10.00"],
          ["Transport", "15.00"],
          ["Overhead", "0.00"],
          ["Margin", "0.00"],
          ["Tax", "0.00"],
        ].map(([label, amount]) => ({ label, amount }))
      : [],
    stage_durations: calculated
      ? {
          procurement: "0",
          fabrication: "5",
          assembly: "1",
          packaging: "1",
          transportation: "3",
          total: "10",
        }
      : null,
    estimate_status: calculated
      ? "AVAILABLE"
      : status === "PENDING" || status === "CALCULATING"
        ? "PENDING"
        : "UNAVAILABLE",
    estimated_delivery_date: calculated ? "2026-12-09" : null,
    estimate_disclaimer:
      "Planning estimate in working days, not a carrier commitment. Transportation time is counted in working days as an approximation.",
    created_at: q.createdAt.toISOString(),
    expires_at: expiresAt(q),
    order_id: orders.find((o) => o.quotationId === q.id)?.id ?? null,
  };
}
// Confirmation and orders (F4). Tokens are created by the test through GET /api/v1/__mock/token
// (mock only, the real backend creates them in the email job). Scenarios:
//   success   preview and confirm work
//   expired   preview and confirm answer 410 QUOTATION_EXPIRED
//   revoked   preview and confirm answer 410 TOKEN_REVOKED
//   stock     preview works, confirm answers 409 INSUFFICIENT_STOCK (nothing reserved)
//   confirmed an order already exists (preview says ALREADY_CONFIRMED)
// "email" is the owner of the quotation. Another user confirming gets the generic 404.
const tokens = new Map(); // token -> { quotation, scenario }
const orders = []; // { id, quotationId, owner, confirmedAt }
const PRIVATE = { "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" };
const orderBody = (o) => {
  const q = quotations.find((x) => x.id === o.quotationId);
  return {
    id: o.id,
    quotation_id: o.quotationId,
    status: "CONFIRMED",
    confirmed_at: o.confirmedAt,
    product_name: q.product.name,
    total_price: { amount: "248.60", currency: "USD" },
    estimated_delivery_date: "2026-12-09",
  };
};
const errorEnvelope = (code, message, details = []) => ({
  error: { code, message, correlation_id: randomUUID(), details },
});
const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

// 3D models. Only the music box has one (any valid configuration); every other product answers
// 404 MODEL_NOT_AVAILABLE, like the products without files in the catalog. The GLB is the tiny
// fixture of the viewer (three named boxes), served by this mock with CORS.
const MODEL_PRODUCT_ID = "d3b497d5-832b-46d2-a6bf-766da1b3ad17";
const SAMPLE_GLB = readFileSync(
  fileURLToPath(new URL("../src/test/fixtures/sample-parts.glb", import.meta.url)),
);
const POSTER_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const ASSET_HEADERS = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const MODEL_PARTS = [
  { name: "Base_Mesa", label: "Base de la caja" },
  { name: "Banca_Frontal", label: "Frente" },
  { name: "Banca_Trasera", label: "Fondo" },
];
let modelRequests = 0;

const server = createServer(async (req, res) => {
  const path = (req.url || "").split("?")[0];
  if (req.method === "OPTIONS") {
    return send(res, 204, undefined, {
      "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
  }
  // Stand-in for the presigned bucket URLs of the 3D model: another origin than the page, public
  // CORS and no credentials, like the bucket the viewer fetches from.
  if (req.method === "GET" && path === "/__assets/model.glb") {
    res.writeHead(200, { ...ASSET_HEADERS, "Content-Type": "model/gltf-binary" });
    return res.end(SAMPLE_GLB);
  }
  if (req.method === "GET" && path === "/__assets/poster.png") {
    res.writeHead(200, { ...ASSET_HEADERS, "Content-Type": "image/png" });
    return res.end(POSTER_PNG);
  }
  if (path === `${BASE}/health`) return send(res, 200, { status: "ok" });
  // Test-only endpoints for e2e/api-proxy.spec.ts: they show what the proxy forwarded.
  if (path === `${BASE}/__mock/echo`) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const seen = {};
    for (const name of [
      "authorization",
      "cookie",
      "content-type",
      "idempotency-key",
      "x-request-id",
      "x-forwarded-for",
      "x-proxy-secret",
    ]) {
      if (req.headers[name] !== undefined) seen[name] = req.headers[name];
    }
    return send(res, 200, { method: req.method, headers: seen, body: raw });
  }
  if (path === `${BASE}/__mock/redirect`) {
    res.writeHead(302, { Location: "/api/v1/health" });
    return res.end();
  }
  if (path === `${BASE}/__mock/cookies`) {
    return send(
      res,
      200,
      { ok: true },
      {
        "Set-Cookie": [
          "probe_a=1; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Secure; Max-Age=60",
          "probe_b=2; Path=/api/v1/auth; HttpOnly; SameSite=Strict",
        ],
      },
    );
  }
  if (path === `${BASE}/__mock/error`) {
    return send(res, 503, {
      error: {
        code: "MOCK_UNAVAILABLE",
        message: "Mock failure.",
        correlation_id: "c-1",
        details: [],
      },
    });
  }
  if (req.method === "POST" && path === `${BASE}/auth/register`) {
    const { name, email, password } = await readBody(req);
    if (!name || !email || typeof password !== "string" || password.length < 12) {
      return fail(res, 422, "VALIDATION_FAILED", "Invalid registration data.");
    }
    if (users.has(email)) return fail(res, 409, "EMAIL_ALREADY_REGISTERED", "Email already used.");
    const user = { id: randomUUID(), name, email, role: "CUSTOMER", password };
    users.set(email, user);
    return send(res, 201, publicUser(user));
  }
  if (req.method === "POST" && path === `${BASE}/auth/login`) {
    const { email, password } = await readBody(req);
    const user = users.get(email);
    if (!user || user.password !== password) {
      return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    return issue(res, email);
  }
  if (req.method === "POST" && path === `${BASE}/auth/refresh`) {
    const old = cookie(req, "refresh_token");
    const email = old && refreshTokens.get(old);
    if (!email) return fail(res, 401, "INVALID_CREDENTIALS", "Session expired.");
    refreshTokens.delete(old); // rotation
    return issue(res, email);
  }
  if (req.method === "POST" && path === `${BASE}/auth/logout`) {
    refreshTokens.delete(cookie(req, "refresh_token"));
    return send(res, 204, undefined, {
      "Set-Cookie": "refresh_token=; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=0",
    });
  }
  if (req.method === "GET" && path === `${BASE}/auth/me`) {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const email = accessTokens.get(token);
    if (!email) return fail(res, 401, "INVALID_CREDENTIALS", "Not authenticated.");
    return send(res, 200, publicUser(users.get(email)));
  }
  if (req.method === "GET" && path === `${BASE}/__mock/token`) {
    const url = new URL(req.url, "http://mock");
    const quotation = {
      id: randomUUID(),
      owner: url.searchParams.get("email"),
      product: PRODUCTS[2],
      configuration: { table_width: "1200", wood_finish: "oak", has_drawer: false },
      country: "CO",
      polls: 99,
      createdAt: new Date(),
    };
    quotations.push(quotation);
    const token = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "").slice(0, 11);
    const scenario = url.searchParams.get("scenario") || "success";
    tokens.set(token, { quotation, scenario });
    if (scenario === "confirmed") {
      orders.push({
        id: randomUUID(),
        quotationId: quotation.id,
        owner: quotation.owner,
        confirmedAt: new Date().toISOString(),
      });
    }
    return send(res, 200, { token, quotation_id: quotation.id });
  }
  const confirmation = /^\/api\/v1\/confirmations\/([^/]+)$/.exec(path);
  if (confirmation) {
    const entry = tokens.get(decodeURIComponent(confirmation[1]));
    const authedUser = accessTokens.get((req.headers.authorization || "").replace("Bearer ", ""));
    const reply = (status, body) => send(res, status, body, PRIVATE);
    const notFound = () => reply(404, errorEnvelope("NOT_FOUND", "Resource not found."));
    const gone = (code) => reply(410, errorEnvelope(code, "Gone."));
    if (req.method === "GET") {
      if (!entry) return notFound();
      if (entry.scenario === "expired") return gone("QUOTATION_EXPIRED");
      if (entry.scenario === "revoked") return gone("TOKEN_REVOKED");
      const order = orders.find((o) => o.quotationId === entry.quotation.id);
      const quotation = detailBody(entry.quotation);
      return reply(
        200,
        order
          ? {
              quotation: { ...quotation, status: "ACCEPTED" },
              can_confirm: false,
              reason: "ALREADY_CONFIRMED",
            }
          : { quotation, can_confirm: true, reason: null },
      );
    }
    if (req.method === "POST") {
      if (!authedUser) {
        return reply(401, errorEnvelope("UNAUTHENTICATED", "Authentication required."));
      }
      if (!entry || entry.quotation.owner !== authedUser) return notFound();
      let order = orders.find((o) => o.quotationId === entry.quotation.id);
      if (order) return reply(200, orderBody(order));
      if (entry.scenario === "expired") return gone("QUOTATION_EXPIRED");
      if (entry.scenario === "revoked") return gone("TOKEN_REVOKED");
      if (entry.scenario === "stock") {
        return reply(
          409,
          errorEnvelope("INSUFFICIENT_STOCK", "Not enough stock.", [
            { field: "WOOD_CHAIR", issue: "short by 1" },
          ]),
        );
      }
      order = {
        id: randomUUID(),
        quotationId: entry.quotation.id,
        owner: authedUser,
        confirmedAt: new Date().toISOString(),
      };
      orders.push(order);
      return reply(200, orderBody(order));
    }
  }
  const orderRoute = /^\/api\/v1\/orders(?:\/([^/]+))?$/.exec(path);
  if (orderRoute && req.method === "GET") {
    const who = accessTokens.get((req.headers.authorization || "").replace("Bearer ", ""));
    if (!who) return fail(res, 401, "INVALID_CREDENTIALS", "Not authenticated.");
    const mine = orders.filter((o) => o.owner === who).reverse();
    if (!orderRoute[1]) {
      const url = new URL(req.url, "http://mock");
      const page = Math.max(1, Number(url.searchParams.get("page") || 1));
      const size = Math.min(100, Math.max(1, Number(url.searchParams.get("page_size") || 20)));
      return send(res, 200, {
        items: mine.slice((page - 1) * size, page * size).map(orderBody),
        page,
        page_size: size,
        total: mine.length,
      });
    }
    const found = mine.find((o) => o.id === orderRoute[1]);
    if (!found) return fail(res, 404, "NOT_FOUND", "Resource not found.");
    return send(res, 200, orderBody(found));
  }
  // Quotations require a valid access token. The catalog (products) is public, like the real backend.
  const authed = accessTokens.has((req.headers.authorization || "").replace("Bearer ", ""));
  const catalog =
    /^\/api\/v1\/products(?:\/([^/]+))?(?:\/(parameters|validate-configuration|model))?$/.exec(
      path,
    );
  const quotationRoute = /^\/api\/v1\/quotations(?:\/([^/]+))?(?:\/(status))?$/.exec(path);
  if (quotationRoute) {
    if (!authed) return fail(res, 401, "INVALID_CREDENTIALS", "Not authenticated.");
  }
  const owner = accessTokens.get((req.headers.authorization || "").replace("Bearer ", ""));
  if (path.startsWith(`${BASE}/admin/`)) {
    const actor = owner ? users.get(owner) : null;
    if (!actor || actor.role !== "ADMIN") return fail(res, 403, "FORBIDDEN", "Admin only.");
    if (req.method === "GET" && path === `${BASE}/admin/quotations`) {
      return send(res, 200, { items: [], page: 1, page_size: 20, total: 0 });
    }
    if (req.method === "GET" && path === `${BASE}/admin/jobs`) {
      return send(res, 200, { items: [], page: 1, page_size: 20, total: 0 });
    }
    if (req.method === "GET" && path === `${BASE}/admin/reports/stock-reconciliation`) {
      return send(res, 200, {
        checked_at: new Date().toISOString(),
        ok: true,
        discrepancies: [],
      });
    }
    if (req.method === "GET" && path === `${BASE}/admin/materials`) {
      return send(res, 200, {
        items: adminMaterials,
        page: 1,
        page_size: 20,
        total: adminMaterials.length,
      });
    }
    if (req.method === "POST" && path === `${BASE}/admin/materials`) {
      const body = await readBody(req);
      const created = {
        id: randomUUID(),
        code: body.code,
        name: body.name,
        unit: body.unit,
        on_hand_quantity: "0.0000",
        reserved_quantity: "0.0000",
        available_quantity: "0.0000",
        procurement_lead_time_days: body.procurement_lead_time_days ?? null,
        is_active: true,
        current_price: null,
      };
      adminMaterials.push(created);
      adminPrices.set(created.id, []);
      return send(res, 201, created);
    }
    const priceListMatch = path.match(/^\/api\/v1\/admin\/materials\/([^/]+)\/prices$/);
    if (req.method === "GET" && priceListMatch) {
      const list = adminPrices.get(priceListMatch[1]) || [];
      return send(res, 200, { items: list, page: 1, page_size: 10, total: list.length });
    }
    if (req.method === "POST" && path === `${BASE}/admin/prices`) {
      const body = await readBody(req);
      const created = {
        id: randomUUID(),
        material_id: body.material_id,
        unit_price: String(body.unit_price ?? body.price),
        currency: body.currency || "USD",
        effective_from: body.effective_from || new Date().toISOString(),
        created_at: new Date().toISOString(),
        created_by: actor.id,
        note: null,
      };
      const list = adminPrices.get(body.material_id) || [];
      list.unshift(created);
      adminPrices.set(body.material_id, list);
      const mat = adminMaterials.find((m) => m.id === body.material_id);
      if (mat) {
        mat.current_price = {
          unit_price: created.unit_price,
          currency: created.currency,
          effective_from: created.effective_from,
        };
      }
      return send(res, 201, created);
    }
    return fail(res, 404, "NOT_FOUND", "Admin mock endpoint not found.");
  }
  if (catalog) {
    const [, id, action] = catalog;
    if (!id && req.method === "GET") return send(res, 200, PRODUCTS);
    const found = PRODUCTS.find((p) => p.id === id);
    if (!found) return fail(res, 404, "NOT_FOUND", "Product not found.");
    if (!action && req.method === "GET") return send(res, 200, found);
    if (action === "parameters" && req.method === "GET") return send(res, 200, PARAMETERS[id]);
    if (action === "validate-configuration" && req.method === "POST") {
      const { configuration } = await readBody(req);
      return send(res, 200, validateConfig(PARAMETERS[id], configuration || {}));
    }
    if (action === "model" && req.method === "POST") {
      const { configuration } = await readBody(req);
      const result = validateConfig(PARAMETERS[id], configuration || {});
      if (!result.valid) return fail(res, 422, "VALIDATION_FAILED", "Invalid configuration.");
      if (id !== MODEL_PRODUCT_ID) {
        return fail(res, 404, "MODEL_NOT_AVAILABLE", "No hay un modelo 3D disponible.");
      }
      modelRequests += 1;
      const origin = `http://localhost:${PORT}`;
      const tune = encodeURIComponent(String(result.normalized_configuration.tune));
      return send(res, 200, {
        catalog_version: "20261208T153000Z-ab12cd3",
        glb_url: `${origin}/__assets/model.glb?tune=${tune}&n=${modelRequests}`,
        poster_url: `${origin}/__assets/poster.png?n=${modelRequests}`,
        expires_at: new Date(Date.now() + 900_000).toISOString(),
        parts: MODEL_PARTS,
      });
    }
  }
  if (req.method === "POST" && path === `${BASE}/quotations`) {
    const body = await readBody(req);
    const found = PRODUCTS.find((p) => p.id === body.product_id);
    if (!found || !body.destination)
      return fail(res, 422, "VALIDATION_FAILED", "Invalid quotation request.");
    const result = validateConfig(PARAMETERS[found.id], body.configuration || {});
    if (!result.valid) return fail(res, 422, "VALIDATION_FAILED", "Invalid configuration.");
    const quotation = {
      id: randomUUID(),
      owner,
      product: found,
      configuration: result.normalized_configuration,
      country: body.destination.country_code,
      polls: 0,
      createdAt: new Date(),
    };
    quotations.push(quotation);
    return send(res, 202, statusBody(quotation));
  }
  if (quotationRoute && req.method === "GET") {
    const [, id, action] = quotationRoute;
    if (!id) {
      // Newest first, paginated like the real API.
      const url = new URL(req.url, "http://mock");
      const page = Math.max(1, Number(url.searchParams.get("page") || 1));
      const size = Math.min(100, Math.max(1, Number(url.searchParams.get("page_size") || 20)));
      const mine = quotations.filter((q) => q.owner === owner).reverse();
      return send(res, 200, {
        items: mine.slice((page - 1) * size, page * size).map(detailBody),
        page,
        page_size: size,
        total: mine.length,
      });
    }
    const quotation = quotations.find((q) => q.id === id && q.owner === owner);
    if (!quotation) return fail(res, 404, "NOT_FOUND", "Resource not found.");
    if (action === "status") {
      // Each status request moves the scripted pipeline one step forward.
      quotation.polls += 1;
      return send(res, 200, statusBody(quotation));
    }
    return send(res, 200, detailBody(quotation));
  }
  return fail(res, 404, "NOT_FOUND", "Not found.");
});

server.listen(PORT, () => console.log(`mock api listening on http://localhost:${PORT}${BASE}`));
