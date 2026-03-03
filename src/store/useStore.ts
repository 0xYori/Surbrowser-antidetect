import { create } from 'zustand'
import { Profile, Proxy, AppSettings, AppStats, Page, ViewMode } from '../types'

interface StoreState {
  // Navigation
  currentPage: Page
  setCurrentPage: (page: Page) => void

  // Profiles
  profiles: Profile[]
  setProfiles: (profiles: Profile[]) => void
  addProfile: (profile: Profile) => void
  updateProfile: (id: string, updates: Partial<Profile>) => void
  removeProfile: (id: string) => void

  // Running profiles
  runningProfiles: string[]
  setRunningProfiles: (ids: string[]) => void
  addRunningProfile: (id: string) => void
  removeRunningProfile: (id: string) => void

  // Proxies
  proxies: Proxy[]
  setProxies: (proxies: Proxy[]) => void
  addProxy: (proxy: Proxy) => void
  updateProxy: (id: string, updates: Partial<Proxy>) => void
  removeProxy: (id: string) => void

  // Settings
  settings: AppSettings | null
  setSettings: (settings: AppSettings) => void

  // Stats
  stats: AppStats | null
  setStats: (stats: AppStats) => void

  // UI State
  viewMode: ViewMode
  setViewMode: (mode: ViewMode) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  selectedFolder: string
  setSelectedFolder: (folder: string) => void
  selectedTags: string[]
  setSelectedTags: (tags: string[]) => void

  // Bulk selection
  selectedProfiles: string[]
  toggleProfileSelection: (id: string) => void
  selectAllProfiles: (ids: string[]) => void
  clearProfileSelection: () => void

  // Loading
  isLoading: boolean
  setIsLoading: (loading: boolean) => void

  // Notifications
  notifications: Notification[]
  addNotification: (notification: Omit<Notification, 'id'>) => void
  removeNotification: (id: string) => void
}

interface Notification {
  id: string
  type: 'success' | 'error' | 'warning' | 'info'
  title: string
  message?: string
}

export const useStore = create<StoreState>((set, get) => ({
  // Navigation
  currentPage: 'dashboard',
  setCurrentPage: (page) => set({ currentPage: page }),

  // Profiles
  profiles: [],
  setProfiles: (profiles) => set({ profiles }),
  addProfile: (profile) => set((state) => ({ profiles: [...state.profiles, profile] })),
  updateProfile: (id, updates) =>
    set((state) => ({
      profiles: state.profiles.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),
  removeProfile: (id) =>
    set((state) => ({ profiles: state.profiles.filter((p) => p.id !== id) })),

  // Running profiles
  runningProfiles: [],
  setRunningProfiles: (ids) => set({ runningProfiles: ids }),
  addRunningProfile: (id) =>
    set((state) => ({ runningProfiles: [...state.runningProfiles, id] })),
  removeRunningProfile: (id) =>
    set((state) => ({ runningProfiles: state.runningProfiles.filter((i) => i !== id) })),

  // Proxies
  proxies: [],
  setProxies: (proxies) => set({ proxies }),
  addProxy: (proxy) => set((state) => ({ proxies: [...state.proxies, proxy] })),
  updateProxy: (id, updates) =>
    set((state) => ({
      proxies: state.proxies.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),
  removeProxy: (id) =>
    set((state) => ({ proxies: state.proxies.filter((p) => p.id !== id) })),

  // Settings
  settings: null,
  setSettings: (settings) => set({ settings }),

  // Stats
  stats: null,
  setStats: (stats) => set({ stats }),

  // UI State
  viewMode: 'grid',
  setViewMode: (mode) => set({ viewMode: mode }),
  searchQuery: '',
  setSearchQuery: (query) => set({ searchQuery: query }),
  selectedFolder: 'all',
  setSelectedFolder: (folder) => set({ selectedFolder: folder }),
  selectedTags: [],
  setSelectedTags: (tags) => set({ selectedTags: tags }),

  // Bulk selection
  selectedProfiles: [],
  toggleProfileSelection: (id) =>
    set((state) => ({
      selectedProfiles: state.selectedProfiles.includes(id)
        ? state.selectedProfiles.filter((i) => i !== id)
        : [...state.selectedProfiles, id],
    })),
  selectAllProfiles: (ids) => set({ selectedProfiles: ids }),
  clearProfileSelection: () => set({ selectedProfiles: [] }),

  // Loading
  isLoading: false,
  setIsLoading: (loading) => set({ isLoading: loading }),

  // Notifications
  notifications: [],
  addNotification: (notification) => {
    const id = Math.random().toString(36).substr(2, 9)
    set((state) => ({
      notifications: [...state.notifications, { ...notification, id }],
    }))
    // Auto remove after 4 seconds
    setTimeout(() => {
      get().removeNotification(id)
    }, 4000)
  },
  removeNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    })),
}))
