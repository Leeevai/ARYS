/**
 * Client for the ARYS API. The site and API share one origin
 * (arys-lb.pages.dev, or the Vite proxy locally), so requests are relative
 * and the login cookie is sent automatically.
 */
const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** JSON request that throws ApiError with the server's message on failure. */
export async function api<T = Record<string, unknown>>(
  path: string,
  opts: { method?: string; body?: unknown; raw?: Blob; rawType?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  let body: BodyInit | undefined
  if (opts.raw) {
    body = opts.raw
    headers['content-type'] = opts.rawType ?? opts.raw.type
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body)
    headers['content-type'] = 'application/json'
  }
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method: opts.method ?? 'GET', headers, body, credentials: 'same-origin', signal: opts.signal })
  } catch {
    throw new ApiError(0, 'Can’t reach the server. Check your connection and try again.')
  }
  let data: Record<string, unknown> = {}
  try {
    data = await res.json()
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) throw new ApiError(res.status, (data.error as string) ?? 'Something went wrong')
  return data as T
}

/* ---------- public forms (kept forgiving, with a WhatsApp fallback) ---------- */

export type ApiResult = { ok: true; data: Record<string, unknown> } | { ok: false; status: number; error?: string }

export async function postJson(path: string, body: unknown, timeoutMs = 12000): Promise<ApiResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const data = await api(path, { method: 'POST', body, signal: ctrl.signal })
    return { ok: true, data }
  } catch (e) {
    const err = e as ApiError
    return { ok: false, status: err.status ?? 0, error: err.message }
  } finally {
    clearTimeout(timer)
  }
}

/** True when the server can't be reached at all (so a WhatsApp fallback makes sense). */
export const isUnreachable = (r: ApiResult) => !r.ok && (r.status === 0 || r.status === 404 || r.status === 405 || r.status >= 500)
