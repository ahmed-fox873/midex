import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { formatNumber } from '../lib/data'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { PledgeForm } from '../components/PledgeForm'
import { Panel, SourceChip } from '../components/Provenance'

type Project = {
  id: string
  slug: string
  title_ar: string
  title_en: string
  summary_ar: string | null
  summary_en: string | null
  iso3: string
  technology: 'solar' | 'wind'
  capacity_mw: number
  target_usd: number
  status: string
}
type Pledge = { id: string; project_id: string; amount_usd: number; status: string }
type Totals = { project_id: string; backers: number; pledged_usd: number }

export function Participate() {
  const { t, lang } = useI18n()
  const sb = useMemo(() => supabase(), [])
  const [email, setEmail] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [totals, setTotals] = useState<Record<string, Totals>>({})
  const [myPledges, setMyPledges] = useState<Pledge[]>([])
  const [amount, setAmount] = useState('')
  const [activeProject, setActiveProject] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!sb) return
    const { data: p } = await sb.from('projects').select('*').order('created_at', { ascending: true })
    setProjects((p as Project[]) ?? [])
    const { data: tt } = await sb.from('project_pledge_totals').select('*')
    const map: Record<string, Totals> = {}
    for (const row of (tt as Totals[]) ?? []) map[row.project_id] = row
    setTotals(map)
    const { data: session } = await sb.auth.getSession()
    setEmail(session.session?.user.email ?? null)
    if (session.session) {
      const { data: mine } = await sb.from('pledges').select('id, project_id, amount_usd, status')
      setMyPledges((mine as Pledge[]) ?? [])
    } else {
      setMyPledges([])
    }
  }, [sb])

  useEffect(() => { void refresh() }, [refresh])

  // realtime: a pledge made in another tab or on another device appears here without a reload
  useEffect(() => {
    if (!sb) return
    const channel = sb
      .channel('pledges-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pledges' }, () => { void refresh() })
      .subscribe()
    return () => { void sb.removeChannel(channel) }
  }, [sb, refresh])

  async function signIn() {
    if (!sb) return
    await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/participate` },
    })
  }

  async function signOut() {
    if (!sb) return
    await sb.auth.signOut()
    void refresh()
  }

  async function pledge() {
    if (!sb || !activeProject) return
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setNote(lang === 'ar' ? 'أدخل مبلغًا صحيحًا أكبر من صفر.' : 'Enter a valid amount greater than zero.')
      return
    }
    setBusy(true)
    setNote(null)
    const { data: session } = await sb.auth.getSession()
    const uid = session.session?.user.id
    if (!uid) { setBusy(false); setNote(lang === 'ar' ? 'سجّل الدخول أولًا.' : 'Sign in first.'); return }
    // one pledge per person per project: a repeat submission updates instead of duplicating
    const { error } = await sb.from('pledges').upsert(
      { project_id: activeProject, user_id: uid, amount_usd: value },
      { onConflict: 'project_id,user_id' },
    )
    setBusy(false)
    if (error) setNote(error.message)
    else { setAmount(''); setNote(lang === 'ar' ? 'تم تسجيل تعهدك.' : 'Your pledge is recorded.'); void refresh() }
  }

  return (
    <div>
      <div className="shell pt-6"><PledgeForm /></div>
      <div className="shell py-12">
      <h1 className="h-title text-3xl sm:text-4xl">{t('participate')}</h1>
      <p className="muted mt-4 max-w-3xl text-base leading-relaxed">{t('participate_body')}</p>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          { ar: 'سجّل الدخول بحسابك', en: 'Sign in with your account' },
          { ar: 'حدّد مبلغ تعهدك', en: 'State your pledge amount' },
          { ar: 'شاهد نصيبك وانخفاض التكلفة', en: 'See your share and how the cost falls' },
        ].map((s, i) => (
          <div key={i} className="card">
            <div className="num text-xs text-leaf-300">0{i + 1}</div>
            <div className="mt-1 text-sm">{lang === 'ar' ? s.ar : s.en}</div>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <Panel title={lang === 'ar' ? 'المرحلة الأولى: بلا أموال' : 'Phase one: no money moves'}>
          <p className="muted text-sm leading-relaxed">
            {lang === 'ar'
              ? 'التعهد هنا تعبير عن الاهتمام فقط. لا يوجد أي دفع، ولا تُجمع أي بطاقة أو محفظة، ولا يُنشأ أي التزام مالي. جمع الأموال لبناء مشروع طاقة نشاط منظم قانونيًا في كل دولة تقريبًا ويحتاج كيانًا مرخصًا، لذلك يبقى خارج نطاق هذه المرحلة.'
              : 'A pledge here is an expression of interest only. There is no payment, no card or wallet is collected, and no financial obligation is created. Collecting money to build a power project is a regulated activity in almost every country and needs a licensed entity, so it stays outside this phase.'}
          </p>
        </Panel>
      </div>

      {!isSupabaseConfigured ? (
        <div className="mt-6 card">
          <h2 className="text-lg font-semibold">{t('participate_soon')}</h2>
          <p className="muted mt-2 text-sm leading-relaxed">
            {lang === 'ar'
              ? 'قاعدة البيانات والحسابات لم تُوصَل بعد في هذا البناء، لذلك التسجيل مغلق. الصفحة جاهزة وتعمل فور توصيل قاعدة البيانات، والمخطط الأمني مكتوب بالفعل: كل تعهد مقروء لصاحبه فقط، والإجماليات تُعرض كمجموع بلا أسماء.'
              : 'The database and accounts are not connected in this build yet, so registration is closed. The page is ready and switches on when the database is connected, and the security model is already written: a pledge is readable only by its owner, and totals are shown as sums with no names.'}
          </p>
        </div>
      ) : !email ? (
        <div className="mt-6 card">
          <h2 className="text-lg font-semibold">{lang === 'ar' ? 'سجّل الدخول للمتابعة' : 'Sign in to continue'}</h2>
          <button onClick={signIn} className="btn mt-4">{lang === 'ar' ? 'الدخول بحساب جوجل' : 'Continue with Google'}</button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">{email}</div>
            <button onClick={signOut} className="btn-ghost text-xs">{lang === 'ar' ? 'خروج' : 'Sign out'}</button>
          </div>

          {projects.length === 0 ? (
            <div className="card">
              <h2 className="text-lg font-semibold">{lang === 'ar' ? 'لا توجد مشاريع منشورة بعد' : 'No projects published yet'}</h2>
              <p className="muted mt-2 text-sm">
                {lang === 'ar'
                  ? 'المشاريع تُفتح بعد مراجعة الموقع والجدوى، وستظهر هنا بأرقامها ومصادرها.'
                  : 'Projects open after siting and feasibility review, and will appear here with their numbers and sources.'}
              </p>
            </div>
          ) : (
            projects.map((p) => {
              const total = totals[p.id]
              const mine = myPledges.find((x) => x.project_id === p.id)
              const pledged = total?.pledged_usd ?? 0
              const share = mine && pledged > 0 ? (mine.amount_usd / pledged) * 100 : 0
              const remaining = Math.max(0, p.target_usd - pledged)
              return (
                <div key={p.id} className="card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">{lang === 'ar' ? p.title_ar : p.title_en}</h3>
                      <p className="muted mt-1 text-xs">{p.iso3} · {p.technology} · {formatNumber(p.capacity_mw, 1, lang)} MW</p>
                    </div>
                    <SourceChip source="Supabase" period={lang === 'ar' ? 'مباشر' : 'live'} kind="reported" />
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
                    <div>
                      <div className="text-xs text-white/50">{lang === 'ar' ? 'إجمالي التعهدات' : 'Total pledged'}</div>
                      <div className="num font-semibold">{formatNumber(pledged, 0, lang)} $</div>
                    </div>
                    <div>
                      <div className="text-xs text-white/50">{lang === 'ar' ? 'عدد المشاركين' : 'Backers'}</div>
                      <div className="num font-semibold">{formatNumber(total?.backers ?? 0, 0, lang)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-white/50">{lang === 'ar' ? 'المتبقي للهدف' : 'Remaining to target'}</div>
                      <div className="num font-semibold">{formatNumber(remaining, 0, lang)} $</div>
                    </div>
                  </div>
                  {mine ? (
                    <p className="muted mt-3 text-xs">
                      {lang === 'ar' ? 'تعهدك' : 'Your pledge'}: <span className="num">{formatNumber(mine.amount_usd, 0, lang)}</span> $
                      {share > 0 ? ` · ${lang === 'ar' ? 'نصيبك' : 'your share'} ${share.toFixed(2)}%` : ''}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      inputMode="numeric"
                      value={activeProject === p.id ? amount : ''}
                      onFocus={() => setActiveProject(p.id)}
                      onChange={(e) => { setActiveProject(p.id); setAmount(e.target.value.replace(/[^0-9.]/g, '')) }}
                      placeholder={lang === 'ar' ? 'مبلغ التعهد بالدولار' : 'Pledge amount in USD'}
                      className="w-48 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-sm"
                    />
                    <button onClick={pledge} disabled={busy} className="btn text-xs">{lang === 'ar' ? 'سجّل التعهد' : 'Record pledge'}</button>
                  </div>
                </div>
              )
            })
          )}
          {note ? <p className="text-xs text-leaf-300">{note}</p> : null}
        </div>
      )}
    </div>
    </div>
  )
}
