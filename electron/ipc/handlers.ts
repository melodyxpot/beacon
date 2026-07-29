import { ipcMain, dialog, BrowserWindow } from 'electron'
import { writeFileSync } from 'fs'
import { applyLaunchAtStartup } from '../utils/startup'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import type { MonitoringOrchestrator } from '../security/MonitoringOrchestrator'
import type { ReportService } from '../services/ReportService'
import { Logger } from '../utils/logger'
import { IPC, type AppSettings, type ProcessQuery, type EventQuery } from '../../shared/types'

const logger = Logger.getInstance()

export interface IpcContext {
  db: DatabaseService
  riskEngine: RiskEngine
  alertService: AlertService
  orchestrator: MonitoringOrchestrator
  reportService: ReportService
  getWindow: () => BrowserWindow | null
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const { db, riskEngine, orchestrator, reportService, getWindow } = ctx

  ipcMain.handle(IPC.GET_DASHBOARD, () => riskEngine.getDashboardSummary())

  ipcMain.handle(IPC.GET_PROCESSES, (_e, query?: ProcessQuery) => db.getProcesses(query ?? {}))

  ipcMain.handle(IPC.GET_EVENTS, (_e, query?: EventQuery) => db.getEvents(query ?? {}))

  ipcMain.handle(IPC.GET_NETWORK, () => db.getNetworkActivity())

  ipcMain.handle(IPC.GET_ALERTS, () => db.getAlerts())

  ipcMain.handle(IPC.GET_STARTUP, () => db.getStartupItems())

  ipcMain.handle(IPC.GET_SETTINGS, () => db.getSettings())

  ipcMain.handle(IPC.UPDATE_SETTINGS, (_e, partial: Partial<AppSettings>) => {
    const next = db.updateSettings(partial)
    if (partial.startWithWindows !== undefined) {
      applyLaunchAtStartup(next)
    }
    return next
  })

  ipcMain.handle(IPC.ACK_EVENT, (_e, id: string) => {
    db.acknowledgeEvent(id)
  })

  ipcMain.handle(IPC.MARK_ALERT_READ, (_e, id: string) => {
    db.markAlertRead(id)
  })

  ipcMain.handle(IPC.MARK_ALL_ALERTS_READ, () => {
    db.markAllAlertsRead()
  })

  ipcMain.handle(IPC.CLEAR_DATABASE, () => {
    db.clearAllData()
  })

  ipcMain.handle(IPC.EXPORT_REPORT_JSON, async () => {
    const win = getWindow()
    const report = reportService.generate()
    const { filePath, canceled } = await dialog.showSaveDialog(win!, {
      title: 'Export Security Report (JSON)',
      defaultPath: `beacon-report-${Date.now()}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (canceled || !filePath) return null
    writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf-8')
    return filePath
  })

  ipcMain.handle(IPC.EXPORT_REPORT_PDF, async () => {
    const win = getWindow()
    const { filePath, canceled } = await dialog.showSaveDialog(win!, {
      title: 'Export Security Report (PDF)',
      defaultPath: `beacon-report-${Date.now()}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (canceled || !filePath) return null
    await reportService.exportPdf(filePath)
    return filePath
  })

  ipcMain.handle(IPC.EXPORT_DATA, async () => {
    const win = getWindow()
    const data = db.exportAllData()
    const { filePath, canceled } = await dialog.showSaveDialog(win!, {
      title: 'Export Beacon Data',
      defaultPath: `beacon-data-${Date.now()}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (canceled || !filePath) return null
    writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
    return filePath
  })

  ipcMain.handle(IPC.PAUSE_MONITORING, () => {
    orchestrator.pause()
  })

  ipcMain.handle(IPC.RESUME_MONITORING, () => {
    orchestrator.resume()
  })

  ipcMain.handle(IPC.GET_MONITORING_STATUS, () => ({
    active: orchestrator.isRunning(),
    paused: orchestrator.isPaused()
  }))

  ipcMain.handle(IPC.SCAN_STARTUP, async () => {
    await orchestrator.scanStartup()
    return db.getStartupItems()
  })

  logger.info('IPC handlers registered')
}
