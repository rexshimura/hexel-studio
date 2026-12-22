import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  FolderKanban,
  Globe,
  Link2,
  Maximize2,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import type { UserProfile } from '@/components/AuthModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { NotificationsBell } from '@/components/NotificationsBell'
import { PostComments } from '@/components/PostComments'
import PulseHeart from '@/components/PulseHeart'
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
import { getPublicProfilesMap, type PublicProfile } from '@/io/notificationsAndProfiles'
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

interface CommunityGalleryProps {
  user: UserProfile | null
  initialPostId?: string | null
  onClearInitialPost?: () => void
  onGoProjects: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onOpenProfile: () => void
  onOpenUserProfile: (uid: string) => void
  onOpenFeedback: () => void
  onOpenTokens?: () => void
  onCreateNew: () => void
}

type ModeFilter = 'all' | CommunityPostMode
type SortMode = 'newest' | 'popular'

export function CommunityGallery({
  user,
  initialPostId,
  onClearInitialPost,
  onGoProjects,
  onBackToLanding,
  onOpenAuth,
  onOpenProfile,
  onOpenUserProfile,
  onOpenFeedback,
  onOpenTokens,
  onCreateNew,
}: CommunityGalleryProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const { borderMap, transforms: borderTransforms } = useBorderConfig()

  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [authorProfiles, setAuthorProfiles] = useState<Record<string, PublicProfile>>({})
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null)
  const [expandedPost, setExpandedPost] = useState<CommunityPost | null>(null)
  const [editingPost, setEditingPost] = useState(false)
  const [draftPostTitle, setDraftPostTitle] = useState('')
  const [draftPostCaption, setDraftPostCaption] = useState('')
  const [savingPost, setSavingPost] = useState(false)
  const [editPostError, setEditPostError] = useState<string | null>(null)
  const [copiedPostLink, setCopiedPostLink] = useState(false)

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

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = posts.filter((p) => {
      if (modeFilter !== 'all' && p.studioMode !== modeFilter) return false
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
    return filtered
  }, [posts, modeFilter, sortMode, searchQuery])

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

  const handleDelete = async (post: CommunityPost) => {
    await deleteCommunityPost(post.id).catch(() => {})
    setPosts((prev) => prev.filter((p) => p.id !== post.id))
    if (selectedPost?.id === post.id) setSelectedPost(null)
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
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header matching HomeScreen */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-6">
        <div className="flex items-center gap-2">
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
          <span className="alpha-badge rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1.5 py-0.5 text-[9px] font-normal tracking-widest text-[var(--text-primary)] uppercase leading-none">
            Alpha
          </span>
          <span className="text-[10px] font-medium tabular-nums text-[var(--text-muted)] leading-none">
            1.3.4
          </span>

          {/* Projects | Community tab switcher */}
          <div className="ml-2 flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={onGoProjects}
              className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Projects</span>
            </button>
            <button
              type="button"
              className="flex h-7 items-center gap-1.5 rounded-md bg-[var(--bg-active)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Community</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPosts()}
            disabled={loading}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
            title="Refresh community posts"
            aria-label="Refresh community posts"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isSignedIn && user && (
            <HexTokenBadge uid={user.uid} onClick={onOpenTokens} />
          )}

          <button
            type="button"
            onClick={onOpenFeedback}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title={theme === 'dark' ? 'Switch to light mode (Alt+P)' : 'Switch to dark mode (Alt+P)'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isSignedIn && user ? (
            <button
              type="button"
              onClick={onOpenProfile}
              className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] py-1 pr-2.5 pl-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] sm:inline-flex"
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
              <span className="max-w-28 truncate text-xs font-medium text-[var(--text-primary)]">
                {user.name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:inline-flex"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={onCreateNew}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <main className="flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3">
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Community showcase
              </h1>
              <span className="text-xs text-[var(--text-muted)]">
                Published pixel art &amp; drawings
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
                {(['all', 'pixel', 'sprite', 'drawing', 'animation'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                      modeFilter === m
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m === 'all' ? 'All' : COMMUNITY_MODE_LABELS[m]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSortMode('newest')}
                  className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    sortMode === 'newest'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Newest
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode('popular')}
                  className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    sortMode === 'popular'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Most hearted
                </button>
              </div>

              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search posts…"
                  className="h-8 w-48 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] pr-7 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-4 text-xs text-[var(--text-primary)]">
              {error}
            </div>
          )}

          {loading ? (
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
          ) : filteredPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] py-16 text-center">
              <Globe className="h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                {posts.length === 0 ? 'No published works yet' : 'No matching posts'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {posts.length === 0
                  ? 'Go to Projects and click Publish on any sprite or drawing to share it here.'
                  : 'Try another filter or search term.'}
              </p>
              <button
                type="button"
                onClick={onGoProjects}
                className="mt-4 h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Go to Projects
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {filteredPosts.map((post, index) => {
                const isDrawing = post.studioMode === 'drawing' || post.studioMode === 'animation'
                const isAnimated = post.studioMode === 'sprite' || post.studioMode === 'animation'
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
                      <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {COMMUNITY_MODE_LABELS[post.studioMode]}
                      </span>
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

                    <div className="border-t border-[var(--border)] px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                          {post.title}
                        </div>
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
                            liked={liked}
                            count={post.likeCount}
                            size={15}
                            corner={10}
                            likedColor="#ff4d6d"
                            idleColor="var(--text-secondary)"
                            pillColor="var(--bg-surface)"
                            textColor="var(--text-primary)"
                            label={`Heart ${post.title}`}
                            onChange={() => {
                              void handleToggleLike(post)
                            }}
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2.5">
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
                    selectedPost.studioMode === 'animation'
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
                <span className="absolute top-3 left-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {COMMUNITY_MODE_LABELS[selectedPost.studioMode]}
                </span>
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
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
                expandedPost.studioMode === 'animation'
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
    </div>
  )
}
