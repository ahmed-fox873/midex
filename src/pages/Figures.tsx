import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'

type Row = { figure_ar: string; figure_en: string; origin_ar: string; origin_en: string; kind: 'reported' | 'computed' | 'choice' | 'convention'; where_ar: string; where_en: string }

/** Every figure the site publishes, where it comes from, and whether it is reported by a source,
 *  computed from one, a modelling choice, or a convention. The point of the page is that a reader
 *  can check the status of any number without reading the code. */
const ROWS: Row[] = [
  { figure_ar: 'الإشعاع الشمسي وسرعة الرياح', figure_en: 'Solar irradiance, wind speed at 50 m', origin_ar: 'NASA POWER، مناخ ٢٠٠١–٢٠٢٥، شبكة درجة واحدة و٠٫٥×٠٫٦٢٥', origin_en: 'NASA POWER, climatology 2001-2025, 1 degree and 0.5x0.625 grids', kind: 'reported', where_ar: 'شارة المصدر على كل صفحة', where_en: 'source chip on every page' },
  { figure_ar: 'درجة المورد من ١٠٠', figure_en: 'Resource score out of 100', origin_ar: 'عتباتنا: ١٢٠٠–٢٤٠٠ ك.و.س/م² سنويًا للشمس، و٤–٩ م/ث للرياح', origin_en: 'Our anchors: 1200-2400 kWh/m2 a year for solar, 4-9 m/s for wind', kind: 'choice', where_ar: 'صفحة المنهجية', where_en: 'method page' },
  { figure_ar: 'درجة الدولة', figure_en: 'Country score', origin_ar: 'أفضل ٢٥٪ من مساحة الدولة مرجّحة بالمساحة', origin_en: 'Area-weighted best 25% of the country', kind: 'choice', where_ar: 'تحت كل رقم دولة', where_en: 'under every country figure' },
  { figure_ar: 'درجة القطعة', figure_en: 'Parcel score', origin_ar: '٦٠٪ مورد + ٤٠٪ وصول (شبكة، طريق، مدينة)', origin_en: '60% resource + 40% access (grid, road, city)', kind: 'choice', where_ar: 'لوحة الأراضي المرشحة', where_en: 'candidate-land panel' },
  { figure_ar: 'نسبة الأرض التي تمرّ من الفحص المادي', figure_en: 'Land passing the physical screen', origin_ar: 'استبعاد الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪، من OSM و AWS Terrain', origin_en: 'Water, built-up, cropland, protected areas and slopes over 5% removed, from OSM and AWS Terrain', kind: 'computed', where_ar: 'لوحة الأراضي المرشحة', where_en: 'candidate-land panel' },
  { figure_ar: 'نسبة الأرض داخل مدى خط مرسوم', figure_en: 'Land within reach of a mapped line', origin_ar: 'الأرض نفسها داخل ٦٧ كم من خط كهرباء في OpenStreetMap', origin_en: 'The same land within 67 km of an OpenStreetMap transmission line', kind: 'computed', where_ar: 'لوحة الأراضي المرشحة', where_en: 'candidate-land panel' },
  { figure_ar: 'كثافة كربون الشبكة', figure_en: 'Grid carbon intensity', origin_ar: 'Ember، أحدث سنة متاحة', origin_en: 'Ember, latest available year', kind: 'reported', where_ar: 'شارة المصدر', where_en: 'source chip' },
  { figure_ar: 'حصة الوقود الأحفوري من التوليد', figure_en: 'Fossil share of generation', origin_ar: 'Ember: الفحم + الغاز + وقود أحفوري آخر', origin_en: 'Ember: coal + gas + other fossil', kind: 'reported', where_ar: 'لوحة قيمة الكهرباء المُزاحة', where_en: 'value of displaced electricity panel' },
  { figure_ar: 'تكلفة الإنشاء والتشغيل وسعر الخصم والعمر', figure_en: 'Installed cost, O&M, cost of capital, life', origin_ar: 'IRENA، تقرير تكاليف توليد الطاقة المتجددة ٢٠٢٥ و٢٠٢٣', origin_en: 'IRENA, Renewable Power Generation Costs 2025 and 2023', kind: 'reported', where_ar: 'مدخلات مطبوعة تحت كل تكلفة', where_en: 'inputs printed under every cost' },
  { figure_ar: 'تكلفة الكهرباء (LCOE)', figure_en: 'Levelised cost of electricity', origin_ar: 'معادلتنا على مدخلات IRENA', origin_en: 'Our formula over the IRENA inputs', kind: 'computed', where_ar: 'تحت رقم التكلفة', where_en: 'under the cost figure' },
  { figure_ar: 'الطاقة السنوية', figure_en: 'Annual energy', origin_ar: 'السعة × معامل السعة × ٨٧٦٠ ساعة', origin_en: 'Capacity x capacity factor x 8760 hours', kind: 'computed', where_ar: 'ملاحظة المخطط', where_en: 'planner note' },
  { figure_ar: 'معامل سعة الشمس', figure_en: 'Solar capacity factor', origin_ar: 'الإشعاع × معامل أداء ٠٫٨٠', origin_en: 'Irradiance x a 0.80 performance ratio', kind: 'convention', where_ar: 'صفحة المنهجية', where_en: 'method page' },
  { figure_ar: 'معامل سعة الرياح', figure_en: 'Wind capacity factor', origin_ar: 'منحنى Vestas V112-3.0 MW المنشور، محور ٩٤ م، توزيع رايلي', origin_en: 'Published Vestas V112-3.0 MW curve, 94 m hub, Rayleigh distribution', kind: 'computed', where_ar: 'صفحة المنهجية', where_en: 'method page' },
  { figure_ar: 'الوقود المُستبدَل', figure_en: 'Fuel displaced', origin_ar: 'كفاءة ٤٠٪، ١١٫٦٣ م.و.س حرارية لكل طن مكافئ نفط، ٧٫٣٣ برميل لكل طن', origin_en: '40% efficiency, 11.63 MWh thermal per tonne of oil equivalent, 7.33 barrels per tonne', kind: 'convention', where_ar: 'ملاحظة المخطط', where_en: 'planner note' },
  { figure_ar: 'الانبعاثات المتجنَّبة', figure_en: 'Avoided emissions', origin_ar: 'الطاقة السنوية × (كثافة الشبكة − بصمة دورة الحياة)', origin_en: 'Annual energy x (grid intensity - lifecycle footprint)', kind: 'computed', where_ar: 'ملاحظة المخطط', where_en: 'planner note' },
  { figure_ar: 'بصمة دورة الحياة', figure_en: 'Lifecycle footprint', origin_ar: 'IPCC AR5 الملحق الثالث: ٤٨ شمسية، ١١ ريحية، ٢٤ مائية', origin_en: 'IPCC AR5 Annex III: 48 solar, 11 wind, 24 hydro', kind: 'reported', where_ar: 'شارة المصدر', where_en: 'source chip' },
  { figure_ar: 'قيمة الكهرباء المُزاحة', figure_en: 'Value of electricity displaced', origin_ar: 'الطاقة × حصة الوقود الأحفوري × سعر مرجعي', origin_en: 'Energy x fossil share x a benchmark price', kind: 'computed', where_ar: 'لوحة القيمة، مع الحساب مطبوعًا', where_en: 'value panel, with the arithmetic printed' },
  { figure_ar: 'السعر المرجعي', figure_en: 'The benchmark price', origin_ar: 'منتصف نطاق IRENA المنشور ٥٣–١٠٠ $/م.و.س لتوليد جديد بالغاز، ويعدّله القارئ', origin_en: "Midpoint of IRENA's published 53-100 $/MWh range for new gas-fired generation, adjustable by the reader", kind: 'convention', where_ar: 'لوحة القيمة', where_en: 'value panel' },
  { figure_ar: 'حصة الكهرباء المائية', figure_en: 'Hydro share of electricity', origin_ar: 'Ember', origin_en: 'Ember', kind: 'reported', where_ar: 'الخريطة وصفحة الدولة', where_en: 'map and country page' },
  { figure_ar: 'أسماء الدول والمناطق والعواصم', figure_en: 'Country, region and capital names', origin_ar: 'World Bank و CLDR، والعواصم من Wikidata مع معرّفها', origin_en: 'World Bank and CLDR; capitals from Wikidata with their QID', kind: 'reported', where_ar: 'صفحة المنهجية', where_en: 'method page' },
  { figure_ar: 'الحدود والتقسيمات', figure_en: 'Boundaries and divisions', origin_ar: 'Natural Earth ١:١١٠م و١:١٠م', origin_en: 'Natural Earth 1:110m and 1:10m', kind: 'reported', where_ar: 'صفحة المنهجية', where_en: 'method page' },
  { figure_ar: 'الارتفاعات والمنحدرات', figure_en: 'Elevation and slope', origin_ar: 'AWS Terrain Tiles (Mapzen terrarium)', origin_en: 'AWS Terrain Tiles (Mapzen terrarium)', kind: 'reported', where_ar: 'شارة المصدر', where_en: 'source chip' },
]

const KIND: Record<Row['kind'], { ar: string; en: string; cls: string }> = {
  reported: { ar: 'من المصدر', en: 'reported', cls: 'text-leaf-300' },
  computed: { ar: 'محسوب', en: 'computed', cls: 'text-sky-300' },
  choice: { ar: 'خيار منهجي', en: 'modelling choice', cls: 'text-amber-300' },
  convention: { ar: 'اصطلاح', en: 'convention', cls: 'text-fuchsia-300' },
}

export function Figures() {
  const { lang } = useI18n()
  const ar = lang === 'ar'
  return (
    <div className="shell py-10">
      <h1 className="h-title text-3xl sm:text-4xl">{ar ? 'كل رقم في الموقع ومن أين جاء' : 'Every figure on the site, and where it comes from'}</h1>
      <p className="muted mt-4 max-w-3xl text-sm leading-relaxed">
        {ar
          ? 'هذه القائمة كاملة بقصد: كل رقم يعرضه الموقع مذكور هنا مع مصدره، وهل هو مُبلَّغ من المصدر أم محسوب أم خيار منهجي أم اصطلاح، وأين يظهر على الموقع. لا يوجد رقم لا يمكن تتبّعه إلى هذا الجدول.'
          : 'This list is meant to be complete: every number the site shows appears here with its origin, whether it is reported by a source, computed from one, a modelling choice or a convention, and where on the site it appears. There is no figure that cannot be traced through this table.'}
      </p>

      <div className="mt-6 flex flex-wrap gap-3 text-xs">
        {(['reported', 'computed', 'choice', 'convention'] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${KIND[k].cls.replace('text-', 'bg-')}`} />
            <span className={KIND[k].cls}>{ar ? KIND[k].ar : KIND[k].en}</span>
          </span>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-xs">
          <thead>
            <tr className="text-start text-white/50">
              <th className="px-2 py-2 text-start font-medium">{ar ? 'الرقم' : 'Figure'}</th>
              <th className="px-2 py-2 text-start font-medium">{ar ? 'من أين' : 'Origin'}</th>
              <th className="px-2 py-2 text-start font-medium">{ar ? 'النوع' : 'Kind'}</th>
              <th className="px-2 py-2 text-start font-medium">{ar ? 'أين يُذكر' : 'Stated at'}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r, i) => (
              <tr key={i} className="border-t border-white/8 align-top">
                <td className="px-2 py-2 text-white/85">{ar ? r.figure_ar : r.figure_en}</td>
                <td className="px-2 py-2 text-white/60">{ar ? r.origin_ar : r.origin_en}</td>
                <td className={`px-2 py-2 whitespace-nowrap ${KIND[r.kind].cls}`}>{ar ? KIND[r.kind].ar : KIND[r.kind].en}</td>
                <td className="px-2 py-2 text-white/50">{ar ? r.where_ar : r.where_en}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="muted mt-5 max-w-3xl text-xs leading-relaxed">
        {ar
          ? 'ما لا تغطيه هذه القائمة: هل رقم المصدر نفسه صحيح. ننقل عن Ember وIRENA وNASA POWER كما تنشره، مع السنة والترخيص، وإذا اختلف مصدران نستخدم واحدًا ونقول أيّهما.'
          : 'What this table does not cover: whether a source\u2019s own number is right. Ember, IRENA and NASA POWER are quoted as published, with year and licence; where two sources disagree, the site uses one and says which.'}
      </p>
      <p className="muted mt-3 text-xs">
        <Link to="/methodology" className="text-leaf-300 hover:underline">{ar ? 'المنهجية والمصادر' : 'Method and sources'}</Link>
      </p>
    </div>
  )
}
