import si from 'systeminformation'
import type { DatabaseService } from '../database/DatabaseService'
import type { RiskEngine } from '../security/RiskEngine'
import type { AlertService } from '../security/AlertService'
import { isSystemPath } from '../utils/windows'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

export class NetworkCollector {
  private alertedKeys = new Set<string>()

  constructor(
    private db: DatabaseService,
    private riskEngine: RiskEngine,
    private alertService: AlertService
  ) {}

  async collect(): Promise<void> {
    try {
      const connections = await si.networkConnections()
      const processes = await si.processes()
      const procByPid = new Map(
        (processes.list ?? []).map((p) => [p.pid, p])
      )

      const established = (connections ?? []).filter(
        (c) =>
          c.state === 'ESTABLISHED' &&
          c.peeraddress &&
          c.peeraddress !== '0.0.0.0' &&
          c.peeraddress !== '::' &&
          c.peeraddress !== '*' &&
          !c.peeraddress.startsWith('127.') &&
          c.peeraddress !== '::1'
      )

      // Aggregate by process+dest+port
      const seen = new Map<
        string,
        {
          processName: string
          processPath: string | null
          pid: number | null
          destination: string
          port: number
          protocol: string
        }
      >()

      for (const c of established.slice(0, 150)) {
        const proc = c.pid ? procByPid.get(c.pid) : undefined
        const processName = proc?.name || `pid-${c.pid || 'unknown'}`
        const destination = c.peeraddress
        const port = Number(c.peerport) || 0
        const key = `${processName}|${destination}|${port}`
        if (!seen.has(key)) {
          seen.set(key, {
            processName,
            processPath: proc?.path || null,
            pid: c.pid || null,
            destination,
            port,
            protocol: (c.protocol || 'tcp').toUpperCase()
          })
        }
      }

      for (const item of seen.values()) {
        const path = item.processPath
        const signed = Boolean(path && isSystemPath(path))
        const riskScore = this.riskEngine.evaluateNetworkRisk({
          processSigned: signed,
          processName: item.processName,
          port: item.port,
          destination: item.destination,
          isSystem: isSystemPath(path)
        })

        this.db.upsertNetwork({
          processName: item.processName,
          processPath: path,
          pid: item.pid,
          destination: item.destination,
          port: item.port,
          protocol: item.protocol,
          bytesSent: 0,
          bytesReceived: 0,
          riskScore
        })

        const alertKey = `${item.processName}|${item.destination}|${item.port}`
        if (riskScore >= 30 && !this.alertedKeys.has(alertKey) && !isSystemPath(path)) {
          this.alertedKeys.add(alertKey)
          const event = this.riskEngine.createEventFromDetection({
            category: 'NETWORK',
            title: `Suspicious network activity: ${item.processName}`,
            description: `${item.processName} connected to ${item.destination}:${item.port}`,
            processName: item.processName,
            processPath: path,
            riskContribution: this.riskEngine.getWeights().suspiciousNetwork,
            metadata: {
              destination: item.destination,
              port: item.port,
              protocol: item.protocol
            }
          })
          this.alertService.notifyFromEvent(event)
        }
      }

      if (this.alertedKeys.size > 200) this.alertedKeys.clear()
    } catch (err) {
      logger.error('NetworkCollector failed', { err })
    }
  }
}
