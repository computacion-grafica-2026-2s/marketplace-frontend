import { ApiError } from "@/lib/api";

/** Maps `body.<field>` or `<field>` details from an ApiError to a field-keyed map. */
export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const map: Record<string, string> = {};
  for (const detail of error.details) {
    if (!detail.field || !detail.issue) continue;
    const key = detail.field.replace(/^body\./, "");
    if (!map[key]) map[key] = detail.issue;
  }
  return map;
}
