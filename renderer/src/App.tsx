import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { ProcessesPage } from './pages/ProcessesPage'
import { TimelinePage } from './pages/TimelinePage'
import { NetworkPage } from './pages/NetworkPage'
import { StartupPage } from './pages/StartupPage'
import { AlertsPage } from './pages/AlertsPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'
import { useBeaconStore } from './store/useBeaconStore'

export default function App(): JSX.Element {
  const refreshDashboard = useBeaconStore((s) => s.refreshDashboard)
  const setLiveScore = useBeaconStore((s) => s.setLiveScore)
  const pushAlert = useBeaconStore((s) => s.pushAlert)

  useEffect(() => {
    void refreshDashboard()
    const id = window.setInterval(() => void refreshDashboard(), 4000)

    const unsubScore = window.beacon?.onScoreUpdate?.((data) => setLiveScore(data.score, data.level))
    const unsubAlert = window.beacon?.onAlert?.((alert) => pushAlert(alert))

    return () => {
      window.clearInterval(id)
      unsubScore?.()
      unsubAlert?.()
    }
  }, [refreshDashboard, setLiveScore, pushAlert])

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/processes" element={<ProcessesPage />} />
        <Route path="/timeline" element={<TimelinePage />} />
        <Route path="/network" element={<NetworkPage />} />
        <Route path="/startup" element={<StartupPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}
