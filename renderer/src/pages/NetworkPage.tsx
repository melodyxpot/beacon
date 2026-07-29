import { useCallback, useEffect, useState } from 'react'
import type { NetworkActivity } from '@shared/types'
import { SearchInput, EmptyState, LoadingBlock } from '../components/ui/Primitives'
import { cn, formatRelative } from '../lib/utils'

export function NetworkPage(): JSX.Element {
  const [items, setItems] = useState<NetworkActivity[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const data = await window.beacon.getNetwork()
      setItems(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(id)
  }, [load])

  const filtered = items.filter((n) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      n.processName.toLowerCase().includes(q) ||
      n.destination.toLowerCase().includes(q) ||
      String(n.port).includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Network Activity</h1>
          <p className="page-subtitle mt-1">Outbound connections observed on this endpoint</p>
        </div>
        <div className="w-64">
          <SearchInput value={search} onChange={setSearch} placeholder="Filter by app or destination…" />
        </div>
      </div>

      <div className="glass-panel overflow-hidden">
        {loading ? (
          <LoadingBlock />
        ) : filtered.length === 0 ? (
          <EmptyState title="No network activity" description="No outbound connections recorded yet." />
        ) : (
          <div className="max-h-[calc(100vh-220px)] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-beacon-panel/95 text-xs uppercase tracking-wider text-beacon-muted">
                <tr>
                  <th className="px-4 py-3">Application</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Port</th>
                  <th className="px-4 py-3">Frequency</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((n) => (
                  <tr key={n.id} className="border-t border-beacon-border/40 hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="font-medium">{n.processName}</div>
                      <div className="font-mono text-[11px] text-beacon-muted">{n.protocol}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{n.destination}</td>
                    <td className="px-4 py-3 font-mono">{n.port}</td>
                    <td className="px-4 py-3 font-mono">{n.frequency}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'font-mono font-semibold',
                          n.riskScore >= 70
                            ? 'text-beacon-danger'
                            : n.riskScore >= 31
                              ? 'text-beacon-warn'
                              : 'text-beacon-safe'
                        )}
                      >
                        {n.riskScore}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-beacon-muted">
                      {formatRelative(n.lastSeen)}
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
