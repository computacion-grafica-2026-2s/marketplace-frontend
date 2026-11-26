import type { components } from "./schema";

/** Types come from the generated OpenAPI schema. Do not hand-write contract types. */
export type User = components["schemas"]["User"];
export type TokenResponse = components["schemas"]["TokenResponse"];
export type RegisterRequest = components["schemas"]["RegisterRequest"];
export type LoginRequest = components["schemas"]["LoginRequest"];
