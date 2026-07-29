import { existsSync, statSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { KNOWN_BROWSER_PROCESSES, isSystemPath, nowIso } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

/**
 * Detects suspicious browser data / profile access.
 * Never collects passwords, cookies, or private browsing data.
 */
export class BrowserDetector {
  private lastMtimes = new Map<string, number>()
  private alerted = new Set<string>()
  private lastScan = 0

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  async collect(): Promise<void> {
    if (Date.now() - this.lastScan < 20_000) return
    this.lastScan = Date.now()

    try {
      const browserDbs = this.getBrowserDbPaths()
      const processes = await si.processes()
      const list = processes.list ?? []

      const browserPids = new Set(
        list
          .filter((p) => KNOWN_BROWSER_PROCESSES.includes((p.name || '').toLowerCase()))
          .map((p) => p.pid)
      )

      // Check if non-browser processes might be touching browser profile paths
      // via recently modified History DB while a non-browser process is active
      for (const dbPath of browserDbs) {
        if (!existsSync(dbPath)) continue
        let mtime = 0
        try {
          mtime = statSync(dbPath).mtimeMs
        } catch {
          continue
        }

        const prev = this.lastMtimes.get(dbPath)
        this.lastMtimes.set(dbPath, mtime)

        if (prev && mtime > prev) {
          // History DB changed — normal for browsers. Flag only if unknown process
          // with browser-related name patterns is running outside known browsers.
          const suspects = list.filter((p) => {
            const name = (p.name || '').toLowerCase()
            if (KNOWN_BROWSER_PROCESSES.includes(name)) return false
            if (isSystemPath(p.path)) return false
            return /history|password|steal|browser|cookie|profile/.test(name)
          })

          for (const s of suspects) {
            const key = `${s.name}:${dbPath}`
            if (this.alerted.has(key)) continue
            this.alerted.add(key)

            const weight = this.riskEngine.getWeights().browserDataAccess
            const event = this.riskEngine.createEventFromDetection({
              category: 'BROWSER',
              title: `Suspicious browser data access by ${s.name}`,
              description:
                `${s.name} may be accessing browser profile data. ` +
                `Beacon does not read passwords, cookies, or private browsing data.`,
              processName: s.name,
              processPath: s.path || null,
              riskContribution: weight,
              metadata: {
                browserDb: this.redactPath(dbPath),
                note: 'No browser secrets were collected',
                detectedAt: nowIso()
              }
            })
            this.alertService.notifyFromEvent(event)
          }
        }
      }

      // Extension folder anomaly: many newly appearing extension dirs would need FS watch;
      // surface a soft event when non-standard browsers have unsigned companion processes
      void browserPids

      if (this.alerted.size > 50) this.alerted.clear()
    } catch (err) {
      logger.error('BrowserDetector failed', { err })
    }
  }

  private getBrowserDbPaths(): string[] {
    const local = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    const roaming = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')

    return [
      join(local, 'Google', 'Chrome', 'User Data', 'Default', 'History'),
      join(local, 'Microsoft', 'Edge', 'User Data', 'Default', 'History'),
      join(local, 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'History'),
      join(roaming, 'Mozilla', 'Firefox', 'Profiles')
    ]
  }

  private redactPath(p: string): string {
    // Only store browser product label, not full user path
    if (p.includes('Chrome')) return 'Chrome/History'
    if (p.includes('Edge')) return 'Edge/History'
    if (p.includes('Brave')) return 'Brave/History'
    if (p.includes('Firefox')) return 'Firefox/Profiles'
    return 'browser-profile'
  }
}
