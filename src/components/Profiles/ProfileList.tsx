import React, { useState, useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { Profile } from '../../types'
import ProfileCard from './ProfileCard'
import CreateProfileModal from './CreateProfileModal'
import { Plus, Grid, List, SortAsc, Users, Download, Upload, CheckSquare, Square, Trash2, Copy, X } from 'lucide-react'

interface ProfileListProps {
  onRefresh: () => void
}

export default function ProfileList({ onRefresh }: ProfileListProps) {
  const {
    profiles, viewMode, setViewMode, searchQuery, runningProfiles, addNotification,
    selectedProfiles, toggleProfileSelection, selectAllProfiles, clearProfileSelection,
    setProfiles, removeProfile,
  } = useStore()
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null)
  const [sortBy, setSortBy] = useState<'name' | 'created' | 'lastUsed'>('created')
  const [filterOS, setFilterOS] = useState<string>('all')
  const [filterFolder, setFilterFolder] = useState<string>('all')
  const [isSelectMode, setIsSelectMode] = useState(false)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const [isBulkCloning, setIsBulkCloning] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)

  const filteredProfiles = useMemo(() => {
    let result = [...profiles]

    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.os.toLowerCase().includes(q) ||
        p.browser.toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q) ||
        (p.tags || []).some(t => t.toLowerCase().includes(q))
      )
    }

    // OS filter
    if (filterOS !== 'all') {
      result = result.filter(p => p.os === filterOS)
    }

    // Folder filter
    if (filterFolder !== 'all') {
      result = result.filter(p => (p.folder || '') === filterFolder)
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'lastUsed') {
        if (!a.lastUsed) return 1
        if (!b.lastUsed) return -1
        return new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime()
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    return result
  }, [profiles, searchQuery, filterOS, sortBy])

  const handleEdit = (profile: Profile) => {
    setEditingProfile(profile)
    setShowCreateModal(true)
  }

  const handleCloseModal = () => {
    setShowCreateModal(false)
    setEditingProfile(null)
  }

  const toggleSelectMode = () => {
    setIsSelectMode(v => !v)
    clearProfileSelection()
  }

  const handleSelectAll = () => {
    if (selectedProfiles.length === filteredProfiles.length) {
      clearProfileSelection()
    } else {
      selectAllProfiles(filteredProfiles.map(p => p.id))
    }
  }

  const handleBulkDelete = async () => {
    if (selectedProfiles.length === 0) return
    if (!confirm(`Delete ${selectedProfiles.length} selected profile(s)?`)) return
    setIsBulkDeleting(true)
    try {
      await window.electronAPI.bulkDeleteProfiles(selectedProfiles)
      selectedProfiles.forEach(id => removeProfile(id))
      clearProfileSelection()
      addNotification({ type: 'success', title: `${selectedProfiles.length} profiles deleted` })
      onRefresh()
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Bulk delete failed', message: err.message })
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const handleBulkClone = async () => {
    if (selectedProfiles.length === 0) return
    setIsBulkCloning(true)
    try {
      const cloned = await window.electronAPI.bulkCloneProfiles(selectedProfiles)
      clearProfileSelection()
      addNotification({ type: 'success', title: `${cloned.length} profiles cloned!` })
      onRefresh()
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Bulk clone failed', message: err.message })
    } finally {
      setIsBulkCloning(false)
    }
  }

  const handleExport = async (idsToExport?: string[]) => {
    setIsExporting(true)
    try {
      const result = await window.electronAPI.exportProfiles(idsToExport)
      if (result.success) {
        addNotification({ type: 'success', title: `${result.count} profiles exported!` })
      } else if (!result.cancelled) {
        addNotification({ type: 'error', title: 'Export failed', message: result.error })
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Export failed', message: err.message })
    } finally {
      setIsExporting(false)
    }
  }

  const handleImport = async () => {
    setIsImporting(true)
    try {
      const result = await window.electronAPI.importProfiles()
      if (result.success) {
        addNotification({ type: 'success', title: `${result.count} profiles imported!` })
        onRefresh()
      } else if (!result.cancelled) {
        addNotification({ type: 'error', title: 'Import failed', message: result.error })
      }
    } catch (err: any) {
      addNotification({ type: 'error', title: 'Import failed', message: err.message })
    } finally {
      setIsImporting(false)
    }
  }

  const activeCount = runningProfiles.length
  const allFilteredSelected = filteredProfiles.length > 0 && filteredProfiles.every(p => selectedProfiles.includes(p.id))

  return (
    <div className="space-y-5 max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Browser Profiles
            </h2>
            <span className="badge badge-purple">{profiles.length} total</span>
            {activeCount > 0 && (
              <span className="badge badge-success">
                <span className="status-dot status-dot-active mr-1" />
                {activeCount} active
              </span>
            )}
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Manage your anti-detect browser profiles
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Import */}
          <button
            onClick={handleImport}
            disabled={isImporting}
            className="btn-secondary text-xs"
            title="Import profiles from JSON"
          >
            {isImporting ? <div className="w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" /> : <Upload size={13} />}
            Import
          </button>
          {/* Export All */}
          <button
            onClick={() => handleExport()}
            disabled={isExporting || profiles.length === 0}
            className="btn-secondary text-xs"
            title="Export all profiles to JSON"
          >
            {isExporting ? <div className="w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" /> : <Download size={13} />}
            Export
          </button>
          {/* Select Mode */}
          <button
            onClick={toggleSelectMode}
            className="btn-secondary text-xs"
            style={isSelectMode ? { background: 'rgba(124,58,237,0.2)', borderColor: 'rgba(124,58,237,0.4)', color: '#a78bfa' } : {}}
            title="Toggle selection mode"
          >
            <CheckSquare size={13} />
            Select
          </button>
          {/* New Profile */}
          <button
            onClick={() => { setEditingProfile(null); setShowCreateModal(true) }}
            className="btn-primary"
          >
            <Plus size={16} />
            New Profile
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* OS Filter */}
        <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
          {[
            { value: 'all', label: 'All' },
            { value: 'windows', label: '🪟 Win' },
            { value: 'macos', label: '🍎 Mac' },
            { value: 'linux', label: '🐧 Linux' },
            { value: 'android', label: '🤖 Android' },
          ].map(opt => (
            <button
              key={opt.value}
              onClick={() => setFilterOS(opt.value)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
              style={{
                background: filterOS === opt.value ? 'rgba(124,58,237,0.2)' : 'transparent',
                color: filterOS === opt.value ? '#a78bfa' : 'var(--text-muted)',
                border: filterOS === opt.value ? '1px solid rgba(124,58,237,0.3)' : '1px solid transparent',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Folder Filter — only show if there are folders */}
        {(() => {
          const folders = Array.from(new Set(profiles.map(p => p.folder || '').filter(Boolean)))
          if (folders.length === 0) return null
          return (
            <div className="flex items-center gap-2">
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>📁</span>
              <select
                className="text-xs rounded-lg px-2 py-1.5 outline-none cursor-pointer"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', color: filterFolder !== 'all' ? '#a78bfa' : 'var(--text-secondary)' }}
                value={filterFolder}
                onChange={(e) => setFilterFolder(e.target.value)}
              >
                <option value="all">All Folders</option>
                {folders.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              {filterFolder !== 'all' && (
                <button
                  onClick={() => setFilterFolder('all')}
                  className="text-xs px-1.5 py-0.5 rounded-md"
                  style={{ background: 'rgba(124,58,237,0.15)', color: '#a78bfa', border: '1px solid rgba(124,58,237,0.3)' }}
                  title="Clear folder filter"
                >
                  ✕
                </button>
              )}
            </div>
          )
        })()}

        {/* Sort */}
        <div className="flex items-center gap-2">
          <SortAsc size={14} style={{ color: 'var(--text-muted)' }} />
          <select
            className="text-xs rounded-lg px-2 py-1.5 outline-none cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
          >
            <option value="created">Date Created</option>
            <option value="name">Name</option>
            <option value="lastUsed">Last Used</option>
          </select>
        </div>

        <div className="flex-1" />

        {/* View Toggle */}
        <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <button
            onClick={() => setViewMode('grid')}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{
              background: viewMode === 'grid' ? 'rgba(124,58,237,0.2)' : 'transparent',
              color: viewMode === 'grid' ? '#a78bfa' : 'var(--text-muted)',
            }}
          >
            <Grid size={14} />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{
              background: viewMode === 'list' ? 'rgba(124,58,237,0.2)' : 'transparent',
              color: viewMode === 'list' ? '#a78bfa' : 'var(--text-muted)',
            }}
          >
            <List size={14} />
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {isSelectMode && (
        <div
          className="flex items-center gap-3 px-4 py-3 rounded-2xl animate-fadeIn"
          style={{ background: 'rgba(124,58,237,0.08)', border: '1px solid rgba(124,58,237,0.25)' }}
        >
          {/* Select All checkbox */}
          <button
            onClick={handleSelectAll}
            className="flex items-center gap-2 text-xs font-medium transition-all duration-200"
            style={{ color: allFilteredSelected ? '#a78bfa' : 'var(--text-secondary)' }}
          >
            <div
              className="w-4 h-4 rounded flex items-center justify-center"
              style={{
                background: allFilteredSelected ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : 'rgba(255,255,255,0.08)',
                border: allFilteredSelected ? '1px solid #7c3aed' : '1px solid rgba(255,255,255,0.2)',
              }}
            >
              {allFilteredSelected && (
                <svg width="8" height="6" viewBox="0 0 10 8" fill="none">
                  <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </div>
            {allFilteredSelected ? 'Deselect All' : 'Select All'}
          </button>

          <div className="h-4 w-px" style={{ background: 'rgba(255,255,255,0.1)' }} />

          <span className="text-xs font-semibold" style={{ color: '#a78bfa' }}>
            {selectedProfiles.length} selected
          </span>

          <div className="flex-1" />

          {/* Bulk Export Selected */}
          {selectedProfiles.length > 0 && (
            <button
              onClick={() => handleExport(selectedProfiles)}
              disabled={isExporting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
              style={{ background: 'rgba(8,145,178,0.15)', border: '1px solid rgba(8,145,178,0.3)', color: '#38bdf8' }}
            >
              <Download size={12} />Export Selected
            </button>
          )}

          {/* Bulk Clone */}
          {selectedProfiles.length > 0 && (
            <button
              onClick={handleBulkClone}
              disabled={isBulkCloning}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
              style={{ background: 'rgba(124,58,237,0.15)', border: '1px solid rgba(124,58,237,0.3)', color: '#a78bfa' }}
            >
              {isBulkCloning ? <div className="w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" /> : <Copy size={12} />}
              Clone ({selectedProfiles.length})
            </button>
          )}

          {/* Bulk Delete */}
          {selectedProfiles.length > 0 && (
            <button
              onClick={handleBulkDelete}
              disabled={isBulkDeleting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
              style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}
            >
              {isBulkDeleting ? <div className="w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" /> : <Trash2 size={12} />}
              Delete ({selectedProfiles.length})
            </button>
          )}

          {/* Exit select mode */}
          <button
            onClick={toggleSelectMode}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
            style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Results count */}
      {searchQuery && (
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Found <span style={{ color: '#a78bfa' }}>{filteredProfiles.length}</span> profiles matching "{searchQuery}"
        </div>
      )}

      {/* Empty State */}
      {filteredProfiles.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div
            className="w-20 h-20 rounded-3xl flex items-center justify-center mb-5"
            style={{
              background: 'linear-gradient(135deg, rgba(124,58,237,0.1) 0%, rgba(79,70,229,0.08) 100%)',
              border: '1px solid rgba(124,58,237,0.2)',
            }}
          >
            <Users size={36} style={{ color: '#7c3aed' }} />
          </div>
          <h3 className="font-bold text-lg mb-2" style={{ color: 'var(--text-primary)' }}>
            {searchQuery ? 'No profiles found' : 'No profiles yet'}
          </h3>
          <p className="text-sm mb-6 max-w-sm" style={{ color: 'var(--text-muted)' }}>
            {searchQuery
              ? `No profiles match "${searchQuery}". Try a different search term.`
              : 'Create your first browser profile to start browsing anonymously with unique fingerprints.'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => { setEditingProfile(null); setShowCreateModal(true) }}
              className="btn-primary"
            >
              <Plus size={16} />
              Create First Profile
            </button>
          )}
        </div>
      )}

      {/* Grid View */}
      {filteredProfiles.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProfiles.map((profile, i) => (
            <div key={profile.id} className="animate-fadeIn" style={{ animationDelay: `${i * 0.03}s` }}>
              <ProfileCard
                profile={profile}
                onEdit={handleEdit}
                onRefresh={onRefresh}
                isSelectMode={isSelectMode}
                isSelected={selectedProfiles.includes(profile.id)}
                onToggleSelect={toggleProfileSelection}
              />
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {filteredProfiles.length > 0 && viewMode === 'list' && (
        <div className="glass-card overflow-hidden">
          {/* Table Header */}
          <div
            className="grid grid-cols-12 gap-4 px-4 py-3 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}
          >
            <div className="col-span-4">Profile</div>
            <div className="col-span-2">OS / Browser</div>
            <div className="col-span-2">Fingerprint</div>
            <div className="col-span-2">Proxy</div>
            <div className="col-span-1">Last Used</div>
            <div className="col-span-1 text-right">Actions</div>
          </div>

          {/* Table Rows */}
          {filteredProfiles.map((profile, i) => (
            <div
              key={profile.id}
              className="grid grid-cols-12 gap-4 px-4 py-3 items-center transition-all duration-200 group"
              style={{
                borderBottom: i < filteredProfiles.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              {/* Profile Name */}
              <div className="col-span-4 flex items-center gap-3">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0"
                  style={{
                    background: `${profile.color || '#7c3aed'}20`,
                    border: `1px solid ${profile.color || '#7c3aed'}40`,
                    color: profile.color || '#8b5cf6',
                  }}
                >
                  {profile.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{profile.name}</span>
                    {runningProfiles.includes(profile.id) && <span className="status-dot status-dot-active" />}
                  </div>
                  {profile.notes && (
                    <div className="text-xs truncate max-w-32" style={{ color: 'var(--text-muted)' }}>{profile.notes}</div>
                  )}
                </div>
              </div>

              {/* OS/Browser */}
              <div className="col-span-2">
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {profile.os} / {profile.browser}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{profile.browserVersion}</div>
              </div>

              {/* Fingerprint */}
              <div className="col-span-2">
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {profile.fingerprint?.screenWidth}×{profile.fingerprint?.screenHeight}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {profile.fingerprint?.timezone?.split('/')[1] || 'UTC'}
                </div>
              </div>

              {/* Proxy */}
              <div className="col-span-2">
                {profile.proxy?.enabled && profile.proxy?.host ? (
                  <div>
                    <div className="text-xs" style={{ color: '#10b981' }}>{profile.proxy.type?.toUpperCase()}</div>
                    <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{profile.proxy.host}:{profile.proxy.port}</div>
                  </div>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No proxy</span>
                )}
              </div>

              {/* Last Used */}
              <div className="col-span-1">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {profile.lastUsed ? new Date(profile.lastUsed).toLocaleDateString() : 'Never'}
                </span>
              </div>

              {/* Actions */}
              <div className="col-span-1 flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => handleEdit(profile)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200"
                  style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
                  onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = '#a78bfa'; e.currentTarget.style.background = 'rgba(124,58,237,0.15)' }}
                  onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                  title="Edit"
                >
                  ✏️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showCreateModal && (
        <CreateProfileModal
          profile={editingProfile}
          onClose={handleCloseModal}
          onSave={onRefresh}
        />
      )}
    </div>
  )
}
