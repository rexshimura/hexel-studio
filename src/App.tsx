import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { ImagePlus, Loader2 } from 'lucide-react'
import { AuthModal, type UserProfile } from '@/components/AuthModal'
import { AlphaNoticeToast } from '@/components/AlphaNoticeToast'
import { syncUserProjectCount, upsertUserProfile } from '@/io/adminAndFeedback'
import { touchPublicPresence, upsertPublicProfile } from '@/io/notificationsAndProfiles'
import { auth } from '@/lib/firebase'
import { navigateTo, parseRoute } from '@/router'
import { LandingPage } from '@/components/LandingPage'
import { getCollabRoomIdFromUrl } from '@/io/collabSession'
import { importImageToNewLayer, importPastedImageAsLayer } from '@/io/importImage'
import {
  deleteProjectFromLibrary,
  listProjectsFromLibrary,
  loadProjectFromLibrary,
  openProjectFile,
  PROJECT_EXTENSION,
  saveCurrentProjectToLibrary,
  saveProject,
  saveProjectAs,
  serializeProject,
} from '@/io/projectPersistence'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'
import type { ProjectSummary } from '@/types'

const CollabManager = lazy(() =>
  import('@/components/CollabManager').then((m) => ({ default: m.CollabManager }))
)
const CollabModal = lazy(() =>
  import('@/components/CollabModal').then((m) => ({ default: m.CollabModal }))
)
const AdminPage = lazy(() =>
  import('@/components/AdminPage').then((m) => ({ default: m.AdminPage }))
)
const HomeScreen = lazy(() =>
  import('@/components/HomeScreen').then((m) => ({ default: m.HomeScreen }))
)
const CommunityGallery = lazy(() =>
  import('@/components/CommunityGallery').then((m) => ({ default: m.CommunityGallery }))
)
const MinigamesPage = lazy(() =>
  import('@/components/MinigamesPage').then((m) => ({ default: m.MinigamesPage }))
)
const PublishModal = lazy(() =>
  import('@/components/PublishModal').then((m) => ({ default: m.PublishModal }))
)
const NotFoundPage = lazy(() =>
  import('@/components/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
)
const TokensPage = lazy(() =>
  import('@/components/TokensPage').then((m) => ({ default: m.TokensPage }))
)
const UserProfilePage = lazy(() =>
  import('@/components/UserProfilePage').then((m) => ({ default: m.UserProfilePage }))
)
const TopBar = lazy(() =>
  import('@/components/TopBar').then((m) => ({ default: m.TopBar }))
)
const LeftToolbar = lazy(() =>
  import('@/components/LeftToolbar').then((m) => ({ default: m.LeftToolbar }))
)
const RightPanel = lazy(() =>
  import('@/components/RightPanel').then((m) => ({ default: m.RightPanel }))
)
const LayersPanel = lazy(() =>
  import('@/components/LayersPanel').then((m) => ({ default: m.LayersPanel }))
)
const Viewport = lazy(() =>
  import('@/components/Viewport').then((m) => ({ default: m.Viewport }))
)
const Timeline = lazy(() =>
  import('@/components/Timeline').then((m) => ({ default: m.Timeline }))
)
const MobileEditorDock = lazy(() =>
  import('@/components/MobileEditorDock').then((m) => ({ default: m.MobileEditorDock }))
)
const ExportModal = lazy(() =>
  import('@/components/ExportModal').then((m) => ({ default: m.ExportModal }))
)
const VectorLeftToolbar = lazy(() =>
  import('@/components/vector/VectorLeftToolbar').then((m) => ({ default: m.VectorLeftToolbar }))
)
const VectorRightPanel = lazy(() =>
  import('@/components/vector/VectorRightPanel').then((m) => ({ default: m.VectorRightPanel }))
)
const VectorLayersPanel = lazy(() =>
  import('@/components/vector/VectorLayersPanel').then((m) => ({ default: m.VectorLayersPanel }))
)
const VectorViewport = lazy(() =>
  import('@/components/vector/VectorViewport').then((m) => ({ default: m.VectorViewport }))
)
const VectorExportModal = lazy(() =>
  import('@/components/vector/VectorExportModal').then((m) => ({ default: m.VectorExportModal }))
)
const NewCanvasModal = lazy(() =>
  import('@/components/NewCanvasModal').then((m) => ({ default: m.NewCanvasModal }))
)
const CanvasSettingsModal = lazy(() =>
  import('@/components/CanvasSettingsModal').then((m) => ({ default: m.CanvasSettingsModal }))
)
const ShortcutsModal = lazy(() =>
  import('@/components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
)
const ProfileModal = lazy(() =>
  import('@/components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
)
const FeedbackModal = lazy(() =>
  import('@/components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
)
const ChatDock = lazy(() =>
  import('@/components/ChatDock').then((m) => ({ default: m.ChatDock }))
)

function RouteFallback() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-app)] text-[var(--text-muted)]">
      <div className="flex items-center gap-2 text-xs font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
        <span>Loading Hexel…</span>
      </div>
    </div>
  )
}

export default function App() {
  const panelSide = useEditorStore((s) => s.panelSide)
  const studioMode = useEditorStore((s) => s.studioMode)
  const storeProjectId = useEditorStore((s) => s.projectId)
  const initialRoute = parseRoute()
  const [view, setView] = useState<
    'landing' | 'home' | 'community' | 'minigames' | 'tokens' | 'profile' | 'editor' | 'admin' | 'notfound'
  >(() =>
    initialRoute.name === 'projects'
      ? 'home'
      : initialRoute.name === 'community'
        ? 'community'
        : initialRoute.name === 'minigames'
          ? 'minigames'
          : initialRoute.name === 'tokens'
          ? 'tokens'
          : initialRoute.name === 'profile'
          ? 'profile'
          : initialRoute.name === 'editor'
            ? 'editor'
            : initialRoute.name === 'admin'
              ? 'admin'
              : initialRoute.name === 'notfound'
                ? 'notfound'
                : 'landing'
  )
  const [profileUid, setProfileUid] = useState<string>(
    initialRoute.name === 'profile' ? initialRoute.uid : ''
  )
  const [pendingOpenPostId, setPendingOpenPostId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('post')
    } catch {
      return null
    }
  })
  const [notFoundPath, setNotFoundPath] = useState<string>(
    initialRoute.name === 'notfound' ? initialRoute.path : ''
  )
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [accessDeniedProject, setAccessDeniedProject] = useState(false)
  const [authReady, setAuthReady] = useState(!auth)
  const [draggingFile, setDraggingFile] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [canvasSettingsOpen, setCanvasSettingsOpen] = useState(false)
  const [editorProfileOpen, setEditorProfileOpen] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deletingProject, setDeletingProject] = useState(false)
  const [savedToast, setSavedToast] = useState<string | null>(null)
  const savedToastTimerRef = useRef<number | null>(null)
  const [profileMenuAnchor, setProfileMenuAnchor] = useState<{
    top: number
    bottom: number
    left: number
    right: number
  } | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [publishTarget, setPublishTarget] = useState<ProjectSummary | null>(null)
  const [pasteNotice, setPasteNotice] = useState(false)
  const [authModal, setAuthModal] = useState<{
    open: boolean
    mode: 'signin' | 'signup'
    reason?: string | null
    afterAuth?: 'export' | 'projects'
  }>({
    open: false,
    mode: 'signin',
    reason: null,
  })
  const [user, setUser] = useState<UserProfile | null>(null)

  const requestExport = useCallback(() => {
    if (user && user.provider === 'google') {
      useEditorStore.getState().setExportOpen(true)
      return
    }
    setAuthModal({
      open: true,
      mode: 'signin',
      reason:
        'Create a free account or sign in with Google to export your GIFs, sprite sheets, and PNGs.',
      afterAuth: 'export',
    })
  }, [user])

  const refreshProjects = useCallback(async () => {
    try {
      const list = await listProjectsFromLibrary()
      setProjects(list)
      if (auth?.currentUser) {
        const cloudCount = list.filter((p) => p.source === 'cloud').length
        void syncUserProjectCount(cloudCount)
      }
    } catch {
      setProjects([])
    } finally {
      setLoadingProjects(false)
    }
  }, [])

  const goLanding = useCallback((replace = false) => {
    setAccessDeniedProject(false)
    navigateTo({ name: 'landing' }, replace)
    setView('landing')
  }, [])

  const [showAlphaNotice, setShowAlphaNotice] = useState(false)

  const goProjects = useCallback((replace = false) => {
    setAccessDeniedProject(false)
    navigateTo({ name: 'projects' }, replace)
    setView((prev) => {
      if (prev === 'landing') setShowAlphaNotice(true)
      return 'home'
    })
  }, [])

  const goCommunity = useCallback((replace = false) => {
    setAccessDeniedProject(false)
    navigateTo({ name: 'community' }, replace)
    setView((prev) => {
      if (prev === 'landing') setShowAlphaNotice(true)
      return 'community'
    })
  }, [])

  const goMinigames = useCallback((replace = false) => {
    setAccessDeniedProject(false)
    navigateTo({ name: 'minigames' }, replace)
    setView('minigames')
  }, [])

  const goTokens = useCallback((replace = false) => {
    navigateTo({ name: 'tokens' }, replace)
    setView('tokens')
  }, [])

  const goUserProfile = useCallback((uid: string, replace = false) => {
    setAccessDeniedProject(false)
    setProfileUid(uid)
    navigateTo({ name: 'profile', uid }, replace)
    setView('profile')
  }, [])

  const handleOpenPostFromNotif = useCallback(
    (postId: string) => {
      setPendingOpenPostId(postId)
      goCommunity()
    },
    [goCommunity]
  )

  const goEditor = useCallback((projectId: string, replace = false) => {
    setAccessDeniedProject(false)
    navigateTo({ name: 'editor', projectId }, replace)
    setView('editor')
  }, [])

  // Load saved project library on startup and sync on Firebase auth changes
  useEffect(() => {
    if (!auth) {
      setAuthReady(true)
      void refreshProjects()
      return
    }
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const profile: UserProfile = {
          uid: fbUser.uid,
          name: fbUser.displayName || fbUser.email || 'Creator',
          email: fbUser.email || '',
          photoURL: fbUser.photoURL,
          provider: 'google',
        }
        setUser(profile)
        void upsertUserProfile({
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          photoURL: profile.photoURL,
        })
        void upsertPublicProfile({
          uid: profile.uid,
          name: profile.name,
          photoURL: profile.photoURL,
        })
      } else {
        setUser(null)
      }
      setAuthReady(true)
      void refreshProjects()
    })
    return () => unsub()
  }, [refreshProjects])

  // Broadcast lightweight online presence to publicProfiles while tab is active
  useEffect(() => {
    const uid = user && user.provider === 'google' ? user.uid : ''
    if (!uid) return
    void touchPublicPresence(uid)
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void touchPublicPresence(uid)
      }
    }, 60_000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void touchPublicPresence(uid)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [user?.uid, user?.provider])

  // Sync URL → view on initial load (once auth resolves) and browser Back/Forward
  useEffect(() => {
    if (!authReady) return
    const syncFromUrl = async () => {
      const route = parseRoute()
      if (route.name === 'landing') {
        setAccessDeniedProject(false)
        setView('landing')
        return
      }
      if (route.name === 'projects') {
        setAccessDeniedProject(false)
        setView('home')
        return
      }
      if (route.name === 'community') {
        setAccessDeniedProject(false)
        setView('community')
        return
      }
      if (route.name === 'minigames') {
        setAccessDeniedProject(false)
        setView('minigames')
        return
      }
      if (route.name === 'tokens') {
        setView('tokens')
        return
      }
      if (route.name === 'profile') {
        setAccessDeniedProject(false)
        setProfileUid(route.uid)
        setView('profile')
        return
      }
      if (route.name === 'admin') {
        setAccessDeniedProject(false)
        setView('admin')
        return
      }
      if (route.name === 'notfound') {
        setAccessDeniedProject(false)
        setNotFoundPath(route.path)
        setView('notfound')
        return
      }
      const collabId = getCollabRoomIdFromUrl()
      const ok = await loadProjectFromLibrary(route.projectId).catch(() => false)
      if (ok || collabId) {
        setAccessDeniedProject(false)
        setView('editor')
      } else {
        setAccessDeniedProject(true)
        setView('editor')
      }
    }

    if (parseRoute().name === 'editor') {
      void syncFromUrl()
    }

    const onPopState = () => {
      void syncFromUrl()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [authReady])

  // Self-heal if the editor store ever resets (e.g. Vite HMR reload of useEditorStore / spriteEngine)
  // while the URL is still pointing at a saved /editor/:projectId project.
  useEffect(() => {
    if (!authReady || view !== 'editor' || accessDeniedProject) return
    const route = parseRoute()
    if (route.name !== 'editor' || !route.projectId) return
    if (storeProjectId === route.projectId || storeProjectId.startsWith('collab_')) return
    let cancelled = false
    void loadProjectFromLibrary(route.projectId)
      .then((ok) => {
        if (!cancelled && !ok && !getCollabRoomIdFromUrl()) {
          setAccessDeniedProject(true)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [authReady, view, storeProjectId, accessDeniedProject])

  const handleNameUpdated = useCallback((nextName: string) => {
    setUser((prev) => {
      if (!prev) return prev
      const updated = { ...prev, name: nextName }
      if (prev.provider === 'google' && auth?.currentUser) {
        void upsertUserProfile({
          uid: prev.uid,
          name: nextName,
          email: prev.email,
          photoURL: prev.photoURL,
        })
        void upsertPublicProfile({
          uid: prev.uid,
          name: nextName,
          photoURL: prev.photoURL,
        })
      }
      return updated
    })
  }, [])

  const handleSignOut = async () => {
    if (auth) {
      await signOut(auth).catch(() => {})
    }
    setUser(null)
    if (view === 'editor') {
      goProjects(true)
    }
    void refreshProjects()
  }

  // Paste copied image directly as a new (pixelized in Pixel Art mode) layer
  useEffect(() => {
    if (view !== 'editor') return
    const onPaste = async (e: ClipboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return
      }
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (!file) continue
          e.preventDefault()
          await importPastedImageAsLayer(file)
          setPasteNotice(true)
          window.setTimeout(() => setPasteNotice(false), 2000)
          break
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [view, requestExport])

  // Auto-save active project while editing (debounced)
  useEffect(() => {
    if (view !== 'editor') return
    let saveTimer: number | null = null

    const unsubscribe = useEditorStore.subscribe((state, prev) => {
      const changed =
        state.renderTick !== prev.renderTick ||
        state.frames !== prev.frames ||
        state.width !== prev.width ||
        state.height !== prev.height ||
        state.fps !== prev.fps ||
        state.palette !== prev.palette ||
        state.activeFrameId !== prev.activeFrameId ||
        state.activeLayerId !== prev.activeLayerId ||
        state.projectName !== prev.projectName ||
        state.paperStyle !== prev.paperStyle

      if (!changed) return

      if (saveTimer !== null) window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => {
        void saveCurrentProjectToLibrary().catch(() => {})
      }, 450)
    })

    return () => {
      unsubscribe()
      if (saveTimer !== null) window.clearTimeout(saveTimer)
    }
  }, [view, requestExport])

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return
      }

      const store = useEditorStore.getState()
      const mod = e.ctrlKey || e.metaKey

      // Theme toggle works on both Home and Editor
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        store.toggleTheme()
        return
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
        return
      }

      if (view !== 'editor') return

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        store.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        store.duplicateFrame(store.activeFrameId)
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (e.shiftKey) void saveProjectAs()
        else void saveProject()
        return
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        requestExport()
        return
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault()
        store.groupSelectedLayers()
        return
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        store.stepFrame(-1)
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        store.stepFrame(1)
        return
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
        store.deleteFrame(store.activeFrameId)
        return
      }

      // Drawing mode hotkeys: 1-6 pens, W+1..W+6 wiggle pens, B/E/J/X utilities, M/S, Alt+I/O/R/C
      if (store.studioMode === 'drawing') {
        const key = e.key.toLowerCase()
        if (e.altKey) {
          if (key === 'i') {
            e.preventDefault()
            store.flipActiveLayer('horizontal')
            return
          }
          if (key === 'o') {
            e.preventDefault()
            store.flipActiveLayer('vertical')
            return
          }
          if (key === 'r') {
            e.preventDefault()
            store.removeActiveLayerBg()
            return
          }
          if (key === 'c') {
            e.preventDefault()
            if (window.confirm('Clear everything on the selected frame canvas?')) {
              store.clearActiveLayer()
            }
            return
          }
        }

        if (key === 'w') {
          ;(window as unknown as { __hexelWHold?: boolean }).__hexelWHold = true
          return
        }

        const wHeld = Boolean((window as unknown as { __hexelWHold?: boolean }).__hexelWHold)
        if (wHeld && ['1', '2', '3', '4', '5', '6'].includes(key)) {
          e.preventDefault()
          const wiggleMap: Record<string, typeof store.penType> = {
            '1': 'wiggle-solid',
            '2': 'wiggle-ink',
            '3': 'wiggle-paintbrush',
            '4': 'wiggle-highlighter',
            '5': 'wiggle-graphite',
            '6': 'wiggle-crayon',
          }
          store.setPenType(wiggleMap[key])
          store.setTool('pencil')
          return
        }

        switch (key) {
          case '1':
            store.setPenType('ballpoint')
            store.setTool('pencil')
            return
          case '2':
            store.setPenType('brushpen')
            store.setTool('pencil')
            return
          case '3':
            store.setPenType('paintbrush')
            store.setTool('pencil')
            return
          case '4':
            store.setPenType('highlighter')
            store.setTool('pencil')
            return
          case '5':
            store.setPenType('pencil')
            store.setTool('pencil')
            return
          case '6':
            store.setPenType('crayon')
            store.setTool('pencil')
            return
          case '7':
            store.setPenType('pushmarker')
            store.setTool('pencil')
            return
          case '8':
            store.setPenType('spraycan')
            store.setTool('pencil')
            return
          case 'b':
            store.setTool('bucket')
            return
          case 'e':
            if (!e.repeat) {
              ;(window as unknown as { __hexelEHold?: boolean }).__hexelEHold = true
              store.setTool('eyedropper')
            }
            return
          case 'j':
            store.setTool('smudge')
            return
          case 'x':
            store.setTool('eraser')
            return
          case 'm':
            store.setTool('move')
            return
          case 's':
            store.setTool('select')
            return
          case 'i':
            store.setZoom(store.zoom * 1.25)
            return
          case 'o':
            store.setZoom(store.zoom / 1.25)
            return
        }
      }

      // Pixel Art mode hotkeys 1–9
      switch (e.key.toLowerCase()) {
        case '1':
        case 'b':
          store.setTool('pencil')
          break
        case '2':
        case 'e':
          store.setTool('eraser')
          break
        case '3':
          store.setTool('bucket')
          break
        case '4':
        case 'i':
          store.setTool('eyedropper')
          break
        case '5':
        case 'l':
          store.setTool('line')
          break
        case '6':
        case 'r':
          store.setTool('rect')
          break
        case '7':
        case 'o':
          store.setTool('ellipse')
          break
        case '8':
        case 'v':
          store.setTool('move')
          break
        case '9':
        case 's':
          store.setTool('select')
          break
        case 'g':
          if (store.studioMode === 'pixel') store.setShowGrid(!store.showGrid)
          break
        case 'z':
          store.setOnionSkin(!store.onionSkin)
          break
        case '[':
          store.setBrushSize(store.brushSize - 1)
          break
        case ']':
          store.setBrushSize(store.brushSize + 1)
          break
        case 'enter':
          if (!store.exportOpen && !store.newCanvasOpen && store.frames.length > 1) {
            store.setIsPlaying(!store.isPlaying)
          }
          break
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (k === 'w') {
        ;(window as unknown as { __hexelWHold?: boolean }).__hexelWHold = false
      }
      if (k === 'e') {
        const w = window as unknown as { __hexelEHold?: boolean }
        if (w.__hexelEHold) {
          w.__hexelEHold = false
          const st = useEditorStore.getState()
          if (st.studioMode === 'drawing' && st.tool === 'eyedropper') {
            st.returnToPreviousTool()
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [view, requestExport])

  const handleOpenProject = async (id: string) => {
    const ok = await loadProjectFromLibrary(id)
    if (ok) {
      goEditor(id)
    }
  }

  const finishBackHome = async () => {
    const projectName = useEditorStore.getState().projectName || 'Project'
    const saved = await saveCurrentProjectToLibrary()
      .then(() => true)
      .catch(() => false)
    await refreshProjects()
    goProjects()
    if (saved) {
      const collab = useCollabStore.getState()
      const isGuestCollab =
        useEditorStore.getState().projectId.startsWith('collab_') ||
        Boolean(collab.room && user && collab.room.ownerUid !== user.uid)
      if (!isGuestCollab) {
        if (savedToastTimerRef.current !== null) {
          window.clearTimeout(savedToastTimerRef.current)
        }
        setSavedToast(`${projectName} saved automatically`)
        savedToastTimerRef.current = window.setTimeout(() => {
          setSavedToast(null)
          savedToastTimerRef.current = null
        }, 2800)
      }
    }
  }

  const handleBackHome = async () => {
    const collab = useCollabStore.getState()
    if (collab.room?.active) {
      collab.requestLeaveConfirm(() => {
        void finishBackHome()
      })
      return
    }
    await finishBackHome()
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (view !== 'editor') return
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault()
      setDraggingFile(true)
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setDraggingFile(false)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    if (view !== 'editor') return
    e.preventDefault()
    setDraggingFile(false)
    const files = Array.from(e.dataTransfer.files)
    for (const file of files) {
      if (file.name.toLowerCase().endsWith(PROJECT_EXTENSION)) {
        try {
          await openProjectFile(file)
        } catch {
          // Invalid project file
        }
      } else if (file.type.startsWith('image/')) {
        await importImageToNewLayer(file)
      }
    }
  }

  if (view === 'notfound') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <NotFoundPage
          path={notFoundPath || window.location.pathname}
          onGoHome={() => goLanding()}
          onGoProjects={() => goProjects()}
          onGoCommunity={() => goCommunity()}
        />
      </Suspense>
    )
  }

  if (view === 'admin') {
    return (
      <div key="admin">
        <Suspense fallback={<RouteFallback />}>
          <AdminPage
            user={user}
            onBackHome={() => goLanding()}
            onRequestGoogleSignIn={() =>
              setAuthModal({ open: true, mode: 'signin', reason: null })
            }
          />
        </Suspense>
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          reason={authModal.reason}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null }))}
          onAuthenticated={(profile) => {
            setUser(profile)
            setAuthModal((prev) => ({ ...prev, open: false, reason: null }))
          }}
        />
      </div>
    )
  }

  if (view === 'landing') {
    return (
      <div key="landing">
        <LandingPage
          user={user}
          onEnterStudio={() => goProjects()}
          onOpenAuth={(mode) => setAuthModal({ open: true, mode, reason: null })}
          onOpenProfile={() => setEditorProfileOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
        />
        <Suspense fallback={null}>
          {feedbackOpen && (
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          )}
          {editorProfileOpen && (
            <ProfileModal
              open={editorProfileOpen}
              user={user}
              projects={projects}
              onClose={() => setEditorProfileOpen(false)}
              onSignOut={() => void handleSignOut()}
              onNameUpdated={handleNameUpdated}
              onViewPublicProfile={(uid) => goUserProfile(uid)}
            />
          )}
          {shortcutsOpen && (
            <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
          )}
        </Suspense>
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
          onAuthenticated={() => goProjects()}
        />
      </div>
    )
  }

  if (view === 'tokens') {
    return (
      <div key="tokens">
        <Suspense fallback={<RouteFallback />}>
          <TokensPage
            user={user}
            onGoProjects={() => goProjects()}
            onGoCommunity={() => goCommunity()}
            onGoMinigames={() => goMinigames()}
            onBackToLanding={() => goLanding()}
            onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
            onOpenMyProfile={() => {
              if (user) goUserProfile(user.uid)
              else goProjects()
            }}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenProfile={(uid) => goUserProfile(uid)}
            onOpenPostFromNotif={handleOpenPostFromNotif}
            onSignOut={() => void handleSignOut()}
          />
        </Suspense>
        {feedbackOpen && (
          <Suspense fallback={null}>
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          </Suspense>
        )}
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          reason={authModal.reason}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null }))}
          onAuthenticated={(profile) => {
            setUser(profile)
            setAuthModal((prev) => ({ ...prev, open: false, reason: null }))
          }}
        />
        {user && user.provider === 'google' && (
          <Suspense fallback={null}>
            <ChatDock user={user} onOpenProfile={(uid) => goUserProfile(uid)} />
          </Suspense>
        )}
      </div>
    )
  }

  if (view === 'profile') {
    return (
      <div key="profile">
        <Suspense fallback={<RouteFallback />}>
          <UserProfilePage
            profileUid={profileUid}
            user={user}
            onGoProjects={() => goProjects()}
            onGoCommunity={() => goCommunity()}
            onGoMinigames={() => goMinigames()}
            onCreateNew={() => {
              goProjects()
              useEditorStore.getState().setNewCanvasOpen(true)
            }}
            onSignOut={() => void handleSignOut()}
            onBackToLanding={() => goLanding()}
            onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
            onNameUpdated={handleNameUpdated}
            onOpenProfile={(uid) => goUserProfile(uid)}
            onOpenAccountMenu={(rect) => {
              setProfileMenuAnchor({
                top: rect.top,
                bottom: rect.bottom,
                left: rect.left,
                right: rect.right,
              })
              setEditorProfileOpen(true)
            }}
            onOpenPostFromNotif={handleOpenPostFromNotif}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenTokens={() => goTokens()}
          />
        </Suspense>
        {editorProfileOpen && (
          <Suspense fallback={null}>
            <ProfileModal
              open={editorProfileOpen}
              user={user}
              projects={projects}
              anchorRect={profileMenuAnchor}
              isViewingOwnProfile={Boolean(user && profileUid === user.uid)}
              onClose={() => {
                setEditorProfileOpen(false)
                setProfileMenuAnchor(null)
              }}
              onSignOut={() => void handleSignOut()}
              onNameUpdated={handleNameUpdated}
              onViewPublicProfile={(uid) => goUserProfile(uid)}
            />
          </Suspense>
        )}
        {feedbackOpen && (
          <Suspense fallback={null}>
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          </Suspense>
        )}
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          reason={authModal.reason}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null }))}
          onAuthenticated={(profile) => {
            setUser(profile)
            setAuthModal((prev) => ({ ...prev, open: false, reason: null }))
          }}
        />
        {user && user.provider === 'google' && (
          <Suspense fallback={null}>
            <ChatDock user={user} onOpenProfile={(uid) => goUserProfile(uid)} />
          </Suspense>
        )}
      </div>
    )
  }

  if (view === 'minigames') {
    return (
      <div key="minigames">
        <Suspense fallback={<RouteFallback />}>
          <MinigamesPage
            user={user}
            projects={projects}
            onGoLanding={() => goLanding()}
            onGoProjects={() => goProjects()}
            onGoCommunity={() => goCommunity()}
            onCreateNew={() => {
              goProjects()
              useEditorStore.getState().setNewCanvasOpen(true)
            }}
            onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
            onOpenUserProfile={(uid) => goUserProfile(uid)}
            onOpenPostFromNotif={handleOpenPostFromNotif}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenTokens={() => goTokens()}
            onNameUpdated={handleNameUpdated}
            onSignOut={() => void handleSignOut()}
          />
          {feedbackOpen && (
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          )}
          <AuthModal
            open={authModal.open}
            initialMode={authModal.mode}
            reason={authModal.reason}
            onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null }))}
            onAuthenticated={(profile) => {
              setUser(profile)
              setAuthModal((prev) => ({ ...prev, open: false, reason: null }))
            }}
          />
        </Suspense>
        {user && user.provider === 'google' && (
          <Suspense fallback={null}>
            <ChatDock user={user} onOpenProfile={(uid) => goUserProfile(uid)} />
          </Suspense>
        )}
      </div>
    )
  }

  if (view === 'community') {
    return (
      <div key="community">
        <Suspense fallback={<RouteFallback />}>
          <CommunityGallery
            user={user}
            initialPostId={pendingOpenPostId}
            onClearInitialPost={() => setPendingOpenPostId(null)}
            onGoProjects={() => goProjects()}
            onGoMinigames={() => goMinigames()}
            onBackToLanding={() => goLanding()}
            onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
            onOpenProfile={() => setEditorProfileOpen(true)}
            onOpenUserProfile={(uid) => goUserProfile(uid)}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenTokens={() => goTokens()}
            onSignOut={() => void handleSignOut()}
            onCreateNew={() => {
              goProjects()
              useEditorStore.getState().setNewCanvasOpen(true)
            }}
          />
          <AlphaNoticeToast
            open={showAlphaNotice}
            onDismiss={() => setShowAlphaNotice(false)}
            onOpenFeedback={() => setFeedbackOpen(true)}
          />
          {feedbackOpen && (
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          )}
          {editorProfileOpen && (
            <ProfileModal
              open={editorProfileOpen}
              user={user}
              projects={projects}
              onClose={() => setEditorProfileOpen(false)}
              onSignOut={() => void handleSignOut()}
              onNameUpdated={handleNameUpdated}
              onViewPublicProfile={(uid) => goUserProfile(uid)}
            />
          )}
        </Suspense>
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          reason={authModal.reason}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null }))}
          onAuthenticated={(profile) => {
            setUser(profile)
            setAuthModal((prev) => ({ ...prev, open: false, reason: null }))
          }}
        />
        {user && user.provider === 'google' && (
          <Suspense fallback={null}>
            <ChatDock user={user} onOpenProfile={(uid) => goUserProfile(uid)} />
          </Suspense>
        )}
      </div>
    )
  }

  if (view === 'home') {
    return (
      <div key="home">
        <Suspense fallback={<RouteFallback />}>
          <HomeScreen
            projects={projects}
            loading={loadingProjects}
            user={user}
            onOpenProject={(id) => void handleOpenProject(id)}
            onCreateNew={() => useEditorStore.getState().setNewCanvasOpen(true)}
            onRefresh={() => void refreshProjects()}
            onBackToLanding={() => goLanding()}
            onOpenAuth={() => setAuthModal({ open: true, mode: 'signin' })}
            onSignOut={() => void handleSignOut()}
            onNameUpdated={handleNameUpdated}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onGoCommunity={() => goCommunity()}
            onGoMinigames={() => goMinigames()}
            onOpenTokens={() => goTokens()}
            onOpenUserProfile={(uid) => goUserProfile(uid)}
            onOpenPostFromNotif={handleOpenPostFromNotif}
            onPublishProject={(project) => setPublishTarget(project)}
            onImportedProject={() => {
              void refreshProjects()
              goEditor(useEditorStore.getState().projectId)
            }}
          />
          {savedToast && (
            <div
              role="status"
              aria-live="polite"
              className="animate-modal-pop-in pointer-events-none fixed bottom-6 left-1/2 z-[120] -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 px-4 py-2 text-xs font-medium text-[var(--text-primary)] shadow-2xl backdrop-blur-md"
            >
              {savedToast}
            </div>
          )}
          {publishTarget && (
            <PublishModal
              project={publishTarget}
              user={user}
              onClose={() => setPublishTarget(null)}
              onPublished={() => goCommunity()}
            />
          )}
          {feedbackOpen && (
            <FeedbackModal
              open={feedbackOpen}
              user={user}
              onClose={() => setFeedbackOpen(false)}
            />
          )}
          <NewCanvasModal
            onCreated={() => {
              void refreshProjects()
              goEditor(useEditorStore.getState().projectId)
            }}
          />
          <AlphaNoticeToast
            open={showAlphaNotice}
            onDismiss={() => setShowAlphaNotice(false)}
            onOpenFeedback={() => setFeedbackOpen(true)}
          />
          {shortcutsOpen && (
            <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
          )}
        </Suspense>
        <AuthModal
          open={authModal.open}
          initialMode={authModal.mode}
          onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
          onAuthenticated={() => goProjects()}
        />
        {user && user.provider === 'google' && (
          <Suspense fallback={null}>
            <ChatDock user={user} onOpenProfile={(uid) => goUserProfile(uid)} />
          </Suspense>
        )}
      </div>
    )
  }

  if (accessDeniedProject) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[var(--bg-app)] p-6 text-center text-[var(--text-primary)]">
        <div className="max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-xl">
          <h1 className="text-base font-semibold">Project unavailable</h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            This project either does not exist or belongs to a different Hexel account. Projects
            are private to their owner by default.
          </p>
          <button
            type="button"
            onClick={() => goProjects()}
            className="mt-5 h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Back to Projects
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      key="editor"
      className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Suspense fallback={<RouteFallback />}>
        <TopBar
          user={user}
          onBackHome={() => void handleBackHome()}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenCanvasSettings={() => setCanvasSettingsOpen(true)}
          onRequestExport={requestExport}
          onRequestPublish={() => {
            if (!user || user.provider !== 'google') {
              setAuthModal({
                open: true,
                mode: 'signin',
                reason: 'Sign in with Google to publish your project to Community.',
              })
              return
            }
            const st = useEditorStore.getState()
            const data = serializeProject()
            void saveCurrentProjectToLibrary().catch(() => {})
            setPublishTarget({
              id: data.id || st.projectId,
              name: data.name || st.projectName || 'Untitled',
              studioMode: data.studioMode || st.studioMode,
              paperStyle: data.paperStyle || st.paperStyle,
              width: data.width,
              height: data.height,
              frameCount: data.frames.length,
              thumbnail: data.thumbnail || '',
              updatedAt: data.updatedAt,
              source: 'cloud',
            })
          }}
          onRequestDeleteProject={() => setConfirmDeleteOpen(true)}
          onOpenProfile={() => setEditorProfileOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
        />

        {studioMode === 'vector' ? (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <VectorLeftToolbar />
            {panelSide === 'left' && (
              <div className="hidden md:flex">
                <VectorRightPanel />
                <VectorLayersPanel />
              </div>
            )}
            <VectorViewport />
            {panelSide === 'right' && (
              <div className="hidden md:flex">
                <VectorRightPanel />
                <VectorLayersPanel />
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <div className="hidden md:flex">
                <LeftToolbar />
              </div>
              {panelSide === 'left' && (
                <div className="hidden md:flex">
                  <RightPanel />
                  <LayersPanel />
                </div>
              )}
              <Viewport user={user} />
              {panelSide === 'right' && (
                <div className="hidden md:flex">
                  <RightPanel />
                  <LayersPanel />
                </div>
              )}
            </div>

            <div className="hidden md:block">
              <Timeline />
            </div>
            <MobileEditorDock />
          </>
        )}

        {studioMode === 'vector' ? <VectorExportModal /> : <ExportModal />}
        {publishTarget && (
          <PublishModal
            project={publishTarget}
            user={user}
            onClose={() => setPublishTarget(null)}
            onPublished={() => goCommunity()}
          />
        )}
        {confirmDeleteOpen && (
          <div
            className="animate-modal-backdrop-in fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
            onClick={() => !deletingProject && setConfirmDeleteOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Delete project"
              className="animate-modal-pop-in w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Delete project?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                This will permanently delete{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {useEditorStore.getState().projectName || 'this project'}
                </span>{' '}
                from your library.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingProject}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="h-9 rounded-xl border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingProject}
                  onClick={async () => {
                    const pid = useEditorStore.getState().projectId
                    setDeletingProject(true)
                    try {
                      await deleteProjectFromLibrary(pid)
                      setConfirmDeleteOpen(false)
                      await refreshProjects()
                      goProjects()
                    } finally {
                      setDeletingProject(false)
                    }
                  }}
                  className="h-9 rounded-xl bg-[#ef4444] px-3.5 text-xs font-semibold text-white hover:bg-[#dc2626] disabled:opacity-50"
                >
                  {deletingProject ? 'Deleting…' : 'Delete Project'}
                </button>
              </div>
            </div>
          </div>
        )}
        <CollabManager user={user} onBackToProjects={goProjects} />
        <CollabModal
          user={user}
          onOpenAuth={() => setAuthModal({ open: true, mode: 'signin', reason: null })}
        />
        {feedbackOpen && (
          <FeedbackModal
            open={feedbackOpen}
            user={user}
            onClose={() => setFeedbackOpen(false)}
          />
        )}
        {editorProfileOpen && (
          <ProfileModal
            open={editorProfileOpen}
            user={user}
            projects={projects}
            onClose={() => setEditorProfileOpen(false)}
            onSignOut={() => void handleSignOut()}
            onNameUpdated={handleNameUpdated}
            onViewPublicProfile={(uid) => goUserProfile(uid)}
          />
        )}
        {canvasSettingsOpen && (
          <CanvasSettingsModal
            open={canvasSettingsOpen}
            onClose={() => setCanvasSettingsOpen(false)}
          />
        )}
        {shortcutsOpen && (
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        )}
        <NewCanvasModal
          onCreated={() => {
            void refreshProjects()
            goEditor(useEditorStore.getState().projectId)
          }}
        />
      </Suspense>
      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        reason={authModal.reason}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false, reason: null, afterAuth: undefined }))}
        onAuthenticated={async (profile) => {
          setUser(profile)
          if (authModal.afterAuth === 'export' && profile.provider === 'google') {
            await saveCurrentProjectToLibrary().catch(() => {})
            useEditorStore.getState().setExportOpen(true)
          }
          setAuthModal((prev) => ({ ...prev, open: false, reason: null, afterAuth: undefined }))
        }}
      />

      {pasteNotice && (
        <div
          role="status"
          className="pointer-events-none fixed top-15 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-xl"
        >
          Pasted image as new layer
        </div>
      )}

      {draggingFile && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/65">
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-panel)] px-8 py-6">
            <ImagePlus className="h-8 w-8 text-[var(--accent)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Drop image or project file
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              PNG, JPG, WebP, GIF, or .spritestudio
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
