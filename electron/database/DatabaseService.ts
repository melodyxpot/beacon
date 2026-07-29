import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { v4 as uuidv4 } from 'uuid'
import { Config } from '../utils/config'
import { Logger } from '../utils/logger'
import { nowIso } from '../utils/windows'
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ProcessRecord,
  type ProcessQuery,
  type SecurityEvent,
  type EventQuery,
  type NetworkActivity,
  type AlertRecord,
  type StartupItem,
  type RiskHistoryPoint,
  type RiskLevel,
  type DashboardSummary
} from '../../shared/types'

const logger = Logger.getInstance()

export class DatabaseService {
  private db!: SqlJsDatabase
  private persistTimer: NodeJS.Timeout | null = null
  private dirty = false

  async initialize(): Promise<void> {
    const wasmPath = join(
      app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'node_modules', 'sql.js', 'dist'),
      app.isPackaged ? 'sql-wasm.wasm' : 'sql-wasm.wasm'
    )

    // Prefer packaged / node_modules wasm; fall back to sql.js default locate
    const locateFile = (file: string): string => {
      const candidate = join(
        app.isPackaged
          ? process.resourcesPath
          : join(app.getAppPath(), 'node_modules', 'sql.js', 'dist'),
        file
      )
      if (existsSync(candidate)) return candidate
      return join(__dirname, '../../node_modules/sql.js/dist', file)
    }

    void wasmPath
    const SQL = await initSqlJs({ locateFile })
    const dbPath = Config.getDbPath()

    if (existsSync(dbPath)) {
      const fileBuffer = readFileSync(dbPath)
      this.db = new SQL.Database(fileBuffer)
    } else {
      this.db = new SQL.Database()
    }

    this.runMigrations()
    this.ensureDefaultSettings()
    this.schedulePersist()
    this.persist()
    logger.info('Database initialized', { path: dbPath, engine: 'sql.js' })
  }

  private schedulePersist(): void {
    this.persistTimer = setInterval(() => {
      if (this.dirty) this.persist()
    }, 2000)
  }

  private markDirty(): void {
    this.dirty = true
  }

  private persist(): void {
    try {
      const data = this.db.export()
      writeFileSync(Config.getDbPath(), Buffer.from(data))
      this.dirty = false
    } catch (err) {
      logger.error('Failed to persist database', { err })
    }
  }

  private runMigrations(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `)

    const migrationsDir = Config.getMigrationsPath()
    if (!existsSync(migrationsDir)) {
      logger.warn('Migrations directory not found', { migrationsDir })
      this.applyInlineSchema()
      return
    }

    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()

    const applied = new Set(
      this.all<{ name: string }>('SELECT name FROM schema_migrations').map((r) => r.name)
    )

    for (const file of files) {
      if (applied.has(file)) continue
      const sql = readFileSync(join(migrationsDir, file), 'utf-8')
      this.db.exec(sql)
      this.run('INSERT INTO schema_migrations (name) VALUES (?)', [file])
      logger.info('Applied migration', { file })
    }
    this.markDirty()
  }

  private applyInlineSchema(): void {
    const migrationFile = '001_initial.sql'
    const existing = this.get<{ n: number }>(
      'SELECT 1 as n FROM schema_migrations WHERE name = ?',
      [migrationFile]
    )
    if (existing) return

    const fallbackPath = join(__dirname, '../../../database/migrations/001_initial.sql')
    if (existsSync(fallbackPath)) {
      const sql = readFileSync(fallbackPath, 'utf-8')
      this.db.exec(sql)
      this.run('INSERT INTO schema_migrations (name) VALUES (?)', [migrationFile])
      this.markDirty()
    }
  }

  private ensureDefaultSettings(): void {
    const row = this.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', ['app'])
    if (!row) {
      this.run('INSERT INTO settings (key, value) VALUES (?, ?)', [
        'app',
        JSON.stringify(DEFAULT_SETTINGS)
      ])
      this.markDirty()
    }
  }

  close(): void {
    if (this.persistTimer) clearInterval(this.persistTimer)
    this.persist()
    try {
      this.db?.close()
    } catch {
      /* ignore */
    }
  }

  private run(sql: string, params: unknown[] = []): void {
    this.db.run(sql, params as never[])
    this.markDirty()
  }

  private get<T extends object>(sql: string, params: unknown[] = []): T | undefined {
    const stmt = this.db.prepare(sql)
    stmt.bind(params as never[])
    if (stmt.step()) {
      const row = stmt.getAsObject() as T
      stmt.free()
      return row
    }
    stmt.free()
    return undefined
  }

  private all<T extends object>(sql: string, params: unknown[] = []): T[] {
    const stmt = this.db.prepare(sql)
    stmt.bind(params as never[])
    const rows: T[] = []
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T)
    }
    stmt.free()
    return rows
  }

  // ── Settings ──────────────────────────────────────────

  getSettings(): AppSettings {
    const row = this.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', ['app'])
    if (!row) return { ...DEFAULT_SETTINGS }
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings()
    const next: AppSettings = {
      ...current,
      ...partial,
      riskWeights: {
        ...current.riskWeights,
        ...(partial.riskWeights ?? {})
      }
    }
    this.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ['app', JSON.stringify(next)]
    )
    return next
  }

  // ── Processes ─────────────────────────────────────────

  upsertProcess(
    proc: Omit<ProcessRecord, 'id' | 'firstSeen'> & { id?: string; firstSeen?: string }
  ): ProcessRecord {
    const existing = proc.path
      ? this.get<Record<string, unknown>>(
          'SELECT * FROM processes WHERE path = ? AND name = ?',
          [proc.path, proc.name]
        )
      : this.get<Record<string, unknown>>(
          'SELECT * FROM processes WHERE name = ? AND pid = ?',
          [proc.name, proc.pid]
        )

    const now = nowIso()
    if (existing) {
      this.run(
        `UPDATE processes SET pid=?, hash=?, publisher=?, signed=?, parent_pid=?, parent_name=?,
         cpu=?, memory_mb=?, risk_score=?, last_seen=?, details=? WHERE id=?`,
        [
          proc.pid,
          proc.hash,
          proc.publisher,
          proc.signed ? 1 : 0,
          proc.parentPid,
          proc.parentName,
          proc.cpu,
          proc.memoryMb,
          proc.riskScore,
          now,
          proc.details,
          existing.id
        ]
      )
      return this.mapProcess(
        this.get<Record<string, unknown>>('SELECT * FROM processes WHERE id = ?', [
          existing.id as string
        ])!
      )
    }

    const id = proc.id ?? uuidv4()
    const firstSeen = proc.firstSeen ?? now
    this.run(
      `INSERT INTO processes (id, pid, name, path, hash, publisher, signed, parent_pid, parent_name,
       cpu, memory_mb, risk_score, first_seen, last_seen, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        proc.pid,
        proc.name,
        proc.path,
        proc.hash,
        proc.publisher,
        proc.signed ? 1 : 0,
        proc.parentPid,
        proc.parentName,
        proc.cpu,
        proc.memoryMb,
        proc.riskScore,
        firstSeen,
        now,
        proc.details
      ]
    )
    return this.getProcessById(id)!
  }

  getProcessById(id: string): ProcessRecord | null {
    const row = this.get<Record<string, unknown>>('SELECT * FROM processes WHERE id = ?', [id])
    return row ? this.mapProcess(row) : null
  }

  getProcesses(query: ProcessQuery = {}): ProcessRecord[] {
    const { search, sortBy = 'riskScore', sortDir = 'desc', limit = 200, offset = 0 } = query
    const allowed = new Set(['riskScore', 'name', 'cpu', 'memoryMb', 'lastSeen'])
    const colMap: Record<string, string> = {
      riskScore: 'risk_score',
      name: 'name',
      cpu: 'cpu',
      memoryMb: 'memory_mb',
      lastSeen: 'last_seen'
    }
    const sortCol = allowed.has(sortBy) ? colMap[sortBy] : 'risk_score'
    const dir = sortDir === 'asc' ? 'ASC' : 'DESC'

    let sql = 'SELECT * FROM processes'
    const params: unknown[] = []
    if (search) {
      sql += ' WHERE name LIKE ? OR path LIKE ? OR publisher LIKE ?'
      const s = `%${search}%`
      params.push(s, s, s)
    }
    sql += ` ORDER BY ${sortCol} ${dir} LIMIT ? OFFSET ?`
    params.push(limit, offset)

    return this.all<Record<string, unknown>>(sql, params).map((r) => this.mapProcess(r))
  }

  getSuspiciousProcessCount(): number {
    const row = this.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM processes WHERE risk_score >= 40'
    )
    return row?.c ?? 0
  }

  // ── Events ────────────────────────────────────────────

  insertEvent(event: Omit<SecurityEvent, 'id' | 'acknowledged'> & { id?: string }): SecurityEvent {
    const id = event.id ?? uuidv4()
    this.run(
      `INSERT INTO events (id, category, severity, title, description, process_name, process_path,
       risk_contribution, metadata, timestamp, acknowledged)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        id,
        event.category,
        event.severity,
        event.title,
        event.description,
        event.processName,
        event.processPath,
        event.riskContribution,
        JSON.stringify(event.metadata ?? {}),
        event.timestamp
      ]
    )
    return this.getEventById(id)!
  }

  getEventById(id: string): SecurityEvent | null {
    const row = this.get<Record<string, unknown>>('SELECT * FROM events WHERE id = ?', [id])
    return row ? this.mapEvent(row) : null
  }

  getEvents(query: EventQuery = {}): SecurityEvent[] {
    const { category, severity, search, limit = 100, offset = 0 } = query
    const clauses: string[] = []
    const params: unknown[] = []

    if (category) {
      clauses.push('category = ?')
      params.push(category)
    }
    if (severity) {
      clauses.push('severity = ?')
      params.push(severity)
    }
    if (search) {
      clauses.push('(title LIKE ? OR description LIKE ? OR process_name LIKE ?)')
      const s = `%${search}%`
      params.push(s, s, s)
    }

    let sql = 'SELECT * FROM events'
    if (clauses.length) sql += ' WHERE ' + clauses.join(' AND ')
    sql += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?'
    params.push(limit, offset)

    return this.all<Record<string, unknown>>(sql, params).map((r) => this.mapEvent(r))
  }

  getEventCount(): number {
    return this.get<{ c: number }>('SELECT COUNT(*) as c FROM events')?.c ?? 0
  }

  acknowledgeEvent(id: string): void {
    this.run('UPDATE events SET acknowledged = 1 WHERE id = ?', [id])
  }

  getRecentRiskContribution(hours = 24): number {
    const since = new Date(Date.now() - hours * 3600_000).toISOString()
    return (
      this.get<{ s: number }>(
        'SELECT COALESCE(SUM(risk_contribution), 0) as s FROM events WHERE timestamp >= ?',
        [since]
      )?.s ?? 0
    )
  }

  // ── Network ───────────────────────────────────────────

  upsertNetwork(
    activity: Omit<NetworkActivity, 'id' | 'firstSeen' | 'frequency'> & {
      id?: string
      firstSeen?: string
      frequency?: number
    }
  ): NetworkActivity {
    const existing = this.get<Record<string, unknown>>(
      'SELECT * FROM network_activity WHERE process_name = ? AND destination = ? AND port = ?',
      [activity.processName, activity.destination, activity.port]
    )

    const now = nowIso()
    if (existing) {
      this.run(
        `UPDATE network_activity SET frequency = frequency + 1, bytes_sent = ?, bytes_received = ?,
         risk_score = ?, last_seen = ?, process_path = ?, pid = ? WHERE id = ?`,
        [
          activity.bytesSent,
          activity.bytesReceived,
          activity.riskScore,
          now,
          activity.processPath,
          activity.pid,
          existing.id
        ]
      )
      return this.mapNetwork(
        this.get<Record<string, unknown>>('SELECT * FROM network_activity WHERE id = ?', [
          existing.id as string
        ])!
      )
    }

    const id = activity.id ?? uuidv4()
    this.run(
      `INSERT INTO network_activity (id, process_name, process_path, pid, destination, port, protocol,
       frequency, bytes_sent, bytes_received, risk_score, first_seen, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        activity.processName,
        activity.processPath,
        activity.pid,
        activity.destination,
        activity.port,
        activity.protocol,
        activity.frequency ?? 1,
        activity.bytesSent,
        activity.bytesReceived,
        activity.riskScore,
        activity.firstSeen ?? now,
        now
      ]
    )
    return this.mapNetwork(
      this.get<Record<string, unknown>>('SELECT * FROM network_activity WHERE id = ?', [id])!
    )
  }

  getNetworkActivity(limit = 200): NetworkActivity[] {
    return this.all<Record<string, unknown>>(
      'SELECT * FROM network_activity ORDER BY risk_score DESC, last_seen DESC LIMIT ?',
      [limit]
    ).map((r) => this.mapNetwork(r))
  }

  getNetworkCount(): number {
    return this.get<{ c: number }>('SELECT COUNT(*) as c FROM network_activity')?.c ?? 0
  }

  // ── Alerts ────────────────────────────────────────────

  insertAlert(alert: Omit<AlertRecord, 'id' | 'read'> & { id?: string }): AlertRecord {
    const id = alert.id ?? uuidv4()
    this.run(
      `INSERT INTO alerts (id, event_id, severity, title, message, read, timestamp)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [id, alert.eventId, alert.severity, alert.title, alert.message, alert.timestamp]
    )
    return this.mapAlert(
      this.get<Record<string, unknown>>('SELECT * FROM alerts WHERE id = ?', [id])!
    )
  }

  getAlerts(limit = 100): AlertRecord[] {
    return this.all<Record<string, unknown>>(
      'SELECT * FROM alerts ORDER BY timestamp DESC LIMIT ?',
      [limit]
    ).map((r) => this.mapAlert(r))
  }

  getUnreadAlertCount(): number {
    return this.get<{ c: number }>('SELECT COUNT(*) as c FROM alerts WHERE read = 0')?.c ?? 0
  }

  markAlertRead(id: string): void {
    this.run('UPDATE alerts SET read = 1 WHERE id = ?', [id])
  }

  markAllAlertsRead(): void {
    this.run('UPDATE alerts SET read = 1')
  }

  // ── Startup ───────────────────────────────────────────

  replaceStartupItems(items: Omit<StartupItem, 'id'>[]): StartupItem[] {
    this.run('DELETE FROM startup_items')
    for (const item of items) {
      this.run(
        `INSERT INTO startup_items (id, name, path, location, type, publisher, signed, risk_score, enabled, details, scanned_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          item.name,
          item.path,
          item.location,
          item.type,
          item.publisher,
          item.signed ? 1 : 0,
          item.riskScore,
          item.enabled ? 1 : 0,
          item.details,
          item.scannedAt
        ]
      )
    }
    return this.getStartupItems()
  }

  getStartupItems(): StartupItem[] {
    return this.all<Record<string, unknown>>(
      'SELECT * FROM startup_items ORDER BY risk_score DESC, name ASC'
    ).map((r) => this.mapStartup(r))
  }

  // ── Risk history ──────────────────────────────────────

  insertRiskHistory(score: number, level: RiskLevel): void {
    this.run('INSERT INTO risk_history (id, score, level, timestamp) VALUES (?, ?, ?, ?)', [
      uuidv4(),
      score,
      level,
      nowIso()
    ])
    this.run(`
      DELETE FROM risk_history WHERE id NOT IN (
        SELECT id FROM risk_history ORDER BY timestamp DESC LIMIT 500
      )
    `)
  }

  getRiskHistory(limit = 48): RiskHistoryPoint[] {
    return this.all<Record<string, unknown>>(
      'SELECT * FROM risk_history ORDER BY timestamp DESC LIMIT ?',
      [limit]
    )
      .map((r) => ({
        id: r.id as string,
        score: r.score as number,
        level: r.level as RiskLevel,
        timestamp: r.timestamp as string
      }))
      .reverse()
  }

  // ── Detection counters ────────────────────────────────

  incrementDetection(processName: string, detectionType: string): number {
    const now = nowIso()
    const existing = this.get<Record<string, unknown>>(
      'SELECT * FROM detection_counters WHERE process_name = ? AND detection_type = ?',
      [processName, detectionType]
    )

    if (existing) {
      const windowStart = new Date(existing.window_start as string).getTime()
      const hourAgo = Date.now() - 3600_000
      if (windowStart < hourAgo) {
        this.run(
          'UPDATE detection_counters SET count = 1, window_start = ?, last_seen = ? WHERE id = ?',
          [now, now, existing.id]
        )
        return 1
      }
      this.run('UPDATE detection_counters SET count = count + 1, last_seen = ? WHERE id = ?', [
        now,
        existing.id
      ])
      return (existing.count as number) + 1
    }

    this.run(
      `INSERT INTO detection_counters (id, process_name, detection_type, count, window_start, last_seen)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [uuidv4(), processName, detectionType, now, now]
    )
    return 1
  }

  getDetectionCount(processName: string, detectionType: string): number {
    return (
      this.get<{ count: number }>(
        'SELECT count FROM detection_counters WHERE process_name = ? AND detection_type = ?',
        [processName, detectionType]
      )?.count ?? 0
    )
  }

  // ── Clear / export ────────────────────────────────────

  clearAllData(): void {
    this.db.exec(`
      DELETE FROM alerts;
      DELETE FROM events;
      DELETE FROM network_activity;
      DELETE FROM processes;
      DELETE FROM risk_history;
      DELETE FROM startup_items;
      DELETE FROM detection_counters;
    `)
    this.markDirty()
    this.persist()
    logger.info('Database cleared')
  }

  exportAllData(): Record<string, unknown> {
    return {
      exportedAt: nowIso(),
      settings: this.getSettings(),
      processes: this.getProcesses({ limit: 10000 }),
      events: this.getEvents({ limit: 10000 }),
      network: this.getNetworkActivity(10000),
      alerts: this.getAlerts(10000),
      startup: this.getStartupItems(),
      riskHistory: this.getRiskHistory(500)
    }
  }

  getDashboardSummary(
    securityScore: number,
    riskLevel: RiskLevel,
    monitoringActive: boolean
  ): DashboardSummary {
    const messages: Record<RiskLevel, string> = {
      SAFE: 'No dangerous activity detected',
      WARNING: 'Some suspicious behaviors require attention',
      HIGH_RISK: 'Elevated risk — review recent alerts'
    }

    return {
      securityScore,
      riskLevel,
      statusMessage: messages[riskLevel],
      eventCount: this.getEventCount(),
      suspiciousAppCount: this.getSuspiciousProcessCount(),
      networkActivityCount: this.getNetworkCount(),
      unreadAlerts: this.getUnreadAlertCount(),
      recentEvents: this.getEvents({ limit: 8 }),
      recentAlerts: this.getAlerts(5),
      riskHistory: this.getRiskHistory(24),
      monitoringActive
    }
  }

  // ── Mappers ───────────────────────────────────────────

  private mapProcess(r: Record<string, unknown>): ProcessRecord {
    return {
      id: r.id as string,
      pid: r.pid as number,
      name: r.name as string,
      path: (r.path as string) ?? null,
      hash: (r.hash as string) ?? null,
      publisher: (r.publisher as string) ?? null,
      signed: Boolean(r.signed),
      parentPid: (r.parent_pid as number) ?? null,
      parentName: (r.parent_name as string) ?? null,
      cpu: r.cpu as number,
      memoryMb: r.memory_mb as number,
      riskScore: r.risk_score as number,
      firstSeen: r.first_seen as string,
      lastSeen: r.last_seen as string,
      details: (r.details as string) ?? null
    }
  }

  private mapEvent(r: Record<string, unknown>): SecurityEvent {
    let metadata: Record<string, unknown> = {}
    try {
      metadata = JSON.parse((r.metadata as string) || '{}')
    } catch {
      metadata = {}
    }
    return {
      id: r.id as string,
      category: r.category as SecurityEvent['category'],
      severity: r.severity as SecurityEvent['severity'],
      title: r.title as string,
      description: r.description as string,
      processName: (r.process_name as string) ?? null,
      processPath: (r.process_path as string) ?? null,
      riskContribution: r.risk_contribution as number,
      metadata,
      timestamp: r.timestamp as string,
      acknowledged: Boolean(r.acknowledged)
    }
  }

  private mapNetwork(r: Record<string, unknown>): NetworkActivity {
    return {
      id: r.id as string,
      processName: r.process_name as string,
      processPath: (r.process_path as string) ?? null,
      pid: (r.pid as number) ?? null,
      destination: r.destination as string,
      port: r.port as number,
      protocol: r.protocol as string,
      frequency: r.frequency as number,
      bytesSent: r.bytes_sent as number,
      bytesReceived: r.bytes_received as number,
      riskScore: r.risk_score as number,
      firstSeen: r.first_seen as string,
      lastSeen: r.last_seen as string
    }
  }

  private mapAlert(r: Record<string, unknown>): AlertRecord {
    return {
      id: r.id as string,
      eventId: (r.event_id as string) ?? null,
      severity: r.severity as AlertRecord['severity'],
      title: r.title as string,
      message: r.message as string,
      read: Boolean(r.read),
      timestamp: r.timestamp as string
    }
  }

  private mapStartup(r: Record<string, unknown>): StartupItem {
    return {
      id: r.id as string,
      name: r.name as string,
      path: (r.path as string) ?? null,
      location: r.location as string,
      type: r.type as StartupItem['type'],
      publisher: (r.publisher as string) ?? null,
      signed: Boolean(r.signed),
      riskScore: r.risk_score as number,
      enabled: Boolean(r.enabled),
      details: (r.details as string) ?? null,
      scannedAt: r.scanned_at as string
    }
  }
}
