import { useI18n } from '../i18n'

/** What the map itself is telling you: the colour ramp, the marks, the lines, the layers, and what is a
 *  point and what is an area. Reachable from the map in both languages. */
export function MapLegend({ scope, hydro }: { scope: 'world' | 'country'; hydro?: boolean }) {
  const { lang } = useI18n()
  const ar = lang === 'ar'
  const swatch = (c: string, label: string) => (
    <span key={c + label} className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c }} />
      <span className="num" dir="ltr">{label}</span>
    </span>
  )
  const dot = (c: string, label: string) => (
    <span key={c + label} className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} />
      <span>{label}</span>
    </span>
  )
  const ring = (label: string) => (
    <span key={label} className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: '#2dd4bf' }} />
      <span>{label}</span>
    </span>
  )
  return (
    <details className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <summary className="cursor-pointer text-xs font-semibold text-white/80">
        {ar ? 'ماذا تعني ألوان الخريطة ورموزها؟' : 'What do the map colours and symbols mean?'}
      </summary>
      <div className="mt-2 space-y-2 text-[11px] leading-relaxed">
        {scope === 'world' ? (
          <>
            <p className="muted">
              {ar
                ? 'كل دولة تُلوَّن بحسب درجة مواردها من ٠ إلى ١٠٠:'
                : 'Each country is coloured by its resource score from 0 to 100:'}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {[['#b91c1c', ar ? 'ضعيف' : 'weak'], ['#ea580c', ''], ['#eab308', ar ? 'متوسط' : 'middling'], ['#84cc16', ''], ['#16a34a', ar ? 'قوي' : 'strong']].map(([c, l]) => swatch(c as string, l as string))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {dot('#fbbf24', ar ? 'نقطة موقع شمسي' : 'a solar site')}
              {dot('#2dd4bf', ar ? 'نقطة موقع ريحي' : 'a wind site')}
            </div>
            <p className="muted">
              {ar
                ? 'الدولة مساحة ملوَّنة، والنقطة موقع مرشح داخل تلك المساحة. حجم النقطة يكبر مع التقريب فقط، ولا يعني مساحة أكبر.'
                : 'A country is a coloured area; a dot is a candidate site inside that area. The dot grows as you zoom in, and its size does not mean a bigger site.'}
            </p>
          </>
        ) : (
          <>
            <p className="muted">
              {ar
                ? 'خطوط الكهرباء تُلوَّن بجهدها:'
                : 'Power lines are coloured by their recorded voltage:'}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {swatch('#fbbf24', '300 kV+')}
              {swatch('#2dd4bf', '100–300 kV')}
              {swatch('#94a3b8', ar ? 'أقل من 100 kV' : 'under 100 kV')}
              {swatch('#7c8a85', ar ? 'الجهد غير مسجَّل' : 'voltage not recorded')}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {dot('#f4f7f5', ar ? 'مدينة أو بلدة' : 'city or town')}
              {ring(ar ? 'محطة تحويل' : 'substation')}
              {dot('#4ade80', ar ? 'قطعة أرض مرشحة' : 'candidate parcel')}
            </div>
            {hydro ? (
              <>
                <p className="muted">
                  {ar ? 'خطوط الأنهار (HydroRIVERS، ≥٥ م³/ث):' : 'River reaches (HydroRIVERS, ≥5 m³/s):'}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5" style={{ background: '#3b82f6' }} />
                    <span>{ar ? 'مجرى نهري' : 'river reach'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5" style={{ background: 'repeating-linear-gradient(90deg,#a855f7 0 3px,transparent 3px 5px)' }} />
                    <span>{ar ? 'مجرى عند منشأة قائمة أو مسقط كبير' : 'reach at an existing dam or a big fall'}</span>
                  </span>
                </div>
              </>
            ) : null}
            <p className="muted">
              {ar
                ? 'الطرق خطوط رمادية رقيقة. والمساحة الخضراء الداكنة هي حدود الدولة، والقطع نقاط داخل الحدود وليست مضلعات: كل نقطة قطعة بمساحة مكتوبة بجانبها.'
                : 'Roads are thin grey lines. The dark green area is the country outline, and the parcels are points inside it rather than polygons: each point stands for a parcel whose area is printed beside it.'}
            </p>
            <p className="muted">
              {ar
                ? 'المناطق المستبعدة (الماء والعمران والزراعة والمحميات والمنحدرات فوق ٥٪) لا تُرسم على الخريطة؛ هي مطروحة من النقاط لا معروضة كطبقة.'
                : 'The excluded areas - water, built-up land, farmland, protected areas, slopes over 5% - are not drawn on the map: they are subtracted from the points rather than shown as a layer.'}
            </p>
          </>
        )}
      </div>
    </details>
  )
}
