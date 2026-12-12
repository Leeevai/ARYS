/**
 * Tiny client for the ARYS Worker API.
 * On Cloudflare the API lives on the same domain, so the base is empty.
 * Other hosts (the GitHub Pages copy) build with VITE_API_BASE set to the
 * Worker's URL.
 */
const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '')

export type ApiResult = { ok: true } | { ok: false; status: number; error?: string }

export async function postJson(path: string, body: unknown, timeoutMs = 12000): Promise<ApiResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (res.ok) return { ok: true }
    let error: string | undefined
    try {
      error = ((await res.json()) as { error?: string }).error
    } catch {
      /* not JSON */
    }
    return { ok: false, status: res.status, error }
  } catch {
    // offline, blocked, timed out, or no API on this host
    return { ok: false, status: 0 }
  } finally {
    clearTimeout(timer)
  }
}

/** True when the server can't be reached at all (so a WhatsApp fallback makes sense). */
export const isUnreachable = (r: ApiResult) => !r.ok && (r.status === 0 || r.status === 404 || r.status === 405 || r.status >= 500)
