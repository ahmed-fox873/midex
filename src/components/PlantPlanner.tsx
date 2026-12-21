import { useState } from 'react'
import { useI18n } from '../i18n'
import { formatNumber } from '../lib/data'
import { plantOutcome } from '../lib/plant'
import { FOSSIL_BENCHMARK, displacedValue } from '../lib/value'
import { SourceChip } from './Provenance'

const SIZES = [10, 50, 100, 200]

export type PlannerPlace = {
  iso3: string
  name: string
  solarCf: number | null
  insolationKwhM2Year: number | null
  gridIntensity: number | null
  carbonYear: number | null
  fossilSharePct: number | null
  cells: number
  point?: { lat: number; lon: number } | null
  note?: string | null
}

export function PlantPlanner({ place }: { place: PlannerPlace }) {
  const { t, lang } = useI18n()
  const [capacityMw, setCapacityMw] = useState(50)
  const [benchmark, setBenchmark] = useState<number>(FOSSIL_BENCHMARK.usdPerMwh)
  const ar = lang === 'ar'

  const cf = place.solarCf

  if (cf === null || !(cf > 0)) {
    return (
      <div className="card">
        <h2 className="text-lg font-semibold">{ar ? 'محطة شمسية هنا' : 'A solar plant here'}</h2>
        <p className="muted mt-2 text-sm">
          {ar
            ? 'لا يوجد رقم على مستوى الدولة: شبكة NASA POWER بدرجة واحدة لا تضع مركز خلية داخل أرض هذه الدولة، أو تضع أقل من ١٦ مركزًا. قائمة الأراضي بالأسفل تعرض إشعاع كل قطعة على حدة، مأخوذًا من أقرب خلية.'
            : 'No country-level figure: NASA POWER\u2019s one-degree grid has no cell centre inside this country\u2019s land, or fewer than 16 of them. The candidate-land list below still shows each parcel\u2019s own irradiance, taken from the nearest cell.'}
        </p>
      </div>
    )
  }

  const outcome = plantOutcome({
    tech: 'solar',
    capacityMw,
    capacityFactor: cf,
    iso3: place.iso3,
    gridIntensity: place.gridIntensity,
  })
  if (!outcome) return null
  const { inputs, lcoeUsdPerMwh, annualGwh, lifetimeGwh, capexUsdM, totalCostUsdM, toeYear, barrelsYear, avoidedTYear, avoidedLifetime } = outcome

  const displaced = displacedValue({
    annualGwh,
    capexUsdM,
    capacityMw,
    opexUsdPerKwYear: inputs.opexUsdPerKwYear,
    fossilSharePct: place.fossilSharePct,
    benchmarkUsdPerMwh: benchmark,
    lifetimeYears: inputs.lifetimeYears,
  })

  const card = 'card'
  const big = 'num text-2xl sm:text-3xl font-bold'

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              {ar ? 'خطّط لمحطة شمسية هنا' : 'Plan a solar plant here'}
            </h2>
            <p className="muted mt-1 text-sm">
              {place.name}
              {place.point ? ` · ${formatNumber(place.point.lat, 2, lang)}, ${formatNumber(place.point.lon, 2, lang)}` : ''}
            </p>
            {place.note ? <p className="mt-1 text-[11px] leading-relaxed text-amber-200/70">{place.note}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SIZES.map((mw) => (
              <button
                key={mw}
                onClick={() => setCapacityMw(mw)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${capacityMw === mw ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/65'}`}
              >
                {mw} MW
              </button>
            ))}
            <label className="sr-only" htmlFor="capacity">{ar ? 'سعة المحطة بالميجاوات' : 'Plant capacity in MW'}</label>
            <input
              id="capacity"
              type="number"
              min={1}
              max={2000}
              value={capacityMw}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v > 0) setCapacityMw(Math.min(2000, Math.round(v)))
              }}
              className="w-20 rounded-lg border border-white/12 bg-white/5 px-2 py-1 text-xs num"
            />
            <span className="text-xs text-white/45">MW</span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={card}>
            <div className="text-xs text-white/50">{ar ? 'التكلفة' : 'Cost'}</div>
            <div className={`mt-1 ${big}`}>{formatNumber(capexUsdM, 1, lang)}<span className="text-sm font-normal text-white/55"> M$</span></div>
            <div className="muted mt-1 text-xs">
              {ar ? 'إنشاء' : 'installed'} · <span data-metric="lcoe">{formatNumber(lcoeUsdPerMwh, 1, lang)}</span> USD/MWh
            </div>
            <div className="muted mt-1 text-[11px] text-white/35">
              {ar ? `إجمالي العمر: ${formatNumber(totalCostUsdM, 1, lang)} M$` : `lifetime: ${formatNumber(totalCostUsdM, 1, lang)} M$`}
            </div>
          </div>

          <div className={card}>
            <div className="text-xs text-white/50">{ar ? 'الطاقة المنتجة' : 'Energy produced'}</div>
            <div className={`mt-1 ${big}`}>{formatNumber(annualGwh, 0, lang)}<span className="text-sm font-normal text-white/55"> GWh</span></div>
            <div className="muted mt-1 text-xs">{ar ? 'في السنة' : 'a year'}</div>
            <div className="muted mt-1 text-[11px] text-white/35">
              {ar ? `خلال ٢٥ سنة: ${formatNumber(lifetimeGwh, 0, lang)} GWh` : `over 25 years: ${formatNumber(lifetimeGwh, 0, lang)} GWh`}
            </div>
          </div>

          <div className={card}>
            <div className="text-xs text-white/50">{ar ? 'وقود أحفوري مُستبدَل' : 'Fossil fuel displaced'}</div>
            <div className={`mt-1 ${big}`}>{formatNumber(barrelsYear / 1000, 1, lang)}<span className="text-sm font-normal text-white/55"> {ar ? 'ألف برميل' : 'k bbl'}</span></div>
            <div className="muted mt-1 text-xs">{ar ? 'في السنة' : 'a year'}</div>
            <div className="muted mt-1 text-[11px] text-white/35">
              {formatNumber(toeYear, 0, lang)} {ar ? 'طن مكافئ نفط' : 'toe'}
            </div>
          </div>

          <div className={card}>
            <div className="text-xs text-white/50">{ar ? 'انبعاثات متجنَّبة' : 'Emissions avoided'}</div>
            <div className={`mt-1 ${big}`}>
              {avoidedTYear === null ? <span className="text-base font-normal text-white/45">{t('unavailable')}</span> : formatNumber(avoidedTYear, 0, lang)}
              {avoidedTYear === null ? null : <span className="text-sm font-normal text-white/55"> tCO₂</span>}
            </div>
            <div className="muted mt-1 text-xs">{ar ? 'في السنة' : 'a year'}</div>
            <div className="muted mt-1 text-[11px] text-white/35">
              {avoidedLifetime === null
                ? (ar ? 'كثافة كربون الشبكة غير متاحة' : 'grid carbon intensity unavailable')
                : (ar ? `خلال ٢٥ سنة: ${formatNumber(avoidedLifetime / 1000, 0, lang)} ألف طن` : `over 25 years: ${formatNumber(avoidedLifetime / 1000, 0, lang)}k t`)}
            </div>
          </div>
        </div>

        {/* Every input the number above depends on, on the same panel: a site that hides its own
            assumptions has no standing to criticise a report that hides its. Sourced values name
            their source; our own choices say so in the same line. */}
        <div className="mt-3 rounded-xl border border-white/8 bg-white/[0.02] p-3 text-[11px] leading-relaxed">
          <span className="font-semibold text-white/70">{ar ? 'الافتراضات' : 'Assumptions'}</span>
          <span className="text-white/40"> {ar ? '· كل ما يعتمد عليه رقم الدولار للميجاوات ساعة أعلاه' : '· every input the USD/MWh above depends on'}</span>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-white/70">
            <span>{ar ? 'تكلفة الإنشاء' : 'installed'} <b className="num" dir="ltr">{formatNumber(inputs.capexUsdPerKw, 0, lang)}</b> USD/kW <span className="text-white/35">IRENA 2025, Fig. S1</span></span>
            <span>{ar ? 'تشغيل وصيانة' : 'O&M'} <b className="num" dir="ltr">{formatNumber(inputs.opexUsdPerKwYear, 1, lang)}</b> USD/kW/yr <span className="text-white/35">IRENA 2023, Annex I</span></span>
            <span>{ar ? 'عمر المشروع' : 'life'} <b className="num" dir="ltr">{inputs.lifetimeYears}</b> {ar ? 'سنة' : 'years'} <span className="text-white/35">IRENA Table A1</span></span>
            <span>{ar ? 'معدل خصم حقيقي' : 'real discount rate'} <b className="num" dir="ltr">{formatNumber(inputs.waccReal * 100, 1, lang)}%</b> <span className="text-white/35">IRENA Table A1{ar ? '' : ', regional default'}</span></span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-white/55">
            <span>{ar ? 'معامل السعة' : 'capacity factor'} <b className="num" dir="ltr">{formatNumber(inputs.capacityFactor * 100, 1, lang)}%</b> = {ar ? 'إشعاع NASA POWER' : 'NASA POWER irradiance'} <b className="num" dir="ltr">{place.insolationKwhM2Year === null ? '—' : formatNumber(place.insolationKwhM2Year, 0, lang)}</b> kWh/m²/yr × 0.80 {ar ? 'نسبة أداء' : 'performance ratio'} <span className="rounded bg-amber-400/10 px-1 text-amber-200/80">{ar ? 'اختيارنا' : 'our choice'}</span></span>
            <span>{ar ? 'بدون تدهور أو دعم أو وقود' : 'no degradation, no subsidy, no fuel cost'} <span className="rounded bg-amber-400/10 px-1 text-amber-200/80">{ar ? 'اختيارنا' : 'our choice'}</span></span>
            <span>{ar ? 'الوقود المُزاح عند كفاءة ٤٠٪' : 'displaced fuel at 40% efficiency'} <span className="rounded bg-amber-400/10 px-1 text-amber-200/80">{ar ? 'اختيارنا' : 'our choice'}</span></span>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-leaf-400/25 bg-leaf-400/5 p-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-leaf-200">{ar ? 'قيمة الكهرباء المُزاحة' : 'Value of the electricity displaced'}</h3>
              <p className="muted mt-0.5 text-[11px]">
                {ar
                  ? `ما تحلّ محله هذه المحطة من توليد أحفوري في شبكة ${place.name}، بسعر مرجعي لكل ميجاوات ساعة.`
                  : `The fossil generation this plant replaces on ${place.name}'s grid, at a benchmark price per MWh.`}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] text-white/45" htmlFor="benchmark">{ar ? 'سعر مرجعي $/MWh' : 'benchmark $/MWh'}</label>
              <input
                id="benchmark"
                type="number"
                min={20}
                max={200}
                value={benchmark}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v) && v > 0) setBenchmark(Math.min(200, Math.round(v)))
                }}
                className="w-20 rounded-lg border border-white/12 bg-white/5 px-2 py-1 text-xs num"
              />
            </div>
          </div>

          {displaced === null ? (
            <p className="muted mt-2 text-sm">
              {place.fossilSharePct === null
                ? (ar ? 'غير متاح: Ember لا تنشر مزيج توليد لهذه الدولة، فلا نعرف كم من كهربائها أحفوري.' : 'Unavailable: Ember publishes no generation mix for this country, so the fossil share is unknown.')
                : t('unavailable')}
            </p>
          ) : (
            <>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] text-white/50">{ar ? 'في السنة' : 'a year'}</div>
                  <div className="num text-xl font-bold text-leaf-300 sm:text-2xl">
                    {formatNumber(displaced.netAnnualUsd / 1e6, 2, lang)}<span className="text-sm font-normal text-white/55"> M$</span>
                  </div>
                  <div className="muted text-[11px] text-white/40">
                    {ar ? 'قبل التشغيل والصيانة' : 'before O&M'}: {formatNumber(displaced.grossAnnualUsd / 1e6, 2, lang)} M$
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-white/50">{ar ? 'استرداد التكلفة' : 'simple payback'}</div>
                  <div className="num text-xl font-bold sm:text-2xl">
                    {displaced.paybackYears === null ? t('unavailable') : formatNumber(displaced.paybackYears, 1, lang)}
                    {displaced.paybackYears === null ? null : <span className="text-sm font-normal text-white/55"> {ar ? 'سنة' : 'yr'}</span>}
                  </div>
                  <div className="muted text-[11px] text-white/40">{ar ? 'بلا خصم ولا تمويل' : 'undiscounted, no financing'}</div>
                </div>
                <div>
                  <div className="text-[11px] text-white/50">{ar ? 'صافي ٢٥ سنة' : 'net over 25 years'}</div>
                  <div className={`num text-xl font-bold sm:text-2xl ${displaced.lifetimeNetUsd >= 0 ? 'text-leaf-300' : 'text-amber-300'}`}>
                    {formatNumber(displaced.lifetimeNetUsd / 1e6, 1, lang)}<span className="text-sm font-normal text-white/55"> M$</span>
                  </div>
                  <div className="muted text-[11px] text-white/40">
                    {ar ? 'بعد خصم التكلفة' : 'after the build cost'}
                  </div>
                </div>
              </div>
              <p className="num mt-2 text-[11px] text-white/45">
                <bdi dir="ltr">
                  {formatNumber(annualGwh, 1, 'en')} GWh × {formatNumber(displaced.fossilSharePct, 0, 'en')}% × {formatNumber(benchmark, 0, 'en')} $/MWh
                </bdi>
              </p>
              <p className="muted mt-1.5 text-[11px] leading-relaxed text-white/40">
                {ar
                  ? `ليست تعريفة ولا سعر اتفاقية شراء ولا ضمان إيراد: هي قيمة الكهرباء الأحفورية التي تُزاح، بسعر مرجعي من IRENA (${FOSSIL_BENCHMARK.lowUsdPerMwh}–${FOSSIL_BENCHMARK.highUsdPerMwh} $/MWh لبناء جديد يعمل بالغاز، ونستخدم المنتصف ${FOSSIL_BENCHMARK.usdPerMwh}). حصة الوقود الأحفوري من Ember ${place.carbonYear ?? ''}. ويمكنك تغيير السعر المرجعي.`
                  : `This is not a tariff, not a PPA price and not a revenue guarantee: it is the value of the fossil electricity displaced, at an IRENA benchmark (new gas-fired generation ${FOSSIL_BENCHMARK.lowUsdPerMwh}-${FOSSIL_BENCHMARK.highUsdPerMwh} $/MWh, midpoint ${FOSSIL_BENCHMARK.usdPerMwh} used here). Fossil share from Ember ${place.carbonYear ?? ''}. Change the benchmark and it recomputes.`}
              </p>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          <SourceChip source="IRENA 2025" period="2025 USD" kind="computed" href="https://www.irena.org/Publications/2026/Jul/Renewable-Power-Generation-Costs-in-2025" />
          {place.gridIntensity !== null ? (
            <SourceChip source="Ember" period={place.carbonYear ? String(place.carbonYear) : '—'} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
          ) : null}
          <SourceChip source="IPCC AR5" period="2014" kind="reported" href="https://www.ipcc.ch/report/ar5/wg3/" />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'معامل السعة' : 'capacity factor'}</dt><dd className="num" data-metric="cf">{(cf * 100).toFixed(1)}%</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'الإشعاع' : 'insolation'}</dt><dd className="num">{place.insolationKwhM2Year === null ? t('unavailable') : `${formatNumber(place.insolationKwhM2Year, 0, lang)} kWh/m²/yr`}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'الإنشاء' : 'installed cost'}</dt><dd className="num" data-metric="capex">{formatNumber(inputs.capexUsdPerKw, 0, lang)} $/kW</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'التشغيل' : 'O&M'}</dt><dd className="num" data-metric="opex">{formatNumber(inputs.opexUsdPerKwYear, 1, lang)} $/kW/yr</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'العمر' : 'life'}</dt><dd className="num" data-metric="life">25 {ar ? 'سنة' : 'yr'}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'سعر الخصم' : 'discount rate'}</dt><dd className="num" data-metric="wacc">{(inputs.waccReal * 100).toFixed(1)}%</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'كثافة الشبكة' : 'grid intensity'}</dt><dd className="num">{place.gridIntensity === null ? t('unavailable') : `${formatNumber(place.gridIntensity, 0, lang)} g/kWh`}</dd></div>
        </dl>

        <p className="muted mt-3 text-[11px] leading-relaxed text-white/40">
          {ar
            ? 'الأرقام محسوبة لا منقولة: التكلفة من معادلة LCOE بمدخلات IRENA، والطاقة من الإشعاع ومن معامل سعة أفضل ٢٥٪ من الأرض. الوقود المُستبدَل يفترض كفاءة ٤٠٪ لمحطة حرارية و١١.٦٣ ميجاوات ساعة حرارية لكل طن مكافئ نفط. الانبعاثات المتجنَّبة تخصم بصمة المحطة نفسها (٤٨ g/kWh). هذه ليست دراسة جدوى لموقع بعينه.'
            : 'These are computed, not quoted: cost from the LCOE formula with IRENA inputs, energy from the insolation and the capacity factor of the best 25% of the land. Fuel displaced assumes a 40% efficient fossil plant and 11.63 MWh thermal per tonne of oil equivalent. Avoided emissions subtract the plant\u2019s own lifecycle footprint (48 g/kWh). This is not a feasibility study for one exact site.'}
        </p>
        <p className="muted mt-1 text-[11px] leading-relaxed text-amber-200/60">
          {ar
            ? `تكلفة الإنشاء ${formatNumber(inputs.capexUsdPerKw, 0, lang)} $/kW هي متوسط عالمي مرجّح من IRENA، لا رقم هذه الدولة: التكلفة الفعلية في معظم أفريقيا أعلى منه، فاعتبرها حدًّا أدنى.`
            : `The installed cost of ${formatNumber(inputs.capexUsdPerKw, 0, lang)} $/kW is IRENA's global weighted average, not this country's figure: real installed cost in most of Africa runs above it, so treat this as a floor.`}
        </p>
      </div>
    </div>
  )
}
