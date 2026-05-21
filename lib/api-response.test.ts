import { describe, expect, it } from "vitest";
import { apiErrorMessage, parseApiJson } from "./api-response";

describe("parseApiJson", () => {
  it("parses JSON responses", async () => {
    const res = new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
    const parsed = await parseApiJson<{ ok: boolean }>(res);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.ok).toBe(true);
  });

  it("surfaces friendly message for 413 plain-text bodies", async () => {
    const res = new Response("Request Entity Too Large", { status: 413 });
    const parsed = await parseApiJson<{ error?: string }>(res);
    expect(parsed.ok).toBe(false);
    expect(parsed.status).toBe(413);
    expect(parsed.data.error).toMatch(/too large/i);
  });
});

describe("apiErrorMessage", () => {
  it("returns server error when present", () => {
    expect(apiErrorMessage({ error: "Nope" }, "fallback")).toBe("Nope");
  });

  it("falls back when error missing", () => {
    expect(apiErrorMessage({}, "fallback")).toBe("fallback");
  });
});
