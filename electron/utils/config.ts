import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'

export class Config {
  private static dataDir: string
  private static dbPath: string
  private static logDir: string

  static init(): void {
    this.dataDir = join(app.getPath('userData'), 'beacon-data')
    this.dbPath = join(this.dataDir, 'beacon.db')
    this.logDir = join(this.dataDir, 'logs')

    if (!existsSync(this.dataDir)) mkdirSync(this.dataDir, { recursive: true })
    if (!existsSync(this.logDir)) mkdirSync(this.logDir, { recursive: true })
  }

  static getDataDir(): string {
    return this.dataDir
  }

  static getDbPath(): string {
    return this.dbPath
  }

  static getLogDir(): string {
    return this.logDir
  }

  static getMigrationsPath(): string {
    if (app.isPackaged) {
      return join(process.resourcesPath, 'migrations')
    }
    return join(app.getAppPath(), 'database', 'migrations')
  }
}
