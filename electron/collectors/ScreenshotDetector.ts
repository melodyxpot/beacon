import { watch, existsSync, mkdirSync, type FSWatcher } from 'fs'
import { homedir } from 'os'
import { join, basename } from 'path'
import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { SCREENSHOT_RELATED_PROCESSES, nowIso } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

const IMAGE_EXT = /\.(png|jpg|jpeg|bmp|webp)$/i

/**
 * Observes screenshot-like activity via:
 * 1. Filesystem watchers on common capture folders
 * 2. Heuristic correlation with known capture / unusual processes
 * Never blocks or deletes anything.
 */
export class ScreenshotDetector {
  private watchers: FSWatcher[] = []
  private recentCaptures: Array<{ path: string; at: number }> = []
  private initialized = false
  private lastAlertAt = 0

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  private ensureWatchers(): void {
    if (this.initialized) return
    this.initialized = true

    const dirs = [
      join(homedir(), 'Pictures', 'Screenshots'),
      join(homedir(), 'OneDrive', 'Pictures', 'Screenshots'),
      join(homedir(), 'Desktop')
    ]

    for (const dir of dirs) {
      try {
        if (!existsSync(dir)) {
          // Don't create Desktop; create Screenshots if missing under Pictures
          if (dir.endsWith('Screenshots')) {
            try {
              mkdirSync(dir, { recursive: true })
            } catch {
              continue
            }
          } else continue
        }
        const watcher = watch(dir, { persistent: false }, (event, filename) => {
          if (!filename || !IMAGE_EXT.test(filename)) return
          const full = join(dir, filename.toString())
          this.recentCaptures.push({ path: full, at: Date.now() })
          // Keep 1 hour window
          const hourAgo = Date.now() - 3600_000
          this.recentCaptures = this.recentCaptures.filter((c) => c.at >= hourAgo)
        })
        this.watchers.push(watcher)
      } catch (err) {
        logger.debug('Screenshot watcher skip', { dir, err })
      }
    }
  }

  async collect(): Promise<void> {
    this.ensureWatchers()

    try {
      const processes = await si.processes()
      const captureProcs = (processes.list ?? []).filter((p) =>
        SCREENSHOT_RELATED_PROCESSES.includes((p.name || '').toLowerCase())
      )

      const hourCount = this.recentCaptures.length

      // Correlate: if many images created AND unusual processes running
      if (hourCount >= 10) {
        const suspect =
          captureProcs[0] ||
          (processes.list ?? [])
            .filter((p) => {
              const path = (p.path || '').toLowerCase()
              return (
                path.includes('\\temp\\') ||
                path.includes('\\downloads\\') ||
                /screen|capture|grab|shot/i.test(p.name || '')
              )
            })
            .sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))[0]

        const processName = suspect?.name || 'unknown.exe'
        const count = this.db.incrementDetection(processName, 'screenshot')

        if (count >= 5 && Date.now() - this.lastAlertAt > 5 * 60_000) {
          this.lastAlertAt = Date.now()
          const weight = this.riskEngine.getWeights().screenshotCapture
          const event = this.riskEngine.createEventFromDetection({
            category: 'SCREENSHOT',
            title: `Application ${processName} captured screen repeatedly`,
            description: `${processName} correlated with ${hourCount} image captures/hour`,
            processName,
            processPath: suspect?.path || null,
            riskContribution: weight,
            metadata: {
              frequency: `${hourCount} captures/hour`,
              risk: weight,
              detectedAt: nowIso(),
              sampleFiles: this.recentCaptures.slice(-5).map((c) => basename(c.path))
            }
          })
          this.alertService.notifyFromEvent(event)
        }
      }

      // Also flag known capture tools when active alongside rapid file creation
      for (const p of captureProcs) {
        if (hourCount >= 3) {
          this.db.incrementDetection(p.name, 'screenshot_tool')
        }
      }
    } catch (err) {
      logger.error('ScreenshotDetector failed', { err })
    }
  }

  dispose(): void {
    for (const w of this.watchers) {
      try {
        w.close()
      } catch {
        /* ignore */
      }
    }
    this.watchers = []
    this.initialized = false
  }
}
