import { useI18n } from '../i18n'

/** Every abbreviation and unit a reader meets on a parcel card or the map, explained in place, so no
 *  number has to be guessed at. Reachable from the parcel list and from the map. */
export function Legend() {
  const { lang } = useI18n()
  const ar = lang === 'ar'
  const rows: [string, string, string][] = ar
    ? [
        ['كم²', 'مساحة القطعة', 'مساحة الأرض التي تمرّ من الفحص، بوحدة الكيلومتر المربع.'],
        ['الملاءمة (٠ إلى ١٠٠)', 'درجة الموقع', '٦٠٪ منها لقوة الشمس، و٤٠٪ لسهولة الوصول: قرب خط الكهرباء والطريق والمدينة.'],
        ['كم', 'مسافة', 'المسافة بالكيلومتر من مركز القطعة إلى أقرب عنصر من النوع المذكور.'],
        ['كيلوفولت (kV)', 'جهد الخط', 'جهد خط الكهرباء كما هو مسجَّل في OpenStreetMap. إذا لم يُسجَّل الجهد كُتب "الفولتية غير مسجّلة" بدلًا من تخمينه.'],
        ['م.و (MW)', 'قدرة المحطة', 'القدرة بالكيلوواط المكافئ: مئة ميجاوات تعني محطة بقدرة ١٠٠ ميجاوات.'],
        ['مليون دولار', 'تكلفة الإنشاء', 'تكلفة بناء المحطة بالمليون دولار أمريكي، من مدخلات IRENA لعام ٢٠٢٥.'],
        ['دولار/م.و.س', 'تكلفة الكهرباء', 'تكلفة إنتاج الميجاوات ساعة على مدى عمر المحطة (LCOE) بالدولار، وهي الطريقة التي تُقارن بها الشمس والريح هنا.'],
        ['ج.و.س/سنة (GWh/yr)', 'الطاقة السنوية', 'الطاقة التي تنتجها المحطة في سنة، بالجيجاوات ساعة.'],
        ['برميل/سنة', 'وقود مُستبدَل', 'ما يعادل براميل النفط التي كانت ستُحرق لتوليد نفس الكهرباء.'],
        ['طن/سنة', 'انبعاثات متجنَّبة', 'ثاني أكسيد الكربون الذي لا يُطلق في السنة، بعد خصم البصمة الكربونية للمحطة نفسها.'],
        ['فرز موارد الشمس / الريح', 'أي مصدر أرخص هنا', 'لكل قطعة حساب مستقل للشمس والريح، ويُعرض المصدر الأرخص في تلك القطعة. القطعة قد تختلف عن جارتها لأن الإشعاع والريح يختلفان.'],
      ]
    : [
        ['km²', 'area', 'The land area that passes the screen, in square kilometres.'],
        ['score (0 to 100)', 'site score', '60% of it is resource strength, 40% is access: how close the power line, road and city are.'],
        ['km', 'distance', 'Kilometres from the parcel centre to the nearest item named.'],
        ['kV', 'line voltage', 'The power line voltage as recorded in OpenStreetMap. Where the voltage is not recorded the card says "voltage not recorded" instead of guessing it.'],
        ['MW', 'plant capacity', 'The plant size in megawatts, taken as 10 MW for every square kilometre of the parcel.'],
        ['million USD', 'build cost', 'What building the plant costs, in US dollars, from the 2025 IRENA inputs.'],
        ['USD/MWh', 'cost of power', 'The lifetime cost of producing one megawatt hour (LCOE). It is how solar and wind are compared here.'],
        ['GWh/yr', 'annual energy', 'The electricity the plant produces in a year, in gigawatt hours.'],
        ['barrels/yr', 'fuel displaced', 'The oil that would otherwise be burned to make the same electricity, in barrels a year.'],
        ['t/yr', 'avoided emissions', 'Carbon dioxide not released in a year, after subtracting the plant\u2019s own lifecycle footprint.'],
        ['solar / wind resource sort', 'which source is cheaper here', 'Every parcel gets its own solar and wind calculation, and the card names the cheaper one for that parcel. Neighbouring parcels can differ, because irradiance and wind differ.'],
      ]
  return (
    <details className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <summary className="cursor-pointer text-xs font-semibold text-white/80">
        {ar ? 'ماذا يعني كل رقم واختصار؟' : 'What does each number and abbreviation mean?'}
      </summary>
      <dl className="mt-2 grid gap-x-4 gap-y-2 text-[11px] sm:grid-cols-2">
        {rows.map(([sym, label, text]) => (
          <div key={sym}>
            <dt className="text-white/75"><span className="num" dir="ltr">{sym}</span> · {label}</dt>
            <dd className="muted leading-relaxed">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
