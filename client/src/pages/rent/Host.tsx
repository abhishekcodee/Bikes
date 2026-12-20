import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../lib/auth'
import { SplitText } from '../../components/motion/SplitText'
import { Magnetic } from '../../components/motion/Magnetic'
import { ButtonLink } from '../../components/ui/Button'
import { Reveal } from '../../components/ui/Reveal'
import type { RentalMeta } from '../../lib/rentals'

const STEPS = [
  ['Create your listing', 'Add photos, specs, the registration number and the exact pickup point. Riders only see your area until a booking is confirmed.'],
  ['Pass review', 'Our team checks every listing before it goes live. Bikes registered on VANTA get a "Registry verified" badge.'],
  ['Approve each rider', 'Requests arrive with dates and the full price. You see the rider’s name, then their phone and licence number once you accept.'],
  ['Hand over, get it back', 'Record the handover in one tap. At return, settle the deposit and deduct late fees or extra km with a written reason.'],
]

export default function Host() {
  const { user } = useAuth()
  const meta = useApi<RentalMeta>('/rentals/meta')
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '20%'])
  const start = user ? (user.role === 'admin' ? '/admin/fleet/bikes/new' : '/dashboard/host/bikes/new') : `/login?next=${encodeURIComponent('/dashboard/host/bikes/new')}`
  const m = meta.data

  return (
    <>
      <section ref={ref} className="relative min-h-[92svh] grid lg:grid-cols-2 overflow-hidden">
        <div className="relative z-[2] container-x lg:pr-0 flex flex-col justify-end pt-32 pb-14 lg:pb-20">
          <p className="eyebrow mb-6 flex items-center gap-3"><span className="h-px w-10 bg-signal" />List your bike</p>
          <h1 className="display font-extrabold text-[15vw] sm:text-[10vw] lg:text-[5.6vw] xl:text-[96px] leading-[0.86]">
            <SplitText text={'Idle in the garage?\nPut it to work.'} accentLast inView={false} delay={0.2} />
          </h1>
          <p className="mt-6 max-w-md text-mute leading-relaxed">Rent your motorcycle or scooter to verified riders near you. You set the prices, the dates and the deposit, and you approve every booking.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Magnetic><ButtonLink to={start} size="lg" arrow className="w-full sm:w-auto">Start your listing</ButtonLink></Magnetic>
            {!user && <ButtonLink to="/register" size="lg" variant="outline" className="w-full sm:w-auto">Create an account</ButtonLink>}
          </div>
        </div>
        <div className="relative min-h-[50svh] lg:min-h-0 order-first lg:order-none">
          <motion.img style={{ y }} src="/images/bikes/royal-enfield-classic-350.jpg" alt="Royal Enfield Classic 350 parked on a hillside" className="absolute inset-0 h-[115%] w-full object-cover object-[45%_50%]" />
          <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-ink-950 via-ink-950/40 to-transparent" />
          <p className="absolute right-4 bottom-4 font-mono text-[9px] tracking-wider text-fg/50">PHOTO © LALAK KATIYAR / PEXELS</p>
        </div>
      </section>

      <section className="container-x py-24 sm:py-32">
        <div className="grid lg:grid-cols-[1fr_1.6fr] gap-12">
          <div className="lg:sticky lg:top-28 self-start">
            <p className="eyebrow mb-4">How hosting works</p>
            <h2 className="display text-6xl sm:text-7xl"><SplitText text={'Four steps.\nYou stay\nin control.'} accentLast /></h2>
          </div>
          <ol className="border-t border-line">
            {STEPS.map(([t, d], i) => (
              <Reveal key={t} delay={i * 0.05}>
                <li className="grid grid-cols-[64px_1fr] sm:grid-cols-[110px_1fr] gap-4 py-10 border-b border-line">
                  <span className="display text-6xl sm:text-8xl text-signal leading-none">{String(i + 1).padStart(2, '0')}</span>
                  <div><h3 className="display text-3xl sm:text-4xl">{t}</h3><p className="mt-3 text-mute leading-relaxed max-w-lg">{d}</p></div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-line">
        <div className="container-x grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line">
          {[
            ['Your prices', 'Hourly, daily and weekly rates. Long rentals use the cheapest mix automatically.'],
            ['Your deposit', 'Choose the refundable deposit. Deductions need a reason the rider can see and dispute.'],
            ['Your calendar', 'Set the dates the bike is available and block days for service or personal use.'],
            ['Platform fee', m ? (m.commissionPct > 0 ? `${m.commissionPct}% of the rental amount. No fee on the deposit.` : 'No commission is configured right now.') : '…'],
          ].map(([t, d]) => (
            <div key={t} className="bg-ink-950 p-8 sm:p-10"><p className="display text-3xl">{t}</p><p className="mt-3 text-sm text-mute leading-relaxed">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="container-x py-24 sm:py-32 grid lg:grid-cols-2 gap-12 items-end">
        <div>
          <p className="eyebrow mb-4">What you need</p>
          <ul className="space-y-3 text-mute">
            {['A verified email address on your VANTA account', 'The bike’s registration number and a valid insurance policy', 'Clear, recent photos of the actual bike (no stock images)', 'A pickup address where riders can collect and return it'].map((x) => (
              <li key={x} className="flex gap-3"><span className="text-signal font-mono">→</span>{x}</li>
            ))}
          </ul>
        </div>
        <div className="lg:text-right">
          <h2 className="display text-6xl sm:text-8xl"><SplitText text={'Ready when\nyou are.'} accentLast /></h2>
          <div className="mt-8"><Magnetic><ButtonLink to={start} size="lg" variant="light" arrow>Start your listing</ButtonLink></Magnetic></div>
        </div>
      </section>
    </>
  )
}
