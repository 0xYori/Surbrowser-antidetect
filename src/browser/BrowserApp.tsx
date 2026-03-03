import React, { useState, useEffect, useRef, useCallback } from 'react'
import './styles/browser.css'

interface Tab { id: string; title: string; url: string; favicon: string; loading: boolean; canGoBack: boolean; canGoForward: boolean }
interface Profile { id: string; name: string; os: string; browser: string; color: string; fingerprint?: any; proxy?: any }
interface BM { id: string; title: string; url: string; favicon?: string }
interface HistoryEntry { url: string; title: string; time: number }
interface CookieItem { name: string; value: string; domain: string; path: string; secure: boolean; httpOnly: boolean; expirationDate?: number; sameSite?: string }
interface DLItem { id: string; filename: string; url: string; path: string; size: number; received: number; state: string; startTime: number }
interface ProfileName { id: string; name: string; color: string }

const QUICK = [
  { t: 'Google', u: 'https://www.google.com', bg: 'linear-gradient(135deg,#4285f4,#34a853)', l: 'G' },
  { t: 'YouTube', u: 'https://www.youtube.com', bg: 'linear-gradient(135deg,#ff0000,#cc0000)', l: 'Y' },
  { t: 'Twitter', u: 'https://twitter.com', bg: 'linear-gradient(135deg,#1da1f2,#0d8ecf)', l: 'T' },
  { t: 'GitHub', u: 'https://github.com', bg: 'linear-gradient(135deg,#444,#666)', l: 'G' },
  { t: 'Reddit', u: 'https://www.reddit.com', bg: 'linear-gradient(135deg,#ff4500,#ff6534)', l: 'R' },
  { t: 'Instagram', u: 'https://www.instagram.com', bg: 'linear-gradient(135deg,#e1306c,#833ab4)', l: 'I' },
  { t: 'LinkedIn', u: 'https://www.linkedin.com', bg: 'linear-gradient(135deg,#0077b5,#005885)', l: 'L' },
  { t: 'Amazon', u: 'https://www.amazon.com', bg: 'linear-gradient(135deg,#ff9900,#e47911)', l: 'A' },
]
const DEF_BM: BM[] = [
  { id: '1', title: 'Google', url: 'https://www.google.com' },
  { id: '2', title: 'YouTube', url: 'https://www.youtube.com' },
  { id: '3', title: 'GitHub', url: 'https://github.com' },
  { id: '4', title: 'Twitter', url: 'https://twitter.com' },
]

const api = () => (window as any).browserAPI

// ── Floating Panel Component ──────────────────────────────────────────────────
function Panel({ title, icon, onClose, children }: { title: string; icon: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position:'fixed', right:16, top:80, width:380, maxHeight:'calc(100vh - 100px)', background:'#0d0d20', border:'1px solid rgba(124,58,237,0.25)', borderRadius:12, boxShadow:'0 12px 40px rgba(0,0,0,0.7)', zIndex:9000, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 14px', borderBottom:'1px solid rgba(255,255,255,0.06)', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:13, fontWeight:600, color:'#e2e8f0' }}>
          <span>{icon}</span><span>{title}</span>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#64748b', cursor:'pointer', fontSize:14, padding:'2px 6px', borderRadius:4 }}>✕</button>
      </div>
      <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column', padding:'8px 0' }}>
        {children}
      </div>
    </div>
  )
}

export default function BrowserApp() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [theme, setTheme] = useState(() => localStorage.getItem('sb-theme') || 'dark')
  const [tabs, setTabs] = useState<Tab[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [addr, setAddr] = useState('')
  const [addrFocus, setAddrFocus] = useState(false)
  const [zoom, setZoom] = useState(1.0)
  const [showFind, setShowFind] = useState(false)
  const [findTxt, setFindTxt] = useState('')
  const [showBM, setShowBM] = useState(false)
  const [bms, setBms] = useState<BM[]>(DEF_BM)
  const [showFP, setShowFP] = useState(false)
  const [prog, setProg] = useState(0)
  const [isLoad, setIsLoad] = useState(false)
  const [ntq, setNtq] = useState('')
  const [now, setNow] = useState(new Date())
  // New features
  const [isMuted, setIsMuted] = useState(false)
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [isAdBlock, setIsAdBlock] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showCookies, setShowCookies] = useState(false)
  const [showJSInject, setShowJSInject] = useState(false)
  const [showAutomation, setShowAutomation] = useState(false)
  // Automation steps
  const [autoSteps, setAutoSteps] = useState<{id:string;action:string;selector:string;value:string;result?:any;running?:boolean;error?:string}[]>([])
  const [autoRunning, setAutoRunning] = useState(false)
  const [showDownloads, setShowDownloads] = useState(false)
  const [showScreenshot, setShowScreenshot] = useState(false)
  const [historyList, setHistoryList] = useState<HistoryEntry[]>([])
  const [cookieList, setCookieList] = useState<CookieItem[]>([])
  const [dlList, setDlList] = useState<DLItem[]>([])
  const [jsCode, setJsCode] = useState('// JavaScript to run on current page\ndocument.title')
  const [jsResult, setJsResult] = useState<string | null>(null)
  const [jsError, setJsError] = useState<string | null>(null)
  const [screenshot, setScreenshot] = useState<{ dataUrl: string; filePath: string; fileName: string } | null>(null)
  const [histSearch, setHistSearch] = useState('')
  // Sync Bookmarks
  const [showSyncBM, setShowSyncBM] = useState(false)
  const [fpOverlayOpen, setFpOverlayOpen] = useState(false)
  const [allProfiles, setAllProfiles] = useState<ProfileName[]>([])
  const [syncTargets, setSyncTargets] = useState<string[]>([])
  const [isSyncing, setIsSyncing] = useState(false)

  const addrRef = useRef<HTMLInputElement>(null)
  const addrWrapRef = useRef<HTMLDivElement>(null)
  const fpBtnRef = useRef<HTMLButtonElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const ptRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const tab = tabs.find(t => t.id === activeId) || null
  const isNT = !tab?.url || tab.url === 'about:blank'
  const pc = profile?.color || '#7c3aed'
  const isBM = tab ? bms.some(b => b.url === tab.url) : false
  const hasProxy = !!(profile?.proxy?.enabled && profile?.proxy?.host)
  const proxyLabel = hasProxy ? `${profile!.proxy.host}:${profile!.proxy.port}` : 'Direct'
  const proxyTitle = hasProxy
    ? `${(profile!.proxy.type || 'HTTP').toUpperCase()} Proxy: ${profile!.proxy.host}:${profile!.proxy.port}${profile!.proxy.username ? ' (auth)' : ''}`
    : 'No proxy — Direct connection'

  // Apply theme to document whenever it changes
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('sb-theme', theme)
  }, [theme])

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])

  useEffect(() => {
    const a = api(); if (!a) return
    a.onInit(async (d: any) => {
      setProfile(d.profile)
      // Apply theme from main app settings
      if (d.theme) setTheme(d.theme)
      // Load persistent bookmarks for this profile
      if (d.profile?.id) {
        try {
          const saved = await a.getBookmarks(d.profile.id)
          if (saved && saved.length > 0) setBms(saved)
        } catch {}
      }
    })
    a.onTabsChanged((ts: Tab[]) => setTabs(ts))
    a.onTabUpdated((id: string, u: any) => {
      setTabs(p => p.map(t => t.id === id ? { ...t, ...u } : t))
      if (u.loading === true) startP()
      if (u.loading === false) endP()
    })
    a.onActiveTabChanged((id: string) => setActiveId(id))
    a.getState().then((s: any) => { if (s) { setProfile(s.profile); setTabs(s.tabs || []); setActiveId(s.activeTabId) } })
    a.onMuteChanged?.((m: boolean) => setIsMuted(m))
    a.onAdBlockChanged?.((e: boolean) => setIsAdBlock(e))
    a.onScreenshotTaken?.((d: any) => { setScreenshot(d); setShowScreenshot(true) })
    a.onFPOverlayClosed?.(() => setFpOverlayOpen(false))
    a.onHistoryCleared?.(() => setHistoryList([]))
    // More menu actions from native popup
    a.onMoreMenuAction?.((action: string) => {
      switch (action) {
        case 'screenshot': a.screenshot?.().then((d: any) => { if (d) { setScreenshot(d); setShowScreenshot(true) } }); break
        case 'history': a.getHistory?.().then((h: any[]) => { setHistoryList(h || []); setShowHistory(true) }); break
        case 'downloads': a.getDownloads?.().then((d: any[]) => { setDlList(d || []); setShowDownloads(true) }); break
        case 'cookies': a.getCookies?.().then((c: any[]) => { setCookieList(c || []); setShowCookies(true) }); break
        case 'inject-js': setShowJSInject(true); break
        case 'automation': setShowAutomation(true); break
        case 'sync-bookmarks':
          a.getAllProfileNames?.().then((profiles: any[]) => {
            setAllProfiles((profiles || []).filter((p: any) => p.id !== profile?.id))
            setSyncTargets([])
            setShowSyncBM(true)
          }); break
        case 'print': a.print?.(); break
      }
    })
    a.onDownloadStarted?.((item: any) => setDlList(p => [item, ...p]))
    a.onDownloadUpdated?.((item: any) => setDlList(p => p.map(d => d.id === item.id ? item : d)))
    a.onDownloadDone?.((item: any) => setDlList(p => p.map(d => d.id === item.id ? item : d)))
    // Listen for live theme changes from main app
    a.onThemeChanged?.((t: string) => setTheme(t))
    return () => a.removeAllListeners()
  }, [])

  // Persist bookmarks when they change
  useEffect(() => {
    if (profile?.id && bms !== DEF_BM) {
      api()?.saveBookmarks?.(profile.id, bms)
    }
  }, [bms])

  // Dynamic header height: only changes for bookmarks bar toggle
  // All dropdowns now use child BrowserWindow overlays — no push-down needed
  useEffect(() => {
    const base = 134
    const bm = showBM ? 36 : 0
    api()?.setHeaderHeight?.(base + bm)
    api()?.setViewRightMargin?.(0)
  }, [showBM])

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setShowMoreMenu(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const startP = () => {
    setIsLoad(true); setProg(10)
    if (ptRef.current) clearTimeout(ptRef.current)
    let p = 10
    const tick = () => { p += Math.random() * 12 + 3; if (p > 85) p = 85; setProg(p); if (p < 85) ptRef.current = setTimeout(tick, 150 + Math.random() * 250) }
    ptRef.current = setTimeout(tick, 100)
  }
  const endP = () => {
    if (ptRef.current) clearTimeout(ptRef.current)
    setProg(100); ptRef.current = setTimeout(() => { setIsLoad(false); setProg(0) }, 350)
  }

  useEffect(() => { if (tab && !addrFocus) setAddr(tab.url === 'about:blank' ? '' : tab.url) }, [tab?.url, addrFocus])

  const go = useCallback((url: string) => { const t = url.trim(); if (!t) return; api()?.navigate(t); addrRef.current?.blur() }, [])
  const doZoom = useCallback((f: number) => { const c = Math.max(0.25, Math.min(5, Math.round(f * 10) / 10)); setZoom(c); api()?.zoom(c) }, [])
  const toggleBM = useCallback(() => {
    if (!tab?.url || tab.url === 'about:blank') return
    if (bms.some(b => b.url === tab.url)) setBms(p => p.filter(b => b.url !== tab.url))
    else setBms(p => [...p, { id: Date.now().toString(), title: tab.title || tab.url, url: tab.url, favicon: tab.favicon }])
  }, [tab, bms])

  // Automation helpers
  const addAutoStep = useCallback((action: string) => {
    setAutoSteps(p => [...p, { id: Date.now().toString(), action, selector: '', value: '', result: undefined }])
  }, [])

  const runAllSteps = useCallback(async () => {
    if (autoRunning) return
    setAutoRunning(true)
    const a = api()
    for (let i = 0; i < autoSteps.length; i++) {
      const step = autoSteps[i]
      setAutoSteps(p => p.map((s, idx) => idx === i ? { ...s, running: true, result: undefined, error: undefined } : s))
      try {
        let result: any
        if (step.action === 'click') result = await a?.automation?.click(step.selector)
        else if (step.action === 'type') result = await a?.automation?.type(step.selector, step.value)
        else if (step.action === 'wait') result = await a?.automation?.wait(step.selector, parseInt(step.value) || 5000)
        else if (step.action === 'navigate') result = await a?.automation?.navigate(step.value || step.selector)
        else if (step.action === 'scroll') { const [x,y] = (step.value||'0,300').split(',').map(Number); result = await a?.automation?.scroll(x,y) }
        else if (step.action === 'getText') result = await a?.automation?.getText(step.selector)
        else if (step.action === 'screenshot') result = await a?.automation?.screenshot()
        else if (step.action === 'js') result = await a?.injectJS(step.value)
        else if (step.action === 'wait_ms') { await new Promise(r => setTimeout(r, parseInt(step.value)||1000)); result = { success: true } }
        setAutoSteps(p => p.map((s, idx) => idx === i ? { ...s, running: false, result, error: result?.success === false ? result.error : undefined } : s))
        if (result?.success === false) break // Stop on error
      } catch(e: any) {
        setAutoSteps(p => p.map((s, idx) => idx === i ? { ...s, running: false, error: e.message } : s))
        break
      }
    }
    setAutoRunning(false)
  }, [autoSteps, autoRunning])
  const toggleMute = useCallback(() => { const n = !isMuted; setIsMuted(n); api()?.muteTab(n) }, [isMuted])
  const toggleDark = useCallback(() => { const n = !isDarkMode; setIsDarkMode(n); api()?.toggleDarkMode(n) }, [isDarkMode])
  const toggleAd = useCallback(() => { const n = !isAdBlock; setIsAdBlock(n); api()?.toggleAdBlock(n) }, [isAdBlock])

  const doScreenshot = useCallback(async () => { setShowMoreMenu(false); await api()?.screenshot() }, [])
  // ── Favicon helper ────────────────────────────────────────────────────────
  const getFavicon = (url: string) => {
    try { const u = new URL(url); return `${u.origin}/favicon.ico` } catch { return '' }
  }

  const openHistory = useCallback(async () => {
    const h = await api()?.getHistory() || []; setHistoryList(h); setShowHistory(true); setShowMoreMenu(false)
  }, [])
  const openCookies = useCallback(async () => {
    const c = await api()?.getCookies() || []; setCookieList(c); setShowCookies(true); setShowMoreMenu(false)
  }, [])
  const openDownloads = useCallback(async () => {
    const d = await api()?.getDownloads() || []; setDlList(d); setShowDownloads(true); setShowMoreMenu(false)
  }, [])
  const runJS = useCallback(async () => {
    if (!jsCode.trim()) return
    setJsResult(null); setJsError(null)
    const r = await api()?.injectJS(jsCode)
    if (r?.success) setJsResult(r.result); else setJsError(r?.error || 'Error')
  }, [jsCode])

  useEffect(() => {
    const a = api()
    const h = (e: KeyboardEvent) => {
      const c = e.ctrlKey || e.metaKey
      if (c && e.key === 't') { e.preventDefault(); a?.newTab('about:blank') }
      if (c && e.key === 'w') { e.preventDefault(); if (activeId) a?.closeTab(activeId) }
      if (c && e.key === 'r') { e.preventDefault(); a?.reload() }
      if (c && e.key === 'l') { e.preventDefault(); addrRef.current?.focus(); addrRef.current?.select() }
      if (c && e.key === 'f') { e.preventDefault(); setShowFind(v => !v) }
      if (c && e.key === 'b') { e.preventDefault(); setShowBM(v => !v) }
      if (c && e.key === 'd') { e.preventDefault(); toggleBM() }
      if (c && e.key === 'j') { e.preventDefault(); a?.openDevTools() }
      if (c && e.key === 'q') { e.preventDefault(); setShowAutomation(v => !v) }
      if (c && e.key === 'h') { e.preventDefault(); openHistory() }
      if (c && e.key === 'm') { e.preventDefault(); toggleMute() }
      if (c && e.key === 'p') { e.preventDefault(); a?.print() }
      if (c && (e.key === '+' || e.key === '=')) { e.preventDefault(); doZoom(zoom + 0.1) }
      if (c && e.key === '-') { e.preventDefault(); doZoom(zoom - 0.1) }
      if (c && e.key === '0') { e.preventDefault(); doZoom(1.0) }
        if (e.key === 'Escape') {
        setShowFind(false); a?.stopFind(); setShowFP(false); setShowMoreMenu(false)
        setShowHistory(false); setShowCookies(false); setShowJSInject(false)
        setShowDownloads(false); setShowScreenshot(false); setShowAutomation(false)
      }
      if (e.key === 'F5') { e.preventDefault(); a?.reload() }
      if (e.key === 'F12') { e.preventDefault(); a?.openDevTools() }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [activeId, zoom, toggleBM, doZoom, toggleMute, openHistory])

  const sec = !tab?.url || tab.url === 'about:blank' ? 'none' : tab.url.startsWith('https://') ? 'secure' : tab.url.startsWith('http://') ? 'insecure' : 'none'
  const secClr = sec === 'secure' ? '#10b981' : sec === 'insecure' ? '#f59e0b' : '#475569'
  const dispUrl = (url: string) => { if (!url || url === 'about:blank') return ''; try { const u = new URL(url); return u.hostname + (u.pathname !== '/' ? u.pathname : '') + u.search } catch { return url } }
  const fmtTime = (ts: number) => { const d = new Date(ts); const today = new Date(); if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
  const fmtSize = (b: number) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'
  const filteredHistory = historyList.filter(h => !histSearch || h.url.includes(histSearch) || h.title.includes(histSearch))

  return (
    <div className="browser-root">
      {isLoad && <div className="progress-bar-wrap"><div className="progress-bar" style={{ width: `${prog}%` }} /></div>}

      {/* ── Title Bar ── */}
      <div className="titlebar">
        <div className="titlebar-drag">
          <div className="titlebar-profile">
            <div className="titlebar-avatar" style={{ background: `${pc}22`, border: `1.5px solid ${pc}55`, color: pc }}>🛡️</div>
            <div className="titlebar-info">
              <span className="titlebar-name">{profile?.name || 'SurBrowser'}</span>
              {profile && <span className="titlebar-meta">{profile.os} · {profile.browser}</span>}
            </div>
          </div>
          <div className="titlebar-badges">
            {isAdBlock && <span className="titlebar-badge badge-adblock">⛔ AD BLOCK</span>}
            {isDarkMode && <span className="titlebar-badge badge-dark">🌙 DARK</span>}
            {isMuted && <span className="titlebar-badge badge-mute">🔇 MUTED</span>}
          </div>
          <div className="titlebar-logo">
            <span className="titlebar-logo-icon" style={{ color: pc }}>⚡</span>
            <span className="titlebar-logo-text">SurBrowser</span>
          </div>
        </div>
        <div className="titlebar-controls">
          <button className="wc-btn" onClick={() => api()?.minimize()}>
            <svg width="10" height="1" viewBox="0 0 10 1"><rect width="10" height="1" fill="currentColor"/></svg>
          </button>
          <button className="wc-btn" onClick={() => api()?.maximize()}>
            <svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="currentColor" strokeWidth="1"><rect x="0.5" y="0.5" width="8" height="8"/></svg>
          </button>
          <button className="wc-btn close" onClick={() => api()?.close()}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
          </button>
        </div>
      </div>

      {/* ── Tab Bar ── */}
      <div className="tabbar">
        <div className="tabs-scroll">
          {tabs.map(t => (
            <div key={t.id} className={`tab ${t.id === activeId ? 'active' : ''}`} onClick={() => api()?.switchTab(t.id)} title={t.title}>
              {t.id === activeId && <div className="tab-active-bar" style={{ background: pc }} />}
              {t.loading ? <div className="tab-spinner" /> : t.favicon ? <img src={t.favicon} className="tab-favicon" alt="" onError={e => (e.target as HTMLImageElement).style.display = 'none'} /> : <span className="tab-favicon-default">🌐</span>}
              <span className="tab-title">{t.title || 'New Tab'}</span>
              {t.id === activeId && isMuted && <span className="tab-mute-icon">🔇</span>}
              <button className="tab-close" onClick={e => { e.stopPropagation(); api()?.closeTab(t.id) }}>
                <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="1" y1="1" x2="7" y2="7"/><line x1="7" y1="1" x2="1" y2="7"/></svg>
              </button>
            </div>
          ))}
        </div>
        {/* New tab button right after tabs — like Chrome */}
        <button className="tab-new" onClick={() => api()?.newTab('about:blank')} title="New tab (Ctrl+T)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>
        </button>
        {/* Drag spacer fills remaining space */}
        <div className="tabbar-spacer" />
      </div>

      {/* ── Nav Bar ── */}
      <div className="navbar">
        <div className="nav-left">
          <button className="nav-btn" onClick={() => api()?.goBack()} disabled={!tab?.canGoBack}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <button className="nav-btn" onClick={() => api()?.goForward()} disabled={!tab?.canGoForward}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
          <button className="nav-btn" onClick={() => tab?.loading ? api()?.stop() : api()?.reload()}>
            {tab?.loading
              ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            }
          </button>
        </div>

        <div ref={addrWrapRef} className={`address-wrap ${addrFocus ? 'focused' : ''}`}>
          <button className="addr-security" style={{ color: secClr }}>
            {sec === 'secure' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>}
            {sec === 'insecure' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
            {sec === 'none' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>}
          </button>
          <form onSubmit={e => { e.preventDefault(); go(addr) }} className="addr-form">
            <input ref={addrRef} type="text" className="addr-input"
              value={addrFocus ? addr : dispUrl(tab?.url || '')}
              onChange={e => setAddr(e.target.value)}
              onFocus={() => {
                setAddrFocus(true)
                const currentUrl = tab?.url === 'about:blank' ? '' : tab?.url || ''
                setAddr(currentUrl)
                setTimeout(() => addrRef.current?.select(), 30)
              }}
              onBlur={() => {
                setTimeout(() => setAddrFocus(false), 150)
              }}
              placeholder="Search or enter URL..." spellCheck={false} autoComplete="off" />
          </form>
          <button className={`addr-bookmark ${isBM ? 'bookmarked' : ''}`} onClick={toggleBM}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill={isBM ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </button>

        </div>

        {/* Proxy Badge */}
        <div className={`proxy-badge ${hasProxy ? 'proxy-on' : 'proxy-off'}`} title={proxyTitle}>
          <div className="proxy-dot" />
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
          <span className="proxy-text">{proxyLabel}</span>
        </div>

        <div className="nav-right">
          {zoom !== 1.0 && <button className="zoom-badge" onClick={() => doZoom(1.0)}>{Math.round(zoom * 100)}%</button>}

          {/* Mute */}
          <button className={`nav-btn ${isMuted ? 'active' : ''}`} onClick={toggleMute} title={isMuted ? 'Unmute tab (Ctrl+M)' : 'Mute tab (Ctrl+M)'}>
            {isMuted
              ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
              : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
            }
          </button>

          {/* Dark Mode */}
          <button className={`nav-btn ${isDarkMode ? 'active' : ''}`} onClick={toggleDark} title="Toggle dark mode" style={isDarkMode ? { color: '#f59e0b' } : {}}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill={isDarkMode ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
          </button>

          {/* Ad Block */}
          <button className={`nav-btn ${isAdBlock ? 'active' : ''}`} onClick={toggleAd} title="Toggle ad blocker" style={isAdBlock ? { color: '#10b981' } : {}}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
          </button>

          <div className="nav-sep" />

          {/* Bookmarks */}
          <button className={`nav-btn ${showBM ? 'active' : ''}`} onClick={() => setShowBM(v => !v)} title="Bookmarks (Ctrl+B)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
          </button>

          {/* Find */}
          <button className={`nav-btn ${showFind ? 'active' : ''}`} onClick={() => setShowFind(v => !v)} title="Find (Ctrl+F)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>

          {/* Shield / Fingerprint */}
          <button className="nav-btn" onClick={() => setShowFP(v => !v)} title="Fingerprint Protection — ACTIVE" style={{ color: pc, opacity: 1 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill={showFP ? pc : 'none'} stroke={pc} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </button>

          <div className="nav-sep" />

          {/* Zoom */}
          <button className="nav-btn" onClick={() => doZoom(zoom - 0.1)} title="Zoom out">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </button>
          <button className="nav-btn" onClick={() => doZoom(zoom + 0.1)} title="Zoom in">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </button>

          <div className="nav-sep" />

          {/* DevTools */}
          <button className="nav-btn" onClick={() => api()?.openDevTools()} title="DevTools (F12)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
          </button>

          {/* ── Fingerprint Checker (child BrowserWindow overlay — no gap) ── */}
          <button
            ref={fpBtnRef}
            className={`nav-btn ${fpOverlayOpen ? 'active' : ''}`}
            title="Fingerprint Checker"
            style={{ color: '#10b981', fontWeight: 700, fontSize: 13, padding: '0 8px', gap: 4, display: 'flex', alignItems: 'center' }}
            onClick={() => {
              if (fpBtnRef.current) {
                const rect = fpBtnRef.current.getBoundingClientRect()
                api()?.openFPCheckerOverlay?.({ x: rect.left, y: rect.top, width: rect.width, height: rect.height })
                setFpOverlayOpen(v => !v)
              }
            }}
          >
            🔍 FP
          </button>

          {/* More Menu — native popup (no gap, appears above BrowserView) */}
          <button className="nav-btn" onClick={() => api()?.showMoreMenu?.()} title="More tools">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
          </button>
        </div>
      </div>

      {/* Bookmarks Bar */}
      {showBM && (
        <div className="bookmarks-bar">
          {bms.map(bm => (
            <div key={bm.id} className="bm-item">
              <button className="bm-btn" onClick={() => go(bm.url)} title={bm.url}>
                {bm.favicon ? <img src={bm.favicon} className="bm-favicon" alt="" onError={e => { (e.target as HTMLImageElement).style.display='none' }} /> : <span className="bm-favicon-default">🌐</span>}
                <span className="bm-title">{bm.title}</span>
              </button>
              <button className="bm-remove" onClick={() => setBms(p => p.filter(b => b.id !== bm.id))}>×</button>
            </div>
          ))}
          <button className="bm-add" onClick={toggleBM} title="Bookmark this page">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="5" y1="1" x2="5" y2="9"/><line x1="1" y1="5" x2="9" y2="5"/></svg>
          </button>
        </div>
      )}

      {/* Find Bar */}
      {showFind && (
        <div className="find-bar">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <form onSubmit={e => { e.preventDefault(); if(findTxt.trim()) api()?.find(findTxt.trim()) }} style={{ display:'flex', alignItems:'center', gap:4 }}>
            <input type="text" className="find-input" placeholder="Find in page..." value={findTxt} onChange={e => setFindTxt(e.target.value)} autoFocus />
            <button type="submit" className="find-btn">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
          </form>
          <button className="find-btn" onClick={() => { setShowFind(false); api()?.stopFind() }}>✕</button>
        </div>
      )}

      {/* Fingerprint Panel */}
      {showFP && (
        <div className="fp-panel">
          <div className="fp-panel-header">
            <div className="fp-panel-title">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={pc} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <span style={{ color: pc }}>Fingerprint Protection</span>
            </div>
            <button className="fp-close" onClick={() => setShowFP(false)}>✕</button>
          </div>
          <div className="fp-status"><div className="fp-dot" /><span>Active — All fingerprints spoofed</span></div>
          <div className="fp-rows">
            {[
              ['User Agent', profile?.fingerprint?.userAgent ? profile.fingerprint.userAgent.substring(0,50)+'...' : '—'],
              ['Screen', profile?.fingerprint?.screenWidth ? profile.fingerprint.screenWidth+'×'+profile.fingerprint.screenHeight : '—'],
              ['Timezone', profile?.fingerprint?.timezone || '—'],
              ['Language', profile?.fingerprint?.language || '—'],
              ['Platform', profile?.fingerprint?.platform || '—'],
              ['Canvas', 'Spoofed ✓'],
              ['WebGL', 'Spoofed ✓'],
              ['Audio', 'Spoofed ✓'],
            ].map(([label, value]) => (
              <div key={label} className="fp-row">
                <span className="fp-label">{label}</span>
                <span className={'fp-value' + (value.includes('✓') ? ' fp-ok' : '')}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History Panel */}
      {showHistory && (
        <Panel title="History" icon="🕐" onClose={() => setShowHistory(false)}>
          <div className="panel-search-wrap">
            <input className="panel-search" placeholder="Search history..." value={histSearch} onChange={e => setHistSearch(e.target.value)} />
            <button className="panel-clear-btn" onClick={() => { api()?.clearHistory(); setHistoryList([]) }}>Clear All</button>
          </div>
          <div className="panel-list">
            {filteredHistory.length === 0 && <div className="panel-empty">No history yet</div>}
            {filteredHistory.map((h, i) => (
              <div key={i} className="panel-item" onClick={() => { go(h.url); setShowHistory(false) }}>
                <div className="panel-item-icon">🌐</div>
                <div className="panel-item-info">
                  <div className="panel-item-title">{h.title || h.url}</div>
                  <div className="panel-item-url">{h.url}</div>
                </div>
                <div className="panel-item-time">{fmtTime(h.time)}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Cookie Manager Panel */}
      {showCookies && (
        <Panel title="Cookie Manager" icon="🍪" onClose={() => setShowCookies(false)}>
          <div className="panel-search-wrap">
            <span className="panel-count">{cookieList.length} cookies</span>
            <button className="panel-clear-btn" onClick={async () => { await api()?.clearCookies(); setCookieList([]) }}>Clear All</button>
          </div>
          <div className="panel-list">
            {cookieList.length === 0 && <div className="panel-empty">No cookies for this page</div>}
            {cookieList.map((c, i) => (
              <div key={i} className="panel-item cookie-item">
                <div className="cookie-name">{c.name}</div>
                <div className="cookie-value">{c.value.substring(0, 40)}{c.value.length > 40 ? '...' : ''}</div>
                <div className="cookie-meta">{c.domain} {c.secure ? '🔒' : ''} {c.httpOnly ? 'HttpOnly' : ''}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* JS Inject Panel */}
      {showJSInject && (
        <Panel title="JavaScript Console" icon="⚡" onClose={() => setShowJSInject(false)}>
          <div className="js-panel">
            <textarea className="js-editor" value={jsCode} onChange={e => setJsCode(e.target.value)} spellCheck={false} placeholder="// Enter JavaScript to execute on the current page" />
            <button className="js-run-btn" onClick={runJS} style={{ background: pc }}>▶ Run</button>
            {jsResult !== null && (
              <div className="js-result">
                <div className="js-result-label">Result:</div>
                <div className="js-result-value">{jsResult}</div>
              </div>
            )}
            {jsError !== null && (
              <div className="js-error">
                <div className="js-result-label">Error:</div>
                <div className="js-error-value">{jsError}</div>
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* Automation Studio Panel */}
      {showAutomation && (
        <Panel title="Automation Studio" icon="🤖" onClose={() => setShowAutomation(false)}>
          <div style={{ display:'flex', flexDirection:'column', gap:8, height:'100%' }}>
            {/* Action buttons */}
            <div style={{ display:'flex', flexWrap:'wrap', gap:4, padding:'0 0 6px', borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
              {[
                { a:'click', l:'🖱 Click', t:'Click element by CSS selector' },
                { a:'type', l:'⌨ Type', t:'Type text into input' },
                { a:'wait', l:'⏳ Wait El', t:'Wait for element to appear' },
                { a:'wait_ms', l:'⏱ Wait ms', t:'Wait milliseconds' },
                { a:'navigate', l:'🌐 Navigate', t:'Navigate to URL' },
                { a:'scroll', l:'📜 Scroll', t:'Scroll page (x,y)' },
                { a:'getText', l:'📋 Get Text', t:'Get element text' },
                { a:'screenshot', l:'📸 Screenshot', t:'Take screenshot' },
                { a:'js', l:'⚡ JS', t:'Run JavaScript' },
              ].map(btn => (
                <button key={btn.a} title={btn.t} onClick={() => addAutoStep(btn.a)}
                  style={{ padding:'3px 8px', borderRadius:6, fontSize:11, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'#94a3b8', cursor:'pointer' }}>
                  {btn.l}
                </button>
              ))}
              <button onClick={() => setAutoSteps([])} title="Clear all steps"
                style={{ padding:'3px 8px', borderRadius:6, fontSize:11, background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.2)', color:'#ef4444', cursor:'pointer', marginLeft:'auto' }}>
                🗑 Clear
              </button>
            </div>

            {/* Steps list */}
            <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:4 }}>
              {autoSteps.length === 0 && (
                <div style={{ textAlign:'center', padding:'20px 0', color:'#475569', fontSize:12 }}>
                  Click action buttons above to add steps
                </div>
              )}
              {autoSteps.map((step, i) => (
                <div key={step.id} style={{
                  padding:'6px 8px', borderRadius:8, fontSize:11,
                  background: step.error ? 'rgba(239,68,68,0.08)' : step.result?.success ? 'rgba(16,185,129,0.08)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${step.error ? 'rgba(239,68,68,0.2)' : step.result?.success ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.08)'}`,
                }}>
                  <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:4 }}>
                    <span style={{ fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:4, background:'rgba(124,58,237,0.2)', color:'#a78bfa' }}>
                      {i+1}. {step.action.toUpperCase()}
                    </span>
                    {step.running && <span style={{ fontSize:10, color:'#f59e0b' }}>⏳ Running...</span>}
                    {step.result?.success && <span style={{ fontSize:10, color:'#10b981' }}>✓ Done</span>}
                    {step.error && <span style={{ fontSize:10, color:'#ef4444' }}>✗ Error</span>}
                    <button onClick={() => setAutoSteps(p => p.filter((_,idx) => idx !== i))}
                      style={{ marginLeft:'auto', background:'none', border:'none', color:'#475569', cursor:'pointer', fontSize:12 }}>✕</button>
                  </div>
                  <div style={{ display:'flex', gap:4 }}>
                    {step.action !== 'screenshot' && step.action !== 'wait_ms' && step.action !== 'navigate' && step.action !== 'js' && (
                      <input placeholder="CSS selector (e.g. #email)" value={step.selector}
                        onChange={e => setAutoSteps(p => p.map((s,idx) => idx===i ? {...s,selector:e.target.value} : s))}
                        style={{ flex:1, padding:'3px 6px', borderRadius:5, fontSize:10, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'#e2e8f0', outline:'none' }} />
                    )}
                    {(step.action === 'type' || step.action === 'wait_ms' || step.action === 'scroll' || step.action === 'navigate' || step.action === 'js') && (
                      <input placeholder={step.action==='type'?'Text to type':step.action==='wait_ms'?'ms (e.g. 1000)':step.action==='scroll'?'x,y (e.g. 0,300)':step.action==='navigate'?'URL':'JavaScript code'}
                        value={step.value}
                        onChange={e => setAutoSteps(p => p.map((s,idx) => idx===i ? {...s,value:e.target.value} : s))}
                        style={{ flex:1, padding:'3px 6px', borderRadius:5, fontSize:10, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'#e2e8f0', outline:'none' }} />
                    )}
                  </div>
                  {step.result?.text && <div style={{ marginTop:3, fontSize:10, color:'#10b981', fontFamily:'monospace' }}>→ {String(step.result.text).substring(0,80)}</div>}
                  {step.error && <div style={{ marginTop:3, fontSize:10, color:'#ef4444', fontFamily:'monospace' }}>✗ {step.error}</div>}
                </div>
              ))}
            </div>

            {/* Run button */}
            <button onClick={runAllSteps} disabled={autoRunning || autoSteps.length === 0}
              style={{ padding:'8px', borderRadius:8, fontSize:12, fontWeight:700, background: autoRunning ? 'rgba(124,58,237,0.3)' : `linear-gradient(135deg,${pc},#4f46e5)`, border:'none', color:'#fff', cursor: autoRunning ? 'not-allowed' : 'pointer' }}>
              {autoRunning ? '⏳ Running...' : `▶ Run All ${autoSteps.length} Steps`}
            </button>
          </div>
        </Panel>
      )}

      {/* Downloads Panel */}
      {showDownloads && (
        <Panel title="Downloads" icon="⬇️" onClose={() => setShowDownloads(false)}>
          <div className="panel-list">
            {dlList.length === 0 && <div className="panel-empty">No downloads yet</div>}
            {dlList.map((d, i) => (
              <div key={i} className="panel-item dl-item">
                <div className="dl-icon">📄</div>
                <div className="dl-info">
                  <div className="dl-name">{d.filename}</div>
                  <div className="dl-meta">
                    {d.state === 'progressing' ? fmtSize(d.received) + ' / ' + fmtSize(d.size) : d.state === 'completed' ? '✅ ' + fmtSize(d.size) : '❌ Failed'}
                  </div>
                  {d.state === 'progressing' && d.size > 0 && (
                    <div className="dl-progress-bar"><div className="dl-progress-fill" style={{ width: Math.round(d.received/d.size*100)+'%', background: pc }} /></div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Sync Bookmarks Modal */}
      {showSyncBM && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', backdropFilter:'blur(6px)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={() => setShowSyncBM(false)}>
          <div style={{ background:'#0d0d20', border:'1px solid rgba(124,58,237,0.3)', borderRadius:14, padding:20, width:340, maxHeight:480, display:'flex', flexDirection:'column', gap:12 }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
              <div style={{ fontSize:14, fontWeight:700, color:'#e2e8f0' }}>📤 Sync Bookmarks</div>
              <button onClick={() => setShowSyncBM(false)} style={{ background:'none', border:'none', color:'#64748b', cursor:'pointer', fontSize:16 }}>✕</button>
            </div>
            <div style={{ fontSize:11, color:'#64748b' }}>
              Copy bookmarks from <strong style={{ color: pc }}>{profile?.name}</strong> to selected profiles:
            </div>
            <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:6, maxHeight:240 }}>
              {allProfiles.length === 0 ? (
                <div style={{ textAlign:'center', color:'#475569', fontSize:12, padding:'16px 0' }}>No other profiles found</div>
              ) : allProfiles.map(p => (
                <label key={p.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 10px', borderRadius:8, cursor:'pointer',
                  background: syncTargets.includes(p.id) ? 'rgba(124,58,237,0.12)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${syncTargets.includes(p.id) ? 'rgba(124,58,237,0.4)' : 'rgba(255,255,255,0.08)'}` }}>
                  <input type="checkbox" checked={syncTargets.includes(p.id)}
                    onChange={e => setSyncTargets(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))}
                    style={{ accentColor: p.color || '#7c3aed', width:14, height:14 }} />
                  <div style={{ width:8, height:8, borderRadius:'50%', background: p.color || '#7c3aed', flexShrink:0 }} />
                  <span style={{ fontSize:12, color:'#e2e8f0' }}>{p.name}</span>
                </label>
              ))}
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={() => setSyncTargets(allProfiles.map(p => p.id))}
                style={{ flex:1, padding:'7px', borderRadius:8, fontSize:11, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'#94a3b8', cursor:'pointer' }}>
                Select All
              </button>
              <button onClick={() => setSyncTargets([])}
                style={{ flex:1, padding:'7px', borderRadius:8, fontSize:11, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'#94a3b8', cursor:'pointer' }}>
                Clear
              </button>
            </div>
            <button
              disabled={syncTargets.length === 0 || isSyncing}
              onClick={async () => {
                if (!profile?.id || syncTargets.length === 0) return
                setIsSyncing(true)
                try {
                  const result = await api()?.syncBookmarks?.(profile.id, syncTargets)
                  if (result?.success) {
                    setShowSyncBM(false)
                    // Show brief success indicator
                    const el = document.createElement('div')
                    el.textContent = `✅ Synced to ${result.count} profile(s)`
                    Object.assign(el.style, { position:'fixed', bottom:20, left:'50%', transform:'translateX(-50%)', background:'#10b981', color:'#fff', padding:'8px 18px', borderRadius:8, fontSize:12, fontWeight:600, zIndex:99999 })
                    document.body.appendChild(el)
                    setTimeout(() => el.remove(), 2500)
                  }
                } catch {}
                setIsSyncing(false)
              }}
              style={{ padding:'9px', borderRadius:8, fontSize:12, fontWeight:700,
                background: syncTargets.length === 0 ? 'rgba(124,58,237,0.2)' : `linear-gradient(135deg,${pc},#4f46e5)`,
                border:'none', color:'#fff', cursor: syncTargets.length === 0 ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.7 : 1 }}>
              {isSyncing ? '⏳ Syncing...' : `📤 Sync to ${syncTargets.length} Profile${syncTargets.length !== 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      )}

      {/* Screenshot Modal */}
      {showScreenshot && screenshot && (
        <div className="screenshot-modal" onClick={() => setShowScreenshot(false)}>
          <div className="screenshot-content" onClick={e => e.stopPropagation()}>
            <div className="screenshot-header">
              <span>📸 Screenshot saved: {screenshot.fileName}</span>
              <button onClick={() => setShowScreenshot(false)}>✕</button>
            </div>
            <img src={screenshot.dataUrl} className="screenshot-img" alt="Screenshot" />
            <div className="screenshot-footer">
              <span className="screenshot-path">{screenshot.filePath}</span>
            </div>
          </div>
        </div>
      )}

      {/* New Tab Page */}
      {isNT && (
        <div className="newtab">
          <div className="newtab-bg" style={{ background: 'radial-gradient(ellipse at 50% 0%, ' + pc + '18 0%, transparent 65%)' }} />
          <div className="newtab-content">
            <div className="newtab-logo">
              <div className="newtab-shield" style={{ background: pc+'22', border: '2px solid '+pc+'44', color: pc }}>⚡</div>
              <h1 className="newtab-title">SurBrowser</h1>
              <p className="newtab-subtitle">{profile?.name ? 'Profile: '+profile.name : 'Anti-Detect Browser'}</p>
            </div>
            <div className="newtab-time">
              <div className="newtab-clock">{now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</div>
              <div className="newtab-date">{now.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})}</div>
            </div>
            <form onSubmit={e => { e.preventDefault(); if(ntq.trim()){go(ntq.trim());setNtq('')} }} className="newtab-search-form">
              <div className="newtab-search-wrap">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input className="newtab-search" type="text" placeholder="Search or enter URL..." value={ntq} onChange={e => setNtq(e.target.value)} autoFocus />
              </div>
            </form>
            <div className="newtab-links">
              {QUICK.map(q => (
                <button key={q.u} className="newtab-link" onClick={() => go(q.u)}>
                  <div className="newtab-link-icon" style={{ background: q.bg }}>{q.l}</div>
                  <span className="newtab-link-title">{q.t}</span>
                </button>
              ))}
            </div>
            {profile?.fingerprint && (
              <div className="newtab-fp-info">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={pc} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Fingerprint active · {profile.fingerprint.screenWidth}×{profile.fingerprint.screenHeight} · {profile.fingerprint.timezone?.split('/')[1]||profile.fingerprint.timezone} · {profile.fingerprint.language}</span>
              </div>
            )}
            <div className="newtab-status-row">
              {isAdBlock && <span className="newtab-badge" style={{ background: '#10b98122', color: '#10b981', border: '1px solid #10b98144' }}>⛔ Ad Blocker ON</span>}
              {isDarkMode && <span className="newtab-badge" style={{ background: '#f59e0b22', color: '#f59e0b', border: '1px solid #f59e0b44' }}>🌙 Dark Mode ON</span>}
              {isMuted && <span className="newtab-badge" style={{ background: '#64748b22', color: '#94a3b8', border: '1px solid #64748b44' }}>🔇 Muted</span>}
              {hasProxy && <span className="newtab-badge" style={{ background: pc+'22', color: pc, border: '1px solid '+pc+'44' }}>🌐 {proxyLabel}</span>}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
