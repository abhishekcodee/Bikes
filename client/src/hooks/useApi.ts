import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'

/** Fetches a GET endpoint with loading / error state and a reload function. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(Boolean(path))
  const ctrl = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    if (!path) return
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setLoading(true)
    setError(null)
    try {
      setData(await api<T>(path, { signal: c.signal }))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e as ApiError)
    } finally {
      if (!c.signal.aborted) setLoading(false)
    }
  }, [path])

  useEffect(() => {
    load()
    return () => ctrl.current?.abort()
  }, [load])

  return { data, error, loading, reload: load, setData }
}
