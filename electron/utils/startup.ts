import { app } from 'electron'
import type { AppSettings } from '../../shared/types'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

export function applyLaunchAtStartup(settings: AppSettings): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.startWithWindows,
      path: process.execPath
    })
  } catch (err) {
    logger.warn('Failed to set login item', { err })
  }
}
