import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useScores, formatDate } from '../lib/data'
import { Panel, SourceChip } from '../components/Provenance'

type Src = {
  key: string; name: string; url: string; period: string; licence: string
  what_ar: string; what_en: string; cadence_ar: string; cadence_en: string
  status: 'live' | 'planned'
}

const SOURCES: Src[] = [
  {
    key: 'nasa', name: 'NASA POWER', url: 'https://power.larc.nasa.gov/', period: 'climatology 2001–2025', licence: 'NASA open data',
    what_ar: 'الإشعاع الشمسي وسرعة الرياح عند ١٠ و٥٠ مترًا ودرجة الحرارة، لكل نقطة على الأرض، على شبكة درجة واحدة (MERRA-2 و SYN1DEG). هو أساس حساب الملاءمة.',
    what_en: 'Solar irradiance, wind speed at 10 m and 50 m, and air temperature for every point on Earth on a 1 degree grid (MERRA-2 and SYN1DEG). This is the basis of the resource screening score.',
    cadence_ar: 'إصدار شهري تقريبًا، ونسحب أسبوعيًا. إصدار الواجهة 2.10.2.',
    cadence_en: 'Roughly monthly upstream, pulled weekly. API version 2.10.2.',
    status: 'live',
  },
  {
    key: 'ember', name: 'Ember, Yearly Electricity Data', url: 'https://ember-energy.org/data/yearly-electricity-data/', period: '2010–2025', licence: 'CC BY 4.0',
    what_ar: 'كثافة كربون الشبكة لكل دولة، ونسبة كل مصدر في التوليد، والانبعاثات. تُقرأ من الملف السنوي الرسمي.',
    what_en: 'Grid carbon intensity per country, generation mix by source, and emissions, read from the official yearly file.',
    cadence_ar: 'إصدار سنوي وتحديثات نصف سنوية.',
    cadence_en: 'Annual release with half-year updates.',
    status: 'live',
  },
  {
    key: 'irena', name: 'IRENA, Renewable Power Generation Costs in 2025', url: 'https://www.irena.org/Publications/2026/Jul/Renewable-Power-Generation-Costs-in-2025', period: '2025 USD, published July 2026', licence: 'IRENA publication, cited',
    what_ar: 'تكلفة الإنشاء والتشغيل والعمر الاقتصادي وسعر الخصم لحساب تكلفة الكهرباء. الأرقام معايير عالمية مرجّحة، وليست تقديرًا محليًا لأي دولة.',
    what_en: 'Installed cost, O&M, economic life and cost of capital for the levelised cost of electricity. The figures are global weighted averages, not a local estimate for any country.',
    cadence_ar: 'تقرير سنوي، بلا واجهة برمجية.',
    cadence_en: 'Annual report, no API.',
    status: 'live',
  },
  {
    key: 'wd', name: 'Wikidata', url: 'https://www.wikidata.org/', period: 'queried 21 December 2026', licence: 'CC0 1.0',
    what_ar: 'أسماء العواصم بالعربية. يُحفظ مع كل اسم معرّفه (QID) في Wikidata، فمصدر الاسم قابل للمراجعة. العاصمة التي لا تحمل اسمًا عربيًا لا تُعرض بالعربية بدلًا من عرضها بحروف لاتينية.',
    what_en: 'Capital city names in Arabic. Each name is stored with its Wikidata QID, so the source of the name can be checked. A capital with no Arabic label is left out of the Arabic page rather than shown in Latin letters.',
    cadence_ar: 'مصدر مجتمعي متحرر، نسحب عند الحاجة.',
    cadence_en: 'Community-maintained, pulled when needed.',
    status: 'live',
  },
  {
    key: 'wb', name: 'World Bank Open Data', url: 'https://data.worldbank.org/', period: 'live', licence: 'CC BY 4.0',
    what_ar: 'قائمة الدول: رمز ISO، الإقليم، مستوى الدخل، العاصمة، الإحداثيات.',
    what_en: 'Country reference: ISO code, region, income level, capital, coordinates.',
    cadence_ar: 'شبه ثابتة.', cadence_en: 'Near static.', status: 'live',
  },
  {
    key: 'cldr', name: 'Unicode CLDR country names', url: 'https://cldr.unicode.org/', period: 'current release', licence: 'Unicode License',
    what_ar: 'أسماء الدول بالعربية والإنجليزية كما تظهر في الواجهة.',
    what_en: 'Country names in Arabic and English as shown in the interface.',
    cadence_ar: 'مع كل إصدار CLDR.', cadence_en: 'With each CLDR release.', status: 'live',
  },
  {
    key: 'ne', name: 'Natural Earth', url: 'https://www.naturalearthdata.com/', period: '110m, public domain', licence: 'Public domain',
    what_ar: 'حدود الدول الجغرافية، لتحويل شبكة البيانات إلى إحصاءات لكل دولة.',
    what_en: 'Country polygons, used to turn the data grid into per-country statistics.',
    cadence_ar: 'ثابتة.', cadence_en: 'Static.', status: 'live',
  },
  {
    key: 'gsa', name: 'Global Solar Atlas (Solargis and World Bank)', url: 'https://globalsolaratlas.info/downloads/world', period: 'GIS layers to 2025', licence: 'CC BY 4.0 with the mandatory attribution addition',
    what_ar: 'طبقات GIS رسمية للإشعاع وإنتاجية الخلايا الشمسية. إنتاجية الخلايا في هذا المصدر محاكاة مُنمذجة وليست قياسًا. لا نستخدم واجهة التطبيق آليًا، لأن شروط الاستخدام تمنع ذلك؛ الطريق المرخص هو تنزيل الطبقات، وهي إثراء مخطط له.',
    what_en: 'Official GIS layers for irradiance and PV power potential. The PV yield in this source is simulated, not measured. We do not call the Atlas application endpoint automatically, because its terms of use prohibit it; the licensed route is the downloadable layers, and that is a planned enrichment.',
    cadence_ar: 'طبقات العالم محدثة 2026 وتغطي حتى 2025.', cadence_en: 'World layers updated in 2026, covering to 2025.',
    status: 'planned',
  },
  {
    key: 'gwa', name: 'Global Wind Atlas (DTU and World Bank)', url: 'https://globalwindatlas.info/downloads', period: 'GIS datasets', licence: 'CC BY 4.0',
    what_ar: 'بيانات رياح عالمية عالية الدقة قابلة للتنزيل. لا توجد واجهة برمجية عامة تعمل بلا مفتاح وقت الفحص، لذلك نستخدم NASA POWER عند ٥٠ مترًا الآن، والطبقات إثراء مخطط له.',
    what_en: 'High resolution global wind datasets available for download. No working keyless API was found at the time of testing, so wind currently comes from NASA POWER at 50 m, and the downloadable layers are a planned enrichment.',
    cadence_ar: 'إصدارات دورية.', cadence_en: 'Periodic releases.',
    status: 'planned',
  },
]

export function Methodology() {
  const { t, lang } = useI18n()
  const scores = useScores()

  return (
    <div className="shell py-12">
      <h1 className="h-title text-3xl sm:text-4xl">{t('method_title')}</h1>
      <p className="muted mt-4 max-w-3xl text-base leading-relaxed">{t('method_intro')}</p>

      <div className="mt-6 flex flex-wrap gap-2">
        <SourceChip source="NASA POWER" period="2001–2025" kind="reanalysis" />
        <SourceChip source="Ember" period="2010–2025" kind="reported" />
        <SourceChip source="IRENA" period="2025 USD" kind="computed" />
        <SourceChip source="NASA POWER + turbine curve" period="v1" kind="modelled" />
        <SourceChip source="Global Solar Atlas" period={lang === 'ar' ? 'إثراء مخطط' : 'planned enrichment'} kind="modelled" />
      </div>

      <section className="mt-10 grid gap-4 md:grid-cols-2">
        <Panel title={lang === 'ar' ? 'كيف يُحسب فرز الموارد' : 'How resource screening is computed'}>
          <div className="muted space-y-3 text-sm leading-relaxed">
            <p>
              {lang === 'ar'
                ? 'نأخذ شبكة ناسا، ونحتفظ بالخلايا اليابسة فقط، وننسب كل خلية إلى دولتها هندسيًا. درجة الشمس تحوّل الإشعاع السنوي إلى إنتاجية مكافئة (الإشعاع × ٠٫٨٠)، ثم تحوّل المدى ٨٠٠ إلى ٢١٠٠ كيلوواط ساعة/كيلوواط/سنة إلى مقياس ٠–١٠٠. درجة الرياح تحوّل متوسط السرعة عند ٥٠ مترًا من ٤٫٠ إلى ٩٫٠ م/ث إلى ٠–١٠٠.'
                : 'We take the NASA grid, keep land cells only, and assign each cell to its country geometrically. The solar score converts annual irradiance to an equivalent PV yield (irradiance × 0.80) and maps 800 to 2,100 kWh/kWp/year onto 0 to 100. The wind score maps the 50 m mean speed from 4.0 to 9.0 m/s onto 0 to 100.'}
            </p>
            <p>
              {lang === 'ar'
                ? 'العتبات قرار منهجي معلن، وليست قياسًا. الترتيب الوطني يستخدم أفضل ٢٥٪ من المساحة مرجّحة بالمساحة، لأن اختيار الموقع يتعلق بأفضل أرض لا بمتوسط الدولة. ومعامل الأداء ٠٫٨٠ افتراض معلن أيضًا.'
                : 'The anchors are a disclosed methodological choice, not a measurement. The country figure uses the area weighted best 25% of the land, because siting is about the best land, not the national average. The 0.80 performance ratio is a stated assumption too.'}
            </p>
            <p>
              {lang === 'ar'
                ? 'الترتيب يشترط دولتين: دولة ذات سيادة، و١٦ خلية أرضية على الأقل. الدولة التي تقل خلاياها عن ذلك تحتفظ بدرجتها ومعامل سعتها وعدد خلاياها، لكنها لا تُرتَّب ويُكتب «العينة صغيرة جدًا للترتيب»، لأن أفضل ٢٥٪ من خليتين لا يصنع ترتيبًا وطنيًا. الأقاليم التابعة تُعرض على الخريطة بلون محايد ولا تُرتَّب.'
                : 'A rank needs a sovereign state and at least 16 land cells. A country below that keeps its score, capacity factor and cell count, but is not ranked and says "sample too small to rank", because a top quartile of two cells is not a national position. Territories are drawn in a neutral shade and are not ranked.'}
            </p>
            <p>
              {lang === 'ar'
                ? 'الملاءمة تعتمد على المورد فقط. المناطق المحمية والعمران والمياه والمسافة إلى الشبكة ليست مشمولة بعد، ويُكتب ذلك بجانب كل درجة.'
                : 'Suitability is resource based only. Protected areas, built-up land, water and grid distance are not included yet, and every score says so next to it.'}
            </p>
          </div>
        </Panel>

        <Panel title={lang === 'ar' ? 'مقيس، محسوب، مُنمذج' : 'Measured, computed, modelled'}>
          <div className="muted space-y-3 text-sm leading-relaxed">
            <p>
              <span className="chip me-2">{t('reported')}</span>
              {lang === 'ar'
                ? 'كثافة كربون الشبكة ومزيج التوليد من Ember: إحصاءات رسمية مجمّعة ومُبلَّغة، بلا تعديل منّا.'
                : 'Grid carbon intensity and generation mix from Ember: compiled official statistics, reported as published, unedited by us.'}
            </p>
            <p>
              <span className="chip chip-warn me-2">{t('reanalysis')}</span>
              {lang === 'ar'
                ? 'الإشعاع والرياح والحرارة من NASA POWER: مخرجات إعادة تحليل شبكية (MERRA-2 و SYN1DEG)، أي نمذجة مبنية على الأرصاد ونقل إشعاعي، وليست قياسًا في موقع المشروع. لذلك تُوسم «إعادة تحليل» ولا تُسمى قياسًا.'
                : 'Irradiance, wind and temperature from NASA POWER: gridded reanalysis (MERRA-2 and SYN1DEG), model output built on observations and radiative transfer, not an observation at the proposed site. It is labelled reanalysis and never called measured.'}
            </p>
            <p>
              <span className="chip me-2">{t('computed')}</span>
              {lang === 'ar'
                ? 'درجات الملاءمة وتكلفة الكهرباء محسوبة بمعادلات منشورة هنا، وكل صف يحمل إصدار المنهجية وتاريخ الشبكة.'
                : 'Suitability scores and the levelised cost are computed with the formulas published here, and every row carries the method version and the grid date.'}
            </p>
            <p>
              <span className="chip chip-warn me-2">{t('modelled')}</span>
              {lang === 'ar'
                ? 'سعة الرياح الفعلية مُنمذجة من متوسط السرعة عند ٥٠ مترًا بمنحنى القدرة المنشور لتوربين Vestas V112-3.0 MW (مكتبة التوربينات في Open Energy Platform، رخصة ODbL)، مرفوعًا من ٥٠ مترًا إلى محور عند ٩٤ مترًا بقانون القوة السُبعية، ومُكامَلًا على توزيع رايلي. وإنتاجية الخلايا في أطلس الشمس العالمي محاكاة أيضًا، ولذلك ستُعرض موسومة «مُنمذج» عند إضافتها.'
                : 'Wind capacity factor is modelled from the 50 m mean speed using the published Vestas V112-3.0 MW power curve (Open Energy Platform turbine library, ODbL), sheared from 50 m to a 94 m hub with a one-seventh power law and integrated over a Rayleigh distribution. PV yield in the Global Solar Atlas is a simulation as well, so it will be labelled modelled when added.'}
            </p>
            <p className="text-white/50">
              {lang === 'ar'
                ? 'القيمة الغائبة تُعرض «غير متاح» مع سببها، ولا تُستبدل بصفر ولا بتقدير.'
                : 'A missing value is shown as unavailable with its reason, and is never replaced by a zero or an estimate.'}
            </p>
          </div>
        </Panel>
      </section>

      <section className="mt-10">
        <Panel title={lang === 'ar' ? 'فحص الأرض' : 'Land screening'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'الفحص يستبعد الزراعة في OpenStreetMap (المحاصيل)، والمروج والعشب لا يستبعدها فلتر المحاصيل. ويُستبعد كذلك الماء والعمران والمحميات والمنحدرات فوق ٥٪. ومرور القطعة يعني أنها ليست أرض محاصيل، ولا يعني أن الأرض غير مستغلة أو غير مطالب بها أو بلا قيود أو بلا اتفاق محلي مطلوب.'
              : 'The screen excludes OpenStreetMap farmland (cropland); meadow and grass are not excluded by that cropland filter. Water, built-up land, protected areas and slopes over 5% are excluded as well. A parcel passing says only that it is not cropland: it does not say the land is unused, unclaimed, unrestricted, or free of a required local agreement.'}
          </p>
          <p className="muted mt-2 text-sm leading-relaxed">
            {lang === 'ar'
              ? 'تُعرض مساحتان لكل دولة: الأرض التي تمرّ من الفحص المادي وحده، والأرض التي تمرّ منه وتقع داخل مدى ٦٧ كم من خط كهرباء مرسوم على الخريطة. المسافة نفسها هي التي يستخدمها الترتيب. وغياب الخط المرسوم لا يثبت عدم وجود شبكة، فقد تكون الشبكة موجودة وغير مرسومة.'
              : 'Two figures are shown for every country: the land that passes the physical screen alone, and the land that passes it and lies within 67 km of a mapped power line. That distance is the one the ranking uses. A missing mapped line does not prove there is no grid: the network can exist and simply not be mapped.'}
          </p>
          <p className="muted mt-2 text-sm leading-relaxed">
            {lang === 'ar'
              ? 'الانحدار يُقاس على شبكة بخطوة ١.١ كم (٢.٢ كم في الدول الكبيرة) عند مراكز الخلايا، وليس على مسح تفصيلي لكل متر. لذلك قد توجد داخل قطعة ناجحة منحدرات محلية تتجاوز ٥٪ عند قياس أدق، والقطعة تعني أن الشبكة التي بُني عليها الفحص لم تجد فيها ما يتجاوز الحد.'
              : 'Slope is measured on a 1.1 km grid (2.2 km for large countries) at cell centres, not surveyed metre by metre. A kept parcel can therefore contain local slopes above 5% under a finer measurement; the parcel means the grid the screen was built on found none.'}
          </p>
        </Panel>
      </section>

      <section className="mt-10">
        <Panel title={lang === 'ar' ? 'قرارات الحدود الإقليمية' : 'Territory decisions'}>
          <div className="muted space-y-2 text-sm leading-relaxed">
            <p>
              {lang === 'ar'
                ? 'المغرب: يُقطع الترتيب عند خط ٢٧٫٦٧ شمالًا، وهو الحد الجنوبي الذي يستخدمه هذا الموقع لحدود المغرب. بدون القطع تمتد الحلقة في بيانات Natural Earth أبعد جنوبًا، فتصبح المساحة المحسوبة أكبر من المنشورة بنحو ٢٧٪. القطع مطبَّق على الدرجة والقطع والمناطق معًا.'
                : 'Morocco: the ranking is cut at 27.67N, the southern latitude this site uses for Morocco\'s boundary. Without the cut, the Natural Earth ring reaches further south and the implied area comes out about 27% too large. The same cut is applied to the score, the parcels and the areas list.'}
            </p>
            <p>
              {lang === 'ar'
                ? 'فرنسا: تُرتَّب فرنسا الحضرية فقط. Natural Earth تضم غويانا الفرنسية إلى فرنسا كجزء منفصل، وهذا الجزء يُستبعد، فتصبح المساحة المحسوبة 578,227 كم² مقابل 606,410 منشورة، أي نسبة 0.95.'
                : 'France: metropolitan France only. Natural Earth folds French Guiana into the France feature as a separate part; that part is dropped, leaving 578,227 km2 against 606,410 published, a ratio of 0.95.'}
            </p>
            <p className="text-white/45">
              {lang === 'ar'
                ? 'الفحص نفسه يُعاد على مصر وتركيا والجزائر وكينيا وألمانيا والهند وإسبانيا وليبيا والسعودية وإيطاليا، وكلها بين 0.89 و1.08، وهو المدى المتوقع لشبكة بدرجة واحدة. التفاصيل في مستند المنهجية داخل المستودع.'
                : 'The same check runs on Egypt, Turkey, Algeria, Kenya, Germany, India, Spain, Libya, Saudi Arabia and Italy, all between 0.89 and 1.08, which is the range a 1 degree grid gives. The detail lives in the model document in the repository.'}
            </p>
          </div>
        </Panel>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">{t('sources')}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-sm">
            <thead className="text-xs uppercase tracking-wide text-white/40">
              <tr>
                <th className="px-3 text-start font-medium">{lang === 'ar' ? 'المصدر' : 'Source'}</th>
                <th className="px-3 text-start font-medium">{lang === 'ar' ? 'ما يعطيه' : 'What it provides'}</th>
                <th className="px-3 text-start font-medium">{lang === 'ar' ? 'الفترة والترخيص' : 'Period and licence'}</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map((s) => (
                <tr key={s.key} className="glass">
                  <td className="rounded-s-xl px-3 py-3 align-top">
                    {/* a source's published title, period and licence stay in their published language */}
                    <a href={s.url} target="_blank" rel="noreferrer noopener" data-citation className="font-semibold text-leaf-300 hover:underline">{s.name}</a>
                    <div className="mt-1 text-[11px] text-white/40">
                      {s.status === 'live' ? (lang === 'ar' ? 'مستخدم في هذا البناء' : 'used in this build') : (lang === 'ar' ? 'إثراء مخطط' : 'planned enrichment')}
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top text-white/75">{lang === 'ar' ? s.what_ar : s.what_en}</td>
                  <td className="rounded-e-xl px-3 py-3 align-top text-white/55">
                    <div data-citation>{s.period}</div>
                    <div className="text-xs" data-citation>{s.licence}</div>
                    <div className="mt-1 text-[11px] text-white/35">{lang === 'ar' ? s.cadence_ar : s.cadence_en}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <Panel title={lang === 'ar' ? 'كل رقم وأين يظهر' : 'Every figure, and where it is stated'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'كل رقم يعرضه الموقع مذكور في صفحة واحدة مع مصدره ونوعه وأين يظهر: مُبلَّغ من المصدر، أو محسوب، أو خيار منهجي، أو اصطلاح.'
              : 'Every number the site shows is listed on one page with its origin, its kind and where it appears: reported by a source, computed, a modelling choice, or a convention.'}
          </p>
          <Link to="/figures" className="btn-ghost mt-3 inline-block text-xs">{lang === 'ar' ? 'افتح القائمة' : 'Open the list'}</Link>
        </Panel>
      </section>

      <section className="mt-10">
        <Panel title={lang === 'ar' ? 'الاستشهاد بالمصادر' : 'How to cite the data'}>
          <div className="muted space-y-2 text-sm leading-relaxed" data-citation>
            <p>NASA POWER Project, NASA Langley Research Center, <span className="text-white/80">power.larc.nasa.gov</span>, climatology 2001–2025.</p>
            <p>Ember (2026), <span className="text-white/80">Yearly Electricity Data</span>, ember-energy.org, CC BY 4.0.</p>
            <p>IRENA (2026), <span className="text-white/80">Renewable Power Generation Costs in 2025</span>, International Renewable Energy Agency, Abu Dhabi.</p>
            <p>World Bank, <span className="text-white/80">World Bank Open Data</span>, CC BY 4.0. Natural Earth, public domain. Unicode CLDR for country names.</p>
            <p className="text-white/45">
              {lang === 'ar'
                ? 'عند إضافة طبقات أطلس الشمس العالمي وأطلس الرياح العالمي، تُنشر هنا صيغة الإسناد الكاملة كما يشترط ترخيص CC BY 4.0 مع الإضافة الإلزامية.'
                : 'When the Global Solar Atlas and Global Wind Atlas layers are added, the full attribution required by CC BY 4.0 with its mandatory addition is published here.'}
            </p>
          </div>
        </Panel>
      </section>

      {scores.data && (
        <p className="muted mt-8 text-xs">
          {lang === 'ar' ? 'إصدار المنهجية' : 'Method version'} {scores.data.meta.method_version} · {lang === 'ar' ? 'تاريخ الشبكة' : 'grid date'} {scores.data.meta.grid_date} · {lang === 'ar' ? 'بُني في' : 'built'} {formatDate(scores.data.meta.generated_at, lang)}
        </p>
      )}
    </div>
  )
}
