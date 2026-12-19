export function Sparkline({ points, width = 260, height = 56 }: { points: { year: number; value: number | null }[]; width?: number; height?: number }) {
  const valid = points.filter((p) => p.value !== null) as { year: number; value: number }[]
  if (valid.length < 2) return null
  const xs = valid.map((p) => p.year)
  const ys = valid.map((p) => p.value)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = maxX - minX || 1
  const spanY = maxY - minY || 1
  const x = (v: number) => ((v - minX) / spanX) * (width - 8) + 4
  const y = (v: number) => height - 6 - ((v - minY) / spanY) * (height - 14)
  const d = valid.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.year).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="trend">
      <path d={d} fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
      <circle cx={x(valid[valid.length - 1].year)} cy={y(valid[valid.length - 1].value)} r="3" fill="#34d399" />
    </svg>
  )
}
