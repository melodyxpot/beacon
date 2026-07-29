import { Activity, AlertTriangle, Network, ShieldAlert } from 'lucide-react'
import { useBeaconStore } from '../store/useBeaconStore'
import { SecurityScore } from '../components/dashboard/SecurityScore'
import { RecentEvents } from '../components/dashboard/RecentEvents'
import { RiskChart } from '../components/dashboard/RiskChart'
import { LoadingBlock } from '../components/ui/Primitives'
import { cn } from '../lib/utils'

export function DashboardPage(): JSX.Element {
  const dashboard = useBeaconStore((s) => s.dashboard)
  const loading = useBeaconStore((s) => s.loading)

  if (loading && !dashboard) return <LoadingBlock />
  if (!dashboard) return <LoadingBlock />

  const stats = [
    {
      label: 'Detected Events',
      value: dashboard.eventCount,
      icon: ShieldAlert,
      accent: 'text-beacon-info'
    },
    {
      label: 'Suspicious Apps',
      value: dashboard.suspiciousAppCount,
      icon: Activity,
      accent: 'text-beacon-warn'
    },
    {
      label: 'Network Activities',
      value: dashboard.networkActivityCount,
      icon: Network,
      accent: 'text-beacon-accent'
    },
    {
      label: 'Unread Alerts',
      value: dashboard.unreadAlerts,
      icon: AlertTriangle,
      accent: 'text-beacon-danger'
    }
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Security Overview</h1>
        <p className="page-subtitle mt-1">
          Live visibility into monitoring-like behaviors on this endpoint
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SecurityScore
            score={dashboard.securityScore}
            level={dashboard.riskLevel}
            message={dashboard.statusMessage}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {stats.map((s) => (
            <div key={s.label} className="glass-panel flex items-center gap-4 p-5">
              <div className={cn('rounded-lg bg-white/5 p-3', s.accent)}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="stat-label">{s.label}</div>
                <div className="font-display text-2xl font-semibold tabular-nums">{s.value}</div>
              </div>
            </div>
          ))}
          <div className="sm:col-span-2">
            <RiskChart data={dashboard.riskHistory} />
          </div>
        </div>
      </div>

      <RecentEvents events={dashboard.recentEvents} />
    </div>
  )
}
