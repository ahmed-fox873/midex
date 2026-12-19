import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'ar' | 'en'

type Dict = Record<string, { ar: string; en: string }>

const dict: Dict = {
  brand: { ar: 'ميدكس للطاقة المتجددة', en: 'Midex Renewable Energy' },
  tagline: { ar: 'أين تتوفر موارد الطاقة المتجددة في العالم؟', en: 'Where are renewable resources strongest?' },
  nav_home: { ar: 'الرئيسية', en: 'Home' },
  nav_countries: { ar: 'الدول', en: 'Countries' },
  nav_map: { ar: 'الخريطة', en: 'Map' },
  nav_method: { ar: 'المنهجية والمصادر', en: 'Method and sources' },
  nav_about: { ar: 'عن المنصة', en: 'About' },
  hero_kicker: { ar: 'بيانات مفتوحة، بلا تقديرات مخترعة', en: 'Open data, no invented estimates' },
  hero_title: { ar: 'فرز موارد الطاقة المتجددة، دولة بدولة', en: 'Renewable resource screening, country by country' },
  hero_sub: {
    ar: 'لكل دولة في العالم: أين تتوفر موارد الشمس والرياح، وكم تكلف الكهرباء، وكم تُوفّر من الكربون. كل رقم مع مصدره وسنته، وموسوم بما هو مقيس وما هو مُنمذج.',
    en: 'For every country: where the solar and wind resource is strongest, what the electricity costs, and what it saves in carbon. Every figure carries its source and its year, and says whether it is measured, computed or modelled.',
  },
  hero_cta: { ar: 'ابدأ بدولة', en: 'Start with a country' },
  hero_cta2: { ar: 'كيف نحسب؟', en: 'How we calculate' },
  search_ph: { ar: 'ابحث عن دولة بالعربية أو الإنجليزية', en: 'Search a country in English or Arabic' },
  no_results: { ar: 'لا توجد نتيجة بهذا الاسم', en: 'No country matches that name' },
  proof_title: { ar: 'أرقام حقيقية من المصدر', en: 'Real numbers, straight from the source' },
  proof_sub: { ar: 'اختر دولة وسترى قيمها الفعلية كما وردت من الوكالات، بلا تعديل.', en: 'Pick a country to see its actual values as the agencies publish them, unedited.' },
  solar_resource: { ar: 'الإشعاع الشمسي اليومي (GHI)', en: 'Daily insolation (GHI)' },
  wind_resource: { ar: 'سرعة الرياح عند ٥٠ مترًا', en: 'Wind speed at 50 m' },
  pv_yield: { ar: 'إنتاجية الخلايا الشمسية', en: 'PV specific yield' },
  insolation: { ar: 'الإشعاع الشمسي السنوي (GHI)', en: 'Annual insolation (GHI)' },
  carbon_intensity: { ar: 'كثافة كربون الشبكة', en: 'Grid carbon intensity' },
  renewables_share: { ar: 'نسبة المتجددة من التوليد', en: 'Renewables share of generation' },
  score_solar: { ar: 'فرز موارد الشمس', en: 'Solar resource screening' },
  score_wind: { ar: 'فرز موارد الرياح', en: 'Wind resource screening' },
  best_quartile: { ar: 'أفضل ٢٥٪ من مساحة الدولة', en: 'Best 25% of the country' },
  median: { ar: 'الوسيط الوطني', en: 'National median' },
  resource_basis: { ar: 'هذه الأرقام متوسط أفضل ٢٥٪ من مساحة الدولة، وليست أفضل نقطة فيها.', en: 'These figures average the best 25% of the country\'s land, not its single best point.' },
  cells: { ar: 'خلية بيانات', en: 'data cells' },
  confidence: { ar: 'الثقة', en: 'Confidence' },
  conf_low: { ar: 'منخفضة', en: 'low' },
  conf_medium: { ar: 'متوسطة', en: 'medium' },
  conf_high: { ar: 'عالية', en: 'high' },
  reported: { ar: 'مُبلَّغ من المصدر', en: 'reported' },
  reanalysis: { ar: 'إعادة تحليل نمذجية', en: 'reanalysis' },
  modelled: { ar: 'مُنمذج', en: 'modelled' },
  computed: { ar: 'محسوب', en: 'computed' },
  unavailable: { ar: 'غير متاح', en: 'Unavailable' },
  unavailable_why: { ar: 'المصدر لا يغطي هذه النقطة', en: 'the source does not cover this point' },
  last_updated: { ar: 'آخر تحديث', en: 'Last updated' },
  data_year: { ar: 'سنة البيانات', en: 'Data year' },
  cost_next: { ar: 'التكلفة والوفورات', en: 'Cost and savings' },
  lcoe: { ar: 'تكلفة الكهرباء (LCOE)', en: 'Levelised cost of electricity' },
  capex: { ar: 'تكلفة الإنشاء', en: 'Installed cost' },
  opex: { ar: 'التشغيل والصيانة', en: 'O&M' },
  wacc: { ar: 'سعر الخصم الحقيقي', en: 'Real discount rate' },
  lifetime: { ar: 'العمر الاقتصادي', en: 'Economic life' },
  capacity_factor: { ar: 'معامل السعة', en: 'Capacity factor' },
  ref_plant: { ar: 'محطة مرجعية ١٠ ميجاوات', en: 'Reference 10 MW plant' },
  annual_gen: { ar: 'التوليد السنوي', en: 'Annual generation' },
  lifetime_cost: { ar: 'التكلفة على مدى العمر', en: 'Lifetime cost' },
  global_benchmark: { ar: 'معيار عالمي مرجّح، وليس تقديرًا محليًا لهذه الدولة', en: 'Global weighted average, not a local estimate for this country' },
  cost_next_body: {
    ar: 'نحسب التكلفة كـ LCOE من مدخلات معلنة: تكلفة إنشاء من IRENA، وتشغيل وصيانة من IRENA، وسعر خصم معلن، وسعة فعلية من المورد الحقيقي في الموقع. هذا القسم قيد التنفيذ ولم نضع فيه أرقامًا بعد، لأننا لا نعرض رقمًا بلا مصدر.',
    en: 'Cost is computed as an LCOE from stated inputs: IRENA installed cost, IRENA O&M, a stated discount rate, and a capacity factor from the real resource at the site. This section is being built and holds no numbers yet, because we do not show a figure without a source.',
  },
  participate: { ar: 'شارك في مشروع', en: 'Join a project' },
  participate_body: {
    ar: 'المرحلة الأولى تسجيل اهتمام وتعهد بمبلغ، بدون أي أموال تتحرك. سترى نصيبك المتوقع وكم تنخفض التكلفة كلما زاد عدد المشاركين.',
    en: 'Phase one is interest and pledge only, with no money moving. You will see your expected share and how much the cost falls as more people join.',
  },
  participate_soon: { ar: 'يفتح قريبًا', en: 'Opens soon' },
  method_title: { ar: 'المنهجية والمصادر', en: 'Method and sources' },
  method_intro: {
    ar: 'كل رقم في هذا الموقع يأتي من مصدر مفتوح مذكور هنا. لا نستخدم تقديرًا مكان قيمة مفقودة: القيمة الغائبة تُعرض «غير متاح».',
    en: 'Every number on this site comes from an open source listed here. We never substitute an estimate for a missing value: a missing value is shown as unavailable.',
  },
  about_title: { ar: 'عن المنصة', en: 'About' },
  about_body: {
    ar: 'ميدكس للطاقة المتجددة منصة مستقلة تجمع بيانات الوكالات الدولية في مكان واحد، لتعرف أين تتوفر موارد الطاقة المتجددة فعلًا، وكم تكلف الكهرباء، وكم تُوفّر من الكربون. المرحلة الأولى مجانية وبلا أموال تتحرك.',
    en: 'Midex Renewable Energy gathers international agency data in one place so anyone can see where renewable projects actually work, what they cost and what they save. Phase one is free and moves no money.',
  },
  mix_solar: { ar: 'شمسية', en: 'Solar' },
  mix_wind: { ar: 'رياح', en: 'Wind' },
  mix_hydro: { ar: 'مائية', en: 'Hydro' },
  mix_bio: { ar: 'كتلة حيوية', en: 'Bioenergy' },
  mix_other_re: { ar: 'متجددة أخرى', en: 'Other renewables' },
  mix_nuclear: { ar: 'نووية', en: 'Nuclear' },
  mix_gas: { ar: 'غاز', en: 'Gas' },
  mix_coal: { ar: 'فحم', en: 'Coal' },
  mix_other_fossil: { ar: 'وقود أحفوري آخر', en: 'Other fossil' },
  mix_title: { ar: 'مزيج التوليد', en: 'Generation mix' },
  lead_solar: { ar: 'الشمس هي المورد الأقوى هنا', en: 'Solar is the stronger resource here' },
  lead_wind: { ar: 'الرياح هي المورد الأقوى هنا', en: 'Wind is the stronger resource here' },
  sources: { ar: 'المصادر', en: 'Sources' },
  loading: { ar: 'جارٍ التحميل', en: 'Loading' },
  retry: { ar: 'إعادة المحاولة', en: 'Retry' },
  error: { ar: 'تعذر تحميل البيانات', en: 'Could not load the data' },
  disclaimer: {
    ar: 'هذه الدرجة فرز للمورد الطبيعي، وليست ملاءمة للبناء: لا تشمل التضاريس ولا الأراضي المحمية ولا العمران ولا الاتصال بالشبكة ولا التصاريح.',
    en: 'This score is resource screening, not build readiness: terrain, protected land, built-up areas, grid connection and permitting are not included.',
  },
  screening_title: { ar: 'ما هذه الدرجة وما ليست', en: 'What this score is, and what it is not' },
  screening_body: {
    ar: 'الدرجة تقيس وفرة المورد الطبيعي فقط: الإشعاع الشمسي وسرعة الرياح. الإمكان التقني الحقيقي يحتاج بعد ذلك استبعاد الأرض غير المتاحة، وحساب التضاريس، والمسافة إلى الشبكة، والتصاريح. هذا هو الفرق الذي يوضحه إطار NREL للإمكان التقني، ونحن نقف عند الخطوة الأولى صراحةً.',
    en: 'The score measures the physical resource only: solar irradiance and wind speed. Real technical potential needs land exclusions, terrain, grid distance and permitting on top of that. That is the gap the NREL renewable energy potential framework describes, and we stop at the first step, deliberately and openly.',
  },
}

type Ctx = { lang: Lang; dir: 'rtl' | 'ltr'; t: (k: keyof typeof dict) => string; setLang: (l: Lang) => void; toggle: () => void }

const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    // a shared link can pin the language, otherwise the visitor's saved choice wins
    const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('lang') : null
    if (fromUrl === 'en' || fromUrl === 'ar') return fromUrl
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('mx.lang') : null
    return saved === 'en' ? 'en' : 'ar'
  })
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    try { localStorage.setItem('mx.lang', lang) } catch { /* private mode */ }
  }, [lang, dir])

  const setLang = useCallback((l: Lang) => setLangState(l), [])
  const toggle = useCallback(() => setLangState((l) => (l === 'ar' ? 'en' : 'ar')), [])
  const t = useCallback((k: keyof typeof dict) => dict[k]?.[lang] ?? String(k), [lang])

  const value = useMemo(() => ({ lang, dir: dir as 'rtl' | 'ltr', t, setLang, toggle }), [lang, dir, t, setLang, toggle])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n outside provider')
  return ctx
}
