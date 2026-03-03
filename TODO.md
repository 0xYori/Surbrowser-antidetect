# SurBrowser - TODO

## Completed

- [x] Address bar bottom border fix (border-radius 20px, pill shape)
- [x] URL display full (hostname + path + search)
- [x] Proxy selector dark background fix (white theme)
- [x] setHeaderHeight fix (124 → 134)
- [x] Window drag fix (.titlebar-drag * + .titlebar * -webkit-app-region: drag)
- [x] Scroll overscroll fix (overscroll-behavior: none injected to BrowserView)
- [x] Font HD — text-rendering: optimizeLegibility, font-feature-settings, font-size: 14px
- [x] Proxy auto speed check — auto-test saat tab Proxy dibuka + "Test All" button
- [x] Speed di Profiles — latency badge (hijau/kuning/merah) di ProfileCard
- [x] Geo auto dari proxy — tombol "📍 Auto dari Proxy IP" di Geolocation section
- [x] test-proxy IPC — return lat, lon, timezone dari ip-api.com
- [x] Font List Spoofing — override document.fonts.check() + load() di inject script
- [x] WebRTC Blocking — RTCPeerConnection + getUserMedia disabled di built-in browser
- [x] Fingerprint Checker — tombol "🔍 FP" di toolbar browser (BrowserLeaks, PixelScan, CreepJS, WebRTC, Canvas, Audio, Fonts, IP)
- [x] Auto Clear Cache/Session — toggle di Settings > Privacy & Security, auto-save, clear saat browser ditutup
- [x] Build: SurBrowser-Portable.exe @ 10:43 AM 2/27/2026 ✅
- [x] Fix: Auto-clear partition name salah (`persist:profile-` → `persist:stealth-profile-`)
- [x] Fix: `TypeError: Object has been destroyed` di `updateTab` — guard `win.isDestroyed()` sebelum `send()`
- [x] Rebuild: app.asar @ 9:18 PM 2/27/2026 ✅

## Latest Session — New Features Added ✅

### 🔴 Critical Anti-Detect
- [x] **ClientRects Noise** — `getBoundingClientRect()` + `getClientRects()` seeded noise (±0.2px) di `buildInjectScript`
- [x] **WebGL GPU Preset UI** — Pilih Intel/NVIDIA/AMD di Advanced tab CreateProfileModal
- [x] **Battery Level/Status UI** — Pilih level (30-100%) + charging/discharging di Advanced tab
- [x] **Connection Type/Downlink/RTT UI** — WiFi/4G/3G/2G + speed settings di Advanced tab
- [x] **Timezone Auto-Sync dari Proxy** — Auto-match ke TIMEZONES list di handleAutoGeoFromProxy

### 🧩 Chrome Extension Support
- [x] `extensions?: string[]` di Profile type (`src/types/index.ts`)
- [x] `browse-for-extension` IPC handler — validasi manifest.json (`electron/main/index.ts`)
- [x] Extension Manager UI di Advanced tab CreateProfileModal (add/remove extensions)
- [x] External Chrome: `--load-extension=injector,ext1,ext2,...` (`launchBrowser`)
- [x] Built-in Browser: `session.loadExtension()` per profil (`setupProfileSession`)
- [x] `browseForExtension` di preload/index.ts

### 📤 Multi-window Sync (Bookmarks)
- [x] `sync-bookmarks` IPC handler — copy bookmarks JSON antar profil
- [x] `get-all-profile-names` IPC handler
- [x] `syncBookmarks` + `getAllProfileNames` di preload/index.ts + preload/browser.ts
- [x] "Sync Bookmarks to Profiles" button di More menu BrowserApp (⋯)
- [x] Sync Modal — checkbox pilih target profil, Select All/Clear, success toast

### 🔴 Anti-Detect Tambahan
- [x] **CPU Cores Noise** — ±1 variasi dari seeded PRNG (`hardwareConcurrency` lebih natural)

### 🍪 Cookie Import/Export
- [x] `browser-export-cookies` IPC — get ALL cookies dari profile session (bukan hanya tab aktif)
- [x] `browser-import-cookies` IPC — set cookies ke profile session dari JSON array
- [x] `exportCookies` + `importCookies` di `preload/browser.ts`
- [x] Export/Import buttons di Cookie Manager panel (BrowserApp)

### 🎨 UX Improvements
- [x] **ProfileCard hover glow** — dynamic glow dengan warna profile color (hexToRgba)
- [x] **ProfileCard 4-cell info grid** — Timezone, Language, Screen Resolution (Monitor icon), CPU Cores (Cpu icon)
- [x] **ProfileCard tags display** — colored badges dengan profile color (max 3 + overflow counter)
- [x] **Address bar history suggestions** — dropdown saat typing (lazy load history, max 6 results, onMouseDown untuk navigate)
- [x] Tab close button only visible on hover (sudah ada di browser.css)

### 🔧 Bug Fixes
- [x] Duplicate `bookmarksDir` variable di `sync-bookmarks` handler
- [x] Missing type declarations di `electron.d.ts` (`browseForChrome`, `browseForExtension`, `syncBookmarks`, `getAllProfileNames`)
- [x] Duplicate `onChange` attribute di address bar input (fixed)

## Build Status
- ✅ Build: 0 errors, 1385 modules, 555.59 kB JS (latest)
