const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 1.7) % 12,
  duration: 14 + ((i * 5) % 12),
  size: 2 + (i % 3),
}))

export function AnimatedBackground() {
  return (
    <>
      <div className="aurora" aria-hidden="true">
        <span className="a1" /><span className="a2" /><span className="a3" />
      </div>
      <div className="contours" aria-hidden="true" />
      {/* slow rising motes, like dust in sunlight: cheap, GPU friendly, paused for reduced motion */}
      <div className="motes" aria-hidden="true">
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
            }}
          />
        ))}
      </div>
    </>
  )
}
