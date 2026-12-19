import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'

export function ScoreBar({ score, label, tone = 'leaf', digits = 0 }: { score: number | null; label: string; tone?: 'leaf' | 'solar'; digits?: number }) {
  const { t } = useI18n()
  const target = score === null ? 0 : Math.max(0, Math.min(100, score))
  // the bar grows from zero once, so the number and the bar tell the same story
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) { setPct(target); return }
    const id = requestAnimationFrame(() => setPct(target))
    return () => cancelAnimationFrame(id)
  }, [target])
  const grad = tone === 'solar' ? 'linear-gradient(90deg,#fbbf24,#fcd34d)' : 'linear-gradient(90deg,#34d399,#2dd4bf)'
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-sm text-white/75">{label}</span>
        <span className="num text-sm font-semibold">
          {score === null ? t('unavailable') : `${score.toFixed(digits)}/100`}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-white/10 ring-1 ring-inset ring-white/5" role="img" aria-label={`${label}: ${score === null ? t('unavailable') : score.toFixed(digits)}`}>
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: grad }} />
      </div>
    </div>
  )
}
