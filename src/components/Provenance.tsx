import type { ReactNode } from 'react'
import { useReveal } from './Reveal'
import { useI18n } from '../i18n'
import { useCountUp } from './AnimatedNumber'

// reported: published by the source as a statistic. reanalysis: gridded model output, not a site observation.
// computed: derived here from published inputs. modelled: our own model, stated as such.
export type Kind = 'reported' | 'reanalysis' | 'computed' | 'modelled'

/** The promise of the product, in one component: a number never travels without its source. */
export function SourceChip({ source, period, kind, href }: { source: string; period: string; kind: Kind; href?: string }) {
  const { t } = useI18n()
  const kindLabel = t(kind)
  const title = `${source} · ${period} · ${kindLabel}`
  const warn = kind === 'modelled' || kind === 'reanalysis'
  const body = (
    <span className={`chip ${warn ? 'chip-warn' : ''}`} title={title}>
      <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {source} · {period} · {kindLabel}
    </span>
  )
  return href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className="hover:opacity-90">
      {body}
    </a>
  ) : body
}

export function Metric({
  label, value, unit, source, period, kind, href, digits = 0, fallbackWhy,
}: {
  label: string
  value: number | null | undefined
  unit?: string
  source: string
  period: string
  kind: Kind
  href?: string
  digits?: number
  fallbackWhy?: string
}) {
  const { t } = useI18n()
  const missing = value === null || value === undefined || Number.isNaN(value)
  const { shown: animated, ref } = useCountUp(missing ? null : value)
  const shown = missing
    ? t('unavailable')
    : new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(animated ?? value)

  return (
    <div className="card rise">
      <div className="muted text-xs font-medium">{label}</div>
      <div ref={ref as React.RefObject<HTMLDivElement>} className={`num mt-2 text-3xl font-bold ${missing ? 'text-white/35' : 'text-paper'}`}>
        {shown}
        {!missing && unit ? <span className="ms-1.5 text-sm font-medium text-white/55">{unit}</span> : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SourceChip source={source} period={period} kind={kind} href={href} />
      </div>
      {missing && fallbackWhy ? <p className="muted mt-2 text-xs">{fallbackWhy}</p> : null}
    </div>
  )
}

export function Panel({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  const ref = useReveal<HTMLElement>()
  return (
    <section className="card reveal" ref={ref}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
