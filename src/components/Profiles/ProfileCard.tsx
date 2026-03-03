import React, { useState } from 'react'
import { Profile } from '../../types'
import { useStore } from '../../store/useStore'
import { getOSIcon, getBrowserIcon, formatLastUsed } from '../../utils/fingerprint'
import {
  Play, Square, Edit2, Copy, Trash2, MoreVertical,
  Clock, Shield, Wifi, WifiOff, Globe, Monitor, Cpu
} from 'lucide-react'

interface ProfileCardProps {
  profile: Profile
  onEdit: (profile: Profile) => void
  onRefresh: () => void
  isSelectMode?: boolean
  isSelected?: boolean
  onToggleSelect?: (id: string) => void
}

export default function ProfileCard({ profile, onEdit, onRefresh, isSelectMode, isSelected, onToggleSelect }: ProfileCardProps) {
  const { runningProfiles, addRunningProfile, removeRunningProfile, removeProfile, addNotification, proxies } = useStore()
  const [showMenu, setShowMenu] = useState(false)
  const [isLaunching, setIsLaunching] = useState(false)

  const { settings } = useStore()
  const isRunning = runningProfiles.includes(profile.id)
  const browserMode = settings?.browserMode || 'internal'
  const [isHovered, setIsHovered] = useState(false)

  const handleLaunch = async () => {
    if (isRunning && browserMode === 'external') {
      // Stop external browser
      try {
        await window.electronAPI.stopProfile(profile.id)
        removeRunningProfile(profile.id)
        addNotification({ type: 'info', title: 'Profile stopped', message: profile.name })
      } catch (err: any) {
        addNotification({ type: 'error', title: 'Failed to stop', message: err.message })
      }
      return
    }

    setIsLaunching(true)
    try {
      if (browserMode === 'internal') {
        // Open built-in browser
        const result = await window.electronAPI.openBuiltInBrowser(profile.id)
        if (result.success) {
          addNotification({ type: 'success', title: 'Browser opened!', message: profile.name })
          onRefresh()
        } else {
          addNotification({ type: 'error', title: 'Failed to open browser', message: result.error })
        }
      } else {
        // Launch external Chrome
        const result = await window.electronAPI.launchProfile(profile.id)
        if (result.success) {
          addRunningProfile(profile.id)
          addNotification({ type: 'success', title: 'Profile launched!', message: profile.name })
          onRefresh()
        } else {
          addNotification({ type: 'error', title: 'Launch failed', message: result.error })
        }
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Launch failed', message: err.message })
    } finally {
      setIsLaunching(false)
    }
  }

  const handleClone = async () => {
    setShowMenu(false)
    try {
      const cloned = await window.electronAPI.cloneProfile(profile.id)
      if (cloned) {
        addNotification({ type: 'success', title: 'Profile cloned!', message: cloned.name })
        onRefresh()
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Clone failed', message: err.message })
    }
  }

  const handleDelete = async () => {
    setShowMenu(false)
    if (!confirm(`Delete profile "${profile.name}"?`)) return
    try {
      await window.electronAPI.deleteProfile(profile.id)
      removeProfile(profile.id)
      addNotification({ type: 'success', title: 'Profile deleted', message: profile.name })
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Delete failed', message: err.message })
    }
  }

  const profileColor = profile.color || '#7c3aed'

  const handleCardClick = (e: React.MouseEvent) => {
    if (isSelectMode && onToggleSelect) {
      e.preventDefault()
      e.stopPropagation()
      onToggleSelect(profile.id)
    }
  }

  // Convert hex color to rgba for glow
  const hexToRgba = (hex: string, alpha: number) => {
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return `rgba(${r},${g},${b},${alpha})`
  }

  return (
    <div
      className="glass-card p-4 relative group"
      onClick={handleCardClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        borderColor: isSelected
          ? 'rgba(124, 58, 237, 0.6)'
          : isRunning ? 'rgba(16, 185, 129, 0.3)'
          : isHovered ? hexToRgba(profileColor, 0.45) : undefined,
        boxShadow: isSelected
          ? '0 0 20px rgba(124, 58, 237, 0.2)'
          : isRunning ? '0 0 20px rgba(16, 185, 129, 0.1)'
          : isHovered ? `0 8px 32px rgba(0,0,0,0.5), 0 0 20px ${hexToRgba(profileColor, 0.18)}` : undefined,
        cursor: isSelectMode ? 'pointer' : 'default',
        background: isSelected ? 'rgba(124, 58, 237, 0.06)' : undefined,
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
      }}
    >
      {/* Selection checkbox */}
      {isSelectMode && (
        <div
          className="absolute top-3 left-3 z-10 w-5 h-5 rounded-md flex items-center justify-center transition-all duration-200"
          style={{
            background: isSelected ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : 'rgba(255,255,255,0.08)',
            border: isSelected ? '1px solid #7c3aed' : '1px solid rgba(255,255,255,0.2)',
            boxShadow: isSelected ? '0 0 8px rgba(124,58,237,0.4)' : 'none',
          }}
        >
          {isSelected && (
            <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
              <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </div>
      )}
      {/* Running indicator */}
      {isRunning && (
        <div
          className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl"
          style={{ background: 'linear-gradient(90deg, #10b981, #0891b2)' }}
        />
      )}

      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          {/* Avatar */}
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0 relative"
            style={{
              background: `${profileColor}20`,
              border: `1px solid ${profileColor}40`,
              color: profileColor,
            }}
          >
            {profile.name.charAt(0).toUpperCase()}
            {isRunning && (
              <div
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
                style={{
                  background: '#10b981',
                  borderColor: 'var(--bg-card)',
                  boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)',
                }}
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)', maxWidth: '120px' }}>
              {profile.name}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {getOSIcon(profile.os)}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {getBrowserIcon(profile.browser)} {profile.browserVersion}
              </span>
            </div>
          </div>
        </div>

        {/* Menu */}
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 opacity-0 group-hover:opacity-100"
            style={{
              background: 'rgba(255,255,255,0.05)',
              color: 'var(--text-muted)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.1)'
              e.currentTarget.style.color = 'var(--text-primary)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
              e.currentTarget.style.color = 'var(--text-muted)'
            }}
          >
            <MoreVertical size={14} />
          </button>

          {showMenu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
              <div
                className="absolute right-0 top-8 z-20 w-40 rounded-xl overflow-hidden py-1"
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
                }}
              >
                <button
                  onClick={() => { setShowMenu(false); onEdit(profile) }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-inner-md)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <Edit2 size={12} /> Edit Profile
                </button>
                <button
                  onClick={handleClone}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-inner-md)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <Copy size={12} /> Clone Profile
                </button>
                <div className="h-px mx-2 my-1" style={{ background: 'var(--border-inner)' }} />
                <button
                  onClick={handleDelete}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors duration-150"
                  style={{ color: '#ef4444' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Info Grid — 4 cells */}
      <div className="grid grid-cols-2 gap-1.5 mb-3">
        <div
          className="px-2 py-1.5 rounded-lg"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
        >
          <div className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Timezone</div>
          <div className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
            {profile.fingerprint?.timezone?.split('/')[1] || 'Default'}
          </div>
        </div>
        <div
          className="px-2 py-1.5 rounded-lg"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
        >
          <div className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Language</div>
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {profile.fingerprint?.language || 'en-US'}
          </div>
        </div>
        <div
          className="px-2 py-1.5 rounded-lg flex items-center gap-1.5"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
        >
          <Monitor size={9} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <div className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
            {profile.fingerprint?.screenWidth && profile.fingerprint?.screenHeight
              ? `${profile.fingerprint.screenWidth}×${profile.fingerprint.screenHeight}`
              : '1920×1080'}
          </div>
        </div>
        <div
          className="px-2 py-1.5 rounded-lg flex items-center gap-1.5"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
        >
          <Cpu size={9} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {profile.fingerprint?.hardwareConcurrency || 8} cores
          </div>
        </div>
      </div>

      {/* Tags */}
      {profile.tags && profile.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {profile.tags.slice(0, 3).map((tag, i) => (
            <span
              key={i}
              className="text-xs px-1.5 py-0.5 rounded-md font-medium"
              style={{
                background: hexToRgba(profileColor, 0.12),
                color: profileColor,
                border: `1px solid ${hexToRgba(profileColor, 0.25)}`,
              }}
            >
              {tag}
            </span>
          ))}
          {profile.tags.length > 3 && (
            <span className="text-xs px-1.5 py-0.5 rounded-md" style={{ color: 'var(--text-muted)', background: 'rgba(255,255,255,0.04)' }}>
              +{profile.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Proxy Status */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5 min-w-0">
          {profile.proxy?.enabled && profile.proxy?.host ? (
            <>
              <Wifi size={11} style={{ color: '#10b981', flexShrink: 0 }} />
              <span className="text-xs truncate" style={{ color: '#10b981' }}>
                {profile.proxy.type?.toUpperCase()} · {profile.proxy.host}:{profile.proxy.port}
              </span>
            </>
          ) : (
            <>
              <WifiOff size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No proxy</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {/* Proxy latency badge */}
          {(() => {
            if (!profile.proxy?.enabled || !profile.proxy?.host) return null
            const matchedProxy = proxies.find(p =>
              p.host === profile.proxy.host && p.port === profile.proxy.port
            )
            if (!matchedProxy?.latency || matchedProxy.status !== 'active') return null
            const ms = matchedProxy.latency
            const color = ms < 100 ? '#10b981' : ms < 300 ? '#f59e0b' : '#ef4444'
            return (
              <span
                className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded-md"
                style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
              >
                {ms}ms
              </span>
            )
          })()}
          <div className="flex items-center gap-1">
            <Shield size={10} style={{ color: '#8b5cf6' }} />
            <span className="text-xs" style={{ color: '#8b5cf6' }}>Protected</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
          <Clock size={10} />
          <span className="text-xs">{formatLastUsed(profile.lastUsed)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Single Launch Button — behavior depends on settings.browserMode */}
          <button
            onClick={handleLaunch}
            disabled={isLaunching}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
            style={
              isRunning && browserMode === 'external'
                ? {
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    color: '#ef4444',
                  }
                : browserMode === 'internal'
                ? {
                    background: 'linear-gradient(135deg, #059669 0%, #0891b2 100%)',
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                    color: 'white',
                    border: 'none',
                  }
                : {
                    background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                    boxShadow: '0 2px 8px rgba(124, 58, 237, 0.3)',
                    color: 'white',
                    border: 'none',
                  }
            }
            onMouseEnter={(e) => {
              if (!(isRunning && browserMode === 'external')) {
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.boxShadow = browserMode === 'internal'
                  ? '0 4px 12px rgba(16,185,129,0.5)'
                  : '0 4px 12px rgba(124,58,237,0.5)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)'
              e.currentTarget.style.boxShadow = browserMode === 'internal'
                ? '0 2px 8px rgba(16,185,129,0.3)'
                : '0 2px 8px rgba(124,58,237,0.3)'
            }}
          >
            {isLaunching ? (
              <div className="w-3 h-3 rounded-full border border-white border-t-transparent animate-spin" />
            ) : isRunning && browserMode === 'external' ? (
              <Square size={11} />
            ) : browserMode === 'internal' ? (
              <Globe size={11} />
            ) : (
              <Play size={11} />
            )}
            {isLaunching ? 'Starting...' : isRunning && browserMode === 'external' ? 'Stop' : 'Launch'}
          </button>
        </div>
      </div>
    </div>
  )
}
