import React, { useState } from 'react'
import { useStore } from '../../store/useStore'
import { Search, Bell, Minus, Square, X, Maximize2, Minimize2 } from 'lucide-react'

export default function TopBar() {
  const { currentPage, searchQuery, setSearchQuery } = useStore()
  const [isMaximized, setIsMaximized] = useState(false)

  const pageTitles: Record<string, { title: string; subtitle: string }> = {
    dashboard: { title: 'Dashboard', subtitle: 'Overview of your browser profiles' },
    profiles: { title: 'Browser Profiles', subtitle: 'Manage your anti-detect profiles' },
    proxy: { title: 'Proxy Manager', subtitle: 'Configure and test your proxies' },
    settings: { title: 'Settings', subtitle: 'Configure application preferences' },
  }

  const pageInfo = pageTitles[currentPage] || pageTitles.dashboard

  const handleMinimize = () => window.electronAPI?.windowMinimize()
  const handleMaximize = () => {
    window.electronAPI?.windowMaximize()
    setIsMaximized(!isMaximized)
  }
  const handleClose = () => window.electronAPI?.windowClose()

  return (
    <header
      className="flex items-center justify-between px-6 py-3 flex-shrink-0"
      style={{
        background: 'var(--bg-primary)',
        borderBottom: '1px solid var(--border)',
        backdropFilter: 'blur(10px)',
        minHeight: '60px',
      }}
    >
      {/* Left: Page Title */}
      <div>
        <h1 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
          {pageInfo.title}
        </h1>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {pageInfo.subtitle}
        </p>
      </div>

      {/* Center: Search */}
      <div className="flex-1 max-w-sm mx-8">
        {(currentPage === 'profiles' || currentPage === 'proxy') && (
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              placeholder={`Search ${currentPage}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field pl-9 py-2 text-xs"
              style={{ height: '36px' }}
            />
          </div>
        )}
      </div>

      {/* Right: Actions + Window Controls */}
      <div className="flex items-center gap-2">
        {/* Notification Bell */}
        <button
          className="relative w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200"
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
            color: 'var(--text-secondary)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
            e.currentTarget.style.color = 'var(--text-primary)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.04)'
            e.currentTarget.style.color = 'var(--text-secondary)'
          }}
        >
          <Bell size={14} />
        </button>

        {/* Divider */}
        <div className="w-px h-5 mx-1" style={{ background: 'rgba(255,255,255,0.08)' }} />

        {/* Window Controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleMinimize}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
              e.currentTarget.style.color = '#f59e0b'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
              e.currentTarget.style.color = 'var(--text-muted)'
            }}
          >
            <Minus size={12} />
          </button>

          <button
            onClick={handleMaximize}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
              e.currentTarget.style.color = '#10b981'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
              e.currentTarget.style.color = 'var(--text-muted)'
            }}
          >
            {isMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>

          <button
            onClick={handleClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)'
              e.currentTarget.style.color = '#ef4444'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
              e.currentTarget.style.color = 'var(--text-muted)'
            }}
          >
            <X size={12} />
          </button>
        </div>
      </div>
    </header>
  )
}
