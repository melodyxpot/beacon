import { cn } from '../../lib/utils'

export function Card({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}): JSX.Element {
  return <div className={cn('glass-panel p-5', className)}>{children}</div>
}

export function EmptyState({
  title,
  description
}: {
  title: string
  description: string
}): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-3 h-12 w-12 rounded-full border border-dashed border-beacon-border bg-beacon-panel/50" />
      <h3 className="font-display text-base font-semibold text-beacon-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-beacon-muted">{description}</p>
    </div>
  )
}

export function LoadingBlock(): JSX.Element {
  return (
    <div className="flex h-40 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-beacon-accent border-t-transparent" />
    </div>
  )
}

export function SearchInput({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}): JSX.Element {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder ?? 'Search…'}
      className="w-full rounded-lg border border-beacon-border bg-beacon-panel/80 px-3 py-2 text-sm text-beacon-text outline-none transition focus:border-beacon-accent/50 focus:ring-1 focus:ring-beacon-accent/30 placeholder:text-beacon-muted"
    />
  )
}

export function Badge({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}): JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        className
      )}
    >
      {children}
    </span>
  )
}
