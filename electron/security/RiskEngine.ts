import type { DatabaseService } from '../database/DatabaseService'
import { clamp } from '../utils/windows'
import type {
  DashboardSummary,
  RiskLevel,
  Severity,
  RiskWeights,
  SecurityEvent
} from '../../shared/types'

export class RiskEngine {
  private lastRecordedScore = -1

  constructor(private db: DatabaseService) {}

  getRiskLevel(score?: number): RiskLevel {
    const s = score ?? this.getCurrentScore()
    // securityScore: 100 = safest; invert risk contribution
    const risk = 100 - s
    if (risk <= 30) return 'SAFE'
    if (risk <= 70) return 'WARNING'
    return 'HIGH_RISK'
  }

  /** Security score 0–100 where 100 is safest */
  getCurrentScore(): number {
    const contribution = this.db.getRecentRiskContribution(24)
    // Map cumulative contributions into a 0-100 risk, then invert to security score
    const risk = clamp(contribution, 0, 100)
    return clamp(100 - risk, 0, 100)
  }

  scoreToSeverity(riskContribution: number): Severity {
    if (riskContribution >= 40) return 'CRITICAL'
    if (riskContribution >= 25) return 'HIGH'
    if (riskContribution >= 15) return 'MEDIUM'
    return 'LOW'
  }

  getWeights(): RiskWeights {
    return this.db.getSettings().riskWeights
  }

  evaluateProcessRisk(opts: {
    signed: boolean
    path: string | null
    cpu: number
    name: string
  }): number {
    const weights = this.getWeights()
    let score = 0
    if (!opts.signed && opts.path && !this.isLikelySystem(opts.path)) {
      score += weights.unsignedExecutable
    }
    if (opts.cpu > 50 && !opts.signed) {
      score += weights.highCpuUnknown
    }
    // Temp / downloads path boost
    const p = (opts.path ?? '').toLowerCase()
    if (p.includes('\\temp\\') || p.includes('\\downloads\\') || p.includes('\\appdata\\local\\temp')) {
      score += 15
    }
    return clamp(score, 0, 100)
  }

  evaluateNetworkRisk(opts: {
    processSigned: boolean
    processName: string
    port: number
    destination: string
    isSystem: boolean
  }): number {
    const weights = this.getWeights()
    let score = 0
    if (!opts.processSigned && !opts.isSystem) {
      score += weights.suspiciousNetwork
    }
    // Unusual high ports from unknown apps
    if (!opts.processSigned && opts.port > 49152) {
      score += 10
    }
    // Raw IP destinations slightly elevated for unknown apps
    if (!opts.processSigned && /^\d+\.\d+\.\d+\.\d+$/.test(opts.destination)) {
      score += 10
    }
    return clamp(score, 0, 100)
  }

  evaluateStartupRisk(opts: { signed: boolean; path: string | null; location: string }): number {
    const weights = this.getWeights()
    let score = 0
    if (!opts.signed) score += weights.suspiciousStartup
    const p = (opts.path ?? '').toLowerCase()
    if (p.includes('\\temp\\') || p.includes('\\downloads\\')) score += 25
    if (opts.location.toLowerCase().includes('runonce')) score += 10
    return clamp(score, 0, 100)
  }

  recordScoreIfChanged(): void {
    const score = this.getCurrentScore()
    if (Math.abs(score - this.lastRecordedScore) >= 2 || this.lastRecordedScore < 0) {
      this.lastRecordedScore = score
      this.db.insertRiskHistory(score, this.getRiskLevel(score))
    }
  }

  getDashboardSummary(): DashboardSummary {
    const settings = this.db.getSettings()
    const score = this.getCurrentScore()
    return this.db.getDashboardSummary(score, this.getRiskLevel(score), !settings.monitoringPaused)
  }

  createEventFromDetection(opts: {
    category: SecurityEvent['category']
    title: string
    description: string
    processName: string | null
    processPath: string | null
    riskContribution: number
    metadata?: Record<string, unknown>
  }): SecurityEvent {
    const severity = this.scoreToSeverity(opts.riskContribution)
    return this.db.insertEvent({
      category: opts.category,
      severity,
      title: opts.title,
      description: opts.description,
      processName: opts.processName,
      processPath: opts.processPath,
      riskContribution: opts.riskContribution,
      metadata: opts.metadata ?? {},
      timestamp: new Date().toISOString()
    })
  }

  private isLikelySystem(path: string): boolean {
    const p = path.toLowerCase()
    return p.includes('\\windows\\') || p.includes('\\program files\\windows')
  }
}
