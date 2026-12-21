import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { Panel } from '../components/Provenance'

/** Who made this, what it computes, where every input comes from, and what it does not claim.
 *  Written to be read by someone deciding whether to trust a number on the site. */
export function About() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  return (
    <div className="shell py-12">
      <h1 className="h-title text-3xl sm:text-4xl">{t('about_title')}</h1>
      <p className="muted mt-4 max-w-3xl text-base leading-relaxed">
        {ar
          ? 'هذا الموقع يجيب عن أربعة أسئلة لمن يفكر في بناء محطة شمسية أو ريحية: أين يبنيها، وكم تكلّف، وكم توفّر من المال، وكم تتجنّب من الكربون. كل رقم فيه محسوب من مصدر مفتوح مذكور باسمه وترخيصه، ولا يوجد فيه رقم لا يمكن تتبّعه إلى مصدره.'
          : 'This site answers four questions for someone thinking about building a solar or wind plant: where to build it, what it costs, what money it saves, and how much carbon it avoids. Every figure is computed from an open source named with its licence, and there is no number on it that cannot be traced back to one.'}
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Panel title={ar ? 'ما يحسبه الموقع' : 'What the site computes'}>
          <ul className="muted list-inside list-disc space-y-1.5 text-sm leading-relaxed">
            <li>
              {ar
                ? 'أين تبني: كل قطعة أرض مرشحة، بمساحتها وبُعدها عن أقرب خط كهرباء مرسوم وطريق ومدينة، ودرجة ملاءمتها من ١٠٠.'
                : 'Where to build: every candidate parcel with its area, its distance to the nearest mapped power line, road and city, and a suitability score out of 100.'}
            </li>
            <li>
              {ar
                ? 'كم تكلّف: تكلفة الإنشاء وتكلفة الكهرباء على مدى العمر، من معادلة LCOE بمدخلات IRENA، لأي سعة تختارها.'
                : 'What it costs: installed cost and the levelised cost of electricity from the LCOE formula with IRENA inputs, at whatever capacity you set.'}
            </li>
            <li>
              {ar
                ? 'كم توفّر: قيمة الكهرباء الأحفورية التي تُزيحها المحطة في السنة، واسترداد التكلفة، وصافي العمر.'
                : 'What it saves: the value of the fossil electricity the plant displaces in a year, the payback on the build cost, and the net over the plant\u2019s life.'}
            </li>
            <li>
              {ar
                ? 'كم تتجنّب من الكربون: الانبعاثات المتجنَّبة سنويًا وعلى مدى العمر، بعد خصم بصمة المحطة نفسها.'
                : 'How much carbon it avoids: emissions avoided in a year and over the plant\u2019s life, after subtracting the plant\u2019s own footprint.'}
            </li>
          </ul>
        </Panel>

        <Panel title={ar ? 'من أين يأتي كل رقم' : 'Where every input comes from'}>
          <ul className="muted space-y-2 text-sm leading-relaxed">
            <li><span className="text-white/80">NASA POWER</span> · {ar ? 'إشعاع وسرعة رياح على شبكة درجة واحدة، مناخ ٢٠٠١–٢٠٢٥ · بيانات مفتوحة' : 'irradiance and wind speed on a 1 degree grid, climatology 2001-2025 · NASA open data'}</li>
            <li><span className="text-white/80">Ember</span> · {ar ? 'كثافة كربون الشبكة ومزيج التوليد لكل دولة · CC BY 4.0' : 'grid carbon intensity and generation mix per country · CC BY 4.0'}</li>
            <li><span className="text-white/80">IRENA</span> · {ar ? 'تكلفة الإنشاء والتشغيل وسعر الخصم · تقرير منشور، يُستشهد به' : 'installed cost, O&M and cost of capital · published report, cited'}</li>
            <li><span className="text-white/80">IPCC AR5</span> · {ar ? 'بصمة دورة حياة التقنية · وسيط معلن' : 'technology lifecycle footprint · published medians'}</li>
            <li><span className="text-white/80">OpenStreetMap</span> · {ar ? 'الشبكة والطرق والمدن والاستبعادات · ODbL' : 'grid, roads, cities and exclusions · ODbL'}</li>
            <li><span className="text-white/80">Natural Earth</span> · {ar ? 'الحدود والتقسيمات الإدارية · ملكية عامة' : 'boundaries and administrative divisions · public domain'}</li>
            <li><span className="text-white/80">AWS Terrain</span> · {ar ? 'الارتفاعات والمنحدرات · مفتوح' : 'elevation and slope · open'}</li>
          </ul>
          <p className="muted mt-3 text-xs leading-relaxed">
            {ar ? 'القائمة الكاملة بالتحديثات والتراخيص في ' : 'The full list with update cadence and licences is on the '}
            <Link to="/methodology" className="text-leaf-300 hover:underline">{ar ? 'صفحة المنهجية' : 'method page'}</Link>
            {ar ? '، ولكل رقم صفحة تجمع مصدره ونوعه: ' : '. Every figure and its status are listed on '}
            <Link to="/figures" className="text-leaf-300 hover:underline">{ar ? 'قائمة الأرقام' : 'the figures page'}</Link>.
          </p>
        </Panel>

        <Panel title={ar ? 'لماذا رقمان في كل دولة' : 'Why every country shows two numbers'}>
          <p className="muted text-sm leading-relaxed">
            {ar
              ? 'الرقم الأول: نسبة الأرض التي تمرّ من الفحص المادي، أي ليست ماءً ولا عمرانًا ولا زراعة ولا محمية ولا منحدرًا فوق ٥٪. الرقم الثاني: النسبة نفسها بين الأرض التي تقع أيضًا داخل ٦٧ كم من خط كهرباء مرسوم على الخريطة. الفرق بينهما هو الشبكة. في بلد مثل النيجر يمرّ ثلثا الأرض من الفحص المادي، لكن ٦٪ فقط منها قريب من خط مرسوم، وهذا هو ما يقرر إن كان المشروع ممكنًا الآن أو يحتاج خطًا جديدًا.'
              : 'The first number is the share of land that passes the physical screen: not water, built-up land, cropland, a protected area, or a slope over 5%. The second is the same share among land that also lies within 67 km of a mapped power line. The gap between them is the grid. In a country like Niger two thirds of the land passes the physical screen but only 6% of it is near a mapped line, and that difference decides whether a project is possible now or needs a new line.'}
          </p>
        </Panel>

        <Panel title={ar ? 'ما لا يدّعيه الموقع' : 'What the site does not claim'}>
          <ul className="muted list-inside list-disc space-y-1.5 text-sm leading-relaxed">
            <li>{ar ? 'ليست دراسة جدوى لموقع بعينه، ولا تشمل سعة الشبكة ولا ملكية الأرض ولا التصاريح.' : 'It is not a feasibility study for any exact site, and it does not include grid capacity, land ownership or permits.'}</li>
            <li>{ar ? 'الشبكة المرسومة في OpenStreetMap ناقصة، وغياب خط منها لا يثبت عدم وجود شبكة.' : 'The grid mapped in OpenStreetMap is incomplete, and a missing line does not prove there is no grid.'}</li>
            <li>{ar ? 'قيمة الكهرباء المُزاحة ليست تعريفة ولا سعر اتفاقية شراء ولا ضمان إيراد؛ هي قيمة وقود أحفوري مُزاح بسعر مرجعي معلن.' : 'The value of displaced electricity is not a tariff, a PPA price or a revenue guarantee; it is the value of fossil generation displaced at a stated benchmark.'}</li>
            <li>{ar ? 'تكلفة الإنشاء معيار عالمي مرجّح، والتكلفة الفعلية في معظم أفريقيا أعلى منه.' : 'The installed cost is a global weighted average, and real installed cost in most of Africa runs above it.'}</li>
            <li>{ar ? 'الانبعاثات المتجنَّبة تُحسب على متوسط كثافة الشبكة، لا على الوحدة الحدّية.' : 'Avoided emissions use the grid\u2019s average intensity, not its marginal unit.'}</li>
          </ul>
        </Panel>

        <Panel title={ar ? 'المرحلة الأولى: لا أموال تتحرك' : 'Phase one: no money moves'}>
          <p className="muted text-sm leading-relaxed">
            {ar
              ? 'التسجيل في هذه المرحلة تعبير عن الاهتمام وتعهد بمبلغ، بلا أي دفع. جمع الأموال لبناء مشروع طاقة نشاط منظم قانونيًا في كل دولة تقريبًا ويحتاج كيانًا مرخصًا، لذلك لا يوجد في الموقع أي دفع ولا بطاقة ولا محفظة.'
              : 'Registering in this phase is an expression of interest and a pledge amount, with no payment. Collecting money to build a power project is a regulated activity in almost every country and needs a licensed entity, so there is no payment, card or wallet anywhere on this site.'}
          </p>
        </Panel>

        <Panel title={ar ? 'من بناه' : 'Who made it'}>
          <p className="muted text-sm leading-relaxed">
            {ar
              ? 'بُني هذا الموقع لصاحبه أحمد حسين، وكل رقم فيه أُعيد حسابه من المصدر أكثر من مرة قبل نشره، وأي رقم يظهر بلا مصدر أو لا يمكن إعادة حسابه يُعتبر خطأً ويُصلح أو يُحذف. إذا وجدت رقمًا لا يبدو صحيحًا، فهو خطأ يستحق التصحيح، لا تفسيرًا.'
              : 'This site was built for Ahmed Hussein. Every figure in it was recomputed from its source more than once before it was published, and a figure that cannot be traced or reproduced counts as a mistake to be fixed or removed. If you find a number that does not look right, it is a defect worth correcting, not something to explain away.'}
          </p>
        </Panel>
      </div>
    </div>
  )
}
