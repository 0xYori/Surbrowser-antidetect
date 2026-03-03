import React, { useState, useEffect } from 'react'
import { useStore } from '../../store/useStore'
import { AppSettings } from '../../types'
import { Save, FolderOpen, RefreshCw, Shield, Monitor, Info, Chrome, CheckCircle, Globe, Play, Palette, Lock, Trash2 } from 'lucide-react'

interface SettingsProps {
  onRefresh: () => void
}

export default function Settings({ onRefresh }: SettingsProps) {
  const { settings, setSettings, addNotification } = useStore()
  const [form, setForm] = useState<AppSettings>({
    chromePath: '',
    theme: 'dark',
    language: 'en',
    autoUpdate: true,
    startMinimized: false,
    closeToTray: false,
    browserMode: 'internal',
  })
  const [isSaving, setIsSaving] = useState(false)
  const [isDetecting, setIsDetecting] = useState(false)
  const [isBrowsing, setIsBrowsing] = useState(false)
  const [appVersion, setAppVersion] = useState('1.0.0')

  useEffect(() => {
    if (settings) {
      setForm(settings)
    }
    window.electronAPI?.getAppVersion().then(v => setAppVersion(v)).catch(() => {})
  }, [settings])

  // Auto-detect chrome on mount if path is empty
  useEffect(() => {
    if (!form.chromePath) {
      handleDetectChrome(true)
    }
  }, [])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const updated = await window.electronAPI.updateSettings(form)
      setSettings(updated)
      addNotification({ type: 'success', title: 'Settings saved!' })
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Save failed', message: err.message })
    } finally {
      setIsSaving(false)
    }
  }

  const handleDetectChrome = async (silent = false) => {
    setIsDetecting(true)
    try {
      const path = await window.electronAPI.findChrome()
      if (path) {
        setForm(f => ({ ...f, chromePath: path }))
        if (!silent) addNotification({ type: 'success', title: 'Browser detected!', message: path })
      } else {
        if (!silent) addNotification({ type: 'warning', title: 'Browser not found', message: 'Please browse to chrome-win/chrome.exe manually' })
      }
    } catch (err: any) {
      if (!silent) addNotification({ type: 'error', title: 'Detection failed', message: err.message })
    } finally {
      setIsDetecting(false)
    }
  }

  const handleBrowseChrome = async () => {
    setIsBrowsing(true)
    try {
      const path = await (window.electronAPI as any).browseForChrome()
      if (path) {
        setForm(f => ({ ...f, chromePath: path }))
        addNotification({ type: 'success', title: 'Browser selected!', message: path })
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Browse failed', message: err.message })
    } finally {
      setIsBrowsing(false)
    }
  }

  const updateForm = (key: keyof AppSettings, value: any) => {
    setForm(f => ({ ...f, [key]: value }))
  }

  const isBundled = form.chromePath?.includes('chrome-win') || form.chromePath?.includes('chrome-mac') || form.chromePath?.includes('chrome-linux')

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Settings</h2>
        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Configure application preferences</p>
      </div>

      {/* ── PENGATURAN BROWSER ── */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.15)', color: '#8b5cf6' }}>
            <Monitor size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Pengaturan Browser</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Pilih mode browser untuk membuka profil</p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          {/* Internal Browser */}
          <button
            onClick={() => {
              updateForm('browserMode', 'internal')
              // Auto-save immediately
              window.electronAPI.updateSettings({ ...form, browserMode: 'internal' })
                .then(updated => { if (updated) setSettings(updated) })
                .catch(() => {})
            }}
            className="relative p-4 rounded-xl text-left transition-all duration-200"
            style={{
              border: form.browserMode === 'internal'
                ? '2px solid rgba(16,185,129,0.6)'
                : '2px solid rgba(255,255,255,0.08)',
              background: form.browserMode === 'internal'
                ? 'rgba(16,185,129,0.08)'
                : 'rgba(255,255,255,0.02)',
              boxShadow: form.browserMode === 'internal'
                ? '0 0 16px rgba(16,185,129,0.15)'
                : 'none',
            }}
          >
            <div className="flex items-center gap-3 mb-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{
                  background: form.browserMode === 'internal'
                    ? 'rgba(16,185,129,0.2)'
                    : 'rgba(255,255,255,0.06)',
                }}
              >
                <Globe size={18} style={{ color: form.browserMode === 'internal' ? '#10b981' : 'var(--text-muted)' }} />
              </div>
              <div>
                <div className="text-sm font-bold" style={{ color: form.browserMode === 'internal' ? '#10b981' : 'var(--text-primary)' }}>
                  Internal Browser
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Built-in Electron</div>
              </div>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Browser bawaan SurBrowser. Tidak perlu setup apapun. Mendukung multi-tab, proxy, fingerprint.
            </div>
            {form.browserMode === 'internal' && (
              <div
                className="absolute top-3 right-3 w-5 h-5 rounded-full flex items-center justify-center"
                style={{ background: '#10b981', boxShadow: '0 0 8px rgba(16,185,129,0.6)' }}
              >
                <span style={{ color: '#fff', fontSize: 9, fontWeight: 900 }}>✓</span>
              </div>
            )}
          </button>

          {/* External Browser */}
          <button
            onClick={() => {
              updateForm('browserMode', 'external')
              // Auto-save immediately
              window.electronAPI.updateSettings({ ...form, browserMode: 'external' })
                .then(updated => { if (updated) setSettings(updated) })
                .catch(() => {})
            }}
            className="relative p-4 rounded-xl text-left transition-all duration-200"
            style={{
              border: form.browserMode === 'external'
                ? '2px solid rgba(245,158,11,0.6)'
                : '2px solid rgba(255,255,255,0.08)',
              background: form.browserMode === 'external'
                ? 'rgba(245,158,11,0.08)'
                : 'rgba(255,255,255,0.02)',
              boxShadow: form.browserMode === 'external'
                ? '0 0 16px rgba(245,158,11,0.15)'
                : 'none',
            }}
          >
            <div className="flex items-center gap-3 mb-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{
                  background: form.browserMode === 'external'
                    ? 'rgba(245,158,11,0.2)'
                    : 'rgba(255,255,255,0.06)',
                }}
              >
                <Play size={18} style={{ color: form.browserMode === 'external' ? '#f59e0b' : 'var(--text-muted)' }} />
              </div>
              <div>
                <div className="text-sm font-bold" style={{ color: form.browserMode === 'external' ? '#f59e0b' : 'var(--text-primary)' }}>
                  External Browser
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Chrome / Chromium</div>
              </div>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Membuka Chrome/Chromium eksternal dengan fingerprint injection via extension.
            </div>
            {form.browserMode === 'external' && (
              <div
                className="absolute top-3 right-3 w-5 h-5 rounded-full flex items-center justify-center"
                style={{ background: '#f59e0b', boxShadow: '0 0 8px rgba(245,158,11,0.6)' }}
              >
                <span style={{ color: '#fff', fontSize: 9, fontWeight: 900 }}>✓</span>
              </div>
            )}
          </button>
        </div>

        {/* Chrome Path — only shown when External Browser is selected */}
        {form.browserMode === 'external' && (
          <div className="space-y-4 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex items-center gap-2 mb-3">
              <Chrome size={14} style={{ color: '#f59e0b' }} />
              <span className="text-xs font-semibold" style={{ color: '#f59e0b' }}>Chrome / Chromium Path</span>
            </div>
            <div>
              <div className="flex gap-2">
                <input
                  type="text"
                  className="input-field flex-1"
                  placeholder="e.g. chrome-win\chrome.exe"
                  value={form.chromePath}
                  onChange={(e) => updateForm('chromePath', e.target.value)}
                />
                <button
                  onClick={() => handleDetectChrome(false)}
                  disabled={isDetecting}
                  className="btn-secondary flex-shrink-0"
                  title="Auto-detect Chrome/Chromium"
                >
                  {isDetecting
                    ? <div className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                    : <RefreshCw size={14} />}
                  {isDetecting ? 'Detecting...' : 'Auto-detect'}
                </button>
                <button
                  onClick={handleBrowseChrome}
                  disabled={isBrowsing}
                  className="btn-secondary flex-shrink-0"
                  title="Browse for chrome.exe"
                >
                  {isBrowsing
                    ? <div className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                    : <FolderOpen size={14} />}
                  Browse
                </button>
              </div>
              <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                Path ke chrome-win/chrome.exe, Google Chrome, Brave, atau Edge
              </p>
            </div>

            {form.chromePath ? (
              <div className="space-y-2">
                {isBundled && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl" style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.25)' }}>
                    <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: 'linear-gradient(135deg,#7c3aed,#4f46e5)' }}>
                      <Chrome size={11} className="text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold" style={{ color: '#a78bfa' }}>✓ Bundled Chromium (chrome-win) Terdeteksi</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Menggunakan Chromium bawaan — tidak perlu install Chrome</div>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2 p-3 rounded-xl" style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                  <CheckCircle size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                  <span className="text-xs font-mono truncate" style={{ color: '#10b981' }}>{form.chromePath}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 p-3 rounded-xl" style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}>
                <span style={{ color: '#f59e0b', fontSize: 14 }}>⚠</span>
                <span className="text-xs" style={{ color: '#f59e0b' }}>Browser path belum diset. Klik <strong>Auto-detect</strong> atau <strong>Browse</strong> ke chrome-win/chrome.exe</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── THEME SELECTOR ── */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.15)', color: '#8b5cf6' }}>
            <Palette size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Appearance</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Pilih tema tampilan aplikasi</p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {[
            { id: 'dark',     name: 'Dark',     desc: 'Deep purple',  emoji: '🌙', colors: { bg: '#080812', sidebar: '#0e0e1f', card: '#13132a', accent: '#7c3aed', text: '#f1f5f9', textMuted: '#475569' } },
            { id: 'white',    name: 'White',    desc: 'Light mode',   emoji: '☀️', colors: { bg: '#f0f2f8', sidebar: '#e8eaf2', card: '#ffffff', accent: '#6366f1', text: '#0f172a', textMuted: '#94a3b8' } },
            { id: 'cyberpunk',name: 'Cyberpunk',desc: 'Neon black',   emoji: '⚡', colors: { bg: '#000000', sidebar: '#050510', card: '#0a0a1a', accent: '#00ff9f', text: '#e0fff0', textMuted: '#1a6644' } },
            { id: 'ocean',    name: 'Ocean',    desc: 'Deep blue',    emoji: '🌊', colors: { bg: '#020d1a', sidebar: '#041525', card: '#071e33', accent: '#06b6d4', text: '#e0f7ff', textMuted: '#1e4a6e' } },
            { id: 'forest',   name: 'Forest',   desc: 'Dark green',   emoji: '🌿', colors: { bg: '#030d06', sidebar: '#061409', card: '#0a1e0e', accent: '#22c55e', text: '#e8fdf0', textMuted: '#1a4a28' } },
            { id: 'rose',     name: 'Rose',     desc: 'Pink gold',    emoji: '🌸', colors: { bg: '#120008', sidebar: '#1e0010', card: '#2a0018', accent: '#f43f5e', text: '#fff0f4', textMuted: '#5a1a2a' } },
            { id: 'sunset',   name: 'Sunset',   desc: 'Warm amber',   emoji: '🌅', colors: { bg: '#0f0800', sidebar: '#1a0e00', card: '#241500', accent: '#fb923c', text: '#fff8f0', textMuted: '#5a3010' } },
            { id: 'midnight', name: 'Midnight', desc: 'Deep navy',    emoji: '🌃', colors: { bg: '#00020f', sidebar: '#010418', card: '#020720', accent: '#6366f1', text: '#eef0ff', textMuted: '#1e2060' } },
          ].map((theme) => {
            const isActive = form.theme === theme.id
            return (
              <button
                key={theme.id}
                onClick={() => {
                  const newTheme = theme.id
                  updateForm('theme', newTheme)
                  document.documentElement.setAttribute('data-theme', newTheme)
                  // ── Auto-save theme immediately (no need to click Save Settings) ──
                  localStorage.setItem('sb-theme', newTheme)
                  window.electronAPI.updateSettings({ ...form, theme: newTheme })
                    .then(updated => { if (updated) setSettings(updated) })
                    .catch(() => {})
                }}
                className="relative p-3 rounded-xl transition-all duration-300 text-left"
                style={{
                  border: isActive ? `2px solid ${theme.colors.accent}` : '2px solid rgba(255,255,255,0.07)',
                  background: isActive ? `${theme.colors.accent}12` : 'rgba(255,255,255,0.02)',
                  boxShadow: isActive ? `0 0 20px ${theme.colors.accent}25, inset 0 0 20px ${theme.colors.accent}05` : 'none',
                  transform: isActive ? 'scale(1.02)' : 'scale(1)',
                }}
              >
                {/* Mini UI Preview */}
                <div
                  className="w-full h-14 rounded-lg overflow-hidden mb-2 relative"
                  style={{ background: theme.colors.bg, border: `1px solid ${theme.colors.accent}20` }}
                >
                  <div className="absolute left-0 top-0 bottom-0 w-7" style={{ background: theme.colors.sidebar }} />
                  <div className="absolute left-1.5 top-1.5 w-4 h-4 rounded-full" style={{ background: theme.colors.accent, opacity: 0.9 }} />
                  <div className="absolute left-2 top-7 w-3 h-1 rounded" style={{ background: theme.colors.accent, opacity: 0.4 }} />
                  <div className="absolute left-2 top-9 w-3 h-1 rounded" style={{ background: theme.colors.textMuted, opacity: 0.3 }} />
                  <div className="absolute left-9 top-1.5 right-1.5 h-4 rounded" style={{ background: theme.colors.card, border: `1px solid ${theme.colors.accent}15` }} />
                  <div className="absolute left-10 top-2.5 w-8 h-1 rounded" style={{ background: theme.colors.accent, opacity: 0.7 }} />
                  <div className="absolute left-9 top-7 right-1.5 h-5 rounded" style={{ background: theme.colors.card, border: `1px solid ${theme.colors.accent}10` }} />
                  <div className="absolute right-2 top-2 w-6 h-2 rounded" style={{ background: theme.colors.accent, opacity: 0.85 }} />
                  <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(ellipse at 30% 50%, ${theme.colors.accent}06 0%, transparent 70%)` }} />
                </div>

                {/* Theme info */}
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span style={{ fontSize: 12 }}>{theme.emoji}</span>
                      <span className="text-xs font-bold" style={{ color: isActive ? theme.colors.accent : 'var(--text-primary)' }}>
                        {theme.name}
                      </span>
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)', fontSize: 10 }}>{theme.desc}</div>
                  </div>
                  {isActive && (
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ background: theme.colors.accent, boxShadow: `0 0 8px ${theme.colors.accent}60` }}
                    >
                      <span style={{ color: theme.id === 'white' ? '#fff' : '#000', fontSize: 9, fontWeight: 900 }}>✓</span>
                    </div>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        <p className="text-xs mt-3" style={{ color: 'var(--text-muted)' }}>
          💡 Tema diterapkan dan disimpan otomatis saat diklik.
        </p>
      </div>

      {/* General Settings */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(79,70,229,0.15)', color: '#6366f1' }}>
            <Shield size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>General Settings</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Application behavior preferences</p>
          </div>
        </div>

        <div className="space-y-3">
          {[
            { key: 'autoUpdate', label: 'Auto Update', desc: 'Automatically check for updates' },
            { key: 'startMinimized', label: 'Start Minimized', desc: 'Launch app minimized to taskbar' },
            { key: 'closeToTray', label: 'Close to Tray', desc: 'Minimize to system tray on close' },
          ].map(item => (
            <div key={item.key} className="flex items-center justify-between p-3 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div>
                <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{item.label}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.desc}</div>
              </div>
              <button
                onClick={() => updateForm(item.key as keyof AppSettings, !(form as any)[item.key])}
                className="toggle"
                style={{ background: (form as any)[item.key] ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : 'rgba(255,255,255,0.1)' }}
              >
                <span className="toggle-thumb" style={{ transform: (form as any)[item.key] ? 'translateX(16px)' : 'translateX(2px)' }} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* ── PRIVACY & SECURITY ── */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}>
            <Lock size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Privacy & Security</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Pengaturan privasi dan keamanan browser</p>
          </div>
        </div>

        <div className="space-y-3">
          {/* Auto Clear on Close */}
          <div className="flex items-center justify-between p-3 rounded-xl"
            style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.15)' }}>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
                <Trash2 size={14} />
              </div>
              <div>
                <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Auto Clear Cache & Session</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Hapus otomatis cache, cookies, localStorage, dan session data saat browser ditutup
                </div>
                {form.autoClearOnClose && (
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                      style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.25)' }}>
                      🗑️ Aktif — data dihapus saat tutup
                    </span>
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => {
                const newVal = !form.autoClearOnClose
                updateForm('autoClearOnClose', newVal)
                // Auto-save immediately
                window.electronAPI.updateSettings({ ...form, autoClearOnClose: newVal })
                  .then(updated => { if (updated) setSettings(updated) })
                  .catch(() => {})
                addNotification({
                  type: newVal ? 'success' : 'info',
                  title: newVal ? 'Auto Clear diaktifkan' : 'Auto Clear dinonaktifkan',
                  message: newVal ? 'Cache & session akan dihapus saat browser ditutup' : 'Data session akan disimpan',
                })
              }}
              className="toggle flex-shrink-0"
              style={{ background: form.autoClearOnClose ? 'linear-gradient(135deg,#ef4444,#dc2626)' : 'rgba(255,255,255,0.1)' }}
            >
              <span className="toggle-thumb" style={{ transform: form.autoClearOnClose ? 'translateX(16px)' : 'translateX(2px)' }} />
            </button>
          </div>

          {/* Info box */}
          <div className="p-3 rounded-xl text-xs" style={{ background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.15)', color: 'var(--text-muted)', lineHeight: 1.6 }}>
            <div className="font-semibold mb-1" style={{ color: '#60a5fa' }}>ℹ️ Yang dihapus saat Auto Clear aktif:</div>
            <ul className="space-y-0.5 ml-2">
              <li>• Cookies & session cookies</li>
              <li>• Cache (gambar, script, dll)</li>
              <li>• localStorage & sessionStorage</li>
              <li>• IndexedDB & WebSQL</li>
              <li>• Service Workers</li>
              <li>• <strong style={{ color: '#ef4444' }}>Tab session (tab tidak akan restore saat buka ulang)</strong></li>
            </ul>
            <div className="mt-1.5" style={{ color: '#f59e0b' }}>⚠️ Login akan hilang & tab tidak tersimpan setiap kali browser ditutup</div>
          </div>
        </div>
      </div>

      {/* About */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(8,145,178,0.15)', color: '#0891b2' }}>
            <Info size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>About SurBrowser</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Application information</p>
          </div>
        </div>

        <div className="space-y-3">
          {[
            { label: 'Version', value: `v${appVersion}` },
            { label: 'Platform', value: navigator.platform || 'Unknown' },
            { label: 'Engine', value: 'Electron + React + Chromium' },
            { label: 'Browser', value: settings?.chromePath?.includes('chrome-win') ? '🟢 Bundled Chromium (chrome-win)' : settings?.chromePath ? '🔵 System Browser' : '⚠️ Not configured' },
            { label: 'Anti-detect', value: 'Canvas, WebGL, Audio, Timezone, Language' },
          ].map(item => (
            <div key={item.label} className="flex items-center justify-between py-2"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.label}</span>
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{item.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 p-3 rounded-xl" style={{ background: 'linear-gradient(135deg,rgba(124,58,237,0.08),rgba(79,70,229,0.06))', border: '1px solid rgba(124,58,237,0.15)' }}>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg,#7c3aed,#4f46e5)' }}>
              <Shield size={12} className="text-white" />
            </div>
            <span className="text-xs font-bold gradient-text">SurBrowser</span>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Professional anti-detect browser manager by SurBrowser. Each profile has a unique fingerprint to prevent tracking and detection.
          </p>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button onClick={handleSave} disabled={isSaving} className="btn-primary">
          {isSaving ? (
            <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />Saving...</>
          ) : (
            <><Save size={16} />Save Settings</>
          )}
        </button>
      </div>
    </div>
  )
}
