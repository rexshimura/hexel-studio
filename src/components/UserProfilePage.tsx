import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  FolderKanban,
  Globe,
  Heart,
  Link2,
  Moon,
  Pencil,
  Sun,
  X,
} from 'lucide-react'
import { updateProfile } from 'firebase/auth'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import type { UserProfile } from '@/components/AuthModal'
import { NotificationsBell } from '@/components/NotificationsBell'
import { PostComments } from '@/components/PostComments'
import PulseHeart from '@/components/PulseHeart'
import {
  COMMUNITY_MODE_LABELS,
  listUserCommunityPosts,
  loadLikedPostIds,
  toggleCommunityPostLike,
  type CommunityPost,
  type CommunityPostMode,
} from '@/io/communityPosts'
import { getPublicProfile, upsertPublicProfile, type PublicProfile } from '@/io/notificationsAndProfiles'
import { auth } from '@/lib/firebase'
import { useEditorStore } from '@/store/useEditorStore'

interface UserProfilePageProps {
  profileUid: string
  user: UserProfile | null
  onGoProjects: () => void
  onGoCommunity: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onNameUpdated: (nextName: string) => void
  onOpenProfile: (uid: string) => void
  onOpenPostFromNotif: (postId: string) => void
}

export function UserProfilePage({
  profileUid,
  user,
  onGoProjects,
  onGoCommunity,
  onBackToLanding,
  onOpenAuth,
  onNameUpdated,
  onOpenProfile,
  onOpenPostFromNotif,
}: UserProfilePageProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)

  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null)
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [modeFilter, setModeFilter] = useState<'all' | CommunityPostMode>('all')
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [savingName, setSavingName] = useState(false)

  const isOwnProfile = Boolean(user && user.provider === 'google' && user.uid === profileUid)
  const isSignedIn = Boolean(user && user.provider === 'google')

  const load = useCallback(async () => {
    setLoading(true)
    setAvatarFailed(false)
    try {
      const [prof, userPosts] = await Promise.all([
        getPublicProfile(profileUid),
        listUserCommunityPosts(profileUid),
      ])
      setPublicProfile(prof)
      setPosts(userPosts)
      if (user?.uid && userPosts.length > 0) {
        const liked = await loadLikedPostIds(
          userPosts.map((p) => p.id),
          user.uid
        )
        setLikedIds(liked)
      } else {
        setLikedIds(new Set())
      }
    } finally {
      setLoading(false)
    }
  }, [profileUid, user?.uid])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selectedPost) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPost(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedPost])

  const displayName =
    (isOwnProfile ? user?.name : publicProfile?.name) ||
    posts[0]?.authorName ||
    'Creator'
  const displayPhoto =
    (isOwnProfile ? user?.photoURL : publicProfile?.photoURL) ||
    posts[0]?.authorPhotoURL ||
    ''

  const totalHearts = useMemo(
    () => posts.reduce((sum, p) => sum + p.likeCount, 0),
    [posts]
  )

  const filteredPosts = useMemo(
    () => (modeFilter === 'all' ? posts : posts.filter((p) => p.studioMode === modeFilter)),
    [posts, modeFilter]
  )

  const handleCopyProfileLink = () => {
    const url = `${window.location.origin}/u/${encodeURIComponent(profileUid)}`
    void navigator.clipboard?.writeText(url)
    setCopiedLink(true)
    window.setTimeout(() => setCopiedLink(false), 1800)
  }

  const handleSaveName = async () => {
    const clean = draftName.trim().slice(0, 40)
    if (!clean || !user) {
      setEditingName(false)
      return
    }
    setSavingName(true)
    try {
      if (auth?.currentUser) {
        await updateProfile(auth.currentUser, { displayName: clean })
      }
      await upsertPublicProfile({ uid: user.uid, name: clean, photoURL: user.photoURL })
      onNameUpdated(clean)
      setPublicProfile((prev) =>
        prev ? { ...prev, name: clean } : { uid: user.uid, name: clean, photoURL: user.photoURL || '', updatedAt: Date.now() }
      )
      setEditingName(false)
    } finally {
      setSavingName(false)
    }
  }

  const handleToggleLike = async (post: CommunityPost) => {
    if (!isSignedIn) {
      onOpenAuth()
      return
    }
    const wasLiked = likedIds.has(post.id)
    const delta = wasLiked ? -1 : 1
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (wasLiked) next.delete(post.id)
      else next.add(post.id)
      return next
    })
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
      setLikedIds((prev) => {
        const next = new Set(prev)
        if (wasLiked) next.add(post.id)
        else next.delete(post.id)
        return next
      })
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likeCount: Math.max(0, p.likeCount - delta) } : p))
      )
    }
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header matching Projects & Community */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToLanding}
            className="flex items-center gap-2 rounded-lg py-1 pr-1.5 text-left transition-opacity hover:opacity-80"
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
            1.2.0
          </span>

          <div className="ml-2 flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={onGoProjects}
              className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Projects</span>
            </button>
            <button
              type="button"
              onClick={onGoCommunity}
              className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Community</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isSignedIn && user && (
            <NotificationsBell
              uid={user.uid}
              onOpenPost={onOpenPostFromNotif}
              onOpenProfile={onOpenProfile}
            />
          )}
          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Sign in
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-6xl">
          <button
            type="button"
            onClick={onGoCommunity}
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Community</span>
          </button>

          {/* Profile header card */}
          <div className="mb-6 flex flex-col gap-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {displayPhoto && !avatarFailed ? (
                <img
                  src={displayPhoto}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-16 w-16 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-2xl font-bold text-white">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}

              <div>
                {editingName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      autoFocus
                      type="text"
                      maxLength={40}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveName()
                        else if (e.key === 'Escape') setEditingName(false)
                      }}
                      className="h-8 rounded-lg border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 text-sm font-semibold text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingName}
                      onClick={() => void handleSaveName()}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white"
                      aria-label="Save name"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                      {displayName}
                    </h1>
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(displayName)
                          setEditingName(true)
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        title="Edit display name"
                        aria-label="Edit display name"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                  <span className="tabular-nums">
                    <strong className="font-semibold text-[var(--text-primary)]">{posts.length}</strong>{' '}
                    published post{posts.length === 1 ? '' : 's'}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Heart className="h-3 w-3 fill-[#ff4d6d] text-[#ff4d6d]" />
                    <strong className="font-semibold text-[var(--text-primary)]">{totalHearts}</strong>{' '}
                    heart{totalHearts === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Link copied' : 'Share profile'}</span>
              </button>
            </div>
          </div>

          {/* Filter pills */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Published works
            </h2>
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
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-60 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]"
                />
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] py-16 text-center text-xs text-[var(--text-muted)]">
              {posts.length === 0
                ? `${displayName} hasn't published anything yet.`
                : 'No posts in this category.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {filteredPosts.map((post, index) => {
                const isDrawing = post.studioMode === 'drawing' || post.studioMode === 'animation'
                const isAnimated = post.studioMode === 'sprite' || post.studioMode === 'animation'
                const liked = likedIds.has(post.id)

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
                        className="h-44 p-3"
                      />
                      <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {COMMUNITY_MODE_LABELS[post.studioMode]}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] p-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {post.title}
                        </div>
                        <div className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
                          {post.width}×{post.height} · {post.frameCount}f
                        </div>
                      </div>
                      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                        <PulseHeart
                          liked={liked}
                          count={post.likeCount}
                          size={16}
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
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Post lightbox with comments */}
      {selectedPost && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedPost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-pop-in relative grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl md:grid-cols-12 md:overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg bg-black/65 text-white md:hidden"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>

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
                  className="h-72 p-6 md:h-96"
                />
                <span className="absolute top-3 left-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {COMMUNITY_MODE_LABELS[selectedPost.studioMode]}
                </span>
              </div>

              <div className="border-t border-[var(--border)] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {selectedPost.title}
                    </h2>
                    <div className="mt-1 text-xs text-[var(--text-secondary)]">
                      by {selectedPost.authorName} · {selectedPost.width}×{selectedPost.height} ·{' '}
                      {selectedPost.frameCount}f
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
              </div>
            </div>

            <div className="md:col-span-5">
              <PostComments
                postId={selectedPost.id}
                postTitle={selectedPost.title}
                postAuthorUid={selectedPost.authorUid}
                user={user}
                onRequestSignIn={onOpenAuth}
                onOpenProfile={(uid) => {
                  setSelectedPost(null)
                  onOpenProfile(uid)
                }}
                onClose={() => setSelectedPost(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
