import { useCallback, useEffect, useMemo, useState } from 'react'
import type { EventCategory, SecurityEvent, Severity } from '@shared/types'
import { SearchInput, EmptyState, LoadingBlock, Badge } from '../components/ui/Primitives'
import { dayLabel, formatTime, severityBadge } from '../lib/utils'

export function TimelinePage(): JSX.Element {
  const [events, setEvents] = useState<SecurityEvent[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<EventCategory | ''>('')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const data = await window.beacon.getEvents({
        search: search || undefined,
        category: category || undefined,
        severity: severity || undefined,
        limit: 200
      })
      setEvents(data)
    } finally {
      setLoading(false)
    }
  }, [search, category, severity])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(id)
  }, [load])

  const grouped = useMemo(() => {
    const map = new Map<string, SecurityEvent[]>()
    for (const e of events) {
      const key = dayLabel(e.timestamp)
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return map
  }, [events])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Event Timeline</h1>
          <p className="page-subtitle mt-1">Chronological security detections</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="w-56">
            <SearchInput value={search} onChange={setSearch} placeholder="Search events…" />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as EventCategory | '')}
            className="rounded-lg border border-beacon-border bg-beacon-panel px-3 py-2 text-sm"
          >
            <option value="">All categories</option>
            {['PROCESS', 'SCREENSHOT', 'KEYBOARD', 'CLIPBOARD', 'BROWSER', 'NETWORK', 'STARTUP'].map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity | '')}
            className="rounded-lg border border-beacon-border bg-beacon-panel px-3 py-2 text-sm"
          >
            <option value="">All severities</option>
            {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="glass-panel p-6">
        {loading ? (
          <LoadingBlock />
        ) : events.length === 0 ? (
          <EmptyState
            title="Timeline is clear"
            description="No detections match your filters. Beacon continues observing."
          />
        ) : (
          <div className="space-y-8">
            {[...grouped.entries()].map(([day, items]) => (
              <div key={day}>
                <h3 className="mb-4 font-display text-sm font-semibold uppercase tracking-wider text-beacon-muted">
                  {day}
                </h3>
                <div className="relative space-y-0 border-l border-beacon-border/80 pl-6">
                  {items.map((e) => (
                    <div key={e.id} className="relative pb-6 last:pb-0">
                      <span className="absolute -left-[29px] top-1.5 h-3 w-3 rounded-full border-2 border-beacon-accent bg-beacon-bg" />
                      <div className="flex flex-wrap items-start gap-3">
                        <span className="w-12 font-mono text-xs text-beacon-muted">
                          {formatTime(e.timestamp)}
                        </span>
                        <Badge className={severityBadge(e.severity)}>{e.severity}</Badge>
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-xs text-beacon-accent">
                            {e.processName ?? 'system'}
                          </div>
                          <div className="mt-0.5 text-sm font-medium">{e.title}</div>
                          <div className="mt-1 text-xs text-beacon-muted">{e.description}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
