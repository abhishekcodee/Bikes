export function Stepper({ steps, current, onSelect }: { steps: string[]; current: number; onSelect?: (i: number) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-3 sm:hidden">
        <span className="eyebrow">Step {current + 1} / {steps.length}</span>
        <span className="display text-lg">{steps[current]}</span>
      </div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={!onSelect || i > current} onClick={() => onSelect?.(i)} className="w-full text-left group disabled:cursor-default">
              <span className={`block h-[3px] transition-colors duration-500 ${i < current ? 'bg-signal' : i === current ? 'bg-fg' : 'bg-line-strong'}`} />
              <span className={`hidden sm:flex mt-3 items-baseline gap-2 ${i <= current ? 'text-fg' : 'text-dim'}`}>
                <span className="font-mono text-[11px] text-dim">0{i + 1}</span>
                <span className="display text-lg">{s}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
