import { useState } from 'react'
import { FileJson, FileText, CheckCircle2 } from 'lucide-react'

export function ReportsPage(): JSX.Element {
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const exportJson = async (): Promise<void> => {
    setBusy(true)
    setStatus(null)
    try {
      const path = await window.beacon.exportReportJson()
      setStatus(path ? `Saved JSON report to ${path}` : 'Export cancelled')
    } catch {
      setStatus('Failed to export JSON report')
    } finally {
      setBusy(false)
    }
  }

  const exportPdf = async (): Promise<void> => {
    setBusy(true)
    setStatus(null)
    try {
      const path = await window.beacon.exportReportPdf()
      setStatus(path ? `Saved PDF report to ${path}` : 'Export cancelled')
    } catch {
      setStatus('Failed to export PDF report')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Security Reports</h1>
        <p className="page-subtitle mt-1">
          Export risk score, suspicious processes, timeline, network activity, and recommendations
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <button
          disabled={busy}
          onClick={() => void exportJson()}
          className="glass-panel group flex flex-col items-start gap-4 p-6 text-left transition hover:border-beacon-accent/40 disabled:opacity-50"
        >
          <div className="rounded-lg bg-beacon-accent/10 p-3 text-beacon-accent">
            <FileJson className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold">Export JSON</h3>
            <p className="mt-1 text-sm text-beacon-muted">
              Machine-readable security report for archival or further analysis
            </p>
          </div>
        </button>

        <button
          disabled={busy}
          onClick={() => void exportPdf()}
          className="glass-panel group flex flex-col items-start gap-4 p-6 text-left transition hover:border-beacon-accent/40 disabled:opacity-50"
        >
          <div className="rounded-lg bg-beacon-info/10 p-3 text-beacon-info">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold">Export PDF</h3>
            <p className="mt-1 text-sm text-beacon-muted">
              Printable summary with score, findings, and recommendations
            </p>
          </div>
        </button>
      </div>

      {status && (
        <div className="flex items-center gap-2 rounded-lg border border-beacon-accent/30 bg-beacon-accent/10 px-4 py-3 text-sm text-beacon-accent">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {status}
        </div>
      )}

      <div className="glass-panel p-5 text-sm text-beacon-muted">
        <h3 className="mb-2 font-display text-base font-semibold text-beacon-text">Report contents</h3>
        <ul className="list-inside list-disc space-y-1">
          <li>Overall security score and risk level</li>
          <li>Suspicious processes with publisher / signature status</li>
          <li>Event timeline</li>
          <li>Network activity summary</li>
          <li>Startup persistence findings</li>
          <li>Actionable recommendations</li>
        </ul>
      </div>
    </div>
  )
}
