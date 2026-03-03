import { app, shell, BrowserWindow, ipcMain, nativeTheme, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import * as fs from 'fs'
import * as path from 'path'
import * as http from 'http'
import * as net from 'net'
import { spawn, ChildProcess } from 'child_process'
import { v4 as uuidv4 } from 'uuid'
import { openBuiltInBrowser, setupBrowserIPC, notifyThemeChange } from './browser-window'

// Suppress Electron GPU shader cache errors (harmless but noisy)
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache')
app.commandLine.appendSwitch('disable-gpu-program-cache')
app.commandLine.appendSwitch('disable-software-rasterizer')
// NOTE: Do NOT add disable-http-cache or disk-cache-size=0 here —
// those flags corrupt Chromium's quota database (IndexedDB/localStorage)

// ─── Data Storage ────────────────────────────────────────────────────────────
const dataDir = path.join(app.getPath('userData'), 'surbrowser-data')
const profilesFile = path.join(dataDir, 'profiles.json')
const proxiesFile = path.join(dataDir, 'proxies.json')
const settingsFile = path.join(dataDir, 'settings.json')

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
}

function readJSON(file: string, defaultValue: any = []) {
  try {
    if (!fs.existsSync(file)) return defaultValue
    return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch { return defaultValue }
}

function writeJSON(file: string, data: any) {
  ensureDataDir()
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8')
}

// ─── Running Browsers & Local Proxies ────────────────────────────────────────
const runningBrowsers = new Map<string, ChildProcess>()
const localProxyServers = new Map<string, http.Server>()

// ─── Find Chrome ─────────────────────────────────────────────────────────────
function findChromePath(): string | null {
  // ── Priority 1: Bundled Chromium in chrome-win/ folder ──
  // Check multiple possible locations relative to the app
  const bundledCandidates: string[] = []
  if (process.platform === 'win32') {
    bundledCandidates.push(
      // Development: out/main/index.js → ../../chrome-win/chrome.exe
      path.join(__dirname, '../../chrome-win/chrome.exe'),
      // One level up (in case of different build output)
      path.join(__dirname, '../../../chrome-win/chrome.exe'),
      // Relative to app root
      path.join(app.getAppPath(), 'chrome-win/chrome.exe'),
      // Absolute path in project (fallback for dev)
      path.resolve(process.cwd(), 'chrome-win/chrome.exe'),
    )
  } else if (process.platform === 'darwin') {
    bundledCandidates.push(
      path.join(__dirname, '../../chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
      path.join(app.getAppPath(), 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
    )
  } else {
    bundledCandidates.push(
      path.join(__dirname, '../../chrome-linux/chrome'),
      path.join(app.getAppPath(), 'chrome-linux/chrome'),
    )
  }

  for (const p of bundledCandidates) {
    if (fs.existsSync(p)) return p
  }

  // ── Priority 2: System-installed browsers ──
  const systemPaths: string[] = []
  if (process.platform === 'win32') {
    systemPaths.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    )
  } else if (process.platform === 'darwin') {
    systemPaths.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    )
  } else {
    systemPaths.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
      '/snap/bin/chromium',
    )
  }
  for (const p of systemPaths) { if (fs.existsSync(p)) return p }
  return null
}

// ─── Check if path is bundled Chromium ───────────────────────────────────────
function isBundledChromium(chromePath: string): boolean {
  return chromePath.includes('chrome-win') || chromePath.includes('chrome-mac') || chromePath.includes('chrome-linux')
}

// ─── Write Chrome Preferences (Language + Timezone) ──────────────────────────
function writeChromePreferences(profileDataDir: string, profile: any) {
  const defaultDir = path.join(profileDataDir, 'Default')
  if (!fs.existsSync(defaultDir)) fs.mkdirSync(defaultDir, { recursive: true })

  const prefsFile = path.join(defaultDir, 'Preferences')
  let prefs: any = {}
  if (fs.existsSync(prefsFile)) {
    try { prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf-8')) } catch {}
  }

  const lang = profile.fingerprint?.language
  if (lang) {
    // Chrome reads accept_languages from intl section
    prefs.intl = prefs.intl || {}
    prefs.intl.accept_languages = `${lang},${lang.split('-')[0]};q=0.9`
    prefs.intl.selected_languages = lang

    // Suppress translate bar for spoofed language
    prefs.translate_blocked_languages = [lang.split('-')[0]]
    prefs.translate_site_blacklist_with_time = prefs.translate_site_blacklist_with_time || {}
  }

  // Suppress first-run / welcome pages
  prefs.browser = prefs.browser || {}
  prefs.browser.has_seen_welcome_page = true
  prefs.browser.show_home_button = false

  prefs.profile = prefs.profile || {}
  prefs.profile.content_settings = prefs.profile.content_settings || {}

  // Disable password save prompt
  prefs.credentials_enable_service = false
  prefs.profile.password_manager_enabled = false

  fs.writeFileSync(prefsFile, JSON.stringify(prefs, null, 2))
}

// ─── SOCKS5 Tunnel Proxy for external Chrome (HTTP→SOCKS5 bridge) ─────────────
function createSocks5TunnelForChrome(proxy: {
  host: string; port: string | number
  username?: string; password?: string
}): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()
    const socksPort = parseInt(String(proxy.port))

    // Helper: raw SOCKS5 client connection
    function socks5Connect(targetHost: string, targetPort: number): Promise<net.Socket> {
      return new Promise((res, rej) => {
        const sock = net.connect(socksPort, proxy.host)
        sock.setTimeout(15000)
        const hasAuth = !!(proxy.username && proxy.password)

        sock.once('connect', () => {
          sock.write(hasAuth
            ? Buffer.from([0x05, 0x02, 0x00, 0x02])
            : Buffer.from([0x05, 0x01, 0x00]))
        })

        let state = 'greeting'
        let buf = Buffer.alloc(0)

        const onData = (chunk: Buffer) => {
          buf = Buffer.concat([buf, chunk])
          if (state === 'greeting') {
            if (buf.length < 2) return
            if (buf[0] !== 0x05) { cleanup(new Error('Not SOCKS5')); return }
            const method = buf[1]; buf = buf.slice(2)
            if (method === 0xFF) { cleanup(new Error('SOCKS5: no acceptable auth methods')); return }
            if (method === 0x02 && hasAuth) {
              const u = Buffer.from(proxy.username!), p = Buffer.from(proxy.password!)
              const auth = Buffer.allocUnsafe(3 + u.length + p.length)
              auth[0] = 0x01; auth[1] = u.length; u.copy(auth, 2)
              auth[2 + u.length] = p.length; p.copy(auth, 3 + u.length)
              sock.write(auth); state = 'auth'
            } else { sendConn() }
          } else if (state === 'auth') {
            if (buf.length < 2) return
            if (buf[1] !== 0x00) { cleanup(new Error('SOCKS5 auth failed')); return }
            buf = buf.slice(2); sendConn()
          } else if (state === 'connect') {
            if (buf.length < 10) return
            if (buf[0] !== 0x05 || buf[1] !== 0x00) { cleanup(new Error(`SOCKS5 connect failed (${buf[1]})`)); return }
            sock.removeListener('data', onData); sock.setTimeout(0); res(sock)
          }
        }

        function sendConn() {
          const h = Buffer.from(targetHost)
          const r = Buffer.allocUnsafe(7 + h.length)
          r[0] = 0x05; r[1] = 0x01; r[2] = 0x00; r[3] = 0x03
          r[4] = h.length; h.copy(r, 5); r.writeUInt16BE(targetPort, 5 + h.length)
          sock.write(r); state = 'connect'
        }

        function cleanup(err: Error) { sock.removeListener('data', onData); sock.destroy(); rej(err) }
        sock.on('data', onData)
        sock.on('error', cleanup)
        sock.on('timeout', () => cleanup(new Error('SOCKS5 timeout')))
      })
    }

    // HTTPS CONNECT → SOCKS5
    server.on('connect', (req, clientSocketRaw, head) => {
      const clientSocket = clientSocketRaw as net.Socket
      clientSocket.setNoDelay(true)
      const parts = (req.url || '').split(':')
      const tHost = parts[0], tPort = parseInt(parts[1] || '443')

      socks5Connect(tHost, tPort).then(socksSocket => {
        socksSocket.setNoDelay(true)
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head && head.length > 0) socksSocket.write(head)
        clientSocket.pipe(socksSocket); socksSocket.pipe(clientSocket)
        const cleanup = () => { try { clientSocket.destroy() } catch {} try { socksSocket.destroy() } catch {} }
        clientSocket.on('error', cleanup); socksSocket.on('error', cleanup)
        clientSocket.on('close', () => { try { socksSocket.destroy() } catch {} })
        socksSocket.on('close', () => { try { clientSocket.destroy() } catch {} })
      }).catch(() => {
        try { clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n'); clientSocket.destroy() } catch {}
      })
    })

    // Plain HTTP → SOCKS5
    server.on('request', (req, res) => {
      try {
        const urlObj = new URL(req.url || '', `http://${req.headers.host}`)
        const tHost = urlObj.hostname, tPort = parseInt(urlObj.port || '80')
        socks5Connect(tHost, tPort).then(socksSocket => {
          const reqPath = urlObj.pathname + urlObj.search
          const hdrs = Object.entries(req.headers)
            .filter(([k]) => k.toLowerCase() !== 'proxy-connection')
            .map(([k, v]) => `${k}: ${v}`).join('\r\n')
          socksSocket.write(`${req.method} ${reqPath} HTTP/1.1\r\n${hdrs}\r\n\r\n`)
          req.pipe(socksSocket); socksSocket.pipe(res as any)
          const cleanup = () => { try { socksSocket.destroy() } catch {} try { res.destroy() } catch {} }
          socksSocket.on('error', cleanup); res.on('close', cleanup)
        }).catch(() => { try { res.writeHead(502); res.end('SOCKS5 error') } catch {} })
      } catch { try { res.writeHead(502); res.end('Bad request') } catch {} }
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo
      resolve({ server, port: addr.port })
    })
  })
}

// ─── Local Proxy Server (handles proxy auth automatically) ───────────────────
function createLocalProxy(proxy: {
  host: string; port: string
  username?: string; password?: string; type: string
}): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()

    const authHeader = (proxy.username && proxy.password)
      ? `Basic ${Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64')}`
      : null

    // ── HTTP requests ──
    server.on('request', (req, res) => {
      const options: http.RequestOptions = {
        host: proxy.host,
        port: parseInt(proxy.port),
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

    // ── HTTPS CONNECT tunneling ──
    server.on('connect', (req, clientSocket, head) => {
      const proxySocket = net.connect(parseInt(proxy.port), proxy.host, () => {
        let connectStr = `CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\n`
        if (authHeader) connectStr += `Proxy-Authorization: ${authHeader}\r\n`
        connectStr += '\r\n'
        proxySocket.write(connectStr)
      })

      let headersDone = false
      let buf = Buffer.alloc(0)

      proxySocket.on('data', (data) => {
        if (!headersDone) {
          buf = Buffer.concat([buf, data])
          const end = buf.indexOf('\r\n\r\n')
          if (end !== -1) {
            headersDone = true
            const headerStr = buf.slice(0, end).toString()
            if (headerStr.includes('200')) {
              clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
              const remaining = buf.slice(end + 4)
              if (remaining.length > 0) clientSocket.write(remaining)
              if (head.length > 0) proxySocket.write(head)
              clientSocket.pipe(proxySocket)
              proxySocket.pipe(clientSocket)
            } else {
              clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n')
              clientSocket.end(); proxySocket.end()
            }
          }
        }
      })

      proxySocket.on('error', () => {
        try { clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n'); clientSocket.end() } catch {}
      })
      clientSocket.on('error', () => { try { proxySocket.end() } catch {} })
      proxySocket.on('end', () => { try { clientSocket.end() } catch {} })
      clientSocket.on('end', () => { try { proxySocket.end() } catch {} })
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo
      resolve({ server, port: addr.port })
    })
  })
}

// ─── Build Fingerprint Injection Script ──────────────────────────────────────
// IMPORTANT: This string is executed as plain JavaScript — NO TypeScript syntax allowed!
function buildInjectScript(fp: any): string {
  return `
(function() {
  'use strict';
  var fp = ${JSON.stringify(fp)};

  // ── Seeded PRNG (LCG) — deterministic noise per profile ──
  var _seed = (fp.noiseSeed || 123456789) >>> 0;
  function seededRand() {
    _seed = (Math.imul(1664525, _seed) + 1013904223) >>> 0;
    return _seed / 4294967296;
  }

  // ── Make Function.prototype.toString return [native code] for our overrides ──
  // This prevents masking detection by tools like PixelScan
  try {
    var _nativeToString = Function.prototype.toString;
    var _spoofedFns = new WeakSet();
    var _toStringOverride = function toString() {
      if (_spoofedFns.has(this)) {
        var _name = this.name || '';
        return 'function ' + _name + '() { [native code] }';
      }
      return _nativeToString.call(this);
    };
    _spoofedFns.add(_toStringOverride);
    Object.defineProperty(Function.prototype, 'toString', {
      value: _toStringOverride,
      configurable: true,
      writable: true,
      enumerable: false
    });
  } catch(e) {}

  // ── def: override on prototype for stealth (not on instance) ──
  function def(obj, prop, val) {
    try {
      var getter = function() { return val; };
      try { _spoofedFns.add(getter); } catch(e2) {}
      Object.defineProperty(obj, prop, {
        get: getter,
        configurable: true,
        enumerable: true
      });
    } catch(e) {}
  }

  // ── defProto: override on Navigator.prototype for maximum stealth ──
  function defProto(prop, val) {
    try {
      var getter = function() { return val; };
      try { _spoofedFns.add(getter); } catch(e2) {}
      Object.defineProperty(Navigator.prototype, prop, {
        get: getter,
        configurable: true,
        enumerable: true
      });
    } catch(e) {}
  }

  // ── Remove Electron/automation indicators ──
  try {
    // Hide window.process (Electron exposes Node.js process)
    if (typeof window.process !== 'undefined') {
      Object.defineProperty(window, 'process', {
        get: function() { return undefined; },
        configurable: true,
        enumerable: false
      });
    }
  } catch(e) {}
  try {
    // Hide window.require (Electron may expose this)
    if (typeof window.require !== 'undefined') {
      Object.defineProperty(window, 'require', {
        get: function() { return undefined; },
        configurable: true,
        enumerable: false
      });
    }
  } catch(e) {}

  // ── Navigator basics — override on prototype for stealth ──
  if (fp.userAgent)            defProto('userAgent', fp.userAgent);
  if (fp.userAgent)            defProto('appVersion', fp.userAgent.replace('Mozilla/', ''));
  if (fp.vendor !== undefined) defProto('vendor', fp.vendor || 'Google Inc.');
  if (fp.platform)             defProto('platform', fp.platform);
  if (fp.language) {
    defProto('language', fp.language);
    defProto('languages', Object.freeze([fp.language, fp.language.split('-')[0]]));
  }
  if (fp.hardwareConcurrency) {
    // Add ±1 noise for more natural variation (websites expect slight inconsistency)
    var _hcNoise = (_seed % 3) - 1; // -1, 0, or +1 based on seed
    var _hcFinal = Math.max(2, Math.min(32, fp.hardwareConcurrency + _hcNoise));
    defProto('hardwareConcurrency', _hcFinal);
  }
  if (fp.deviceMemory)        defProto('deviceMemory', fp.deviceMemory);
  if (fp.doNotTrack !== undefined) defProto('doNotTrack', fp.doNotTrack ? '1' : '0');

  // ── Fix webdriver: set to false on prototype (not undefined) ──
  // Electron sets navigator.webdriver = true; we override it on the prototype
  try {
    defProto('webdriver', false);
    // Also try to delete from the instance
    try { delete navigator.webdriver; } catch(e2) {}
  } catch(e) {}

  // ── maxTouchPoints: 0 for desktop, 5 for mobile emulation ──
  defProto('maxTouchPoints', (fp.mobileEmulation && fp.mobileEmulation.enabled) ? 5 : 0);

  // ── Additional Navigator properties (Camoufox-inspired) ──
  defProto('productSub', '20030107');  // Chrome always returns this
  defProto('vendorSub', '');           // Chrome always returns empty
  defProto('pdfViewerEnabled', true);  // Chrome has built-in PDF viewer
  defProto('onLine', true);            // Always online
  defProto('cookieEnabled', true);     // Cookies enabled

  // ── navigator.globalPrivacyControl (based on DNT setting) ──
  try {
    if (fp.doNotTrack) {
      defProto('globalPrivacyControl', true);
    }
  } catch(e) {}

  // ── navigator.oscpu (OS-specific, used by Firefox but checked by some sites) ──
  try {
    var _oscpu = undefined;
    if (fp.platform) {
      if (fp.platform.indexOf('Win') !== -1) _oscpu = 'Windows NT 10.0; Win64; x64';
      else if (fp.platform.indexOf('Mac') !== -1) _oscpu = 'Intel Mac OS X 10.15';
      else if (fp.platform.indexOf('Linux') !== -1) _oscpu = 'Linux x86_64';
    }
    if (_oscpu) defProto('oscpu', _oscpu);
  } catch(e) {}

  // ── navigator.javaEnabled() — always false ──
  try {
    Object.defineProperty(Navigator.prototype, 'javaEnabled', {
      value: function() { return false; },
      configurable: true, writable: true
    });
  } catch(e) {}

  // ── navigator.keyboard (Keyboard Layout API — prevent layout fingerprinting) ──
  try {
    if (navigator.keyboard) {
      Object.defineProperty(navigator.keyboard, 'getLayoutMap', {
        value: function() { return Promise.resolve(new Map()); },
        configurable: true, writable: true
      });
    }
  } catch(e) {}

  // ── Notification.permission — 'default' (not 'denied' which is suspicious) ──
  try {
    if (window.Notification) {
      Object.defineProperty(Notification, 'permission', {
        get: function() { return 'default'; },
        configurable: true
      });
    }
  } catch(e) {}

  // ── window.name — clear to prevent cross-origin leaks ──
  try {
    Object.defineProperty(window, 'name', {
      get: function() { return ''; },
      set: function() {},
      configurable: true
    });
  } catch(e) {}

  // ── Performance timing noise (Camoufox technique) ──
  // Adds tiny noise to prevent timing-based fingerprinting
  try {
    var _origPerfNow = performance.now.bind(performance);
    var _perfNoiseSeed = (_seed % 100) / 10000; // 0.000x noise
    Object.defineProperty(performance, 'now', {
      value: function() {
        return _origPerfNow() + _perfNoiseSeed;
      },
      configurable: true, writable: true
    });
  } catch(e) {}

  // ── Screen additional properties ──
  try {
    def(screen, 'availLeft', 0);
    def(screen, 'availTop', 0);
  } catch(e) {}

  // ── Window position (screenX/Y) — spoof to 0 to avoid multi-monitor detection ──
  try {
    def(window, 'screenX', 0);
    def(window, 'screenY', 0);
    def(window, 'screenLeft', 0);
    def(window, 'screenTop', 0);
  } catch(e) {}

  // ── CSS Media Queries spoofing (Camoufox technique) ──
  // Spoof prefers-reduced-motion, pointer, hover to match typical desktop user
  try {
    var _origMQ = window.matchMedia;
    if (_origMQ) {
      var _mqOverride = function(query) {
        var q = (query || '').toLowerCase();
        // prefers-reduced-motion: no-preference (most users don't have this set)
        if (q.indexOf('prefers-reduced-motion') !== -1) {
          var _matches = q.indexOf('no-preference') !== -1;
          return { matches: _matches, media: query, onchange: null,
            addListener: function(){}, removeListener: function(){},
            addEventListener: function(){}, removeEventListener: function(){},
            dispatchEvent: function(){ return false; } };
        }
        // pointer: fine (mouse user, not touch)
        if (q.indexOf('pointer') !== -1 && q.indexOf('any-pointer') === -1) {
          var _isMobile = !!(fp.mobileEmulation && fp.mobileEmulation.enabled);
          var _matches2 = _isMobile ? q.indexOf('coarse') !== -1 : q.indexOf('fine') !== -1;
          return { matches: _matches2, media: query, onchange: null,
            addListener: function(){}, removeListener: function(){},
            addEventListener: function(){}, removeEventListener: function(){},
            dispatchEvent: function(){ return false; } };
        }
        // hover: hover (mouse can hover)
        if (q.indexOf('hover') !== -1 && q.indexOf('any-hover') === -1) {
          var _isMobile2 = !!(fp.mobileEmulation && fp.mobileEmulation.enabled);
          var _matches3 = _isMobile2 ? q.indexOf('none') !== -1 : q.indexOf('hover') !== -1 && q.indexOf('none') === -1;
          return { matches: _matches3, media: query, onchange: null,
            addListener: function(){}, removeListener: function(){},
            addEventListener: function(){}, removeEventListener: function(){},
            dispatchEvent: function(){ return false; } };
        }
        return _origMQ.call(window, query);
      };
      // Only override if not already overridden by color-scheme script
      if (!window.__mqOverridden) {
        window.__mqOverridden = true;
        window.matchMedia = _mqOverride;
      }
    }
  } catch(e) {}

  // ── Screen ──
  if (fp.screenWidth && fp.screenHeight) {
    def(screen, 'width',       fp.screenWidth);
    def(screen, 'height',      fp.screenHeight);
    def(screen, 'availWidth',  fp.screenWidth);
    def(screen, 'availHeight', fp.screenHeight - 40);
    def(screen, 'colorDepth',  fp.colorDepth || 24);
    def(screen, 'pixelDepth',  fp.colorDepth || 24);
    def(window, 'outerWidth',  fp.screenWidth);
    def(window, 'outerHeight', fp.screenHeight);
    def(window, 'innerWidth',  fp.screenWidth);
    def(window, 'innerHeight', fp.screenHeight - 80);
  }
  if (fp.pixelRatio) def(window, 'devicePixelRatio', fp.pixelRatio);

  // ── Timezone: Intl.DateTimeFormat + Date.prototype.getTimezoneOffset ──
  if (fp.timezone) {
    try {
      var _OrigDTF = Intl.DateTimeFormat;
      var _tz = fp.timezone;
      var _PatchedDTF = function(locale, options) {
        if (!options) options = {};
        if (!options.timeZone) options.timeZone = _tz;
        return new _OrigDTF(locale, options);
      };
      _PatchedDTF.prototype = _OrigDTF.prototype;
      _PatchedDTF.supportedLocalesOf = _OrigDTF.supportedLocalesOf.bind(_OrigDTF);
      Intl.DateTimeFormat = _PatchedDTF;
    } catch(e) {}

    try {
      var _tzForOffset = fp.timezone;
      Date.prototype.getTimezoneOffset = function() {
        try {
          var d = new Date(this.getTime());
          var utcStr = d.toLocaleString('en-US', { timeZone: 'UTC' });
          var tzStr  = d.toLocaleString('en-US', { timeZone: _tzForOffset });
          return (new Date(utcStr).getTime() - new Date(tzStr).getTime()) / 60000;
        } catch(e2) { return 0; }
      };
    } catch(e) {}
  }

  // ── navigator.userAgentData (Client Hints API) ──
  try {
    var _ua = fp.userAgent || '';
    var _cm = _ua.match(/Chrome\\/([\\d]+)/);
    var _cv = _cm ? _cm[1] : '120';
    var _mob = !!(fp.mobileEmulation && fp.mobileEmulation.enabled);
    var _plat = 'Windows';
    if (fp.platform) {
      if (fp.platform.indexOf('Mac') !== -1) _plat = 'macOS';
      else if (fp.platform.indexOf('Linux') !== -1 || fp.platform.indexOf('arm') !== -1) _plat = 'Linux';
      else if (fp.platform.indexOf('iPhone') !== -1 || fp.platform.indexOf('iPad') !== -1) _plat = 'iOS';
      else if (fp.platform.indexOf('Android') !== -1) _plat = 'Android';
    }
    var _brands = [
      { brand: 'Not_A Brand', version: '8' },
      { brand: 'Chromium', version: _cv },
      { brand: 'Google Chrome', version: _cv }
    ];
    var _uaData = {
      brands: _brands,
      mobile: _mob,
      platform: _plat,
      getHighEntropyValues: function(hints) {
        return Promise.resolve({
          brands: _brands,
          mobile: _mob,
          platform: _plat,
          platformVersion: _plat === 'Windows' ? '10.0.0' : _plat === 'macOS' ? '14.0.0' : '5.0',
          architecture: 'x86',
          bitness: '64',
          model: '',
          uaFullVersion: _cv + '.0.0.0',
          fullVersionList: _brands
        });
      },
      toJSON: function() {
        return { brands: _brands, mobile: _mob, platform: _plat };
      }
    };
    def(navigator, 'userAgentData', _uaData);
  } catch(e) {}

  // ── navigator.plugins ──
  try {
    var _pluginData = [
      { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
      { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
      { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
      { name: 'Microsoft Edge PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
      { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer', description: '' }
    ];
    var _fakePlugins = _pluginData.map(function(p) {
      return { name: p.name, filename: p.filename, description: p.description, length: 1,
        item: function(i) { return null; }, namedItem: function(n) { return null; } };
    });
    var _pluginProxy = new Proxy(_fakePlugins, {
      get: function(t, k) {
        if (k === 'length') return t.length;
        if (k === 'item') return function(i) { return t[i] || null; };
        if (k === 'namedItem') return function(n) { return t.find(function(p) { return p.name === n; }) || null; };
        if (k === 'refresh') return function() {};
        if (k === Symbol.iterator) return function() { return t[Symbol.iterator](); };
        if (typeof k === 'string' && !isNaN(Number(k))) return t[Number(k)];
        return t[k];
      }
    });
    def(navigator, 'plugins', _pluginProxy);
  } catch(e) {}

  // ── navigator.mimeTypes ──
  try {
    var _mimeData = [
      { type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format' },
      { type: 'text/pdf', suffixes: 'pdf', description: 'Portable Document Format' }
    ];
    var _fakeMimes = _mimeData.map(function(m) {
      return { type: m.type, suffixes: m.suffixes, description: m.description };
    });
    var _mimeProxy = new Proxy(_fakeMimes, {
      get: function(t, k) {
        if (k === 'length') return t.length;
        if (k === 'item') return function(i) { return t[i] || null; };
        if (k === 'namedItem') return function(n) { return t.find(function(m) { return m.type === n; }) || null; };
        if (k === Symbol.iterator) return function() { return t[Symbol.iterator](); };
        if (typeof k === 'string' && !isNaN(Number(k))) return t[Number(k)];
        return t[k];
      }
    });
    def(navigator, 'mimeTypes', _mimeProxy);
  } catch(e) {}

  // ── navigator.connection (Network Information API) ──
  try {
    var _conn = {
      effectiveType: fp.connectionType || '4g',
      downlink: fp.connectionDownlink !== undefined ? fp.connectionDownlink : 10,
      downlinkMax: Infinity,
      rtt: fp.connectionRtt !== undefined ? fp.connectionRtt : 50,
      saveData: false,
      type: 'unknown',
      onchange: null,
      ontypechange: null,
      addEventListener: function() {},
      removeEventListener: function() {},
      dispatchEvent: function() { return true; }
    };
    def(navigator, 'connection', _conn);
    def(navigator, 'mozConnection', undefined);
    def(navigator, 'webkitConnection', undefined);
  } catch(e) {}

  // ── Battery API ──
  try {
    var _bat = {
      charging: fp.batteryCharging !== undefined ? fp.batteryCharging : true,
      chargingTime: 0,
      dischargingTime: Infinity,
      level: fp.batteryLevel !== undefined ? fp.batteryLevel : 1.0,
      onchargingchange: null,
      onchargingtimechange: null,
      ondischargingtimechange: null,
      onlevelchange: null,
      addEventListener: function() {},
      removeEventListener: function() {},
      dispatchEvent: function() { return true; }
    };
    if (navigator.getBattery) {
      Object.defineProperty(navigator, 'getBattery', {
        value: function() { return Promise.resolve(_bat); },
        configurable: true, writable: true
      });
    }
  } catch(e) {}

  // ── Speech Synthesis ──
  try {
    if (window.speechSynthesis) {
      Object.defineProperty(window.speechSynthesis, 'getVoices', {
        value: function() { return []; },
        configurable: true, writable: true
      });
      window.addEventListener('voiceschanged', function(e) {
        e.stopImmediatePropagation();
      }, true);
    }
  } catch(e) {}

  // ── Media Devices (anonymize device IDs) ──
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      var _origEnum = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
      var _devSeed = fp.noiseSeed || 99999;
      Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {
        value: function() {
          return _origEnum().then(function(devices) {
            return devices.map(function(d, i) {
              var fid = 'dev' + i + String(_devSeed).slice(-6);
              var gid = 'grp' + i + String(_devSeed).slice(-4);
              return { deviceId: fid, groupId: gid, kind: d.kind, label: '',
                toJSON: function() { return { deviceId: fid, groupId: gid, kind: d.kind, label: '' }; }
              };
            });
          });
        },
        configurable: true, writable: true
      });
    }
  } catch(e) {}

  // ── Canvas Noise (seeded — consistent per profile, different per profile) ──
  if (fp.canvasNoise) {
    try {
      var _origGetCtx = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, attrs) {
        var ctx = _origGetCtx.call(this, type, attrs);
        if (type === '2d' && ctx && !ctx.__noised__) {
          ctx.__noised__ = true;
          var _origGID = ctx.getImageData.bind(ctx);
          ctx.getImageData = function(x, y, w, h) {
            var d = _origGID(x, y, w, h);
            var s = _seed;
            for (var i = 0; i < d.data.length; i += 4) {
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i]   = Math.max(0, Math.min(255, d.data[i]   + (s % 3) - 1));
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i+1] = Math.max(0, Math.min(255, d.data[i+1] + (s % 3) - 1));
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i+2] = Math.max(0, Math.min(255, d.data[i+2] + (s % 3) - 1));
            }
            return d;
          };
        }
        return ctx;
      };
      // Also intercept toDataURL to ensure noise is applied
      var _origToDU = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function(type, quality) {
        var ctx2d = _origGetCtx.call(this, '2d');
        if (ctx2d && !ctx2d.__noised__) {
          ctx2d.__noised__ = true;
          var _origGID2 = ctx2d.getImageData.bind(ctx2d);
          ctx2d.getImageData = function(x, y, w, h) {
            var d = _origGID2(x, y, w, h);
            var s = _seed;
            for (var i = 0; i < d.data.length; i += 4) {
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i]   = Math.max(0, Math.min(255, d.data[i]   + (s % 3) - 1));
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i+1] = Math.max(0, Math.min(255, d.data[i+1] + (s % 3) - 1));
              s = (Math.imul(1664525, s) + 1013904223) >>> 0;
              d.data[i+2] = Math.max(0, Math.min(255, d.data[i+2] + (s % 3) - 1));
            }
            return d;
          };
        }
        return _origToDU.call(this, type, quality);
      };
    } catch(e) {}
  }

  // ── WebGL Noise (WebGL1 + WebGL2 + Extensions) ──
  if (fp.webglNoise) {
    var _wVendor   = fp.webglVendor   || 'Google Inc. (Intel)';
    var _wRenderer = fp.webglRenderer || 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';

    // WebGL1
    try {
      var _origGP1 = WebGLRenderingContext.prototype.getParameter;
      WebGLRenderingContext.prototype.getParameter = function(param) {
        if (param === 37445) return _wVendor;    // UNMASKED_VENDOR_WEBGL
        if (param === 37446) return _wRenderer;  // UNMASKED_RENDERER_WEBGL
        if (param === 7936)  return 'WebKit';    // VENDOR
        if (param === 7937)  return 'WebKit WebGL'; // RENDERER
        if (param === 7938)  return 'WebGL 1.0 (OpenGL ES 2.0 Chromium)'; // VERSION
        return _origGP1.call(this, param);
      };
      // Spoof getExtension to hide WEBGL_debug_renderer_info leaks
      var _origGE1 = WebGLRenderingContext.prototype.getExtension;
      WebGLRenderingContext.prototype.getExtension = function(name) {
        if (name === 'WEBGL_debug_renderer_info') {
          return {
            UNMASKED_VENDOR_WEBGL: 37445,
            UNMASKED_RENDERER_WEBGL: 37446
          };
        }
        return _origGE1.call(this, name);
      };
    } catch(e) {}

    // WebGL2
    try {
      var _origGP2 = WebGL2RenderingContext.prototype.getParameter;
      WebGL2RenderingContext.prototype.getParameter = function(param) {
        if (param === 37445) return _wVendor;
        if (param === 37446) return _wRenderer;
        if (param === 7936)  return 'WebKit';
        if (param === 7937)  return 'WebKit WebGL';
        if (param === 7938)  return 'WebGL 2.0 (OpenGL ES 3.0 Chromium)';
        return _origGP2.call(this, param);
      };
      var _origGE2 = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function(name) {
        if (name === 'WEBGL_debug_renderer_info') {
          return {
            UNMASKED_VENDOR_WEBGL: 37445,
            UNMASKED_RENDERER_WEBGL: 37446
          };
        }
        return _origGE2.call(this, name);
      };
    } catch(e) {}
  }

  // ── Audio Noise (seeded) ──
  if (fp.audioNoise) {
    try {
      var _origCA = AudioContext.prototype.createAnalyser;
      AudioContext.prototype.createAnalyser = function() {
        var analyser = _origCA.call(this);
        var _origGFF = analyser.getFloatFrequencyData.bind(analyser);
        analyser.getFloatFrequencyData = function(arr) {
          _origGFF(arr);
          var s = _seed;
          for (var i = 0; i < arr.length; i++) {
            s = (Math.imul(1664525, s) + 1013904223) >>> 0;
            arr[i] += (s / 4294967296) * 0.0001;
          }
        };
        return analyser;
      };
      // Also patch OfflineAudioContext
      try {
        var _origOCA = OfflineAudioContext.prototype.createAnalyser;
        OfflineAudioContext.prototype.createAnalyser = AudioContext.prototype.createAnalyser;
      } catch(e2) {}
    } catch(e) {}
  }

  // ── Geolocation Spoofing ──
  if (fp.geoSpoofEnabled && fp.geoLatitude !== undefined && fp.geoLongitude !== undefined) {
    try {
      var _geoPos = {
        coords: {
          latitude: fp.geoLatitude,
          longitude: fp.geoLongitude,
          accuracy: fp.geoAccuracy || 50,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null
        },
        timestamp: Date.now()
      };
      navigator.geolocation.getCurrentPosition = function(success) {
        setTimeout(function() { success(_geoPos); }, 100);
      };
      navigator.geolocation.watchPosition = function(success) {
        setTimeout(function() { success(_geoPos); }, 100);
        return 1;
      };
      navigator.geolocation.clearWatch = function() {};
    } catch(e) {}
  }

  // ── window.chrome (prevent Chrome detection via missing chrome object) ──
  try {
    if (!window.chrome) {
      var _chrome = {
        app: {
          isInstalled: false,
          InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
          RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }
        },
        runtime: {
          id: undefined,
          connect: function() {},
          sendMessage: function() {}
        },
        loadTimes: function() {
          return {
            requestTime: performance.timing ? performance.timing.navigationStart / 1000 : 0,
            startLoadTime: performance.timing ? performance.timing.navigationStart / 1000 : 0,
            commitLoadTime: performance.timing ? performance.timing.responseStart / 1000 : 0,
            finishDocumentLoadTime: 0,
            finishLoadTime: 0,
            firstPaintTime: 0,
            firstPaintAfterLoadTime: 0,
            navigationType: 'Other',
            wasFetchedViaSpdy: false,
            wasNpnNegotiated: false,
            npnNegotiatedProtocol: 'unknown',
            wasAlternateProtocolAvailable: false,
            connectionInfo: 'unknown'
          };
        },
        csi: function() {
          return { startE: Date.now(), onloadT: Date.now(), pageT: 1, tran: 15 };
        }
      };
      Object.defineProperty(window, 'chrome', { value: _chrome, configurable: true, writable: true, enumerable: true });
    }
  } catch(e) {}

  // ── Permissions API (consistent behavior) ──
  try {
    var _origPQ = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = function(desc) {
      if (desc && (desc.name === 'notifications' || desc.name === 'push')) {
        return Promise.resolve({ state: 'prompt', onchange: null });
      }
      return _origPQ(desc);
    };
  } catch(e) {}

  // ── Font List Spoofing ──
  if (fp.fonts && fp.fonts.length > 0) {
    try {
      var _fakeFonts = fp.fonts.map(function(f) { return f.toLowerCase(); });
      var _genericFonts = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'math', 'emoji'];
      if (document.fonts) {
        // Override check()
        try {
          var _origFontsCheck = document.fonts.check.bind(document.fonts);
          Object.defineProperty(document.fonts, 'check', {
            value: function(font, text) {
              try {
                var parts = (font || '').trim().split(/\\s+/);
                var family = parts[parts.length - 1].replace(/['"]/g, '').toLowerCase().trim();
                if (!family) return false;
                if (_genericFonts.indexOf(family) !== -1) return true;
                return _fakeFonts.indexOf(family) !== -1;
              } catch(e2) { return false; }
            },
            configurable: true, writable: true
          });
        } catch(e) {}
        // Override load() — return resolved promise
        try {
          Object.defineProperty(document.fonts, 'load', {
            value: function(font, text) { return Promise.resolve([]); },
            configurable: true, writable: true
          });
        } catch(e) {}
        // Override ready
        try {
          Object.defineProperty(document.fonts, 'ready', {
            get: function() { return Promise.resolve(document.fonts); },
            configurable: true
          });
        } catch(e) {}
      }
    } catch(e) {}
  }

  // ── WebRTC Blocking (built-in browser — no --disable-webrtc flag available) ──
  if (fp.webrtcMode === 'disabled') {
    try {
      var _rtcNames = ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection'];
      for (var _ri = 0; _ri < _rtcNames.length; _ri++) {
        try {
          if (window[_rtcNames[_ri]]) {
            (function(name) {
              var _FakeRTC = function() { throw new DOMException('WebRTC is disabled by SurBrowser', 'NotSupportedError'); };
              _FakeRTC.generateCertificate = function() { return Promise.reject(new Error('WebRTC disabled')); };
              try { _FakeRTC.prototype = window[name].prototype; } catch(e2) {}
              window[name] = _FakeRTC;
            })(_rtcNames[_ri]);
          }
        } catch(e2) {}
      }
      // Block getUserMedia for WebRTC
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
            value: function() { return Promise.reject(new DOMException('WebRTC is disabled', 'NotSupportedError')); },
            configurable: true, writable: true
          });
        }
      } catch(e) {}
      // Block RTCDataChannel
      try {
        if (window.RTCDataChannel) {
          window.RTCDataChannel = function() { throw new DOMException('WebRTC is disabled', 'NotSupportedError'); };
        }
      } catch(e) {}
    } catch(e) {}
  }

  // ── ClientRects Noise (seeded — prevents layout-based fingerprinting) ──
  try {
    var _origGBCR = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function() {
      var r = _origGBCR.call(this);
      var s = _seed;
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      var dx = (s / 4294967296) * 0.4 - 0.2;
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      var dy = (s / 4294967296) * 0.4 - 0.2;
      return {
        x: r.x + dx, y: r.y + dy,
        width: r.width + Math.abs(dx), height: r.height + Math.abs(dy),
        top: r.top + dy, right: r.right + dx,
        bottom: r.bottom + dy, left: r.left + dx,
        toJSON: function() { return { x: this.x, y: this.y, width: this.width, height: this.height, top: this.top, right: this.right, bottom: this.bottom, left: this.left }; }
      };
    };
  } catch(e) {}
  try {
    var _origGCR = Element.prototype.getClientRects;
    Element.prototype.getClientRects = function() {
      var rects = _origGCR.call(this);
      var s = _seed;
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      var dx = (s / 4294967296) * 0.4 - 0.2;
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      var dy = (s / 4294967296) * 0.4 - 0.2;
      var result = [];
      for (var _ci = 0; _ci < rects.length; _ci++) {
        var r = rects[_ci];
        result.push({
          x: r.x + dx, y: r.y + dy,
          width: r.width + Math.abs(dx), height: r.height + Math.abs(dy),
          top: r.top + dy, right: r.right + dx,
          bottom: r.bottom + dy, left: r.left + dx,
          toJSON: function() { return { x: this.x, y: this.y, width: this.width, height: this.height, top: this.top, right: this.right, bottom: this.bottom, left: this.left }; }
        });
      }
      // Return array-like object with length
      result.length = rects.length;
      return result;
    };
  } catch(e) {}

  // ── navigator.appName / appCodeName / product (Camoufox: standard browser values) ──
  try {
    defProto('appName', 'Netscape');
    defProto('appCodeName', 'Mozilla');
    defProto('product', 'Gecko');
  } catch(e) {}

  // ── navigator.taintEnabled() — always false (Camoufox patch) ──
  try {
    if (typeof navigator.taintEnabled === 'function') {
      Object.defineProperty(Navigator.prototype, 'taintEnabled', {
        value: function() { return false; },
        configurable: true, writable: true
      });
    }
  } catch(e) {}

  // ── screen.orientation — spoof to landscape-primary for desktop (Camoufox) ──
  try {
    var _isMobileOrient = !!(fp.mobileEmulation && fp.mobileEmulation.enabled);
    var _orientType = _isMobileOrient ? 'portrait-primary' : 'landscape-primary';
    var _orientAngle = _isMobileOrient ? 0 : 0;
    if (screen.orientation) {
      Object.defineProperty(screen.orientation, 'type', {
        get: function() { return _orientType; },
        configurable: true
      });
      Object.defineProperty(screen.orientation, 'angle', {
        get: function() { return _orientAngle; },
        configurable: true
      });
    }
  } catch(e) {}

  // ── window.visualViewport — match screen dimensions (Camoufox) ──
  try {
    if (window.visualViewport && fp.screenWidth && fp.screenHeight) {
      var _vvW = fp.screenWidth;
      var _vvH = fp.screenHeight - 80;
      Object.defineProperty(window.visualViewport, 'width', { get: function() { return _vvW; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'height', { get: function() { return _vvH; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'scale', { get: function() { return 1; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'offsetLeft', { get: function() { return 0; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'offsetTop', { get: function() { return 0; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'pageLeft', { get: function() { return 0; }, configurable: true });
      Object.defineProperty(window.visualViewport, 'pageTop', { get: function() { return 0; }, configurable: true });
    }
  } catch(e) {}

  // ── Intl locale spoofing (Camoufox: all Intl APIs use spoofed locale) ──
  // Ensures NumberFormat, Collator, PluralRules etc. return locale-consistent results
  if (fp.language) {
    try {
      var _locale = fp.language;
      // Intl.NumberFormat
      var _origNF = Intl.NumberFormat;
      Intl.NumberFormat = function(locales, options) {
        if (!locales) locales = _locale;
        return new _origNF(locales, options);
      };
      Intl.NumberFormat.prototype = _origNF.prototype;
      Intl.NumberFormat.supportedLocalesOf = _origNF.supportedLocalesOf.bind(_origNF);
    } catch(e) {}
    try {
      // Intl.Collator
      var _origColl = Intl.Collator;
      Intl.Collator = function(locales, options) {
        if (!locales) locales = _locale;
        return new _origColl(locales, options);
      };
      Intl.Collator.prototype = _origColl.prototype;
      Intl.Collator.supportedLocalesOf = _origColl.supportedLocalesOf.bind(_origColl);
    } catch(e) {}
    try {
      // Intl.PluralRules
      var _origPR = Intl.PluralRules;
      Intl.PluralRules = function(locales, options) {
        if (!locales) locales = _locale;
        return new _origPR(locales, options);
      };
      Intl.PluralRules.prototype = _origPR.prototype;
      Intl.PluralRules.supportedLocalesOf = _origPR.supportedLocalesOf.bind(_origPR);
    } catch(e) {}
    try {
      // Intl.RelativeTimeFormat
      if (Intl.RelativeTimeFormat) {
        var _origRTF = Intl.RelativeTimeFormat;
        Intl.RelativeTimeFormat = function(locales, options) {
          if (!locales) locales = _locale;
          return new _origRTF(locales, options);
        };
        Intl.RelativeTimeFormat.prototype = _origRTF.prototype;
        Intl.RelativeTimeFormat.supportedLocalesOf = _origRTF.supportedLocalesOf.bind(_origRTF);
      }
    } catch(e) {}
    try {
      // Intl.ListFormat
      if (Intl.ListFormat) {
        var _origLF = Intl.ListFormat;
        Intl.ListFormat = function(locales, options) {
          if (!locales) locales = _locale;
          return new _origLF(locales, options);
        };
        Intl.ListFormat.prototype = _origLF.prototype;
        Intl.ListFormat.supportedLocalesOf = _origLF.supportedLocalesOf.bind(_origLF);
      }
    } catch(e) {}
    try {
      // Date.prototype.toLocaleString / toLocaleDateString / toLocaleTimeString
      var _origDTLS = Date.prototype.toLocaleString;
      Date.prototype.toLocaleString = function(locales, options) {
        if (!locales) locales = _locale;
        return _origDTLS.call(this, locales, options);
      };
      var _origDTLDS = Date.prototype.toLocaleDateString;
      Date.prototype.toLocaleDateString = function(locales, options) {
        if (!locales) locales = _locale;
        return _origDTLDS.call(this, locales, options);
      };
      var _origDTLTS = Date.prototype.toLocaleTimeString;
      Date.prototype.toLocaleTimeString = function(locales, options) {
        if (!locales) locales = _locale;
        return _origDTLTS.call(this, locales, options);
      };
    } catch(e) {}
    try {
      // Number.prototype.toLocaleString
      var _origNTLS = Number.prototype.toLocaleString;
      Number.prototype.toLocaleString = function(locales, options) {
        if (!locales) locales = _locale;
        return _origNTLS.call(this, locales, options);
      };
    } catch(e) {}
  }

  // ── document encoding (Camoufox: consistent UTF-8) ──
  try {
    Object.defineProperty(document, 'characterSet', { get: function() { return 'UTF-8'; }, configurable: true });
    Object.defineProperty(document, 'charset', { get: function() { return 'UTF-8'; }, configurable: true });
    Object.defineProperty(document, 'inputEncoding', { get: function() { return 'UTF-8'; }, configurable: true });
  } catch(e) {}

  // ── navigator.storage.estimate() — realistic values (Camoufox) ──
  try {
    if (navigator.storage && navigator.storage.estimate) {
      Object.defineProperty(navigator.storage, 'estimate', {
        value: function() {
          // Return realistic storage quota (varies by device memory)
          var _mem = fp.deviceMemory || 8;
          var _quota = _mem * 1024 * 1024 * 1024 * 0.6; // ~60% of device memory
          var _usage = Math.floor(_quota * (0.001 + (_seed % 100) / 10000)); // tiny usage
          return Promise.resolve({ quota: Math.floor(_quota), usage: _usage });
        },
        configurable: true, writable: true
      });
    }
  } catch(e) {}

  // ── navigator.connection improvements (Camoufox: more realistic values) ──
  // Already set above, but ensure saveData is consistent with connection type
  try {
    if (fp.connectionType === 'slow-2g' || fp.connectionType === '2g') {
      // Low bandwidth users might have saveData enabled
      var _connObj = navigator.connection;
      if (_connObj) {
        Object.defineProperty(_connObj, 'saveData', { get: function() { return true; }, configurable: true });
      }
    }
  } catch(e) {}

  // ── Prevent iframe fingerprinting (Camoufox: consistent values in iframes) ──
  // Override contentWindow properties to match parent
  try {
    var _origCreateElement = document.createElement.bind(document);
    document.createElement = function(tag) {
      var el = _origCreateElement(tag);
      if (tag && tag.toLowerCase() === 'iframe') {
        // Patch contentWindow when iframe loads
        var _origAddEL = el.addEventListener.bind(el);
        _origAddEL('load', function() {
          try {
            if (el.contentWindow && el.contentWindow.navigator) {
              // Fingerprint is already injected via session preload
            }
          } catch(e2) {}
        });
      }
      return el;
    };
  } catch(e) {}

  // ── Remove automation flags ──
  try { delete window.cdc_adoQpoasnfa76pfcZLmcfl_Array; } catch(e) {}
  try { delete window.cdc_adoQpoasnfa76pfcZLmcfl_Promise; } catch(e) {}
  try { delete window.cdc_adoQpoasnfa76pfcZLmcfl_Symbol; } catch(e) {}
  try { delete window.__selenium_evaluate; } catch(e) {}
  try { delete window.__webdriver_evaluate; } catch(e) {}
  try { delete window.__driver_evaluate; } catch(e) {}
  try { delete window._Selenium_IDE_Recorder; } catch(e) {}
  try { delete window.__webdriver_script_fn; } catch(e) {}
  // Additional Chromium automation flags
  try { delete window.__driver_unwrapped; } catch(e) {}
  try { delete window.__webdriver_unwrapped; } catch(e) {}
  try { delete window.__fxdriver_evaluate; } catch(e) {}
  try { delete window.__fxdriver_unwrapped; } catch(e) {}
  try { delete window.domAutomation; } catch(e) {}
  try { delete window.domAutomationController; } catch(e) {}

})();
`
}

// ─── Launch Browser ───────────────────────────────────────────────────────────
async function launchBrowser(profile: any, chromePath: string): Promise<{ success: boolean; pid?: number; error?: string }> {
  try {
    const profileDataDir = path.join(dataDir, 'browser-profiles', profile.id)
    if (!fs.existsSync(profileDataDir)) fs.mkdirSync(profileDataDir, { recursive: true })

    // Write Chrome preferences BEFORE launch (language, timezone, etc.)
    writeChromePreferences(profileDataDir, profile)

    const args: string[] = [
      `--user-data-dir=${profileDataDir}`,
      `--disk-cache-dir=${path.join(profileDataDir, 'Cache')}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--disable-notifications',
      '--start-maximized',
      '--disable-features=TranslateUI',
      '--disable-gpu-shader-disk-cache',
      '--disable-background-networking',
      '--no-sandbox',
      '--disable-setuid-sandbox',
    ]

    // User Agent
    if (profile.fingerprint?.userAgent) {
      args.push(`--user-agent=${profile.fingerprint.userAgent}`)
    }

    // Window Size
    if (profile.fingerprint?.screenWidth && profile.fingerprint?.screenHeight) {
      args.push(`--window-size=${profile.fingerprint.screenWidth},${profile.fingerprint.screenHeight}`)
    }

    // Language — both flags needed
    if (profile.fingerprint?.language) {
      const lang = profile.fingerprint.language
      const langShort = lang.split('-')[0]
      args.push(`--lang=${lang}`)
      args.push(`--accept-lang=${lang},${langShort};q=0.9,*;q=0.5`)
    }

      // Proxy — use local proxy server for auth or SOCKS5
      if (profile.proxy?.enabled && profile.proxy?.host && profile.proxy?.port) {
        const proxyType = (profile.proxy.type || 'http').toLowerCase()
        const isSocksProxy = proxyType === 'socks5' || proxyType === 'socks4'

        // Stop old local proxy for this profile if exists
        const oldServer = localProxyServers.get(profile.id)
        if (oldServer) { try { oldServer.close() } catch {} localProxyServers.delete(profile.id) }

        if (isSocksProxy) {
          // ── SOCKS5/SOCKS4: use local HTTP→SOCKS5 tunnel (same as built-in browser) ──
          // Chrome's native SOCKS5 support is unreliable; we handle it ourselves.
          try {
            const { server, port } = await createSocks5TunnelForChrome(profile.proxy)
            localProxyServers.set(profile.id, server)
            args.push(`--proxy-server=http://127.0.0.1:${port}`)
            args.push('--proxy-bypass-list=<-loopback>')
      console.log(`[SurBrowser] Chrome SOCKS5 tunnel on :${port} → ${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
          } catch (e: any) {
            // Fallback: direct SOCKS5
            args.push(`--proxy-server=${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
          }
        } else if (profile.proxy.username && profile.proxy.password) {
          // ── HTTP/HTTPS with credentials: use local proxy server ──
          try {
            const { server, port } = await createLocalProxy(profile.proxy)
            localProxyServers.set(profile.id, server)
            args.push(`--proxy-server=http://127.0.0.1:${port}`)
            args.push('--proxy-bypass-list=<-loopback>')
          } catch (e: any) {
            args.push(`--proxy-server=${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
          }
        } else {
          // No credentials — direct proxy
          args.push(`--proxy-server=${proxyType}://${profile.proxy.host}:${profile.proxy.port}`)
        }
      }

    // WebRTC
    if (profile.fingerprint?.webrtcMode === 'disabled') {
      args.push('--disable-webrtc')
    }

    // ── Fingerprint Injection Extension ──
    const extensionDir = path.join(dataDir, 'extensions', profile.id)
    if (!fs.existsSync(extensionDir)) fs.mkdirSync(extensionDir, { recursive: true })

    const manifest = {
      manifest_version: 3,
      name: 'SurBrowser Injector',
      version: '1.0',
      content_scripts: [{
        matches: ['<all_urls>'],
        js: ['inject.js'],
        run_at: 'document_start',
        all_frames: true,
        world: 'MAIN',
      }],
    }

    fs.writeFileSync(path.join(extensionDir, 'manifest.json'), JSON.stringify(manifest, null, 2))
    fs.writeFileSync(path.join(extensionDir, 'inject.js'), buildInjectScript(profile.fingerprint || {}))

    // ── User Extensions ──
    const userExtPaths: string[] = []
    if (profile.extensions && profile.extensions.length > 0) {
      for (const extPath of profile.extensions) {
        if (fs.existsSync(extPath)) userExtPaths.push(extPath)
      }
    }
    const allExtPaths = [extensionDir, ...userExtPaths].join(',')
    args.push(`--load-extension=${allExtPaths}`)

    // ── Spawn Chrome ──
    const child = spawn(chromePath, args, { detached: true, stdio: 'ignore' })
    child.unref()
    runningBrowsers.set(profile.id, child)

    // Update profile last used
    const profiles = readJSON(profilesFile)
    const idx = profiles.findIndex((p: any) => p.id === profile.id)
    if (idx !== -1) {
      profiles[idx].lastUsed = new Date().toISOString()
      profiles[idx].status = 'active'
      writeJSON(profilesFile, profiles)
    }

    child.on('exit', () => {
      runningBrowsers.delete(profile.id)
      // Stop local proxy when browser closes
      const srv = localProxyServers.get(profile.id)
      if (srv) { try { srv.close() } catch {} localProxyServers.delete(profile.id) }

      const profs = readJSON(profilesFile)
      const i = profs.findIndex((p: any) => p.id === profile.id)
      if (i !== -1) { profs[i].status = 'inactive'; writeJSON(profilesFile, profs) }
    })

    return { success: true, pid: child.pid }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

// ─── Main Window ──────────────────────────────────────────────────────────────
function createWindow(): void {
  nativeTheme.themeSource = 'dark'

  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: '#080812',
    autoHideMenuBar: true,
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  ipcMain.on('window-minimize', () => mainWindow.minimize())
  ipcMain.on('window-maximize', () => {
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.on('window-close', () => mainWindow.close())
  ipcMain.handle('window-is-maximized', () => mainWindow.isMaximized())
}

// ─── App Events ───────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.surbrowser')
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))
  ensureDataDir()
  setupIPC()
  setupBrowserIPC()
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => {
  // Close all local proxy servers
  localProxyServers.forEach((srv) => { try { srv.close() } catch {} })
  if (process.platform !== 'darwin') app.quit()
})

// ─── IPC Handlers ─────────────────────────────────────────────────────────────
function setupIPC() {
  // ── Profiles ──
  ipcMain.handle('get-profiles', () => readJSON(profilesFile, []))

  ipcMain.handle('create-profile', (_, profile) => {
    const profiles = readJSON(profilesFile, [])
    const newProfile = {
      ...profile,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      lastUsed: null,
      status: 'inactive',
    }
    profiles.push(newProfile)
    writeJSON(profilesFile, profiles)
    return newProfile
  })

  ipcMain.handle('update-profile', (_, id, updates) => {
    const profiles = readJSON(profilesFile, [])
    const idx = profiles.findIndex((p: any) => p.id === id)
    if (idx === -1) return null
    profiles[idx] = { ...profiles[idx], ...updates, updatedAt: new Date().toISOString() }
    writeJSON(profilesFile, profiles)
    return profiles[idx]
  })

  ipcMain.handle('delete-profile', (_, id) => {
    const profiles = readJSON(profilesFile, [])
    writeJSON(profilesFile, profiles.filter((p: any) => p.id !== id))
    const profileDataDir = path.join(dataDir, 'browser-profiles', id)
    if (fs.existsSync(profileDataDir)) fs.rmSync(profileDataDir, { recursive: true, force: true })
    const extDir = path.join(dataDir, 'extensions', id)
    if (fs.existsSync(extDir)) fs.rmSync(extDir, { recursive: true, force: true })
    return true
  })

  ipcMain.handle('clone-profile', (_, id) => {
    const profiles = readJSON(profilesFile, [])
    const original = profiles.find((p: any) => p.id === id)
    if (!original) return null
    const cloned = {
      ...original,
      id: uuidv4(),
      name: `${original.name} (Copy)`,
      createdAt: new Date().toISOString(),
      lastUsed: null,
      status: 'inactive',
    }
    profiles.push(cloned)
    writeJSON(profilesFile, profiles)
    return cloned
  })

  // ── Browser Launch ──
  ipcMain.handle('launch-profile', async (_, profileId) => {
    const profiles = readJSON(profilesFile, [])
    const profile = profiles.find((p: any) => p.id === profileId)
    if (!profile) return { success: false, error: 'Profile not found' }

    const settings = readJSON(settingsFile, {})
    const chromePath = settings.chromePath || findChromePath()
    if (!chromePath) {
      return { success: false, error: 'Chrome/Chromium not found. Please set the browser path in Settings.' }
    }

    return launchBrowser(profile, chromePath)
  })

  ipcMain.handle('stop-profile', (_, profileId) => {
    const child = runningBrowsers.get(profileId)
    if (child) { child.kill(); runningBrowsers.delete(profileId) }
    const srv = localProxyServers.get(profileId)
    if (srv) { try { srv.close() } catch {} localProxyServers.delete(profileId) }

    const profiles = readJSON(profilesFile, [])
    const idx = profiles.findIndex((p: any) => p.id === profileId)
    if (idx !== -1) { profiles[idx].status = 'inactive'; writeJSON(profilesFile, profiles) }
    return true
  })

  ipcMain.handle('get-running-profiles', () => Array.from(runningBrowsers.keys()))

  // ── Proxies ──
  ipcMain.handle('get-proxies', () => readJSON(proxiesFile, []))

  ipcMain.handle('create-proxy', (_, proxy) => {
    const proxies = readJSON(proxiesFile, [])
    const newProxy = { ...proxy, id: uuidv4(), createdAt: new Date().toISOString(), status: 'unknown' }
    proxies.push(newProxy)
    writeJSON(proxiesFile, proxies)
    return newProxy
  })

  ipcMain.handle('update-proxy', (_, id, updates) => {
    const proxies = readJSON(proxiesFile, [])
    const idx = proxies.findIndex((p: any) => p.id === id)
    if (idx === -1) return null
    proxies[idx] = { ...proxies[idx], ...updates }
    writeJSON(proxiesFile, proxies)
    return proxies[idx]
  })

  ipcMain.handle('delete-proxy', (_, id) => {
    const proxies = readJSON(proxiesFile, [])
    writeJSON(proxiesFile, proxies.filter((p: any) => p.id !== id))
    return true
  })

  ipcMain.handle('test-proxy', async (_, proxy) => {
    const startTime = Date.now()
    const isSocks = proxy.type === 'socks5' || proxy.type === 'socks4'

    if (isSocks) {
      // ── Full SOCKS5 handshake test (not just TCP connect) ──
      return new Promise((resolve) => {
        const socket = net.connect(parseInt(proxy.port), proxy.host)
        socket.setTimeout(10000)
        const hasAuth = !!(proxy.username && proxy.password)

        socket.once('connect', () => {
          if (hasAuth) {
            socket.write(Buffer.from([0x05, 0x02, 0x00, 0x02]))
          } else {
            socket.write(Buffer.from([0x05, 0x01, 0x00]))
          }
        })

        let state = 'greeting'
        let buf = Buffer.alloc(0)

        const onData = (chunk: Buffer) => {
          buf = Buffer.concat([buf, chunk])

          if (state === 'greeting') {
            if (buf.length < 2) return
            if (buf[0] !== 0x05) {
              socket.destroy()
              resolve({ success: false, error: 'Not a SOCKS5 server', latency: Date.now() - startTime })
              return
            }
            const method = buf[1]
            buf = buf.slice(2)
            if (method === 0xFF) {
              socket.destroy()
              resolve({ success: false, error: 'SOCKS5: no acceptable auth methods — add username/password', latency: Date.now() - startTime })
              return
            }
            if (method === 0x02 && hasAuth) {
              const u = Buffer.from(proxy.username)
              const p = Buffer.from(proxy.password)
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
            if (buf[1] !== 0x00) {
              socket.destroy()
              resolve({ success: false, error: 'SOCKS5 auth failed — check username/password', latency: Date.now() - startTime })
              return
            }
            buf = buf.slice(2)
            sendConnect()
          } else if (state === 'connect') {
            if (buf.length < 10) return
            if (buf[0] !== 0x05 || buf[1] !== 0x00) {
              socket.destroy()
              resolve({ success: false, error: `SOCKS5 connect failed (code ${buf[1]})`, latency: Date.now() - startTime })
              return
            }
            socket.removeListener('data', onData)
            socket.destroy()
            resolve({ success: true, latency: Date.now() - startTime })
          }
        }

        function sendConnect() {
          // Test by connecting to ip-api.com:80
          const host = Buffer.from('ip-api.com')
          const req = Buffer.allocUnsafe(7 + host.length)
          req[0] = 0x05; req[1] = 0x01; req[2] = 0x00; req[3] = 0x03
          req[4] = host.length
          host.copy(req, 5)
          req.writeUInt16BE(80, 5 + host.length)
          socket.write(req)
          state = 'connect'
        }

        socket.on('data', onData)
        socket.on('error', (err: Error) => resolve({ success: false, error: err.message, latency: Date.now() - startTime }))
        socket.on('timeout', () => { socket.destroy(); resolve({ success: false, error: 'SOCKS5 connection timeout', latency: Date.now() - startTime }) })
      })
    }

    // ── HTTP/HTTPS proxy test ──
    return new Promise((resolve) => {
      const socket = new net.Socket()
      socket.setTimeout(8000)

      socket.on('connect', () => {
        const latency = Date.now() - startTime
        socket.destroy()

        const reqOptions: http.RequestOptions = {
          host: proxy.host,
          port: parseInt(proxy.port),
          path: 'http://ip-api.com/json',
          method: 'GET',
          headers: { 'Host': 'ip-api.com', 'User-Agent': 'curl/7.68.0' },
        }
        if (proxy.username && proxy.password) {
          const auth = Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64')
          ;(reqOptions.headers as any)['Proxy-Authorization'] = `Basic ${auth}`
        }
        const req = http.request(reqOptions, (res) => {
          let data = ''
          res.on('data', (chunk: Buffer) => { data += chunk.toString() })
          res.on('end', () => {
            try {
              const json = JSON.parse(data)
              if (json.status === 'success') {
                resolve({ success: true, latency, ip: json.query, country: json.country, countryCode: json.countryCode, city: json.city, isp: json.isp, region: json.regionName, lat: json.lat, lon: json.lon, timezone: json.timezone })
              } else {
                resolve({ success: true, latency })
              }
            } catch { resolve({ success: true, latency }) }
          })
        })
        req.on('error', () => resolve({ success: true, latency }))
        req.setTimeout(8000, () => { req.destroy(); resolve({ success: true, latency }) })
        req.end()
      })

      socket.on('timeout', () => { socket.destroy(); resolve({ success: false, error: 'Connection timeout' }) })
      socket.on('error', (err: Error) => resolve({ success: false, error: err.message }))
      socket.connect(parseInt(proxy.port), proxy.host)
    })
  })

  // ── Export Profiles ──
  ipcMain.handle('export-profiles', async (_, profileIds?: string[]) => {
    const profiles = readJSON(profilesFile, [])
    const toExport = (profileIds && profileIds.length > 0)
      ? profiles.filter((p: any) => profileIds.includes(p.id))
      : profiles

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export Profiles',
      defaultPath: `surbrowser-profiles-${new Date().toISOString().split('T')[0]}.json`,
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    })

    if (canceled || !filePath) return { success: false, cancelled: true }

    const exportData = {
      version: '1.0',
      app: 'SurBrowser',
      exportedAt: new Date().toISOString(),
      count: toExport.length,
      profiles: toExport,
    }
    fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2))
    return { success: true, count: toExport.length }
  })

  // ── Import Profiles ──
  ipcMain.handle('import-profiles', async () => {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Import Profiles',
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
      properties: ['openFile'],
    })

    if (canceled || !filePaths || filePaths.length === 0) return { success: false, cancelled: true }

    try {
      const fileContent = fs.readFileSync(filePaths[0], 'utf-8')
      const data = JSON.parse(fileContent)
      const importedProfiles: any[] = data.profiles || (Array.isArray(data) ? data : [])

      if (!Array.isArray(importedProfiles) || importedProfiles.length === 0) {
        return { success: false, error: 'No valid profiles found in file' }
      }

      const profiles = readJSON(profilesFile, [])
      let imported = 0
      const newProfiles: any[] = []

      for (const p of importedProfiles) {
        if (p.name && p.os && p.browser) {
          const newProfile = {
            ...p,
            id: uuidv4(),
            importedAt: new Date().toISOString(),
            status: 'inactive',
            lastUsed: null,
          }
          profiles.push(newProfile)
          newProfiles.push(newProfile)
          imported++
        }
      }

      writeJSON(profilesFile, profiles)
      return { success: true, count: imported, profiles: newProfiles }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ── Bulk Delete Profiles ──
  ipcMain.handle('bulk-delete-profiles', (_, ids: string[]) => {
    let profiles = readJSON(profilesFile, [])
    profiles = profiles.filter((p: any) => !ids.includes(p.id))
    writeJSON(profilesFile, profiles)
    // Clean up profile data dirs
    for (const id of ids) {
      const profileDataDir = path.join(dataDir, 'browser-profiles', id)
      if (fs.existsSync(profileDataDir)) fs.rmSync(profileDataDir, { recursive: true, force: true })
      const extDir = path.join(dataDir, 'extensions', id)
      if (fs.existsSync(extDir)) fs.rmSync(extDir, { recursive: true, force: true })
    }
    return true
  })

  // ── Bulk Clone Profiles ──
  ipcMain.handle('bulk-clone-profiles', (_, ids: string[]) => {
    const profiles = readJSON(profilesFile, [])
    const cloned: any[] = []
    for (const id of ids) {
      const original = profiles.find((p: any) => p.id === id)
      if (original) {
        const clone = {
          ...original,
          id: uuidv4(),
          name: `${original.name} (Copy)`,
          createdAt: new Date().toISOString(),
          lastUsed: null,
          status: 'inactive',
        }
        profiles.push(clone)
        cloned.push(clone)
      }
    }
    writeJSON(profilesFile, profiles)
    return cloned
  })

  // ── Settings ──
  ipcMain.handle('get-settings', () => {
    const saved = readJSON(settingsFile, null)
    if (saved) {
      // If saved but no chromePath, try to auto-detect
      if (!saved.chromePath) {
        const detected = findChromePath()
        if (detected) { saved.chromePath = detected; writeJSON(settingsFile, saved) }
      }
      return saved
    }
    // First run — auto-detect chrome
    const detectedPath = findChromePath()
    const defaults = {
      chromePath: detectedPath || '',
      theme: 'dark',
      language: 'en',
      autoUpdate: true,
      startMinimized: false,
      closeToTray: false,
      browserMode: 'internal',
    }
    writeJSON(settingsFile, defaults)
    return defaults
  })

  ipcMain.handle('update-settings', (_, settings) => {
    writeJSON(settingsFile, settings)
    // Notify all open browser windows of theme change
    if (settings.theme) {
      notifyThemeChange(settings.theme)
    }
    return settings
  })

  ipcMain.handle('browse-for-chrome', async () => {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Select Chrome / Chromium Executable',
      defaultPath: path.join(app.getAppPath(), 'chrome-win'),
      filters: [
        { name: 'Executable', extensions: ['exe'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    })
    if (canceled || !filePaths || filePaths.length === 0) return null
    return filePaths[0]
  })

  // ── Built-in Browser ──
  ipcMain.handle('open-built-in-browser', async (_, profileId: string) => {
    const profiles = readJSON(profilesFile, [])
    const profile = profiles.find((p: any) => p.id === profileId)
    if (!profile) return { success: false, error: 'Profile not found' }
    try {
      openBuiltInBrowser(profile, dataDir, buildInjectScript)
      // Update last used
      const idx = profiles.findIndex((p: any) => p.id === profileId)
      if (idx !== -1) {
        profiles[idx].lastUsed = new Date().toISOString()
        writeJSON(profilesFile, profiles)
      }
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ── Bookmarks ──
  const bookmarksDir = path.join(dataDir, 'bookmarks')

  ipcMain.handle('get-bookmarks', (_, profileId: string) => {
    const file = path.join(bookmarksDir, `${profileId}.json`)
    return readJSON(file, [])
  })

  ipcMain.handle('save-bookmarks', (_, profileId: string, bookmarks: any[]) => {
    if (!fs.existsSync(bookmarksDir)) fs.mkdirSync(bookmarksDir, { recursive: true })
    const file = path.join(bookmarksDir, `${profileId}.json`)
    writeJSON(file, bookmarks)
    return true
  })

  // ── Browse for Extension Folder ──
  ipcMain.handle('browse-for-extension', async () => {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Select Chrome Extension Folder (unpacked)',
      properties: ['openDirectory'],
    })
    if (canceled || !filePaths || filePaths.length === 0) return null
    // Validate: must contain manifest.json
    const manifestPath = path.join(filePaths[0], 'manifest.json')
    if (!fs.existsSync(manifestPath)) {
      return { error: 'Not a valid extension folder (manifest.json not found)' }
    }
    return filePaths[0]
  })

  // ── Sync Bookmarks between profiles ──
  ipcMain.handle('sync-bookmarks', async (_, sourceProfileId: string, targetProfileIds: string[]) => {
    const sourceFile = path.join(bookmarksDir, `${sourceProfileId}.json`)
    if (!fs.existsSync(sourceFile)) return { success: false, error: 'Source bookmarks not found' }
    const bookmarks = readJSON(sourceFile, [])
    if (!fs.existsSync(bookmarksDir)) fs.mkdirSync(bookmarksDir, { recursive: true })
    let synced = 0
    for (const targetId of targetProfileIds) {
      try {
        writeJSON(path.join(bookmarksDir, `${targetId}.json`), bookmarks)
        synced++
      } catch {}
    }
    return { success: true, count: synced }
  })

  // ── Get all profiles (for sync target selection) ──
  ipcMain.handle('get-all-profile-names', () => {
    const profiles = readJSON(profilesFile, [])
    return profiles.map((p: any) => ({ id: p.id, name: p.name, color: p.color }))
  })

  ipcMain.handle('find-chrome', () => findChromePath())
  ipcMain.handle('get-app-version', () => app.getVersion())

  ipcMain.handle('get-stats', () => {
    const profiles = readJSON(profilesFile, [])
    const proxies = readJSON(proxiesFile, [])
    return {
      totalProfiles: profiles.length,
      activeProfiles: profiles.filter((p: any) => runningBrowsers.has(p.id)).length,
      totalProxies: proxies.length,
      dataDir,
    }
  })
}
