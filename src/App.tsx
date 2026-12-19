import { Route, Routes } from 'react-router-dom'
import { AnimatedBackground } from './components/AnimatedBackground'
import { Footer, Header } from './components/Header'
import { Home } from './pages/Home'
import { CountryPage } from './pages/Country'
import { Methodology } from './pages/Methodology'
import { About } from './pages/About'
import { MapPage } from './pages/MapPage'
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
          <Route path="/map" element={<MapPage />} />
          <Route path="/methodology" element={<Methodology />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}
