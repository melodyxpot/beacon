import { appendFileSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { Config } from './config'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export class Logger {
  private static instance: Logger
  private logFile: string | null = null

  private constructor() {}

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger()
    }
    return Logger.instance
  }

  private ensureFile(): void {
    if (this.logFile) return
    try {
      const dir = Config.getLogDir()
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      const date = new Date().toISOString().slice(0, 10)
      this.logFile = join(dir, `beacon-${date}.log`)
    } catch {
      this.logFile = null
    }
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    const ts = new Date().toISOString()
    const metaStr = meta ? ` ${JSON.stringify(meta, this.safeReplacer)}` : ''
    const line = `[${ts}] [${level.toUpperCase()}] ${message}${metaStr}`

    if (level === 'error') console.error(line)
    else if (level === 'warn') console.warn(line)
    else console.log(line)

    try {
      this.ensureFile()
      if (this.logFile) appendFileSync(this.logFile, line + '\n')
    } catch {
      // ignore file write failures
    }
  }

  private safeReplacer(_key: string, value: unknown): unknown {
    if (value instanceof Error) {
      return { message: value.message, stack: value.stack }
    }
    return value
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta)
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta)
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta)
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('error', message, meta)
  }
}
