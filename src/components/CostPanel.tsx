import { useState } from 'react'
import { useI18n } from '../i18n'
import { formatNumber } from '../lib/data'
import { IRENA_2025, OPEX_2023, defaultWacc, lcoe, lifetimeCost, type CostInputs } from '../lib/cost'
import { SourceChip } from './Provenance'

// IPCC AR5 Annex III (2014), lifecycle emission intensity of electricity, median values in gCO2eq/kWh.
// Table A.III.2: solar PV utility 18 / 48 / 180, wind onshore 7 / 11 / 56. We use the medians and say so.
const LIFECYCLE = { solar: 48, wind: 11 } as const

type Props = {
  iso3: string
  gridIntensity: number | null
  solarCf: number | null
  windCf: number | null
  solarCells: number
  windCells: number
}

export function CostPanel({ iso3, gridIntensity, solarCf, windCf, solarCells, windCells }: Props) {
  const { t, lang } = useI18n()
  const [price, setPrice] = useState('')
  const [tech, setTech] = useState<'solar' | 'wind'>(() => {
    if (solarCf === null) return 'wind'
    if (windCf === null) return 'solar'
    return windCf > solarCf ? 'wind' : 'solar'
  })

  const cf = tech === 'solar' ? solarCf : windCf
  const cells = tech === 'solar' ? solarCells : windCells
  const isOecd = defaultWacc(iso3) === 0.05

  if (cf === null) {
    return (
      <div className="card">
        <h2 className="text-lg font-semibold">{t('cost_next')}</h2>
        <p className="muted mt-2 text-sm">{t('unavailable')} · {t('unavailable_why')}</p>
      </div>
    )
  }

  const inputs: CostInputs = {
    capexUsdPerKw: tech === 'solar' ? IRENA_2025.solar_pv.capexUsdPerKw : IRENA_2025.wind_onshore.capexUsdPerKw,
    opexUsdPerKwYear: tech === 'solar'
      ? (isOecd ? OPEX_2023.solar_oecd : OPEX_2023.solar_non_oecd)
      : (isOecd ? OPEX_2023.wind_other_oecd : OPEX_2023.wind_other_non_oecd),
    capacityFactor: cf,
    waccReal: defaultWacc(iso3),
    lifetimeYears: 25,
  }
  const value = lcoe(inputs) // USD/kWh
  const annualGwh = (10 * 1000 * inputs.capacityFactor * 8760) / 1_000_000
  // savings are only shown when the visitor supplies the comparator price, so nothing is assumed
  // avoided emissions compare the plant's lifecycle footprint with the grid it displaces
  const avoided = gridIntensity !== null && gridIntensity > LIFECYCLE[tech]
    ? annualGwh * 1_000_000 * ((gridIntensity - LIFECYCLE[tech]) / 1_000_000)
    : null
  const priceNum = Number(price)
  const savings = price && Number.isFinite(priceNum) && priceNum > 0
    ? (priceNum / 100 - value) * annualGwh * 1_000_000
    : null
  const total = lifetimeCost(inputs, 10)

  return (
    <div className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('cost_next')}</h2>
        <div className="flex gap-1.5">
          {(['solar', 'wind'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTech(k)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${tech === k ? 'bg-leaf-400 text-forest-950' : 'border border-white/12 text-white/65'}`}
            >
              {k === 'solar' ? t('score_solar') : t('score_wind')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="num text-3xl font-bold">{Number.isNaN(value) ? t('unavailable') : formatNumber(value * 1000, 1, lang)}</span>
        <span className="text-sm text-white/55">USD/MWh</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <SourceChip source="IRENA 2025" period="2025 USD" kind="computed" href="https://www.irena.org/Publications/2026/Jul/Renewable-Power-Generation-Costs-in-2025" />
        <SourceChip source="NASA POWER" period="2001–2025" kind="modelled" />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('capex')}</dt><dd className="num">{formatNumber(inputs.capexUsdPerKw, 0, lang)} $/kW</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('opex')}</dt><dd className="num">{formatNumber(inputs.opexUsdPerKwYear, 1, lang)} $/kW/yr</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('capacity_factor')}</dt><dd className="num">{(inputs.capacityFactor * 100).toFixed(1)}%</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('wacc')}</dt><dd className="num">{(inputs.waccReal * 100).toFixed(1)}%</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('lifetime')}</dt><dd className="num">25 {lang === 'ar' ? 'سنة' : 'yr'}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-white/50">{t('cells')}</dt><dd className="num">{formatNumber(cells, 0, lang)}</dd></div>
      </dl>

      <div className="mt-4 rounded-xl border border-white/8 p-3">
        <div className="text-xs text-white/50">{t('ref_plant')}</div>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span>{t('annual_gen')}: <span className="num font-semibold">{formatNumber(annualGwh, 1, lang)}</span> GWh</span>
          <span>{t('lifetime_cost')}: <span className="num font-semibold">{formatNumber(total / 1e6, 1, lang)}</span> M$</span>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-white/8 p-3">
        <div className="text-xs text-white/55">{lang === 'ar' ? 'أثر الكربون' : 'Carbon impact'}</div>
        {avoided === null ? (
          <p className="muted mt-1 text-xs">
            {lang === 'ar'
              ? 'غير متاح: كثافة كربون الشبكة غير متاحة أو أقل من بصمة دورة حياة التقنية.'
              : 'Unavailable: the grid carbon intensity is missing or lower than the technology lifecycle footprint.'}
          </p>
        ) : (
          <>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span>
                {lang === 'ar' ? 'انبعاثات متجنَّبة سنويًا' : 'Avoided emissions a year'}:{' '}
                <span className="num font-semibold text-leaf-300">{formatNumber(avoided, 0, lang)}</span> tCO₂
              </span>
              <span className="text-xs text-white/50">
                {lang === 'ar' ? 'خلال ٢٥ سنة' : 'over 25 years'}: <span className="num">{formatNumber(avoided * 25, 0, lang)}</span> tCO₂
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <SourceChip source="Ember" period={lang === 'ar' ? 'كثافة الشبكة' : 'grid intensity'} kind="reported" />
              <SourceChip source="IPCC AR5 Annex III" period="median" kind="computed" href="https://www.ipcc.ch/site/assets/uploads/2018/02/ipcc_wg3_ar5_annex-iii.pdf" />
            </div>
            <p className="muted mt-1 text-[11px]">
              {lang === 'ar'
                ? `بصمة دورة الحياة المستخدمة: ${LIFECYCLE[tech]} gCO₂/kWh (وسيط AR5).`
                : `Lifecycle footprint used: ${LIFECYCLE[tech]} gCO₂/kWh (AR5 median).`}
            </p>
          </>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-white/8 p-3">
        <label className="text-xs text-white/55" htmlFor="price-input">
          {lang === 'ar' ? 'سعر الكهرباء الذي تدفعه (سنت/كيلوواط ساعة)' : 'The electricity price you pay (cents/kWh)'}
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            id="price-input"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))}
            placeholder={lang === 'ar' ? 'اختياري' : 'optional'}
            className="w-28 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-sm"
          />
          {savings !== null ? (
            <span className="text-xs text-white/70">
              {lang === 'ar' ? 'الوفر السنوي' : 'Annual saving'}: <span className="num font-semibold text-leaf-300">{formatNumber(savings, 0, lang)}</span> $
              {' · '}
              {lang === 'ar' ? 'على مدى العمر' : 'over the lifetime'}: <span className="num font-semibold text-leaf-300">{formatNumber(savings * 25, 0, lang)}</span> $
            </span>
          ) : null}
        </div>
        <p className="muted mt-2 text-[11px] leading-relaxed">
          {lang === 'ar'
            ? 'السعر منك، وليس من مصدر بيانات. الوفر = (السعر − تكلفة الكهرباء) × التوليد السنوي، قبل التمويل والضرائب.'
            : 'The price comes from you, not from a data source. Saving = (your price - LCOE) x annual generation, before financing and taxes.'}
        </p>
      </div>

      <p className="muted mt-3 text-[11px] leading-relaxed">{t('global_benchmark')}</p>
    </div>
  )
}
