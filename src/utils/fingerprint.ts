import { Fingerprint, OS, BrowserType } from '../types'

// ── WebGL Vendor/Renderer Presets ─────────────────────────────────────────────
const WEBGL_PRESETS = [
  { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 580 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6600 XT Direct3D11 vs_5_0 ps_5_0, D3D11)' },
]

const USER_AGENTS: Record<string, string[]> = {
  'windows-chrome': [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  ],
  'windows-firefox': [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:119.0) Gecko/20100101 Firefox/119.0',
  ],
  'windows-edge': [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0',
  ],
  'macos-chrome': [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  ],
  'macos-safari': [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  ],
  'macos-firefox': [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:120.0) Gecko/20100101 Firefox/120.0',
  ],
  'linux-chrome': [
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  ],
  'linux-firefox': [
    'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0',
  ],
  'android-chrome': [
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  ],
  'ios-safari': [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (iPad; CPU OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
  ],
}

const PLATFORMS: Record<OS, string[]> = {
  windows: ['Win32', 'Win64'],
  macos: ['MacIntel', 'MacPPC'],
  linux: ['Linux x86_64', 'Linux i686'],
  android: ['Linux armv8l', 'Linux aarch64'],
  ios: ['iPhone', 'iPad'],
}

const BROWSER_VERSIONS: Record<BrowserType, string[]> = {
  chrome: ['120.0.0.0', '119.0.0.0', '118.0.0.0', '117.0.0.0', '116.0.0.0'],
  firefox: ['121.0', '120.0', '119.0', '118.0', '117.0'],
  safari: ['17.1', '17.0', '16.6', '16.5'],
  edge: ['120.0.0.0', '119.0.0.0', '118.0.0.0'],
  opera: ['106.0.0.0', '105.0.0.0', '104.0.0.0'],
}

function randomFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export function generateFingerprint(os: OS, browser: BrowserType): Fingerprint {
  const key = `${os}-${browser}`
  const userAgents = USER_AGENTS[key] || USER_AGENTS['windows-chrome']
  const platforms = PLATFORMS[os] || PLATFORMS['windows']

  const resolutions = [
    { w: 1440, h: 900 },
    { w: 1920, h: 1080 },
    { w: 1366, h: 768 },
    { w: 1280, h: 800 },
    { w: 2560, h: 1440 },
    { w: 1600, h: 900 },
    { w: 1280, h: 1024 },
  ]

  const timezones = [
    'America/New_York', 'America/Los_Angeles', 'America/Chicago',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin',
    'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Singapore',
    'Australia/Sydney',
  ]

  const languages = [
    'en-US', 'en-GB', 'fr-FR', 'de-DE', 'es-ES',
    'it-IT', 'pt-BR', 'ru-RU', 'ja-JP', 'zh-CN',
  ]

  const resolution = randomFrom(resolutions)
  // Default to US timezone and language if not explicitly set
  const language = 'en-US'
  const timezone = 'America/New_York'
  const webgl = randomFrom(WEBGL_PRESETS)

  // Generate deterministic noise seed from random number (stored per profile)
  const noiseSeed = Math.floor(Math.random() * 2147483647) + 1

  // Random connection info
  type ConnType = '4g' | '3g' | '2g' | 'slow-2g' | 'wifi'
  const connectionTypes: ConnType[] = ['4g', '4g', '4g', 'wifi', 'wifi', '3g']
  const connectionType: ConnType = randomFrom(connectionTypes)
  const connectionDownlink = connectionType === 'wifi' ? randomFrom([50, 100, 200, 500]) : randomFrom([5, 10, 20, 50])
  const connectionRtt = connectionType === 'wifi' ? randomFrom([10, 20, 30]) : randomFrom([50, 80, 100, 150])

  return {
    userAgent: randomFrom(userAgents),
    platform: randomFrom(platforms),
    screenWidth: resolution.w,
    screenHeight: resolution.h,
    timezone,
    language,
    languages: [language, language.split('-')[0]],
    hardwareConcurrency: randomFrom([2, 4, 6, 8, 12, 16]),
    deviceMemory: randomFrom([2, 4, 8, 16]),
    colorDepth: 24,
    pixelRatio: randomFrom([1, 1.25, 1.5, 2]),
    webrtcMode: 'disabled' as const,
    canvasNoise: true,
    webglNoise: true,
    audioNoise: true,
    doNotTrack: Math.random() > 0.5,
    cookiesEnabled: true,
    flashEnabled: false,
    fonts: generateRandomFonts(),
    noiseSeed,
    webglVendor: webgl.vendor,
    webglRenderer: webgl.renderer,
    connectionType,
    connectionDownlink,
    connectionRtt,
    batteryCharging: Math.random() > 0.3,
    batteryLevel: Math.random() > 0.3 ? 1.0 : parseFloat((0.3 + Math.random() * 0.7).toFixed(2)),
  }
}

function generateRandomFonts(): string[] {
  const allFonts = [
    'Arial', 'Arial Black', 'Comic Sans MS', 'Courier New',
    'Georgia', 'Impact', 'Times New Roman', 'Trebuchet MS',
    'Verdana', 'Helvetica', 'Tahoma', 'Palatino',
    'Garamond', 'Bookman', 'Avant Garde', 'Calibri',
    'Cambria', 'Candara', 'Consolas', 'Constantia',
    'Corbel', 'Franklin Gothic Medium', 'Gill Sans',
    'Lucida Console', 'Lucida Sans Unicode', 'Microsoft Sans Serif',
    'Segoe UI', 'Symbol', 'Wingdings',
  ]
  const count = randomInt(15, 25)
  const shuffled = [...allFonts].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

export function getBrowserVersion(browser: BrowserType): string {
  return randomFrom(BROWSER_VERSIONS[browser] || BROWSER_VERSIONS.chrome)
}

export function getOSIcon(os: OS): string {
  const icons: Record<OS, string> = {
    windows: '🪟',
    macos: '🍎',
    linux: '🐧',
    android: '🤖',
    ios: '📱',
  }
  return icons[os] || '💻'
}

export function getBrowserIcon(browser: BrowserType): string {
  const icons: Record<BrowserType, string> = {
    chrome: '🌐',
    firefox: '🦊',
    safari: '🧭',
    edge: '🔷',
    opera: '🔴',
  }
  return icons[browser] || '🌐'
}

export function formatLastUsed(lastUsed: string | null): string {
  if (!lastUsed) return 'Never'
  const date = new Date(lastUsed)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString()
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
