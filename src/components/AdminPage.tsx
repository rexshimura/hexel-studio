import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import {
  deleteFeedback,
  listAllFeedbackForAdmin,
  listAllUsersForAdmin,
  updateFeedbackStatus,
  type AdminUserRecord,
  type FeedbackRecord,
} from '@/io/adminAndFeedback'
import { getAlphaEventActive, setAlphaEventActive } from '@/io/notificationsAndProfiles'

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

interface AdminPageProps {
  user: UserProfile | null
  onBackHome: () => void
  onRequestGoogleSignIn: () => void
}

type AdminTab = 'users' | 'feedback'

export function AdminPage({ user, onBackHome, onRequestGoogleSignIn }: AdminPageProps) {
  const isAdmin =
    Boolean(user && user.provider === 'google' && user.email.toLowerCase() === ADMIN_EMAIL)

  const [tab, setTab] = useState<AdminTab>('users')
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

  return (
    <div className="flex min-h-screen w-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Admin Header */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-6">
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {dataError && (
          <div className="mb-6 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-4 text-xs text-[var(--text-primary)]">
            {dataError}
          </div>
        )}

        {/* Stats row */}
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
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

        {/* Events control */}
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4 sm:flex-row sm:items-center sm:justify-between">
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

        {/* Tabs */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-fit items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                tab === 'users'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Users</span>
              <span className="text-[10px] tabular-nums opacity-70">{users.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('feedback')}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                tab === 'feedback'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Feedback</span>
              <span className="text-[10px] tabular-nums opacity-70">{feedbacks.length}</span>
            </button>
          </div>

          {tab === 'users' ? (
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users…"
                className="h-8 w-56 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] pr-3 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>
          ) : (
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

        {/* Users Table */}
        {tab === 'users' && (
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)]">
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5 text-right">Projects</th>
                    <th className="px-4 py-2.5 text-right">Last active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredUsers.map((u) => (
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
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                        {u.projectCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--text-muted)]">
                        {formatDateTime(u.lastSeenAt)}
                      </td>
                    </tr>
                  ))}
                  {!loadingData && filteredUsers.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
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

        {/* Feedback List */}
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
      </main>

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
    </div>
  )
}
