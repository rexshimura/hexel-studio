import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Flame,
  FolderKanban,
  Globe,
  Grid3x3,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Maximize2,
  MessageSquare,
  Moon,
  Palette,
  Pencil,
  Plus,
  Sun,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { updateProfile } from 'firebase/auth'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import { AppNavTabs } from '@/components/AppNavTabs'
import type { UserProfile } from '@/components/AuthModal'
import { CustomizeProfileModal } from '@/components/CustomizeProfileModal'
import { DailyLoginButton } from '@/components/DailyLoginModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { MobileHeaderMenu } from '@/components/MobileHeaderMenu'
import { NotificationsBell } from '@/components/NotificationsBell'
import { PostComments } from '@/components/PostComments'
import { ProfileBackground } from '@/components/ProfileBackground'
import PulseHeart from '@/components/PulseHeart'
import { ScrollToTopButton } from '@/components/ScrollToTopButton'
import {
  COMMUNITY_MODE_LABELS,
  listUserCommunityPosts,
  loadLikedPostIds,
  toggleCommunityPostLike,
  type CommunityPost,
  type CommunityPostMode,
} from '@/io/communityPosts'
import {
  followUser,
  getPublicProfile,
  listFollowers,
  listFollowing,
  subscribeToPublicProfile,
  unfollowUser,
  updatePublicProfileBio,
  updatePublicProfileCosmetics,
  upsertPublicProfile,
  type FollowEntry,
  type PublicProfile,
} from '@/io/notificationsAndProfiles'
import { auth } from '@/lib/firebase'
import { useEditorStore } from '@/store/useEditorStore'
import {
  DEFAULT_PROFILE_BANNER,
  PROFILE_BANNER_MAP,
  getBorderOverlayStyle,
  useBorderConfig,
} from '@/utils/profileCosmetics'

function AnimatedCount({ value, duration = 650 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0)
  const prevRef = useRef(0)

  useEffect(() => {
    const start = prevRef.current
    const end = value
    if (start === end) return
    const startTime = performance.now()
    let rafId = 0

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const current = Math.round(start + (end - start) * eased)
      setDisplay(current)
      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        prevRef.current = end
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [value, duration])

  return <>{display.toLocaleString()}</>
}

interface UserProfilePageProps {
  profileUid: string
  user: UserProfile | null
  onGoProjects: () => void
  onGoCommunity: () => void
  onGoMinigames?: () => void
  onCreateNew?: () => void
  onSignOut?: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onNameUpdated: (nextName: string) => void
  onOpenProfile: (uid: string) => void
  onOpenAccountMenu?: (rect: DOMRect) => void
  onOpenPostFromNotif: (postId: string) => void
  onOpenFeedback?: () => void
  onOpenTokens?: () => void
}

export function UserProfilePage({
  profileUid,
  user,
  onGoProjects,
  onGoCommunity,
  onGoMinigames,
  onCreateNew,
  onSignOut,
  onBackToLanding,
  onOpenAuth,
  onNameUpdated,
  onOpenProfile,
  onOpenAccountMenu,
  onOpenPostFromNotif,
  onOpenFeedback,
  onOpenTokens,
}: UserProfilePageProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)

  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null)
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [followers, setFollowers] = useState<FollowEntry[]>([])
  const [following, setFollowing] = useState<FollowEntry[]>([])
  const [myFollowingIds, setMyFollowingIds] = useState<Set<string>>(new Set())
  const [myFollowerIds, setMyFollowerIds] = useState<Set<string>>(new Set())
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [modeFilter, setModeFilter] = useState<'all' | CommunityPostMode>('all')
  const [layoutMode, setLayoutMode] = useState<'cards' | 'grid'>(() => {
    try {
      return window.localStorage.getItem('hexel-profile-layout') === 'cards' ? 'cards' : 'grid'
    } catch {
      return 'grid'
    }
  })

  const updateLayoutMode = (next: 'cards' | 'grid') => {
    setLayoutMode(next)
    try {
      window.localStorage.setItem('hexel-profile-layout', next)
    } catch {
      // Ignore storage quota / privacy errors
    }
  }
  const mainRef = useRef<HTMLElement>(null)
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null)
  const [expandedPost, setExpandedPost] = useState<CommunityPost | null>(null)
  const [copiedPostLink, setCopiedPostLink] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false)
  const [myPublicProfile, setMyPublicProfile] = useState<PublicProfile | null>(null)
  const [failedListAvatars, setFailedListAvatars] = useState<Record<string, boolean>>({})
  const [copiedLink, setCopiedLink] = useState(false)

  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [savingName, setSavingName] = useState(false)

  const [editingBio, setEditingBio] = useState(false)
  const [draftBio, setDraftBio] = useState('')
  const [savingBio, setSavingBio] = useState(false)

  const [busyFollowUid, setBusyFollowUid] = useState<string | null>(null)
  const [followHovered, setFollowHovered] = useState(false)
  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [bannerLoaded, setBannerLoaded] = useState(false)
  const bannerImgRef = useRef<HTMLImageElement | null>(null)
  const { borderMap, transforms: borderTransforms } = useBorderConfig()

  const isOwnProfile = Boolean(user && user.provider === 'google' && user.uid === profileUid)
  const isSignedIn = Boolean(user && user.provider === 'google')

  const load = useCallback(async () => {
    setLoading(true)
    setAvatarFailed(false)
    setEditingName(false)
    setEditingBio(false)
    setListModal(null)
    try {
      const [prof, userPosts, fwers, fwing] = await Promise.all([
        getPublicProfile(profileUid),
        listUserCommunityPosts(profileUid),
        listFollowers(profileUid),
        listFollowing(profileUid),
      ])
      if (prof) setPublicProfile(prof)
      setPosts(userPosts)
      setFollowers(fwers)
      setFollowing(fwing)

      if (user?.uid) {
        const [liked, myFwing, myFwers, myProf] = await Promise.all([
          userPosts.length > 0
            ? loadLikedPostIds(
                userPosts.map((p) => p.id),
                user.uid
              )
            : Promise.resolve(new Set<string>()),
          user.uid === profileUid ? Promise.resolve(fwing) : listFollowing(user.uid),
          user.uid === profileUid ? Promise.resolve(fwers) : listFollowers(user.uid),
          user.uid === profileUid ? Promise.resolve(prof) : getPublicProfile(user.uid),
        ])
        setLikedIds(liked)
        setMyFollowingIds(new Set(myFwing.map((x) => x.uid)))
        setMyFollowerIds(new Set(myFwers.map((x) => x.uid)))
        if (myProf) setMyPublicProfile(myProf)
      } else {
        setLikedIds(new Set())
        setMyFollowingIds(new Set())
        setMyFollowerIds(new Set())
        setMyPublicProfile(null)
      }
    } finally {
      setLoading(false)
    }
  }, [profileUid, user?.uid])

  // Keep profile synced live and recover automatically if initial getDoc misses transiently
  useEffect(() => {
    setPublicProfile(null)
    const unsub = subscribeToPublicProfile(profileUid, (prof) => {
      if (prof) setPublicProfile(prof)
    })
    return () => unsub?.()
  }, [profileUid])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selectedPost && !listModal && !expandedPost) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (expandedPost) setExpandedPost(null)
        else if (listModal) setListModal(null)
        else setSelectedPost(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedPost, listModal, expandedPost])

  const displayName =
    (isOwnProfile ? user?.name : publicProfile?.name) ||
    posts[0]?.authorName ||
    'Creator'

  useEffect(() => {
    document.title = `${displayName} on Hexel`
    return () => {
      document.title = 'Hexel — Sprite & Paint Maker Studio'
    }
  }, [displayName])
  const displayPhoto =
    (isOwnProfile ? user?.photoURL : publicProfile?.photoURL) ||
    posts[0]?.authorPhotoURL ||
    ''
  const displayBio = publicProfile?.bio || ''
  const badges = publicProfile?.badges ?? []
  const hasAlphaBadge = badges.includes('alpha')
  const hasDeveloperBadge = badges.includes('developer')
  const activeBorderDef = !loading ? borderMap.get(publicProfile?.border || '') : undefined
  const activeBannerDef = PROFILE_BANNER_MAP.get(publicProfile?.banner || '') ?? DEFAULT_PROFILE_BANNER

  useEffect(() => {
    if (!loading && bannerImgRef.current?.complete && bannerImgRef.current.naturalWidth > 0) {
      setBannerLoaded(true)
    } else {
      setBannerLoaded(false)
    }
  }, [activeBannerDef.src, loading])

  const totalHearts = useMemo(
    () => posts.reduce((sum, p) => sum + p.likeCount, 0),
    [posts]
  )

  const filteredPosts = useMemo(
    () => (modeFilter === 'all' ? posts : posts.filter((p) => p.studioMode === modeFilter)),
    [posts, modeFilter]
  )

  const isFollowingProfile = isSignedIn && myFollowingIds.has(profileUid)
  const profileFollowsMe = isSignedIn && myFollowerIds.has(profileUid)
  const isMutual = isFollowingProfile && profileFollowsMe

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
        prev
          ? { ...prev, name: clean }
          : {
              uid: user.uid,
              name: clean,
              photoURL: user.photoURL || '',
              bio: '',
              badges: [],
              border: '',
              banner: '',
              bannerColor: '',
              background: '',
              updatedAt: Date.now(),
            }
      )
      setEditingName(false)
    } finally {
      setSavingName(false)
    }
  }

  const handleSaveBio = async () => {
    if (!user) {
      setEditingBio(false)
      return
    }
    const clean = draftBio.trim().slice(0, 160)
    setSavingBio(true)
    try {
      await updatePublicProfileBio({
        uid: user.uid,
        name: displayName,
        photoURL: user.photoURL,
        bio: clean,
      })
      setPublicProfile((prev) =>
        prev
          ? { ...prev, bio: clean }
          : {
              uid: user.uid,
              name: displayName,
              photoURL: user.photoURL || '',
              bio: clean,
              badges: [],
              border: '',
              banner: '',
              bannerColor: '',
              background: '',
              updatedAt: Date.now(),
            }
      )
      setEditingBio(false)
    } finally {
      setSavingBio(false)
    }
  }

  const handleSaveCosmetics = async (next: {
    border: string
    banner: string
    bannerColor: string
    background: string
  }) => {
    if (!user) return
    await updatePublicProfileCosmetics({
      uid: user.uid,
      name: displayName,
      photoURL: user.photoURL,
      border: next.border,
      banner: next.banner,
      bannerColor: next.bannerColor,
      background: next.background,
    })
    setPublicProfile((prev) =>
      prev
        ? {
            ...prev,
            border: next.border,
            banner: next.banner,
            bannerColor: next.bannerColor,
            background: next.background,
          }
        : {
            uid: user.uid,
            name: displayName,
            photoURL: user.photoURL || '',
            bio: displayBio,
            badges,
            border: next.border,
            banner: next.banner,
            bannerColor: next.bannerColor,
            background: next.background,
            updatedAt: Date.now(),
          }
    )
  }

  const handleToggleFollow = async (target: { uid: string; name: string; photoURL?: string }) => {
    if (!isSignedIn || !user) {
      onOpenAuth()
      return
    }
    if (target.uid === user.uid || busyFollowUid === target.uid) return

    const wasFollowing = myFollowingIds.has(target.uid)
    setBusyFollowUid(target.uid)

    // Optimistic update
    setMyFollowingIds((prev) => {
      const next = new Set(prev)
      if (wasFollowing) next.delete(target.uid)
      else next.add(target.uid)
      return next
    })
    if (target.uid === profileUid) {
      setFollowers((prev) => {
        if (wasFollowing) return prev.filter((x) => x.uid !== user.uid)
        if (prev.some((x) => x.uid === user.uid)) return prev
        return [
          {
            uid: user.uid,
            name: user.name,
            photoURL: user.photoURL || '',
            createdAt: Date.now(),
          },
          ...prev,
        ]
      })
    } else if (isOwnProfile) {
      setFollowing((prev) => {
        if (wasFollowing) return prev.filter((x) => x.uid !== target.uid)
        if (prev.some((x) => x.uid === target.uid)) return prev
        return [
          {
            uid: target.uid,
            name: target.name,
            photoURL: target.photoURL || '',
            createdAt: Date.now(),
          },
          ...prev,
        ]
      })
    }

    try {
      if (wasFollowing) {
        await unfollowUser(target.uid)
      } else {
        await followUser(target)
      }
    } catch {
      // Revert on failure
      setMyFollowingIds((prev) => {
        const next = new Set(prev)
        if (wasFollowing) next.add(target.uid)
        else next.delete(target.uid)
        return next
      })
      if (target.uid === profileUid) {
        setFollowers((prev) => {
          if (wasFollowing) {
            return [
              {
                uid: user.uid,
                name: user.name,
                photoURL: user.photoURL || '',
                createdAt: Date.now(),
              },
              ...prev,
            ]
          }
          return prev.filter((x) => x.uid !== user.uid)
        })
      }
    } finally {
      setBusyFollowUid(null)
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

  const activeList = listModal === 'followers' ? followers : listModal === 'following' ? following : []

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {!loading && publicProfile?.background && (
        <ProfileBackground
          backgroundId={publicProfile.background}
          scrimOpacity={0.42}
          className="fixed inset-0 z-0"
        />
      )}
      {/* Header matching Projects & Community */}
      <header className="relative z-30 shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)]/95 backdrop-blur-sm">
        <div className="relative flex h-14 items-center justify-between gap-2 px-3.5 md:px-6">
          {/* Mobile Left: [+] New Project button */}
          <button
            type="button"
            onClick={onCreateNew ?? onGoProjects}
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
              onGoCommunity={onGoCommunity}
              onGoMinigames={onGoMinigames ?? onGoCommunity}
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
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
                title="Send feedback"
                aria-label="Send feedback"
              >
                <MessageSquare className="h-4 w-4" />
              </button>
            )}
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
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          {isSignedIn && user ? (
            <button
              type="button"
              onClick={(e) => {
                if (onOpenAccountMenu) {
                  onOpenAccountMenu(e.currentTarget.getBoundingClientRect())
                } else {
                  onOpenProfile(user.uid)
                }
              }}
              className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] py-1 pr-2.5 pl-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] sm:inline-flex"
              title="Account menu"
            >
              {(() => {
                const myBorderId = (isOwnProfile ? publicProfile?.border : myPublicProfile?.border) || ''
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
              className="hidden h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] md:inline-flex"
            >
              Sign in
            </button>
          )}

          <MobileHeaderMenu
            user={user}
            onOpenAuth={onOpenAuth}
            onViewProfile={onOpenProfile}
            onOpenFeedback={onOpenFeedback ?? (() => {})}
            onOpenTokens={onOpenTokens}
            onSignOut={onSignOut ?? (() => {})}
          />
        </div>
        </div>
      </header>

      <main ref={mainRef} className="relative z-10 flex-1 overflow-y-auto px-3.5 py-5 pb-24 md:px-6 md:py-8 md:pb-12">
        <div className="mx-auto max-w-6xl">
          {/* Profile header card (frosted surface keeps text razor-sharp over animated backgrounds) */}
          <div
            className={`mb-7 rounded-2xl border border-[var(--border)] backdrop-blur-md ${
              !loading && publicProfile?.background
                ? 'bg-[var(--bg-panel)]/90 shadow-lg'
                : 'bg-[var(--bg-panel)]/75'
            }`}
          >
            <div className="relative h-36 w-full overflow-hidden rounded-t-2xl bg-[var(--bg-surface)] sm:h-64 md:h-72">
              {loading ? (
                <div
                  aria-label="Loading profile banner"
                  className="h-full w-full animate-pulse bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-hover)] to-[var(--bg-surface)]"
                />
              ) : (
                <>
                  {!bannerLoaded && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 animate-pulse bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-hover)] to-[var(--bg-surface)]"
                    />
                  )}
                  <img
                    ref={bannerImgRef}
                    src={activeBannerDef.src}
                    alt={activeBannerDef.name}
                    onLoad={() => setBannerLoaded(true)}
                    className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                      bannerLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  {publicProfile?.bannerColor && (
                    <>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundColor: publicProfile.bannerColor,
                          mixBlendMode: 'color',
                          opacity: 0.85,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundColor: publicProfile.bannerColor,
                          mixBlendMode: 'multiply',
                          opacity: 0.35,
                        }}
                      />
                    </>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 to-transparent" />

                  {/* Mobile banner overlay: Streak (upper-left) & Customize / Share icons (upper-right) */}
                  {(publicProfile?.drawStreak ?? 0) > 0 && (
                    <span
                      className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-black/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300 backdrop-blur-sm sm:hidden"
                      title="Consecutive days drawing or creating in Hexel"
                    >
                      <Flame className="h-3 w-3 shrink-0" />
                      <span>{publicProfile?.drawStreak}d</span>
                    </span>
                  )}

                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 sm:hidden">
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => setCustomizeOpen(true)}
                        aria-label="Customize profile"
                        title="Customize profile"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white backdrop-blur-sm transition-colors active:bg-black/80"
                      >
                        <Palette className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyProfileLink}
                      aria-label="Share profile"
                      title="Share profile"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white backdrop-blur-sm transition-colors active:bg-black/80"
                    >
                      {copiedLink ? (
                        <Check className="h-4 w-4 text-[#4ade80]" />
                      ) : (
                        <Link2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-3 px-4 pb-4 pt-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-6 sm:pb-5 sm:pt-3">
              <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:gap-5">
                {/* Avatar with optional custom border frame (only avatar overlaps banner edge) */}
                <div
                  className={`relative h-[72px] w-[72px] shrink-0 sm:h-28 sm:w-28 ${
                    activeBannerDef ? '-mt-7 sm:-mt-10' : ''
                  }`}
                >
                  {displayPhoto && !avatarFailed ? (
                    <img
                      src={displayPhoto}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className={`h-full w-full rounded-full bg-[var(--bg-app)] object-cover ${
                        activeBorderDef
                          ? 'ring-2 ring-[var(--bg-app)]'
                          : 'ring-2 ring-[var(--accent)]/40 ring-offset-2 ring-offset-[var(--bg-app)]'
                      }`}
                    />
                  ) : (
                    <span
                      className={`flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-4xl font-bold text-white ${
                        activeBorderDef
                          ? 'ring-2 ring-[var(--bg-app)]'
                          : 'ring-2 ring-[var(--accent)]/40 ring-offset-2 ring-offset-[var(--bg-app)]'
                      }`}
                    >
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  {activeBorderDef && (
                    <img
                      src={activeBorderDef.src}
                      alt={`${activeBorderDef.name} border`}
                      className="pointer-events-none absolute max-w-none select-none object-contain"
                      style={getBorderOverlayStyle(activeBorderDef, borderTransforms)}
                    />
                  )}
                </div>

                {/* Identity, inline stats & Bio */}
                <div className="min-w-0 flex-1">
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
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                        aria-label="Cancel name edit"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h1 className="text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                        {displayName}
                      </h1>
                      {loading ? (
                        <div className="inline-flex items-center gap-1" aria-label="Loading badges">
                          <span className="h-[16px] w-12 animate-pulse rounded bg-[var(--bg-surface)] sm:h-[18px] sm:w-16" />
                          <span className="h-[16px] w-10 animate-pulse rounded bg-[var(--bg-surface)] sm:h-[18px] sm:w-12" />
                        </div>
                      ) : (
                        <>
                      {hasDeveloperBadge && (
                        <div className="group/badge relative inline-flex">
                          <span
                            tabIndex={0}
                            className="dev-badge cursor-default rounded border px-1 py-0.5 text-[7px] font-semibold tracking-wider uppercase leading-none outline-none sm:px-1.5 sm:text-[9px] sm:tracking-widest"
                          >
                            <span className="sm:hidden">Dev</span>
                            <span className="hidden sm:inline">Developer</span>
                          </span>
                          <div
                            role="tooltip"
                            className="pointer-events-none absolute top-full left-0 z-30 mt-2 w-56 origin-top-left scale-95 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3 opacity-0 shadow-2xl transition-all duration-150 group-hover/badge:scale-100 group-hover/badge:opacity-100 group-focus-within/badge:scale-100 group-focus-within/badge:opacity-100"
                          >
                            <div className="flex items-center gap-2">
                              <span className="dev-badge rounded border px-1.5 py-0.5 text-[8px] font-semibold tracking-widest uppercase leading-none">
                                Developer
                              </span>
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                Hexel Developer
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                              Exclusive to the creator and maintainer of Hexel Studio.
                            </p>
                          </div>
                        </div>
                      )}
                      {hasAlphaBadge && (
                        <div className="group/badge relative inline-flex">
                          <span
                            tabIndex={0}
                            className="alpha-badge cursor-default rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1 py-0.5 text-[7px] font-medium tracking-wider text-[var(--text-primary)] uppercase leading-none outline-none sm:px-1.5 sm:text-[9px] sm:tracking-widest"
                          >
                            Alpha
                          </span>
                          <div
                            role="tooltip"
                            className="pointer-events-none absolute top-full left-0 z-30 mt-2 w-56 origin-top-left scale-95 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3 opacity-0 shadow-2xl transition-all duration-150 group-hover/badge:scale-100 group-hover/badge:opacity-100 group-focus-within/badge:scale-100 group-focus-within/badge:opacity-100"
                          >
                            <div className="flex items-center gap-2">
                              <span className="alpha-badge rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1.5 py-0.5 text-[8px] font-medium tracking-widest text-[var(--text-primary)] uppercase leading-none">
                                Alpha
                              </span>
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                Early Alpha Creator
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                              Earned by creating a Hexel account while the Alpha Badge Event is active.
                            </p>
                          </div>
                        </div>
                      )}
                        </>
                      )}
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
                      {!isOwnProfile && profileFollowsMe && (
                        <span className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {isMutual ? 'Mutual' : 'Follows you'}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Inline stats (posts & likes move beside Published works on mobile) */}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)] sm:text-[13px]">
                    <span className="hidden tabular-nums sm:inline">
                      <strong className="font-semibold text-[var(--text-primary)]">
                        <AnimatedCount value={loading ? 0 : posts.length} />
                      </strong>{' '}
                      {posts.length === 1 ? 'post' : 'posts'}
                    </span>
                    <span className="hidden text-[var(--text-muted)] sm:inline">·</span>
                    <span className="hidden tabular-nums sm:inline">
                      <strong className="font-semibold text-[var(--text-primary)]">
                        <AnimatedCount value={loading ? 0 : totalHearts} />
                      </strong>{' '}
                      {totalHearts === 1 ? 'like' : 'likes'}
                    </span>
                    <span className="hidden text-[var(--text-muted)] sm:inline">·</span>
                    <button
                      type="button"
                      onClick={() => setListModal('followers')}
                      className="tabular-nums transition-colors hover:text-[var(--text-primary)] hover:underline"
                    >
                      <strong className="font-semibold text-[var(--text-primary)]">
                        <AnimatedCount value={loading ? 0 : followers.length} />
                      </strong>{' '}
                      {followers.length === 1 ? 'follower' : 'followers'}
                    </button>
                    <span className="text-[var(--text-muted)]">·</span>
                    <button
                      type="button"
                      onClick={() => setListModal('following')}
                      className="tabular-nums transition-colors hover:text-[var(--text-primary)] hover:underline"
                    >
                      <strong className="font-semibold text-[var(--text-primary)]">
                        <AnimatedCount value={loading ? 0 : following.length} />
                      </strong>{' '}
                      following
                    </button>
                  </div>

                  {/* Bio */}
                  <div className="mt-2 max-w-lg">
                    {editingBio ? (
                      <div className="flex flex-col gap-1.5">
                        <textarea
                          autoFocus
                          rows={2}
                          maxLength={160}
                          value={draftBio}
                          onChange={(e) => setDraftBio(e.target.value)}
                          placeholder="Write a short bio about your pixel art or drawings…"
                          className="w-full resize-none rounded-lg border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                        />
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                            {draftBio.length}/160
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingBio(false)}
                              className="h-7 rounded-md px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingBio}
                              onClick={() => void handleSaveBio()}
                              className="flex h-7 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Save bio
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : displayBio ? (
                      <div className="group flex items-center gap-1.5">
                        <p className="truncate text-[11px] leading-snug text-[var(--text-secondary)] sm:whitespace-pre-wrap sm:text-xs sm:leading-relaxed">
                          {displayBio}
                        </p>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftBio(displayBio)
                              setEditingBio(true)
                            }}
                            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                            title="Edit bio"
                            aria-label="Edit bio"
                          >
                            <Pencil className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    ) : isOwnProfile ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftBio('')
                          setEditingBio(true)
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Add a bio…</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Action buttons + Streak pill (desktop; mobile renders on banner overlay except Follow) */}
              <div className={`${isOwnProfile ? 'hidden sm:flex' : 'flex'} shrink-0 flex-col items-start gap-2 sm:items-end`}>
                <div className="flex items-center gap-2">
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setCustomizeOpen(true)}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Customize</span>
                  </button>
                )}
                {!isOwnProfile && (
                  <button
                    type="button"
                    disabled={busyFollowUid === profileUid}
                    onMouseEnter={() => setFollowHovered(true)}
                    onMouseLeave={() => setFollowHovered(false)}
                    onClick={() =>
                      void handleToggleFollow({
                        uid: profileUid,
                        name: displayName,
                        photoURL: displayPhoto,
                      })
                    }
                    className={`flex h-9 min-w-[116px] items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors disabled:opacity-60 ${
                      isFollowingProfile
                        ? followHovered
                          ? 'border border-[#ef4444]/50 bg-[#ef4444]/12 text-[#ef4444]'
                          : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                    }`}
                  >
                    {isFollowingProfile ? (
                      followHovered ? (
                        <>
                          <UserMinus className="h-3.5 w-3.5" />
                          <span>Unfollow</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                          <span>{isMutual ? 'Mutual' : 'Following'}</span>
                        </>
                      )
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>{profileFollowsMe ? 'Follow back' : 'Follow'}</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyProfileLink}
                  className="hidden h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:flex"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Share'}</span>
                </button>
                </div>

                {!loading && (publicProfile?.drawStreak ?? 0) > 0 && (
                  <span
                    className="hidden items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-400 sm:inline-flex"
                    title="Consecutive days drawing or creating in Hexel"
                  >
                    <Flame className="h-3 w-3 shrink-0" />
                    <span>{publicProfile?.drawStreak}-day streak</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Filter pills */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 sm:mb-5 sm:gap-3">
            <div
              className={`flex items-center gap-2 ${
                !loading && publicProfile?.background
                  ? 'rounded-lg border border-[var(--border)] bg-[var(--bg-panel)]/90 px-3 py-1.5 backdrop-blur-md'
                  : ''
              }`}
            >
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Published works
              </h2>
              <span className="text-[11px] tabular-nums text-[var(--text-muted)] sm:hidden">
                {loading ? '—' : `${posts.length} ${posts.length === 1 ? 'post' : 'posts'} · ${totalHearts} ${totalHearts === 1 ? 'like' : 'likes'}`}
              </span>
            </div>
            <div className="flex max-w-full items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5 sm:flex-none">
                {(['all', 'pixel', 'sprite', 'drawing', 'animation'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`h-7 shrink-0 whitespace-nowrap rounded-md px-2 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs ${
                      modeFilter === m
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m === 'all' ? 'All' : COMMUNITY_MODE_LABELS[m]}
                  </button>
                ))}
              </div>

              {/* Cards / Seamless grid toggle */}
              <div
                className="flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5"
                role="group"
                aria-label="Published works layout"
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
            </div>
          </div>

          {loading ? (
            layoutMode === 'grid' ? (
              <div className="grid grid-cols-3 gap-0.5 overflow-hidden bg-[var(--bg-app)] sm:grid-cols-5 lg:grid-cols-6">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-square w-full animate-pulse bg-[var(--bg-surface)]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="animate-pulse overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]"
                  >
                    <div className="aspect-square w-full bg-[var(--bg-surface)]" />
                    <div className="h-16" />
                  </div>
                ))}
              </div>
            )
          ) : filteredPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)]/90 px-6 py-16 text-center backdrop-blur-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <ImageIcon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                {posts.length === 0
                  ? 'No published works yet'
                  : `No ${COMMUNITY_MODE_LABELS[modeFilter as keyof typeof COMMUNITY_MODE_LABELS] ?? modeFilter} posts`}
              </h3>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                {posts.length === 0
                  ? isOwnProfile
                    ? 'Publish pixel art, sprites, or drawings from your projects to showcase them here.'
                    : `${displayName} hasn’t shared any artwork on Hexel yet.`
                  : 'Try switching categories to see more published works.'}
              </p>
              <div className="mt-5 flex items-center gap-2">
                {posts.length === 0 ? (
                  isOwnProfile ? (
                    <button
                      type="button"
                      onClick={onGoProjects}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                    >
                      <FolderKanban className="h-3.5 w-3.5" />
                      <span>Open Projects</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoCommunity}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>Browse Community</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setModeFilter('all')}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    Show all
                  </button>
                )}
              </div>
            </div>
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

                return (
                  <article
                    key={post.id}
                    onClick={() => setSelectedPost(post)}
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
                    <div className="pointer-events-none absolute top-1 left-1 flex flex-wrap items-center gap-0.5 sm:top-1.5 sm:left-1.5 sm:gap-1">
                      <span className="rounded bg-black/70 px-1 py-0.5 text-[8px] font-semibold leading-none text-white sm:px-1.5 sm:text-[9px]">
                        {COMMUNITY_MODE_LABELS[post.studioMode]}
                      </span>
                      {isSquiggly && (
                        <span className="animate-squiggle-tag rounded bg-[var(--accent)] px-1 py-0.5 text-[8px] font-semibold leading-none text-white shadow-sm sm:px-1.5 sm:text-[9px]">
                          Squiggly
                        </span>
                      )}
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-1.5 pt-5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <div className="truncate text-[10px] font-semibold leading-tight text-white">
                        {post.title}
                      </div>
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
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-2.5 py-2 sm:p-3">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[var(--text-primary)] sm:text-sm">
                          {post.title}
                        </div>
                        <div className="mt-0.5 text-[10px] tabular-nums text-[var(--text-muted)]">
                          {post.width}×{post.height} · {post.frameCount}f
                        </div>
                      </div>
                      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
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
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Followers / Following Modal */}
      {listModal && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setListModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={listModal === 'followers' ? 'Followers' : 'Following'}
            className="animate-modal-pop-in flex max-h-[75vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 pt-3 pb-0">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setListModal('followers')}
                  className={`border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
                    listModal === 'followers'
                      ? 'border-[var(--accent)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  Followers <span className="ml-1 tabular-nums opacity-75">{followers.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setListModal('following')}
                  className={`border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
                    listModal === 'following'
                      ? 'border-[var(--accent)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  Following <span className="ml-1 tabular-nums opacity-75">{following.length}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setListModal(null)}
                className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close list"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {activeList.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  {listModal === 'followers'
                    ? 'No followers yet.'
                    : 'Not following anyone yet.'}
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {activeList.map((entry) => {
                    const isSelf = Boolean(user && entry.uid === user.uid)
                    const iFollow = isSignedIn && myFollowingIds.has(entry.uid)
                    const followsMe = isSignedIn && myFollowerIds.has(entry.uid)

                    return (
                      <div
                        key={entry.uid}
                        className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--bg-hover)]/60"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setListModal(null)
                            onOpenProfile(entry.uid)
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          {entry.photoURL && !failedListAvatars[entry.uid] ? (
                            <img
                              src={entry.photoURL}
                              alt={entry.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedListAvatars((prev) => ({ ...prev, [entry.uid]: true }))
                              }
                              className="h-9 w-9 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
                              {entry.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {entry.name}
                          </span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            disabled={busyFollowUid === entry.uid}
                            onClick={() => void handleToggleFollow(entry)}
                            className={`h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              iFollow
                                ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#ef4444]/50 hover:text-[#ef4444]'
                                : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                            }`}
                          >
                            {iFollow ? 'Following' : followsMe ? 'Follow back' : 'Follow'}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post lightbox with comments */}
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
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {selectedPost.title}
                    </h2>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span>by {displayName}</span>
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
              </div>
            </div>

            <div className="md:col-span-5">
              <PostComments
                postId={selectedPost.id}
                postAuthorUid={selectedPost.authorUid}
                postTitle={selectedPost.title}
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

      {/* Fullscreen larger preview viewer */}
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
      {/* Customize profile border, banner & background modal */}
      <CustomizeProfileModal
        open={customizeOpen}
        userUid={user?.uid}
        displayName={displayName}
        photoURL={displayPhoto}
        badges={badges}
        currentBorder={publicProfile?.border || ''}
        currentBanner={publicProfile?.banner || ''}
        currentBannerColor={publicProfile?.bannerColor || ''}
        currentBackground={publicProfile?.background || ''}
        onClose={() => setCustomizeOpen(false)}
        onSave={handleSaveCosmetics}
      />
      <ScrollToTopButton scrollRef={mainRef} />

      {/* Mobile bottom tab bar */}
      <AppNavTabs
        active={isOwnProfile ? 'profile' : 'community'}
        onGoProjects={onGoProjects}
        onGoCommunity={onGoCommunity}
        onGoMinigames={onGoMinigames ?? onGoCommunity}
        onGoProfile={() => (user && user.provider === 'google' ? onOpenProfile(user.uid) : onOpenAuth())}
        variant="mobile"
      />
    </div>
  )
}
