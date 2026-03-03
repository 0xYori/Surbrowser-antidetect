import React, { useEffect, useCallback } from 'react'
import { useStore } from './store/useStore'
import Sidebar from './components/Layout/Sidebar'
import TopBar from './components/Layout/TopBar'
import Dashboard from './components/Dashboard/Dashboard'
import ProfileList from './components/Profiles/ProfileList'
import ProxyManager from './components/Proxy/ProxyManager'
import Settings from './components/Settings/Settings'
import NotificationToast from './components/UI/NotificationToast'
import BrowserApp from './browser/BrowserApp'

// Detect if this window is a built-in browser window (set via query param by main process)
const urlParams = new URLSearchParams(window.location.search)
const isBrowserMode = urlParams.get('mode') === 'browser'

// ─── Main App (profile manager) ──────────────────────────────────────────────
function MainApp() {
  const {
    currentPage,
    setProfiles,
    setProxies,
    setSettings,
    setStats,
    setRunningProfiles,
    settings,
  } = useStore()

  // Apply theme from localStorage immediately on first render (before settings load from IPC)
  useEffect(() => {
    const saved = localStorage.getItem('sb-theme') || 'dark'
    document.documentElement.setAttribute('data-theme', saved)
  }, [])

  // Apply + persist theme whenever settings.theme changes (after IPC load)
  // Only override if settings explicitly has a theme value (don't default to 'dark')
  useEffect(() => {
    if (!settings) return
    const theme = settings.theme  // could be 'dark' | 'white' | 'cyberpunk' | undefined
    if (theme) {
      document.documentElement.setAttribute('data-theme', theme)
      localStorage.setItem('sb-theme', theme)
    }
    // If settings.theme is undefined/empty, keep the localStorage value already applied
  }, [settings?.theme])

  const loadData = useCallback(async () => {
    try {
      const [profiles, proxies, settings, stats, running] = await Promise.all([
        window.electronAPI.getProfiles(),
        window.electronAPI.getProxies(),
        window.electronAPI.getSettings(),
        window.electronAPI.getStats(),
        window.electronAPI.getRunningProfiles(),
      ])
      setProfiles(profiles || [])
      setProxies(proxies || [])
      setSettings(settings)
      setStats(stats)
      setRunningProfiles(running || [])
    } catch (err) {
      console.error('Failed to load data:', err)
    }
  }, [setProfiles, setProxies, setSettings, setStats, setRunningProfiles])

  useEffect(() => {
    loadData()
    // Refresh running profiles every 5 seconds
    const interval = setInterval(async () => {
      try {
        const running = await window.electronAPI.getRunningProfiles()
        setRunningProfiles(running || [])
        const stats = await window.electronAPI.getStats()
        setStats(stats)
      } catch {}
    }, 5000)
    return () => clearInterval(interval)
  }, [loadData, setRunningProfiles, setStats])

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard onRefresh={loadData} />
      case 'profiles': return <ProfileList onRefresh={loadData} />
      case 'proxy': return <ProxyManager onRefresh={loadData} />
      case 'settings': return <Settings onRefresh={loadData} />
      default: return <Dashboard onRefresh={loadData} />
    }
  }

  return (
    <div className="flex overflow-hidden" style={{ position: 'fixed', inset: 0, background: 'var(--bg-primary)' }}>
      {/* Ambient background glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 -left-40 w-96 h-96 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #7c3aed 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/2 -right-40 w-80 h-80 rounded-full opacity-8 blur-3xl"
          style={{ background: 'radial-gradient(circle, #4f46e5 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-40 left-1/3 w-72 h-72 rounded-full opacity-6 blur-3xl"
          style={{ background: 'radial-gradient(circle, #7c3aed 0%, transparent 70%)' }}
        />
      </div>

      {/* Sidebar */}
      <Sidebar />

      {/* Main Content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-6">
          <div className="animate-fadeIn">
            {renderPage()}
          </div>
        </main>
      </div>

      {/* Notifications */}
      <NotificationToast />
    </div>
  )
}

// ─── Root: route to browser or main app ──────────────────────────────────────
export default function App() {
  if (isBrowserMode) {
    return <BrowserApp />
  }
  return <MainApp />
}
