import React, { useState } from 'react'
import { useStore } from '../../store/useStore'
import { Page } from '../../types'
import {
  LayoutDashboard,
  Users,
  Globe,
  Settings,
  ChevronRight,
  Zap,
  Star,
  HelpCircle,
} from 'lucide-react'

interface NavItem {
  id: Page
  label: string
  icon: React.ReactNode
  badge?: number
}

export default function Sidebar() {
  const { currentPage, setCurrentPage, profiles, proxies, runningProfiles } = useStore()
  const [collapsed, setCollapsed] = useState(false)

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard size={18} />,
    },
    {
      id: 'profiles',
      label: 'Profiles',
      icon: <Users size={18} />,
      badge: profiles.length,
    },
    {
      id: 'proxy',
      label: 'Proxies',
      icon: <Globe size={18} />,
      badge: proxies.length,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={18} />,
    },
  ]

  return (
    <aside
      className="flex flex-col h-full transition-all duration-300 relative z-10 flex-shrink-0"
      style={{
        width: collapsed ? '64px' : '220px',
        background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border)',
      }}
    >
      {/* Logo */}
      <div
        className="flex items-center gap-3 px-4 py-5"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div
          className="flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center font-black text-white"
          style={{
            background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
            boxShadow: '0 4px 12px rgba(6, 182, 212, 0.4)',
            fontSize: 15,
            letterSpacing: '-0.5px',
          }}
        >
          S
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="font-bold text-sm tracking-wide" style={{ background: 'linear-gradient(135deg, #06b6d4, #3b82f6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>SurBrowser</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>v1.0.0</div>
          </div>
        )}
      </div>

      {/* Active Sessions Badge */}
      {!collapsed && runningProfiles.length > 0 && (
        <div className="mx-3 mt-3 px-3 py-2 rounded-xl flex items-center gap-2"
          style={{
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.2)',
          }}
        >
          <div className="status-dot status-dot-active" />
          <span className="text-xs font-medium" style={{ color: '#10b981' }}>
            {runningProfiles.length} active session{runningProfiles.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {!collapsed && (
          <div className="px-3 mb-3">
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
              Main Menu
            </span>
          </div>
        )}

        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setCurrentPage(item.id)}
            className={`nav-item w-full ${currentPage === item.id ? 'active' : ''}`}
            title={collapsed ? item.label : undefined}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="text-xs px-1.5 py-0.5 rounded-full font-medium"
                    style={{
                      background: currentPage === item.id
                        ? 'rgba(167, 139, 250, 0.2)'
                        : 'rgba(255,255,255,0.08)',
                      color: currentPage === item.id ? '#a78bfa' : 'var(--text-muted)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </button>
        ))}

        {!collapsed && (
          <>
            <div className="divider my-3" />
            <div className="px-3 mb-3">
              <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                More
              </span>
            </div>

            <button className="nav-item w-full opacity-60 cursor-not-allowed">
              <Zap size={18} />
              <span className="flex-1 text-left">Automation</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full badge badge-purple">Soon</span>
            </button>

            <button className="nav-item w-full opacity-60 cursor-not-allowed">
              <Star size={18} />
              <span className="flex-1 text-left">Templates</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full badge badge-purple">Soon</span>
            </button>
          </>
        )}
      </nav>

      {/* Bottom Section */}
      <div className="px-2 pb-4 space-y-1" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="pt-3" />
        {!collapsed && (
          <button className="nav-item w-full">
            <HelpCircle size={18} />
            <span>Help & Support</span>
          </button>
        )}

        {/* Collapse Toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="nav-item w-full justify-center"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronRight
            size={16}
            className="transition-transform duration-300"
            style={{ transform: collapsed ? 'rotate(0deg)' : 'rotate(180deg)' }}
          />
          {!collapsed && <span className="text-xs">Collapse</span>}
        </button>
      </div>
    </aside>
  )
}
