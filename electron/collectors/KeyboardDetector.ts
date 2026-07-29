import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { isSystemPath, nowIso, runPowerShell } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

/**
 * Detects possible keyboard monitoring behavior.
 * DO NOT record keystrokes. DO NOT store keys.
 * Only observes suspicious hook / listener indicators via process module heuristics.
 */
export class KeyboardDetector {
  private alerted = new Set<string>()
  private lastScan = 0

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  async collect(): Promise<void> {
    // Expensive PowerShell scan — throttle to every ~30s
    if (Date.now() - this.lastScan < 30_000) return
    this.lastScan = Date.now()

    try {
      const suspects = await this.findHookSuspects()
      for (const s of suspects) {
        if (this.alerted.has(s.name)) continue
        if (isSystemPath(s.path)) continue

        this.alerted.add(s.name)
        this.db.incrementDetection(s.name, 'keyboard_hook')

        const weight = this.riskEngine.getWeights().keyboardHook
        const event = this.riskEngine.createEventFromDetection({
          category: 'KEYBOARD',
          title: `Application ${s.name} registered global keyboard monitoring behavior`,
          description:
            `${s.name} shows indicators consistent with keyboard hook / input monitoring APIs. ` +
            `No keystrokes were recorded.`,
          processName: s.name,
          processPath: s.path,
          riskContribution: weight,
          metadata: {
            indicator: s.indicator,
            note: 'Keystrokes are never captured or stored by Beacon',
            detectedAt: nowIso()
          }
        })
        this.alertService.notifyFromEvent(event)
      }

      // Also heuristic: unsigned processes with "keylog", "hook", "input" in name
      const processes = await si.processes()
      for (const p of processes.list ?? []) {
        const name = (p.name || '').toLowerCase()
        if (/keylog|keyhook|inputhook|keyspy/.test(name) && !this.alerted.has(p.name)) {
          this.alerted.add(p.name)
          const weight = this.riskEngine.getWeights().keyboardHook
          const event = this.riskEngine.createEventFromDetection({
            category: 'KEYBOARD',
            title: `Application ${p.name} registered global keyboard monitoring behavior`,
            description: `Process name pattern suggests keyboard monitoring capability. No keystrokes were recorded.`,
            processName: p.name,
            processPath: p.path || null,
            riskContribution: weight,
            metadata: { indicator: 'name_heuristic', detectedAt: nowIso() }
          })
          this.alertService.notifyFromEvent(event)
        }
      }

      if (this.alerted.size > 100) this.alerted.clear()
    } catch (err) {
      logger.error('KeyboardDetector failed', { err })
    }
  }

  private async findHookSuspects(): Promise<Array<{ name: string; path: string | null; indicator: string }>> {
    // Look for processes that loaded uncommon hook-related modules (heuristic, observe-only)
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      $results = @()
      $targets = Get-Process | Where-Object { $_.Path -and $_.Path -notmatch '\\\\Windows\\\\' } | Select-Object -First 40
      foreach ($p in $targets) {
        try {
          $mods = $p.Modules | Select-Object -ExpandProperty ModuleName -ErrorAction SilentlyContinue
          if ($mods -match 'rawinput|interception|sharphook|globalhook') {
            $results += ($p.ProcessName + '.exe|' + $p.Path + '|module_hook')
          }
        } catch {}
      }
      $results -join "\`n"
    `
    const out = await runPowerShell(script, 12000)
    if (!out) return []
    return out
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, path, indicator] = line.split('|')
        return { name, path: path || null, indicator: indicator || 'module_hook' }
      })
  }
}
