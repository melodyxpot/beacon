import { useCallback, useEffect, useState } from 'react'
import type { StartupItem } from '@shared/types'
import { EmptyState, LoadingBlock, Badge } from '../components/ui/Primitives'
import { cn, formatRelative } from '../lib/utils'
import { RefreshCw } from 'lucide-react'

export function StartupPage(): JSX.Element {
  const [items, setItems] = useState<StartupItem[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await window.beacon.getStartup()
      setItems(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const rescan = async (): Promise<void> => {
    setScanning(true)
    try {
      const data = await window.beacon.scanStartup()
      setItems(data)
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Startup & Persistence</h1>
          <p className="page-subtitle mt-1">Applications that start automatically</p>
        </div>
        <button
          onClick={() => void rescan()}
          disabled={scanning}
          className="inline-flex items-center gap-2 rounded-lg border border-beacon-border bg-beacon-panel px-4 py-2 text-sm font-medium transition hover:border-beacon-accent/40 hover:text-beacon-accent disabled:opacity-50"
        >
          <RefreshCw className={cn('h-4 w-4', scanning && 'animate-spin')} />
          Rescan
        </button>
      </div>

      <div className="glass-panel overflow-hidden">
        {loading ? (
          <LoadingBlock />
        ) : items.length === 0 ? (
          <EmptyState
            title="No startup items"
            description="Run a rescan to analyze registry, startup folder, tasks, and services."
          />
        ) : (
          <div className="max-h-[calc(100vh-220px)] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-beacon-panel/95 text-xs uppercase tracking-wider text-beacon-muted">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Publisher</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Scanned</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id} className="border-t border-beacon-border/40 hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="font-medium">{s.name}</div>
                      <div className="max-w-[320px] truncate font-mono text-[11px] text-beacon-muted">
                        {s.path || s.location}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="border-beacon-border bg-beacon-panel text-beacon-muted">
                        {s.type.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {s.publisher || (s.signed ? 'Signed' : 'Unknown')}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'font-mono font-semibold',
                          s.riskScore >= 70
                            ? 'text-beacon-danger'
                            : s.riskScore >= 31
                              ? 'text-beacon-warn'
                              : 'text-beacon-safe'
                        )}
                      >
                        {s.riskScore}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-beacon-muted">
                      {formatRelative(s.scannedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
