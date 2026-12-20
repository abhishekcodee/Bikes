import { motion, type Variants } from 'framer-motion'

const word: Variants = {
  hidden: { y: '110%' },
  show: (i: number) => ({ y: '0%', transition: { duration: 1, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] } }),
}

/**
 * Masked word-by-word reveal for editorial headings. Visibility is observed on the wrapper
 * (the words themselves start clipped, so they can never be "in view" on their own).
 */
export function SplitText({ text, className = '', delay = 0, accentLast = false, inView = true }: { text: string; className?: string; delay?: number; accentLast?: boolean; inView?: boolean }) {
  const lines = text.split('\n')
  let i = 0
  const trigger = inView ? { whileInView: 'show', viewport: { once: true, amount: 0.3 } } : { animate: 'show' }
  return (
    <motion.span className={`block ${className}`} aria-label={text.replace(/\n/g, ' ')} initial="hidden" {...trigger}
      transition={{ delayChildren: delay }}>
      {lines.map((line, li) => (
        <span key={li} className="block" aria-hidden>
          {line.split(' ').map((w, wi, arr) => {
            const idx = i++
            const last = accentLast && li === lines.length - 1 && wi === arr.length - 1
            return (
              <span key={wi} className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em] mr-[0.2em] last:mr-0">
                <motion.span className={`inline-block ${last ? 'text-signal' : ''}`} variants={word} custom={idx + delay / 0.07}>{w}</motion.span>
              </span>
            )
          })}
        </span>
      ))}
    </motion.span>
  )
}
