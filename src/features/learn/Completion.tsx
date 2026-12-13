import { Link } from 'react-router'
import { primaryButton } from '../../components/styles.ts'

const bubbles = Array.from({ length: 14 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  size: 10 + ((index * 7) % 22),
  delay: `${(index % 7) * 0.18}s`,
}))

/** The screen after a step: score, XP and a few rising bubbles. */
export function Completion({ title, score, xp, detail, nextLabel, onNext }: { title: string; score: number; xp: number; detail?: string; nextLabel: string; onNext: string }) {
  const percent = Math.round(score * 100)
  return (
    <section className="card-hero relative overflow-hidden rounded-[1.75rem] px-6 py-10 text-center">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {bubbles.map((bubble, index) => (
          <span key={index} className="bubble" style={{ left: bubble.left, width: bubble.size, height: bubble.size, animationDelay: bubble.delay }} />
        ))}
      </div>
      <p className="text-caption font-semibold tracking-wider text-white/75 uppercase">{title}</p>
      <p className="num-display mt-3 text-[4.5rem]">
        {percent}
        <span className="text-[1.5rem] tracking-normal text-white/70">%</span>
      </p>
      <p className="mt-1 text-white/80">{percent >= 90 ? 'Stark!' : percent >= 60 ? 'Gut gemacht.' : 'Dranbleiben, das wird.'}</p>
      {(xp > 0 || detail) && (
        <p className="mt-4 inline-flex gap-3 rounded-full bg-white/15 px-4 py-1.5 text-small font-semibold">
          {xp > 0 && <span>+{xp} XP</span>}
          {detail && <span className="font-normal text-white/80">{detail}</span>}
        </p>
      )}
      <Link to={onNext} replace className={`${primaryButton} relative mt-7 w-full !bg-white ![background-image:none] !text-[#15161b]`}>
        {nextLabel}
      </Link>
    </section>
  )
}
