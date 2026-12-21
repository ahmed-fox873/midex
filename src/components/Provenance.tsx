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
