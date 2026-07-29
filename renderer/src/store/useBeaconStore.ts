import { create } from 'zustand'
import type {
  DashboardSummary,
  AlertRecord,
  RiskLevel,
  AppSettings
} from '@shared/types'

interface BeaconState {
  dashboard: DashboardSummary | null
  loading: boolean
  settings: AppSettings | null
  refreshDashboard: () => Promise<void>
  refreshSettings: () => Promise<void>
  setLiveScore: (score: number, level: RiskLevel) => void
  pushAlert: (alert: AlertRecord) => void
}

const fallbackDashboard: DashboardSummary = {
  securityScore: 100,
  riskLevel: 'SAFE',
  statusMessage: 'Initializing…',
  eventCount: 0,
  suspiciousAppCount: 0,
  networkActivityCount: 0,
  unreadAlerts: 0,
  recentEvents: [],
  recentAlerts: [],
  riskHistory: [],
  monitoringActive: false
}

export const useBeaconStore = create<BeaconState>((set, get) => ({
  dashboard: null,
  loading: true,
  settings: null,

  refreshDashboard: async () => {
    try {
      if (!window.beacon) {
        set({ dashboard: fallbackDashboard, loading: false })
        return
      }
      const dashboard = await window.beacon.getDashboard()
      set({ dashboard, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  refreshSettings: async () => {
    try {
      if (!window.beacon) return
      const settings = await window.beacon.getSettings()
      set({ settings })
    } catch {
      /* ignore */
    }
  },

  setLiveScore: (score, level) => {
    const current = get().dashboard
    if (!current) return
    set({
      dashboard: {
        ...current,
        securityScore: score,
        riskLevel: level
      }
    })
  },

  pushAlert: (alert) => {
    const current = get().dashboard
    if (!current) return
    set({
      dashboard: {
        ...current,
        unreadAlerts: current.unreadAlerts + (alert.read ? 0 : 1),
        recentAlerts: [alert, ...current.recentAlerts].slice(0, 5)
      }
    })
  }
}))
