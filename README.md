<div align="center">

  ![SurBrowser Logo](docs/surbrowser-logo.png)

  # SurBrowser

  **Professional anti-detect browser manager** — Create and manage multiple browser profiles with unique fingerprints, proxy support, and a modern desktop app.

</div>

---

## Tech

[![Electron](https://img.shields.io/badge/Electron-28-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Zustand](https://img.shields.io/badge/Zustand-4-443C68?logo=zustand&logoColor=white)](https://github.com/pmndrs/zustand)

---

## Features

- **Multi-profile management** — Create, edit, and launch isolated browser profiles with custom names, tags, and folders.
- **Fingerprint control** — Per-profile settings for user agent, platform, screen size, timezone, language, WebRTC, canvas/WebGL/audio noise, fonts, and optional geo spoofing & mobile emulation.
- **Proxy support** — Attach HTTP, HTTPS, SOCKS4, or SOCKS5 proxies to any profile.
- **Dashboard & stats** — Overview of profiles, running instances, and quick actions.
- **Themes** — Dark, light, and cyberpunk UI themes.
- **Portable & installer** — Build as a single portable `.exe` or Windows installer (NSIS).

---

## Screenshots

| Dashboard & profile management |
| ----------------------------- |
| ![SurBrowser Dashboard](docs/surbrowser-dashboard.png) |

*Single-window dashboard with sidebar, profile cards, and quick actions.*

---

## Tech Stack

| Layer        | Stack                          |
| ------------ | ------------------------------ |
| Desktop      | Electron 28                    |
| UI           | React 18, TypeScript, Tailwind |
| Build        | Vite 5, electron-vite          |
| State        | Zustand                        |
| Icons & UX   | Lucide React, Framer Motion    |

---

## Prerequisites

- **Node.js** 18+  
- **npm** (or yarn/pnpm)  
- **Windows** (primary target; portable & NSIS builds)

---

## Quick Start

### Clone & install

```bash
git clone https://github.com/0xYori/antidetect-browser.git
cd antidetect-browser
npm install
```

### Run in development

```bash
npm run dev
```

Or use the provided script:

```bash
run-dev.bat
```

### Build for production

| Command              | Output                          |
| -------------------- | -------------------------------- |
| `npm run build`      | Build app (no installer)         |
| `npm run package`    | Portable `.exe` (x64)            |
| `npm run package:installer` | NSIS installer (x64)      |
| `npm run package:all`       | Portable + installer        |

Build artifacts go to `dist-portable/` (see `package.json` → `build.directories.output`).

---

## Project structure

```
antidetect-browser/
├── docs/               # Logo & screenshots for README
├── electron/           # Main process & preload
│   ├── main/           # Browser window, IPC, app logic
│   └── preload/        # Secure bridge to renderer
├── src/                # Renderer (React)
│   ├── components/     # Dashboard, Profiles, Proxy, Settings, UI
│   ├── browser/        # Embedded browser window UI
│   ├── store/          # Zustand store
│   ├── types/          # TypeScript types
│   └── utils/          # e.g. fingerprint helpers
├── package.json
├── electron.vite.config.ts
└── tailwind.config.js
```

---

## Configuration

- **Chrome binary** — The build expects a `chrome-win` directory for the browser binary (see `package.json` → `build.extraResources`). Add your Chromium/Chrome build there for packaging.
- **Themes** — Stored in app settings; options: `dark`, `white`, `cyberpunk`.

---

## License

Copyright © 2024 SurBrowser. All rights reserved.

---

## Contributing

1. Fork the repo  
2. Create a branch (`git checkout -b feature/your-feature`)  
3. Commit your changes (`git commit -m 'Add some feature'`)  
4. Push to the branch (`git push origin feature/your-feature`)  
5. Open a Pull Request  

---

*Built with Electron + React + Vite.*
