import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Cloud,
  CloudUpload,
  Copy,
  FolderOpen,
  Grid3x3,
  HardDrive,
  LayoutGrid,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Radio,
  Search,
  Share2,
  Sun,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { AppNavTabs } from '@/components/AppNavTabs'
import { DailyLoginButton } from '@/components/DailyLoginModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { MobileHeaderMenu } from '@/components/MobileHeaderMenu'
import { NotificationsBell } from '@/components/NotificationsBell'
import { ProfileModal } from '@/components/ProfileModal'
import { ScrollToTopButton } from '@/components/ScrollToTopButton'
import {
  deleteProjectFromLibrary,
  duplicateProjectInLibrary,
  getRawProjectFromLibrary,
  openProjectFile,
  PROJECT_EXTENSION,
  renameProjectInLibrary,
  restoreRawProjectToLibrary,
  syncAllLocalProjectsToCloud,
  syncLocalProjectToCloud,
  type ProjectFileData,
} from '@/io/projectPersistence'
import {
  getCollabRoom,
  getCollabRoomActiveUserCount,
  getCollabRoomPreviewDataUrl,
  getJoinedCollabRoomIds,
  listActiveSharedCollabRooms,
  removeJoinedCollabRoom,
  type CollabRoomMeta,
} from '@/io/collabSession'
import { getPublicProfilesMap, type PublicProfile } from '@/io/notificationsAndProfiles'
import { useEditorStore } from '@/store/useEditorStore'
import { PAPER_PRESETS, type ProjectSummary, type StudioMode } from '@/types'

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(timestamp).toLocaleDateString()
}

type FilterMode = 'all' | StudioMode | 'local'

interface UndoToastState {
  id: number
  project: ProjectFileData
  name: string
}

function formatLiveDuration(startedAt: number, now: number): string {
  if (!startedAt || !Number.isFinite(startedAt)) return 'Just now'
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000))
  if (secs < 60) return `${secs}s`
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  return remMins > 0 ? `${hrs}h ${String(remMins).padStart(2, '0')}m` : `${hrs}h`
}

interface HomeScreenProps {
  projects: ProjectSummary[]
  loading: boolean
  user: UserProfile | null
  onOpenProject: (id: string) => void
  onCreateNew: () => void
  onRefresh: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onSignOut: () => void
  onNameUpdated: (nextName: string) => void
  onImportedProject: () => void
  onOpenFeedback: () => void
  onGoCommunity: () => void
  onGoMinigames: () => void
  onOpenUserProfile: (uid: string) => void
  onOpenPostFromNotif: (postId: string) => void
  onPublishProject: (project: ProjectSummary) => void
  onOpenTokens?: () => void
}

export function HomeScreen({
  projects,
  loading,
  user,
  onOpenProject,
  onCreateNew,
  onRefresh,
  onBackToLanding,
  onOpenAuth,
  onSignOut,
  onNameUpdated,
  onImportedProject,
  onOpenFeedback,
  onGoCommunity,
  onGoMinigames,
  onOpenUserProfile,
  onOpenPostFromNotif,
  onPublishProject,
  onOpenTokens,
}: HomeScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const toastTimerRef = useRef<number | null>(null)
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [layoutMode, setLayoutMode] = useState<'cards' | 'grid'>(() => {
    try {
      return window.localStorage.getItem('hexel-projects-layout') === 'grid' ? 'grid' : 'cards'
    } catch {
      return 'cards'
    }
  })

  const updateLayoutMode = (next: 'cards' | 'grid') => {
    setLayoutMode(next)
    try {
      window.localStorage.setItem('hexel-projects-layout', next)
    } catch {
      // Ignore storage quota / privacy errors
    }
  }
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null)
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null)
  const [modalEditingName, setModalEditingName] = useState(false)
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileAnchor, setProfileAnchor] = useState<{
    top: number
    bottom: number
    left: number
    right: number
  } | null>(null)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [syncingAll, setSyncingAll] = useState(false)
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  const [sharedRooms, setSharedRooms] = useState<CollabRoomMeta[]>([])
  const [sharedHosts, setSharedHosts] = useState<Record<string, PublicProfile>>({})
  const [sharedPreviews, setSharedPreviews] = useState<Record<string, string>>({})
  const [sharedCounts, setSharedCounts] = useState<Record<string, number>>({})
  const [liveNow, setLiveNow] = useState(() => Date.now())

  useEffect(() => {
    if (sharedRooms.length === 0) return
    const id = window.setInterval(() => setLiveNow(Date.now()), 10_000)
    return () => window.clearInterval(id)
  }, [sharedRooms.length])

  useEffect(() => {
    if (!selectedProject) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalEditingName) {
        setSelectedProject(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedProject, modalEditingName])

  // Keep selectedProject in sync when projects list updates (e.g. after rename/sync)
  useEffect(() => {
    if (!selectedProject) return
    const updated = projects.find((p) => p.id === selectedProject.id)
    if (updated && updated !== selectedProject) {
      setSelectedProject(updated)
    } else if (!updated) {
      setSelectedProject(null)
    }
  }, [projects, selectedProject])

  const isSignedIn = Boolean(user && user.provider === 'google')
  const visibleSharedRooms = useMemo(() => {
    const MAX_SOLO_MS = 10 * 60 * 1000
    return sharedRooms.filter((r) => {
      if (!r.active) return true // Keep ended joined sessions visible as disabled cards
      const count = sharedCounts[r.id] ?? 1
      const elapsed = liveNow - (r.createdAt || liveNow)
      return !(elapsed > MAX_SOLO_MS && count <= 1)
    })
  }, [sharedRooms, sharedCounts, liveNow])

  useEffect(() => {
    if (!isSignedIn || !user?.uid) {
      setSharedRooms([])
      setSharedHosts({})
      setSharedPreviews({})
      setSharedCounts({})
      return
    }
    let cancelled = false
    const joinedIds = getJoinedCollabRoomIds(user.uid)
    void Promise.all([
      listActiveSharedCollabRooms(user.uid),
      Promise.all(joinedIds.map((id) => getCollabRoom(id).catch(() => null))),
    ]).then(async ([activeRooms, joinedRoomDocs]) => {
      if (cancelled) return
      const byId = new Map<string, CollabRoomMeta>()
      for (const r of activeRooms) {
        if (r.ownerUid !== user.uid) byId.set(r.id, r)
      }
      for (const r of joinedRoomDocs) {
        if (r && r.ownerUid !== user.uid && !byId.has(r.id)) {
          byId.set(r.id, r)
        }
      }
      const rooms = Array.from(byId.values()).sort(
        (a, b) => Number(b.active) - Number(a.active) || (b.updatedAt || 0) - (a.updatedAt || 0)
      )
      if (rooms.length === 0) {
        setSharedRooms([])
        return
      }

      const ownerUids = Array.from(new Set(rooms.map((r) => r.ownerUid).filter(Boolean)))
      const [hostsMap, metaEntries] = await Promise.all([
        getPublicProfilesMap(ownerUids).catch(() => ({}) as Record<string, PublicProfile>),
        Promise.all(
          rooms.map(async (r) => {
            const [url, count] = await Promise.all([
              getCollabRoomPreviewDataUrl(r.id),
              r.active ? getCollabRoomActiveUserCount(r.id) : Promise.resolve(0),
            ])
            return [r.id, url, count] as const
          })
        ),
      ])
      if (cancelled) return
      const nextPreviews: Record<string, string> = {}
      const nextCounts: Record<string, number> = {}
      for (const [id, url, count] of metaEntries) {
        if (url) nextPreviews[id] = url
        nextCounts[id] = count
      }
      setSharedHosts(hostsMap)
      setSharedPreviews(nextPreviews)
      setSharedCounts(nextCounts)
      setSharedRooms(rooms)
    })
    return () => {
      cancelled = true
    }
  }, [isSignedIn, user?.uid, projects])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const counts = useMemo(() => {
    const pixel = projects.filter((p) => p.studioMode === 'pixel').length
    const drawing = projects.filter((p) => p.studioMode === 'drawing').length
    const local = isSignedIn ? projects.filter((p) => p.source === 'local').length : 0
    return { all: projects.length, pixel, drawing, local }
  }, [projects, isSignedIn])

  useEffect(() => {
    if (filterMode === 'local' && (!isSignedIn || counts.local === 0)) {
      setFilterMode('all')
    }
  }, [filterMode, isSignedIn, counts.local])

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return projects.filter((project) => {
      if (filterMode === 'local') {
        if (project.source !== 'local') return false
      } else if (filterMode !== 'all' && project.studioMode !== filterMode) {
        return false
      }
      if (q && !project.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [projects, searchQuery, filterMode])

  const handleSyncSingle = async (id: string) => {
    setSyncingId(id)
    try {
      const ok = await syncLocalProjectToCloud(id)
      if (ok) onRefresh()
    } finally {
      setSyncingId(null)
    }
  }

  const handleSyncAll = async () => {
    const localIds = projects.filter((p) => p.source === 'local').map((p) => p.id)
    if (localIds.length === 0) return
    setSyncingAll(true)
    try {
      await syncAllLocalProjectsToCloud(localIds)
      onRefresh()
    } finally {
      setSyncingAll(false)
    }
  }

  const handleDuplicate = async (id: string) => {
    if (duplicatingId === id) return
    setDuplicatingId(id)
    try {
      const created = await duplicateProjectInLibrary(id)
      if (created) onRefresh()
    } finally {
      setDuplicatingId(null)
    }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    try {
      await openProjectFile(file)
      onImportedProject()
    } catch {
      window.alert('Could not open project file. Please choose a valid .spritestudio file.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return
    const target = pendingDelete
    setPendingDelete(null)

    const snapshot = await getRawProjectFromLibrary(target.id).catch(() => null)
    await deleteProjectFromLibrary(target.id)
    onRefresh()

    if (snapshot) {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      const toastId = Date.now()
      setUndoToast({ id: toastId, project: snapshot, name: target.name })
      toastTimerRef.current = window.setTimeout(() => {
        setUndoToast((curr) => (curr?.id === toastId ? null : curr))
        toastTimerRef.current = null
      }, 5000)
    }
  }

  const handleUndoDelete = async () => {
    if (!undoToast) return
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    const toRestore = undoToast.project
    setUndoToast(null)
    await restoreRawProjectToLibrary(toRestore)
    onRefresh()
  }

  const dismissToast = () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setUndoToast(null)
  }

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)]">
        <div className="relative flex h-14 items-center justify-between gap-2 px-3.5 md:px-6">
          {/* Mobile Left: [+] New Project button */}
          <button
            type="button"
            onClick={onCreateNew}
            title="New Project"
            aria-label="New Project"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] md:hidden"
          >
            <Plus className="h-4 w-4" />
          </button>

          {/* Brand: centered on mobile, left on desktop */}
          <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 md:static md:min-w-0 md:translate-x-0 md:gap-2">
            <button
              type="button"
              onClick={onBackToLanding}
              className="flex items-center gap-2 rounded-lg py-1 pr-1.5 text-left transition-opacity hover:opacity-80"
              title="Back to Hexel home"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 128 128"
                fill="none"
                className="h-6 w-6 shrink-0 text-[var(--text-primary)]"
                aria-hidden="true"
              >
                <path
                  d="M64 10L111 37V91L64 118L17 91V37L64 10Z"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinejoin="round"
                />
                <rect x="41" y="38" width="13" height="52" rx="1.5" fill="currentColor" />
                <rect x="74" y="38" width="13" height="52" rx="1.5" fill="currentColor" />
                <rect x="54" y="57.5" width="20" height="13" fill="currentColor" />
                <rect x="61" y="42" width="6" height="6" fill="currentColor" />
              </svg>
              <span className="text-base font-semibold tracking-tight">Hexel</span>
            </button>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="alpha-badge hidden rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1.5 py-0.5 text-[9px] font-normal tracking-widest text-[var(--text-primary)] uppercase leading-none sm:inline-block">
                Alpha
              </span>
              <span className="text-[10px] font-medium tabular-nums text-[var(--text-muted)] leading-none">
                <span className="md:hidden">v</span>1.4.3
              </span>
            </div>
          </div>

          {/* Centered Projects | Community | Minigames tab switcher (desktop) */}
          <div className="hidden md:block 2xl:absolute 2xl:left-1/2 2xl:-translate-x-1/2">
            <AppNavTabs
              active="projects"
              onGoProjects={() => {}}
              onGoCommunity={onGoCommunity}
              onGoMinigames={onGoMinigames}
              variant="desktop"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            {isSignedIn && user && (
              <>
                <DailyLoginButton uid={user.uid} />
                <div className="hidden md:block">
                  <HexTokenBadge uid={user.uid} onClick={onOpenTokens} />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onOpenFeedback}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              title="Send feedback"
              aria-label="Send feedback"
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            {isSignedIn && user && (
              <NotificationsBell
                uid={user.uid}
                onOpenPost={onOpenPostFromNotif}
                onOpenProfile={onOpenUserProfile}
              />
            )}

            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                toggleTheme({
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                })
              }}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              title={theme === 'dark' ? 'Switch to light mode (Alt+P)' : 'Switch to dark mode (Alt+P)'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && user.provider === 'google' ? (
              <button
                type="button"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  setProfileAnchor({
                    top: r.top,
                    bottom: r.bottom,
                    left: r.left,
                    right: r.right,
                  })
                  setProfileOpen((v) => !v)
                }}
                className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] md:inline-flex md:py-1 md:pr-2.5 md:pl-1.5"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                title="Open account menu"
              >
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-28 truncate text-xs font-medium text-[var(--text-primary)] xl:inline">
                  {user.name}
                </span>
                <ChevronDown
                  className={`hidden h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 md:block ${
                    profileOpen ? 'rotate-180 text-[var(--text-primary)]' : ''
                  }`}
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] md:inline-flex"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={onCreateNew}
              className="hidden h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] md:flex md:px-4"
            >
              <Plus className="h-4 w-4" />
              <span>New</span>
            </button>

            <MobileHeaderMenu
              user={user}
              onOpenAuth={onOpenAuth}
              onViewProfile={onOpenUserProfile}
              onOpenFeedback={onOpenFeedback}
              onOpenTokens={onOpenTokens}
              onSignOut={onSignOut}
            />
          </div>
        </div>
      </header>

      {/* Gallery body */}
      <main ref={mainRef} className="flex-1 overflow-y-auto px-3.5 py-5 pb-24 md:px-6 md:py-8 md:pb-12">
        <div className="mx-auto max-w-6xl">
          {isSignedIn && visibleSharedRooms.length > 0 && (
            <section className="mb-6">
              <div className="mb-3 flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#22c55e]" />
                <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  Shared live sessions
                </h2>
                <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                  {visibleSharedRooms.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {visibleSharedRooms.map((room) => {
                  const isDrawing = room.studioMode === 'drawing'
                  const isEnded = !room.active
                  const paperColor =
                    PAPER_PRESETS.find((p) => p.id === room.paperStyle)?.color ?? '#faf6ee'
                  const host = sharedHosts[room.ownerUid]
                  const hostName = host?.name || 'Creator'
                  const previewUrl = sharedPreviews[room.id]
                  return (
                    <div
                      key={room.id}
                      onClick={() => {
                        if (isEnded) return
                        window.location.href = `/editor/collab_${encodeURIComponent(room.id)}?collab=${encodeURIComponent(room.id)}`
                      }}
                      role={isEnded ? undefined : 'button'}
                      tabIndex={isEnded ? undefined : 0}
                      onKeyDown={(e) => {
                        if (!isEnded && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          window.location.href = `/editor/collab_${encodeURIComponent(room.id)}?collab=${encodeURIComponent(room.id)}`
                        }
                      }}
                      className={`group relative flex h-52 sm:h-56 flex-col overflow-hidden rounded-xl border bg-[var(--bg-panel)] text-left transition-colors ${
                        isEnded
                          ? 'cursor-not-allowed border-[var(--border)] opacity-75'
                          : 'cursor-pointer border-[#22c55e]/35 hover:border-[#22c55e]/75'
                      }`}
                    >
                      <div
                        className={`relative flex flex-1 items-center justify-center overflow-hidden p-2.5 sm:p-3 ${
                          isDrawing ? '' : 'checkerboard'
                        }`}
                        style={isDrawing ? { backgroundColor: paperColor } : undefined}
                      >
                        {previewUrl ? (
                          <img
                            src={previewUrl}
                            alt={room.name}
                            className={`max-h-full max-w-full object-contain transition-transform duration-200 ${
                              isEnded ? 'grayscale opacity-70' : 'group-hover:scale-[1.03]'
                            }`}
                            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
                          />
                        ) : (
                          <span
                            className={`text-[11px] font-medium ${
                              isDrawing ? 'text-black/45' : 'text-white/45'
                            }`}
                          >
                            {isEnded
                              ? 'Session ended'
                              : isDrawing
                                ? 'Live canvas'
                                : 'Live sprite'}
                          </span>
                        )}

                        {isEnded && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/55 px-3 text-center backdrop-blur-[1px]">
                            <span className="rounded-lg border border-white/15 bg-black/75 px-2.5 py-1.5 text-[10px] font-medium leading-snug text-white/90">
                              Owner ended the live session
                            </span>
                          </div>
                        )}

                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          {isEnded ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white/65">
                              Ended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#4ade80]">
                              <Radio className="h-2.5 w-2.5" />
                              Live · {formatLiveDuration(room.createdAt, liveNow)}
                            </span>
                          )}
                          <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {isDrawing ? 'Drawing' : 'Pixel Art'}
                          </span>
                        </div>

                        <div className="absolute top-2 right-2">
                          {isEnded ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                if (user?.uid) removeJoinedCollabRoom(user.uid, room.id)
                                setSharedRooms((prev) => prev.filter((r) => r.id !== room.id))
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-md bg-black/75 text-white/75 transition-colors hover:bg-[#ef4444] hover:text-white"
                              title="Remove from list"
                              aria-label="Remove ended session"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white"
                              title={`${sharedCounts[room.id] ?? 1} in session`}
                            >
                              <Users className="h-2.5 w-2.5" />
                              {sharedCounts[room.id] ?? 1}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 border-t border-[var(--border)] px-3 py-2.5">
                        <p className="truncate text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                          {room.name}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {host?.photoURL ? (
                              <img
                                src={host.photoURL}
                                alt={hostName}
                                referrerPolicy="no-referrer"
                                className="h-4 w-4 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] font-bold text-white">
                                {hostName.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                              {hostName}
                            </span>
                          </div>
                          <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">
                            {room.width}×{room.height}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <div className="mb-4 flex flex-col gap-2.5 sm:mb-5 sm:gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
              <div className="flex shrink-0 items-center gap-2">
                <h1 className="whitespace-nowrap text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Recent projects
                </h1>
                <span className="shrink-0 whitespace-nowrap rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                  {projects.length}
                  <span className="hidden sm:inline"> project{projects.length === 1 ? '' : 's'}</span>
                </span>
              </div>

              {isSignedIn ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--text-muted)] sm:text-xs"
                  title="Synced to your Google account"
                >
                  <Cloud className="h-3.5 w-3.5 sm:hidden" />
                  <span className="sm:hidden">Synced</span>
                  <span className="hidden sm:inline">Synced to your Google account</span>
                </span>
              ) : (
                <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
                  Saved automatically in your browser
                </span>
              )}
            </div>

            <div className="relative flex flex-nowrap items-center gap-1.5 sm:gap-2">
              {/* Mobile Search icon button (drops down full-width input below) */}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => {
                    const next = !prev
                    if (next) {
                      window.requestAnimationFrame(() => searchInputRef.current?.focus())
                    }
                    return next
                  })
                }}
                title="Search projects"
                aria-label="Search projects"
                aria-expanded={searchOpen}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors md:hidden ${
                  searchOpen || searchQuery
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {searchOpen ? <X className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
              </button>

              {/* Import button (icon-only on mobile, labeled on md+) */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] md:w-auto md:px-2.5"
                title={`Import ${PROJECT_EXTENSION}`}
                aria-label={`Import ${PROJECT_EXTENSION}`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Import</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={`${PROJECT_EXTENSION},application/json`}
                className="hidden"
                onChange={handleImport}
              />

              {/* Filter pills */}
              <div className="flex min-w-0 flex-1 items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5 md:flex-none">
                {(
                  [
                    { id: 'all' as FilterMode, label: 'All', shortLabel: 'All', count: counts.all },
                    { id: 'pixel' as FilterMode, label: 'Pixel Art', shortLabel: 'Pixel', count: counts.pixel },
                    { id: 'drawing' as FilterMode, label: 'Drawing', shortLabel: 'Draw', count: counts.drawing },
                    ...(isSignedIn && counts.local > 0
                      ? [{ id: 'local' as FilterMode, label: 'Local', shortLabel: 'Local', count: counts.local }]
                      : []),
                  ]
                ).map((item) => {
                  const active = filterMode === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterMode(item.id)}
                      className={`flex h-7 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[10px] font-medium transition-colors md:flex-none md:gap-1.5 md:px-2.5 md:text-xs ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="md:hidden">{item.shortLabel}</span>
                      <span className="hidden md:inline">{item.label}</span>
                      <span className="text-[9px] tabular-nums opacity-70 md:text-[10px]">{item.count}</span>
                    </button>
                  )
                })}
              </div>

              {/* Desktop inline Search input */}
              <div className="relative hidden items-center md:flex">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search projects…"
                  className="h-8 w-52 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] pr-7 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  aria-label="Search projects"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Clear search"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Display mode toggle: Cards vs seamless stitched Grid */}
              <div
                className="flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5"
                role="group"
                aria-label="Projects layout"
              >
                <button
                  type="button"
                  onClick={() => updateLayoutMode('cards')}
                  title="Card view"
                  aria-label="Card view"
                  aria-pressed={layoutMode === 'cards'}
                  className={`flex h-6.5 w-6.5 items-center justify-center rounded-md transition-colors ${
                    layoutMode === 'cards'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateLayoutMode('grid')}
                  title="Seamless grid view"
                  aria-label="Seamless grid view"
                  aria-pressed={layoutMode === 'grid'}
                  className={`flex h-6.5 w-6.5 items-center justify-center rounded-md transition-colors ${
                    layoutMode === 'grid'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Grid3x3 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Mobile floating search dropdown over content */}
              {searchOpen && (
                <div className="animate-modal-pop-in absolute top-full right-0 left-0 z-40 mt-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-2xl md:hidden">
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setSearchOpen(false)
                        }
                      }}
                      placeholder="Search projects…"
                      className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] pr-8 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      aria-label="Search projects"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setSearchOpen(false)
                      }}
                      aria-label="Close search"
                      className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {isSignedIn && counts.local > 0 && !loading && (
            <div className="mb-5 flex flex-col gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  <HardDrive className="h-3.5 w-3.5" />
                </span>
                <span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {counts.local} local project{counts.local === 1 ? '' : 's'}
                  </span>{' '}
                  found on this browser. Save {counts.local === 1 ? 'it' : 'them'} to your account to keep {counts.local === 1 ? 'it' : 'them'} synced across devices.
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {filterMode !== 'local' && (
                  <button
                    type="button"
                    onClick={() => setFilterMode('local')}
                    className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    Filter local
                  </button>
                )}
                <button
                  type="button"
                  disabled={syncingAll}
                  onClick={() => void handleSyncAll()}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>{syncingAll ? 'Saving…' : 'Save all to account'}</span>
                </button>
              </div>
            </div>
          )}

          {loading ? (
            layoutMode === 'grid' ? (
              <div className="grid grid-cols-3 gap-0.5 overflow-hidden bg-[var(--bg-app)] sm:grid-cols-5 lg:grid-cols-6">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-square w-full animate-pulse bg-[var(--bg-surface)]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-52 sm:h-56 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]"
                  />
                ))}
              </div>
            )
          ) : layoutMode === 'grid' ? (
            <div className="grid grid-cols-3 gap-0.5 overflow-hidden bg-[var(--bg-app)] sm:grid-cols-5 lg:grid-cols-6">
              {/* Create new square tile */}
              <button
                type="button"
                onClick={onCreateNew}
                style={{ animationDelay: '20ms' }}
                className="animate-card-stagger-in group flex aspect-square flex-col items-center justify-center gap-1 bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent)]/12 hover:text-[var(--text-primary)]"
                title="Create new project"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-surface)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-white">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-semibold">New</span>
              </button>

              {filteredProjects.map((project, index) => {
                const isArtboard =
                  project.studioMode === 'drawing' || project.studioMode === 'vector'
                const showSolidBg = isArtboard && project.paperStyle !== 'transparent'
                const paperColor =
                  PAPER_PRESETS.find((p) => p.id === project.paperStyle)?.color ?? '#faf6ee'

                return (
                  <article
                    key={project.id}
                    onClick={() => {
                      setModalEditingName(false)
                      setSelectedProject(project)
                    }}
                    style={{ animationDelay: `${Math.min((index + 1) * 18, 260)}ms` }}
                    className={`animate-card-stagger-in group relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden p-1.5 ${
                      showSolidBg ? '' : 'checkerboard'
                    }`}
                    title={project.name}
                  >
                    {showSolidBg && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0"
                        style={{ backgroundColor: paperColor }}
                      />
                    )}
                    {project.thumbnail ? (
                      <img
                        src={project.thumbnail}
                        alt={project.name}
                        className="relative max-h-full max-w-full object-contain"
                        style={{ imageRendering: isArtboard ? 'auto' : 'pixelated' }}
                      />
                    ) : (
                      <span className="relative text-[10px] text-[var(--text-muted)]">Empty</span>
                    )}

                    {/* Always-visible tag */}
                    <div className="pointer-events-none absolute top-1 left-1 flex items-center gap-0.5 sm:top-1.5 sm:left-1.5">
                      <span className="rounded bg-black/70 px-1 py-0.5 text-[8px] font-semibold leading-none text-white sm:px-1.5 sm:text-[9px]">
                        {project.studioMode === 'drawing'
                          ? 'Drawing'
                          : project.studioMode === 'vector'
                            ? 'Vector'
                            : 'Pixel'}
                      </span>
                      {isSignedIn && project.source === 'local' && (
                        <span className="rounded border border-white/20 bg-black/70 px-1 py-0.5 text-[7px] font-medium leading-none text-white/90 sm:text-[8px]">
                          Local
                        </span>
                      )}
                    </div>

                    {/* Hover title overlay */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-1.5 pt-5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <div className="truncate text-[10px] font-semibold leading-tight text-white">
                        {project.name}
                      </div>
                    </div>
                  </article>
                )
              })}

              {filteredProjects.length === 0 && projects.length > 0 && (
                <div className="col-span-full flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] py-12 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No matching projects
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setFilterMode('all')
                    }}
                    className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {/* Create new card */}
              <button
                type="button"
                onClick={onCreateNew}
                style={{ animationDelay: '40ms' }}
                className="animate-card-stagger-in group flex h-52 sm:h-56 flex-col items-center justify-center gap-2 sm:gap-2.5 rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/50 p-3 sm:p-4 text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)]/8 hover:text-[var(--text-primary)]"
              >
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-[var(--bg-surface)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-white">
                  <Plus className="h-5 w-5" />
                </div>
                <div className="text-sm font-semibold">Create new</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Pixel Art or Drawing
                </div>
              </button>

              {filteredProjects.map((project, index) => {
                const isArtboard =
                  project.studioMode === 'drawing' || project.studioMode === 'vector'
                const showSolidBg = isArtboard && project.paperStyle !== 'transparent'
                const modeLabel =
                  project.studioMode === 'drawing'
                    ? 'Drawing'
                    : project.studioMode === 'vector'
                      ? 'Vector'
                      : 'Pixel Art'
                const paperColor =
                  PAPER_PRESETS.find((p) => p.id === project.paperStyle)?.color ?? '#faf6ee'

                return (
                  <div
                    key={project.id}
                    onClick={() => {
                      setModalEditingName(false)
                      setSelectedProject(project)
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      setEditingId(project.id)
                    }}
                    style={{ animationDelay: `${Math.min((index + 1) * 45 + 40, 400)}ms` }}
                    className="animate-card-stagger-in group flex h-52 sm:h-56 cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] transition-colors hover:border-[var(--accent)]/70"
                  >
                    <div
                      className={`relative flex flex-1 items-center justify-center overflow-hidden p-2.5 sm:p-3 ${
                        showSolidBg ? '' : 'checkerboard'
                      }`}
                      style={showSolidBg ? { backgroundColor: paperColor } : undefined}
                    >
                      {project.thumbnail ? (
                        <img
                          src={project.thumbnail}
                          alt={project.name}
                          className="max-h-full max-w-full object-contain"
                          style={{ imageRendering: isArtboard ? 'auto' : 'pixelated' }}
                        />
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">Empty</span>
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {modeLabel}
                        </span>
                        {isSignedIn && project.source === 'local' && (
                          <span
                            className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white/90"
                            title="Only saved in this browser"
                          >
                            <HardDrive className="h-2.5 w-2.5" />
                            Local
                          </span>
                        )}
                      </div>

                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {isSignedIn && project.thumbnail && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onPublishProject(project)
                            }}
                            className="flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 hover:bg-[var(--accent)] hover:text-white"
                            title={`Publish ${project.name} to Community`}
                            aria-label={`Publish ${project.name} to Community`}
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isSignedIn && project.source === 'local' && (
                          <button
                            type="button"
                            disabled={syncingId === project.id || syncingAll}
                            onClick={(e) => {
                              e.stopPropagation()
                              void handleSyncSingle(project.id)
                            }}
                            className="flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 hover:bg-[var(--accent)] hover:text-white disabled:opacity-50"
                            title={`Save ${project.name} to account`}
                            aria-label={`Save ${project.name} to account`}
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={duplicatingId === project.id}
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleDuplicate(project.id)
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 hover:bg-[var(--accent)] hover:text-white disabled:opacity-50"
                          title={`Make a copy of ${project.name}`}
                          aria-label={`Make a copy of ${project.name}`}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setEditingId(project.id)
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 hover:bg-[var(--accent)] hover:text-white"
                          title={`Rename ${project.name}`}
                          aria-label={`Rename ${project.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setPendingDelete(project)
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 hover:bg-[#ef4444] hover:text-white"
                          title={`Delete ${project.name}`}
                          aria-label={`Delete ${project.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-[var(--border)] px-3 py-2.5">
                      {editingId === project.id ? (
                        <input
                          autoFocus
                          type="text"
                          defaultValue={project.name}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={async (e) => {
                            const next = e.target.value.trim() || project.name
                            setEditingId(null)
                            if (next !== project.name) {
                              await renameProjectInLibrary(project.id, next)
                              onRefresh()
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              ;(e.target as HTMLInputElement).blur()
                            } else if (e.key === 'Escape') {
                              setEditingId(null)
                            }
                          }}
                          className="h-6 w-full rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-1.5 text-xs font-medium text-[var(--text-primary)] outline-none"
                        />
                      ) : (
                        <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {project.name}
                        </div>
                      )}
                      <div className="mt-0.5 flex items-center justify-between text-[11px] tabular-nums text-[var(--text-muted)]">
                        <span>
                          {project.width}×{project.height} · {project.frameCount}f
                        </span>
                        <span>{formatRelativeTime(project.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                )
              })}

              {filteredProjects.length === 0 && projects.length > 0 && (
                <div className="col-span-full flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] py-12 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No matching projects
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Try another search term or switch the filter back to All.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setFilterMode('all')
                    }}
                    className="mt-3 h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <ProfileModal
        open={profileOpen}
        user={user}
        projects={projects}
        anchorRect={profileAnchor}
        onClose={() => setProfileOpen(false)}
        onSignOut={onSignOut}
        onNameUpdated={onNameUpdated}
        onViewPublicProfile={onOpenUserProfile}
      />

      <ScrollToTopButton scrollRef={mainRef} />

      {/* Mobile bottom tab bar */}
      <AppNavTabs
        active="projects"
        onGoProjects={() => {}}
        onGoCommunity={onGoCommunity}
        onGoMinigames={onGoMinigames}
        onGoProfile={() => (user && user.provider === 'google' ? onOpenUserProfile(user.uid) : onOpenAuth())}
        variant="mobile"
      />

      {/* Smooth project preview & actions modal before opening /editor/ */}
      {selectedProject && (() => {
        const isArtboard =
          selectedProject.studioMode === 'drawing' || selectedProject.studioMode === 'vector'
        const showSolidBg = isArtboard && selectedProject.paperStyle !== 'transparent'
        const modeLabel =
          selectedProject.studioMode === 'drawing'
            ? 'Drawing'
            : selectedProject.studioMode === 'vector'
              ? 'Vector'
              : 'Pixel Art'
        const paperColor =
          PAPER_PRESETS.find((p) => p.id === selectedProject.paperStyle)?.color ?? '#faf6ee'

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm transition-opacity duration-200"
            onClick={() => {
              setModalEditingName(false)
              setSelectedProject(null)
            }}
            role="dialog"
            aria-modal="true"
            aria-label={selectedProject.name}
          >
            <div
              className="animate-modal-pop-in w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Preview */}
              <div
                className={`relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden p-5 ${
                  showSolidBg ? '' : 'checkerboard'
                }`}
                style={showSolidBg ? { backgroundColor: paperColor } : undefined}
              >
                {selectedProject.thumbnail ? (
                  <img
                    src={selectedProject.thumbnail}
                    alt={selectedProject.name}
                    className="max-h-full max-w-full object-contain drop-shadow-sm"
                    style={{ imageRendering: isArtboard ? 'auto' : 'pixelated' }}
                  />
                ) : (
                  <span className="text-sm text-[var(--text-muted)]">Empty canvas</span>
                )}

                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {modeLabel}
                  </span>
                  {isSignedIn && selectedProject.source === 'local' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white/90">
                      <HardDrive className="h-3 w-3" />
                      Local
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModalEditingName(false)
                    setSelectedProject(null)
                  }}
                  className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white/90 transition-colors hover:bg-black/80 hover:text-white"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Info + actions */}
              <div className="border-t border-[var(--border)] p-4 sm:p-5">
                {modalEditingName ? (
                  <input
                    autoFocus
                    type="text"
                    defaultValue={selectedProject.name}
                    onBlur={async (e) => {
                      const next = e.target.value.trim() || selectedProject.name
                      setModalEditingName(false)
                      if (next !== selectedProject.name) {
                        await renameProjectInLibrary(selectedProject.id, next)
                        setSelectedProject((prev) =>
                          prev && prev.id === selectedProject.id ? { ...prev, name: next } : prev
                        )
                        onRefresh()
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        ;(e.target as HTMLInputElement).blur()
                      } else if (e.key === 'Escape') {
                        e.stopPropagation()
                        setModalEditingName(false)
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 text-base font-semibold text-[var(--text-primary)] outline-none"
                  />
                ) : (
                  <h2 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                    {selectedProject.name}
                  </h2>
                )}

                <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                  {selectedProject.width}×{selectedProject.height} · {selectedProject.frameCount}{' '}
                  {selectedProject.frameCount === 1 ? 'frame' : 'frames'} · Updated{' '}
                  {formatRelativeTime(selectedProject.updatedAt)}
                </p>

                {/* Quick actions row */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalEditingName(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>

                  {isSignedIn && selectedProject.thumbnail && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedProject
                        setSelectedProject(null)
                        onPublishProject(target)
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Publish</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={duplicatingId === selectedProject.id}
                    onClick={async () => {
                      await handleDuplicate(selectedProject.id)
                      setSelectedProject(null)
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>

                  {isSignedIn && selectedProject.source === 'local' && (
                    <button
                      type="button"
                      disabled={syncingId === selectedProject.id || syncingAll}
                      onClick={() => void handleSyncSingle(selectedProject.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>Sync</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedProject
                      setSelectedProject(null)
                      setPendingDelete(target)
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 text-xs font-medium text-[#ef4444] transition-colors hover:bg-[#ef4444]/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                {/* Primary Open action */}
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedProject.id
                    setSelectedProject(null)
                    onOpenProject(id)
                  }}
                  className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.99]"
                >
                  <span>Open</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Styled delete confirmation modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Delete project?
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    &ldquo;{pendingDelete.name}&rdquo;
                  </span>{' '}
                  will be removed from your gallery. You can undo right after deleting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Cancel delete"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#ef4444] px-4 text-xs font-semibold text-white hover:bg-[#dc2626]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo delete toast with countdown fuse */}
      {undoToast && (
        <div
          key={undoToast.id}
          role="status"
          className="fixed bottom-5 left-1/2 z-50 w-[min(92vw,360px)] -translate-x-1/2 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="truncate text-xs text-[var(--text-primary)]">
              Deleted <span className="font-semibold">&ldquo;{undoToast.name}&rdquo;</span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleUndoDelete()}
                className="flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={dismissToast}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {/* Countdown fuse bar */}
          <div className="h-1 w-full bg-[var(--bg-surface)]">
            <div className="animate-fuse h-full w-full bg-[var(--accent)]" />
          </div>
        </div>
      )}
    </div>
  )
}
