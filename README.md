# Beacon

Personal endpoint visibility for Windows. Beacon helps you understand what applications are doing on your PC by detecting suspicious monitoring-like behaviors — without blocking, terminating, or interfering with any software.

**Beacon is not an antivirus.** It only observes, analyzes, logs, and alerts.

## Features

- Security overview dashboard with live score (0–100)
- Process intelligence (path, hash, publisher, parent, CPU/memory, risk)
- Screenshot / clipboard / keyboard-hook / browser-profile heuristics (observe-only)
- Outbound network activity view
- Startup & persistence analysis (registry, startup folder, tasks, services)
- Configurable risk engine
- Event timeline & subtle notification center
- JSON / PDF security reports
- System tray with pause / resume
- Local SQLite storage — data never leaves your device

## Stack

| Layer | Tech |
|-------|------|
| Desktop | Electron + TypeScript |
| UI | React, Tailwind CSS, Framer Motion, Recharts, Lucide |
| Data | SQLite via `sql.js` (WASM — no native compile) |
| Build | Vite (`electron-vite`), electron-builder |

## Architecture

```
Beacon/
├── electron/          # Main process
│   ├── main/          # App bootstrap, window
│   ├── preload/       # Secure contextBridge API
│   ├── collectors/    # Process, network, screenshot, clipboard, keyboard, browser, startup
│   ├── security/      # Risk engine, alerts, orchestrator
│   ├── database/      # SQLite service + migrations runner
│   ├── services/      # Tray, reports
│   ├── ipc/           # Typed IPC handlers
│   └── utils/         # Logger, config, Windows helpers
├── renderer/          # React dashboard
├── shared/            # Shared TypeScript types + IPC channels
└── database/
    └── migrations/    # SQL migrations
```

All detection modules are **observe-only**:
- No keystroke recording
- No clipboard content storage
- No password / cookie collection
- No process kill, block, or quarantine

## Development

### Requirements

- Node.js 20+
- [pnpm](https://pnpm.io/) 10+
- Windows 10/11

```bash
pnpm install
pnpm dev
```

> Beacon uses `sql.js` (WASM SQLite) so no Python / Visual Studio Build Tools are required for the database layer.

### Production installer (Windows setup)

Build a Windows **Setup** installer and a portable EXE:

```bash
pnpm install
pnpm dist:win
```

Artifacts are written to `release/`:

| File | Purpose |
|------|---------|
| `Beacon-Setup-1.0.0.exe` | NSIS installer (recommended) |
| `Beacon-Portable-1.0.0.exe` | Portable app (no install) |

Install with the setup file:

1. Run `release/Beacon-Setup-1.0.0.exe`
2. Choose install folder (optional)
3. Finish — desktop + Start Menu shortcuts are created
4. Launch **Beacon** from the shortcut or Start Menu

Uninstall via Windows **Settings → Apps** or the Start Menu uninstall entry.

> First packaging download may take a few minutes (electron-builder fetches NSIS tools).

## Privacy

- Settings, events, and telemetry stay in `%APPDATA%/beacon/beacon-data/`
- Export or clear data anytime from Settings → Privacy

## Risk scoring

| Score (risk) | Level |
|--------------|-------|
| 0–30 | SAFE |
| 31–70 | WARNING |
| 71–100 | HIGH RISK |

Weights (screenshot, keyboard hook, unsigned EXE, etc.) are configurable in Settings.

## License

MIT
