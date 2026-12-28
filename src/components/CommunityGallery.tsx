import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Globe,
  Grid3x3,
  LayoutGrid,
  Link2,
  Loader2,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sun,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import { AppNavTabs } from '@/components/AppNavTabs'
import type { UserProfile } from '@/components/AuthModal'
import { DailyLoginButton } from '@/components/DailyLoginModal'
import { GlideSelect } from '@/components/GlideSelect'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { MobileHeaderMenu } from '@/components/MobileHeaderMenu'
import { NotificationsBell } from '@/components/NotificationsBell'
import { PostComments } from '@/components/PostComments'
import PulseHeart from '@/components/PulseHeart'
import { ScrollToTopButton } from '@/components/ScrollToTopButton'
import { listDiscoverableCreators, sendChatMessage } from '@/io/directChat'
import {
  COMMUNITY_MODE_LABELS,
  deleteCommunityPost,
  listCommunityPosts,
  loadLikedPostIds,
  toggleCommunityPostLike,
  updateCommunityPost,
  type CommunityPost,
  type CommunityPostMode,
} from '@/io/communityPosts'
import { getPublicProfilesMap, listFollowers, listFollowing, type PublicProfile } from '@/io/notificationsAndProfiles'
import { useEditorStore } from '@/store/useEditorStore'
import { getBorderOverlayStyle, useBorderConfig } from '@/utils/profileCosmetics'

const ADMIN_EMAIL = 'mortpauljpm03@gmail.com'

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

function GridHoverTitle({
  text,
  active,
  className = 'text-[11px] font-semibold leading-tight text-white',
}: {
  text: string
  active: boolean
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLSpanElement>(null)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => {
    const check = () => {
      const container = containerRef.current
      const measure = measureRef.current
      if (!container || !measure) return
      setOverflowing(measure.scrollWidth > container.clientWidth + 2)
    }
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [text, active])

  const shouldScroll = active && overflowing
  const duration = Math.max(6, Math.min(18, text.length * 0.22))

  return (
    <div
      ref={containerRef}
      className={`relative min-w-0 flex-1 overflow-hidden whitespace-nowrap ${className}`}
      style={
        shouldScroll
          ? {
              maskImage: 'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
            }
          : undefined
      }
    >
      {/* Hidden width probe */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute whitespace-nowrap"
      >
        {text}
      </span>

      {shouldScroll ? (
        <div
          className="animate-daily-marquee whitespace-nowrap"
          style={{ animationDuration: `${duration}s` }}
        >
          <span className="pr-8">{text}</span>
          <span className="pr-8" aria-hidden="true">
            {text}
          </span>
        </div>
      ) : (
        <div className="truncate">{text}</div>
      )}
    </div>
  )
}

interface CommunityGalleryProps {
  user: UserProfile | null
  initialPostId?: string | null
  onClearInitialPost?: () => void
  onGoProjects: () => void
  onGoMinigames: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onOpenProfile: () => void
  onOpenUserProfile: (uid: string) => void
  onOpenFeedback: () => void
  onOpenTokens?: () => void
  onCreateNew: () => void
  onSignOut?: () => void
}

type ModeFilter = 'all' | CommunityPostMode | 'squiggly'
type SortMode = 'newest' | 'oldest' | 'popular' | 'frames'
type LayoutMode = 'cards' | 'grid'

const LAYOUT_STORAGE_KEY = 'hexel-community-layout'
const GRID_TIP_STORAGE_KEY = 'hexel-community-grid-tip-dismissed'

export function CommunityGallery({
  user,
  initialPostId,
  onClearInitialPost,
  onGoProjects,
  onGoMinigames,
  onBackToLanding,
  onOpenAuth,
  onOpenProfile,
  onOpenUserProfile,
  onOpenFeedback,
  onOpenTokens,
  onCreateNew,
  onSignOut,
}: CommunityGalleryProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const { borderMap, transforms: borderTransforms } = useBorderConfig()

  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [authorProfiles, setAuthorProfiles] = useState<Record<string, PublicProfile>>({})
  const [mutualEntries, setMutualEntries] = useState<Array<{ uid: string; name: string; avatar: string }>>([])
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hoveredGridPostId, setHoveredGridPostId] = useState<string | null>(null)
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
    try {
      return window.localStorage.getItem(LAYOUT_STORAGE_KEY) === 'grid' ? 'grid' : 'cards'
    } catch {
      return 'cards'
    }
  })

  const [showGridTip, setShowGridTip] = useState<boolean>(() => {
    try {
      return (
        window.localStorage.getItem(GRID_TIP_STORAGE_KEY) !== '1' &&
        window.localStorage.getItem(LAYOUT_STORAGE_KEY) !== 'grid'
      )
    } catch {
      return false
    }
  })

  const dismissGridTip = () => {
    setShowGridTip(false)
    try {
      window.localStorage.setItem(GRID_TIP_STORAGE_KEY, '1')
    } catch {
      // Ignore storage quota / privacy errors
    }
  }

  const updateLayoutMode = (next: LayoutMode) => {
    setLayoutMode(next)
    if (next === 'grid' && showGridTip) {
      dismissGridTip()
    }
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next)
    } catch {
      // Ignore storage quota / privacy errors
    }
  }
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [authorFilter, setAuthorFilter] = useState<string>('all')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null)
  const [expandedPost, setExpandedPost] = useState<CommunityPost | null>(null)
  const [editingPost, setEditingPost] = useState(false)
  const [draftPostTitle, setDraftPostTitle] = useState('')
  const [draftPostCaption, setDraftPostCaption] = useState('')
  const [savingPost, setSavingPost] = useState(false)
  const [editPostError, setEditPostError] = useState<string | null>(null)
  const [copiedPostLink, setCopiedPostLink] = useState(false)
  const [shareChatOpen, setShareChatOpen] = useState(false)
  const [shareCreators, setShareCreators] = useState<PublicProfile[]>([])
  const [shareSearch, setShareSearch] = useState('')
  const [shareLoading, setShareLoading] = useState(false)
  const [sendingShareUid, setSendingShareUid] = useState<string | null>(null)
  const [sentShareUids, setSentShareUids] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setShareChatOpen(false)
    setShareSearch('')
    setSentShareUids({})
  }, [selectedPost?.id])

  useEffect(() => {
    if (!shareChatOpen || !user || user.provider !== 'google') return
    let cancelled = false
    setShareLoading(true)
    listDiscoverableCreators(user.uid)
      .then((list) => {
        if (!cancelled) setShareCreators(list)
      })
      .catch(() => {
        if (!cancelled) setShareCreators([])
      })
      .finally(() => {
        if (!cancelled) setShareLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [shareChatOpen, user])

  const handleSharePostToCreator = async (post: CommunityPost, creator: PublicProfile) => {
    if (!user || user.provider !== 'google' || sendingShareUid) return
    setSendingShareUid(creator.uid)
    try {
      const shareUrl = `${window.location.origin}/community?post=${encodeURIComponent(post.id)}`
      await sendChatMessage({
        myUid: user.uid,
        myName: user.name,
        myPhotoURL: user.photoURL,
        peerUid: creator.uid,
        peerName: creator.name,
        peerPhotoURL: creator.photoURL,
        text: `Check out "${post.title}" on Hexel!\n${shareUrl}`,
      })
      setSentShareUids((prev) => ({ ...prev, [creator.uid]: true }))
    } catch {
      // Ignore transient failure
    } finally {
      setSendingShareUid(null)
    }
  }

  useEffect(() => {
    if (selectedPost) {
      document.title = `${selectedPost.title} — Hexel`
    } else {
      document.title = 'Community — Hexel'
    }
    return () => {
      document.title = 'Hexel — Sprite & Paint Maker Studio'
    }
  }, [selectedPost])
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false)
  const [likingId, setLikingId] = useState<string | null>(null)

  const isSignedIn = Boolean(user && user.provider === 'google')
  const isAdmin = Boolean(isSignedIn && user?.email.toLowerCase() === ADMIN_EMAIL)

  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listCommunityPosts()
      setPosts(list)
      const profileUids = user?.uid
        ? [...list.map((p) => p.authorUid), user.uid]
        : list.map((p) => p.authorUid)
      void getPublicProfilesMap(profileUids).then(setAuthorProfiles)
      if (user?.uid) {
        const liked = await loadLikedPostIds(
          list.map((p) => p.id),
          user.uid
        )
        setLikedIds(liked)
      } else {
        setLikedIds(new Set())
      }
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'permission-denied') {
        setError(
          'Firestore denied reading community posts. Make sure your updated firestore.rules are published.'
        )
      } else {
        setError('Could not load community posts right now.')
      }
    } finally {
      setLoading(false)
    }
  }, [user?.uid])

  useEffect(() => {
    void loadPosts()
  }, [loadPosts])

  useEffect(() => {
    if (!initialPostId || loading) return
    const match = posts.find((p) => p.id === initialPostId)
    if (match) {
      setSelectedPost(match)
    }
    onClearInitialPost?.()
  }, [initialPostId, loading, posts, onClearInitialPost])

  useEffect(() => {
    if (!selectedPost && !expandedPost) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (expandedPost) setExpandedPost(null)
        else setSelectedPost(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedPost, expandedPost])

  useEffect(() => {
    if (!user?.uid) {
      setMutualEntries([])
      return
    }
    let cancelled = false
    void Promise.all([listFollowers(user.uid), listFollowing(user.uid)])
      .then(([followers, following]) => {
        if (cancelled) return
        const followerSet = new Set(followers.map((f) => f.uid))
        const mutuals = following
          .filter((f) => followerSet.has(f.uid))
          .map((f) => ({
            uid: f.uid,
            name: f.name || 'Creator',
            avatar: f.photoURL || '',
          }))
        setMutualEntries(mutuals)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user?.uid])

  const authorOptions = useMemo(() => {
    const map = new Map<string, { name: string; avatar: string }>()
    // Seed with signed-in user and mutuals first so up to 3 mutuals always show under yours
    if (user?.uid) {
      const myProf = authorProfiles[user.uid]
      map.set(user.uid, {
        name: myProf?.name || user.name || 'You',
        avatar: myProf?.photoURL || user.photoURL || '',
      })
    }
    for (const m of mutualEntries) {
      const prof = authorProfiles[m.uid]
      map.set(m.uid, {
        name: prof?.name || m.name,
        avatar: prof?.photoURL || m.avatar,
      })
    }
    for (const p of posts) {
      if (!map.has(p.authorUid)) {
        const prof = authorProfiles[p.authorUid]
        map.set(p.authorUid, {
          name: prof?.name || p.authorName || 'Creator',
          avatar: prof?.photoURL || p.authorPhotoURL || '',
        })
      }
    }

    const mutualSet = new Set(mutualEntries.map((m) => m.uid))
    const myEntry =
      user?.uid && map.has(user.uid)
        ? [{ value: user.uid, label: map.get(user.uid)!.name, avatar: map.get(user.uid)!.avatar, isMutual: true }]
        : []
    const topMutuals = mutualEntries
      .slice(0, 3)
      .map((m) => ({
        value: m.uid,
        label: map.get(m.uid)?.name || m.name,
        avatar: map.get(m.uid)?.avatar || m.avatar,
        isMutual: true,
      }))
    const topMutualSet = new Set(topMutuals.map((m) => m.value))
    const rest = Array.from(map.entries())
      .filter(([uid]) => uid !== user?.uid && !topMutualSet.has(uid))
      .map(([uid, info]) => ({
        value: uid,
        label: info.name,
        avatar: info.avatar,
        isMutual: false,
        _isAlsoMutual: mutualSet.has(uid),
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(({ _isAlsoMutual: _, ...item }) => item)

    return [
      { value: 'all', label: 'All creators', alwaysShow: true },
      ...myEntry,
      ...topMutuals,
      ...rest,
    ]
  }, [posts, authorProfiles, mutualEntries, user?.uid, user?.name, user?.photoURL])

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = posts.filter((p) => {
      if (modeFilter === 'squiggly') {
        if (!(p.studioMode === 'drawing' && (p.frameThumbnails?.length ?? 0) > 1)) return false
      } else if (modeFilter !== 'all' && p.studioMode !== modeFilter) {
        return false
      }
      if (authorFilter !== 'all' && p.authorUid !== authorFilter) {
        return false
      }
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.authorName.toLowerCase().includes(q) &&
        !p.caption.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    if (sortMode === 'popular') {
      return [...filtered].sort((a, b) => b.likeCount - a.likeCount || b.createdAt - a.createdAt)
    }
    if (sortMode === 'oldest') {
      return [...filtered].sort((a, b) => a.createdAt - b.createdAt)
    }
    if (sortMode === 'frames') {
      return [...filtered].sort((a, b) => b.frameCount - a.frameCount || b.createdAt - a.createdAt)
    }
    return filtered
  }, [posts, modeFilter, authorFilter, sortMode, searchQuery])

  const handleToggleLike = async (post: CommunityPost) => {
    if (!isSignedIn) {
      onOpenAuth()
      return
    }
    if (likingId === post.id) return
    const wasLiked = likedIds.has(post.id)
    setLikingId(post.id)

    // Optimistic update
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (wasLiked) next.delete(post.id)
      else next.add(post.id)
      return next
    })
    const delta = wasLiked ? -1 : 1
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likeCount: Math.max(0, p.likeCount + delta) } : p))
    )
    setSelectedPost((prev) =>
      prev && prev.id === post.id
        ? { ...prev, likeCount: Math.max(0, prev.likeCount + delta) }
        : prev
    )

    try {
      await toggleCommunityPostLike(post, wasLiked)
    } catch {
      // Revert on failure
      setLikedIds((prev) => {
        const next = new Set(prev)
        if (wasLiked) next.add(post.id)
        else next.delete(post.id)
        return next
      })
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, likeCount: Math.max(0, p.likeCount - delta) } : p
        )
      )
      setSelectedPost((prev) =>
        prev && prev.id === post.id
          ? { ...prev, likeCount: Math.max(0, prev.likeCount - delta) }
          : prev
      )
    } finally {
      setLikingId(null)
    }
  }

  const [pendingDeletePost, setPendingDeletePost] = useState<CommunityPost | null>(null)
  const [undoPostToast, setUndoPostToast] = useState<{
    id: number
    post: CommunityPost
    index: number
  } | null>(null)
  const deleteTimerRef = useRef<number | null>(null)
  const pendingCommitPostRef = useRef<CommunityPost | null>(null)

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current)
        deleteTimerRef.current = null
      }
      if (pendingCommitPostRef.current) {
        void deleteCommunityPost(pendingCommitPostRef.current.id).catch(() => {})
        pendingCommitPostRef.current = null
      }
    }
  }, [])

  const handleDelete = (post: CommunityPost) => {
    setPendingDeletePost(post)
  }

  const handleConfirmDelete = () => {
    if (!pendingDeletePost) return
    const target = pendingDeletePost
    setPendingDeletePost(null)

    // If another post was waiting on its fuse timer, commit it immediately
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current)
      deleteTimerRef.current = null
    }
    if (pendingCommitPostRef.current && pendingCommitPostRef.current.id !== target.id) {
      void deleteCommunityPost(pendingCommitPostRef.current.id).catch(() => {})
    }

    const index = posts.findIndex((p) => p.id === target.id)
    setPosts((prev) => prev.filter((p) => p.id !== target.id))
    if (selectedPost?.id === target.id) setSelectedPost(null)

    pendingCommitPostRef.current = target
    setUndoPostToast({ id: Date.now(), post: target, index })

    deleteTimerRef.current = window.setTimeout(() => {
      if (pendingCommitPostRef.current?.id === target.id) {
        void deleteCommunityPost(target.id).catch(() => {})
        pendingCommitPostRef.current = null
      }
      setUndoPostToast(null)
      deleteTimerRef.current = null
    }, 5000)
  }

  const handleUndoDelete = () => {
    if (!undoPostToast) return
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current)
      deleteTimerRef.current = null
    }
    pendingCommitPostRef.current = null
    const { post, index } = undoPostToast
    setUndoPostToast(null)
    setPosts((prev) => {
      if (prev.some((p) => p.id === post.id)) return prev
      const next = prev.slice()
      const insertAt = index >= 0 && index <= next.length ? index : 0
      next.splice(insertAt, 0, post)
      return next
    })
  }

  const startEditPost = (post: CommunityPost) => {
    setDraftPostTitle(post.title)
    setDraftPostCaption(post.caption || '')
    setEditPostError(null)
    setEditingPost(true)
  }

  const handleSavePostEdit = async () => {
    if (!selectedPost) return
    const nextTitle = draftPostTitle.trim().slice(0, 120)
    const nextCaption = draftPostCaption.trim().slice(0, 280)
    if (!nextTitle) {
      setEditPostError('Title cannot be empty.')
      return
    }
    setSavingPost(true)
    setEditPostError(null)
    try {
      await updateCommunityPost(selectedPost.id, { title: nextTitle, caption: nextCaption })
      setPosts((prev) =>
        prev.map((p) =>
          p.id === selectedPost.id ? { ...p, title: nextTitle, caption: nextCaption } : p
        )
      )
      setSelectedPost((prev) =>
        prev && prev.id === selectedPost.id
          ? { ...prev, title: nextTitle, caption: nextCaption }
          : prev
      )
      setEditingPost(false)
    } catch {
      setEditPostError('Could not save changes. Please try again.')
    } finally {
      setSavingPost(false)
    }
  }

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header matching HomeScreen */}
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
              active="community"
              onGoProjects={onGoProjects}
              onGoCommunity={() => {}}
              onGoMinigames={onGoMinigames}
              variant="desktop"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            <button
              type="button"
              onClick={() => void loadPosts()}
              disabled={loading}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 md:flex"
              title="Refresh community posts"
              aria-label="Refresh community posts"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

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
                onOpenPost={(postId) => {
                  const found = posts.find((p) => p.id === postId)
                  if (found) setSelectedPost(found)
                }}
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

            {isSignedIn && user ? (
              <button
                type="button"
                onClick={onOpenProfile}
                className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] md:inline-flex md:py-1 md:pr-2.5 md:pl-1.5"
                aria-haspopup="menu"
                title="Open account menu"
              >
                {(() => {
                  const myBorderId = authorProfiles[user.uid]?.border
                  const myBorder = myBorderId ? borderMap.get(myBorderId) : undefined
                  return (
                    <span className={`relative flex shrink-0 items-center justify-center ${myBorder ? 'mx-0.5 h-5 w-5' : 'h-6 w-6'}`}>
                      {user.photoURL && !headerAvatarFailed ? (
                        <img
                          src={user.photoURL}
                          alt={user.name}
                          referrerPolicy="no-referrer"
                          onError={() => setHeaderAvatarFailed(true)}
                          className="h-full w-full rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                          {user.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      {myBorder && (
                        <img
                          src={myBorder.src}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          style={getBorderOverlayStyle(myBorder, borderTransforms)}
                          className="pointer-events-none absolute max-w-none select-none"
                        />
                      )}
                    </span>
                  )
                })()}
                <span className="hidden max-w-28 truncate text-xs font-medium text-[var(--text-primary)] md:inline">
                  {user.name}
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-[var(--text-muted)] md:block" />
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
              onSignOut={onSignOut ?? (() => {})}
            />
          </div>
        </div>
      </header>

      {/* Body */}
      <main ref={mainRef} className="flex-1 overflow-y-auto px-3.5 py-5 pb-24 md:px-6 md:py-8 md:pb-12">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-2.5">
              <h1 className="whitespace-nowrap text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Community showcase
              </h1>
              {!loading && (
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  {filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'}
                </span>
              )}
            </div>

            <div className="relative flex flex-nowrap items-center gap-1.5 sm:gap-2">
              {/* Mobile Search icon button (toggles dropdown overlay below) */}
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
                title="Search posts"
                aria-label="Search posts"
                aria-expanded={searchOpen}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors sm:hidden ${
                  searchOpen || searchQuery
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {searchOpen ? <X className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
              </button>

              {/* Desktop inline collapsible Search button */}
              <div className="hidden sm:block">
                {searchOpen || searchQuery ? (
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' && !searchQuery) {
                          setSearchOpen(false)
                        }
                      }}
                      placeholder="Search posts…"
                      autoFocus={searchOpen && !searchQuery}
                      className="h-8 w-52 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] pr-7 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setSearchOpen(false)
                      }}
                      aria-label="Close search"
                      className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    title="Search posts"
                    aria-label="Search posts"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <GlideSelect<ModeFilter>
                value={modeFilter}
                ariaLabel="Filter by category"
                className="min-w-0 flex-1 sm:w-40 sm:flex-none"
                triggerClassName="!gap-1 !px-2 !text-[10px] sm:!gap-2 sm:!px-2.5 sm:!text-xs"
                menuAlign="left"
                menuClassName="w-44"
                options={[
                  { value: 'all', label: 'All categories' },
                  { value: 'pixel', label: 'Pixel Art' },
                  { value: 'sprite', label: 'Pixel Sprite' },
                  { value: 'drawing', label: 'Drawing' },
                  { value: 'squiggly', label: 'Squiggly' },
                  { value: 'animation', label: 'Animation' },
                ]}
                onChange={setModeFilter}
              />

              <GlideSelect
                value={authorFilter}
                ariaLabel="Filter by creator"
                className="min-w-0 flex-1 sm:w-40 sm:flex-none"
                triggerClassName="!gap-1 !px-2 !text-[10px] sm:!gap-2 sm:!px-2.5 sm:!text-xs"
                menuAlign="left"
                menuClassName="w-56 -left-16 sm:left-auto sm:right-0 sm:w-60"
                searchable
                searchPlaceholder="Search creators…"
                mutualsOnlyByDefault
                options={authorOptions}
                onChange={setAuthorFilter}
              />

              <GlideSelect<SortMode>
                value={sortMode}
                ariaLabel="Sort posts"
                className="min-w-0 flex-1 sm:w-36 sm:flex-none"
                triggerClassName="!gap-1 !px-2 !text-[10px] sm:!gap-2 sm:!px-2.5 sm:!text-xs"
                menuAlign="right"
                menuClassName="w-36"
                options={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'oldest', label: 'Oldest' },
                  { value: 'popular', label: 'Most hearted' },
                  { value: 'frames', label: 'Most frames' },
                ]}
                onChange={setSortMode}
              />

              {/* Display mode toggle: Cards vs seamless stitched Grid */}
              <div className="relative shrink-0">
                <div
                  className="flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5"
                  role="group"
                  aria-label="Gallery layout"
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

                {showGridTip && (
                  <div
                    role="status"
                    className="animate-modal-pop-in absolute top-full right-0 z-30 mt-2.5 w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3 shadow-2xl"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 right-3 h-2.5 w-2.5 rotate-45 border-t border-l border-[var(--border-strong)] bg-[var(--bg-panel)]"
                    />
                    <p className="text-xs leading-snug text-[var(--text-primary)]">
                      Hey, try clicking this for a clean stitched grid view!
                    </p>
                    <div className="mt-2.5 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={dismissGridTip}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        Got it
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLayoutMode('grid')}
                        className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                      >
                        Try it
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile floating search dropdown over content */}
              {searchOpen && (
                <div className="animate-modal-pop-in absolute top-full right-0 left-0 z-40 mt-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-2xl sm:hidden">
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
                      placeholder="Search posts or creators…"
                      className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] pr-8 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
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

          {error && (
            <div className="mb-5 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-4 text-xs text-[var(--text-primary)]">
              {error}
            </div>
          )}

          {loading ? (
            layoutMode === 'grid' ? (
              <div className="grid grid-cols-3 gap-0.5 overflow-hidden bg-[var(--bg-app)] sm:grid-cols-5 lg:grid-cols-6">
                {Array.from({ length: 18 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-square w-full animate-pulse bg-[var(--bg-surface)]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="animate-pulse overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]"
                  >
                    <div className="aspect-square w-full bg-[var(--bg-surface)]" />
                    <div className="h-20" />
                  </div>
                ))}
              </div>
            )
          ) : filteredPosts.length === 0 ? (
            (() => {
              const selectedAuthor =
                authorFilter !== 'all'
                  ? authorOptions.find((o) => o.value === authorFilter) ?? null
                  : null
              const hasActiveFilters =
                modeFilter !== 'all' || authorFilter !== 'all' || searchQuery.trim().length > 0
              const clearAllFilters = () => {
                setModeFilter('all')
                setAuthorFilter('all')
                setSearchQuery('')
                setSearchOpen(false)
              }

              return (
                <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
                  {selectedAuthor ? (
                    'avatar' in selectedAuthor && selectedAuthor.avatar ? (
                      <img
                        src={selectedAuthor.avatar}
                        alt={selectedAuthor.label}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-full border border-[var(--border-strong)] object-cover"
                      />
                    ) : (
                      <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-lg font-semibold text-[var(--text-primary)]">
                        {selectedAuthor.label.charAt(0).toUpperCase()}
                      </span>
                    )
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-muted)]">
                      {posts.length === 0 ? (
                        <Globe className="h-5 w-5" />
                      ) : (
                        <Search className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <h2 className="mt-4 text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                    {posts.length === 0
                      ? 'No published works yet'
                      : selectedAuthor
                        ? `${selectedAuthor.label} hasn’t posted here yet`
                        : 'No matching posts'}
                  </h2>

                  <p className="mt-1.5 max-w-[42ch] text-xs leading-relaxed text-[var(--text-muted)]">
                    {posts.length === 0
                      ? 'Open Projects and publish any sprite or drawing to share it with the community.'
                      : searchQuery.trim()
                        ? `Nothing matched “${searchQuery.trim()}”. Try a different keyword or reset your filters.`
                        : selectedAuthor && modeFilter !== 'all'
                          ? `No ${modeFilter === 'squiggly' ? 'Squiggly' : COMMUNITY_MODE_LABELS[modeFilter]} posts from ${selectedAuthor.label}.`
                          : selectedAuthor
                            ? 'Check back later or clear the filter to browse other creators.'
                            : 'Try switching categories or resetting your active filters.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {hasActiveFilters && posts.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                        >
                          Clear filters
                        </button>
                        {selectedAuthor && (
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(selectedAuthor.value)}
                            className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            View profile
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoProjects}
                        className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                      >
                        Go to Projects
                      </button>
                    )}
                  </div>
                </div>
              )
            })()
          ) : layoutMode === 'grid' ? (
            <div className="grid grid-cols-3 gap-0.5 overflow-hidden bg-[var(--bg-app)] sm:grid-cols-5 lg:grid-cols-6">
              {filteredPosts.map((post, index) => {
                const isDrawing = post.studioMode === 'drawing' || post.studioMode === 'animation'
                const isAnimated =
                  post.studioMode === 'sprite' ||
                  post.studioMode === 'animation' ||
                  (post.frameThumbnails?.length ?? 0) > 1
                const isSquiggly =
                  post.studioMode === 'drawing' && (post.frameThumbnails?.length ?? 0) > 1
                const authorProf = authorProfiles[post.authorUid]
                const authorName = authorProf?.name || post.authorName
                const authorPhoto = authorProf?.photoURL || post.authorPhotoURL
                const authorBorder = authorProf?.border
                  ? borderMap.get(authorProf.border)
                  : undefined
                const authorBadges = authorProf?.badges ?? []
                const isDevAuthor = authorBadges.includes('developer')
                const isAlphaAuthor = authorBadges.includes('alpha')

                return (
                  <article
                    key={post.id}
                    onClick={() => setSelectedPost(post)}
                    onMouseEnter={() => setHoveredGridPostId(post.id)}
                    onMouseLeave={() =>
                      setHoveredGridPostId((prev) => (prev === post.id ? null : prev))
                    }
                    style={{ animationDelay: `${Math.min(index * 18, 260)}ms` }}
                    className="animate-card-stagger-in group relative aspect-square cursor-pointer overflow-hidden bg-[var(--bg-surface)]"
                  >
                    <AnimatedPostPreview
                      thumbnail={post.thumbnail}
                      frameThumbnails={post.frameThumbnails}
                      fps={post.fps}
                      animate={isAnimated}
                      isDrawing={isDrawing}
                      paperStyle={post.paperStyle}
                      alt={post.title}
                      className="h-full w-full"
                    />

                    {/* Always-visible tags */}
                    <div className="pointer-events-none absolute top-1 left-1 right-1 flex flex-wrap items-center gap-0.5 sm:top-1.5 sm:left-1.5 sm:gap-1">
                      <span className="rounded bg-black/70 px-1 py-0.5 text-[8px] font-semibold leading-none text-white sm:px-1.5 sm:text-[9px]">
                        {COMMUNITY_MODE_LABELS[post.studioMode]}
                      </span>
                      {isSquiggly && (
                        <span className="animate-squiggle-tag rounded bg-[var(--accent)] px-1 py-0.5 text-[8px] font-semibold leading-none text-white shadow-sm sm:px-1.5 sm:text-[9px]">
                          Squiggly
                        </span>
                      )}
                    </div>

                    {/* Hover overlay: title + creator profile & badge */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-2 pt-7 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <GridHoverTitle
                        text={post.title}
                        active={hoveredGridPostId === post.id}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenUserProfile(post.authorUid)
                        }}
                        className="mt-1.5 flex w-full min-w-0 items-center gap-1.5 text-left transition-opacity hover:opacity-90"
                        title={`View ${authorName}'s profile`}
                      >
                        <span className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full">
                          {authorPhoto && !failedAvatars[post.id] ? (
                            <img
                              src={authorPhoto}
                              alt={authorName}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedAvatars((prev) => ({ ...prev, [post.id]: true }))
                              }
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-[8px] font-bold text-white">
                              {authorName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          {authorBorder && (
                            <img
                              src={authorBorder.src}
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={getBorderOverlayStyle(authorBorder, borderTransforms)}
                              className="pointer-events-none absolute max-w-none select-none"
                            />
                          )}
                        </span>
                        <span className="truncate text-[10px] font-medium leading-none text-white/95 hover:underline">
                          {authorName}
                        </span>
                        {isDevAuthor ? (
                          <span className="dev-badge shrink-0 rounded border px-1 py-[1px] text-[6.5px] font-semibold tracking-wider uppercase leading-none">
                            Dev
                          </span>
                        ) : isAlphaAuthor ? (
                          <span className="alpha-badge shrink-0 rounded border border-white/30 bg-black/50 px-1 py-[1px] text-[6.5px] font-medium tracking-wider text-white uppercase leading-none">
                            Alpha
                          </span>
                        ) : null}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {filteredPosts.map((post, index) => {
                const isDrawing = post.studioMode === 'drawing' || post.studioMode === 'animation'
                const isAnimated =
                  post.studioMode === 'sprite' ||
                  post.studioMode === 'animation' ||
                  (post.frameThumbnails?.length ?? 0) > 1
                const liked = likedIds.has(post.id)
                const canDelete = Boolean(
                  isSignedIn && (post.authorUid === user?.uid || isAdmin)
                )
                const authorProf = authorProfiles[post.authorUid]
                const authorName = authorProf?.name || post.authorName
                const authorPhoto = authorProf?.photoURL || post.authorPhotoURL
                const authorBorder = authorProf?.border
                  ? borderMap.get(authorProf.border)
                  : undefined
                const authorBadges = authorProf?.badges ?? []
                const isDevAuthor = authorBadges.includes('developer')
                const isAlphaAuthor = authorBadges.includes('alpha')

                return (
                  <article
                    key={post.id}
                    onClick={() => setSelectedPost(post)}
                    onMouseEnter={() => setHoveredGridPostId(post.id)}
                    onMouseLeave={() =>
                      setHoveredGridPostId((prev) => (prev === post.id ? null : prev))
                    }
                    style={{ animationDelay: `${Math.min(index * 40, 320)}ms` }}
                    className="animate-card-stagger-in group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] transition-colors hover:border-[var(--accent)]/60"
                  >
                    <div className="relative">
                      <AnimatedPostPreview
                        thumbnail={post.thumbnail}
                        frameThumbnails={post.frameThumbnails}
                        fps={post.fps}
                        animate={isAnimated}
                        isDrawing={isDrawing}
                        paperStyle={post.paperStyle}
                        alt={post.title}
                        className="aspect-square w-full"
                      />
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {COMMUNITY_MODE_LABELS[post.studioMode]}
                        </span>
                        {post.studioMode === 'drawing' && (post.frameThumbnails?.length ?? 0) > 1 && (
                          <span className="animate-squiggle-tag rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                            Squiggly
                          </span>
                        )}
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleDelete(post)
                          }}
                          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white/90 opacity-0 transition-opacity hover:bg-[#ef4444] group-hover:opacity-100"
                          title="Delete published post"
                          aria-label="Delete published post"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="border-t border-[var(--border)] px-2.5 py-2 sm:px-3.5 sm:py-3">
                      <div className="flex items-center justify-between gap-2">
                        <GridHoverTitle
                          text={post.title}
                          active={hoveredGridPostId === post.id}
                          className="text-[12px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] sm:text-[13px]"
                        />
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0"
                          title={
                            isSignedIn
                              ? liked
                                ? 'Remove heart'
                                : 'Heart this piece'
                              : 'Sign in to heart'
                          }
                        >
                          <PulseHeart
                            className="pulse-heart--bare"
                            liked={liked}
                            count={post.likeCount}
                            size={19}
                            corner={10}
                            likedColor="#ff4d6d"
                            idleColor="var(--text-secondary)"
                            pillColor="transparent"
                            textColor="var(--text-primary)"
                            label={`Heart ${post.title}`}
                            onChange={() => {
                              void handleToggleLike(post)
                            }}
                          />
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2 sm:mt-2.5 sm:gap-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenUserProfile(post.authorUid)
                          }}
                          className={`relative flex shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-85 ${
                            authorBorder ? 'ml-0.5 mr-0.5 h-6 w-6' : 'h-6 w-6'
                          }`}
                          title={`View ${authorName}'s profile`}
                        >
                          {authorPhoto && !failedAvatars[post.id] ? (
                            <img
                              src={authorPhoto}
                              alt={authorName}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedAvatars((prev) => ({ ...prev, [post.id]: true }))
                              }
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                              {authorName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          {authorBorder && (
                            <img
                              src={authorBorder.src}
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={getBorderOverlayStyle(authorBorder, borderTransforms)}
                              className="pointer-events-none absolute max-w-none select-none"
                            />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onOpenUserProfile(post.authorUid)
                              }}
                              className="truncate text-[11px] font-medium leading-tight text-[var(--text-primary)] hover:underline"
                              title={`View ${authorName}'s profile`}
                            >
                              {authorName}
                            </button>
                            {isDevAuthor ? (
                              <span className="dev-badge shrink-0 rounded border px-1 py-[1px] text-[7px] font-semibold tracking-wider uppercase leading-none">
                                Dev
                              </span>
                            ) : isAlphaAuthor ? (
                              <span className="alpha-badge shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1 py-[1px] text-[7px] font-medium tracking-wider text-[var(--text-primary)] uppercase leading-none">
                                Alpha
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] tabular-nums leading-tight text-[var(--text-muted)]">
                            {post.width}×{post.height} · {post.frameCount}f · {formatRelativeTime(post.createdAt)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Lightbox preview modal with threaded comments */}
      {selectedPost && (
        <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-pop-in relative grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl md:grid-cols-12 md:overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg bg-black/65 text-white hover:bg-black/85 md:hidden"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Left: Artwork & details */}
            <div className="flex flex-col md:col-span-7">
              <div className="relative">
                <AnimatedPostPreview
                  thumbnail={selectedPost.thumbnail}
                  frameThumbnails={selectedPost.frameThumbnails}
                  fps={selectedPost.fps}
                  animate={
                    selectedPost.studioMode === 'sprite' ||
                    selectedPost.studioMode === 'animation' ||
                    (selectedPost.frameThumbnails?.length ?? 0) > 1
                  }
                  isDrawing={
                    selectedPost.studioMode === 'drawing' ||
                    selectedPost.studioMode === 'animation'
                  }
                  paperStyle={selectedPost.paperStyle}
                  alt={selectedPost.title}
                  showCheckerOnHover={false}
                  className="h-72 p-6 md:h-96"
                />
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {COMMUNITY_MODE_LABELS[selectedPost.studioMode]}
                  </span>
                  {selectedPost.studioMode === 'drawing' && (selectedPost.frameThumbnails?.length ?? 0) > 1 && (
                    <span className="animate-squiggle-tag rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                      Squiggly
                    </span>
                  )}
                </div>
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  {isSignedIn && user && (
                    <button
                      type="button"
                      onClick={() => setShareChatOpen((v) => !v)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-white transition-colors ${
                        shareChatOpen
                          ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
                          : 'bg-black/65 hover:bg-black/85'
                      }`}
                      title="Share post to Hexel Chat"
                      aria-label="Share post to Hexel Chat"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const shareUrl = `${window.location.origin}/community?post=${encodeURIComponent(selectedPost.id)}`
                      void navigator.clipboard?.writeText(shareUrl)
                      setCopiedPostLink(true)
                      window.setTimeout(() => setCopiedPostLink(false), 1800)
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/65 text-white transition-colors hover:bg-black/85"
                    title="Copy shareable post link"
                    aria-label="Copy shareable post link"
                  >
                    {copiedPostLink ? (
                      <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedPost(selectedPost)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/65 text-white transition-colors hover:bg-black/85"
                    title="View larger preview"
                    aria-label="View larger preview"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Inline Share to Hexel Chat creator picker */}
                {shareChatOpen && isSignedIn && user && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="animate-modal-pop-in absolute top-13 right-3 z-20 w-64 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-2xl"
                  >
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                        Share to Hexel Chat
                      </span>
                      <button
                        type="button"
                        onClick={() => setShareChatOpen(false)}
                        className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        aria-label="Close share menu"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="relative mb-1.5">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={shareSearch}
                        onChange={(e) => setShareSearch(e.target.value)}
                        placeholder="Search creators…"
                        className="h-7 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] pr-2 pl-6.5 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="max-h-44 space-y-0.5 overflow-y-auto">
                      {shareLoading ? (
                        <div className="flex items-center justify-center py-4 text-[11px] text-[var(--text-muted)]">
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          Loading creators…
                        </div>
                      ) : (() => {
                        const q = shareSearch.trim().toLowerCase()
                        const list = q
                          ? shareCreators.filter((c) => c.name.toLowerCase().includes(q))
                          : shareCreators
                        if (list.length === 0) {
                          return (
                            <p className="py-4 text-center text-[11px] text-[var(--text-muted)]">
                              No creators found.
                            </p>
                          )
                        }
                        return list.map((creator) => {
                          const sent = Boolean(sentShareUids[creator.uid])
                          const sending = sendingShareUid === creator.uid
                          return (
                            <button
                              key={creator.uid}
                              type="button"
                              disabled={sent || sending}
                              onClick={() => void handleSharePostToCreator(selectedPost, creator)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-75"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                {creator.photoURL ? (
                                  <img
                                    src={creator.photoURL}
                                    alt={creator.name}
                                    referrerPolicy="no-referrer"
                                    className="h-6 w-6 shrink-0 rounded-full object-cover"
                                  />
                                ) : (
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                                    {creator.name.slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                                <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                                  {creator.name}
                                </span>
                              </span>
                              {sent ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-[#22c55e]">
                                  <Check className="h-3 w-3" />
                                  Sent
                                </span>
                              ) : sending ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--text-muted)]" />
                              ) : (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  <Send className="h-2.5 w-2.5" />
                                  Send
                                </span>
                              )}
                            </button>
                          )
                        })
                      })()}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--border)] p-5">
                {editingPost ? (
                  <div className="flex flex-col gap-2.5">
                    <div>
                      <label className="mb-1 block text-[10px] font-medium text-[var(--text-secondary)]">
                        Title
                      </label>
                      <input
                        autoFocus
                        type="text"
                        maxLength={120}
                        value={draftPostTitle}
                        onChange={(e) => setDraftPostTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSavePostEdit()
                          else if (e.key === 'Escape') setEditingPost(false)
                        }}
                        className="h-8 w-full rounded-lg border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                        <label className="font-medium">Description</label>
                        <span className="tabular-nums text-[var(--text-muted)]">
                          {draftPostCaption.length}/280
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={280}
                        value={draftPostCaption}
                        onChange={(e) => setDraftPostCaption(e.target.value)}
                        placeholder="Add a description…"
                        className="w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    {editPostError && (
                      <p className="text-[11px] text-[#ef4444]">{editPostError}</p>
                    )}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingPost(false)}
                        className="h-7 rounded-lg border border-[var(--border)] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingPost}
                        onClick={() => void handleSavePostEdit()}
                        className="flex h-7 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        <span>{savingPost ? 'Saving…' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">
                            {selectedPost.title}
                          </h2>
                          {isSignedIn && selectedPost.authorUid === user?.uid && (
                            <button
                              type="button"
                              onClick={() => startEditPost(selectedPost)}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              title="Edit title & description"
                              aria-label="Edit post"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <button
                            type="button"
                            onClick={() => {
                              const uid = selectedPost.authorUid
                              setSelectedPost(null)
                              onOpenUserProfile(uid)
                            }}
                            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:underline"
                            title={`View ${authorProfiles[selectedPost.authorUid]?.name || selectedPost.authorName}'s profile`}
                          >
                            {(() => {
                              const prof = authorProfiles[selectedPost.authorUid]
                              const photo = prof?.photoURL || selectedPost.authorPhotoURL
                              const name = prof?.name || selectedPost.authorName
                              const border = prof?.border ? borderMap.get(prof.border) : undefined
                              return (
                                <span
                                  className={`relative flex shrink-0 items-center justify-center ${
                                    border ? 'mx-1 h-5 w-5' : 'h-4 w-4'
                                  }`}
                                >
                                  {photo && !failedAvatars[`modal-${selectedPost.id}`] ? (
                                    <img
                                      src={photo}
                                      alt={name}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setFailedAvatars((prev) => ({
                                          ...prev,
                                          [`modal-${selectedPost.id}`]: true,
                                        }))
                                      }
                                      className="h-full w-full rounded-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-[8px] font-bold text-white">
                                      {name.slice(0, 1).toUpperCase()}
                                    </span>
                                  )}
                                  {border && (
                                    <img
                                      src={border.src}
                                      alt=""
                                      aria-hidden="true"
                                      draggable={false}
                                      style={getBorderOverlayStyle(border, borderTransforms)}
                                      className="pointer-events-none absolute max-w-none select-none"
                                    />
                                  )}
                                </span>
                              )
                            })()}
                            <span>
                              by {authorProfiles[selectedPost.authorUid]?.name || selectedPost.authorName}
                            </span>
                            {authorProfiles[selectedPost.authorUid]?.badges?.includes('developer') ? (
                              <span className="dev-badge rounded border px-1 py-[1px] text-[7px] font-semibold tracking-wider uppercase leading-none">
                                Developer
                              </span>
                            ) : authorProfiles[selectedPost.authorUid]?.badges?.includes('alpha') ? (
                              <span className="alpha-badge rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1 py-[1px] text-[7px] font-medium tracking-wider text-[var(--text-primary)] uppercase leading-none">
                                Alpha
                              </span>
                            ) : null}
                          </button>
                          <span className="text-[var(--border-strong)]">·</span>
                          <span className="tabular-nums">
                            {selectedPost.width}×{selectedPost.height} · {selectedPost.frameCount}f
                          </span>
                        </div>
                      </div>
                      <PulseHeart
                        liked={likedIds.has(selectedPost.id)}
                        count={selectedPost.likeCount}
                        size={20}
                        corner={12}
                        likedColor="#ff4d6d"
                        idleColor="var(--text-secondary)"
                        pillColor="var(--bg-surface)"
                        textColor="var(--text-primary)"
                        label={`Heart ${selectedPost.title}`}
                        onChange={() => {
                          void handleToggleLike(selectedPost)
                        }}
                      />
                    </div>
                    {selectedPost.caption && (
                      <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                        {selectedPost.caption}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Right: Comments, replies & reactions */}
            <div className="md:col-span-5">
              <PostComments
                postId={selectedPost.id}
                postAuthorUid={selectedPost.authorUid}
                postTitle={selectedPost.title}
                user={user}
                onRequestSignIn={onOpenAuth}
                onOpenProfile={(uid) => {
                  setSelectedPost(null)
                  onOpenUserProfile(uid)
                }}
                onClose={() => setSelectedPost(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen high-visibility artwork viewer */}
      {expandedPost && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-6 backdrop-blur-sm"
          onClick={() => setExpandedPost(null)}
        >
          <button
            type="button"
            onClick={() => setExpandedPost(null)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label="Close fullscreen preview"
          >
            <X className="h-5 w-5" />
          </button>

          <div
            className="animate-modal-pop-in flex max-h-[84vh] w-full max-w-5xl items-center justify-center overflow-hidden rounded-2xl border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AnimatedPostPreview
              thumbnail={expandedPost.thumbnail}
              frameThumbnails={expandedPost.frameThumbnails}
              fps={expandedPost.fps}
              animate={
                expandedPost.studioMode === 'sprite' ||
                expandedPost.studioMode === 'animation' ||
                (expandedPost.frameThumbnails?.length ?? 0) > 1
              }
              isDrawing={
                expandedPost.studioMode === 'drawing' ||
                expandedPost.studioMode === 'animation'
              }
              paperStyle={expandedPost.paperStyle}
              alt={expandedPost.title}
              className="h-[min(78vh,760px)] w-full p-4"
            />
          </div>

          <div
            className="mt-3 flex items-center gap-3 text-xs text-white/80"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-semibold text-white">{expandedPost.title}</span>
            <span className="text-white/40">·</span>
            <span className="tabular-nums">
              {expandedPost.width}×{expandedPost.height} · {expandedPost.frameCount}f
            </span>
          </div>
        </div>
      )}

      {/* Delete showcase post confirmation modal */}
      {pendingDeletePost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setPendingDeletePost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete showcase post"
            className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Delete showcase post?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    &ldquo;{pendingDeletePost.title}&rdquo;
                  </span>{' '}
                  will be removed from the Community showcase. You can undo right after deleting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeletePost(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Cancel delete"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeletePost(null)}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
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
      {undoPostToast && (
        <div
          key={undoPostToast.id}
          className="fixed bottom-5 left-1/2 z-50 w-[min(92vw,360px)] -translate-x-1/2 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 text-xs text-[var(--text-primary)]">
              Deleted{' '}
              <span className="font-semibold">&ldquo;{undoPostToast.post.title}&rdquo;</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndoDelete}
                className="flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteTimerRef.current !== null) {
                    window.clearTimeout(deleteTimerRef.current)
                    deleteTimerRef.current = null
                  }
                  if (pendingCommitPostRef.current) {
                    void deleteCommunityPost(pendingCommitPostRef.current.id).catch(() => {})
                    pendingCommitPostRef.current = null
                  }
                  setUndoPostToast(null)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Dismiss undo notification"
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

      <ScrollToTopButton scrollRef={mainRef} />

      {/* Mobile bottom tab bar */}
      <AppNavTabs
        active="community"
        onGoProjects={onGoProjects}
        onGoCommunity={() => {}}
        onGoMinigames={onGoMinigames}
        onGoProfile={() => (user && user.provider === 'google' ? onOpenUserProfile(user.uid) : onOpenAuth())}
        variant="mobile"
      />
    </div>
  )
}
