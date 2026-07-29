import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { getFilePublisher, hashFile, isSystemPath, nowIso } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

export class ProcessCollector {
  private knownPids = new Set<number>()
  private hashCache = new Map<string, string | null>()
  private sigCache = new Map<string, { publisher: string | null; signed: boolean }>()
  private scanCount = 0

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  async collect(): Promise<void> {
    try {
      const processes = await si.processes()
      const list = processes.list ?? []
      this.scanCount++

      const currentPids = new Set<number>()
      const parentMap = new Map<number, string>()
      for (const p of list) {
        parentMap.set(p.pid, p.name)
      }

      // Limit deep inspection per tick for performance
      const interesting = list
        .filter((p) => p.name && !p.name.toLowerCase().includes('system idle'))
        .sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))
        .slice(0, 80)

      for (const p of interesting) {
        currentPids.add(p.pid)
        const path = p.path || null
        const isNew = !this.knownPids.has(p.pid)

        let hash: string | null = null
        let publisher: string | null = null
        let signed = false

        if (path && (isNew || this.scanCount % 12 === 0)) {
          if (this.hashCache.has(path)) {
            hash = this.hashCache.get(path) ?? null
          } else if (isNew) {
            hash = hashFile(path)
            this.hashCache.set(path, hash)
          }

          if (this.sigCache.has(path)) {
            const sig = this.sigCache.get(path)!
            publisher = sig.publisher
            signed = sig.signed
          } else if (isNew || !isSystemPath(path)) {
            const sig = await getFilePublisher(path)
            publisher = sig.publisher
            signed = sig.signed
            this.sigCache.set(path, sig)
          } else {
            signed = true
            publisher = 'Microsoft Windows'
          }
        } else if (path && this.sigCache.has(path)) {
          const sig = this.sigCache.get(path)!
          publisher = sig.publisher
          signed = sig.signed
          hash = this.hashCache.get(path) ?? null
        }

        const riskScore = this.riskEngine.evaluateProcessRisk({
          signed,
          path,
          cpu: p.cpu ?? 0,
          name: p.name
        })

        this.db.upsertProcess({
          pid: p.pid,
          name: p.name,
          path,
          hash,
          publisher,
          signed,
          parentPid: p.parentPid || null,
          parentName: parentMap.get(p.parentPid) ?? null,
          cpu: Math.round((p.cpu ?? 0) * 10) / 10,
          memoryMb: Math.round(((p.memRss ?? 0) / 1024 / 1024) * 10) / 10,
          riskScore,
          details: null
        })

        if (isNew && riskScore >= 40) {
          const weights = this.riskEngine.getWeights()
          const event = this.riskEngine.createEventFromDetection({
            category: 'PROCESS',
            title: `Suspicious process started: ${p.name}`,
            description: signed
              ? `${p.name} launched with elevated risk indicators`
              : `Unknown unsigned executable detected: ${p.name}`,
            processName: p.name,
            processPath: path,
            riskContribution: Math.min(riskScore, weights.unsignedExecutable),
            metadata: {
              pid: p.pid,
              publisher,
              signed,
              parentPid: p.parentPid,
              detectedAt: nowIso()
            }
          })
          this.alertService.notifyFromEvent(event)
        }
      }

      this.knownPids = currentPids

      // Cap caches
      if (this.hashCache.size > 500) this.hashCache.clear()
      if (this.sigCache.size > 500) this.sigCache.clear()
    } catch (err) {
      logger.error('ProcessCollector failed', { err })
    }
  }
}
