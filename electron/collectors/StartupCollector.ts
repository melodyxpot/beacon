import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import { getFilePublisher, nowIso, runPowerShell } from '../utils/windows'
import { Logger } from '../utils/logger'
import type { StartupItem } from '../../shared/types'

const logger = Logger.getInstance()

export class StartupCollector {
  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine
  ) {}

  async scan(): Promise<StartupItem[]> {
    const settings = this.db.getSettings()
    if (!settings.enableStartupAnalysis) {
      return this.db.getStartupItems()
    }

    try {
      const items: Array<Omit<StartupItem, 'id'>> = []
      const scannedAt = nowIso()

      items.push(...(await this.fromRegistry(scannedAt)))
      items.push(...(await this.fromStartupFolder(scannedAt)))
      items.push(...(await this.fromScheduledTasks(scannedAt)))
      items.push(...(await this.fromServices(scannedAt)))

      // Deduplicate by name+path
      const seen = new Set<string>()
      const unique = items.filter((i) => {
        const key = `${i.name}|${i.path}|${i.location}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })

      return this.db.replaceStartupItems(unique)
    } catch (err) {
      logger.error('StartupCollector failed', { err })
      return this.db.getStartupItems()
    }
  }

  private async fromRegistry(scannedAt: string): Promise<Array<Omit<StartupItem, 'id'>>> {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      $keys = @(
        'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
        'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
        'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce',
        'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'
      )
      foreach ($k in $keys) {
        if (Test-Path $k) {
          Get-ItemProperty $k | ForEach-Object {
            $_.PSObject.Properties | Where-Object {
              $_.Name -notmatch '^PS' -and $_.Value -is [string]
            } | ForEach-Object {
              Write-Output ($_.Name + '|' + $_.Value + '|' + $k)
            }
          }
        }
      }
    `
    const out = await runPowerShell(script, 10000)
    const results: Array<Omit<StartupItem, 'id'>> = []
    for (const line of out.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [name, value, location] = line.split('|')
      const path = this.extractPath(value || '')
      const sig = path ? await getFilePublisher(path) : { publisher: null, signed: false }
      const riskScore = this.riskEngine.evaluateStartupRisk({
        signed: sig.signed,
        path,
        location: location || 'registry'
      })
      results.push({
        name: name || 'Unknown',
        path,
        location: location || 'registry',
        type: 'registry',
        publisher: sig.publisher,
        signed: sig.signed,
        riskScore,
        enabled: true,
        details: value || null,
        scannedAt
      })
    }
    return results
  }

  private async fromStartupFolder(scannedAt: string): Promise<Array<Omit<StartupItem, 'id'>>> {
    const dirs = [
      join(homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'),
      join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
    ]
    const results: Array<Omit<StartupItem, 'id'>> = []
    for (const dir of dirs) {
      if (!existsSync(dir)) continue
      try {
        for (const file of readdirSync(dir)) {
          const full = join(dir, file)
          const sig = await getFilePublisher(full)
          const riskScore = this.riskEngine.evaluateStartupRisk({
            signed: sig.signed,
            path: full,
            location: dir
          })
          results.push({
            name: file,
            path: full,
            location: dir,
            type: 'startup_folder',
            publisher: sig.publisher,
            signed: sig.signed,
            riskScore,
            enabled: true,
            details: null,
            scannedAt
          })
        }
      } catch {
        /* ignore */
      }
    }
    return results
  }

  private async fromScheduledTasks(scannedAt: string): Promise<Array<Omit<StartupItem, 'id'>>> {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' } | Select-Object -First 40 | ForEach-Object {
        $a = $_.Actions | Select-Object -First 1
        $exe = $a.Execute
        Write-Output ($_.TaskName + '|' + $exe + '|' + $_.TaskPath)
      }
    `
    const out = await runPowerShell(script, 15000)
    const results: Array<Omit<StartupItem, 'id'>> = []
    for (const line of out.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [name, exe, location] = line.split('|')
      const path = this.extractPath(exe || '')
      const sig = path ? await getFilePublisher(path) : { publisher: null, signed: false }
      const riskScore = this.riskEngine.evaluateStartupRisk({
        signed: sig.signed,
        path,
        location: location || 'task'
      })
      results.push({
        name: name || 'Task',
        path,
        location: location || 'Scheduled Tasks',
        type: 'scheduled_task',
        publisher: sig.publisher,
        signed: sig.signed,
        riskScore,
        enabled: true,
        details: exe || null,
        scannedAt
      })
    }
    return results
  }

  private async fromServices(scannedAt: string): Promise<Array<Omit<StartupItem, 'id'>>> {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      Get-CimInstance Win32_Service | Where-Object { $_.StartMode -eq 'Auto' } | Select-Object -First 50 | ForEach-Object {
        Write-Output ($_.Name + '|' + $_.PathName + '|' + $_.DisplayName)
      }
    `
    const out = await runPowerShell(script, 15000)
    const results: Array<Omit<StartupItem, 'id'>> = []
    for (const line of out.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [name, pathName, display] = line.split('|')
      const path = this.extractPath(pathName || '')
      const sig = path ? await getFilePublisher(path) : { publisher: null, signed: false }
      const riskScore = this.riskEngine.evaluateStartupRisk({
        signed: sig.signed,
        path,
        location: 'services'
      })
      results.push({
        name: display || name || 'Service',
        path,
        location: 'Windows Services',
        type: 'service',
        publisher: sig.publisher,
        signed: sig.signed,
        riskScore,
        enabled: true,
        details: name || null,
        scannedAt
      })
    }
    return results
  }

  private extractPath(value: string): string | null {
    if (!value) return null
    const quoted = value.match(/"([^"]+\.exe)"/i)
    if (quoted) return quoted[1]
    const unquoted = value.match(/([A-Za-z]:\\[^\s"]+\.exe)/i)
    if (unquoted) return unquoted[1]
    if (existsSync(value)) return value
    return value.length < 260 ? value : null
  }
}
