// Minimal stand-in for the backend auth contract (openapi-draft.yaml), used by the Playwright
// smoke test when no real backend is configured. Run: node e2e/mock-api.mjs
// Env: MOCK_API_PORT (default 4010), MOCK_ALLOWED_ORIGIN (default http://localhost:3000).
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_API_PORT || 4010);
const ORIGIN = process.env.MOCK_ALLOWED_ORIGIN || "http://localhost:3000";
const BASE = "/api/v1";

const users = new Map(); // email -> { id, name, email, role, password }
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
    { "Set-Cookie": `refresh_token=${refresh}; Path=/; HttpOnly; SameSite=Lax` },
  );
}

const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

const server = createServer(async (req, res) => {
  const path = (req.url || "").split("?")[0];
  if (req.method === "OPTIONS") {
    return send(res, 204, undefined, {
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
  }
  if (path === `${BASE}/health`) return send(res, 200, { status: "ok" });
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
      "Set-Cookie": "refresh_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    });
  }
  if (req.method === "GET" && path === `${BASE}/auth/me`) {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const email = accessTokens.get(token);
    if (!email) return fail(res, 401, "INVALID_CREDENTIALS", "Not authenticated.");
    return send(res, 200, publicUser(users.get(email)));
  }
  return fail(res, 404, "NOT_FOUND", "Not found.");
});

server.listen(PORT, () => console.log(`mock api listening on http://localhost:${PORT}${BASE}`));
