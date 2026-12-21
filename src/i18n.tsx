import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'ar' | 'en'

type Dict = Record<string, { ar: string; en: string }>

const dict: Dict = {
  brand: { ar: 'ميدكس للطاقة المتجددة', en: 'Midex Renewable Energy' },
  tagline: { ar: 'أين تتوفر موارد الطاقة المتجددة في العالم؟', en: 'Where are renewable resources strongest?' },
  nav_home: { ar: 'الرئيسية', en: 'Home' },
  nav_map: { ar: 'الخريطة', en: 'Map' },
  nav_figures: { ar: 'كل رقم ومصدره', en: 'Every figure' },
  nav_method: { ar: 'المنهجية والمصادر', en: 'Method and sources' },
  search_ph: { ar: 'ابحث عن دولة بالعربية أو الإنجليزية', en: 'Search a country in English or Arabic' },
  no_results: { ar: 'لا توجد نتيجة بهذا الاسم', en: 'No country matches that name' },
  insolation: { ar: 'الإشعاع الشمسي السنوي (GHI)', en: 'Annual insolation (GHI)' },
  carbon_intensity: { ar: 'كثافة كربون الشبكة', en: 'Grid carbon intensity' },
  renewables_share: { ar: 'نسبة المتجددة من التوليد', en: 'Renewables share of generation' },
  score_solar: { ar: 'فرز موارد الشمس', en: 'Solar resource screening' },
  score_wind: { ar: 'فرز موارد الرياح', en: 'Wind resource screening' },
  best_quartile: { ar: 'أفضل ٢٥٪ من مساحة الدولة', en: 'Best 25% of the country' },
  median: { ar: 'الوسيط الوطني', en: 'National median' },
  cells: { ar: 'خلية بيانات', en: 'data cells' },
  confidence: { ar: 'الثقة', en: 'Confidence' },
  reported: { ar: 'مُبلَّغ من المصدر', en: 'reported' },
  reanalysis: { ar: 'إعادة تحليل نمذجية', en: 'reanalysis' },
  modelled: { ar: 'مُنمذج', en: 'modelled' },
  computed: { ar: 'محسوب', en: 'computed' },
  unavailable: { ar: 'غير متاح', en: 'Unavailable' },
  last_updated: { ar: 'آخر تحديث', en: 'Last updated' },
  lcoe: { ar: 'تكلفة الكهرباء (LCOE)', en: 'Levelised cost of electricity' },
  capex: { ar: 'تكلفة الإنشاء', en: 'Installed cost' },
  opex: { ar: 'التشغيل والصيانة', en: 'O&M' },
  wacc: { ar: 'سعر الخصم الحقيقي', en: 'Real discount rate' },
  lifetime: { ar: 'العمر الاقتصادي', en: 'Economic life' },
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
  sources: { ar: 'المصادر', en: 'Sources' },
  loading: { ar: 'جارٍ التحميل', en: 'Loading' },
  retry: { ar: 'إعادة المحاولة', en: 'Retry' },
  error: { ar: 'تعذر تحميل البيانات', en: 'Could not load the data' },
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
