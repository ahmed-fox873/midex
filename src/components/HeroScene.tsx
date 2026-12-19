/** The animated environmental motif: a sun, a turning rotor and drifting wind lines.
 *  Pure SVG plus CSS, no library, and it stops entirely under prefers-reduced-motion. */
export function HeroScene({ className = 'max-w-[360px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 300" className={`hero-scene w-full ${className}`} role="img" aria-label="Sun, wind turbine and wind lines">
      <defs>
        <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f766e" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#06231b" stopOpacity="0.9" />
        </linearGradient>
      </defs>

      {/* sun with a breathing halo */}
      <circle className="sun-halo" cx="232" cy="86" r="64" fill="url(#sunGlow)" />
      <circle cx="232" cy="86" r="26" fill="#fbbf24" opacity="0.92" />
      <circle className="sun-ring" cx="232" cy="86" r="40" fill="none" stroke="#fcd34d" strokeOpacity="0.35" strokeWidth="1" />

      {/* wind lines */}
      <g stroke="#34d399" strokeOpacity="0.45" strokeWidth="2" fill="none" strokeLinecap="round">
        <path className="wind w1" d="M18 120 C 70 108, 118 132, 168 118" />
        <path className="wind w2" d="M12 148 C 78 136, 122 160, 186 144" />
        <path className="wind w3" d="M24 176 C 84 166, 132 188, 196 172" />
      </g>

      {/* ground */}
      <path d="M0 250 C 80 228, 140 236, 200 246 C 250 254, 290 250, 320 244 L320 300 L0 300 Z" fill="url(#hill)" />

      {/* turbine */}
      <g transform="translate(96 244)">
        <rect x="-2.5" y="-96" width="5" height="96" rx="2.5" fill="#a7f3d0" opacity="0.8" />
        <g className="rotor" style={{ transformOrigin: '0px -96px' }}>
          <g transform="translate(0 -96)">
            {[0, 120, 240].map((deg) => (
              <path key={deg} d="M0 0 L6 -46 L0 -54 L-6 -46 Z" fill="#6ee7b7" opacity="0.9" transform={`rotate(${deg})`} />
            ))}
            <circle r="5" fill="#f4f7f5" opacity="0.9" />
          </g>
        </g>
      </g>
    </svg>
  )
}
