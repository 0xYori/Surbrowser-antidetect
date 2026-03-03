import { contextBridge, ipcRenderer } from 'electron'

// Expose browser API to renderer
contextBridge.exposeInMainWorld('browserAPI', {
  // State
  getState: () => ipcRenderer.invoke('browser-get-state'),

  // Navigation
  navigate: (url: string) => ipcRenderer.send('browser-navigate', url),
  goBack: () => ipcRenderer.send('browser-go-back'),
  goForward: () => ipcRenderer.send('browser-go-forward'),
  reload: () => ipcRenderer.send('browser-reload'),
  stop: () => ipcRenderer.send('browser-stop'),

  // Tabs
  newTab: (url?: string) => ipcRenderer.send('browser-new-tab', url),
  closeTab: (tabId: string) => ipcRenderer.send('browser-close-tab', tabId),
  switchTab: (tabId: string) => ipcRenderer.send('browser-switch-tab', tabId),

  // Tools
  openDevTools: () => ipcRenderer.send('browser-open-devtools'),
  zoom: (factor: number) => ipcRenderer.send('browser-zoom', factor),
  find: (text: string) => ipcRenderer.send('browser-find', text),
  stopFind: () => ipcRenderer.send('browser-stop-find'),

  // Window controls
  minimize: () => ipcRenderer.send('browser-window-minimize'),
  maximize: () => ipcRenderer.send('browser-window-maximize'),
  close: () => ipcRenderer.send('browser-window-close'),

  // Dynamic header height (for bookmarks bar toggle)
  setHeaderHeight: (height: number) => ipcRenderer.send('browser-set-header-height', height),

  // Right margin: shrink BrowserView width for right-side dropdowns (no top gap)
  setViewRightMargin: (margin: number) => ipcRenderer.send('browser-set-view-right-margin', margin),

  // FP Checker overlay (child BrowserWindow — floats above BrowserView, no gap)
  openFPCheckerOverlay: (rect: { x: number; y: number; width: number; height: number }) =>
    ipcRenderer.invoke('browser-open-fp-checker-overlay', rect),
  onFPOverlayClosed: (cb: () => void) => {
    ipcRenderer.on('browser-fp-overlay-closed', () => cb())
  },

  // More Menu: native popup (no gap, appears above BrowserView)
  showMoreMenu: () => ipcRenderer.invoke('browser-show-more-menu'),
  onMoreMenuAction: (cb: (action: string) => void) => {
    ipcRenderer.on('browser-more-menu-action', (_, action) => cb(action))
  },

  // Address bar suggestions overlay (child BrowserWindow — no gap)
  openSuggestionsOverlay: (rect: { x: number; y: number; width: number; height: number }, suggestions: Array<{ url: string; title: string }>) =>
    ipcRenderer.invoke('browser-open-suggestions-overlay', rect, suggestions),
  updateSuggestionsOverlay: (suggestions: Array<{ url: string; title: string }>) =>
    ipcRenderer.invoke('browser-update-suggestions-overlay', suggestions),
  closeSuggestionsOverlay: () => ipcRenderer.invoke('browser-close-suggestions-overlay'),
  onSuggestionSelected: (cb: (url: string) => void) => {
    ipcRenderer.on('browser-suggestion-selected', (_, url) => cb(url))
  },
  onSuggestionsOverlayClosed: (cb: () => void) => {
    ipcRenderer.on('browser-suggestions-overlay-closed', () => cb())
  },

  // BrowserView focused (user clicked on page) — close suggestions overlay
  onViewFocused: (cb: () => void) => {
    ipcRenderer.on('browser-view-focused', () => cb())
  },

  // ── New Features ──────────────────────────────────────────────────────────

  // Mute
  muteTab: (muted: boolean) => ipcRenderer.send('browser-mute-tab', muted),

  // Screenshot
  screenshot: () => ipcRenderer.invoke('browser-screenshot'),

  // Dark Mode
  toggleDarkMode: (enabled: boolean) => ipcRenderer.send('browser-toggle-dark-mode', enabled),

  // Ad Blocker
  toggleAdBlock: (enabled: boolean) => ipcRenderer.send('browser-toggle-adblock', enabled),

  // History
  getHistory: () => ipcRenderer.invoke('browser-get-history'),
  clearHistory: () => ipcRenderer.send('browser-clear-history'),

  // Cookies
  getCookies: () => ipcRenderer.invoke('browser-get-cookies'),
  clearCookies: () => ipcRenderer.invoke('browser-clear-cookies'),
  exportCookies: () => ipcRenderer.invoke('browser-export-cookies'),
  importCookies: (cookies: any[]) => ipcRenderer.invoke('browser-import-cookies', cookies),

  // Inject JS
  injectJS: (code: string) => ipcRenderer.invoke('browser-inject-js', code),

  // Print
  print: () => ipcRenderer.send('browser-print'),

  // Downloads
  getDownloads: () => ipcRenderer.invoke('browser-get-downloads'),

  // ── Events from main process ──────────────────────────────────────────────

  onInit: (cb: (data: any) => void) => {
    ipcRenderer.on('browser-init', (_, data) => cb(data))
  },
  onTabsChanged: (cb: (tabs: any[]) => void) => {
    ipcRenderer.on('browser-tabs-changed', (_, tabs) => cb(tabs))
  },
  onTabUpdated: (cb: (tabId: string, updates: any) => void) => {
    ipcRenderer.on('browser-tab-updated', (_, tabId, updates) => cb(tabId, updates))
  },
  onActiveTabChanged: (cb: (tabId: string) => void) => {
    ipcRenderer.on('browser-active-tab-changed', (_, tabId) => cb(tabId))
  },
  onMuteChanged: (cb: (muted: boolean) => void) => {
    ipcRenderer.on('browser-mute-changed', (_, muted) => cb(muted))
  },
  onAdBlockChanged: (cb: (enabled: boolean) => void) => {
    ipcRenderer.on('browser-adblock-changed', (_, enabled) => cb(enabled))
  },
  onScreenshotTaken: (cb: (data: { dataUrl: string; filePath: string; fileName: string }) => void) => {
    ipcRenderer.on('browser-screenshot-taken', (_, data) => cb(data))
  },
  onHistoryCleared: (cb: () => void) => {
    ipcRenderer.on('browser-history-cleared', () => cb())
  },
  onDownloadStarted: (cb: (item: any) => void) => {
    ipcRenderer.on('browser-download-started', (_, item) => cb(item))
  },
  onDownloadUpdated: (cb: (item: any) => void) => {
    ipcRenderer.on('browser-download-updated', (_, item) => cb(item))
  },
  onDownloadDone: (cb: (item: any) => void) => {
    ipcRenderer.on('browser-download-done', (_, item) => cb(item))
  },

  // ── Automation ────────────────────────────────────────────────────────────
  automation: {
    click: (selector: string) => ipcRenderer.invoke('browser-automation-click', selector),
    type: (selector: string, text: string) => ipcRenderer.invoke('browser-automation-type', selector, text),
    wait: (selector: string, timeout?: number) => ipcRenderer.invoke('browser-automation-wait', selector, timeout),
    scroll: (x: number, y: number) => ipcRenderer.invoke('browser-automation-scroll', x, y),
    getText: (selector: string) => ipcRenderer.invoke('browser-automation-get-text', selector),
    navigate: (url: string) => ipcRenderer.invoke('browser-automation-navigate', url),
    screenshot: () => ipcRenderer.invoke('browser-automation-screenshot'),
  },

  // ── Bookmarks (persistent per profile) ───────────────────────────────────
  getBookmarks: (profileId: string) => ipcRenderer.invoke('get-bookmarks', profileId),
  saveBookmarks: (profileId: string, bookmarks: any[]) => ipcRenderer.invoke('save-bookmarks', profileId, bookmarks),

  // ── Bookmarks Sync (copy bookmarks to other profiles) ────────────────────
  syncBookmarks: (sourceProfileId: string, targetProfileIds: string[]) =>
    ipcRenderer.invoke('sync-bookmarks', sourceProfileId, targetProfileIds),
  getAllProfileNames: () => ipcRenderer.invoke('get-all-profile-names'),

  // Theme sync from main app
  onThemeChanged: (cb: (theme: string) => void) => {
    ipcRenderer.on('browser-theme-changed', (_, theme) => cb(theme))
  },

  // Cleanup
  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('browser-init')
    ipcRenderer.removeAllListeners('browser-tabs-changed')
    ipcRenderer.removeAllListeners('browser-tab-updated')
    ipcRenderer.removeAllListeners('browser-active-tab-changed')
    ipcRenderer.removeAllListeners('browser-mute-changed')
    ipcRenderer.removeAllListeners('browser-adblock-changed')
    ipcRenderer.removeAllListeners('browser-screenshot-taken')
    ipcRenderer.removeAllListeners('browser-history-cleared')
    ipcRenderer.removeAllListeners('browser-download-started')
    ipcRenderer.removeAllListeners('browser-download-updated')
    ipcRenderer.removeAllListeners('browser-download-done')
    ipcRenderer.removeAllListeners('browser-theme-changed')
  },
})
