import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import {
  IPC,
  type DashboardSummary,
  type ProcessRecord,
  type ProcessQuery,
  type SecurityEvent,
  type EventQuery,
  type NetworkActivity,
  type AlertRecord,
  type StartupItem,
  type AppSettings,
  type RiskLevel,
  type Severity
} from '../../shared/types'

type Unsubscribe = () => void

const api = {
  getDashboard: (): Promise<DashboardSummary> => ipcRenderer.invoke(IPC.GET_DASHBOARD),
  getProcesses: (query?: ProcessQuery): Promise<ProcessRecord[]> =>
    ipcRenderer.invoke(IPC.GET_PROCESSES, query),
  getEvents: (query?: EventQuery): Promise<SecurityEvent[]> =>
    ipcRenderer.invoke(IPC.GET_EVENTS, query),
  getNetwork: (): Promise<NetworkActivity[]> => ipcRenderer.invoke(IPC.GET_NETWORK),
  getAlerts: (): Promise<AlertRecord[]> => ipcRenderer.invoke(IPC.GET_ALERTS),
  getStartup: (): Promise<StartupItem[]> => ipcRenderer.invoke(IPC.GET_STARTUP),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.GET_SETTINGS),
  updateSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC.UPDATE_SETTINGS, partial),
  acknowledgeEvent: (id: string): Promise<void> => ipcRenderer.invoke(IPC.ACK_EVENT, id),
  markAlertRead: (id: string): Promise<void> => ipcRenderer.invoke(IPC.MARK_ALERT_READ, id),
  markAllAlertsRead: (): Promise<void> => ipcRenderer.invoke(IPC.MARK_ALL_ALERTS_READ),
  clearDatabase: (): Promise<void> => ipcRenderer.invoke(IPC.CLEAR_DATABASE),
  exportReportJson: (): Promise<string | null> => ipcRenderer.invoke(IPC.EXPORT_REPORT_JSON),
  exportReportPdf: (): Promise<string | null> => ipcRenderer.invoke(IPC.EXPORT_REPORT_PDF),
  exportData: (): Promise<string | null> => ipcRenderer.invoke(IPC.EXPORT_DATA),
  pauseMonitoring: (): Promise<void> => ipcRenderer.invoke(IPC.PAUSE_MONITORING),
  resumeMonitoring: (): Promise<void> => ipcRenderer.invoke(IPC.RESUME_MONITORING),
  getMonitoringStatus: (): Promise<{ active: boolean; paused: boolean }> =>
    ipcRenderer.invoke(IPC.GET_MONITORING_STATUS),
  scanStartup: (): Promise<StartupItem[]> => ipcRenderer.invoke(IPC.SCAN_STARTUP),

  onEvent: (cb: (event: SecurityEvent) => void): Unsubscribe => {
    const handler = (_: IpcRendererEvent, data: SecurityEvent): void => cb(data)
    ipcRenderer.on(IPC.ON_EVENT, handler)
    return () => ipcRenderer.removeListener(IPC.ON_EVENT, handler)
  },
  onAlert: (cb: (alert: AlertRecord) => void): Unsubscribe => {
    const handler = (_: IpcRendererEvent, data: AlertRecord): void => cb(data)
    ipcRenderer.on(IPC.ON_ALERT, handler)
    return () => ipcRenderer.removeListener(IPC.ON_ALERT, handler)
  },
  onScoreUpdate: (cb: (data: { score: number; level: RiskLevel }) => void): Unsubscribe => {
    const handler = (_: IpcRendererEvent, data: { score: number; level: RiskLevel }): void =>
      cb(data)
    ipcRenderer.on(IPC.ON_SCORE_UPDATE, handler)
    return () => ipcRenderer.removeListener(IPC.ON_SCORE_UPDATE, handler)
  },
  onStatus: (cb: (message: string) => void): Unsubscribe => {
    const handler = (_: IpcRendererEvent, data: string): void => cb(data)
    ipcRenderer.on(IPC.ON_STATUS, handler)
    return () => ipcRenderer.removeListener(IPC.ON_STATUS, handler)
  }
}

export type BeaconApi = typeof api

contextBridge.exposeInMainWorld('beacon', api)

// Silence unused Severity import for type consumers
export type { Severity }
