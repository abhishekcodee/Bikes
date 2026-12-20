import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

type Tone = 'success' | 'error' | 'info'
interface Toast { id: number; tone: Tone; message: string }
const Ctx = createContext<(message: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((message: string, tone: Tone = 'info') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, tone, message }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000)
  }, [])
  const bar = { success: 'bg-ok', error: 'bg-bad', info: 'bg-signal' }
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2 sm:w-[380px]" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex items-start gap-3 bg-ink-850 border border-line-strong pl-4 pr-3 py-3 shadow-2xl shadow-black/60" role="status">
              <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${bar[t.tone]}`} />
              <p className="text-sm text-fg flex-1 leading-snug">{t.message}</p>
              <button onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))} className="text-dim hover:text-fg text-xs font-mono" aria-label="Dismiss">ESC</button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(Ctx)
