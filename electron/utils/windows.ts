import { execFile } from 'child_process'
import { promisify } from 'util'
import { createHash } from 'crypto'
import { readFileSync, existsSync, statSync } from 'fs'

const execFileAsync = promisify(execFile)

export async function runPowerShell(script: string, timeoutMs = 15000): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024 }
    )
    return stdout.trim()
  } catch {
    return ''
  }
}

export function hashFile(filePath: string): string | null {
  try {
    if (!filePath || !existsSync(filePath)) return null
    if (statSync(filePath).size > 40 * 1024 * 1024) return null
    const data = readFileSync(filePath)
    return createHash('sha256').update(data).digest('hex')
  } catch {
    return null
  }
}

export async function getFilePublisher(filePath: string): Promise<{
  publisher: string | null
  signed: boolean
}> {
  if (!filePath || !existsSync(filePath)) {
    return { publisher: null, signed: false }
  }
  const escaped = filePath.replace(/'/g, "''")
  const script = `
    $ErrorActionPreference = 'SilentlyContinue'
    $sig = Get-AuthenticodeSignature -FilePath '${escaped}'
    if ($sig -and $sig.SignerCertificate) {
      $name = $sig.SignerCertificate.Subject -replace '^CN=','' -replace ',.*$',''
      Write-Output ("SIGNED|" + $name)
    } else {
      Write-Output "UNSIGNED|"
    }
  `
  const out = await runPowerShell(script, 8000)
  if (out.startsWith('SIGNED|')) {
    return { publisher: out.slice(7) || null, signed: true }
  }
  return { publisher: null, signed: false }
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

/** System / trusted path heuristics */
export function isSystemPath(path: string | null | undefined): boolean {
  if (!path) return false
  const p = path.toLowerCase()
  return (
    p.includes('\\windows\\system32') ||
    p.includes('\\windows\\syswow64') ||
    p.includes('\\program files\\windows') ||
    p.startsWith('c:\\windows\\')
  )
}

export const KNOWN_BROWSER_PROCESSES = [
  'chrome.exe',
  'msedge.exe',
  'firefox.exe',
  'brave.exe',
  'opera.exe',
  'vivaldi.exe'
]

export const SCREENSHOT_RELATED_PROCESSES = [
  'snippingtool.exe',
  'screenclippinghost.exe',
  'screenshot.exe',
  'greenshot.exe',
  'sharex.exe',
  'lightshot.exe',
  'gyazogif.exe',
  'puush.exe'
]
