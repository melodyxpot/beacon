import { useEffect, useState } from 'react'
import type { AppSettings, Severity, RiskWeights } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/types'
import { useBeaconStore } from '../store/useBeaconStore'
import { LoadingBlock } from '../components/ui/Primitives'
import { cn } from '../lib/utils'

export function SettingsPage(): JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const refreshDashboard = useBeaconStore((s) => s.refreshDashboard)

  useEffect(() => {
    void window.beacon.getSettings().then(setSettings)
  }, [])

  const update = async (partial: Partial<AppSettings>): Promise<void> => {
    setSaving(true)
    try {
      const next = await window.beacon.updateSettings(partial)
      setSettings(next)
      setMessage('Settings saved')
      await refreshDashboard()
    } finally {
      setSaving(false)
      window.setTimeout(() => setMessage(null), 2000)
    }
  }

  const updateWeight = async (key: keyof RiskWeights, value: number): Promise<void> => {
    if (!settings) return
    await update({
      riskWeights: { ...settings.riskWeights, [key]: value }
    })
  }

  const clearDb = async (): Promise<void> => {
    if (!confirm('Clear all local Beacon data? This cannot be undone.')) return
    await window.beacon.clearDatabase()
    setMessage('Database cleared')
    await refreshDashboard()
  }

  const exportData = async (): Promise<void> => {
    const path = await window.beacon.exportData()
    setMessage(path ? `Exported to ${path}` : 'Export cancelled')
  }

  const toggleMonitoring = async (): Promise<void> => {
    if (!settings) return
    if (settings.monitoringPaused) {
      await window.beacon.resumeMonitoring()
    } else {
      await window.beacon.pauseMonitoring()
    }
    const next = await window.beacon.getSettings()
    setSettings(next)
    await refreshDashboard()
  }

  if (!settings) return <LoadingBlock />

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle mt-1">Configure monitoring, alerts, and privacy</p>
      </div>

      {message && (
        <div className="rounded-lg border border-beacon-accent/30 bg-beacon-accent/10 px-4 py-2 text-sm text-beacon-accent">
          {message}
          {saving ? '…' : ''}
        </div>
      )}

      <Section title="General">
        <Toggle
          label="Start with Windows"
          checked={settings.startWithWindows}
          onChange={(v) => void update({ startWithWindows: v })}
        />
        <Toggle
          label="Minimize to tray"
          checked={settings.minimizeToTray}
          onChange={(v) => void update({ minimizeToTray: v })}
        />
        <div className="flex items-center justify-between py-2">
          <div>
            <div className="text-sm font-medium">Theme</div>
            <div className="text-xs text-beacon-muted">Dark cybersecurity theme</div>
          </div>
          <span className="rounded-md border border-beacon-border px-3 py-1 text-xs text-beacon-muted">
            Dark
          </span>
        </div>
        <div className="flex items-center justify-between py-2">
          <div>
            <div className="text-sm font-medium">Monitoring</div>
            <div className="text-xs text-beacon-muted">
              {settings.monitoringPaused ? 'Currently paused' : 'Currently active'}
            </div>
          </div>
          <button
            onClick={() => void toggleMonitoring()}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold',
              settings.monitoringPaused
                ? 'bg-beacon-accent/15 text-beacon-accent'
                : 'bg-beacon-warn/15 text-beacon-warn'
            )}
          >
            {settings.monitoringPaused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </Section>

      <Section title="Monitoring">
        <Toggle
          label="Process monitoring"
          checked={settings.enableProcessMonitoring}
          onChange={(v) => void update({ enableProcessMonitoring: v })}
        />
        <Toggle
          label="Screenshot detection"
          checked={settings.enableScreenshotDetection}
          onChange={(v) => void update({ enableScreenshotDetection: v })}
        />
        <Toggle
          label="Clipboard monitoring"
          description="Detects access frequency only — never stores contents"
          checked={settings.enableClipboardMonitoring}
          onChange={(v) => void update({ enableClipboardMonitoring: v })}
        />
        <Toggle
          label="Keyboard monitoring detection"
          description="Detects hook behavior only — never records keys"
          checked={settings.enableKeyboardDetection}
          onChange={(v) => void update({ enableKeyboardDetection: v })}
        />
        <Toggle
          label="Network analysis"
          checked={settings.enableNetworkAnalysis}
          onChange={(v) => void update({ enableNetworkAnalysis: v })}
        />
        <Toggle
          label="Browser monitoring"
          description="Never collects passwords, cookies, or private data"
          checked={settings.enableBrowserMonitoring}
          onChange={(v) => void update({ enableBrowserMonitoring: v })}
        />
        <Toggle
          label="Startup analysis"
          checked={settings.enableStartupAnalysis}
          onChange={(v) => void update({ enableStartupAnalysis: v })}
        />
      </Section>

      <Section title="Alerts">
        <div className="flex items-center justify-between py-2">
          <div>
            <div className="text-sm font-medium">Minimum alert level</div>
            <div className="text-xs text-beacon-muted">Lower severity events stay in timeline only</div>
          </div>
          <select
            value={settings.alertMinLevel}
            onChange={(e) => void update({ alertMinLevel: e.target.value as Severity })}
            className="rounded-lg border border-beacon-border bg-beacon-bg px-3 py-1.5 text-sm"
          >
            {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as Severity[]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <Toggle
          label="Desktop notifications"
          checked={settings.notificationsEnabled}
          onChange={(v) => void update({ notificationsEnabled: v })}
        />
        <Toggle
          label="Notification sound"
          checked={settings.soundEnabled}
          onChange={(v) => void update({ soundEnabled: v })}
        />
      </Section>

      <Section title="Risk weights">
        {(
          [
            ['screenshotCapture', 'Screenshot capture'],
            ['keyboardHook', 'Keyboard hook'],
            ['unsignedExecutable', 'Unsigned executable'],
            ['suspiciousNetwork', 'Suspicious network'],
            ['clipboardAccess', 'Clipboard access'],
            ['browserDataAccess', 'Browser data access'],
            ['suspiciousStartup', 'Suspicious startup'],
            ['highCpuUnknown', 'High CPU unknown']
          ] as Array<[keyof RiskWeights, string]>
        ).map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-4 py-2">
            <span className="text-sm">{label}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={settings.riskWeights[key] ?? DEFAULT_SETTINGS.riskWeights[key]}
              onChange={(e) => void updateWeight(key, Number(e.target.value))}
              className="w-20 rounded-lg border border-beacon-border bg-beacon-bg px-2 py-1 font-mono text-sm"
            />
          </div>
        ))}
      </Section>

      <Section title="Privacy">
        <p className="mb-3 text-sm text-beacon-muted">
          All Beacon data stays local on this device. Nothing is uploaded.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => void exportData()}
            className="rounded-lg border border-beacon-border bg-beacon-panel px-4 py-2 text-sm hover:border-beacon-accent/40"
          >
            Export data
          </button>
          <button
            onClick={() => void clearDb()}
            className="rounded-lg border border-beacon-danger/40 bg-beacon-danger/10 px-4 py-2 text-sm text-beacon-danger hover:bg-beacon-danger/20"
          >
            Clear database
          </button>
        </div>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section className="glass-panel p-5">
      <h2 className="mb-3 font-display text-base font-semibold">{title}</h2>
      <div className="divide-y divide-beacon-border/40">{children}</div>
    </section>
  )
}

function Toggle({
  label,
  description,
  checked,
  onChange
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description && <div className="text-xs text-beacon-muted">{description}</div>}
      </div>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition',
          checked ? 'bg-beacon-accent' : 'bg-beacon-border'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white transition',
            checked ? 'left-[22px]' : 'left-0.5'
          )}
        />
      </button>
    </div>
  )
}
