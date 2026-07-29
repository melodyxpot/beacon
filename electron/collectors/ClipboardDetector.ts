import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { nowIso, runPowerShell } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

/**
 * Detects frequent clipboard access patterns.
 * NEVER reads or stores clipboard contents — only sequence-number changes
 * correlated with the foreground process name.
 */
export class ClipboardDetector {
  private lastSequence = -1
  private accessLog: Array<{ processName: string; at: number }> = []
  private lastAlertKey = ''

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  async collect(): Promise<void> {
    try {
      const seq = await this.getClipboardSequence()
      if (seq < 0) return

      if (this.lastSequence >= 0 && seq !== this.lastSequence) {
        const fg = await this.getForegroundProcess()
        const processName = fg?.name || 'unknown.exe'
        this.accessLog.push({ processName, at: Date.now() })

        const windowMs = 10 * 60_000
        const cutoff = Date.now() - windowMs
        this.accessLog = this.accessLog.filter((a) => a.at >= cutoff)

        const count = this.accessLog.filter((a) => a.processName === processName).length
        this.db.incrementDetection(processName, 'clipboard')

        if (count >= 20) {
          const alertKey = `${processName}:${Math.floor(Date.now() / windowMs)}`
          if (alertKey !== this.lastAlertKey) {
            this.lastAlertKey = alertKey
            const weight = this.riskEngine.getWeights().clipboardAccess
            const event = this.riskEngine.createEventFromDetection({
              category: 'CLIPBOARD',
              title: `Application ${processName} accessed clipboard frequently`,
              description: `${processName} accessed clipboard ${count} times in 10 minutes`,
              processName,
              processPath: fg?.path || null,
              riskContribution: weight,
              metadata: {
                accessCount: count,
                windowMinutes: 10,
                note: 'Clipboard contents were not stored',
                detectedAt: nowIso()
              }
            })
            this.alertService.notifyFromEvent(event)
          }
        }
      }

      this.lastSequence = seq
    } catch (err) {
      logger.error('ClipboardDetector failed', { err })
    }
  }

  private async getClipboardSequence(): Promise<number> {
    const out = await runPowerShell(
      `try { ` +
        `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class BeaconCF { [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber(); }' -ErrorAction SilentlyContinue; ` +
        `[BeaconCF]::GetClipboardSequenceNumber() ` +
        `} catch { -1 }`,
      5000
    )
    const n = parseInt(out, 10)
    return Number.isFinite(n) ? n : -1
  }

  private async getForegroundProcess(): Promise<{ name: string; path: string | null } | null> {
    const out = await runPowerShell(
      `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class BeaconFG { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid); }' -ErrorAction SilentlyContinue; ` +
        `$hwnd = [BeaconFG]::GetForegroundWindow(); $pid = 0; [BeaconFG]::GetWindowThreadProcessId($hwnd, [ref]$pid) | Out-Null; ` +
        `$p = Get-Process -Id $pid -ErrorAction SilentlyContinue; ` +
        `if ($p) { Write-Output ($p.ProcessName + '.exe|' + $p.Path) }`,
      5000
    )
    if (!out) {
      try {
        const procs = await si.processes()
        const top = (procs.list ?? []).sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))[0]
        if (top) return { name: top.name, path: top.path || null }
      } catch {
        /* ignore */
      }
      return null
    }
    const [name, path] = out.split('|')
    return { name: name || 'unknown.exe', path: path || null }
  }

  dispose(): void {
    this.accessLog = []
  }
}
