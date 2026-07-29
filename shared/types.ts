/** Shared types for Beacon main ↔ renderer communication */

export type RiskLevel = 'SAFE' | 'WARNING' | 'HIGH_RISK'
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type EventCategory =
  | 'PROCESS'
  | 'SCREENSHOT'
  | 'KEYBOARD'
  | 'CLIPBOARD'
  | 'BROWSER'
  | 'NETWORK'
  | 'STARTUP'
  | 'SYSTEM'

export interface ProcessRecord {
  id: string
  pid: number
  name: string
  path: string | null
  hash: string | null
  publisher: string | null
  signed: boolean
  parentPid: number | null
  parentName: string | null
  cpu: number
  memoryMb: number
  riskScore: number
  firstSeen: string
  lastSeen: string
  details: string | null
}

export interface SecurityEvent {
  id: string
  category: EventCategory
  severity: Severity
  title: string
  description: string
  processName: string | null
  processPath: string | null
  riskContribution: number
  metadata: Record<string, unknown>
  timestamp: string
  acknowledged: boolean
}

export interface NetworkActivity {
  id: string
  processName: string
  processPath: string | null
  pid: number | null
  destination: string
  port: number
  protocol: string
  frequency: number
  bytesSent: number
  bytesReceived: number
  riskScore: number
  firstSeen: string
  lastSeen: string
}

export interface AlertRecord {
  id: string
  eventId: string | null
  severity: Severity
  title: string
  message: string
  read: boolean
  timestamp: string
}

export interface StartupItem {
  id: string
  name: string
  path: string | null
  location: string
  type: 'registry' | 'startup_folder' | 'scheduled_task' | 'service'
  publisher: string | null
  signed: boolean
  riskScore: number
  enabled: boolean
  details: string | null
  scannedAt: string
}

export interface RiskHistoryPoint {
  id: string
  score: number
  level: RiskLevel
  timestamp: string
}

export interface RiskWeights {
  screenshotCapture: number
  keyboardHook: number
  unsignedExecutable: number
  suspiciousNetwork: number
  clipboardAccess: number
  browserDataAccess: number
  suspiciousStartup: number
  highCpuUnknown: number
}

export interface AppSettings {
  startWithWindows: boolean
  minimizeToTray: boolean
  theme: 'dark'
  enableScreenshotDetection: boolean
  enableClipboardMonitoring: boolean
  enableKeyboardDetection: boolean
  enableNetworkAnalysis: boolean
  enableBrowserMonitoring: boolean
  enableProcessMonitoring: boolean
  enableStartupAnalysis: boolean
  alertMinLevel: Severity
  notificationsEnabled: boolean
  soundEnabled: boolean
  monitoringPaused: boolean
  riskWeights: RiskWeights
  pollIntervalMs: number
}

export interface DashboardSummary {
  securityScore: number
  riskLevel: RiskLevel
  statusMessage: string
  eventCount: number
  suspiciousAppCount: number
  networkActivityCount: number
  unreadAlerts: number
  recentEvents: SecurityEvent[]
  recentAlerts: AlertRecord[]
  riskHistory: RiskHistoryPoint[]
  monitoringActive: boolean
}

export interface SecurityReport {
  generatedAt: string
  securityScore: number
  riskLevel: RiskLevel
  summary: string
  suspiciousProcesses: ProcessRecord[]
  timeline: SecurityEvent[]
  networkActivity: NetworkActivity[]
  startupItems: StartupItem[]
  recommendations: string[]
}

export const DEFAULT_RISK_WEIGHTS: RiskWeights = {
  screenshotCapture: 20,
  keyboardHook: 40,
  unsignedExecutable: 25,
  suspiciousNetwork: 30,
  clipboardAccess: 15,
  browserDataAccess: 25,
  suspiciousStartup: 20,
  highCpuUnknown: 10
}

export const DEFAULT_SETTINGS: AppSettings = {
  startWithWindows: false,
  minimizeToTray: true,
  theme: 'dark',
  enableScreenshotDetection: true,
  enableClipboardMonitoring: true,
  enableKeyboardDetection: true,
  enableNetworkAnalysis: true,
  enableBrowserMonitoring: true,
  enableProcessMonitoring: true,
  enableStartupAnalysis: true,
  alertMinLevel: 'MEDIUM',
  notificationsEnabled: true,
  soundEnabled: false,
  monitoringPaused: false,
  riskWeights: DEFAULT_RISK_WEIGHTS,
  pollIntervalMs: 5000
}

/** IPC channel names — keep in sync with preload */
export const IPC = {
  GET_DASHBOARD: 'beacon:get-dashboard',
  GET_PROCESSES: 'beacon:get-processes',
  GET_EVENTS: 'beacon:get-events',
  GET_NETWORK: 'beacon:get-network',
  GET_ALERTS: 'beacon:get-alerts',
  GET_STARTUP: 'beacon:get-startup',
  GET_SETTINGS: 'beacon:get-settings',
  UPDATE_SETTINGS: 'beacon:update-settings',
  ACK_EVENT: 'beacon:ack-event',
  MARK_ALERT_READ: 'beacon:mark-alert-read',
  MARK_ALL_ALERTS_READ: 'beacon:mark-all-alerts-read',
  CLEAR_DATABASE: 'beacon:clear-database',
  EXPORT_REPORT_JSON: 'beacon:export-report-json',
  EXPORT_REPORT_PDF: 'beacon:export-report-pdf',
  EXPORT_DATA: 'beacon:export-data',
  PAUSE_MONITORING: 'beacon:pause-monitoring',
  RESUME_MONITORING: 'beacon:resume-monitoring',
  GET_MONITORING_STATUS: 'beacon:get-monitoring-status',
  SCAN_STARTUP: 'beacon:scan-startup',
  ON_EVENT: 'beacon:on-event',
  ON_ALERT: 'beacon:on-alert',
  ON_SCORE_UPDATE: 'beacon:on-score-update',
  ON_STATUS: 'beacon:on-status'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]

export interface ProcessQuery {
  search?: string
  sortBy?: 'riskScore' | 'name' | 'cpu' | 'memoryMb' | 'lastSeen'
  sortDir?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export interface EventQuery {
  category?: EventCategory
  severity?: Severity
  search?: string
  limit?: number
  offset?: number
}
