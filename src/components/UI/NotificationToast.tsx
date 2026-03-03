import React from 'react'
import { useStore } from '../../store/useStore'
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react'

export default function NotificationToast() {
  const { notifications, removeNotification } = useStore()

  if (notifications.length === 0) return null

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle size={16} />
      case 'error': return <XCircle size={16} />
      case 'warning': return <AlertTriangle size={16} />
      default: return <Info size={16} />
    }
  }

  const getColors = (type: string) => {
    switch (type) {
      case 'success': return { bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.3)', color: '#10b981', text: '#d1fae5' }
      case 'error': return { bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.3)', color: '#ef4444', text: '#fee2e2' }
      case 'warning': return { bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', color: '#f59e0b', text: '#fef3c7' }
      default: return { bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.3)', color: '#3b82f6', text: '#dbeafe' }
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none" style={{ maxWidth: '360px' }}>
      {notifications.map((notification) => {
        const colors = getColors(notification.type)
        return (
          <div
            key={notification.id}
            className="flex items-start gap-3 p-4 rounded-2xl pointer-events-auto animate-slideIn"
            style={{
              background: colors.bg,
              border: `1px solid ${colors.border}`,
              backdropFilter: 'blur(12px)',
              boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            }}
          >
            <div style={{ color: colors.color, flexShrink: 0, marginTop: 1 }}>
              {getIcon(notification.type)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold" style={{ color: colors.text }}>
                {notification.title}
              </div>
              {notification.message && (
                <div className="text-xs mt-0.5 truncate" style={{ color: colors.color, opacity: 0.8 }}>
                  {notification.message}
                </div>
              )}
            </div>
            <button
              onClick={() => removeNotification(notification.id)}
              className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-all duration-200"
              style={{ color: colors.color, opacity: 0.6 }}
              onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.opacity = '1'}
              onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.opacity = '0.6'}
            >
              <X size={12} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
