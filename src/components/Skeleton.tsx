export function Skeleton({ className = 'h-24' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-white/6 ${className}`} />
}

export function ErrorState({ message, onRetry, retryLabel }: { message: string; onRetry: () => void; retryLabel: string }) {
  return (
    <div className="card">
      <p className="text-sm text-white/70">{message}</p>
      <button className="btn-ghost mt-3" onClick={onRetry}>{retryLabel}</button>
    </div>
  )
}
