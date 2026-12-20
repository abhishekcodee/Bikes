import { Html, useProgress } from '@react-three/drei'

export function CanvasLoader() {
  const { progress } = useProgress()
  return (
    <Html center>
      <div className="flex flex-col items-center gap-3 w-40">
        <div className="h-px w-full bg-line-strong overflow-hidden"><div className="h-full bg-signal transition-all" style={{ width: `${progress}%` }} /></div>
        <span className="font-mono text-[10px] tracking-[0.2em] text-dim">LOADING {Math.round(progress)}%</span>
      </div>
    </Html>
  )
}
