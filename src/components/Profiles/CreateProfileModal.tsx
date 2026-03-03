import React, { useState, useEffect, useRef } from 'react'
import ReactDOM from 'react-dom'
import { Profile, OS, BrowserType, ProxyType, TIMEZONES, LANGUAGES, SCREEN_RESOLUTIONS, PROFILE_COLORS, GEO_PRESETS, MOBILE_DEVICES } from '../../types'
import { generateFingerprint, getBrowserVersion } from '../../utils/fingerprint'
import { useStore } from '../../store/useStore'
import { X, RefreshCw, Shield, Globe, Monitor, Cpu, Search, ChevronDown, Check, MapPin, Smartphone, Puzzle } from 'lucide-react'

interface CreateProfileModalProps {
  profile?: Profile | null
  onClose: () => void
  onSave: () => void
}

type TabId = 'basic' | 'fingerprint' | 'proxy' | 'advanced'

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'basic', label: 'Basic', icon: <Monitor size={14} /> },
  { id: 'fingerprint', label: 'Fingerprint', icon: <Shield size={14} /> },
  { id: 'proxy', label: 'Proxy', icon: <Globe size={14} /> },
  { id: 'advanced', label: 'Advanced', icon: <Cpu size={14} /> },
]

const OS_OPTIONS: { value: OS; label: string; icon: string }[] = [
  { value: 'windows', label: 'Windows', icon: '🪟' },
  { value: 'macos', label: 'macOS', icon: '🍎' },
  { value: 'linux', label: 'Linux', icon: '🐧' },
  { value: 'android', label: 'Android', icon: '🤖' },
  { value: 'ios', label: 'iOS', icon: '📱' },
]

const BROWSER_OPTIONS: { value: BrowserType; label: string; icon: string }[] = [
  { value: 'chrome', label: 'Chrome', icon: '🌐' },
  { value: 'firefox', label: 'Firefox', icon: '🦊' },
  { value: 'safari', label: 'Safari', icon: '🧭' },
  { value: 'edge', label: 'Edge', icon: '🔷' },
  { value: 'opera', label: 'Opera', icon: '🔴' },
]

// ── ProxySelector: single button + searchable dropdown ───────────────────────
interface ProxySelectorProps {
  proxies: import('../../types').Proxy[]
  currentHost: string
  currentPort: string
  onSelect: (p: import('../../types').Proxy) => void
  onClear: () => void
}

function ProxySelector({ proxies, currentHost, currentPort, onSelect, onClear }: ProxySelectorProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const filtered = proxies.filter(p => {
    const q = search.toLowerCase()
    return (
      (p.name || '').toLowerCase().includes(q) ||
      p.host.toLowerCase().includes(q) ||
      p.port.includes(q) ||
      p.type.toLowerCase().includes(q)
    )
  })

  const selected = proxies.find(p => p.host === currentHost && p.port === currentPort)

  const TYPE_COLORS: Record<string, string> = {
    http: '#3b82f6', https: '#10b981', socks4: '#f59e0b', socks5: '#8b5cf6',
  }

  return (
    <div ref={ref} className="relative">
      <label className="form-label">Select from saved proxies</label>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all duration-200"
        style={{
          background: open ? 'rgba(124,58,237,0.08)' : 'rgba(255,255,255,0.04)',
          border: open ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.08)',
          color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe size={13} style={{ flexShrink: 0, color: selected ? TYPE_COLORS[selected.type] || '#8b5cf6' : 'var(--text-muted)' }} />
          {selected ? (
            <span className="truncate text-xs">
              <span className="font-semibold" style={{ color: TYPE_COLORS[selected.type] || '#8b5cf6' }}>
                {selected.type.toUpperCase()}
              </span>
              {' · '}
              {selected.name || `${selected.host}:${selected.port}`}
            </span>
          ) : (
            <span className="text-xs">Select from {proxies.length} saved proxies...</span>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {selected && (
            <span
              onClick={(e) => { e.stopPropagation(); onClear(); setOpen(false) }}
              className="w-4 h-4 rounded flex items-center justify-center text-xs cursor-pointer"
              style={{ color: '#ef4444', background: 'rgba(239,68,68,0.1)' }}
              title="Clear selection"
            >✕</span>
          )}
          <ChevronDown size={13} style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
        </div>
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden animate-scaleIn"
          style={{
            background: 'var(--modal-bg)',
            border: '1px solid var(--modal-border)',
            boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
            zIndex: 10000,
            maxHeight: '220px',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Search bar */}
          <div className="p-2 flex-shrink-0" style={{ borderBottom: '1px solid var(--border-inner)' }}>
            <div className="relative">
              <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Search by name, host, type..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input-field pl-7 text-xs"
                style={{ height: '30px', padding: '0 8px 0 26px' }}
                autoFocus
                onClick={e => e.stopPropagation()}
              />
            </div>
          </div>

          {/* List */}
          <div className="overflow-y-auto flex-1">
            {/* No proxy option */}
            <button
              type="button"
              onClick={() => { onClear(); setOpen(false); setSearch('') }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left transition-all duration-150"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ fontSize: 12 }}>🚫</span>
              <span className="text-xs">No proxy (direct connection)</span>
            </button>

            {filtered.length === 0 && search && (
              <div className="px-3 py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No proxies match "{search}"
              </div>
            )}

            {filtered.map(p => {
              const isActive = p.host === currentHost && p.port === currentPort
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { onSelect(p); setOpen(false); setSearch('') }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left transition-all duration-150"
                  style={{ background: isActive ? 'rgba(124,58,237,0.1)' : 'transparent' }}
                  onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
                  onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent' }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="text-xs font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                      style={{ background: `${TYPE_COLORS[p.type] || '#8b5cf6'}20`, color: TYPE_COLORS[p.type] || '#8b5cf6', fontSize: 9 }}
                    >
                      {p.type.toUpperCase()}
                    </span>
                    <span className="text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                      {p.name || `${p.host}:${p.port}`}
                    </span>
                    {p.username && (
                      <span className="text-xs flex-shrink-0" style={{ color: 'var(--text-muted)', fontSize: 10 }}>🔐</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-xs font-mono" style={{ color: 'var(--text-muted)', fontSize: 10 }}>
                      {p.host}:{p.port}
                    </span>
                    {isActive && <Check size={11} style={{ color: '#a78bfa' }} />}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default function CreateProfileModal({ profile, onClose, onSave }: CreateProfileModalProps) {
  const { addProfile, updateProfile: updateStoreProfile, proxies, addNotification } = useStore()
  const [activeTab, setActiveTab] = useState<TabId>('basic')
  const [isSaving, setIsSaving] = useState(false)
  const [isAutoGeo, setIsAutoGeo] = useState(false)
  const isEditing = !!profile

  const [form, setForm] = useState({
    name: '',
    os: 'windows' as OS,
    browser: 'chrome' as BrowserType,
    browserVersion: '120.0.0.0',
    notes: '',
    tags: '',
    folder: '',
    color: PROFILE_COLORS[0],
    fingerprint: generateFingerprint('windows', 'chrome'),
    proxy: {
      enabled: false,
      type: 'http' as ProxyType,
      host: '',
      port: '',
      username: '',
      password: '',
    },
    extensions: [] as string[],
  })

  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name,
        os: profile.os,
        browser: profile.browser,
        browserVersion: profile.browserVersion,
        notes: profile.notes || '',
        tags: (profile.tags || []).join(', '),
        folder: profile.folder || '',
        color: profile.color || PROFILE_COLORS[0],
        fingerprint: profile.fingerprint || generateFingerprint(profile.os, profile.browser),
        proxy: profile.proxy || { enabled: false, type: 'http', host: '', port: '', username: '', password: '' },
        extensions: profile.extensions || [],
      })
    }
  }, [profile])

  const handleOSChange = (os: OS) => {
    setForm(f => ({ ...f, os, fingerprint: generateFingerprint(os, f.browser), browserVersion: getBrowserVersion(f.browser) }))
  }

  const handleBrowserChange = (browser: BrowserType) => {
    setForm(f => ({ ...f, browser, fingerprint: generateFingerprint(f.os, browser), browserVersion: getBrowserVersion(browser) }))
  }

  const handleRegenerateFingerprint = () => {
    setForm(f => ({ ...f, fingerprint: generateFingerprint(f.os, f.browser) }))
    addNotification({ type: 'success', title: 'Fingerprint regenerated!' })
  }

  const updateFingerprint = (key: string, value: any) => {
    setForm(f => ({ ...f, fingerprint: { ...f.fingerprint, [key]: value } }))
  }

  const updateProxy = (key: string, value: any) => {
    setForm(f => ({ ...f, proxy: { ...f.proxy, [key]: value } }))
  }

  // Auto-set geolocation from proxy IP
  const handleAutoGeoFromProxy = async () => {
    if (!form.proxy.enabled || !form.proxy.host || !form.proxy.port) {
      addNotification({ type: 'warning', title: 'Enable proxy first', message: 'Set proxy host & port in the Proxy tab' })
      return
    }
    setIsAutoGeo(true)
    try {
      const result = await window.electronAPI.testProxy({
        host: form.proxy.host,
        port: form.proxy.port,
        username: form.proxy.username,
        password: form.proxy.password,
        type: form.proxy.type,
      })
      if (result.success && result.lat !== undefined && result.lon !== undefined) {
        updateFingerprint('geoSpoofEnabled', true)
        updateFingerprint('geoLatitude', result.lat)
        updateFingerprint('geoLongitude', result.lon)
        updateFingerprint('geoAccuracy', 50)
        // Also auto-set timezone if available
        if (result.timezone) {
          // Match to our TIMEZONES list
          const matchedTz = TIMEZONES.find(tz => tz === result.timezone)
          if (matchedTz) updateFingerprint('timezone', matchedTz)
        }
        addNotification({
          type: 'success',
          title: '📍 Geo auto-set!',
          message: `${result.city || ''}${result.city ? ', ' : ''}${result.country || ''} · ${result.lat.toFixed(4)}, ${result.lon.toFixed(4)}`,
        })
      } else if (result.success) {
        addNotification({ type: 'warning', title: 'Proxy works but no geo data', message: 'HTTP proxy required for geo detection' })
      } else {
        addNotification({ type: 'error', title: 'Proxy test failed', message: result.error })
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Auto geo failed', message: err.message })
    } finally {
      setIsAutoGeo(false)
    }
  }

  const handleSave = async () => {
    if (!form.name.trim()) {
      addNotification({ type: 'error', title: 'Profile name is required' })
      return
    }
    setIsSaving(true)
    try {
      const profileData = {
        name: form.name.trim(),
        os: form.os,
        browser: form.browser,
        browserVersion: form.browserVersion,
        notes: form.notes,
        tags: form.tags.split(',').map((t: string) => t.trim()).filter(Boolean),
        folder: form.folder,
        color: form.color,
        fingerprint: form.fingerprint,
        proxy: form.proxy,
        extensions: form.extensions,
      }
      if (isEditing && profile) {
        const updated = await window.electronAPI.updateProfile(profile.id, profileData)
        if (updated) {
          updateStoreProfile(profile.id, updated)
          addNotification({ type: 'success', title: 'Profile updated!', message: form.name })
        }
      } else {
        const created = await window.electronAPI.createProfile(profileData)
        if (created) {
          addProfile(created)
          addNotification({ type: 'success', title: 'Profile created!', message: form.name })
        }
      }
      onSave()
      onClose()
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Save failed', message: err.message })
    } finally {
      setIsSaving(false)
    }
  }

  const modalContent = (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        padding: '16px',
      }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl animate-scaleIn"
        style={{
          background: 'var(--modal-bg)',
          border: '1px solid var(--modal-border)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.8)',
          height: 'calc(100vh - 80px)',
          maxHeight: '720px',
          minHeight: '500px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
              {isEditing ? 'Edit Profile' : 'Create New Profile'}
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isEditing ? 'Update browser profile settings' : 'Configure a new anti-detect browser profile'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
            onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.color = '#ef4444' }}
            onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 py-2 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`tab-item flex items-center gap-1.5 ${activeTab === tab.id ? 'active' : ''}`}>
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">

          {/* ── BASIC TAB ── */}
          {activeTab === 'basic' && (
            <div className="space-y-5">
              <div>
                <label className="form-label">Profile Name *</label>
                <input type="text" className="input-field" placeholder="e.g. Facebook Account 1" value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>

              <div>
                <label className="form-label">Profile Color</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {PROFILE_COLORS.map(color => (
                    <button key={color} onClick={() => setForm(f => ({ ...f, color }))} className="w-7 h-7 rounded-lg transition-all duration-200"
                      style={{ background: color, border: form.color === color ? '2px solid white' : '2px solid transparent', boxShadow: form.color === color ? `0 0 8px ${color}80` : 'none', transform: form.color === color ? 'scale(1.15)' : 'scale(1)' }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label">Operating System</label>
                <div className="grid grid-cols-5 gap-2">
                  {OS_OPTIONS.map(os => (
                    <button key={os.value} onClick={() => handleOSChange(os.value)} className="flex flex-col items-center gap-1.5 p-3 rounded-xl transition-all duration-200"
                      style={{ background: form.os === os.value ? 'rgba(124,58,237,0.15)' : 'rgba(255,255,255,0.03)', border: form.os === os.value ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.06)' }}
                    >
                      <span className="text-xl">{os.icon}</span>
                      <span className="text-xs font-medium" style={{ color: form.os === os.value ? '#a78bfa' : 'var(--text-muted)' }}>{os.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label">Browser</label>
                <div className="grid grid-cols-5 gap-2">
                  {BROWSER_OPTIONS.map(br => (
                    <button key={br.value} onClick={() => handleBrowserChange(br.value)} className="flex flex-col items-center gap-1.5 p-3 rounded-xl transition-all duration-200"
                      style={{ background: form.browser === br.value ? 'rgba(124,58,237,0.15)' : 'rgba(255,255,255,0.03)', border: form.browser === br.value ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.06)' }}
                    >
                      <span className="text-xl">{br.icon}</span>
                      <span className="text-xs font-medium" style={{ color: form.browser === br.value ? '#a78bfa' : 'var(--text-muted)' }}>{br.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label">Notes</label>
                <textarea className="input-field resize-none" rows={3} placeholder="Optional notes..." value={form.notes} onChange={(e) => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>

              <div>
                <label className="form-label">Tags (comma separated)</label>
                <input type="text" className="input-field" placeholder="e.g. social, work, testing" value={form.tags} onChange={(e) => setForm(f => ({ ...f, tags: e.target.value }))} />
              </div>
            </div>
          )}

          {/* ── FINGERPRINT TAB ── */}
          {activeTab === 'fingerprint' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Browser Fingerprint</h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Customize how this browser appears to websites</p>
                </div>
                <button onClick={handleRegenerateFingerprint} className="btn-secondary text-xs">
                  <RefreshCw size={12} />Regenerate
                </button>
              </div>

              <div>
                <label className="form-label">User Agent</label>
                <textarea className="input-field resize-none font-mono text-xs" rows={3} value={form.fingerprint.userAgent} onChange={(e) => updateFingerprint('userAgent', e.target.value)} />
              </div>

              <div>
                <label className="form-label">Screen Resolution</label>
                <select className="select-field" value={`${form.fingerprint.screenWidth}x${form.fingerprint.screenHeight}`}
                  onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); updateFingerprint('screenWidth', w); updateFingerprint('screenHeight', h) }}>
                  {SCREEN_RESOLUTIONS.map(r => <option key={r.label} value={`${r.width}x${r.height}`}>{r.label}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Timezone</label>
                  <select className="select-field" value={form.fingerprint.timezone} onChange={(e) => updateFingerprint('timezone', e.target.value)}>
                    {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Language</label>
                  <select className="select-field" value={form.fingerprint.language} onChange={(e) => updateFingerprint('language', e.target.value)}>
                    {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="form-label">CPU Cores</label>
                  <select className="select-field" value={form.fingerprint.hardwareConcurrency} onChange={(e) => updateFingerprint('hardwareConcurrency', Number(e.target.value))}>
                    {[2, 4, 6, 8, 12, 16].map(n => <option key={n} value={n}>{n} cores</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Device Memory</label>
                  <select className="select-field" value={form.fingerprint.deviceMemory} onChange={(e) => updateFingerprint('deviceMemory', Number(e.target.value))}>
                    {[2, 4, 8, 16].map(n => <option key={n} value={n}>{n} GB</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <label className="form-label">Privacy Options</label>
                {[
                  { key: 'canvasNoise', label: 'Canvas Noise', desc: 'Add noise to canvas fingerprint' },
                  { key: 'webglNoise', label: 'WebGL Noise', desc: 'Randomize WebGL fingerprint' },
                  { key: 'audioNoise', label: 'Audio Noise', desc: 'Spoof audio context fingerprint' },
                  { key: 'doNotTrack', label: 'Do Not Track', desc: 'Enable DNT header' },
                ].map(item => (
                  <div key={item.key} className="flex items-center justify-between p-3 rounded-xl"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div>
                      <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{item.label}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.desc}</div>
                    </div>
                    <button onClick={() => updateFingerprint(item.key, !(form.fingerprint as any)[item.key])} className="toggle"
                      style={{ background: (form.fingerprint as any)[item.key] ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : 'rgba(255,255,255,0.1)' }}>
                      <span className="toggle-thumb" style={{ transform: (form.fingerprint as any)[item.key] ? 'translateX(16px)' : 'translateX(2px)' }} />
                    </button>
                  </div>
                ))}
              </div>

              {/* ── GEOLOCATION SPOOFING ── */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin size={14} style={{ color: '#10b981' }} />
                    <div>
                      <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Geolocation Spoofing</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Override GPS location reported to websites</div>
                    </div>
                  </div>
                  <button onClick={() => updateFingerprint('geoSpoofEnabled', !form.fingerprint.geoSpoofEnabled)} className="toggle"
                    style={{ background: form.fingerprint.geoSpoofEnabled ? 'linear-gradient(135deg,#10b981,#059669)' : 'rgba(255,255,255,0.1)' }}>
                    <span className="toggle-thumb" style={{ transform: form.fingerprint.geoSpoofEnabled ? 'translateX(16px)' : 'translateX(2px)' }} />
                  </button>
                </div>

                {form.fingerprint.geoSpoofEnabled && (
                  <div className="space-y-3 animate-fadeIn">
                    {/* Auto from proxy button */}
                    {form.proxy.enabled && form.proxy.host && (
                      <button
                        type="button"
                        onClick={handleAutoGeoFromProxy}
                        disabled={isAutoGeo}
                        className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-all duration-200"
                        style={{
                          background: 'rgba(16,185,129,0.1)',
                          border: '1px solid rgba(16,185,129,0.3)',
                          color: '#10b981',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.18)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.1)' }}
                      >
                        {isAutoGeo
                          ? <><div className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />Detecting location...</>
                          : <>📍 Auto dari Proxy IP</>
                        }
                      </button>
                    )}
                    {/* City presets */}
                    <div>
                      <label className="form-label">Quick Presets</label>
                      <div className="flex flex-wrap gap-1.5">
                        {GEO_PRESETS.map(p => (
                          <button key={p.name} type="button"
                            onClick={() => { updateFingerprint('geoLatitude', p.lat); updateFingerprint('geoLongitude', p.lng); updateFingerprint('geoAccuracy', p.accuracy) }}
                            className="px-2 py-1 rounded-lg text-xs transition-all duration-150"
                            style={{
                              background: form.fingerprint.geoLatitude === p.lat ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.04)',
                              border: form.fingerprint.geoLatitude === p.lat ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(255,255,255,0.06)',
                              color: form.fingerprint.geoLatitude === p.lat ? '#10b981' : 'var(--text-muted)',
                            }}
                          >{p.name}</button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="form-label">Latitude</label>
                        <input type="number" step="0.0001" className="input-field text-xs" placeholder="-6.2088"
                          value={form.fingerprint.geoLatitude ?? ''} onChange={e => updateFingerprint('geoLatitude', parseFloat(e.target.value) || 0)} />
                      </div>
                      <div>
                        <label className="form-label">Longitude</label>
                        <input type="number" step="0.0001" className="input-field text-xs" placeholder="106.8456"
                          value={form.fingerprint.geoLongitude ?? ''} onChange={e => updateFingerprint('geoLongitude', parseFloat(e.target.value) || 0)} />
                      </div>
                      <div>
                        <label className="form-label">Accuracy (m)</label>
                        <input type="number" className="input-field text-xs" placeholder="50"
                          value={form.fingerprint.geoAccuracy ?? 50} onChange={e => updateFingerprint('geoAccuracy', parseInt(e.target.value) || 50)} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── PROXY TAB ── */}
          {activeTab === 'proxy' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between p-4 rounded-xl"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Enable Proxy</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Route traffic through a proxy server</div>
                </div>
                <button onClick={() => updateProxy('enabled', !form.proxy.enabled)} className="toggle"
                  style={{ background: form.proxy.enabled ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : 'rgba(255,255,255,0.1)' }}>
                  <span className="toggle-thumb" style={{ transform: form.proxy.enabled ? 'translateX(16px)' : 'translateX(2px)' }} />
                </button>
              </div>

              {form.proxy.enabled && (
                <div className="space-y-4 animate-fadeIn">
                  <div>
                    <label className="form-label">Proxy Type</label>
                    <div className="grid grid-cols-4 gap-2">
                      {(['http', 'https', 'socks4', 'socks5'] as ProxyType[]).map(type => (
                        <button key={type} onClick={() => updateProxy('type', type)} className="py-2 rounded-xl text-xs font-medium transition-all duration-200"
                          style={{ background: form.proxy.type === type ? 'rgba(124,58,237,0.2)' : 'rgba(255,255,255,0.04)', border: form.proxy.type === type ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.06)', color: form.proxy.type === type ? '#a78bfa' : 'var(--text-muted)' }}>
                          {type.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="form-label">Host / IP</label>
                      <input type="text" className="input-field" placeholder="192.168.1.1 or proxy.example.com" value={form.proxy.host} onChange={(e) => updateProxy('host', e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label">Port</label>
                      <input type="text" className="input-field" placeholder="8080" value={form.proxy.port} onChange={(e) => updateProxy('port', e.target.value)} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="form-label">Username (optional)</label>
                      <input type="text" className="input-field" placeholder="Username" value={form.proxy.username} onChange={(e) => updateProxy('username', e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label">Password (optional)</label>
                      <input type="password" className="input-field" placeholder="Password" value={form.proxy.password} onChange={(e) => updateProxy('password', e.target.value)} />
                    </div>
                  </div>

                  {/* ── Saved Proxy Selector (single button + searchable dropdown) ── */}
                  {proxies.length > 0 && (
                    <ProxySelector
                      proxies={proxies}
                      currentHost={form.proxy.host}
                      currentPort={form.proxy.port}
                      onSelect={(p) => {
                        updateProxy('type', p.type)
                        updateProxy('host', p.host)
                        updateProxy('port', p.port)
                        updateProxy('username', p.username || '')
                        updateProxy('password', p.password || '')
                      }}
                      onClear={() => {
                        updateProxy('host', '')
                        updateProxy('port', '')
                        updateProxy('username', '')
                        updateProxy('password', '')
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── ADVANCED TAB ── */}
          {activeTab === 'advanced' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Advanced Settings</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Fine-tune browser behavior and privacy settings</p>
              </div>

              <div>
                <label className="form-label">WebRTC Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'disabled', label: 'Disabled', desc: 'Block WebRTC' },
                    { value: 'real', label: 'Real IP', desc: 'Use real IP' },
                    { value: 'fake', label: 'Fake IP', desc: 'Spoof IP' },
                  ].map(opt => (
                    <button key={opt.value} onClick={() => updateFingerprint('webrtcMode', opt.value)} className="p-3 rounded-xl text-left transition-all duration-200"
                      style={{ background: form.fingerprint.webrtcMode === opt.value ? 'rgba(124,58,237,0.15)' : 'rgba(255,255,255,0.03)', border: form.fingerprint.webrtcMode === opt.value ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.06)' }}>
                      <div className="text-xs font-semibold mb-0.5" style={{ color: form.fingerprint.webrtcMode === opt.value ? '#a78bfa' : 'var(--text-primary)' }}>{opt.label}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label">Device Pixel Ratio</label>
                <select className="select-field" value={form.fingerprint.pixelRatio} onChange={(e) => updateFingerprint('pixelRatio', Number(e.target.value))}>
                  {[1, 1.25, 1.5, 2, 2.5, 3].map(r => <option key={r} value={r}>{r}x</option>)}
                </select>
              </div>

              <div>
                <label className="form-label">Color Depth</label>
                <select className="select-field" value={form.fingerprint.colorDepth} onChange={(e) => updateFingerprint('colorDepth', Number(e.target.value))}>
                  {[16, 24, 32].map(d => <option key={d} value={d}>{d}-bit</option>)}
                </select>
              </div>

              {/* ── MOBILE EMULATION ── */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.15)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone size={14} style={{ color: '#6366f1' }} />
                    <div>
                      <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Mobile Emulation</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Emulate a mobile device in the built-in browser</div>
                    </div>
                  </div>
                  <button
                    onClick={() => updateFingerprint('mobileEmulation', form.fingerprint.mobileEmulation?.enabled
                      ? { ...form.fingerprint.mobileEmulation, enabled: false }
                      : { enabled: true, device: 'iPhone 15 Pro', width: 393, height: 852, deviceScaleFactor: 3, userAgent: MOBILE_DEVICES[0].userAgent, touch: true }
                    )}
                    className="toggle"
                    style={{ background: form.fingerprint.mobileEmulation?.enabled ? 'linear-gradient(135deg,#6366f1,#4f46e5)' : 'rgba(255,255,255,0.1)' }}>
                    <span className="toggle-thumb" style={{ transform: form.fingerprint.mobileEmulation?.enabled ? 'translateX(16px)' : 'translateX(2px)' }} />
                  </button>
                </div>

                {form.fingerprint.mobileEmulation?.enabled && (
                  <div className="space-y-3 animate-fadeIn">
                    <div>
                      <label className="form-label">Device</label>
                      <select className="select-field" value={form.fingerprint.mobileEmulation.device}
                        onChange={e => {
                          const dev = MOBILE_DEVICES.find(d => d.name === e.target.value)
                          if (dev) updateFingerprint('mobileEmulation', { enabled: true, device: dev.name, width: dev.width, height: dev.height, deviceScaleFactor: dev.deviceScaleFactor, userAgent: dev.userAgent, touch: dev.touch })
                        }}>
                        {MOBILE_DEVICES.map(d => <option key={d.name} value={d.name}>{d.emoji} {d.name} ({d.width}×{d.height})</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl" style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.15)' }}>
                      <div className="text-center">
                        <div className="text-xs font-bold" style={{ color: '#818cf8' }}>{form.fingerprint.mobileEmulation.width}px</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Width</div>
                      </div>
                      <div className="text-center">
                        <div className="text-xs font-bold" style={{ color: '#818cf8' }}>{form.fingerprint.mobileEmulation.height}px</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Height</div>
                      </div>
                      <div className="text-center">
                        <div className="text-xs font-bold" style={{ color: '#818cf8' }}>{form.fingerprint.mobileEmulation.deviceScaleFactor}x</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>DPR</div>
                      </div>
                    </div>
                    <div className="text-xs p-2 rounded-lg font-mono truncate" style={{ background: 'rgba(0,0,0,0.3)', color: '#a5b4fc' }}>
                      {form.fingerprint.mobileEmulation.userAgent.substring(0, 80)}...
                    </div>
                  </div>
                )}
              </div>

              {/* ── WebGL GPU Preset ── */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.15)' }}>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>WebGL GPU Preset</div>
                <select className="select-field" value={`${form.fingerprint.webglVendor}||${form.fingerprint.webglRenderer}`}
                  onChange={e => {
                    const [vendor, renderer] = e.target.value.split('||')
                    updateFingerprint('webglVendor', vendor)
                    updateFingerprint('webglRenderer', renderer)
                  }}>
                  {[
                    { label: '🔵 Intel UHD 620', vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🔵 Intel HD 630', vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🔵 Intel Iris Xe', vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🟢 NVIDIA GTX 1060', vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🟢 NVIDIA RTX 3060', vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🟢 NVIDIA GTX 1650', vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🔴 AMD RX 580', vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 580 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                    { label: '🔴 AMD RX 6600 XT', vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6600 XT Direct3D11 vs_5_0 ps_5_0, D3D11)' },
                  ].map(p => (
                    <option key={p.renderer} value={`${p.vendor}||${p.renderer}`}>{p.label}</option>
                  ))}
                </select>
                <div className="text-xs font-mono truncate" style={{ color: 'var(--text-muted)', fontSize: 10 }}>
                  {form.fingerprint.webglRenderer}
                </div>
              </div>

              {/* ── Battery ── */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Battery Level</label>
                  <select className="select-field" value={form.fingerprint.batteryLevel ?? 1.0}
                    onChange={e => updateFingerprint('batteryLevel', parseFloat(e.target.value))}>
                    {[1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map(v => (
                      <option key={v} value={v}>{Math.round(v * 100)}%</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Battery Status</label>
                  <select className="select-field" value={form.fingerprint.batteryCharging ? 'charging' : 'discharging'}
                    onChange={e => updateFingerprint('batteryCharging', e.target.value === 'charging')}>
                    <option value="charging">⚡ Charging</option>
                    <option value="discharging">🔋 Discharging</option>
                  </select>
                </div>
              </div>

              {/* ── Connection ── */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="form-label">Connection</label>
                  <select className="select-field" value={form.fingerprint.connectionType ?? '4g'}
                    onChange={e => updateFingerprint('connectionType', e.target.value)}>
                    <option value="wifi">📶 WiFi</option>
                    <option value="4g">📱 4G</option>
                    <option value="3g">📱 3G</option>
                    <option value="2g">📱 2G</option>
                    <option value="slow-2g">📱 Slow 2G</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Downlink (Mbps)</label>
                  <select className="select-field" value={form.fingerprint.connectionDownlink ?? 10}
                    onChange={e => updateFingerprint('connectionDownlink', parseFloat(e.target.value))}>
                    {[500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5].map(v => (
                      <option key={v} value={v}>{v} Mbps</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">RTT (ms)</label>
                  <select className="select-field" value={form.fingerprint.connectionRtt ?? 50}
                    onChange={e => updateFingerprint('connectionRtt', parseInt(e.target.value))}>
                    {[10, 20, 30, 50, 80, 100, 150, 200, 300].map(v => (
                      <option key={v} value={v}>{v} ms</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ── Chrome Extensions ── */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Puzzle size={14} style={{ color: '#10b981' }} />
                    <div>
                      <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Chrome Extensions</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Load unpacked extensions (folder with manifest.json)</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const result = await (window.electronAPI as any).browseForExtension?.()
                      if (result && typeof result === 'string') {
                        setForm(f => ({ ...f, extensions: [...(f.extensions || []), result] }))
                        addNotification({ type: 'success', title: '🧩 Extension added', message: result.split(/[\\/]/).pop() })
                      } else if (result?.error) {
                        addNotification({ type: 'error', title: 'Invalid extension', message: result.error })
                      }
                    }}
                    className="btn-secondary text-xs"
                    style={{ fontSize: 11 }}
                  >
                    + Add Extension
                  </button>
                </div>
                {form.extensions && form.extensions.length > 0 ? (
                  <div className="space-y-2">
                    {form.extensions.map((extPath, i) => (
                      <div key={i} className="flex items-center justify-between p-2 rounded-lg"
                        style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                        <div className="flex items-center gap-2 min-w-0">
                          <span style={{ fontSize: 14 }}>🧩</span>
                          <span className="text-xs truncate font-mono" style={{ color: '#10b981' }}>
                            {extPath.split(/[\\/]/).pop()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setForm(f => ({ ...f, extensions: f.extensions.filter((_, idx) => idx !== i) }))}
                          className="text-xs flex-shrink-0 ml-2"
                          style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer' }}
                        >✕</button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-center py-2" style={{ color: 'var(--text-muted)' }}>
                    No extensions added. Click "+ Add Extension" to browse.
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl" style={{ background: 'rgba(124,58,237,0.05)', border: '1px solid rgba(124,58,237,0.15)' }}>
                <div className="text-xs font-semibold mb-3" style={{ color: '#a78bfa' }}>Fingerprint Summary</div>
                <div className="space-y-2">
                  {[
                    { label: 'User Agent', value: form.fingerprint.userAgent.substring(0, 50) + '...' },
                    { label: 'Resolution', value: `${form.fingerprint.screenWidth}×${form.fingerprint.screenHeight}` },
                    { label: 'Timezone', value: form.fingerprint.timezone },
                    { label: 'Language', value: form.fingerprint.language },
                    { label: 'CPU Cores', value: `${form.fingerprint.hardwareConcurrency} cores` },
                    { label: 'Memory', value: `${form.fingerprint.deviceMemory} GB` },
                  ].map(item => (
                    <div key={item.label} className="flex items-center justify-between">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.label}</span>
                      <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 flex-shrink-0" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={handleSave} disabled={isSaving} className="btn-primary">
            {isSaving ? (
              <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />Saving...</>
            ) : (
              <>{isEditing ? 'Update Profile' : 'Create Profile'}</>
            )}
          </button>
        </div>
      </div>
    </div>
  )

  return ReactDOM.createPortal(modalContent, document.body)
}
