import { Link, NavLink } from 'react-router-dom'
import { useI18n } from '../i18n'

const nav = [
  { to: '/', key: 'nav_home' as const },
  { to: '/map', key: 'nav_map' as const },
  { to: '/figures', key: 'nav_figures' as const },
  { to: '/methodology', key: 'nav_method' as const },
  { to: '/participate', key: 'participate' as const },
]

export function Header() {
  const { t, lang, toggle } = useI18n()
  return (
    <header className="sticky top-0 z-20 border-b border-white/5 bg-[#04170f]/70 backdrop-blur-xl">
      <div className="shell flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5">
          <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="26" r="11" fill="#fbbf24" />
            <path d="M32 32c0 9-7 13-7 19 7 0 11-4 11-11" stroke="#34d399" strokeWidth="4" fill="none" strokeLinecap="round" />
          </svg>
          <span className="text-base font-bold tracking-tight">{t('brand')}</span>
        </Link>
        <nav className="hidden items-center gap-1 sm:flex">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/8 text-paper' : 'text-white/65 hover:text-paper'}`
              }
            >
              {t(n.key)}
            </NavLink>
          ))}
        </nav>
        <button onClick={toggle} className="btn-ghost" aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}>
          {lang === 'ar' ? 'English' : 'العربية'}
        </button>
      </div>
      {/* the same navigation on small screens, as a scrollable row: a phone must not lose the map or the join page */}
      <nav className="flex gap-1 overflow-x-auto border-t border-white/5 px-3 py-1.5 sm:hidden">
        {nav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) =>
              `whitespace-nowrap rounded-lg px-3 py-1.5 text-xs ${isActive ? 'bg-white/8 text-paper' : 'text-white/60'}`
            }
          >
            {t(n.key)}
          </NavLink>
        ))}
      </nav>
    </header>
  )
}

export function Footer() {
  const { t } = useI18n()
  return (
    <footer className="mt-16 border-t border-white/5 py-8">
      <div className="shell flex flex-col gap-2 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
        <span>{t('brand')} · {t('tagline')}</span>
        <span>
          NASA POWER · Ember · IRENA · World Bank · Natural Earth
        </span>
      </div>
    </footer>
  )
}
