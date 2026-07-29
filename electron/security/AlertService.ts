import { BrowserWindow, Notification } from 'electron'
import type { DatabaseService } from '../database/DatabaseService'
import { Logger } from '../utils/logger'
import { IPC, type AlertRecord, type SecurityEvent, type Severity } from '../../shared/types'

const logger = Logger.getInstance()

const SEVERITY_RANK: Record<Severity, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4
}

export class AlertService {
  constructor(
    private db: DatabaseService,
    private getWindow: () => BrowserWindow | null
  ) {}

  notifyFromEvent(event: SecurityEvent): AlertRecord | null {
    const settings = this.db.getSettings()
    if (SEVERITY_RANK[event.severity] < SEVERITY_RANK[settings.alertMinLevel]) {
      return null
    }

    const alert = this.db.insertAlert({
      eventId: event.id,
      severity: event.severity,
      title: event.title,
      message: event.description,
      timestamp: event.timestamp
    })

    const win = this.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC.ON_ALERT, alert)
      win.webContents.send(IPC.ON_EVENT, event)
    }

    if (settings.notificationsEnabled && Notification.isSupported()) {
      try {
        const n = new Notification({
          title: `Beacon · ${event.severity}`,
          body: event.title,
          silent: !settings.soundEnabled
        })
        n.on('click', () => {
          const w = this.getWindow()
          if (w) {
            w.show()
            w.focus()
          }
        })
        n.show()
      } catch (err) {
        logger.warn('Notification failed', { err })
      }
    }

    return alert
  }
}
