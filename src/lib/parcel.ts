// Why this parcel: the sentence a person reads, built from that parcel's own numbers.
// Every clause is driven by the record, so two parcels with different numbers cannot read the same.
import { formatNumber } from './data'
import type { Tech } from './plant'

export type ParcelFacts = {
  lat: number
  lon: number
  area_km2: number
  ghi_daily: number | null
  wind_ms?: number | null
  grid_km: number | null
  grid_kv: number | null
  grid_class: string | null
  road_km: number | null
  city_km: number | null
  score: number | null
}

const n = (v: number | null | undefined, digits = 0) => formatNumber(v ?? null, digits)

export function parcelReason(
  f: ParcelFacts,
  opts: { lang: 'ar' | 'en'; tech: Tech | null; lcoeSolar: number | null; lcoeWind: number | null; screens: string[] },
): string[] {
  const ar = opts.lang === 'ar'
  const out: string[] = []

  // 1. the resource it actually has, and which one wins
  const sun = f.ghi_daily === null
    ? null
    : ar
      ? `${n(f.ghi_daily, 2)} كيلوواط ساعة لكل متر مربع في اليوم (${n((f.ghi_daily ?? 0) * 365.25)} في السنة)`
      : `${n(f.ghi_daily, 2)} kWh per m² a day (${n((f.ghi_daily ?? 0) * 365.25)} a year)`
  const wind = typeof f.wind_ms === 'number'
    ? ar
      ? `وريح بمعدل ${n(f.wind_ms, 2)} متر في الثانية عند ٥٠ مترًا`
      : `and wind averaging ${n(f.wind_ms, 2)} m/s at 50 m`
    : ar
      ? 'وريح غير متاحة لهذه القطعة'
      : 'and wind not available for this parcel'

  if (sun) {
    out.push(ar ? `تستقبل هذه القطعة شمسًا بمقدار ${sun}، ${wind}.` : `This parcel gets ${sun}, ${wind}.`)
  } else {
    out.push(ar ? `الشمس غير متاحة لهذه القطعة، ${wind}.` : `Sunlight is not available for this parcel, ${wind}.`)
  }

  // 2. which technology is cheaper here, with both costs shown, so the label and the price agree
  if (opts.tech && opts.lcoeSolar !== null && opts.lcoeWind !== null) {
    const mine = opts.tech === 'solar' ? opts.lcoeSolar : opts.lcoeWind
    const other = opts.tech === 'solar' ? opts.lcoeWind : opts.lcoeSolar
    out.push(
      ar
        ? `${opts.tech === 'solar' ? 'الشمس' : 'الرياح'} أرخص هنا: ${n(mine, 1)} دولار للميجاوات ساعة مقابل ${n(other, 1)} ${opts.tech === 'solar' ? 'للرياح' : 'للشمس'}.`
        : `${opts.tech === 'solar' ? 'Solar' : 'Wind'} is cheaper here at ${n(mine, 1)} $/MWh against ${n(other, 1)} for ${opts.tech === 'solar' ? 'wind' : 'solar'}.`,
    )
  }

  // 3. how it connects and how far it is from people
  const line = f.grid_km === null
    ? ar ? 'أقرب خط كهرباء غير معروف' : 'the nearest power line is unknown'
    : f.grid_kv
      ? ar ? `أقرب خط ${n(f.grid_kv)} كيلوفولت على ${n(f.grid_km, 1)} كم` : `the nearest ${n(f.grid_kv)} kV line is ${n(f.grid_km, 1)} km away`
      : ar ? `أقرب خط على ${n(f.grid_km, 1)} كم وفولتيته غير معروفة` : `the nearest line is ${n(f.grid_km, 1)} km away and its voltage is unknown`
  const road = f.road_km === null
    ? ar ? 'وأقرب طريق غير معروف' : 'the nearest road is unknown'
    : ar ? `وأقرب طريق على ${n(f.road_km, 1)} كم` : `the nearest road is ${n(f.road_km, 1)} km away`
  const city = f.city_km === null
    ? ar ? 'وأقرب مدينة غير معروفة' : 'the nearest city is unknown'
    : ar ? `وأقرب مدينة على ${n(f.city_km, 1)} كم` : `the nearest city is ${n(f.city_km, 1)} km away`
  out.push(ar ? `الاتصال: ${line}، ${road}، ${city}.` : `Connection: ${line}, ${road}, and ${city}.`)

  // 4. what the screens left out around it, and the size and score that came out
  const screens = opts.screens.filter((k) => SCREEN_KEYS.some((known) => k.toLowerCase().includes(known)))
  const screenText = ar
    ? `مرّت القطعة من الفلاتر التي تستبعد ${screens.length ? screens.map((s) => screenLabel(s, true)).join('، ') : 'الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪'}`
    : `The parcel passed the screens that exclude ${screens.length ? screens.map((s) => screenLabel(s, false)).join(', ') : 'water, built-up land, farmland, protected areas and slopes over 5%'}`
  out.push(
    ar
      ? `${screenText}، ومساحتها ${n(f.area_km2)} كم²، ودرجة ملاءمتها ${n(f.score, 1)} من ١٠٠.`
      : `${screenText}; it is ${n(f.area_km2)} km² and scores ${n(f.score, 1)} out of 100.`,
  )
  return out
}

/** The constraint strings the pipeline writes are machine names; these are the words a reader gets. */
const SCREEN_KEYS = ['land', 'slope', 'water', 'urban', 'farm', 'protected', 'other']

function screenLabel(key: string, ar: boolean): string {
  const k = key.toLowerCase()
  if (k.includes('other')) return ar ? 'مواقع أخرى مستبعدة' : 'other excluded land'
  if (k.includes('slope')) return ar ? 'المنحدرات فوق ٥٪' : 'slopes over 5%'
  if (k.includes('water')) return ar ? 'الماء' : 'water'
  if (k.includes('urban')) return ar ? 'العمران' : 'built-up land'
  if (k.includes('farm')) return ar ? 'الزراعة (المحاصيل)' : 'farmland (cropland)'
  if (k.includes('protected')) return ar ? 'المحميات' : 'protected areas'
  if (k.includes('land')) return ar ? 'ما ليس أرضًا' : 'anything that is not land'
  return key
}
