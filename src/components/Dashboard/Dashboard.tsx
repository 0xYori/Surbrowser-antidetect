import React, { useEffect, useState } from 'react'
import { useStore } from '../../store/useStore'
import { formatLastUsed, getOSIcon, getBrowserIcon } from '../../utils/fingerprint'
import {
  Users, Globe, Activity, Zap, TrendingUp, Clock,
  Play, Plus, ArrowRight, Shield, Monitor, Wifi
} from 'lucide-react'

interface DashboardProps {
  onRefresh: () => void
}

export default function Dashboard({ onRefresh }: DashboardProps) {
  const { profiles, proxies, runningProfiles, stats, setCurrentPage } = useStore()
  const [greeting, setGreeting] = useState('')

  useEffect(() => {
    const hour = new Date().getHours()
    if (hour < 12) setGreeting('Good morning')
    else if (hour < 18) setGreeting('Good afternoon')
    else setGreeting('Good evening')
  }, [])

  const recentProfiles = [...profiles]
    .sort((a, b) => {
      if (!a.lastUsed) return 1
      if (!b.lastUsed) return -1
      return new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime()
    })
    .slice(0, 5)

  const activeProxies = proxies.filter(p => p.status === 'active').length

  const statCards = [
    {
      label: 'Total Profiles',
      value: profiles.length,
      icon: <Users size={20} />,
      gradient: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
      glow: 'rgba(124, 58, 237, 0.3)',
      change: '+0 today',
    },
    {
      label: 'Active Sessions',
      value: runningProfiles.length,
      icon: <Activity size={20} />,
      gradient: 'linear-gradient(135deg, #059669 0%, #0891b2 100%)',
      glow: 'rgba(5, 150, 105, 0.3)',
      change: 'Running now',
    },
    {
      label: 'Total Proxies',
      value: proxies.length,
      icon: <Globe size={20} />,
      gradient: 'linear-gradient(135deg, #d97706 0%, #dc2626 100%)',
      glow: 'rgba(217, 119, 6, 0.3)',
      change: `${activeProxies} active`,
    },
    {
      label: 'Fingerprints',
      value: profiles.length,
      icon: <Shield size={20} />,
      gradient: 'linear-gradient(135deg, #db2777 0%, #7c3aed 100%)',
      glow: 'rgba(219, 39, 119, 0.3)',
      change: 'All unique',
    },
  ]

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Welcome Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {greeting} 👋
          </h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Here's what's happening with your browser profiles today.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentPage('profiles')}
            className="btn-secondary text-xs"
          >
            <Monitor size={14} />
            View Profiles
          </button>
          <button
            onClick={() => setCurrentPage('profiles')}
            className="btn-primary text-xs"
          >
            <Plus size={14} />
            New Profile
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, i) => (
          <div
            key={i}
            className="stat-card animate-fadeIn"
            style={{ animationDelay: `${i * 0.05}s` }}
          >
            {/* Background glow */}
            <div
              className="absolute inset-0 rounded-2xl opacity-20"
              style={{ background: card.gradient }}
            />

            <div className="relative z-10">
              <div className="flex items-start justify-between mb-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                  style={{ background: card.gradient, boxShadow: `0 4px 12px ${card.glow}` }}
                >
                  {card.icon}
                </div>
                <TrendingUp size={14} style={{ color: 'var(--text-muted)' }} />
              </div>

              <div className="text-3xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                {card.value}
              </div>
              <div className="text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                {card.label}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {card.change}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Profiles */}
        <div className="lg:col-span-2 glass-card p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                Recent Profiles
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Last used browser profiles
              </p>
            </div>
            <button
              onClick={() => setCurrentPage('profiles')}
              className="flex items-center gap-1 text-xs transition-colors duration-200"
              style={{ color: '#8b5cf6' }}
            >
              View all <ArrowRight size={12} />
            </button>
          </div>

          {recentProfiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                style={{ background: 'rgba(124, 58, 237, 0.1)', border: '1px solid rgba(124, 58, 237, 0.2)' }}
              >
                <Users size={28} style={{ color: '#7c3aed' }} />
              </div>
              <p className="font-medium text-sm mb-1" style={{ color: 'var(--text-secondary)' }}>
                No profiles yet
              </p>
              <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
                Create your first browser profile to get started
              </p>
              <button
                onClick={() => setCurrentPage('profiles')}
                className="btn-primary text-xs"
              >
                <Plus size={14} />
                Create Profile
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {recentProfiles.map((profile, i) => (
                <div
                  key={profile.id}
                  className="flex items-center gap-3 p-3 rounded-xl transition-all duration-200 cursor-pointer group"
                  style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid transparent' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
                    e.currentTarget.style.borderColor = 'rgba(139, 92, 246, 0.2)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.02)'
                    e.currentTarget.style.borderColor = 'transparent'
                  }}
                >
                  {/* Avatar */}
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0"
                    style={{
                      background: profile.color
                        ? `${profile.color}22`
                        : 'rgba(124, 58, 237, 0.15)',
                      border: `1px solid ${profile.color || '#7c3aed'}33`,
                      color: profile.color || '#8b5cf6',
                    }}
                  >
                    {profile.name.charAt(0).toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {profile.name}
                      </span>
                      {runningProfiles.includes(profile.id) && (
                        <span className="status-dot status-dot-active" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {getOSIcon(profile.os)} {profile.os}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {getBrowserIcon(profile.browser)} {profile.browser}
                      </span>
                    </div>
                  </div>

                  {/* Last Used */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="text-right">
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        <Clock size={10} className="inline mr-1" />
                        {formatLastUsed(profile.lastUsed)}
                      </div>
                      {profile.proxy?.enabled && (
                        <div className="text-xs mt-0.5" style={{ color: '#10b981' }}>
                          <Wifi size={10} className="inline mr-1" />
                          Proxy
                        </div>
                      )}
                    </div>
                    <button
                      className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
                      style={{
                        background: 'rgba(16, 185, 129, 0.15)',
                        border: '1px solid rgba(16, 185, 129, 0.2)',
                        color: '#10b981',
                      }}
                    >
                      <Play size={10} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions + Status */}
        <div className="space-y-4">
          {/* Quick Actions */}
          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-4" style={{ color: 'var(--text-primary)' }}>
              Quick Actions
            </h3>
            <div className="space-y-2">
              {[
                {
                  label: 'New Profile',
                  desc: 'Create browser profile',
                  icon: <Plus size={16} />,
                  color: '#7c3aed',
                  action: () => setCurrentPage('profiles'),
                },
                {
                  label: 'Add Proxy',
                  desc: 'Configure new proxy',
                  icon: <Globe size={16} />,
                  color: '#0891b2',
                  action: () => setCurrentPage('proxy'),
                },
                {
                  label: 'View Sessions',
                  desc: `${runningProfiles.length} running`,
                  icon: <Activity size={16} />,
                  color: '#059669',
                  action: () => setCurrentPage('profiles'),
                },
              ].map((action, i) => (
                <button
                  key={i}
                  onClick={action.action}
                  className="w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-200 text-left"
                  style={{
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.05)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = `${action.color}15`
                    e.currentTarget.style.borderColor = `${action.color}30`
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.02)'
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)'
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: `${action.color}20`, color: action.color }}
                  >
                    {action.icon}
                  </div>
                  <div>
                    <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                      {action.label}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {action.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* System Status */}
          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-4" style={{ color: 'var(--text-primary)' }}>
              System Status
            </h3>
            <div className="space-y-3">
              {[
                { label: 'Anti-detect Engine', status: 'Operational', ok: true },
                { label: 'Fingerprint Spoofer', status: 'Active', ok: true },
                { label: 'Proxy Manager', status: proxies.length > 0 ? 'Configured' : 'No proxies', ok: proxies.length > 0 },
                { label: 'Browser Launcher', status: 'Ready', ok: true },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className={`status-dot ${item.ok ? 'status-dot-active' : 'status-dot-inactive'}`} />
                    <span className="text-xs" style={{ color: item.ok ? '#10b981' : 'var(--text-muted)' }}>
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tips */}
          <div
            className="p-4 rounded-2xl"
            style={{
              background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.1) 0%, rgba(79, 70, 229, 0.08) 100%)',
              border: '1px solid rgba(124, 58, 237, 0.2)',
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              <Zap size={14} style={{ color: '#8b5cf6' }} />
              <span className="text-xs font-semibold" style={{ color: '#a78bfa' }}>Pro Tip</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Each profile has a unique fingerprint. Use different proxies per profile for maximum anonymity.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
