import { useCallback, useEffect, useState } from 'react'
import type { ProcessRecord } from '@shared/types'
import { SearchInput, EmptyState, LoadingBlock, Badge } from '../components/ui/Primitives'
import { formatRelative, cn } from '../lib/utils'

type SortKey = 'riskScore' | 'name' | 'cpu' | 'memoryMb' | 'lastSeen'

export function ProcessesPage(): JSX.Element {
  const [processes, setProcesses] = useState<ProcessRecord[]>([])
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('riskScore')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<ProcessRecord | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await window.beacon.getProcesses({
        search: search || undefined,
        sortBy,
        sortDir: 'desc',
        limit: 300
      })
      setProcesses(data)
    } finally {
      setLoading(false)
    }
  }, [search, sortBy])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(id)
  }, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Process Intelligence</h1>
          <p className="page-subtitle mt-1">Running processes with risk scoring and history</p>
        </div>
        <div className="flex gap-3">
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search processes…" />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-lg border border-beacon-border bg-beacon-panel px-3 py-2 text-sm outline-none"
          >
            <option value="riskScore">Sort by risk</option>
            <option value="name">Sort by name</option>
            <option value="cpu">Sort by CPU</option>
            <option value="memoryMb">Sort by memory</option>
            <option value="lastSeen">Sort by last seen</option>
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass-panel overflow-hidden lg:col-span-2">
          {loading ? (
            <LoadingBlock />
          ) : processes.length === 0 ? (
            <EmptyState title="No processes" description="Waiting for process collector…" />
          ) : (
            <div className="max-h-[calc(100vh-220px)] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-beacon-panel/95 text-xs uppercase tracking-wider text-beacon-muted backdrop-blur">
                  <tr>
                    <th className="px-4 py-3 font-medium">Process</th>
                    <th className="px-4 py-3 font-medium">Risk</th>
                    <th className="px-4 py-3 font-medium">CPU</th>
                    <th className="px-4 py-3 font-medium">Memory</th>
                    <th className="px-4 py-3 font-medium">Signed</th>
                  </tr>
                </thead>
                <tbody>
                  {processes.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelected(p)}
                      className={cn(
                        'cursor-pointer border-t border-beacon-border/40 transition hover:bg-white/[0.03]',
                        selected?.id === p.id && 'bg-beacon-accent/5'
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium">{p.name}</div>
                        <div className="max-w-[240px] truncate font-mono text-[11px] text-beacon-muted">
                          {p.path || `PID ${p.pid}`}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'font-mono font-semibold',
                            p.riskScore >= 70
                              ? 'text-beacon-danger'
                              : p.riskScore >= 31
                                ? 'text-beacon-warn'
                                : 'text-beacon-safe'
                          )}
                        >
                          {p.riskScore}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-beacon-muted">{p.cpu}%</td>
                      <td className="px-4 py-3 font-mono text-beacon-muted">{p.memoryMb} MB</td>
                      <td className="px-4 py-3">
                        <Badge
                          className={
                            p.signed
                              ? 'border-beacon-safe/30 bg-beacon-safe/10 text-beacon-safe'
                              : 'border-beacon-warn/30 bg-beacon-warn/10 text-beacon-warn'
                          }
                        >
                          {p.signed ? 'Signed' : 'Unsigned'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="glass-panel p-5">
          <h3 className="mb-4 font-display text-base font-semibold">Details</h3>
          {!selected ? (
            <p className="text-sm text-beacon-muted">Select a process to inspect</p>
          ) : (
            <dl className="space-y-3 text-sm">
              <Detail label="Name" value={selected.name} />
              <Detail label="PID" value={String(selected.pid)} mono />
              <Detail label="Path" value={selected.path || '—'} mono />
              <Detail label="Publisher" value={selected.publisher || 'Unknown'} />
              <Detail label="Parent" value={selected.parentName || '—'} />
              <Detail label="SHA-256" value={selected.hash ? selected.hash.slice(0, 24) + '…' : '—'} mono />
              <Detail label="Risk score" value={`${selected.riskScore}/100`} />
              <Detail label="First seen" value={formatRelative(selected.firstSeen)} />
              <Detail label="Last seen" value={formatRelative(selected.lastSeen)} />
            </dl>
          )}
        </div>
      </div>
    </div>
  )
}

function Detail({
  label,
  value,
  mono
}: {
  label: string
  value: string
  mono?: boolean
}): JSX.Element {
  return (
    <div>
      <dt className="stat-label">{label}</dt>
      <dd className={cn('mt-0.5 break-all text-beacon-text', mono && 'font-mono text-xs')}>{value}</dd>
    </div>
  )
}
