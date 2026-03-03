import { BrowserWindow, BrowserView, ipcMain, session, app, Menu, MenuItem, clipboard, shell } from 'electron'
import { join } from 'path'
import * as path from 'path'
import * as fs from 'fs'
import * as dns from 'dns'
import { is } from '@electron-toolkit/utils'
import { v4 as uuidv4 } from 'uuid'
import * as http from 'http'
import * as net from 'net'

const HEADER_HEIGHT = 134 // titlebar(44) + tabbar(40) + navbar(50)
// Map of windowId → dynamic header height (changes when bookmarks bar toggled)
const windowHeaderHeight = new Map<number, number>()
// Map of windowId → right margin (used when right-side dropdowns are open, avoids top gap)
const windowRightMargin = new Map<number, number>()
// Map of windowId → FP checker overlay BrowserWindow
const fpOverlays = new Map<number, BrowserWindow>()

// ── App-level proxy auth map (webContentsId → credentials) ───────────────────
// Used by app.on('login') to handle SOCKS5 + HTTP proxy auth for all BrowserViews
const webContentsProxyAuth = new Map<number, { username: string; password: string }>()

// Register app-level login handler ONCE (handles SOCKS5 auth which webContents.on('login') misses)
let appLoginHandlerRegistered = false
function ensureAppLoginHandler() {
  if (appLoginHandlerRegistered) return
  appLoginHandlerRegistered = true
  app.on('login', (event, _webContents, _details, authInfo, callback) => {
    if (authInfo.isProxy) {
      const creds = webContentsProxyAuth.get(_webContents.id)
      if (creds) {
        event.preventDefault()
        callback(creds.username, creds.password)
        console.log(`[SurBrowser] App-level proxy auth → ${authInfo.host}:${authInfo.port}`)
      }
    }
  })
}

interface TabData {
  id: string
  title: string
  url: string
  favicon: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

interface TabInstance {
  view: BrowserView
  data: TabData
}

// Map of profileId → local proxy server (for auth proxies in built-in browser)
const profileLocalProxies = new Map<string, { server: http.Server; port: number }>()
// Track which profiles have had their session fully initialized (prevent double-init on HMR)
const sessionInitialized = new Set<string>()
// Map of windowId → browsing history
const windowHistory = new Map()
// Map of windowId → downloads
const windowDownloads = new Map()
// Map of windowId → dark mode
const windowDarkMode = new Map()
// Map of windowId → ad blocker
const windowAdBlock = new Map()

// ── SOCKS5 client: creates a raw TCP connection through a SOCKS5 proxy ────────
function createSocks5Connection(
  socksHost: string,
  socksPort: number,
  targetHost: string,
  targetPort: number,
  username?: string,
  password?: string
): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(socksPort, socksHost)
    socket.setTimeout(15000)
    const hasAuth = !!(username && password)

    socket.once('connect', () => {
      // Greeting: advertise no-auth (0x00) and username/password (0x02)
      if (hasAuth) {
        socket.write(Buffer.from([0x05, 0x02, 0x00, 0x02]))
      } else {
        socket.write(Buffer.from([0x05, 0x01, 0x00]))
      }
    })

    let state: 'greeting' | 'auth' | 'connect' = 'greeting'
    let buf = Buffer.alloc(0)

    const onData = (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk])

      if (state === 'greeting') {
        if (buf.length < 2) return
        if (buf[0] !== 0x05) { done(new Error('Not a SOCKS5 server')); return }
        const method = buf[1]
        buf = buf.slice(2)
        if (method === 0xFF) { done(new Error('SOCKS5: no acceptable auth methods')); return }
        if (method === 0x02 && hasAuth) {
          // Send username/password sub-negotiation (RFC 1929)
          const u = Buffer.from(username!)
          const p = Buffer.from(password!)
          const auth = Buffer.allocUnsafe(3 + u.length + p.length)
          auth[0] = 0x01; auth[1] = u.length
          u.copy(auth, 2)
          auth[2 + u.length] = p.length
          p.copy(auth, 3 + u.length)
          socket.write(auth)
          state = 'auth'
        } else {
          sendConnect()
        }
      } else if (state === 'auth') {
        if (buf.length < 2) return
        if (buf[1] !== 0x00) { done(new Error(`SOCKS5 auth failed (code ${buf[1]})`)); return }
        buf = buf.slice(2)
        sendConnect()
      } else if (state === 'connect') {
        if (buf.length < 10) return
        if (buf[0] !== 0x05 || buf[1] !== 0x00) {
          const code = buf[1]
          // Code 0x08 = address type not supported → retry with IP address
          if (code === 0x08) {
            buf = Buffer.alloc(0)
            state = 'connect'
            dns.resolve4(targetHost, (err, addrs) => {
              if (err || !addrs?.length) {
                done(new Error(`SOCKS5: address type not supported and DNS failed`))
              } else {
                console.log(`[SurBrowser] SOCKS5 retry with IP ${addrs[0]} for ${targetHost}`)
                sendConnectIP(addrs[0])
              }
            })
            return
          }
          done(new Error(`SOCKS5 connect failed (code ${code})`)); return
        }
        socket.removeListener('data', onData)
        socket.setTimeout(0)
        resolve(socket)
      }
    }

    function sendConnect() {
      // Try domain name first (type 0x03); if server doesn't support it, fall back to IP
      const host = Buffer.from(targetHost)
      const req = Buffer.allocUnsafe(7 + host.length)
      req[0] = 0x05; req[1] = 0x01; req[2] = 0x00; req[3] = 0x03
      req[4] = host.length
      host.copy(req, 5)
      req.writeUInt16BE(targetPort, 5 + host.length)
      socket.write(req)
      state = 'connect'
    }

    function sendConnectIP(ip: string) {
      // IPv4 CONNECT (type 0x01) — used as fallback when domain name not supported
      const parts = ip.split('.').map(Number)
      const req = Buffer.allocUnsafe(10)
      req[0] = 0x05; req[1] = 0x01; req[2] = 0x00; req[3] = 0x01
      req[4] = parts[0]; req[5] = parts[1]; req[6] = parts[2]; req[7] = parts[3]
      req.writeUInt16BE(targetPort, 8)
      socket.write(req)
      state = 'connect'
    }

    function done(err: Error) {
      socket.removeListener('data', onData)
      socket.destroy()
      reject(err)
    }

    socket.on('data', onData)
    socket.on('error', (e) => done(e))
    socket.on('timeout', () => done(new Error('SOCKS5 connection timeout')))
  })
}

// ── Local HTTP proxy that tunnels HTTPS CONNECT through SOCKS5 ────────────────
// Chromium connects to this local HTTP proxy; we handle SOCKS5 auth ourselves.
function createSocks5TunnelProxy(proxy: {
  host: string; port: string | number
  username?: string; password?: string
}): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()
    const socksPort = parseInt(String(proxy.port))

    // HTTPS CONNECT → SOCKS5 tunnel
    server.on('connect', (req, clientSocketRaw, head) => {
      const clientSocket = clientSocketRaw as net.Socket
      clientSocket.setNoDelay(true)

      const parts = (req.url || '').split(':')
      const targetHost = parts[0]
      const targetPort = parseInt(parts[1] || '443')

      console.log(`[SurBrowser] SOCKS5 tunnel CONNECT: ${targetHost}:${targetPort} via ${proxy.host}:${socksPort}`)

      createSocks5Connection(
        proxy.host, socksPort, targetHost, targetPort,
        proxy.username, proxy.password
      ).then(socksSocket => {
        console.log(`[SurBrowser] SOCKS5 tunnel established: ${targetHost}:${targetPort}`)
        socksSocket.setNoDelay(true)
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head && head.length > 0) socksSocket.write(head)
        clientSocket.pipe(socksSocket)
        socksSocket.pipe(clientSocket)
        const cleanup = () => {
          try { clientSocket.destroy() } catch {}
          try { socksSocket.destroy() } catch {}
        }
        clientSocket.on('error', cleanup)
        socksSocket.on('error', cleanup)
        clientSocket.on('close', () => { try { socksSocket.destroy() } catch {} })
        socksSocket.on('close', () => { try { clientSocket.destroy() } catch {} })
      }).catch(err => {
        console.error('[SurBrowser] SOCKS5 tunnel CONNECT failed:', err.message)
        try { clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n'); clientSocket.destroy() } catch {}
      })
    })

    // Plain HTTP requests → SOCKS5 tunnel
    server.on('request', (req, res) => {
      try {
        const urlObj = new URL(req.url || '', `http://${req.headers.host}`)
        const targetHost = urlObj.hostname
        const targetPort = parseInt(urlObj.port || '80')

        createSocks5Connection(
          proxy.host, socksPort, targetHost, targetPort,
          proxy.username, proxy.password
        ).then(socksSocket => {
          // Reconstruct HTTP request
          const path = urlObj.pathname + urlObj.search
          const headers = Object.entries(req.headers)
            .filter(([k]) => k.toLowerCase() !== 'proxy-connection')
            .map(([k, v]) => `${k}: ${v}`)
            .join('\r\n')
          socksSocket.write(`${req.method} ${path} HTTP/1.1\r\n${headers}\r\n\r\n`)
          req.pipe(socksSocket)
          socksSocket.pipe(res as any)
          const cleanup = () => {
            try { socksSocket.destroy() } catch {}
            try { res.destroy() } catch {}
          }
          socksSocket.on('error', cleanup)
          res.on('close', cleanup)
        }).catch(err => {
          console.error('[SurBrowser] SOCKS5 tunnel HTTP failed:', err.message)
          try { res.writeHead(502); res.end('SOCKS5 tunnel error') } catch {}
        })
      } catch (e) {
        try { res.writeHead(502); res.end('Bad request') } catch {}
      }
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo
      resolve({ server, port: addr.port })
    })
  })
}

// ── Local proxy server that handles proxy auth transparently ──────────────────
function createLocalProxyForProfile(proxy: {
  host: string; port: string | number
  username?: string; password?: string; type?: string
}): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()
    const authHeader = (proxy.username && proxy.password)
      ? `Basic ${Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64')}`
      : null

    // HTTP requests
    server.on('request', (req, res) => {
      const options: http.RequestOptions = {
        host: proxy.host,
        port: parseInt(String(proxy.port)),
        method: req.method,
        path: req.url,
        headers: { ...req.headers },
      }
      if (authHeader) (options.headers as any)['Proxy-Authorization'] = authHeader
      const proxyReq = http.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers)
        proxyRes.pipe(res)
      })
      proxyReq.on('error', (err) => {
        try { res.writeHead(502); res.end(`Proxy error: ${err.message}`) } catch {}
      })
      req.pipe(proxyReq)
    })

    // HTTPS CONNECT tunneling — fixed: remove data handler before pipe to avoid double-processing SSL data
    server.on('connect', (req, clientSocketRaw, head) => {
      const clientSocket = clientSocketRaw as net.Socket
      clientSocket.setNoDelay(true)

      const proxySocket = net.connect(parseInt(String(proxy.port)), proxy.host, () => {
        proxySocket.setNoDelay(true)
        let connectStr = `CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\n`
        if (authHeader) connectStr += `Proxy-Authorization: ${authHeader}\r\n`
        connectStr += '\r\n'
        proxySocket.write(connectStr)
      })

      let headersDone = false
      let buf = Buffer.alloc(0)

      // Named handler so we can remove it before piping (critical for SSL!)
      const onProxyData = (data: Buffer) => {
        if (headersDone) return
        buf = Buffer.concat([buf, data])
        const end = buf.indexOf('\r\n\r\n')
        if (end !== -1) {
          headersDone = true
          // ── MUST remove handler BEFORE pipe to prevent double-processing SSL data ──
          proxySocket.removeListener('data', onProxyData)
          const headerStr = buf.slice(0, end).toString()
          if (headerStr.includes('200')) {
            clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
            // Write any data that arrived after the CONNECT response headers
            const remaining = buf.slice(end + 4)
            if (remaining.length > 0) clientSocket.write(remaining)
            // Write initial client data (head) to proxy
            if (head && head.length > 0) proxySocket.write(head)
            // Now pipe bidirectionally — SSL handshake happens through here
            clientSocket.pipe(proxySocket)
            proxySocket.pipe(clientSocket)
          } else {
            clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n')
            clientSocket.destroy()
            proxySocket.destroy()
          }
        }
      }

      proxySocket.on('data', onProxyData)

      const cleanup = () => {
        proxySocket.removeListener('data', onProxyData)
        try { clientSocket.destroy() } catch {}
        try { proxySocket.destroy() } catch {}
      }

      proxySocket.on('error', (err) => {
        if (!headersDone) {
          try { clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n') } catch {}
        }
        cleanup()
      })
      clientSocket.on('error', cleanup)
      proxySocket.on('close', () => { try { clientSocket.destroy() } catch {} })
      clientSocket.on('close', () => { try { proxySocket.destroy() } catch {} })
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo
      resolve({ server, port: addr.port })
    })
  })
}

// Map of profileId → BrowserWindow
const browserWindows = new Map<string, BrowserWindow>()
// Map of windowId → tabs
const windowTabs = new Map<number, Map<string, TabInstance>>()
// Map of windowId → activeTabId
const windowActiveTab = new Map<number, string>()
// Map of windowId → profile
const windowProfiles = new Map<number, any>()
// Map of windowId → dataDir
const windowDataDir = new Map<number, string>()
// Map of windowId → injectScript builder
const windowInjectFn = new Map<number, (fp: any) => string>()
// Map of windowId → current theme (for color-scheme injection)
const windowTheme = new Map<number, string>()

// ── Setup profile session (proxy + UA + fingerprint preload) ─────────────────
async function setupProfileSession(
  profile: any,
  buildInjectScript?: (fp: any) => string
): Promise<void> {
  const partitionName = `persist:stealth-profile-${profile.id}`
  const profileSession = session.fromPartition(partitionName)

  // User agent
  if (profile.fingerprint?.userAgent) {
    profileSession.setUserAgent(profile.fingerprint.userAgent)
  }

  // Accept-Language header injection for all HTTP requests
  if (profile.fingerprint?.language) {
    const lang = profile.fingerprint.language
    const langShort = lang.split('-')[0]
    const acceptLang = lang + ',' + langShort + ';q=0.9,*;q=0.5'
    try {
      profileSession.webRequest.onBeforeSendHeaders((details, callback) => {
        const headers = Object.assign({}, details.requestHeaders)
        headers['Accept-Language'] = acceptLang
        callback({ requestHeaders: headers })
      })
    } catch(e) { console.error('[SurBrowser] webRequest error:', e) }
  }

  // ── Load user Chrome extensions ──
  if (profile.extensions && profile.extensions.length > 0) {
    for (const extPath of profile.extensions) {
      if (fs.existsSync(extPath)) {
        try {
          await profileSession.loadExtension(extPath, { allowFileAccess: true })
          console.log(`[SurBrowser] Loaded extension: ${extPath}`)
        } catch (e) {
          console.error('[SurBrowser] Failed to load extension:', extPath, e)
        }
      }
    }
  }

  // ── Fingerprint injection via session preload (runs BEFORE any page scripts) ──
  // This is more reliable than dom-ready + executeJavaScript
  if (buildInjectScript) {
    try {
      const injectScript = buildInjectScript(profile.fingerprint || {})
      const tempDir = app.getPath('temp')
      const preloadPath = path.join(tempDir, `stealth-fp-${profile.id}.js`)
      fs.writeFileSync(preloadPath, injectScript)
      profileSession.setPreloads([preloadPath])
      console.log(`[SurBrowser] Fingerprint preload set → ${preloadPath}`)
    } catch (e) {
      console.error('[SurBrowser] Failed to set fingerprint preload:', e)
    }
  }

  // Proxy
  if (profile.proxy?.enabled && profile.proxy?.host && profile.proxy?.port) {
    // Stop old local proxy for this profile if exists
    const oldProxy = profileLocalProxies.get(profile.id)
    if (oldProxy) {
      try { oldProxy.server.close() } catch {}
      profileLocalProxies.delete(profile.id)
    }

    const proxyType = (profile.proxy.type || 'http').toLowerCase()
    const isSocks = proxyType === 'socks5' || proxyType === 'socks4'

    if (isSocks) {
      // ── SOCKS4/SOCKS5: use local HTTP→SOCKS5 tunnel proxy ──
      // Chromium's native SOCKS5 auth is unreliable; we handle it ourselves.
      try {
        const { server, port } = await createSocks5TunnelProxy(profile.proxy)
        profileLocalProxies.set(profile.id, { server, port })
        await profileSession.setProxy({
          proxyRules: `http://127.0.0.1:${port}`,
          proxyBypassRules: '<-loopback>',
        })
        console.log(`[SurBrowser] SOCKS5 tunnel proxy on :${port} → ${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
      } catch (e) {
        console.error('[SurBrowser] Failed to create SOCKS5 tunnel proxy:', e)
        // Fallback: direct SOCKS5 (no auth)
        await profileSession.setProxy({
          proxyRules: `${proxyType}://${profile.proxy.host}:${profile.proxy.port}`,
          proxyBypassRules: '<-loopback>',
        }).catch(() => {})
      }
    } else if (profile.proxy.username && profile.proxy.password) {
      // ── HTTP/HTTPS with credentials: use local proxy server ──
      // Chromium rejects credentials in proxyRules URL (ERR_NO_SUPPORTED_PROXIES)
      // Solution: local proxy on 127.0.0.1:random that forwards with auth headers
      try {
        const { server, port } = await createLocalProxyForProfile(profile.proxy)
        profileLocalProxies.set(profile.id, { server, port })
        await profileSession.setProxy({
          proxyRules: `http://127.0.0.1:${port}`,
          proxyBypassRules: '<-loopback>',
        })
        console.log(`[SurBrowser] Local auth proxy on :${port} → ${profile.proxy.host}:${profile.proxy.port}`)
      } catch (e) {
        console.error('[SurBrowser] Failed to create local proxy:', e)
        // Fallback: direct proxy without auth
        await profileSession.setProxy({
          proxyRules: `${proxyType}://${profile.proxy.host}:${profile.proxy.port}`,
        }).catch(() => {})
      }
    } else {
      // ── No credentials — direct proxy ──
      try {
        await profileSession.setProxy({
          proxyRules: `${proxyType}://${profile.proxy.host}:${profile.proxy.port}`,
          proxyBypassRules: '<-loopback>',
        })
        console.log(`[SurBrowser] Direct proxy: ${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
      } catch (e) {
        console.error('[SurBrowser] setProxy failed:', e)
      }
    }
  } else {
    // No proxy — clear any previous proxy settings
    try {
      await profileSession.setProxy({ proxyRules: 'direct://' })
    } catch {}
  }
}

// ── Session Save / Restore ────────────────────────────────────────────────────
interface SessionData {
  tabs: Array<{ url: string; title: string }>
  activeIndex: number
  savedAt: string
}

function saveSession(profileId: string, dataDir: string, tabs: Map<string, TabInstance>, activeTabId: string | undefined) {
  try {
    const sessionsDir = path.join(dataDir, 'sessions')
    if (!fs.existsSync(sessionsDir)) fs.mkdirSync(sessionsDir, { recursive: true })

    const tabList = Array.from(tabs.values())
      .filter(t => t.data.url && t.data.url !== 'about:blank' && !t.data.url.startsWith('data:'))
      .map(t => ({ url: t.data.url, title: t.data.title || t.data.url }))

    if (tabList.length === 0) return // Don't save empty session

    const activeTab = activeTabId ? tabs.get(activeTabId) : null
    const activeIndex = activeTab
      ? Math.max(0, tabList.findIndex(t => t.url === activeTab.data.url))
      : 0

    const sessionData: SessionData = {
      tabs: tabList,
      activeIndex,
      savedAt: new Date().toISOString(),
    }

    fs.writeFileSync(
      path.join(sessionsDir, `${profileId}.json`),
      JSON.stringify(sessionData, null, 2)
    )
    console.log(`[SurBrowser] Session saved: ${tabList.length} tab(s) for profile ${profileId}`)
  } catch (e) {
    console.error('[SurBrowser] Failed to save session:', e)
  }
}

function loadSession(profileId: string, dataDir: string): SessionData | null {
  try {
    const sessionFile = path.join(dataDir, 'sessions', `${profileId}.json`)
    if (!fs.existsSync(sessionFile)) return null
    const data = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'))
    if (!data.tabs || !Array.isArray(data.tabs) || data.tabs.length === 0) return null
    return data as SessionData
  } catch {
    return null
  }
}

// ── Notify all open browser windows of theme change ──────────────────────────
export function notifyThemeChange(theme: string) {
  browserWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('browser-theme-changed', theme)
      // Update stored theme
      windowTheme.set(win.id, theme)
      // Reload active tab so color-scheme override takes effect
      const activeTabId = windowActiveTab.get(win.id)
      if (activeTabId) {
        const tab = windowTabs.get(win.id)?.get(activeTabId)
        if (tab && !tab.view.webContents.isDestroyed()) {
          tab.view.webContents.reload()
        }
      }
    }
  })
}

export function openBuiltInBrowser(
  profile: any,
  dataDir: string,
  buildInjectScript: (fp: any) => string
) {
  // If already open for this profile, focus it
  const existing = browserWindows.get(profile.id)
  if (existing && !existing.isDestroyed()) {
    existing.focus()
    return
  }

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    frame: false,
    backgroundColor: '#0a0a14',
    webPreferences: {
      preload: join(__dirname, '../preload/browser.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  browserWindows.set(profile.id, win)
  windowTabs.set(win.id, new Map())
  windowProfiles.set(win.id, profile)
  windowDataDir.set(win.id, dataDir)
  windowInjectFn.set(win.id, buildInjectScript)

  win.on('ready-to-show', () => win.show())

  win.on('closed', async () => {
    // ── Auto-clear cache/session if enabled ──
    const closingProfile = windowProfiles.get(win.id)
    if (closingProfile) {
      try {
        const settingsFile = path.join(dataDir, 'settings.json')
        if (fs.existsSync(settingsFile)) {
          const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf-8'))
          if (settings.autoClearOnClose) {
            const ses = session.fromPartition(`persist:stealth-profile-${closingProfile.id}`)
            await ses.clearStorageData({
              storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage'],
            })
            await ses.clearCache()
            console.log(`[SurBrowser] Auto-cleared session for profile: ${closingProfile.name} (${closingProfile.id})`)
          }
        }
      } catch (e) {
        console.error('[SurBrowser] Auto-clear error:', e)
      }
    }

    // ── Save session BEFORE cleanup (skip if auto-clear is enabled) ──
    const tabs = windowTabs.get(win.id)
    const activeTabId = windowActiveTab.get(win.id)
    if (tabs && tabs.size > 0) {
      // Re-check autoClearOnClose to decide whether to save or delete session
      let _autoClear = false
      try {
        const _sf = path.join(dataDir, 'settings.json')
        if (fs.existsSync(_sf)) {
          _autoClear = !!JSON.parse(fs.readFileSync(_sf, 'utf-8')).autoClearOnClose
        }
      } catch {}

      if (!_autoClear) {
        // Normal: save session so tabs restore on next open
        saveSession(profile.id, dataDir, tabs, activeTabId)
      } else {
        // Auto-clear ON: delete existing session file so tabs don't restore
        const sessionFile = path.join(dataDir, 'sessions', `${profile.id}.json`)
        if (fs.existsSync(sessionFile)) {
          try { fs.unlinkSync(sessionFile) } catch {}
          console.log(`[SurBrowser] Session file cleared (auto-clear) for: ${profile.name}`)
        }
      }
    }

    // Stop local proxy server for this profile
    const localProxy = profileLocalProxies.get(profile.id)
    if (localProxy) {
      try { localProxy.server.close() } catch {}
      profileLocalProxies.delete(profile.id)
    }
    browserWindows.delete(profile.id)
    windowTabs.delete(win.id)
    windowActiveTab.delete(win.id)
    windowProfiles.delete(win.id)
    windowDataDir.delete(win.id)
    windowInjectFn.delete(win.id)
    windowTheme.delete(win.id)
  })

  // Update BrowserView bounds on resize
  win.on('resize', () => {
    const activeTabId = windowActiveTab.get(win.id)
    if (activeTabId) {
      const tabs = windowTabs.get(win.id)
      const tab = tabs?.get(activeTabId)
      if (tab) updateViewBounds(win, tab.view)
    }
  })

  // Load browser UI via index.html with ?mode=browser query param
  // This lets the single renderer bundle detect browser mode and render BrowserApp
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    const devUrl = process.env['ELECTRON_RENDERER_URL'].replace(/\/$/, '')
    win.loadURL(`${devUrl}/index.html?mode=browser&profileId=${profile.id}`)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { mode: 'browser', profileId: profile.id }
    })
  }

  // When renderer is ready, send profile data and create first tab
  // Guard against double-init (HMR in dev mode fires did-finish-load multiple times)
  let tabsCreated = false
  win.webContents.on('did-finish-load', async () => {
    // Read current theme from settings
    let currentTheme = 'dark'
    try {
      const settingsPath = path.join(dataDir, 'settings.json')
      if (fs.existsSync(settingsPath)) {
        const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
        currentTheme = settings.theme || 'dark'
      }
    } catch {}

    win.webContents.send('browser-init', {
      profile: {
        id: profile.id,
        name: profile.name,
        os: profile.os,
        browser: profile.browser,
        color: profile.color || '#7c3aed',
        fingerprint: profile.fingerprint,
        proxy: profile.proxy,
      },
      theme: currentTheme,
    })
    // Store theme for this window (used by createTab for color-scheme injection)
    windowTheme.set(win.id, currentTheme)

    if (tabsCreated) return // Prevent double proxy setup + double tab creation on HMR reload
    tabsCreated = true
    // ── IMPORTANT: Set up session (proxy + UA + fingerprint) BEFORE creating first tab ──
    await setupProfileSession(profile, buildInjectScript)

    // ── Restore previous session or open default tab ──
    const savedSession = loadSession(profile.id, dataDir)
    if (savedSession && savedSession.tabs.length > 0) {
      console.log(`[SurBrowser] Restoring ${savedSession.tabs.length} tab(s) for profile ${profile.id}`)
      // Create all saved tabs
      const createdTabIds: string[] = []
      for (const tabInfo of savedSession.tabs) {
        const tabId = createTab(win, tabInfo.url, profile, buildInjectScript)
        createdTabIds.push(tabId)
      }
      // Switch to the previously active tab
      const activeIdx = Math.min(savedSession.activeIndex, createdTabIds.length - 1)
      if (createdTabIds[activeIdx]) {
        switchTab(win, createdTabIds[activeIdx])
        win.webContents.send('browser-active-tab-changed', createdTabIds[activeIdx])
        win.webContents.send('browser-tabs-changed', getTabsData(win))
      }
    } else {
      // No saved session — open default new tab
      createTab(win, 'https://www.google.com', profile, buildInjectScript)
    }
  })
}

function updateViewBounds(win: BrowserWindow, view: BrowserView) {
  const [width, height] = win.getSize()
  const headerH = windowHeaderHeight.get(win.id) ?? HEADER_HEIGHT
  const rightMargin = windowRightMargin.get(win.id) ?? 0
  view.setBounds({
    x: 0,
    y: headerH,
    width: Math.max(0, width - rightMargin),
    height: Math.max(0, height - headerH),
  })
}

function createTab(
  win: BrowserWindow,
  url: string,
  profile: any,
  buildInjectScript: (fp: any) => string
): string {
  const tabId = uuidv4()
  const tabs = windowTabs.get(win.id)!

  // Use a persistent session per profile (shared across tabs)
  // Session is already configured (proxy + UA) by setupProfileSession
  const partitionName = `persist:stealth-profile-${profile.id}`
  const profileSession = session.fromPartition(partitionName)

  const view = new BrowserView({
    webPreferences: {
      session: profileSession,
      sandbox: false,
      contextIsolation: false,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    }
  })

  const injectScript = buildInjectScript(profile.fingerprint || {})

  // ── Mobile Emulation ──
  if (profile.fingerprint?.mobileEmulation?.enabled) {
    const me = profile.fingerprint.mobileEmulation
    try {
      view.webContents.enableDeviceEmulation({
        screenPosition: 'mobile',
        screenSize: { width: me.width, height: me.height },
        viewSize: { width: me.width, height: me.height },
        deviceScaleFactor: me.deviceScaleFactor || 2,
        viewPosition: { x: 0, y: 0 },
        scale: 1,
      })
      console.log(`[SurBrowser] Mobile emulation: ${me.device} (${me.width}×${me.height})`)
    } catch (e) {
      console.error('[SurBrowser] Mobile emulation failed:', e)
    }
  }

  // Inject fingerprint + color-scheme override on dom-ready
  view.webContents.on('dom-ready', () => {
    // ── Prevent overscroll / rubber-band effect ──
    view.webContents.insertCSS(
      'html { overscroll-behavior: none !important; } body { overscroll-behavior: none !important; }'
    ).catch(() => {})

    // Fingerprint injection
    view.webContents.executeJavaScript(injectScript).catch((err) => {
      console.error('[SurBrowser] dom-ready inject error:', err)
    })

    // ── Color-scheme override: make websites respect our theme ──
    // White theme → force light mode; all others → force dark mode
    const theme = windowTheme.get(win.id) || 'dark'
    const colorScheme = theme === 'white' ? 'light' : 'dark'
    const colorSchemeScript = `
(function() {
  try {
    var _scheme = '${colorScheme}';
    var _orig = window.matchMedia;
    if (!_orig) return;
    window.matchMedia = function(query) {
      if (typeof query === 'string' && query.indexOf('prefers-color-scheme') !== -1) {
        var matches = (query.indexOf('light') !== -1 && _scheme === 'light') ||
                      (query.indexOf('dark') !== -1 && _scheme === 'dark');
        return {
          matches: matches, media: query, onchange: null,
          addListener: function(){}, removeListener: function(){},
          addEventListener: function(){}, removeEventListener: function(){},
          dispatchEvent: function(){ return false; }
        };
      }
      return _orig.call(window, query);
    };
  } catch(e) {}
})();
`
    view.webContents.executeJavaScript(colorSchemeScript).catch(() => {})
  })

  // ── Right-Click Context Menu ──────────────────────────────────────────────
  view.webContents.on('context-menu', (event, params) => {
    const menu = new Menu()
    const injectFn = windowInjectFn.get(win.id)

    // ── Navigation ──
    if (params.isEditable || (!params.linkURL && !params.srcURL)) {
      menu.append(new MenuItem({
        label: '← Back',
        enabled: view.webContents.canGoBack(),
        click: () => view.webContents.goBack(),
      }))
      menu.append(new MenuItem({
        label: '→ Forward',
        enabled: view.webContents.canGoForward(),
        click: () => view.webContents.goForward(),
      }))
      menu.append(new MenuItem({
        label: '↺ Reload',
        click: () => view.webContents.reload(),
      }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // ── Link actions ──
    if (params.linkURL) {
      menu.append(new MenuItem({
        label: '🔗 Open Link in New Tab',
        click: () => {
          if (injectFn) createTab(win, params.linkURL, profile, injectFn)
        },
      }))
      menu.append(new MenuItem({
        label: '📋 Copy Link Address',
        click: () => clipboard.writeText(params.linkURL),
      }))
      menu.append(new MenuItem({
        label: '🌐 Open Link in External Browser',
        click: () => shell.openExternal(params.linkURL),
      }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // ── Image actions ──
    if (params.srcURL && params.mediaType === 'image') {
      menu.append(new MenuItem({
        label: '🖼️ Open Image in New Tab',
        click: () => {
          if (injectFn) createTab(win, params.srcURL, profile, injectFn)
        },
      }))
      menu.append(new MenuItem({
        label: '📋 Copy Image Address',
        click: () => clipboard.writeText(params.srcURL),
      }))
      menu.append(new MenuItem({
        label: '💾 Save Image As...',
        click: () => {
          view.webContents.downloadURL(params.srcURL)
        },
      }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // ── Text selection ──
    if (params.selectionText && params.selectionText.trim()) {
      menu.append(new MenuItem({
        label: '📋 Copy',
        role: 'copy',
        click: () => clipboard.writeText(params.selectionText),
      }))
      menu.append(new MenuItem({
        label: `🔍 Search Google for "${params.selectionText.substring(0, 30)}${params.selectionText.length > 30 ? '...' : ''}"`,
        click: () => {
          const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(params.selectionText)}`
          if (injectFn) createTab(win, searchUrl, profile, injectFn)
        },
      }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // ── Editable field ──
    if (params.isEditable) {
      menu.append(new MenuItem({ label: '✂️ Cut', role: 'cut', enabled: params.editFlags.canCut }))
      menu.append(new MenuItem({ label: '📋 Copy', role: 'copy', enabled: params.editFlags.canCopy }))
      menu.append(new MenuItem({ label: '📌 Paste', role: 'paste', enabled: params.editFlags.canPaste }))
      menu.append(new MenuItem({ label: 'Select All', role: 'selectAll' }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // ── Page actions ──
    menu.append(new MenuItem({
      label: '➕ New Tab',
      click: () => {
        if (injectFn) createTab(win, 'https://www.google.com', profile, injectFn)
      },
    }))
    menu.append(new MenuItem({
      label: '💾 Save Page As...',
      click: () => view.webContents.savePage(
        require('path').join(require('electron').app.getPath('downloads'), 'page.html'),
        'HTMLComplete'
      ).catch(() => {}),
    }))
    menu.append(new MenuItem({
      label: '🖨️ Print',
      click: () => view.webContents.print(),
    }))
    menu.append(new MenuItem({
      label: '📸 Screenshot',
      click: async () => {
        try {
          const image = await view.webContents.capturePage()
          const fileName = 'screenshot-' + Date.now() + '.png'
          const filePath = require('path').join(require('electron').app.getPath('downloads'), fileName)
          require('fs').writeFileSync(filePath, image.toPNG())
          const dataUrl = image.toDataURL()
          win.webContents.send('browser-screenshot-taken', { dataUrl, filePath, fileName })
        } catch {}
      },
    }))
    menu.append(new MenuItem({ type: 'separator' }))
    menu.append(new MenuItem({
      label: '🔍 View Page Source',
      click: () => {
        const srcUrl = 'view-source:' + view.webContents.getURL()
        if (injectFn) createTab(win, srcUrl, profile, injectFn)
      },
    }))
    menu.append(new MenuItem({
      label: '🛠️ Inspect Element',
      click: () => {
        view.webContents.inspectElement(params.x, params.y)
      },
    }))

    menu.popup({ window: win })
  })

  // ── Handle proxy auth (SOCKS5 + HTTP) ──
  // Register credentials in the app-level map (app.on('login') handles SOCKS5 auth)
  // Also keep webContents-level handler as fallback for HTTP proxy auth challenges
  if (profile.proxy?.enabled && profile.proxy?.username && profile.proxy?.password) {
    const creds = { username: profile.proxy.username, password: profile.proxy.password }
    webContentsProxyAuth.set(view.webContents.id, creds)
    view.webContents.once('destroyed', () => {
      webContentsProxyAuth.delete(view.webContents.id)
    })
    // webContents-level fallback (HTTP proxy auth)
    view.webContents.on('login', (event: Electron.Event, _details: any, authInfo: Electron.AuthInfo, callback: (u: string, p: string) => void) => {
      if (authInfo.isProxy) {
        event.preventDefault()
        callback(creds.username, creds.password)
        console.log(`[SurBrowser] webContents proxy auth → ${authInfo.host}:${authInfo.port}`)
      }
    })
  }

  // ── Close suggestions overlay when user clicks on the page (BrowserView gets focus) ──
  // BrowserView is a native layer — clicking it doesn't trigger onBlur on the address bar input
  view.webContents.on('focus', () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('browser-view-focused')
    }
  })

  // Track navigation events
  view.webContents.on('did-navigate', (_, navUrl) => {
    updateTab(win, tabId, {
      url: navUrl,
      canGoBack: view.webContents.canGoBack(),
      canGoForward: view.webContents.canGoForward(),
    })
    if (navUrl && navUrl !== 'about:blank') {
      const hist = windowHistory.get(win.id) || []
      hist.push({ url: navUrl, title: view.webContents.getTitle() || navUrl, time: Date.now() })
      if (hist.length > 500) hist.shift()
      windowHistory.set(win.id, hist)
    }
  })

  view.webContents.on('did-navigate-in-page', (_, navUrl) => {
    updateTab(win, tabId, {
      url: navUrl,
      canGoBack: view.webContents.canGoBack(),
      canGoForward: view.webContents.canGoForward(),
    })
  })

  view.webContents.on('page-title-updated', (_, title) => {
    updateTab(win, tabId, { title: title || 'New Tab' })
  })

  view.webContents.on('page-favicon-updated', (_, favicons) => {
    if (favicons.length > 0) updateTab(win, tabId, { favicon: favicons[0] })
  })

  view.webContents.on('did-start-loading', () => {
    updateTab(win, tabId, { loading: true })
  })

  view.webContents.on('did-stop-loading', () => {
    updateTab(win, tabId, {
      loading: false,
      canGoBack: view.webContents.canGoBack(),
      canGoForward: view.webContents.canGoForward(),
    })
  })

  view.webContents.on('did-fail-load', (_, errorCode, errorDescription, validatedURL) => {
    // ── Error codes to silently ignore (transient / expected) ──
    const SILENT_CODES = [
      -3,   // ERR_ABORTED — user navigated away / redirect
      -6,   // ERR_FILE_NOT_FOUND — local file missing
      -100, // ERR_CONNECTION_CLOSED — transient TCP close
      -104, // ERR_CONNECTION_RESET — transient reset
      -27,  // ERR_BLOCKED_BY_CLIENT — extension/adblock blocked
      -20,  // ERR_BLOCKED_BY_RESPONSE — COEP/CORP block (expected)
    ]
    // Skip error page for special/internal URLs
    const isSpecialUrl = !validatedURL ||
      validatedURL === 'about:blank' ||
      validatedURL.startsWith('data:') ||
      validatedURL.startsWith('view-source:') ||
      validatedURL.startsWith('chrome:') ||
      validatedURL.startsWith('devtools:')

    if (SILENT_CODES.includes(errorCode) || isSpecialUrl) return

    {
      const prof = windowProfiles.get(win.id)
      const hasProxy = !!(prof?.proxy?.enabled && prof?.proxy?.host)
      // Only show proxy error for actual proxy-specific error codes
      const PROXY_CODES = [-130, -112, -15, -21]
      const isProxyError = hasProxy && (
        PROXY_CODES.includes(errorCode) ||
        errorDescription.toLowerCase().includes('proxy') ||
        errorDescription.toLowerCase().includes('tunnel')
      )

      const errorHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#07070f;color:#e2e8f0;font-family:Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;overflow:hidden}
.wrap{text-align:center;max-width:500px;padding:32px 24px}
.icon{font-size:52px;margin-bottom:18px;display:block}
h2{font-size:20px;font-weight:700;color:#f8fafc;margin-bottom:8px}
.url{font-size:11px;color:#475569;margin-bottom:12px;word-break:break-all;font-family:monospace;background:rgba(255,255,255,0.04);padding:6px 10px;border-radius:6px}
.code{font-size:11px;color:#334155;font-family:monospace;margin-bottom:18px}
.proxy-box{background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:12px;padding:14px 16px;margin-bottom:18px;text-align:left}
.proxy-title{font-size:12px;font-weight:700;color:#f59e0b;margin-bottom:8px;display:flex;align-items:center;gap:6px}
.proxy-row{font-size:11px;color:#94a3b8;font-family:monospace;margin-bottom:3px}
.proxy-row span{color:#e2e8f0}
.tips{background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.2);border-radius:10px;padding:12px 14px;margin-bottom:18px;text-align:left}
.tips-title{font-size:11px;font-weight:600;color:#818cf8;margin-bottom:6px}
.tips li{font-size:11px;color:#64748b;margin-left:14px;margin-bottom:3px}
.btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.btn{padding:9px 20px;border-radius:8px;border:none;font-size:13px;font-weight:600;cursor:pointer;transition:opacity 0.15s}
.btn-primary{background:linear-gradient(135deg,#7c3aed,#4f46e5);color:#fff}
.btn-secondary{background:rgba(255,255,255,0.08);color:#94a3b8;border:1px solid rgba(255,255,255,0.1)}
.btn:hover{opacity:0.85}
</style></head>
<body><div class="wrap">
  <span class="icon">${isProxyError ? '🔒' : '⚠️'}</span>
  <h2>${isProxyError ? 'Proxy Connection Failed' : 'Page Failed to Load'}</h2>
  <div class="url">${validatedURL}</div>
  <div class="code">${errorDescription} · code ${errorCode}</div>
  ${hasProxy ? `
  <div class="proxy-box">
    <div class="proxy-title">⚡ Proxy Info</div>
    <div class="proxy-row">Host: <span>${prof.proxy.host}:${prof.proxy.port}</span></div>
    <div class="proxy-row">Type: <span>${(prof.proxy.type || 'HTTP').toUpperCase()}</span></div>
    ${prof.proxy.username ? `<div class="proxy-row">Auth: <span>Username/Password required</span></div>` : ''}
    <div class="proxy-row" style="margin-top:6px;color:#ef4444">Status: <span style="color:#ef4444">❌ Connection failed</span></div>
  </div>
  <div class="tips">
    <div class="tips-title">💡 Kemungkinan penyebab:</div>
    <ul>
      <li>Proxy offline atau tidak aktif</li>
      <li>Port salah — cek kembali port proxy</li>
      <li>Tipe proxy salah (HTTP vs SOCKS5)</li>
      ${prof.proxy.username ? '<li>Username/password proxy salah</li>' : ''}
      <li>IP proxy diblokir oleh firewall</li>
    </ul>
  </div>` : `
  <div class="tips">
    <div class="tips-title">💡 Kemungkinan penyebab:</div>
    <ul>
      <li>Tidak ada koneksi internet</li>
      <li>URL tidak valid atau server down</li>
      <li>Firewall memblokir koneksi</li>
    </ul>
  </div>`}
  <div class="btns">
    <button class="btn btn-primary" onclick="location.reload()">↺ Retry</button>
    <button class="btn btn-secondary" onclick="history.back()">← Back</button>
  </div>
</div></body></html>`

      view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml)}`).catch(() => {})
    }
  })

  // Open new windows as new tabs (session already configured)
  view.webContents.setWindowOpenHandler(({ url: newUrl }) => {
    const injectFn = windowInjectFn.get(win.id)
    if (injectFn) createTab(win, newUrl, profile, injectFn)
    return { action: 'deny' }
  })

  const tabData: TabData = {
    id: tabId,
    title: 'New Tab',
    url: url || 'about:blank',
    favicon: '',
    loading: true,
    canGoBack: false,
    canGoForward: false,
  }

  tabs.set(tabId, { view, data: tabData })

  // Switch to this new tab
  switchTab(win, tabId)

  // Navigate
  view.webContents.loadURL(url || 'about:blank').catch(() => {})

  // Notify renderer
  win.webContents.send('browser-tabs-changed', getTabsData(win))
  win.webContents.send('browser-active-tab-changed', tabId)

  return tabId
}

function switchTab(win: BrowserWindow, tabId: string) {
  const tabs = windowTabs.get(win.id)!
  const currentActiveId = windowActiveTab.get(win.id)

  // Remove current BrowserView
  if (currentActiveId && currentActiveId !== tabId) {
    const currentTab = tabs.get(currentActiveId)
    if (currentTab) {
      try { win.removeBrowserView(currentTab.view) } catch {}
    }
  }

  // Add new BrowserView
  const tab = tabs.get(tabId)
  if (tab) {
    win.addBrowserView(tab.view)
    updateViewBounds(win, tab.view)
    windowActiveTab.set(win.id, tabId)
  }
}

function closeTab(win: BrowserWindow, tabId: string) {
  const tabs = windowTabs.get(win.id)!
  const tab = tabs.get(tabId)
  if (!tab) return

  const activeTabId = windowActiveTab.get(win.id)

  // Remove BrowserView
  try { win.removeBrowserView(tab.view) } catch {}
  try { (tab.view.webContents as any).destroy() } catch {}
  tabs.delete(tabId)

  // If this was the active tab, switch to another
  if (activeTabId === tabId) {
    const remainingTabs = Array.from(tabs.keys())
    if (remainingTabs.length > 0) {
      switchTab(win, remainingTabs[remainingTabs.length - 1])
      win.webContents.send('browser-active-tab-changed', remainingTabs[remainingTabs.length - 1])
    } else {
      // No more tabs - close window
      win.close()
      return
    }
  }

  win.webContents.send('browser-tabs-changed', getTabsData(win))
}

function updateTab(win: BrowserWindow, tabId: string, updates: Partial<TabData>) {
  const tabs = windowTabs.get(win.id)
  if (!tabs) return
  const tab = tabs.get(tabId)
  if (!tab) return
  tab.data = { ...tab.data, ...updates }
  // Guard: window may already be destroyed when tab events fire during close
  try {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('browser-tab-updated', tabId, updates)
    }
  } catch {}
}

function getTabsData(win: BrowserWindow): TabData[] {
  const tabs = windowTabs.get(win.id)
  if (!tabs) return []
  return Array.from(tabs.values()).map(t => t.data)
}

// ── IPC Handlers for Browser Window ──────────────────────────────────────────
export function setupBrowserIPC() {
  // Register app-level login handler for SOCKS5 proxy auth
  ensureAppLoginHandler()

  ipcMain.handle('browser-get-state', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return null
    return {
      tabs: getTabsData(win),
      activeTabId: windowActiveTab.get(win.id),
      profile: windowProfiles.get(win.id),
    }
  })

  ipcMain.on('browser-navigate', (event, url: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    if (!activeTabId) return
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId)
    if (!tab) return

    let navUrl = url.trim()
    if (!navUrl) return
    if (!navUrl.startsWith('http://') && !navUrl.startsWith('https://') && !navUrl.startsWith('about:') && !navUrl.startsWith('data:')) {
      if (navUrl.includes('.') && !navUrl.includes(' ') && !navUrl.startsWith('localhost')) {
        navUrl = 'https://' + navUrl
      } else {
        navUrl = `https://www.google.com/search?q=${encodeURIComponent(navUrl)}`
      }
    }
    tab.view.webContents.loadURL(navUrl).catch(() => {})
  })

  ipcMain.on('browser-go-back', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab?.view.webContents.canGoBack()) tab.view.webContents.goBack()
  })

  ipcMain.on('browser-go-forward', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab?.view.webContents.canGoForward()) tab.view.webContents.goForward()
  })

  ipcMain.on('browser-reload', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab) tab.view.webContents.reload()
  })

  ipcMain.on('browser-stop', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab) tab.view.webContents.stop()
  })

  ipcMain.on('browser-new-tab', async (event, url?: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const profile = windowProfiles.get(win.id)
    const injectFn = windowInjectFn.get(win.id)
    if (!profile || !injectFn) return
    // Session already configured — just create tab
    createTab(win, url || 'https://www.google.com', profile, injectFn)
  })

  ipcMain.on('browser-close-tab', (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    closeTab(win, tabId)
  })

  ipcMain.on('browser-switch-tab', (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    switchTab(win, tabId)
    win.webContents.send('browser-active-tab-changed', tabId)
    win.webContents.send('browser-tabs-changed', getTabsData(win))
  })

  ipcMain.on('browser-open-devtools', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab) tab.view.webContents.openDevTools()
  })

  ipcMain.on('browser-zoom', (event, factor: number) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab) tab.view.webContents.setZoomFactor(Math.max(0.25, Math.min(5, factor)))
  })

  ipcMain.on('browser-find', (event, text: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab && text) tab.view.webContents.findInPage(text)
  })

  ipcMain.on('browser-stop-find', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const activeTabId = windowActiveTab.get(win.id)
    const tabs = windowTabs.get(win.id)
    const tab = tabs?.get(activeTabId!)
    if (tab) tab.view.webContents.stopFindInPage('clearSelection')
  })

  ipcMain.on('browser-window-minimize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) win.minimize()
  })

  ipcMain.on('browser-window-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })

  ipcMain.on('browser-window-close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) win.close()
  })

  ipcMain.on('browser-mute-tab', (event, muted) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return
    const tid = windowActiveTab.get(win.id); if (!tid) return
    const tab = windowTabs.get(win.id)?.get(tid)
    if (tab) { tab.view.webContents.setAudioMuted(muted); win.webContents.send('browser-mute-changed', muted) }
  })
  ipcMain.handle('browser-screenshot', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return null
    const tid = windowActiveTab.get(win.id); if (!tid) return null
    const tab = windowTabs.get(win.id)?.get(tid); if (!tab) return null
    try {
      const image = await tab.view.webContents.capturePage()
      const fileName = 'screenshot-' + Date.now() + '.png'
      const filePath = path.join(app.getPath('downloads'), fileName)
      fs.writeFileSync(filePath, image.toPNG())
      const dataUrl = image.toDataURL()
      win.webContents.send('browser-screenshot-taken', { dataUrl, filePath, fileName })
      return { dataUrl, filePath, fileName }
    } catch(e) { return null }
  })
  ipcMain.on('browser-toggle-dark-mode', (event, enabled) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return
    windowDarkMode.set(win.id, enabled)
    const tid = windowActiveTab.get(win.id); if (!tid) return
    const tab = windowTabs.get(win.id)?.get(tid); if (!tab) return
    if (enabled) {
      tab.view.webContents.insertCSS('html{filter:invert(1) hue-rotate(180deg)!important}img,video,canvas,iframe{filter:invert(1) hue-rotate(180deg)!important}', { cssOrigin: 'user' }).catch(()=>{})
    } else { tab.view.webContents.reload() }
  })
  const AD_DOMAINS = ['doubleclick.net','googlesyndication.com','googleadservices.com','adnxs.com','amazon-adsystem.com','outbrain.com','taboola.com','criteo.com','rubiconproject.com','openx.net','pubmatic.com','appnexus.com','moatads.com','scorecardresearch.com','quantserve.com']
  ipcMain.on('browser-toggle-adblock', (event, enabled) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return
    windowAdBlock.set(win.id, enabled)
    win.webContents.send('browser-adblock-changed', enabled)
    const prof = windowProfiles.get(win.id)
    if (prof) {
      const ps = session.fromPartition('persist:stealth-profile-' + prof.id)
      if (enabled) { ps.webRequest.onBeforeRequest((d,cb) => cb({ cancel: AD_DOMAINS.some(x => d.url.includes(x)) })) }
      else { ps.webRequest.onBeforeRequest(null) }
    }
  })
  ipcMain.handle('browser-get-history', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return []
    return (windowHistory.get(win.id) || []).slice().reverse().slice(0,200)
  })
  ipcMain.on('browser-clear-history', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return
    windowHistory.set(win.id, []); win.webContents.send('browser-history-cleared')
  })
  ipcMain.handle('browser-get-cookies', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return []
    const tid = windowActiveTab.get(win.id); if (!tid) return []
    const tab = windowTabs.get(win.id)?.get(tid); if (!tab) return []
    try { return await tab.view.webContents.session.cookies.get({ url: tab.data.url }) } catch(e) { return [] }
  })
  ipcMain.handle('browser-clear-cookies', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return false
    const tid = windowActiveTab.get(win.id); if (!tid) return false
    const tab = windowTabs.get(win.id)?.get(tid); if (!tab) return false
    try { await tab.view.webContents.session.clearStorageData({ storages: ['cookies'] }); return true } catch(e) { return false }
  })
  ipcMain.handle('browser-inject-js', async (event, code) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return null
    const tid = windowActiveTab.get(win.id); if (!tid) return null
    const tab = windowTabs.get(win.id)?.get(tid); if (!tab) return null
    try { const r = await tab.view.webContents.executeJavaScript(code); return { success: true, result: JSON.stringify(r) } }
    catch(e) { return { success: false, error: e instanceof Error ? e.message : String(e) } }
  })
  ipcMain.on('browser-print', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return
    const tid = windowActiveTab.get(win.id); if (!tid) return
    const tab = windowTabs.get(win.id)?.get(tid)
    if (tab) tab.view.webContents.print()
  })
  ipcMain.handle('browser-get-downloads', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return []
    return (windowDownloads.get(win.id) || []).slice().reverse()
  })

  ipcMain.on('browser-set-header-height', (event, height: number) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    windowHeaderHeight.set(win.id, height)
    const activeTabId = windowActiveTab.get(win.id)
    if (activeTabId) {
      const tabs = windowTabs.get(win.id)
      const tab = tabs?.get(activeTabId)
      if (tab) updateViewBounds(win, tab.view)
    }
  })

  // ── Right margin: shrink BrowserView width for right-side dropdowns (no top gap) ──
  ipcMain.on('browser-set-view-right-margin', (event, margin: number) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    windowRightMargin.set(win.id, Math.max(0, margin))
    const activeTabId = windowActiveTab.get(win.id)
    if (activeTabId) {
      const tabs = windowTabs.get(win.id)
      const tab = tabs?.get(activeTabId)
      if (tab) updateViewBounds(win, tab.view)
    }
  })

  // ── FP Checker Overlay: child BrowserWindow that floats above BrowserView ──
  ipcMain.handle('browser-open-fp-checker-overlay', async (event, rect: { x: number; y: number; width: number; height: number }) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return

    // Toggle: close if already open
    const existing = fpOverlays.get(win.id)
    if (existing && !existing.isDestroyed()) {
      existing.close()
      fpOverlays.delete(win.id)
      return
    }

    const items = [
      { label: '🌐 BrowserLeaks', url: 'https://browserleaks.com/javascript' },
      { label: '🔬 PixelScan', url: 'https://pixelscan.net' },
      { label: '👻 CreepJS', url: 'https://abrahamjuliot.github.io/creepjs/' },
      { label: '📡 WebRTC Leak Test', url: 'https://browserleaks.com/webrtc' },
      { label: '🖼️ Canvas Fingerprint', url: 'https://browserleaks.com/canvas' },
      { label: '🔊 Audio Fingerprint', url: 'https://browserleaks.com/audio' },
      { label: '🖥️ Screen & Fonts', url: 'https://browserleaks.com/fonts' },
      { label: '🌍 IP & Geo Check', url: 'https://browserleaks.com/ip' },
    ]

    // Write preload script to temp dir
    const preloadPath = path.join(app.getPath('temp'), 'surbrowser-fp-preload.js')
    fs.writeFileSync(preloadPath, `
const { ipcRenderer } = require('electron')
window.fpSelect = (url) => ipcRenderer.send('fp-overlay-select', url)
window.fpClose = () => ipcRenderer.send('fp-overlay-close')
`)

    const overlayW = 224
    const overlayH = items.length * 36 + 8
    const winBounds = win.getBounds()
    // Position below the FP button, aligned to right edge
    const ox = winBounds.x + Math.round(rect.x) + Math.round(rect.width) - overlayW
    const oy = winBounds.y + Math.round(rect.y) + Math.round(rect.height) + 4

    const overlay = new BrowserWindow({
      parent: win,
      width: overlayW,
      height: overlayH,
      x: Math.max(winBounds.x, ox),
      y: oy,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: false,
        preload: preloadPath,
      },
    })

    fpOverlays.set(win.id, overlay)

    // IPC handlers for this overlay (cleaned up on close)
    const onSelect = (_: any, url: string) => {
      if (!overlay.isDestroyed()) overlay.close()
      const injectFn = windowInjectFn.get(win.id)
      const profile = windowProfiles.get(win.id)
      if (injectFn && profile && !win.isDestroyed()) {
        createTab(win, url, profile, injectFn)
      }
    }
    const onClose = () => {
      if (!overlay.isDestroyed()) overlay.close()
    }
    ipcMain.on('fp-overlay-select', onSelect)
    ipcMain.on('fp-overlay-close', onClose)

    overlay.on('closed', () => {
      ipcMain.removeListener('fp-overlay-select', onSelect)
      ipcMain.removeListener('fp-overlay-close', onClose)
      fpOverlays.delete(win.id)
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('browser-fp-overlay-closed')
      }
    })

    // Close overlay when overlay itself loses focus (user clicks elsewhere)
    overlay.on('blur', () => {
      if (!overlay.isDestroyed()) overlay.close()
    })

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 100%; height: 100%; overflow: hidden; }
body {
  background: #0d0d20;
  border: 1px solid rgba(16,185,129,0.35);
  border-radius: 10px;
  font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif;
  box-shadow: 0 8px 32px rgba(0,0,0,0.85);
}
button {
  display: block; width: 100%;
  padding: 9px 14px;
  background: transparent; border: none;
  border-bottom: 1px solid rgba(255,255,255,0.05);
  color: #e0fff0; font-size: 12px;
  text-align: left; cursor: pointer;
  transition: background 0.12s;
  -webkit-app-region: no-drag;
}
button:last-child { border-bottom: none; }
button:hover { background: rgba(16,185,129,0.14); }
</style>
</head>
<body>
${items.map(item => `<button onclick="window.fpSelect('${item.url}')">${item.label}</button>`).join('\n')}
</body>
</html>`

    overlay.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    overlay.once('ready-to-show', () => overlay.show())
  })

  // ── More Menu: native popup (appears above BrowserView, no gap) ──────────
  ipcMain.handle('browser-show-more-menu', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return

    const send = (action: string) => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('browser-more-menu-action', action)
      }
    }

    const menu = new Menu()
    menu.append(new MenuItem({ label: '📸 Screenshot', click: () => send('screenshot') }))
    menu.append(new MenuItem({ label: '🕐 History\tCtrl+H', click: () => send('history') }))
    menu.append(new MenuItem({ label: '⬇️ Downloads', click: () => send('downloads') }))
    menu.append(new MenuItem({ label: '🍪 Cookie Manager', click: () => send('cookies') }))
    menu.append(new MenuItem({ label: '</> Inject JavaScript', click: () => send('inject-js') }))
    menu.append(new MenuItem({ label: '🤖 Automation Studio\tCtrl+Q', click: () => send('automation') }))
    menu.append(new MenuItem({ type: 'separator' }))
    menu.append(new MenuItem({ label: '📤 Sync Bookmarks to Profiles', click: () => send('sync-bookmarks') }))
    menu.append(new MenuItem({ label: '🖨️ Print\tCtrl+P', click: () => send('print') }))
    menu.popup({ window: win })
  })

  // ── Address Bar Suggestions Overlay ──────────────────────────────────────
  const suggestionOverlays = new Map<number, BrowserWindow>()
  // Store blur cleanup per window to prevent listener accumulation
  const suggestionBlurCleanup = new Map<number, () => void>()

  ipcMain.handle('browser-open-suggestions-overlay', async (event, rect: { x: number; y: number; width: number; height: number }, suggestions: Array<{ url: string; title: string }>) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return

    // ── CRITICAL: Remove old blur listener BEFORE closing old overlay ──
    // Without this, listeners accumulate and address bar eventually breaks
    const oldBlurCleanup = suggestionBlurCleanup.get(win.id)
    if (oldBlurCleanup) oldBlurCleanup()

    // Close existing
    const existing = suggestionOverlays.get(win.id)
    if (existing && !existing.isDestroyed()) existing.close()

    if (!suggestions || suggestions.length === 0) return

    const overlayW = Math.round(rect.width)
    const itemH = 52
    const overlayH = Math.min(suggestions.length * itemH + 8, 6 * itemH + 8)
    const winBounds = win.getBounds()
    const ox = winBounds.x + Math.round(rect.x)
    const oy = winBounds.y + Math.round(rect.y) + Math.round(rect.height) + 2

    // Write preload
    const preloadPath = path.join(app.getPath('temp'), 'surbrowser-sugg-preload.js')
    fs.writeFileSync(preloadPath, `
const { ipcRenderer } = require('electron')
window.suggSelect = (url) => ipcRenderer.send('sugg-overlay-select', url)
window.suggClose = () => ipcRenderer.send('sugg-overlay-close')
`)

    const overlay = new BrowserWindow({
      parent: win,
      width: overlayW,
      height: overlayH,
      x: Math.max(winBounds.x, ox),
      y: oy,
      frame: false,
      transparent: false,
      // NO alwaysOnTop — child window is naturally above parent (BrowserView included)
      // alwaysOnTop:true would make it cover ALL apps (VSCode, etc.) which is wrong
      skipTaskbar: true,
      resizable: false,
      movable: false,
      focusable: false,  // don't steal focus from address bar (prevents flicker)
      show: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false,
        preload: preloadPath,
      },
    })

    suggestionOverlays.set(win.id, overlay)

    const onSelect = (_: any, url: string) => {
      if (!overlay.isDestroyed()) overlay.close()
      if (!win.isDestroyed()) win.webContents.send('browser-suggestion-selected', url)
    }
    const onClose = () => { if (!overlay.isDestroyed()) overlay.close() }
    ipcMain.on('sugg-overlay-select', onSelect)
    ipcMain.on('sugg-overlay-close', onClose)

    // Close when parent window loses focus (user switches to another app)
    const onWinBlur = () => { if (!overlay.isDestroyed()) overlay.close() }
    win.on('blur', onWinBlur)

    // Store cleanup function — called when overlay closes OR when new overlay opens
    const blurCleanup = () => {
      win.removeListener('blur', onWinBlur)
      suggestionBlurCleanup.delete(win.id)
    }
    suggestionBlurCleanup.set(win.id, blurCleanup)

    overlay.on('closed', () => {
      ipcMain.removeListener('sugg-overlay-select', onSelect)
      ipcMain.removeListener('sugg-overlay-close', onClose)
      blurCleanup()  // remove blur listener + cleanup map entry
      suggestionOverlays.delete(win.id)
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('browser-suggestions-overlay-closed')
      }
    })
    // Overlay is closed by: onSelect, onClose (IPC), address bar onBlur, onViewFocused, or win blur

    const items = suggestions.slice(0, 6).map(s => {
      const title = s.title || s.url
      const displayUrl = (() => { try { const u = new URL(s.url); return u.hostname + (u.pathname !== '/' ? u.pathname : '') } catch { return s.url } })()
      return `<button onclick="window.suggSelect('${s.url.replace(/'/g, "\\'")}')" class="item">
  <div class="favicon-wrap"><img src="https://${(() => { try { return new URL(s.url).hostname } catch { return '' } })()}/favicon.ico" onerror="this.style.display='none'" class="fav"/><span class="fav-fallback">🌐</span></div>
  <div class="info"><div class="title">${title.substring(0, 60)}</div><div class="url">${displayUrl}</div></div>
</button>`
    }).join('')

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;overflow:hidden}
body{background:#fff;border:1px solid #e0e0e0;border-top:none;border-radius:0 0 8px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.15)}
.item{display:flex;align-items:center;width:100%;padding:8px 12px;background:transparent;border:none;border-bottom:1px solid #f0f0f0;cursor:pointer;text-align:left;gap:10px;transition:background 0.1s;-webkit-app-region:no-drag}
.item:last-child{border-bottom:none}
.item:hover{background:#f5f5f5}
.favicon-wrap{width:20px;height:20px;flex-shrink:0;position:relative;display:flex;align-items:center;justify-content:center}
.fav{width:16px;height:16px;object-fit:contain}
.fav-fallback{font-size:14px;position:absolute}
.info{flex:1;min-width:0}
.title{font-size:13px;color:#202124;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.url{font-size:11px;color:#5f6368;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
</style></head><body>${items}</body></html>`

    overlay.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    overlay.once('ready-to-show', () => overlay.show())
  })

  ipcMain.handle('browser-close-suggestions-overlay', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const existing = suggestionOverlays.get(win.id)
    if (existing && !existing.isDestroyed()) existing.close()
  })

  ipcMain.handle('browser-update-suggestions-overlay', async (event, suggestions: Array<{ url: string; title: string }>) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const existing = suggestionOverlays.get(win.id)
    if (!existing || existing.isDestroyed()) return

    const items = suggestions.slice(0, 6).map(s => {
      const title = s.title || s.url
      const displayUrl = (() => { try { const u = new URL(s.url); return u.hostname + (u.pathname !== '/' ? u.pathname : '') } catch { return s.url } })()
      return `<button onclick="window.suggSelect('${s.url.replace(/'/g, "\\'")}')" class="item">
  <div class="favicon-wrap"><img src="https://${(() => { try { return new URL(s.url).hostname } catch { return '' } })()}/favicon.ico" onerror="this.style.display='none'" class="fav"/><span class="fav-fallback">🌐</span></div>
  <div class="info"><div class="title">${title.substring(0, 60)}</div><div class="url">${displayUrl}</div></div>
</button>`
    }).join('')

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;overflow:hidden}
body{background:#fff;border:1px solid #e0e0e0;border-top:none;border-radius:0 0 8px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.15)}
.item{display:flex;align-items:center;width:100%;padding:8px 12px;background:transparent;border:none;border-bottom:1px solid #f0f0f0;cursor:pointer;text-align:left;gap:10px;transition:background 0.1s;-webkit-app-region:no-drag}
.item:last-child{border-bottom:none}
.item:hover{background:#f5f5f5}
.favicon-wrap{width:20px;height:20px;flex-shrink:0;position:relative;display:flex;align-items:center;justify-content:center}
.fav{width:16px;height:16px;object-fit:contain}
.fav-fallback{font-size:14px;position:absolute}
.info{flex:1;min-width:0}
.title{font-size:13px;color:#202124;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.url{font-size:11px;color:#5f6368;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
</style></head><body>${items}</body></html>`

    existing.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    // Resize to fit
    const itemH = 52
    const newH = Math.min(suggestions.length * itemH + 8, 6 * itemH + 8)
    existing.setSize(existing.getSize()[0], newH)
  })

  // ── Automation IPC ────────────────────────────────────────────────────────
  ipcMain.handle('browser-automation-click', async (event, selector: string) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    try {
      const r = await tab.view.webContents.executeJavaScript(`(function(){var el=document.querySelector(${JSON.stringify(selector)});if(!el)return{success:false,error:'Element not found: '+${JSON.stringify(selector)}};el.click();return{success:true,tag:el.tagName,text:el.textContent?.substring(0,50)};})()`)
      return r
    } catch(e: any) { return { success: false, error: e.message } }
  })

  ipcMain.handle('browser-automation-type', async (event, selector: string, text: string) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    try {
      const r = await tab.view.webContents.executeJavaScript(`(function(){var el=document.querySelector(${JSON.stringify(selector)});if(!el)return{success:false,error:'Element not found: '+${JSON.stringify(selector)}};el.focus();el.value=${JSON.stringify(text)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return{success:true};})()`)
      return r
    } catch(e: any) { return { success: false, error: e.message } }
  })

  ipcMain.handle('browser-automation-wait', async (event, selector: string, timeout: number = 5000) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    const start = Date.now()
    while (Date.now() - start < timeout) {
      try {
        const found = await tab.view.webContents.executeJavaScript(`!!document.querySelector(${JSON.stringify(selector)})`)
        if (found) return { success: true, elapsed: Date.now() - start }
      } catch {}
      await new Promise(r => setTimeout(r, 200))
    }
    return { success: false, error: `Timeout: element "${selector}" not found after ${timeout}ms` }
  })

  ipcMain.handle('browser-automation-scroll', async (event, x: number, y: number) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    try {
      await tab.view.webContents.executeJavaScript(`window.scrollBy(${x},${y})`)
      return { success: true }
    } catch(e: any) { return { success: false, error: e.message } }
  })

  ipcMain.handle('browser-automation-get-text', async (event, selector: string) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    try {
      const r = await tab.view.webContents.executeJavaScript(`(function(){var el=document.querySelector(${JSON.stringify(selector)});if(!el)return{success:false,error:'Not found'};return{success:true,text:el.textContent||el.value||''};})()`)
      return r
    } catch(e: any) { return { success: false, error: e.message } }
  })

  ipcMain.handle('browser-automation-navigate', async (event, url: string) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false, error: 'No window' }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false, error: 'No active tab' }
    try {
      let navUrl = url.trim()
      if (!navUrl.startsWith('http://') && !navUrl.startsWith('https://')) navUrl = 'https://' + navUrl
      await tab.view.webContents.loadURL(navUrl)
      return { success: true }
    } catch(e: any) { return { success: false, error: e.message } }
  })

  ipcMain.handle('browser-automation-screenshot', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender); if (!win) return { success: false }
    const tid = windowActiveTab.get(win.id); const tab = windowTabs.get(win.id)?.get(tid!); if (!tab) return { success: false }
    try {
      const img = await tab.view.webContents.capturePage()
      return { success: true, dataUrl: img.toDataURL() }
    } catch(e: any) { return { success: false, error: e.message } }
  })

  // ── Cookie Export (all cookies for current profile session) ──────────────
  ipcMain.handle('browser-export-cookies', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { success: false, error: 'No window' }
    const prof = windowProfiles.get(win.id)
    if (!prof) return { success: false, error: 'No profile' }
    try {
      const ses = session.fromPartition(`persist:stealth-profile-${prof.id}`)
      const cookies = await ses.cookies.get({})
      return { success: true, cookies, profileName: prof.name, profileId: prof.id }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  // ── Cookie Import (set cookies into current profile session) ─────────────
  ipcMain.handle('browser-import-cookies', async (event, cookies: any[]) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { success: false, error: 'No window' }
    const prof = windowProfiles.get(win.id)
    if (!prof) return { success: false, error: 'No profile' }
    try {
      const ses = session.fromPartition(`persist:stealth-profile-${prof.id}`)
      let imported = 0
      let failed = 0
      for (const cookie of cookies) {
        try {
          const domain = (cookie.domain || '').replace(/^\./, '')
          if (!domain) { failed++; continue }
          await ses.cookies.set({
            url: `${cookie.secure ? 'https' : 'http'}://${domain}`,
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path || '/',
            secure: cookie.secure || false,
            httpOnly: cookie.httpOnly || false,
            expirationDate: cookie.expirationDate,
            sameSite: (cookie.sameSite as any) || 'no_restriction',
          })
          imported++
        } catch { failed++ }
      }
      return { success: true, imported, failed }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
}
