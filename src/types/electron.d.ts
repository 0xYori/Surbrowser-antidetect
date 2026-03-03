// Global type declarations for Electron API exposed via contextBridge
declare global {
  interface Window {
    electronAPI: {
      // Window controls
      windowMinimize: () => void
      windowMaximize: () => void
      windowClose: () => void
      windowIsMaximized: () => Promise<boolean>

      // Profiles
      getProfiles: () => Promise<any[]>
      createProfile: (profile: any) => Promise<any>
      updateProfile: (id: string, updates: any) => Promise<any>
      deleteProfile: (id: string) => Promise<boolean>
      cloneProfile: (id: string) => Promise<any>
      exportProfiles: (profileIds?: string[]) => Promise<any>
      importProfiles: () => Promise<any>
      bulkDeleteProfiles: (ids: string[]) => Promise<boolean>
      bulkCloneProfiles: (ids: string[]) => Promise<any[]>

      // Built-in Browser
      openBuiltInBrowser: (profileId: string) => Promise<any>

      // External Browser Launch
      launchProfile: (profileId: string) => Promise<any>
      stopProfile: (profileId: string) => Promise<boolean>
      getRunningProfiles: () => Promise<string[]>

      // Proxies
      getProxies: () => Promise<any[]>
      createProxy: (proxy: any) => Promise<any>
      updateProxy: (id: string, updates: any) => Promise<any>
      deleteProxy: (id: string) => Promise<boolean>
      testProxy: (proxy: any) => Promise<any>

      // Settings
      getSettings: () => Promise<any>
      updateSettings: (settings: any) => Promise<any>
      findChrome: () => Promise<string | null>
      browseForChrome: () => Promise<string | null>

      // Stats
      getStats: () => Promise<any>
      getAppVersion: () => Promise<string>

      // Extensions
      browseForExtension: () => Promise<string | { error: string } | null>

      // Bookmarks Sync
      syncBookmarks: (sourceProfileId: string, targetProfileIds: string[]) => Promise<{ success: boolean; count?: number; error?: string }>
      getAllProfileNames: () => Promise<Array<{ id: string; name: string; color: string }>>
    }
  }
}

export {}
