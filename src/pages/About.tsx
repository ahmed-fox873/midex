import { useI18n } from '../i18n'
import { Panel } from '../components/Provenance'

export function About() {
  const { t, lang } = useI18n()
  return (
    <div className="shell py-12">
      <h1 className="h-title text-3xl sm:text-4xl">{t('about_title')}</h1>
      <p className="muted mt-4 max-w-3xl text-base leading-relaxed">{t('about_body')}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Panel title={lang === 'ar' ? 'المبدأ الأول: لا أرقام مخترعة' : 'Rule one: no invented numbers'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'كل رقم في المنصة يحمل اسم مصدره وسنته، ويُبيّن إن كان مقيسًا أم محسوبًا أم مُنمذجًا. لو لم يوجد رقم رسمي، نكتب «غير متاح» بدلًا من تقدير يبدو مقنعًا.'
              : 'Every figure carries its source and its year, and says whether it is measured, computed or modelled. If no official figure exists, we write unavailable instead of a convincing looking estimate.'}
          </p>
        </Panel>
        <Panel title={lang === 'ar' ? 'المرحلة الأولى: بلا أموال' : 'Phase one: no money moves'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'التسجيل في المرحلة الأولى تعبير عن الاهتمام وتعهد بمبلغ، بدون أي دفع. جمع الأموال لبناء مشروع طاقة نشاط منظم قانونيًا في كل دولة تقريبًا، ويحتاج كيانًا مرخصًا، لذلك لا يوجد في الموقع أي دفع.'
              : 'Registering in phase one is an expression of interest and a pledge amount, with no payment. Collecting money to build a power project is a regulated activity in almost every country and needs a licensed entity, so there is no payment anywhere on this site.'}
          </p>
        </Panel>
        <Panel title={lang === 'ar' ? 'لمن هذا الموقع' : 'Who this is for'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'لمن يفكر في مشروع طاقة متجددة ويريد رقمًا يمكن الدفاع عنه، ولمن يريد أن يفهم أين تقع بلده على الخريطة العالمية، ولمن يريد أن يشارك في تكلفة مشروع مع آخرين.'
              : 'For anyone weighing a renewable project who wants a number they can defend, for anyone who wants to see where their country sits on the global map, and for anyone who wants to share a project cost with others.'}
          </p>
        </Panel>
        <Panel title={lang === 'ar' ? 'حدود المنصة الآن' : 'The limits, stated plainly'}>
          <ul className="muted list-inside list-disc space-y-1.5 text-sm leading-relaxed">
            <li>{lang === 'ar' ? 'الملاءمة تعتمد على المورد فقط، بلا استثناءات للأرض.' : 'Suitability is resource based, with no land exclusions.'}</li>
            <li>{lang === 'ar' ? 'شبكة ناسا بدرجة واحدة تصلح للفرز الوطني لا لاختيار حقل.' : 'The 1 degree NASA grid is for national screening, not for choosing a field.'}</li>
            <li>{lang === 'ar' ? 'التكلفة قيد التنفيذ ولم تُنشر بعد.' : 'Cost is being built and is not published yet.'}</li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}
