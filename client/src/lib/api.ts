const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  status: number
  code?: string
  fields?: Record<string, string>
  constructor(status: number, message: string, code?: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

type Opts = { method?: string; body?: unknown; signal?: AbortSignal }

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
  let res: Response
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      credentials: 'include',
      headers: opts.body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? (isForm ? (opts.body as FormData) : JSON.stringify(opts.body)) : undefined,
      signal: opts.signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'NETWORK')
  }
  const type = res.headers.get('content-type') || ''
  const data = type.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    const e = data?.error
    throw new ApiError(res.status, e?.message || `Request failed (${res.status}).`, e?.code, e?.fields)
  }
  return data as T
}

/** Absolute URL for links that the browser downloads directly (receipts, documents, exports). */
export const apiUrl = (path: string) => `${BASE}/api${path}`

/** Downloads a protected file via fetch so API errors can be shown instead of a blank tab. */
export async function download(path: string, fallbackName: string) {
  const res = await fetch(apiUrl(path), { credentials: 'include' })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(res.status, data?.error?.message || 'Download failed.')
  }
  const blob = await res.blob()
  const cd = res.headers.get('content-disposition') || ''
  const name = /filename="([^"]+)"/.exec(cd)?.[1] || fallbackName
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
