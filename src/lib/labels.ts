/** Arabic labels for the closed vocabularies the country data carries: World Bank regions and
 *  income groups. These are standard category names, translated, not transliterated place names.
 *  A capital city name has no Arabic source in the data and stays in Latin. */
const REGION_AR: Record<string, string> = {
  'East Asia & Pacific': 'شرق آسيا والمحيط الهادئ',
  'Europe & Central Asia': 'أوروبا وآسيا الوسطى',
  'Latin America & Caribbean': 'أمريكا اللاتينية والبحر الكاريبي',
  'Middle East, North Africa, Afghanistan & Pakistan': 'الشرق الأوسط وشمال أفريقيا وأفغانستان وباكستان',
  'North America': 'أمريكا الشمالية',
  'South Asia': 'جنوب آسيا',
  'Sub-Saharan Africa': 'أفريقيا جنوب الصحراء',
}

const INCOME_AR: Record<string, string> = {
  'High income': 'دخل مرتفع',
  'Upper middle income': 'دخل متوسط أعلى',
  'Lower middle income': 'دخل متوسط أدنى',
  'Low income': 'دخل منخفض',
}

export const regionLabel = (v: string | null | undefined, ar: boolean) =>
  !v ? null : ar ? (REGION_AR[v.trim()] ?? v) : v.trim()

export const incomeLabel = (v: string | null | undefined, ar: boolean) =>
  !v ? null : ar ? (INCOME_AR[v.trim()] ?? v) : v.trim()
