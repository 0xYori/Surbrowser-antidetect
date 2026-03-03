import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  windowMinimize: () => ipcRenderer.send('window-minimize'),
  windowMaximize: () => ipcRenderer.send('window-maximize'),
  windowClose: () => ipcRenderer.send('window-close'),
  windowIsMaximized: () => ipcRenderer.invoke('window-is-maximized'),

  // Profiles
  getProfiles: () => ipcRenderer.invoke('get-profiles'),
  createProfile: (profile: any) => ipcRenderer.invoke('create-profile', profile),
  updateProfile: (id: string, updates: any) => ipcRenderer.invoke('update-profile', id, updates),
  deleteProfile: (id: string) => ipcRenderer.invoke('delete-profile', id),
  cloneProfile: (id: string) => ipcRenderer.invoke('clone-profile', id),
  exportProfiles: (profileIds?: string[]) => ipcRenderer.invoke('export-profiles', profileIds),
  importProfiles: () => ipcRenderer.invoke('import-profiles'),
  bulkDeleteProfiles: (ids: string[]) => ipcRenderer.invoke('bulk-delete-profiles', ids),
  bulkCloneProfiles: (ids: string[]) => ipcRenderer.invoke('bulk-clone-profiles', ids),

  // Built-in Browser
  openBuiltInBrowser: (profileId: string) => ipcRenderer.invoke('open-built-in-browser', profileId),

  // External Browser Launch
  launchProfile: (profileId: string) => ipcRenderer.invoke('launch-profile', profileId),
  stopProfile: (profileId: string) => ipcRenderer.invoke('stop-profile', profileId),
  getRunningProfiles: () => ipcRenderer.invoke('get-running-profiles'),

  // Proxies
  getProxies: () => ipcRenderer.invoke('get-proxies'),
  createProxy: (proxy: any) => ipcRenderer.invoke('create-proxy', proxy),
  updateProxy: (id: string, updates: any) => ipcRenderer.invoke('update-proxy', id, updates),
  deleteProxy: (id: string) => ipcRenderer.invoke('delete-proxy', id),
  testProxy: (proxy: any) => ipcRenderer.invoke('test-proxy', proxy),

  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (settings: any) => ipcRenderer.invoke('update-settings', settings),
  findChrome: () => ipcRenderer.invoke('find-chrome'),
  browseForChrome: () => ipcRenderer.invoke('browse-for-chrome'),

  // Stats
  getStats: () => ipcRenderer.invoke('get-stats'),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),

  // Extensions
  browseForExtension: () => ipcRenderer.invoke('browse-for-extension'),

  // Bookmarks Sync
  syncBookmarks: (sourceProfileId: string, targetProfileIds: string[]) =>
    ipcRenderer.invoke('sync-bookmarks', sourceProfileId, targetProfileIds),
  getAllProfileNames: () => ipcRenderer.invoke('get-all-profile-names'),
})
