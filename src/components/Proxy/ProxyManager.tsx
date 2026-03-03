import React, { useState, useEffect, useRef } from 'react'
import { useStore } from '../../store/useStore'
import { Proxy, ProxyType } from '../../types'
import { Plus, Trash2, Edit2, Wifi, WifiOff, RefreshCw, Globe, X, Check, AlertCircle, Zap } from 'lucide-react'

interface ProxyManagerProps {
  onRefresh: () => void
}

const PROXY_TYPES: ProxyType[] = ['http', 'https', 'socks4', 'socks5']

const defaultForm = {
  name: '',
  type: 'http' as ProxyType,
  host: '',
  port: '',
  username: '',
  password: '',
}

export default function ProxyManager({ onRefresh }: ProxyManagerProps) {
  const { proxies, addProxy, updateProxy, removeProxy, searchQuery, addNotification } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [editingProxy, setEditingProxy] = useState<Proxy | null>(null)
  const [form, setForm] = useState(defaultForm)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, any>>({})
  const [isSaving, setIsSaving] = useState(false)
  const [isTestingAll, setIsTestingAll] = useState(false)
  const autoTestDone = useRef(false)

  // Auto-test all proxies when tab opens (background, non-blocking)
  useEffect(() => {
    if (autoTestDone.current || proxies.length === 0) return
    autoTestDone.current = true
    const runAutoTest = async () => {
      for (const proxy of proxies) {
        try {
          const result = await window.electronAPI.testProxy({
            host: proxy.host, port: proxy.port,
            username: proxy.username, password: proxy.password, type: proxy.type
          })
          if (result.success) {
            updateProxy(proxy.id, { status: 'active', latency: result.latency, country: result.country })
            setTestResults(prev => ({ ...prev, [proxy.id]: result }))
          } else {
            updateProxy(proxy.id, { status: 'error' })
            setTestResults(prev => ({ ...prev, [proxy.id]: result }))
          }
        } catch {}
      }
    }
    runAutoTest()
  }, [proxies.length])

  const handleTestAll = async () => {
    if (isTestingAll) return
    setIsTestingAll(true)
    for (const proxy of proxies) {
      setTestingId(proxy.id)
      try {
        const result = await window.electronAPI.testProxy({
          host: proxy.host, port: proxy.port,
          username: proxy.username, password: proxy.password, type: proxy.type
        })
        if (result.success) {
          updateProxy(proxy.id, { status: 'active', latency: result.latency, country: result.country })
          setTestResults(prev => ({ ...prev, [proxy.id]: result }))
        } else {
          updateProxy(proxy.id, { status: 'error' })
          setTestResults(prev => ({ ...prev, [proxy.id]: result }))
        }
      } catch {}
    }
    setTestingId(null)
    setIsTestingAll(false)
    addNotification({ type: 'success', title: 'All proxies tested!', message: `${proxies.length} proxies checked` })
  }

  const filteredProxies = proxies.filter(p => {
    if (!searchQuery) return true
    const q = searchQuery.toLowerCase()
    return p.name?.toLowerCase().includes(q) || p.host.toLowerCase().includes(q) || p.type.toLowerCase().includes(q)
  })

  const handleEdit = (proxy: Proxy) => {
    setEditingProxy(proxy)
    setForm({
      name: proxy.name || '',
      type: proxy.type,
      host: proxy.host,
      port: proxy.port,
      username: proxy.username || '',
      password: proxy.password || '',
    })
    setShowForm(true)
  }

  const handleCloseForm = () => {
    setShowForm(false)
    setEditingProxy(null)
    setForm(defaultForm)
  }

  const handleSave = async () => {
    if (!form.host.trim() || !form.port.trim()) {
      addNotification({ type: 'error', title: 'Host and port are required' })
      return
    }
    setIsSaving(true)
    try {
      if (editingProxy) {
        const updated = await window.electronAPI.updateProxy(editingProxy.id, form)
        if (updated) {
          updateProxy(editingProxy.id, updated)
          addNotification({ type: 'success', title: 'Proxy updated!' })
        }
      } else {
        const created = await window.electronAPI.createProxy(form)
        if (created) {
          addProxy(created)
          addNotification({ type: 'success', title: 'Proxy added!', message: `${form.host}:${form.port}` })
        }
      }
      handleCloseForm()
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Save failed', message: err.message })
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (proxy: Proxy) => {
    if (!confirm(`Delete proxy "${proxy.name || proxy.host}:${proxy.port}"?`)) return
    try {
      await window.electronAPI.deleteProxy(proxy.id)
      removeProxy(proxy.id)
      addNotification({ type: 'success', title: 'Proxy deleted' })
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Delete failed', message: err.message })
    }
  }

  const handleTest = async (proxy: Proxy) => {
    setTestingId(proxy.id)
    setTestResults(prev => ({ ...prev, [proxy.id]: null }))
    try {
      const result = await window.electronAPI.testProxy({
        host: proxy.host, port: proxy.port,
        username: proxy.username, password: proxy.password, type: proxy.type
      })
      if (result.success) {
        updateProxy(proxy.id, { status: 'active', latency: result.latency, country: result.country })
        setTestResults(prev => ({ ...prev, [proxy.id]: result }))
        const msg = result.ip
          ? `${result.ip} · ${result.city || ''}${result.city ? ', ' : ''}${result.country || ''} · ${result.latency}ms`
          : `Latency: ${result.latency}ms`
        addNotification({ type: 'success', title: 'Proxy is working!', message: msg })
      } else {
        updateProxy(proxy.id, { status: 'error' })
        setTestResults(prev => ({ ...prev, [proxy.id]: result }))
        addNotification({ type: 'error', title: 'Proxy failed', message: result.error })
      }
    } catch (err: any) {
      updateProxy(proxy.id, { status: 'error' })
      addNotification({ type: 'error', title: 'Test failed', message: err.message })
    } finally {
      setTestingId(null)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return '#10b981'
      case 'error': return '#ef4444'
      case 'inactive': return '#475569'
      default: return '#f59e0b'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'active': return 'Working'
      case 'error': return 'Failed'
      case 'inactive': return 'Inactive'
      default: return 'Unknown'
    }
  }

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Proxy Manager</h2>
            <span className="badge badge-purple">{proxies.length} proxies</span>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Configure and manage proxy servers for your profiles
          </p>
        </div>
        <div className="flex items-center gap-2">
          {proxies.length > 0 && (
            <button
              onClick={handleTestAll}
              disabled={isTestingAll}
              className="btn-secondary"
              title="Test all proxies"
            >
              {isTestingAll
                ? <div className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                : <Zap size={14} />
              }
              {isTestingAll ? 'Testing...' : 'Test All'}
            </button>
          )}
          <button onClick={() => { setEditingProxy(null); setForm(defaultForm); setShowForm(true) }} className="btn-primary">
            <Plus size={16} />Add Proxy
          </button>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="glass-card p-5 animate-fadeIn" style={{ border: '1px solid rgba(124,58,237,0.3)' }}>
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {editingProxy ? 'Edit Proxy' : 'Add New Proxy'}
            </h3>
            <button onClick={handleCloseForm} className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}>
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Proxy Name (optional)</label>
              <input type="text" className="input-field" placeholder="e.g. US Proxy 1" value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Proxy Type</label>
              <select className="select-field" value={form.type} onChange={(e) => setForm(f => ({ ...f, type: e.target.value as ProxyType }))}>
                {PROXY_TYPES.map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Host / IP Address</label>
              <input type="text" className="input-field" placeholder="192.168.1.1 or proxy.example.com" value={form.host} onChange={(e) => setForm(f => ({ ...f, host: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Port</label>
              <input type="text" className="input-field" placeholder="8080" value={form.port} onChange={(e) => setForm(f => ({ ...f, port: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Username (optional)</label>
              <input type="text" className="input-field" placeholder="Username" value={form.username} onChange={(e) => setForm(f => ({ ...f, username: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Password (optional)</label>
              <input type="password" className="input-field" placeholder="Password" value={form.password} onChange={(e) => setForm(f => ({ ...f, password: e.target.value }))} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 mt-5">
            <button onClick={handleCloseForm} className="btn-secondary">Cancel</button>
            <button onClick={handleSave} disabled={isSaving} className="btn-primary">
              {isSaving ? <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />Saving...</> : <><Check size={14} />{editingProxy ? 'Update' : 'Add Proxy'}</>}
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {filteredProxies.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-20 h-20 rounded-3xl flex items-center justify-center mb-5"
            style={{ background: 'linear-gradient(135deg,rgba(8,145,178,0.1),rgba(5,150,105,0.08))', border: '1px solid rgba(8,145,178,0.2)' }}>
            <Globe size={36} style={{ color: '#0891b2' }} />
          </div>
          <h3 className="font-bold text-lg mb-2" style={{ color: 'var(--text-primary)' }}>
            {searchQuery ? 'No proxies found' : 'No proxies yet'}
          </h3>
          <p className="text-sm mb-6 max-w-sm" style={{ color: 'var(--text-muted)' }}>
            {searchQuery ? `No proxies match "${searchQuery}".` : 'Add proxy servers to use with your browser profiles for enhanced anonymity.'}
          </p>
          {!searchQuery && (
            <button onClick={() => setShowForm(true)} className="btn-primary">
              <Plus size={16} />Add First Proxy
            </button>
          )}
        </div>
      )}

      {/* Proxy List */}
      {filteredProxies.length > 0 && (
        <div className="glass-card overflow-hidden">
          {/* Header */}
          <div className="grid grid-cols-12 gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="col-span-3">Name / Host</div>
            <div className="col-span-2">Type</div>
            <div className="col-span-2">Port</div>
            <div className="col-span-2">Auth</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-1 text-right">Actions</div>
          </div>

          {filteredProxies.map((proxy, i) => (
            <div key={proxy.id}
              className="grid grid-cols-12 gap-4 px-5 py-4 items-center transition-all duration-200 group"
              style={{ borderBottom: i < filteredProxies.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}
              onMouseEnter={(e: React.MouseEvent<HTMLDivElement>) => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
              onMouseLeave={(e: React.MouseEvent<HTMLDivElement>) => e.currentTarget.style.background = 'transparent'}
            >
              {/* Name/Host */}
              <div className="col-span-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: 'rgba(8,145,178,0.15)', color: '#0891b2' }}>
                    <Globe size={13} />
                  </div>
                  <div>
                    {proxy.name && <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>{proxy.name}</div>}
                    <div className="text-xs font-mono" style={{ color: proxy.name ? 'var(--text-muted)' : 'var(--text-primary)' }}>{proxy.host}</div>
                  </div>
                </div>
              </div>

              {/* Type */}
              <div className="col-span-2">
                <span className="badge badge-info text-xs">{proxy.type.toUpperCase()}</span>
              </div>

              {/* Port */}
              <div className="col-span-2">
                <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>{proxy.port}</span>
              </div>

              {/* Auth */}
              <div className="col-span-2">
                {proxy.username ? (
                  <span className="text-xs" style={{ color: '#10b981' }}>✓ Configured</span>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No auth</span>
                )}
              </div>

              {/* Status */}
              <div className="col-span-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ background: getStatusColor(proxy.status), boxShadow: proxy.status === 'active' ? `0 0 6px ${getStatusColor(proxy.status)}` : 'none' }} />
                  <span className="text-xs" style={{ color: getStatusColor(proxy.status) }}>{getStatusLabel(proxy.status)}</span>
                  {proxy.latency && proxy.status === 'active' && (
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{proxy.latency}ms</span>
                  )}
                </div>
                {/* Enhanced test result */}
                {testResults[proxy.id] && testResults[proxy.id].success && testResults[proxy.id].ip && (
                  <div className="mt-1 space-y-0.5">
                    <div className="text-xs font-mono" style={{ color: '#10b981' }}>{testResults[proxy.id].ip}</div>
                    {testResults[proxy.id].country && (
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {testResults[proxy.id].city ? `${testResults[proxy.id].city}, ` : ''}{testResults[proxy.id].country}
                      </div>
                    )}
                    {testResults[proxy.id].isp && (
                      <div className="text-xs truncate max-w-32" style={{ color: 'var(--text-muted)' }}>{testResults[proxy.id].isp}</div>
                    )}
                  </div>
                )}
                {testResults[proxy.id] && !testResults[proxy.id].success && (
                  <div className="text-xs mt-1" style={{ color: '#ef4444' }}>{testResults[proxy.id].error}</div>
                )}
              </div>

              {/* Actions */}
              <div className="col-span-1 flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => handleTest(proxy)} disabled={testingId === proxy.id}
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
                  style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
                  onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = '#0891b2'; e.currentTarget.style.background = 'rgba(8,145,178,0.15)' }}
                  onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                  title="Test proxy"
                >
                  {testingId === proxy.id ? <div className="w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" /> : <RefreshCw size={12} />}
                </button>
                <button onClick={() => handleEdit(proxy)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
                  style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
                  onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = '#a78bfa'; e.currentTarget.style.background = 'rgba(124,58,237,0.15)' }}
                  onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                  title="Edit proxy"
                >
                  <Edit2 size={12} />
                </button>
                <button onClick={() => handleDelete(proxy)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
                  style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
                  onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.background = 'rgba(239,68,68,0.15)' }}
                  onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                  title="Delete proxy"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Info Box */}
      <div className="p-4 rounded-2xl" style={{ background: 'rgba(8,145,178,0.05)', border: '1px solid rgba(8,145,178,0.15)' }}>
        <div className="flex items-start gap-3">
          <AlertCircle size={16} style={{ color: '#0891b2', flexShrink: 0, marginTop: 1 }} />
          <div>
            <div className="text-xs font-semibold mb-1" style={{ color: '#38bdf8' }}>Proxy Tips</div>
            <ul className="text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
              <li>• Use SOCKS5 for better performance and compatibility</li>
              <li>• Assign different proxies to each profile for maximum anonymity</li>
              <li>• Test your proxies before using them in profiles</li>
              <li>• Residential proxies provide the best anonymity</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
