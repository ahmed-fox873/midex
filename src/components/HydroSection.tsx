import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { asset, formatNumber } from '../lib/data'
import { SourceChip } from './Provenance'

type Reach = { id: number; cms: number; km: number; ord: number; up_m: number; down_m: number; head_m: number; mw: number; p: [number, number][]; flag?: 'structure' | 'fall'; structure?: string; structure_ar?: string; structure_km?: number }
type File = {
  meta: { country: string; source: string; licence: string; terrain: string; method: string; efficiency: number; flow_cutoff_cms: number; generated_at: string; reaches: number; reaches_without_terrain: number }
  reaches: Reach[]
}

/** River reaches and the drop along them. Its own layer, its own caveats, and never part of the
 *  solar or wind score. */
export function HydroSection({ iso3 }: { iso3: string }) {
  const { lang } = useI18n()
  const ar = lang === 'ar'
  const [data, setData] = useState<File | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let alive = true
    setData(null); setMissing(false)
    fetch(asset(`data/hydro/${iso3}.json`))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: File) => { if (alive) setData(d) })
      .catch(() => { if (alive) setMissing(true) })
    return () => { alive = false }
  }, [iso3])

  if (missing || !data) return null
  const top = data.reaches.slice(0, 8)
  const totalMw = data.reaches.reduce((s, r) => s + r.mw, 0)

  return (
    <section className="mt-8">
      <div className="card border-sky-400/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{ar ? 'المياه: مقاطع الأنهار وانحدارها' : 'Water: river reaches and their fall'}</h2>
            <p className="muted mt-1 max-w-2xl text-xs leading-relaxed">
              {ar
                ? `طبقة مستقلة، لا تدخل في درجة الشمس ولا الرياح. ${formatNumber(data.meta.reaches, 0, lang)} مقطعًا نهريًا بمتوسط تصريف لا يقل عن ${formatNumber(data.meta.flow_cutoff_cms, 0, lang)} م³/ث، ولكل مقطع انحداره من التضاريس عند طرفيه، والقدرة = ١٠٠٠ × ٩٫٨١ × التصريف × الانحدار × ${formatNumber(data.meta.efficiency, 2, lang)}.`
                : `Its own layer, and it never enters the solar or wind score. ${formatNumber(data.meta.reaches, 0, lang)} river reaches with an average discharge of at least ${formatNumber(data.meta.flow_cutoff_cms, 0, lang)} m³/s; each reach carries the fall between its two ends from the terrain, and power = 1000 x 9.81 x flow x head x ${formatNumber(data.meta.efficiency, 2, lang)}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <SourceChip source="HydroRIVERS v1" period="HydroSHEDS" kind="reported" href="https://www.hydrosheds.org/products/hydrorivers" />
            <SourceChip source="AWS Terrain" period="terrarium" kind="reported" href="https://registry.opendata.aws/terrain-tiles/" />
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/5 p-3">
          <h3 className="text-xs font-semibold text-amber-200/80">{ar ? 'ما لا تقوله هذه الطبقة' : 'What this layer does not say'}</h3>
          <ul className="muted mt-1.5 space-y-1 text-[11px] leading-relaxed">
            <li>{ar ? 'التصريف متوسط طويل الأمد، فلا يقول شيئًا عن الموسم الجاف، وهو الوقت الذي تنتج فيه محطة الجريان أقل ما يمكن.' : 'The discharge is a long-term average, so it says nothing about the dry season, when a run-of-river plant produces least.'}</li>
            <li>{ar ? 'لا يعرف الحد الأدنى من التصريف البيئي المطلوب، وهو ما يحدد في دول كثيرة إن كان المقطع قابلًا للاستخدام أصلًا.' : 'It does not know the environmental flow requirement, which in many countries decides whether a reach may be used at all.'}</li>
            <li>{ar ? 'لا يعرف حقوق المياه ولا السحب القائم ولا وجود سد أو هدار بالفعل. انحدار كبير غالبًا يعني سدًا قائمًا، والرقم يصف السد لا موقعًا جديدًا.' : 'It does not know water rights, existing abstraction, or whether a dam or weir already exists. A large fall often means an existing dam, and the figure then describes the dam, not a new site.'}</li>
            <li>{ar ? 'الانحدار من التضاريس بين نقطتين، لا من مسار مائي ممسوح ولا من ارتفاع صافي مُصمَّم.' : 'The fall comes from terrain between two points, not from a surveyed waterway or a designed net head.'}</li>
          </ul>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-xs">
            <thead>
              <tr className="text-white/50">
                <th className="px-2 py-2 text-start font-medium">{ar ? 'التصريف م³/ث' : 'flow m³/s'}</th>
                <th className="px-2 py-2 text-start font-medium">{ar ? 'طول المقطع كم' : 'reach km'}</th>
                <th className="px-2 py-2 text-start font-medium">{ar ? 'الانحدار م' : 'fall m'}</th>
                <th className="px-2 py-2 text-start font-medium">{ar ? 'القدرة م.و' : 'power MW'}</th>
                <th className="px-2 py-2 text-start font-medium">{ar ? 'قائم بالفعل' : 'already built'}</th>
              </tr>
            </thead>
            <tbody>
              {top.map((r) => (
                <tr key={r.id} className="border-t border-white/8">
                  <td className="num px-2 py-1.5">{formatNumber(r.cms, 0, lang)}</td>
                  <td className="num px-2 py-1.5">{formatNumber(r.km, 1, lang)}</td>
                  <td className="num px-2 py-1.5">{formatNumber(r.head_m, 0, lang)}</td>
                  <td className="num px-2 py-1.5 text-sky-300">{formatNumber(r.mw, 0, lang)}</td>
                  <td className="px-2 py-1.5">
                    {r.flag === 'structure' ? (
                      <span className="rounded bg-amber-300/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {ar ? (r.structure_ar ?? r.structure) : r.structure}
                      </span>
                    ) : r.flag === 'fall' ? (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60">
                        {ar ? 'انحدار كبير: تحقّق من سد قائم' : 'large fall: check for an existing dam'}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted mt-2 text-[11px] text-white/40">
          {ar
            ? `مجموع القدرة على كل المقاطع ${formatNumber(totalMw, 0, lang)} م.و، وهو مجموع فيزيائي لا إمكانات قابلة للبناء: المقاطع متتالية على النهر نفسه، فلا تُجمع.`
            : `The sum over every reach is ${formatNumber(totalMw, 0, lang)} MW, and it is a physical total, not buildable potential: the reaches sit one after another on the same river, so they cannot be added up.`}
        </p>
        <p className="muted mt-2 text-[11px] leading-relaxed text-white/45">
          {ar
            ? `الصفوف الموسومة باسم سد أو هدار هي منشآت قائمة، والرقم يصفها لا موقعًا جديدًا: ${formatNumber(data.meta.reaches, 0, lang)} مقطعًا، منها ${formatNumber((data.meta as { flagged_structures?: number }).flagged_structures ?? 0, 0, lang)} عند منشأة قائمة معروفة و${formatNumber((data.meta as { flagged_fall?: number }).flagged_fall ?? 0, 0, lang)} بانحدار كبير يستحق التحقق. قائمة المنشآت من مصادر عامة، لا من قاعدة السدود العالمية، لأن ترخيصها لم يُقرأ بعد.`
            : `Rows tagged with a dam or barrage are existing structures, and the figure describes them, not a new site: of ${formatNumber(data.meta.reaches, 0, lang)} reaches, ${formatNumber((data.meta as { flagged_structures?: number }).flagged_structures ?? 0, 0, lang)} sit at a known structure and ${formatNumber((data.meta as { flagged_fall?: number }).flagged_fall ?? 0, 0, lang)} carry a large fall that needs checking. The structure list is a short public list, not the global dam database, whose licence has not been read yet.`}
        </p>
        <p className="muted mt-1 text-[10px] text-white/35">
          HydroRIVERS v1, HydroSHEDS · {data.meta.licence}
        </p>
      </div>
    </section>
  )
}
