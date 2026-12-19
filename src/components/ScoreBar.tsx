import { useI18n } from '../i18n'

export function ScoreBar({ score, label, tone = 'leaf', digits = 0 }: { score: number | null; label: string; tone?: 'leaf' | 'solar'; digits?: number }) {
  const { t } = useI18n()
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score))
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
