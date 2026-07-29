import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  FileText,
  LayoutDashboard,
  Network,
  Power,
  Settings,
  Shield,
  Timer
} from 'lucide-react'
import { useBeaconStore } from '../../store/useBeaconStore'
import { cn, riskLevelColor } from '../../lib/utils'

const nav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/processes', label: 'Processes', icon: Activity },
  { to: '/timeline', label: 'Timeline', icon: Timer },
  { to: '/network', label: 'Network', icon: Network },
  { to: '/startup', label: 'Startup', icon: Power },
  { to: '/alerts', label: 'Alerts', icon: AlertTriangle },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings }
]

export function AppShell({ children }: { children: React.ReactNode }): JSX.Element {
  const dashboard = useBeaconStore((s) => s.dashboard)
  const location = useLocation()

  return (
    <div className="flex h-full bg-grid-fade">
      <aside className="flex w-60 shrink-0 flex-col border-r border-beacon-border/60 bg-beacon-surface/80 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-5 py-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-beacon-accent/15 shadow-glow">
            <Shield className="h-5 w-5 text-beacon-accent" />
          </div>
          <div>
            <div className="font-display text-lg font-semibold tracking-tight text-beacon-text">
              Beacon
            </div>
            <div className="text-[11px] uppercase tracking-widest text-beacon-muted">
              Endpoint Visibility
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  isActive
                    ? 'bg-beacon-accent/10 text-beacon-accent'
                    : 'text-beacon-muted hover:bg-white/5 hover:text-beacon-text'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={cn('h-4 w-4', isActive && 'text-beacon-accent')} />
                  <span className="font-medium">{item.label}</span>
                  {item.to === '/alerts' && (dashboard?.unreadAlerts ?? 0) > 0 && (
                    <span className="ml-auto rounded-md bg-beacon-danger/20 px-1.5 py-0.5 text-[10px] font-semibold text-beacon-danger">
                      {dashboard!.unreadAlerts}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="m-3 rounded-lg border border-beacon-border/60 bg-beacon-panel/60 p-3">
          <div className="stat-label mb-1">Status</div>
          <div className="flex items-center justify-between">
            <span
              className={cn(
                'font-display text-sm font-semibold',
                riskLevelColor(dashboard?.riskLevel ?? 'SAFE')
              )}
            >
              {(dashboard?.riskLevel ?? 'SAFE').replace('_', ' ')}
            </span>
            <span className="font-mono text-xs text-beacon-muted">
              {dashboard?.securityScore ?? '—'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-beacon-muted">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                dashboard?.monitoringActive ? 'bg-beacon-accent animate-pulse' : 'bg-beacon-warn'
              )}
            />
            {dashboard?.monitoringActive ? 'Monitoring active' : 'Monitoring paused'}
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-beacon-border/60 bg-beacon-surface/40 px-6 backdrop-blur-md">
          <div className="text-xs text-beacon-muted">
            Personal endpoint visibility · Observe only · Never blocks
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-beacon-accent shadow-glow" />
            <span className="font-mono text-xs text-beacon-accent">LIVE</span>
          </div>
        </header>
        <motion.div
          className="flex-1 overflow-auto p-6"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          key={location.pathname}
        >
          {children}
        </motion.div>
      </main>
    </div>
  )
}
