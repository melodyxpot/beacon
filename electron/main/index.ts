import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { DatabaseService } from '../database/DatabaseService'
import { Logger } from '../utils/logger'
import { Config } from '../utils/config'
import { MonitoringOrchestrator } from '../security/MonitoringOrchestrator'
import { RiskEngine } from '../security/RiskEngine'
import { AlertService } from '../security/AlertService'
import { TrayService } from '../services/TrayService'
import { ReportService } from '../services/ReportService'
import { registerIpcHandlers } from '../ipc/handlers'
import { applyLaunchAtStartup } from '../utils/startup'

const logger = Logger.getInstance()

let mainWindow: BrowserWindow | null = null
let trayService: TrayService | null = null
let orchestrator: MonitoringOrchestrator | null = null
let db: DatabaseService | null = null

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#070b12',
    title: 'Beacon',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  win.on('ready-to-show', () => {
    win.show()
    logger.info('Main window ready')
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  win.on('close', (e) => {
    const settings = db?.getSettings()
    if (settings?.minimizeToTray && !(app as Electron.App & { isQuitting?: boolean }).isQuitting) {
      e.preventDefault()
      win.hide()
    }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

async function bootstrap(): Promise<void> {
  const gotLock = app.requestSingleInstanceLock()
  if (!gotLock) {
    app.quit()
    return
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  await app.whenReady()

  Config.init()
  logger.info('Beacon starting', { version: app.getVersion() })

  db = new DatabaseService()
  await db.initialize()

  const riskEngine = new RiskEngine(db)
  const alertService = new AlertService(db, () => mainWindow)

  orchestrator = new MonitoringOrchestrator(db, riskEngine, alertService)
  const reportService = new ReportService(db, riskEngine)

  mainWindow = createWindow()

  trayService = new TrayService({
    getWindow: () => mainWindow,
    getScore: () => riskEngine.getCurrentScore(),
    pause: () => orchestrator?.pause(),
    resume: () => orchestrator?.resume(),
    isPaused: () => orchestrator?.isPaused() ?? false,
    quit: () => {
      ;(app as Electron.App & { isQuitting?: boolean }).isQuitting = true
      app.quit()
    }
  })
  trayService.create()

  registerIpcHandlers({
    db,
    riskEngine,
    alertService,
    orchestrator,
    reportService,
    getWindow: () => mainWindow
  })

  applyLaunchAtStartup(db.getSettings())

  if (!db.getSettings().monitoringPaused) {
    await orchestrator.start()
  }

  setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const summary = riskEngine.getDashboardSummary()
      mainWindow.webContents.send('beacon:on-score-update', {
        score: summary.securityScore,
        level: summary.riskLevel
      })
    }
    trayService?.updateStatus(riskEngine.getCurrentScore(), riskEngine.getRiskLevel())
  }, 3000)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow()
    } else {
      mainWindow?.show()
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    const settings = db?.getSettings()
    if (!settings?.minimizeToTray) {
      app.quit()
    }
  }
})

app.on('before-quit', () => {
  ;(app as Electron.App & { isQuitting?: boolean }).isQuitting = true
  orchestrator?.stop()
  db?.close()
})

bootstrap().catch((err) => {
  logger.error('Fatal bootstrap error', { err })
  app.quit()
})
