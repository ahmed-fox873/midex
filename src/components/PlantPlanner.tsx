import { useState } from 'react'
import { useI18n } from '../i18n'
import { formatNumber } from '../lib/data'
import { IRENA_2025, OPEX_2023, defaultWacc, lcoe, lifetimeCost, type CostInputs } from '../lib/cost'
import { SourceChip } from './Provenance'

/** Lifecycle emissions of the plant itself, IPCC AR5 Annex III medians in gCO2eq/kWh.
 *  Subtracting this is what makes "avoided" honest rather than flattering. */
const LIFECYCLE_SOLAR = 48

/** Displacing fossil generation: the plant's output is electricity, the fuel it replaces was burned
 *  at an average fossil efficiency of 40%, and one tonne of oil equivalent is 11.63 MWh of heat.
 *  Both constants are conventions, not measurements, and are printed with the result. */
const FOSSIL_EFFICIENCY = 0.4
const TOE_PER_GWH_THERMAL = 86
const BARRELS_PER_TOE = 7.33

const SIZES = [10, 50, 100, 200]

export type PlannerPlace = {
  iso3: string
  name: string
  solarCf: number | null
  insolationKwhM2Year: number | null
  gridIntensity: number | null
  carbonYear: number | null
  cells: number
  point?: { lat: number; lon: number } | null
}

export function PlantPlanner({ place }: { place: PlannerPlace }) {
  const { t, lang } = useI18n()
  const [capacityMw, setCapacityMw] = useState(50)
  const ar = lang === 'ar'

  const cf = place.solarCf
  const isOecd = defaultWacc(place.iso3) === 0.05

  if (cf === null || !(cf > 0)) {
    return (
      <div className="card">
        <h2 className="text-lg font-semibold">{ar ? 'محطة شمسية هنا' : 'A solar plant here'}</h2>
        <p className="muted mt-2 text-sm">
          {ar
            ? 'غير متاح: لا توجد خلايا أرضية كافية لحساب مورد شمسي لهذا المكان.'
            : 'Unavailable: there is not enough land grid here to compute a solar resource for this place.'}
        </p>
      </div>
    )
  }

  const inputs: CostInputs = {
    capexUsdPerKw: IRENA_2025.solar_pv.capexUsdPerKw,
    opexUsdPerKwYear: isOecd ? OPEX_2023.solar_oecd : OPEX_2023.solar_non_oecd,
    capacityFactor: cf,
    waccReal: defaultWacc(place.iso3),
    lifetimeYears: 25,
  }

  const lcoeUsdPerMwh = lcoe(inputs) * 1000
  const annualGwh = (capacityMw * 1000 * cf * 8760) / 1_000_000
  const lifetimeGwh = annualGwh * inputs.lifetimeYears
  const capexUsdM = (capacityMw * 1000 * inputs.capexUsdPerKw) / 1e6
  const totalCostUsdM = lifetimeCost(inputs, capacityMw) / 1e6

  const thermalGwh = annualGwh / FOSSIL_EFFICIENCY
  const toeYear = thermalGwh * TOE_PER_GWH_THERMAL
  const barrelsYear = toeYear * BARRELS_PER_TOE

  const avoidedTYear = place.gridIntensity !== null && place.gridIntensity > LIFECYCLE_SOLAR
    ? annualGwh * 1_000_000 * ((place.gridIntensity - LIFECYCLE_SOLAR) / 1_000_000)
    : null
  const avoidedLifetime = avoidedTYear === null ? null : avoidedTYear * inputs.lifetimeYears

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
              {ar ? 'إنشاء' : 'installed'} · {formatNumber(lcoeUsdPerMwh, 1, lang)} USD/MWh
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

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" href="https://power.larc.nasa.gov/" />
          <SourceChip source="IRENA 2025" period="2025 USD" kind="computed" href="https://www.irena.org/Publications/2026/Jul/Renewable-Power-Generation-Costs-in-2025" />
          {place.gridIntensity !== null ? (
            <SourceChip source="Ember" period={place.carbonYear ? String(place.carbonYear) : '—'} kind="reported" href="https://ember-energy.org/data/yearly-electricity-data/" />
          ) : null}
          <SourceChip source="IPCC AR5" period="2014" kind="reported" href="https://www.ipcc.ch/report/ar5/wg3/" />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'معامل السعة' : 'capacity factor'}</dt><dd className="num">{(cf * 100).toFixed(1)}%</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'الإشعاع' : 'insolation'}</dt><dd className="num">{place.insolationKwhM2Year === null ? t('unavailable') : `${formatNumber(place.insolationKwhM2Year, 0, lang)} kWh/m²/yr`}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'الإنشاء' : 'installed cost'}</dt><dd className="num">{formatNumber(inputs.capexUsdPerKw, 0, lang)} $/kW</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'التشغيل' : 'O&M'}</dt><dd className="num">{formatNumber(inputs.opexUsdPerKwYear, 1, lang)} $/kW/yr</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'العمر' : 'life'}</dt><dd className="num">25 {ar ? 'سنة' : 'yr'}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-white/50">{ar ? 'كثافة الشبكة' : 'grid intensity'}</dt><dd className="num">{place.gridIntensity === null ? t('unavailable') : `${formatNumber(place.gridIntensity, 0, lang)} g/kWh`}</dd></div>
        </dl>

        <p className="muted mt-3 text-[11px] leading-relaxed text-white/40">
          {ar
            ? 'الأرقام محسوبة لا منقولة: التكلفة من معادلة LCOE بمدخلات IRENA، والطاقة من الإشعاع ومن معامل سعة أفضل ٢٥٪ من الأرض. الوقود المُستبدَل يفترض كفاءة ٤٠٪ لمحطة حرارية و١١.٦٣ ميجاوات ساعة حرارية لكل طن مكافئ نفط. الانبعاثات المتجنَّبة تخصم بصمة المحطة نفسها (٤٨ g/kWh). هذه ليست دراسة جدوى لموقع بعينه.'
            : 'These are computed, not quoted: cost from the LCOE formula with IRENA inputs, energy from the insolation and the capacity factor of the best 25% of the land. Fuel displaced assumes a 40% efficient fossil plant and 11.63 MWh thermal per tonne of oil equivalent. Avoided emissions subtract the plant\u2019s own lifecycle footprint (48 g/kWh). This is not a feasibility study for one exact site.'}
        </p>
      </div>
    </div>
  )
}
