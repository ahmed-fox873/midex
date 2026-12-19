import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'

export function NotFound() {
  const { t } = useI18n()
  return (
    <div className="shell py-24 text-center">
      <h1 className="h-title">404</h1>
      <Link to="/" className="btn mt-6">{t('nav_home')}</Link>
    </div>
  )
}
