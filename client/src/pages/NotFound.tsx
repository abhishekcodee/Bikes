import { ButtonLink } from '../components/ui/Button'

export default function NotFound() {
  return (
    <div className="flex-1 flex items-center pt-32 pb-24 container-x">
      <div>
        <p className="font-mono text-signal tracking-[0.2em] text-sm">ERROR 404</p>
        <h1 className="display text-7xl sm:text-9xl mt-4">Wrong turn.</h1>
        <p className="mt-5 text-mute max-w-md">The page you are looking for does not exist or has moved.</p>
        <div className="mt-8"><ButtonLink to="/" arrow>Back to home</ButtonLink></div>
      </div>
    </div>
  )
}
