import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { AnimatedBackground } from './components/AnimatedBackground'
import { Footer, Header } from './components/Header'
import { Home } from './pages/Home'
import { CountryPage } from './pages/Country'
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })))
// the participation page carries the Supabase client, so it is only fetched when someone opens it
const Participate = lazy(() => import('./pages/Participate').then((m) => ({ default: m.Participate })))
import { NotFound } from './pages/NotFound'

export default function App() {
  return (
    <div className="flex min-h-full flex-col">
      <AnimatedBackground />
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/country/:iso3" element={<CountryPage />} />
          <Route path="/map" element={<Suspense fallback={<div className="shell py-16 text-sm text-white/40">…</div>}><MapPage /></Suspense>} />
          <Route path="/participate" element={<Suspense fallback={<div className="shell py-16 text-sm text-white/40">…</div>}><Participate /></Suspense>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}
