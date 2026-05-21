/** Parse JSON API responses; surfaces plain-text errors (e.g. 413 HTML). */
export async function parseApiJson<T = Record<string, unknown>>(
  res: Response,
): Promise<{ ok: boolean; status: number; data: T; raw: string }> {
  const raw = await res.text();
  if (!raw) {
    return { ok: res.ok, status: res.status, data: {} as T, raw };
  }
  try {
    return {
      ok: res.ok,
      status: res.status,
      data: JSON.parse(raw) as T,
      raw,
    };
  } catch {
    const friendly =
      res.status === 413 || /entity too large/i.test(raw)
        ? "Recording too large — try shorter clips or re-record at lower quality."
        : raw.slice(0, 200) || `Request failed (${res.status})`;
    return {
      ok: false,
      status: res.status,
      data: { error: friendly } as T,
      raw,
    };
  }
}

export function apiErrorMessage(
  data: Record<string, unknown> | undefined,
  fallback: string,
): string {
  const err = data?.error;
  return typeof err === "string" && err.trim() ? err : fallback;
}
