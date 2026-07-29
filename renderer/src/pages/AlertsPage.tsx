import { useCallback, useEffect, useState } from 'react'
import type { AlertRecord } from '@shared/types'
import { EmptyState, LoadingBlock, Badge } from '../components/ui/Primitives'
import { severityBadge, formatDateTime, cn } from '../lib/utils'
import { useBeaconStore } from '../store/useBeaconStore'

export function AlertsPage(): JSX.Element {
  const [alerts, setAlerts] = useState<AlertRecord[]>([])
  const [loading, setLoading] = useState(true)
  const refreshDashboard = useBeaconStore((s) => s.refreshDashboard)

  const load = useCallback(async () => {
    try {
      const data = await window.beacon.getAlerts()
      setAlerts(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 4000)
    return () => window.clearInterval(id)
  }, [load])

  const markRead = async (id: string): Promise<void> => {
    await window.beacon.markAlertRead(id)
    await load()
    await refreshDashboard()
  }

  const markAll = async (): Promise<void> => {
    await window.beacon.markAllAlertsRead()
    await load()
    await refreshDashboard()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Notification Center</h1>
          <p className="page-subtitle mt-1">Subtle alerts — no disruptive popups</p>
        </div>
        <button
          onClick={() => void markAll()}
          className="rounded-lg border border-beacon-border bg-beacon-panel px-4 py-2 text-sm font-medium hover:border-beacon-accent/40 hover:text-beacon-accent"
        >
          Mark all read
        </button>
      </div>

      <div className="glass-panel p-4">
        {loading ? (
          <LoadingBlock />
        ) : alerts.length === 0 ? (
          <EmptyState title="All quiet" description="No alerts yet. Beacon will notify you here." />
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <button
                key={a.id}
                onClick={() => void markRead(a.id)}
                className={cn(
                  'flex w-full items-start gap-4 rounded-lg border px-4 py-3 text-left transition',
                  a.read
                    ? 'border-transparent opacity-60 hover:bg-white/[0.02]'
                    : 'border-beacon-border/60 bg-beacon-panel/40 hover:border-beacon-accent/30'
                )}
              >
                <Badge className={severityBadge(a.severity)}>{a.severity}</Badge>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{a.title}</div>
                  <div className="mt-0.5 text-xs text-beacon-muted">{a.message}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-[11px] text-beacon-muted">
                    {formatDateTime(a.timestamp)}
                  </div>
                  {!a.read && (
                    <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-beacon-accent">
                      New
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
