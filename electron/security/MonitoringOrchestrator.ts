import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from './RiskEngine'
import type { AlertService } from './AlertService'
import { ProcessCollector } from '../collectors/ProcessCollector'
import { NetworkCollector } from '../collectors/NetworkCollector'
import { ScreenshotDetector } from '../collectors/ScreenshotDetector'
import { ClipboardDetector } from '../collectors/ClipboardDetector'
import { KeyboardDetector } from '../collectors/KeyboardDetector'
import { BrowserDetector } from '../collectors/BrowserDetector'
import { StartupCollector } from '../collectors/StartupCollector'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

export class MonitoringOrchestrator {
  private timer: NodeJS.Timeout | null = null
  private startupTimer: NodeJS.Timeout | null = null
  private paused = false
  private running = false
  private tickInProgress = false

  private processCollector: ProcessCollector
  private networkCollector: NetworkCollector
  private screenshotDetector: ScreenshotDetector
  private clipboardDetector: ClipboardDetector
  private keyboardDetector: KeyboardDetector
  private browserDetector: BrowserDetector
  private startupCollector: StartupCollector

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {
    this.processCollector = new ProcessCollector(db, riskEngine, alertService)
    this.networkCollector = new NetworkCollector(db, riskEngine, alertService)
    this.screenshotDetector = new ScreenshotDetector(db, riskEngine, alertService)
    this.clipboardDetector = new ClipboardDetector(db, riskEngine, alertService)
    this.keyboardDetector = new KeyboardDetector(db, riskEngine, alertService)
    this.browserDetector = new BrowserDetector(db, riskEngine, alertService)
    this.startupCollector = new StartupCollector(db, riskEngine)
  }

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    this.paused = false
    this.db.updateSettings({ monitoringPaused: false })
    logger.info('Monitoring started')

    await this.tick()
    const interval = this.db.getSettings().pollIntervalMs || 5000
    this.timer = setInterval(() => void this.tick(), interval)

    // Startup scan less frequently
    await this.startupCollector.scan()
    this.startupTimer = setInterval(() => void this.startupCollector.scan(), 10 * 60_000)
  }

  stop(): void {
    this.running = false
    if (this.timer) clearInterval(this.timer)
    if (this.startupTimer) clearInterval(this.startupTimer)
    this.timer = null
    this.startupTimer = null
    this.screenshotDetector.dispose()
    this.clipboardDetector.dispose()
    logger.info('Monitoring stopped')
  }

  pause(): void {
    this.paused = true
    this.db.updateSettings({ monitoringPaused: true })
    logger.info('Monitoring paused')
  }

  resume(): void {
    this.paused = false
    this.db.updateSettings({ monitoringPaused: false })
    if (!this.running) void this.start()
    logger.info('Monitoring resumed')
  }

  isPaused(): boolean {
    return this.paused
  }

  isRunning(): boolean {
    return this.running && !this.paused
  }

  async scanStartup(): Promise<void> {
    await this.startupCollector.scan()
  }

  private async tick(): Promise<void> {
    if (this.paused || this.tickInProgress) return
    this.tickInProgress = true
    const settings = this.db.getSettings()

    try {
      if (settings.enableProcessMonitoring) {
        await this.processCollector.collect()
      }
      if (settings.enableNetworkAnalysis) {
        await this.networkCollector.collect()
      }
      if (settings.enableScreenshotDetection) {
        await this.screenshotDetector.collect()
      }
      if (settings.enableClipboardMonitoring) {
        await this.clipboardDetector.collect()
      }
      if (settings.enableKeyboardDetection) {
        await this.keyboardDetector.collect()
      }
      if (settings.enableBrowserMonitoring) {
        await this.browserDetector.collect()
      }

      this.riskEngine.recordScoreIfChanged()
    } catch (err) {
      logger.error('Monitoring tick failed', { err })
    } finally {
      this.tickInProgress = false
    }
  }
}
