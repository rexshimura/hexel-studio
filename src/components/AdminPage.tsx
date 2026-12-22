import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  FolderKanban,
  Gift,
  LayoutDashboard,
  Loader2,
  Lock,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  ShieldCheck,
  Tags,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { navigateTo, parseRoute, type AdminTab } from '@/router'
import {
  adminResetUserStreak,
  adminSetUserDeveloperRole,
  adminSetUserHexTokens,
  deleteFeedback,
  listAllFeedbackForAdmin,
  listAllUsersForAdmin,
  updateFeedbackStatus,
  type AdminUserRecord,
  type FeedbackRecord,
} from '@/io/adminAndFeedback'
import { AdminAssetManagement } from '@/components/AdminAssetManagement'
import { AdminBordersEditor } from '@/components/AdminBordersEditor'
import { AdminRewardsPage } from '@/components/AdminRewardsPage'
import { GlideSelect } from '@/components/GlideSelect'
import { AdminSendGiftModal } from '@/components/AdminSendGiftModal'
import {
  getAlphaEventActive,
  getPublicProfilesMap,
  setAlphaEventActive,
} from '@/io/notificationsAndProfiles'

const ADMIN_EMAIL = 'mortpauljpm03@gmail.com'

function formatDateTime(timestamp: number): string {
  if (!timestamp) return '—'
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDateWithYear(timestamp: number): string {
  if (!timestamp) return '—'
  return new Date(timestamp).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatRelativeActive(timestamp: number): { label: string; isOnline: boolean } {
  if (!timestamp) return { label: '—', isOnline: false }
  const diffMs = Math.max(0, Date.now() - timestamp)
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 5) return { label: 'Active now', isOnline: true }
  if (mins < 60) return { label: `${mins}m ago`, isOnline: false }
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return { label: `${hrs}h ago`, isOnline: false }
  const days = Math.floor(hrs / 24)
  if (days < 30) return { label: `${days}d ago`, isOnline: false }
  const months = Math.floor(days / 30)
  return { label: `${months}mo ago`, isOnline: false }
}

interface AdminPageProps {
  user: UserProfile | null
  onBackHome: () => void
  onRequestGoogleSignIn: () => void
}

export function AdminPage({ user, onBackHome, onRequestGoogleSignIn }: AdminPageProps) {
  const isAdmin =
    Boolean(user && user.provider === 'google' && user.email.toLowerCase() === ADMIN_EMAIL)

  const [tab, setTabState] = useState<AdminTab>(() => {
    const r = parseRoute()
    return r.name === 'admin' ? r.tab : 'dashboard'
  })

  const setTab = useCallback((nextTab: AdminTab) => {
    setTabState(nextTab)
    navigateTo({ name: 'admin', tab: nextTab })
  }, [])

  useEffect(() => {
    const onPopState = () => {
      const r = parseRoute()
      if (r.name === 'admin') setTabState(r.tab)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])
  const [users, setUsers] = useState<AdminUserRecord[]>([])
  const [feedbacks, setFeedbacks] = useState<FeedbackRecord[]>([])
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)
  const [userSearch, setUserSearch] = useState('')
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'open' | 'resolved'>('all')
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})
  const [alphaEventActive, setAlphaEventActiveState] = useState(true)
  const [savingEvent, setSavingEvent] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null)
  const [giftModalUser, setGiftModalUser] = useState<AdminUserRecord | null>(null)
  const [userBadgesMap, setUserBadgesMap] = useState<Record<string, string[]>>({})
  const [savingRoleUid, setSavingRoleUid] = useState<string | null>(null)
  const [tokenModalUser, setTokenModalUser] = useState<AdminUserRecord | null>(null)
  const [resetStreakUser, setResetStreakUser] = useState<AdminUserRecord | null>(null)
  const [resettingStreak, setResettingStreak] = useState(false)
  const [resetStreakError, setResetStreakError] = useState<string | null>(null)
  const [tokenActionMode, setTokenActionMode] = useState<'add' | 'set'>('add')
  const [draftTokens, setDraftTokens] = useState('100')
  const [navCollapsed, setNavCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('hexel:adminNavCollapsed') === '1'
    } catch {
      return false
    }
  })

  const toggleNavCollapsed = () => {
    setNavCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('hexel:adminNavCollapsed', next ? '1' : '0')
      } catch {}
      return next
    })
  }
  const [savingTokens, setSavingTokens] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [tokenSuccess, setTokenSuccess] = useState<{
    name: string
    delta: number
    newBalance: number
    mode: 'add' | 'set'
  } | null>(null)

  useEffect(() => {
    if (!tokenModalUser) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingTokens) {
        setTokenModalUser(null)
        setTokenSuccess(null)
        setTokenError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tokenModalUser, savingTokens])

  useEffect(() => {
    if (!selectedUser) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedUser(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedUser])

  const loadData = useCallback(async () => {
    setLoadingData(true)
    setDataError(null)
    try {
      const [u, f, alphaActive] = await Promise.all([
        listAllUsersForAdmin(),
        listAllFeedbackForAdmin(),
        getAlphaEventActive(),
      ])
      setUsers(u)
      setFeedbacks(f)
      setAlphaEventActiveState(alphaActive)
      if (u.length > 0) {
        void getPublicProfilesMap(u.map((x) => x.uid)).then((map) => {
          const next: Record<string, string[]> = {}
          for (const [uid, prof] of Object.entries(map)) {
            next[uid] = prof.badges
          }
          setUserBadgesMap(next)
        })
      }
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'permission-denied') {
        setDataError(
          'Firestore denied admin reads. Make sure your updated firestore.rules are published in Firebase Console.'
        )
      } else {
        setDataError('Could not load admin data from Firestore.')
      }
    } finally {
      setLoadingData(false)
    }
  }, [])

  useEffect(() => {
    if (isAdmin) {
      void loadData()
    }
  }, [isAdmin, loadData])

  const totalProjects = useMemo(
    () => users.reduce((sum, u) => sum + u.projectCount, 0),
    [users]
  )
  const openFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.status === 'open').length,
    [feedbacks]
  )

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    )
  }, [users, userSearch])

  const filteredFeedbacks = useMemo(() => {
    if (feedbackFilter === 'all') return feedbacks
    return feedbacks.filter((f) => f.status === feedbackFilter)
  }, [feedbacks, feedbackFilter])

  const handleToggleFeedback = async (item: FeedbackRecord) => {
    const next = item.status === 'open' ? 'resolved' : 'open'
    await updateFeedbackStatus(item.id, next).catch(() => {})
    setFeedbacks((prev) =>
      prev.map((f) => (f.id === item.id ? { ...f, status: next } : f))
    )
  }

  const handleOpenTokenModal = (u: AdminUserRecord) => {
    setTokenModalUser(u)
    setTokenActionMode('add')
    setDraftTokens('100')
    setTokenError(null)
    setTokenSuccess(null)
  }

  const handleCloseTokenModal = () => {
    if (savingTokens) return
    setTokenModalUser(null)
    setTokenSuccess(null)
    setTokenError(null)
  }

  const handleSubmitTokens = async () => {
    if (!tokenModalUser) return
    const current = tokenModalUser.hexTokens ?? 0
    const raw = Math.max(0, Math.round(Number(draftTokens) || 0))
    if (tokenActionMode === 'add' && raw <= 0) {
      setTokenError('Enter an amount greater than 0.')
      return
    }
    const nextVal =
      tokenActionMode === 'add'
        ? Math.max(0, Math.min(10_000_000, current + raw))
        : Math.max(0, Math.min(10_000_000, raw))
    setSavingTokens(true)
    setTokenError(null)
    try {
      const saved = await adminSetUserHexTokens(tokenModalUser.uid, nextVal)
      setUsers((prev) =>
        prev.map((u) => (u.uid === tokenModalUser.uid ? { ...u, hexTokens: saved } : u))
      )
      setTokenModalUser((prev) => (prev ? { ...prev, hexTokens: saved } : prev))
      setTokenSuccess({
        name: tokenModalUser.name,
        delta: tokenActionMode === 'add' ? raw : saved - current,
        newBalance: saved,
        mode: tokenActionMode,
      })
    } catch {
      setTokenError(
        'Could not update Hex Tokens. Make sure updated firestore.rules are published.'
      )
    } finally {
      setSavingTokens(false)
    }
  }

  const handleDeleteFeedback = async (id: string) => {
    await deleteFeedback(id).catch(() => {})
    setFeedbacks((prev) => prev.filter((f) => f.id !== id))
  }

  if (!user || user.provider !== 'google') {
    return (
      <div className="flex min-h-screen w-screen flex-col items-center justify-center bg-[var(--bg-app)] p-4 text-[var(--text-primary)]">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--accent)]">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-base font-semibold tracking-tight">Hexel Admin</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Sign in with the authorized Google account to open the admin panel.
          </p>
          <button
            type="button"
            onClick={onRequestGoogleSignIn}
            className="mt-5 flex h-9 w-full items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Hexel
          </button>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen w-screen flex-col items-center justify-center bg-[var(--bg-app)] p-4 text-[var(--text-primary)]">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 text-[#ef4444]">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-base font-semibold tracking-tight">Access denied</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Your account (<span className="font-medium text-[var(--text-primary)]">{user.email}</span>) does not have admin access to Hexel.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Hexel
          </button>
        </div>
      </div>
    )
  }

  const navItems: {
    id: AdminTab
    label: string
    icon: typeof LayoutDashboard
    badge?: number
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users, badge: users.length },
    {
      id: 'feedback',
      label: 'Feedback Reports',
      icon: MessageSquare,
      badge: openFeedbackCount > 0 ? openFeedbackCount : feedbacks.length,
    },
    { id: 'assets', label: 'Asset Creation', icon: Palette },
    { id: 'management', label: 'Asset Management', icon: Tags },
    { id: 'rewards', label: 'Rewards', icon: Gift },
  ]

  const pageTitle: Record<AdminTab, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Overview of Hexel creators, projects, feedback, and active events.',
    },
    users: {
      title: 'User Management',
      subtitle: 'Monitor registered creators, account creation dates, and activity.',
    },
    feedback: {
      title: 'Feedback Reports',
      subtitle: 'Review, resolve, and manage bug reports and feature requests.',
    },
    assets: {
      title: 'Asset Creation',
      subtitle: 'Manage avatar border positions, resizing, and upload custom PNG borders.',
    },
    management: {
      title: 'Asset Management',
      subtitle: 'Set Hex Token prices for avatar borders, banners, and profile backgrounds.',
    },
    rewards: {
      title: 'Rewards',
      subtitle: 'Customize per-day login rewards, gift types, and item previews.',
    },
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top Admin Header */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </button>
          <div className="flex items-center gap-2 pl-1">
            <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-sm font-semibold tracking-tight">Hexel Admin</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
            {user.email}
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loadingData}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Body with Left Sidebar */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside
          className={`shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)] p-3 transition-[width] duration-200 md:overflow-y-auto md:border-r md:border-b-0 ${
            navCollapsed ? 'md:w-[68px]' : 'md:w-60'
          }`}
        >
          <div
            className={`mb-2 hidden items-center pt-1 md:flex ${
              navCollapsed ? 'justify-center' : 'justify-between px-2.5'
            }`}
          >
            {!navCollapsed && (
              <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Navigation
              </span>
            )}
            <button
              type="button"
              onClick={toggleNavCollapsed}
              title={navCollapsed ? 'Expand navigation' : 'Collapse navigation'}
              aria-label={navCollapsed ? 'Expand navigation' : 'Collapse navigation'}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {navCollapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  title={navCollapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={`relative flex h-9 shrink-0 items-center rounded-lg text-xs font-medium transition-colors md:w-full ${
                    navCollapsed ? 'justify-center px-0' : 'justify-between gap-2.5 px-3'
                  } ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className={`flex items-center ${navCollapsed ? '' : 'gap-2.5'}`}>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    {!navCollapsed && <span className="whitespace-nowrap">{item.label}</span>}
                  </span>
                  {!navCollapsed && typeof item.badge === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums leading-none ${
                        item.id === 'feedback' && openFeedbackCount > 0
                          ? 'bg-[var(--accent)]/20 text-[var(--accent)] font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {navCollapsed && item.id === 'feedback' && openFeedbackCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-panel)]"
                    />
                  )}
                </button>
              )
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto px-6 py-7">
          <div className="mx-auto w-full max-w-6xl">
            {/* Section Header */}
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  {pageTitle[tab].title}
                </h1>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {pageTitle[tab].subtitle}
                </p>
              </div>

              {tab === 'users' && (
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search users…"
                    className="h-8 w-60 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] pr-3 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {tab === 'feedback' && (
                <div className="flex w-fit items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
                  {(['all', 'open', 'resolved'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setFeedbackFilter(status)}
                      className={`h-7 rounded-md px-2.5 text-xs font-medium capitalize transition-colors ${
                        feedbackFilter === status
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {dataError && (
              <div className="mb-6 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-4 text-xs text-[var(--text-primary)]">
                {dataError}
              </div>
            )}

            {/* DASHBOARD */}
            {tab === 'dashboard' && (
              <div className="space-y-6">
                {/* Stats row */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>Total Users</span>
                      <Users className="h-4 w-4 text-[var(--text-muted)]" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">{users.length}</div>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>Total Projects</span>
                      <FolderKanban className="h-4 w-4 text-[var(--text-muted)]" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">{totalProjects}</div>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>Total Feedback</span>
                      <MessageSquare className="h-4 w-4 text-[var(--text-muted)]" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">{feedbacks.length}</div>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>Open Feedback</span>
                      <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">{openFeedbackCount}</div>
                  </div>
                </div>

                {/* Alpha Badge Event control */}
                <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Alpha Badge Event
                      </span>
                      <span className="alpha-badge rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1.5 py-0.5 text-[9px] font-medium tracking-widest text-[var(--text-primary)] uppercase leading-none">
                        Alpha
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          alphaEventActive
                            ? 'bg-[#22c55e]/15 text-[#22c55e]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                        }`}
                      >
                        {alphaEventActive ? 'Active' : 'Ended'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {alphaEventActive
                        ? 'New accounts automatically receive the Alpha badge beside their name.'
                        : 'Event ended. Existing holders keep their badge; new accounts will not receive it.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingEvent}
                    onClick={async () => {
                      const next = !alphaEventActive
                      setSavingEvent(true)
                      setAlphaEventActiveState(next)
                      try {
                        await setAlphaEventActive(next)
                      } catch {
                        setAlphaEventActiveState(!next)
                        setDataError(
                          'Could not update event setting. Make sure updated firestore.rules are published.'
                        )
                      } finally {
                        setSavingEvent(false)
                      }
                    }}
                    className={`h-9 shrink-0 rounded-lg px-4 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      alphaEventActive
                        ? 'border border-[#ef4444]/40 bg-[#ef4444]/10 text-[#ef4444] hover:bg-[#ef4444]/20'
                        : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                    }`}
                  >
                    {alphaEventActive ? 'End Event' : 'Restart Event'}
                  </button>
                </div>

                {/* Daily Login Rewards control */}
                {/* Quick Snapshot Grid */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Recent Active Users
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {users.slice(0, 5).map((u) => {
                        const rel = formatRelativeActive(u.lastSeenAt)
                        return (
                          <button
                            key={u.uid}
                            type="button"
                            onClick={() => setSelectedUser(u)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {u.photoURL && !failedAvatars[u.uid] ? (
                                <img
                                  src={u.photoURL}
                                  alt={u.name}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedAvatars((prev) => ({ ...prev, [u.uid]: true }))
                                  }
                                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                                />
                              ) : (
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
                                  {u.name.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                                  {u.name}
                                </div>
                                <div className="truncate text-[10px] text-[var(--text-muted)]">
                                  {u.projectCount} project{u.projectCount === 1 ? '' : 's'}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium ${
                                rel.isOnline ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {rel.isOnline && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              )}
                              {rel.label}
                            </span>
                          </button>
                        )
                      })}
                      {!loadingData && users.length === 0 && (
                        <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                          No users recorded yet.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Latest Feedback
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab('feedback')}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {feedbacks.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                              {item.userName}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold capitalize ${
                                item.status === 'resolved'
                                  ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                  : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                            {item.message}
                          </p>
                        </div>
                      ))}
                      {!loadingData && feedbacks.length === 0 && (
                        <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                          No feedback submitted yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* USER MANAGEMENT */}
            {tab === 'users' && (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)]">
                        <th className="px-4 py-2.5">User</th>
                        <th className="px-4 py-2.5">Email</th>
                        <th className="px-4 py-2.5">Role</th>
                        <th className="px-4 py-2.5 text-right">Projects</th>
                        <th className="px-4 py-2.5 text-right">Streak</th>
                        <th className="px-4 py-2.5 text-right">Hex Tokens</th>
                        <th className="px-4 py-2.5 text-right">Created</th>
                        <th className="px-4 py-2.5 text-right">Last active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredUsers.map((u) => {
                        const rel = formatRelativeActive(u.lastSeenAt)
                        return (
                          <tr
                            key={u.uid}
                            onClick={() => setSelectedUser(u)}
                            className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)]/60"
                            title={`View ${u.name}'s profile`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                {u.photoURL && !failedAvatars[u.uid] ? (
                                  <img
                                    src={u.photoURL}
                                    alt={u.name}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedAvatars((prev) => ({ ...prev, [u.uid]: true }))
                                    }
                                    className="h-7 w-7 rounded-full object-cover"
                                  />
                                ) : (
                                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
                                    {u.name.slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                                <span className="font-medium text-[var(--text-primary)]">{u.name}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-[var(--text-secondary)]">
                              {u.email || '—'}
                            </td>
                            <td
                              className="whitespace-nowrap px-4 py-3"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(() => {
                                const isPrimaryAdmin = u.email.toLowerCase() === ADMIN_EMAIL
                                const isDev =
                                  isPrimaryAdmin || (userBadgesMap[u.uid]?.includes('developer') ?? false)
                                const busy = savingRoleUid === u.uid
                                return (
                                  <div className="inline-flex items-center gap-1.5">
                                    <GlideSelect
                                      value={isDev ? 'developer' : 'user'}
                                      disabled={isPrimaryAdmin || busy}
                                      ariaLabel={`Role for ${u.name}`}
                                      className="w-28"
                                      triggerClassName="h-7 bg-[var(--bg-surface)] text-[11px]"
                                      options={[
                                        { value: 'user', label: 'User' },
                                        { value: 'developer', label: 'Developer' },
                                      ]}
                                      onChange={async (nextVal) => {
                                        const nextDev = nextVal === 'developer'
                                        setSavingRoleUid(u.uid)
                                        try {
                                          const nextBadges = await adminSetUserDeveloperRole(
                                            u.uid,
                                            nextDev
                                          )
                                          setUserBadgesMap((prev) => ({
                                            ...prev,
                                            [u.uid]: nextBadges,
                                          }))
                                        } catch {
                                          setDataError(
                                            'Could not update user role. Make sure updated firestore.rules are published.'
                                          )
                                        } finally {
                                          setSavingRoleUid(null)
                                        }
                                      }}
                                    />
                                    {isDev && (
                                      <span className="dev-badge rounded border px-1.5 py-[2px] text-[8px] font-semibold tracking-wider uppercase leading-none">
                                        Dev
                                      </span>
                                    )}
                                    {busy && <Loader2 className="h-3 w-3 animate-spin text-[var(--text-muted)]" />}
                                  </div>
                                )
                              })()}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                              {u.projectCount}
                            </td>
                            <td
                              className="whitespace-nowrap px-4 py-3 text-right tabular-nums"
                              onClick={(e) => e.stopPropagation()}
                              title={
                                u.lastDailyClaimDay
                                  ? `Last claimed: ${u.lastDailyClaimDay}`
                                  : 'No daily login claimed yet'
                              }
                            >
                              {(u.loginStreak ?? 0) > 0 || u.lastDailyClaimDay ? (
                                <div className="inline-flex items-center gap-1.5">
                                  {(u.loginStreak ?? 0) > 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
                                      <Flame className="h-3 w-3 shrink-0" />
                                      <span>{u.loginStreak}d</span>
                                    </span>
                                  ) : (
                                    <span className="text-[var(--text-muted)]">0d</span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetStreakError(null)
                                      setResetStreakUser(u)
                                    }}
                                    className="h-6 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-[10px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[#ef4444]/50 hover:text-[#ef4444]"
                                    title={`Reset ${u.name}'s daily login streak`}
                                  >
                                    Reset
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[var(--text-muted)]">—</span>
                              )}
                            </td>
                            <td
                              className="whitespace-nowrap px-4 py-3 text-right tabular-nums"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                                  <img
                                    src="/images/hex-token.png"
                                    alt=""
                                    className="h-3.5 w-3.5 shrink-0 object-contain"
                                  />
                                  <span>{(u.hexTokens ?? 0).toLocaleString()}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenTokenModal(u)}
                                  className="h-6 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-[10px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  title={`Give Hex Tokens to ${u.name}`}
                                >
                                  Give
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setGiftModalUser(u)}
                                  className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2 text-[10px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                                  title={`Send a Gift from Hexel to ${u.name}`}
                                >
                                  <Gift className="h-3 w-3" />
                                  <span>Gift</span>
                                </button>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[var(--text-secondary)]">
                              {formatDateWithYear(u.createdAt)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                              <div className="flex flex-col items-end leading-tight">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                                    rel.isOnline ? 'text-emerald-400' : 'text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {rel.isOnline && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                  )}
                                  {rel.label}
                                </span>
                                <span className="text-[10px] text-[var(--text-muted)]">
                                  {formatDateTime(u.lastSeenAt)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                      {!loadingData && filteredUsers.length === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                          >
                            {users.length === 0
                              ? 'No user profiles recorded yet. Profiles appear automatically when users sign in.'
                              : 'No users match your search.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* FEEDBACK REPORTS */}
            {tab === 'feedback' && (
              <div className="space-y-3">
                {filteredFeedbacks.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.userName}
                        </span>
                        {item.userEmail && (
                          <span className="text-xs text-[var(--text-muted)]">{item.userEmail}</span>
                        )}
                        <span className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--text-secondary)]">
                          {item.category}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                            item.status === 'resolved'
                              ? 'bg-[#22c55e]/15 text-[#22c55e]'
                              : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="mr-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                          {formatDateTime(item.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleFeedback(item)}
                          className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          {item.status === 'open' ? 'Mark resolved' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFeedback(item.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
                          title="Delete feedback"
                          aria-label="Delete feedback"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.message}
                    </p>
                  </article>
                ))}

                {!loadingData && filteredFeedbacks.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--border)] py-12 text-center text-xs text-[var(--text-muted)]">
                    {feedbacks.length === 0
                      ? 'No feedback submitted yet.'
                      : `No ${feedbackFilter} feedback items.`}
                  </div>
                )}
              </div>
            )}

            {/* ASSET CREATION */}
            {tab === 'assets' && (
              <AdminBordersEditor
                samplePhotoURL={user.photoURL || undefined}
                sampleName={user.name}
              />
            )}

            {/* ASSET MANAGEMENT */}
            {tab === 'management' && <AdminAssetManagement />}

            {/* REWARDS */}
            {tab === 'rewards' && <AdminRewardsPage />}
          </div>
        </main>
      </div>

      {/* Embedded user profile modal */}
      {selectedUser && (
        <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedUser.name}'s profile`}
            className="animate-modal-pop-in flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {selectedUser.name}
                </span>
                {selectedUser.email && (
                  <span className="hidden truncate text-[11px] text-[var(--text-muted)] sm:inline">
                    {selectedUser.email}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`/u/${encodeURIComponent(selectedUser.uid)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Open full page</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Close profile preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <iframe
              src={`/u/${encodeURIComponent(selectedUser.uid)}`}
              title={`${selectedUser.name}'s Hexel profile`}
              className="h-full w-full flex-1 border-0 bg-[var(--bg-app)]"
            />
          </div>
        </div>
      )}

      {/* Give Hex Tokens Modal (close with X / Escape only) */}
      {tokenModalUser && (() => {
        const currentBal = tokenModalUser.hexTokens ?? 0
        const rawAmount = Math.max(0, Math.round(Number(draftTokens) || 0))
        const previewNext =
          tokenActionMode === 'add'
            ? Math.min(10_000_000, currentBal + rawAmount)
            : Math.min(10_000_000, rawAmount)
        return (
          <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Give Hex Tokens to ${tokenModalUser.name}`}
              className="animate-modal-pop-in w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
            >
              <div className="flex h-12 items-center justify-between border-b border-[var(--border)] px-5">
                <div className="flex items-center gap-2">
                  <img
                    src="/images/hex-token.png"
                    alt=""
                    className="h-4 w-4 shrink-0 object-contain"
                  />
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    Give Hex Tokens
                  </span>
                </div>
                <button
                  type="button"
                  disabled={savingTokens}
                  onClick={handleCloseTokenModal}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {tokenSuccess ? (
                <div className="flex flex-col items-center px-6 py-8 text-center">
                  <div className="animate-success-pop relative flex h-14 w-14 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#16a34a]">
                    <span className="animate-success-ring pointer-events-none absolute inset-0 rounded-full border-2 border-[#22c55e]" />
                    <Check className="h-7 w-7 stroke-[2.5]" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                    {tokenSuccess.mode === 'add' ? 'Tokens sent!' : 'Balance updated!'}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {tokenSuccess.mode === 'add' ? (
                      <>
                        Sent{' '}
                        <strong className="font-semibold text-[var(--text-primary)]">
                          +{tokenSuccess.delta.toLocaleString()} Hex Tokens
                        </strong>{' '}
                        to <strong className="text-[var(--text-primary)]">{tokenSuccess.name}</strong>.
                      </>
                    ) : (
                      <>
                        Updated <strong className="text-[var(--text-primary)]">{tokenSuccess.name}</strong>
                        &apos;s balance.
                      </>
                    )}
                  </p>
                  <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                    <span className="text-[var(--text-muted)] font-normal">New balance:</span>
                    <img
                      src="/images/hex-token.png"
                      alt=""
                      className="h-4 w-4 shrink-0 object-contain"
                    />
                    <span>{tokenSuccess.newBalance.toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseTokenModal}
                    className="mt-6 h-9 w-full rounded-lg bg-[var(--accent)] text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="space-y-4 p-5">
                  {/* Recipient summary card */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {tokenModalUser.photoURL && !failedAvatars[tokenModalUser.uid] ? (
                        <img
                          src={tokenModalUser.photoURL}
                          alt={tokenModalUser.name}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-bold text-white">
                          {tokenModalUser.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {tokenModalUser.name}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {tokenModalUser.email || '—'}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[9px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                        Current
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[var(--text-primary)]">
                        <img
                          src="/images/hex-token.png"
                          alt=""
                          className="h-3.5 w-3.5 shrink-0 object-contain"
                        />
                        {currentBal.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Mode toggle */}
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTokenActionMode('add')
                        setDraftTokens('100')
                        setTokenError(null)
                      }}
                      className={`h-8 rounded-md text-xs font-semibold transition-colors ${
                        tokenActionMode === 'add'
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      + Add Tokens
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTokenActionMode('set')
                        setDraftTokens(String(currentBal))
                        setTokenError(null)
                      }}
                      className={`h-8 rounded-md text-xs font-semibold transition-colors ${
                        tokenActionMode === 'set'
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Set Exact Balance
                    </button>
                  </div>

                  {/* Amount input + presets */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      {tokenActionMode === 'add' ? 'Amount to give' : 'Exact token balance'}
                    </label>
                    <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] px-3 focus-within:border-[var(--accent)]">
                      <img
                        src="/images/hex-token.png"
                        alt=""
                        className="h-5 w-5 shrink-0 object-contain"
                      />
                      <input
                        autoFocus
                        type="number"
                        min="0"
                        max="10000000"
                        value={draftTokens}
                        onChange={(e) => {
                          setDraftTokens(e.target.value)
                          setTokenError(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !savingTokens) void handleSubmitTokens()
                        }}
                        className="h-full w-full bg-transparent text-base font-bold tabular-nums text-[var(--text-primary)] outline-none"
                      />
                    </div>

                    {tokenActionMode === 'add' && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {[100, 300, 599, 1000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setDraftTokens(String(preset))
                              setTokenError(null)
                            }}
                            className="h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-semibold tabular-nums text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                          >
                            +{preset}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Preview summary */}
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-app)]/70 px-3.5 py-2.5 text-xs">
                    <span className="text-[var(--text-secondary)]">New balance preview</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-[var(--text-primary)]">
                      <span className="text-[var(--text-muted)] font-normal">
                        {currentBal.toLocaleString()}
                      </span>
                      <span className="text-[var(--text-muted)]">→</span>
                      <img
                        src="/images/hex-token.png"
                        alt=""
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                      />
                      <span>{previewNext.toLocaleString()}</span>
                    </span>
                  </div>

                  {tokenError && (
                    <p className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
                      {tokenError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingTokens}
                      onClick={handleCloseTokenModal}
                      className="h-9 rounded-lg border border-[var(--border)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingTokens}
                      onClick={() => void handleSubmitTokens()}
                      className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                    >
                      {savingTokens && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {savingTokens
                          ? 'Sending…'
                          : tokenActionMode === 'add'
                            ? `Send +${rawAmount.toLocaleString()} Hex`
                            : 'Update balance'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Confirm Reset Streak Modal */}
      {resetStreakUser && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => {
            if (!resettingStreak) setResetStreakUser(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reset login streak"
            className="animate-modal-pop-in w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Reset login streak?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Reset <strong className="text-[var(--text-primary)]">{resetStreakUser.name}</strong>’s
              daily login streak ({resetStreakUser.loginStreak ?? 0}d) and last claim date so they
              can claim Day 1 again today.
            </p>
            {resetStreakError && (
              <p className="mt-3 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
                {resetStreakError}
              </p>
            )}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resettingStreak}
                onClick={() => setResetStreakUser(null)}
                className="h-8 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingStreak}
                onClick={async () => {
                  setResettingStreak(true)
                  setResetStreakError(null)
                  try {
                    await adminResetUserStreak(resetStreakUser.uid)
                    setUsers((prev) =>
                      prev.map((u) =>
                        u.uid === resetStreakUser.uid
                          ? { ...u, loginStreak: 0, lastDailyClaimDay: '' }
                          : u
                      )
                    )
                    setResetStreakUser(null)
                  } catch {
                    setResetStreakError('Could not reset streak. Please try again.')
                  } finally {
                    setResettingStreak(false)
                  }
                }}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#ef4444] px-3.5 text-xs font-semibold text-white hover:bg-[#dc2626] disabled:opacity-60"
              >
                {resettingStreak && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{resettingStreak ? 'Resetting…' : 'Reset streak'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {giftModalUser && (
        <AdminSendGiftModal
          recipient={giftModalUser}
          onClose={() => setGiftModalUser(null)}
        />
      )}
    </div>
  )
}
