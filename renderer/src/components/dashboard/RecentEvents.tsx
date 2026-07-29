import { motion } from 'framer-motion'
import type { SecurityEvent } from '@shared/types'
import { Badge } from '../ui/Primitives'
import { severityBadge, formatTime, formatRelative, cn } from '../../lib/utils'

export function RecentEvents({ events }: { events: SecurityEvent[] }): JSX.Element {
  if (events.length === 0) {
    return (
      <div className="glass-panel p-5">
        <h3 className="mb-4 font-display text-base font-semibold">Recent Events</h3>
        <p className="py-8 text-center text-sm text-beacon-muted">
          No events yet — Beacon is watching quietly.
        </p>
      </div>
    )
  }

  return (
    <div className="glass-panel p-5">
      <h3 className="mb-4 font-display text-base font-semibold">Recent Events</h3>
      <div className="space-y-2">
        {events.map((e, i) => (
          <motion.div
            key={e.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.04 }}
            className="flex items-start gap-3 rounded-lg border border-transparent px-3 py-2.5 transition hover:border-beacon-border hover:bg-white/[0.03]"
          >
            <Badge className={severityBadge(e.severity)}>{e.severity}</Badge>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-beacon-text">{e.title}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-beacon-muted">
                <span className="font-mono">{e.processName ?? 'system'}</span>
                <span>·</span>
                <span>{formatRelative(e.timestamp)}</span>
              </div>
            </div>
            <span className={cn('font-mono text-xs text-beacon-muted')}>{formatTime(e.timestamp)}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
