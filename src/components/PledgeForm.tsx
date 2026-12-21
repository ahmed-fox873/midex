import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { useCountries } from '../lib/data'

/** Phase 1 interest pledge: a country, an email, and optionally how much capacity the person would
 *  back. The email is hashed inside the database by a trigger; this component never reads pledges back
 *  and cannot, because the public key has insert only. */
export function PledgeForm() {
  const { lang } = useI18n()
  const ar = lang === 'ar'
  const sb = useMemo(() => supabase(), [])
  const countries = useCountries()
  const [iso3, setIso3] = useState('')
  const [email, setEmail] = useState('')
  const [capacity, setCapacity] = useState('')
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'idle' | 'ok' | 'dup' | 'error'>('idle')
  const [totals, setTotals] = useState<{ iso3: string; backers: number; pledged_mw: number }[]>([])

  const loadTotals = () => {
    if (!sb) return
    void sb.from('pledge_totals').select('iso3, backers, pledged_mw').order('backers', { ascending: false }).limit(20)
      .then(({ data }) => setTotals((data as typeof totals) ?? []))
  }
  useEffect(loadTotals, [sb])

  const list = useMemo(() => (countries.data ?? []).slice().sort((a, b) => a.name_en.localeCompare(b.name_en)), [countries.data])
  const mine = totals.find((t) => t.iso3 === iso3)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sb || !iso3 || !email) return
    setBusy(true)
    const mw = capacity.trim() === '' ? null : Number(capacity)
    const { error } = await sb.from('pledges').insert({ iso3, email, capacity_mw: mw && mw > 0 ? mw : null })
    setBusy(false)
    if (!error) { setState('ok'); setEmail(''); setCapacity(''); loadTotals(); return }
    // 23505 is the unique constraint: this person has already pledged for this country, and nothing changed
    setState((error as { code?: string }).code === '23505' ? 'dup' : 'error')
  }

  if (!sb) {
    return (
      <div className="card">
        <p className="text-sm">
          {ar
            ? 'التسجيل مغلق في هذا البناء: قاعدة البيانات لم تُوصَل بعد، ولا يُرسَل أي شيء.'
            : 'Registration is closed in this build: the database is not connected yet, and nothing is sent.'}
        </p>
      </div>
    )
  }

  return (
    <div className="card">
      <h2 className="text-base font-semibold">{ar ? 'سجّل اهتمامك' : 'Register your interest'}</h2>
      <p className="muted mt-1 text-xs leading-relaxed">
        {ar
          ? 'اختر الدولة وبريدك. لا يُخزَّن بريدك نفسه: يُخزَّن بصمة مشفَّرة فقط، ولا يظهر اسمك لأحد. لا أموال في هذه المرحلة.'
          : 'Pick a country and your email. Your address itself is not stored - only a hash - and your name is not shown to anyone. No money moves in this phase.'}
      </p>
      <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
        <label className="sr-only" htmlFor="pledge-country">{ar ? 'الدولة' : 'Country'}</label>
        <select id="pledge-country" value={iso3} onChange={(e) => setIso3(e.target.value)} className="rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-sm" required>
          <option value="">{ar ? 'اختر دولة' : 'Choose a country'}</option>
          {list.map((c) => <option key={c.iso3} value={c.iso3}>{ar ? (c.name_ar ?? c.name_en) : c.name_en}</option>)}
        </select>
        <label className="sr-only" htmlFor="pledge-email">{ar ? 'البريد' : 'Email'}</label>
        <input id="pledge-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={ar ? 'بريدك' : 'your email'} className="rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-sm" required />
        <label className="sr-only" htmlFor="pledge-mw">{ar ? 'القدرة بالميجاوات' : 'capacity in MW'}</label>
        <input id="pledge-mw" inputMode="decimal" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder={ar ? 'م.و (اختياري)' : 'MW (optional)'} className="w-32 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-sm" />
        <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-sm">{ar ? 'تسجيل' : 'Register'}</button>
      </form>
      {state === 'ok' ? <p className="mt-2 text-xs text-leaf-300">{ar ? 'تم التسجيل. شكرًا.' : 'Registered. Thank you.'}</p> : null}
      {state === 'dup' ? <p className="mt-2 text-xs text-amber-200/80">{ar ? 'أنت مسجَّل بالفعل لهذه الدولة.' : 'You are already registered for this country.'}</p> : null}
      {state === 'error' ? <p className="mt-2 text-xs text-red-300">{ar ? 'لم يتم التسجيل. تحقق من البريد وحاول مرة أخرى.' : 'Not registered. Check the email and try again.'}</p> : null}
      {mine ? (
        <p className="muted mt-3 text-xs">
          {ar
            ? `${mine.backers} شخصًا سجّلوا لهذه الدولة، بإجمالي ${mine.pledged_mw} ميجاوات مُعلنة.`
            : `${mine.backers} people have registered for this country, declaring ${mine.pledged_mw} MW in total.`}
        </p>
      ) : null}
    </div>
  )
}
