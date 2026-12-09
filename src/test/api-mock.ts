import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

export const API = "http://api.test/api/v1";

export function errorBody(code: string, message: string, correlationId = "corr-123", details = []) {
  return { error: { code, message, correlation_id: correlationId, details } };
}

export const testUser = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "CUSTOMER" as const,
};

export interface MockState {
  /** Access tokens the mock accepts for protected routes. */
  validTokens: Set<string>;
  /** Whether the refresh cookie is considered valid. */
  refreshValid: boolean;
  refreshCalls: number;
  nextToken: number;
}

export function createState(overrides: Partial<MockState> = {}): MockState {
  return {
    validTokens: new Set(),
    refreshValid: false,
    refreshCalls: 0,
    nextToken: 1,
    ...overrides,
  };
}

/** Mock of the auth contract in openapi-draft.yaml. */
export function authHandlers(state: MockState) {
  const issue = () => {
    const token = `token-${state.nextToken++}`;
    state.validTokens.add(token);
    return { access_token: token, token_type: "bearer", expires_in: 900 };
  };
  const bearer = (request: Request) => request.headers.get("Authorization")?.replace("Bearer ", "");
  return [
    http.post(`${API}/auth/register`, async ({ request }) => {
      const body = (await request.json()) as { email: string };
      if (body.email === "taken@example.com") {
        return HttpResponse.json(
          errorBody("EMAIL_ALREADY_REGISTERED", "This email is already registered."),
          { status: 409 },
        );
      }
      return HttpResponse.json({ ...testUser, email: body.email }, { status: 201 });
    }),
    http.post(`${API}/auth/login`, async ({ request }) => {
      const body = (await request.json()) as { email: string; password: string };
      if (body.password !== "correct-horse-battery") {
        return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Invalid email or password."), {
          status: 401,
        });
      }
      state.refreshValid = true;
      return HttpResponse.json(issue());
    }),
    http.post(`${API}/auth/refresh`, () => {
      state.refreshCalls++;
      if (!state.refreshValid) {
        return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Session expired."), {
          status: 401,
        });
      }
      return HttpResponse.json(issue());
    }),
    http.post(`${API}/auth/logout`, () => {
      state.refreshValid = false;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/auth/me`, ({ request }) => {
      const token = bearer(request);
      if (!token || !state.validTokens.has(token)) {
        return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Not authenticated."), {
          status: 401,
        });
      }
      return HttpResponse.json(testUser);
    }),
  ];
}

/**
 * Default handler: a product has no 3D model (what the backend answers for products without one).
 * Tests that exercise the viewer override it with `server.use`.
 */
export const server = setupServer(
  http.post(`${API}/products/:id/model`, () =>
    HttpResponse.json(errorBody("MODEL_NOT_AVAILABLE", "No hay un modelo 3D disponible."), {
      status: 404,
    }),
  ),
);
