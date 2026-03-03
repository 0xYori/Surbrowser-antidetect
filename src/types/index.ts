export type OS = 'windows' | 'macos' | 'linux' | 'android' | 'ios'
export type BrowserType = 'chrome' | 'firefox' | 'safari' | 'edge' | 'opera'
export type ProxyType = 'http' | 'https' | 'socks4' | 'socks5'
export type ProfileStatus = 'active' | 'inactive' | 'error'
export type WebRTCMode = 'disabled' | 'real' | 'fake'
export type ViewMode = 'grid' | 'list'
export type Page = 'dashboard' | 'profiles' | 'proxy' | 'settings'

export interface Fingerprint {
  userAgent: string
  platform: string
  screenWidth: number
  screenHeight: number
  timezone: string
  language: string
  languages: string[]
  hardwareConcurrency: number
  deviceMemory: number
  colorDepth: number
  pixelRatio: number
  webrtcMode: WebRTCMode
  canvasNoise: boolean
  webglNoise: boolean
  audioNoise: boolean
  doNotTrack: boolean
  cookiesEnabled: boolean
  flashEnabled: boolean
  fonts: string[]
  // ── Noise Seed (deterministic per profile) ──
  noiseSeed?: number
  // ── WebGL Spoofing ──
  webglVendor?: string
  webglRenderer?: string
  // ── Network Info ──
  connectionType?: '4g' | '3g' | '2g' | 'slow-2g' | 'wifi'
  connectionDownlink?: number
  connectionRtt?: number
  // ── Battery ──
  batteryCharging?: boolean
  batteryLevel?: number
  // ── Geolocation Spoofing ──
  geoSpoofEnabled?: boolean
  geoLatitude?: number
  geoLongitude?: number
  geoAccuracy?: number
  // ── Mobile Emulation ──
  mobileEmulation?: {
    enabled: boolean
    device: string
    width: number
    height: number
    deviceScaleFactor: number
    userAgent: string
    touch: boolean
  }
}

export interface ProxyConfig {
  enabled: boolean
  type: ProxyType
  host: string
  port: string
  username: string
  password: string
  name?: string
}

export interface Profile {
  id: string
  name: string
  os: OS
  browser: BrowserType
  browserVersion: string
  status: ProfileStatus
  fingerprint: Fingerprint
  proxy: ProxyConfig
  notes: string
  tags: string[]
  folder: string
  createdAt: string
  lastUsed: string | null
  updatedAt?: string
  color?: string
  // ── Chrome Extensions (unpacked folder paths) ──
  extensions?: string[]
}

export interface Proxy {
  id: string
  name: string
  type: ProxyType
  host: string
  port: string
  username: string
  password: string
  status: 'active' | 'inactive' | 'error' | 'unknown'
  latency?: number
  country?: string
  createdAt: string
}

export interface AppSettings {
  chromePath: string
  theme: 'dark' | 'white' | 'cyberpunk' | 'ocean' | 'forest' | 'rose' | 'sunset' | 'midnight'
  language: string
  autoUpdate: boolean
  startMinimized: boolean
  closeToTray: boolean
  browserMode: 'internal' | 'external'
  autoClearOnClose?: boolean
}

// ── Mobile Device Presets ──────────────────────────────────────────────────────
export interface MobileDevice {
  name: string
  width: number
  height: number
  deviceScaleFactor: number
  userAgent: string
  touch: boolean
  emoji: string
}

export const MOBILE_DEVICES: MobileDevice[] = [
  {
    name: 'iPhone 15 Pro',
    width: 393, height: 852, deviceScaleFactor: 3,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    touch: true, emoji: '📱',
  },
  {
    name: 'iPhone 14',
    width: 390, height: 844, deviceScaleFactor: 3,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
    touch: true, emoji: '📱',
  },
  {
    name: 'iPhone SE (3rd gen)',
    width: 375, height: 667, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    touch: true, emoji: '📱',
  },
  {
    name: 'Samsung Galaxy S24',
    width: 412, height: 915, deviceScaleFactor: 3.5,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    touch: true, emoji: '📱',
  },
  {
    name: 'Samsung Galaxy S23',
    width: 393, height: 851, deviceScaleFactor: 3,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile Safari/537.36',
    touch: true, emoji: '📱',
  },
  {
    name: 'Google Pixel 8',
    width: 412, height: 915, deviceScaleFactor: 2.625,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    touch: true, emoji: '📱',
  },
  {
    name: 'iPad Pro 12.9"',
    width: 1024, height: 1366, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    touch: true, emoji: '📟',
  },
  {
    name: 'iPad Air',
    width: 820, height: 1180, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
    touch: true, emoji: '📟',
  },
  {
    name: 'Samsung Galaxy Tab S9',
    width: 800, height: 1280, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Safari/537.36',
    touch: true, emoji: '📟',
  },
]

// ── Geolocation Presets ────────────────────────────────────────────────────────
export const GEO_PRESETS = [
  { name: 'Jakarta, Indonesia', lat: -6.2088, lng: 106.8456, accuracy: 50 },
  { name: 'New York, USA', lat: 40.7128, lng: -74.0060, accuracy: 30 },
  { name: 'London, UK', lat: 51.5074, lng: -0.1278, accuracy: 25 },
  { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503, accuracy: 20 },
  { name: 'Paris, France', lat: 48.8566, lng: 2.3522, accuracy: 30 },
  { name: 'Singapore', lat: 1.3521, lng: 103.8198, accuracy: 20 },
  { name: 'Sydney, Australia', lat: -33.8688, lng: 151.2093, accuracy: 35 },
  { name: 'Dubai, UAE', lat: 25.2048, lng: 55.2708, accuracy: 40 },
  { name: 'Berlin, Germany', lat: 52.5200, lng: 13.4050, accuracy: 25 },
  { name: 'São Paulo, Brazil', lat: -23.5505, lng: -46.6333, accuracy: 45 },
  { name: 'Mumbai, India', lat: 19.0760, lng: 72.8777, accuracy: 50 },
  { name: 'Seoul, South Korea', lat: 37.5665, lng: 126.9780, accuracy: 20 },
]

export interface AppStats {
  totalProfiles: number
  activeProfiles: number
  totalProxies: number
  dataDir: string
}

export const OS_LABELS: Record<OS, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
}

export const BROWSER_LABELS: Record<BrowserType, string> = {
  chrome: 'Chrome',
  firefox: 'Firefox',
  safari: 'Safari',
  edge: 'Edge',
  opera: 'Opera',
}

export const PROXY_TYPE_LABELS: Record<ProxyType, string> = {
  http: 'HTTP',
  https: 'HTTPS',
  socks4: 'SOCKS4',
  socks5: 'SOCKS5',
}

export const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'America/Honolulu',
  'America/Toronto',
  'America/Vancouver',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Buenos_Aires',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Moscow',
  'Europe/Istanbul',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Jakarta',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
]

export const LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'it-IT', label: 'Italian' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'pt-PT', label: 'Portuguese (Portugal)' },
  { code: 'ru-RU', label: 'Russian' },
  { code: 'ja-JP', label: 'Japanese' },
  { code: 'ko-KR', label: 'Korean' },
  { code: 'zh-CN', label: 'Chinese (Simplified)' },
  { code: 'zh-TW', label: 'Chinese (Traditional)' },
  { code: 'ar-SA', label: 'Arabic' },
  { code: 'tr-TR', label: 'Turkish' },
  { code: 'nl-NL', label: 'Dutch' },
  { code: 'pl-PL', label: 'Polish' },
  { code: 'id-ID', label: 'Indonesian' },
  { code: 'vi-VN', label: 'Vietnamese' },
  { code: 'th-TH', label: 'Thai' },
]

export const SCREEN_RESOLUTIONS = [
  { label: '1920×1080 (Full HD)', width: 1920, height: 1080 },
  { label: '2560×1440 (2K)', width: 2560, height: 1440 },
  { label: '3840×2160 (4K)', width: 3840, height: 2160 },
  { label: '1366×768 (HD)', width: 1366, height: 768 },
  { label: '1440×900', width: 1440, height: 900 },
  { label: '1280×800', width: 1280, height: 800 },
  { label: '1280×1024', width: 1280, height: 1024 },
  { label: '1600×900', width: 1600, height: 900 },
  { label: '1024×768', width: 1024, height: 768 },
  { label: '2560×1600', width: 2560, height: 1600 },
]

export const PROFILE_COLORS = [
  '#7c3aed', '#4f46e5', '#0891b2', '#059669',
  '#d97706', '#dc2626', '#db2777', '#7c3aed',
  '#6366f1', '#14b8a6', '#f59e0b', '#ef4444',
]
