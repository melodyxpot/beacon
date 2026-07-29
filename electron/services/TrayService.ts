import { Tray, Menu, nativeImage, BrowserWindow, app } from 'electron'
import { join } from 'path'
import type { RiskLevel } from '../../shared/types'
import { Logger } from '../utils/logger'

const logger = Logger.getInstance()

export interface TrayDeps {
  getWindow: () => BrowserWindow | null
  getScore: () => number
  pause: () => void
  resume: () => void
  isPaused: () => boolean
  quit: () => void
}

export class TrayService {
  private tray: Tray | null = null

  constructor(private deps: TrayDeps) {}

  create(): void {
    try {
      const icon = this.createIcon()
      this.tray = new Tray(icon)
      this.tray.setToolTip('Beacon — Security Monitor')
      this.updateMenu()
      this.tray.on('double-click', () => this.showWindow())
      logger.info('System tray ready')
    } catch (err) {
      logger.warn('Tray creation failed', { err })
    }
  }

  updateStatus(score: number, level: RiskLevel): void {
    if (!this.tray) return
    this.tray.setToolTip(`Beacon — ${level.replace('_', ' ')} · Score ${score}/100`)
    this.updateMenu()
  }

  private updateMenu(): void {
    if (!this.tray) return
    const paused = this.deps.isPaused()
    const score = this.deps.getScore()

    const menu = Menu.buildFromTemplate([
      {
        label: `Beacon · ${score}/100`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: 'Open Dashboard',
        click: () => this.showWindow()
      },
      {
        label: paused ? 'Resume Monitoring' : 'Pause Monitoring',
        click: () => {
          if (paused) this.deps.resume()
          else this.deps.pause()
          this.updateMenu()
        }
      },
      { type: 'separator' },
      {
        label: 'Exit Beacon',
        click: () => this.deps.quit()
      }
    ])
    this.tray.setContextMenu(menu)
  }

  private showWindow(): void {
    const win = this.deps.getWindow()
    if (win) {
      win.show()
      win.focus()
    }
  }

  private createIcon(): Electron.NativeImage {
    // 16x16 teal circle PNG as template — generated programmatically
    const size = 16
    // Minimal valid ICO-like PNG buffer via Electron empty + overlay is hard;
    // use a data-URL PNG.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAhElEQVQ4T2NkYGD4z0ABYBzVMKoBBgYG' +
        'hv///zMwMDAwghhMDIyMjP8ZGRn/MzAw/P///z+I9Z+BgYGRkREsx8DAwMTExAhWzMjIyMTExAjC/xkY' +
        'GBiYGBgYGRkZ/zMwMPxnYGBgZGRk/M/AwPA/A4wP0wADAwMjIyMjiA1SwwA1gIGBgQEAye0QCfnuY+gA' +
        'AAAASUVORK5CYII=',
      'base64'
    )

    let image = nativeImage.createFromBuffer(png)
    if (image.isEmpty()) {
      // Fallback: create empty and use app icon path if present
      const iconPath = join(app.getAppPath(), 'resources', 'icon.png')
      image = nativeImage.createFromPath(iconPath)
    }
    if (image.isEmpty()) {
      image = nativeImage.createEmpty()
    }
    return image.resize({ width: size, height: size })
  }
}
