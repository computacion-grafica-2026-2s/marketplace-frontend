import { describe, expect, it } from "vitest";
import { metadata } from "@/app/confirm/[token]/page";
import { OUTCOMES, outcomeForError, outcomeForReason } from "@/lib/confirmation/outcomes";
import { ApiError } from "@/lib/api/errors";
import { safeNextPath } from "@/lib/auth/redirect";
import nextConfig from "../../../next.config";

describe("route privacy configuration", () => {
  it("the page asks browsers not to send a Referer, and is not indexed", () => {
    expect(metadata.referrer).toBe("no-referrer");
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("next.config sends Referrer-Policy: no-referrer for /confirm/* and a weaker policy elsewhere", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const referrer = (source: string) =>
      rules.find((r) => r.source === source)?.headers.find((h) => h.key === "Referrer-Policy");
    expect(referrer("/confirm/:path*")?.value).toBe("no-referrer");
    // /login?next=/confirm/<token> carries the token too.
    expect(referrer("/login")?.value).toBe("no-referrer");
    const general = rules.find((r) => r.source !== "/confirm/:path*");
    expect(general?.source).toContain("confirm");
    const sources = rules.map((r) => r.source);
    expect(new Set(sources).size).toBe(sources.length);
  });

  it("the login redirect for a confirm URL is a same-origin path and survives safeNextPath", () => {
    const next = "/confirm/Zq9-abc_DEF";
    expect(safeNextPath(next)).toBe(next);
    expect(safeNextPath("//evil.test/confirm/x")).toBe("/");
    expect(safeNextPath("https://evil.test/confirm/x")).toBe("/");
    // URL parsing strips tabs and newlines, which would turn these into "//evil.test".
    expect(safeNextPath("/\t/evil.test")).toBe("/");
    expect(safeNextPath("/\n/evil.test")).toBe("/");
    expect(safeNextPath("/\r/evil.test")).toBe("/");
    expect(safeNextPath("/ /evil.test")).toBe("/");
    expect(safeNextPath("/quotations?page=2")).toBe("/quotations?page=2");
  });
});

describe("outcome lookup", () => {
  const error = (status: number, code: string) => new ApiError({ status, code, message: "m" });
  it("maps every documented outcome", () => {
    expect(outcomeForError(error(410, "QUOTATION_EXPIRED"))).toBe("QUOTATION_EXPIRED");
    expect(outcomeForError(error(410, "TOKEN_REVOKED"))).toBe("TOKEN_REVOKED");
    expect(outcomeForError(error(409, "INVALID_STATUS"))).toBe("INVALID_STATUS");
    expect(outcomeForError(error(409, "INSUFFICIENT_STOCK"))).toBe("INSUFFICIENT_STOCK");
    expect(outcomeForError(error(404, "NOT_FOUND"))).toBe("NOT_VALID");
    expect(outcomeForError(error(401, "UNAUTHENTICATED"))).toBe("LOGIN_REQUIRED");
    expect(outcomeForError(error(429, "RATE_LIMITED"))).toBe("RATE_LIMITED");
    expect(outcomeForError(error(0, "NETWORK_ERROR"))).toBe("NETWORK");
    expect(outcomeForReason("ALREADY_CONFIRMED")).toBe("ALREADY_CONFIRMED");
  });
  it("falls back safely for anything else", () => {
    expect(outcomeForError(error(500, "INTERNAL_ERROR"))).toBe("UNKNOWN");
    expect(outcomeForError(error(409, "NEW_CODE"))).toBe("UNKNOWN");
    expect(outcomeForError(new Error("boom"))).toBe("UNKNOWN");
    expect(outcomeForError(undefined)).toBe("UNKNOWN");
    expect(outcomeForReason("SOMETHING_ELSE")).toBe("UNKNOWN");
    expect(outcomeForReason(null)).toBe("UNKNOWN");
  });
  it("has copy for every key and never shows a raw code", () => {
    for (const copy of Object.values(OUTCOMES)) {
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.body).not.toMatch(/[A-Z]{3,}_[A-Z]{3,}/);
    }
  });
});
