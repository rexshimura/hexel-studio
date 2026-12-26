import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Bell,
  CheckCheck,
  CornerDownRight,
  Gift,
  Heart,
  Loader2,
  MessageSquare,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import {
  claimGiftNotification,
  deleteNotification,
  getPublicProfilesMap,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToMyNotifications,
  type AppNotification,
  type PublicProfile,
} from '@/io/notificationsAndProfiles'
import {
  PROFILE_BACKGROUND_MAP,
  PROFILE_BANNER_MAP,
  getBorderOverlayStyle,
  useBorderConfig,
} from '@/utils/profileCosmetics'

const ConfettiBurst = lazy(() =>
  import('@/components/ConfettiBurst').then((m) => ({ default: m.ConfettiBurst }))
)

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSec < 60) return 'now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d`
  return new Date(timestamp).toLocaleDateString()
}

function describeNotification(n: AppNotification): string {
  switch (n.type) {
    case 'post_like':
      return `hearted "${n.postTitle}"`
    case 'post_comment':
      return `commented on "${n.postTitle}"`
    case 'comment_reply':
      return `replied to your comment on "${n.postTitle}"`
    case 'comment_like':
      return `hearted your comment on "${n.postTitle}"`
    case 'follow':
      return 'started following you'
    case 'gift':
      return n.giftClaimed ? `sent you ${n.giftName || 'a gift'}` : 'sent you a gift!'
  }
}

interface NotificationsBellProps {
  uid: string
  onOpenPost: (postId: string) => void
  onOpenProfile?: (uid: string) => void
}

export function NotificationsBell({
  uid,
  onOpenPost,
  onOpenProfile,
}: NotificationsBellProps) {
  const ref = useRef<HTMLDivElement>(null)
  const toastTimersRef = useRef<Map<string, number>>(new Map())
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'activity' | 'system'>('activity')
  const [items, setItems] = useState<AppNotification[]>([])
  const [actorProfiles, setActorProfiles] = useState<Record<string, PublicProfile>>({})
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})

  const [activeGift, setActiveGift] = useState<AppNotification | null>(null)
  const [claimingGift, setClaimingGift] = useState(false)
  const [claimError, setClaimError] = useState<string | null>(null)
  const [showConfetti, setShowConfetti] = useState(false)

  const { borderMap, transforms: borderTransforms } = useBorderConfig()

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      toastTimersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await listMyNotifications()
      setItems(list)
    } catch {
      // Rules may not be published yet
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const onExternalOpen = () => setOpen(true)
    window.addEventListener('hexel:open-notifications', onExternalOpen)
    return () => window.removeEventListener('hexel:open-notifications', onExternalOpen)
  }, [])

  useEffect(() => {
    const timers = toastTimersRef.current
    const unsub = subscribeToMyNotifications(uid, (list, newlyAdded) => {
      setItems(list)
      const uids = list.map((n) => n.actorUid).filter((id) => id && id !== 'system')
      if (uids.length > 0) {
        void getPublicProfilesMap(uids).then((map) =>
          setActorProfiles((prev) => ({ ...prev, ...map }))
        )
      }
      setLoading(false)
      if (newlyAdded.length > 0) {
        setToasts((prev) => {
          const existingIds = new Set(prev.map((t) => t.id))
          const fresh = newlyAdded.filter((n) => !existingIds.has(n.id))
          if (fresh.length === 0) return prev
          for (const n of fresh) {
            const timer = window.setTimeout(() => dismissToast(n.id), n.type === 'gift' ? 7000 : 5000)
            timers.set(n.id, timer)
          }
          return [...fresh, ...prev].slice(0, 3)
        })
      }
    })
    return () => {
      unsub?.()
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [uid, dismissToast])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const activityItems = useMemo(() => items.filter((n) => n.type !== 'gift'), [items])
  const systemItems = useMemo(() => items.filter((n) => n.type === 'gift'), [items])
  const visibleItems = activeTab === 'system' ? systemItems : activityItems

  const unreadActivity = activityItems.filter((n) => !n.read).length
  const unreadSystem = systemItems.filter((n) => !n.read || !n.giftClaimed).length
  const unreadCount = unreadActivity + unreadSystem

  const handleOpenItem = (n: AppNotification) => {
    if (n.type === 'gift') {
      setOpen(false)
      setClaimError(null)
      setShowConfetti(false)
      setActiveGift(n)
      if (!n.read) {
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
        void markNotificationRead(n.id)
      }
      return
    }
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      void markNotificationRead(n.id)
    }
    setOpen(false)
    if (n.type === 'follow') {
      if (n.actorUid) onOpenProfile?.(n.actorUid)
      return
    }
    if (n.postId) onOpenPost(n.postId)
  }

  const handleClaimGift = async () => {
    if (!activeGift || activeGift.giftClaimed || claimingGift) return
    setClaimingGift(true)
    setClaimError(null)
    try {
      await claimGiftNotification(activeGift)
      setItems((prev) =>
        prev.map((x) => (x.id === activeGift.id ? { ...x, read: true, giftClaimed: true } : x))
      )
      setActiveGift((prev) => (prev ? { ...prev, read: true, giftClaimed: true } : null))
      setShowConfetti(true)
    } catch (err) {
      setClaimError(
        err instanceof Error
          ? err.message
          : 'Could not open gift right now. Make sure updated firestore.rules are published.'
      )
    } finally {
      setClaimingGift(false)
    }
  }

  const handleMarkAll = () => {
    const target = activeTab === 'system' ? systemItems : activityItems
    setItems((prev) =>
      prev.map((x) => (target.some((t) => t.id === x.id) ? { ...x, read: true } : x))
    )
    void markAllNotificationsRead(target)
  }

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setItems((prev) => prev.filter((x) => x.id !== id))
    void deleteNotification(id)
  }

  const renderGiftPreview = (gift: AppNotification) => {
    if (gift.giftKind === 'tokens') {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] py-6 px-4">
          <img
            src="/images/hex-token.png"
            alt="Hex Token"
            className="h-14 w-14 object-contain"
          />
          <div className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
            +{(gift.giftAmount ?? 0).toLocaleString()} Hex Tokens
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Added to your wallet balance</p>
        </div>
      )
    }

    if (gift.giftKind === 'border') {
      const def = gift.giftItemId ? borderMap.get(gift.giftItemId) : undefined
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] py-6 px-4">
          <div className="relative h-24 w-24">
            <div className="flex h-full w-full items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-active)] text-xs font-semibold text-[var(--text-muted)]">
              Avatar
            </div>
            {def && (
              <img
                src={def.src}
                alt={def.name}
                draggable={false}
                style={getBorderOverlayStyle(def, borderTransforms)}
                className="pointer-events-none absolute max-w-none select-none"
              />
            )}
          </div>
          <div className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
            {gift.giftName || def?.name || 'Avatar Border'}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Avatar Border unlocked</p>
        </div>
      )
    }

    if (gift.giftKind === 'banner') {
      const def = gift.giftItemId ? PROFILE_BANNER_MAP.get(gift.giftItemId) : undefined
      return (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)]">
          {def && (
            <img
              src={def.src}
              alt={def.name}
              className="h-32 w-full object-cover"
            />
          )}
          <div className="px-4 py-3 text-center">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {gift.giftName || def?.name || 'Profile Banner'}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Profile Banner unlocked</p>
          </div>
        </div>
      )
    }

    const bgDef = gift.giftItemId ? PROFILE_BACKGROUND_MAP.get(gift.giftItemId) : undefined
    return (
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)]">
        {bgDef && (
          <img
            src={bgDef.previewSrc}
            alt={bgDef.name}
            className="h-32 w-full object-cover"
          />
        )}
        <div className="px-4 py-3 text-center">
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {gift.giftName || bgDef?.name || 'Profile Background'}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Profile Background unlocked</p>
        </div>
      </div>
    )
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) void load()
        }}
        className={`relative hidden h-9 w-9 items-center justify-center rounded-lg border transition-colors md:flex ${
          open
            ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
            : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
        title="Notifications"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[9px] font-bold tabular-nums text-white leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-modal-pop-in fixed top-16 right-3 left-3 z-50 w-auto overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-80">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Notifications
            </span>
            {((activeTab === 'activity' && unreadActivity > 0) ||
              (activeTab === 'system' && systemItems.some((n) => !n.read))) && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Activity | System tabs */}
          <div className="grid grid-cols-2 gap-1 border-b border-[var(--border)] bg-[var(--bg-surface)]/60 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              className={`flex h-7 items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                activeTab === 'activity'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>Activity</span>
              {unreadActivity > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold tabular-nums text-white leading-none">
                  {unreadActivity > 9 ? '9+' : unreadActivity}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('system')}
              className={`flex h-7 items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                activeTab === 'system'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>System</span>
              {unreadSystem > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[9px] font-bold tabular-nums text-white leading-none">
                  {unreadSystem > 9 ? '9+' : unreadSystem}
                </span>
              )}
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
            {loading && visibleItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Loading…
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                {activeTab === 'system' ? 'No system notifications yet' : 'No activity yet'}
              </div>
            ) : (
              visibleItems.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleOpenItem(n)}
                  className={`group flex cursor-pointer items-start gap-2.5 px-3.5 py-3 transition-colors hover:bg-[var(--bg-hover)]/60 ${
                    !n.read || (n.type === 'gift' && !n.giftClaimed) ? 'bg-[var(--accent)]/6' : ''
                  }`}
                >
                  {n.type === 'gift' ? (
                    <div className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                      <Gift className="h-3.5 w-3.5" />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpen(false)
                        onOpenProfile?.(n.actorUid)
                      }}
                      className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center"
                    >
                      {(() => {
                        const prof = actorProfiles[n.actorUid]
                        const photo = prof?.photoURL || n.actorPhotoURL
                        const border = prof?.border ? borderMap.get(prof.border) : undefined
                        return (
                          <>
                            {photo && !failedAvatars[n.id] ? (
                              <img
                                src={photo}
                                alt={n.actorName}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedAvatars((prev) => ({ ...prev, [n.id]: true }))
                                }
                                className="h-7 w-7 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                                {n.actorName.slice(0, 1).toUpperCase()}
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
                          </>
                        )
                      })()}
                      <span className="absolute -right-0.5 -bottom-0.5 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--bg-panel)] ring-1 ring-[var(--border)]">
                        {n.type === 'post_like' || n.type === 'comment_like' ? (
                          <Heart className="h-2.5 w-2.5 fill-[#ff4d6d] text-[#ff4d6d]" />
                        ) : n.type === 'comment_reply' ? (
                          <CornerDownRight className="h-2.5 w-2.5 text-[var(--accent)]" />
                        ) : n.type === 'follow' ? (
                          <UserPlus className="h-2.5 w-2.5 text-[var(--text-primary)]" />
                        ) : (
                          <MessageSquare className="h-2.5 w-2.5 text-[var(--accent)]" />
                        )}
                      </span>
                    </button>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {n.actorName}
                      </span>{' '}
                      {describeNotification(n)}
                    </p>
                    {n.commentPreview && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        &ldquo;{n.commentPreview}&rdquo;
                      </p>
                    )}
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                      {n.type === 'gift' && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold leading-none ${
                            n.giftClaimed
                              ? 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                              : 'bg-[var(--accent)] text-white'
                          }`}
                        >
                          {n.giftClaimed ? 'Claimed' : 'Open gift'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {(!n.read || (n.type === 'gift' && !n.giftClaimed)) && (
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, n.id)}
                      className="text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[#ef4444] group-hover:opacity-100"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Real-time popup toast stack (right side) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed top-16 right-4 z-[70] flex w-[min(92vw,320px)] flex-col gap-2"
        >
          {toasts.map((n) => {
            const prof = actorProfiles[n.actorUid]
            const photo = prof?.photoURL || n.actorPhotoURL
            const border = prof?.border ? borderMap.get(prof.border) : undefined
            return (
              <div
                key={n.id}
                onClick={() => {
                  dismissToast(n.id)
                  handleOpenItem(n)
                }}
                className="animate-modal-pop-in pointer-events-auto relative cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl transition-colors hover:border-[var(--accent)]/60"
              >
                <div className={`flex gap-3 px-3.5 py-3 ${n.commentPreview || n.type === 'gift' ? 'items-start' : 'items-center'}`}>
                  {n.type === 'gift' ? (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                      <Gift className="h-4 w-4" />
                    </div>
                  ) : (
                    <div className={`relative flex h-8 w-8 shrink-0 items-center justify-center ${border ? 'mx-1' : ''}`}>
                      {photo && !failedAvatars[n.id] ? (
                        <img
                          src={photo}
                          alt={n.actorName}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedAvatars((prev) => ({ ...prev, [n.id]: true }))
                          }
                          className="h-8 w-8 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
                          {n.actorName.slice(0, 1).toUpperCase()}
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
                      <span className="absolute -right-0.5 -bottom-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--bg-panel)] ring-1 ring-[var(--border)]">
                        {n.type === 'post_like' || n.type === 'comment_like' ? (
                          <Heart className="h-2.5 w-2.5 fill-[#ff4d6d] text-[#ff4d6d]" />
                        ) : n.type === 'comment_reply' ? (
                          <CornerDownRight className="h-2.5 w-2.5 text-[var(--accent)]" />
                        ) : n.type === 'follow' ? (
                          <UserPlus className="h-2.5 w-2.5 text-[var(--text-primary)]" />
                        ) : (
                          <MessageSquare className="h-2.5 w-2.5 text-[var(--accent)]" />
                        )}
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-snug text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {prof?.name || n.actorName}
                      </span>{' '}
                      {describeNotification(n)}
                    </p>
                    {n.commentPreview && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        &ldquo;{n.commentPreview}&rdquo;
                      </p>
                    )}
                    {n.type === 'gift' && (
                      <span className="mt-1 inline-block text-[10px] font-semibold text-[var(--accent)]">
                        Click to open your gift →
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      dismissToast(n.id)
                    }}
                    className="shrink-0 rounded-md p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* System Gift Reveal Modal (portaled to body so it always floats above headers/cards) */}
      {activeGift &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="animate-modal-backdrop-in fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
            {showConfetti && (
              <Suspense fallback={null}>
                <ConfettiBurst active={showConfetti} />
              </Suspense>
            )}
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="gift-modal-title"
              className="animate-modal-pop-in relative w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveGift(null)
                  setShowConfetti(false)
                }}
                className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close gift modal"
              >
                <X className="h-4 w-4" />
              </button>

              {!activeGift.giftClaimed ? (
                <div className="pt-2">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center text-[var(--text-primary)]">
                    <Gift className="animate-gift-wiggle h-14 w-14" strokeWidth={1.6} />
                  </div>
                  <h2
                    id="gift-modal-title"
                    className="mt-5 text-lg font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    A gift from Hexel
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Open it to claim what&apos;s inside.
                  </p>
                  {activeGift.commentPreview && (
                    <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      &ldquo;{activeGift.commentPreview}&rdquo;
                    </p>
                  )}
                  {claimError && (
                    <p className="mt-3 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11px] text-[#ef4444]">
                      {claimError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={claimingGift}
                    onClick={() => void handleClaimGift()}
                    className="mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--text-primary)] text-xs font-semibold text-[var(--bg-panel)] transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {claimingGift ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Opening…</span>
                      </>
                    ) : (
                      <span>Open Gift</span>
                    )}
                  </button>
                </div>
              ) : (
                <div className="pt-1">
                  <h2
                    id="gift-modal-title"
                    className="mb-4 text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    From Hexel to you
                  </h2>
                  {renderGiftPreview(activeGift)}
                  {activeGift.commentPreview && (
                    <p className="mt-3 text-xs italic text-[var(--text-secondary)]">
                      &ldquo;{activeGift.commentPreview}&rdquo;
                    </p>
                  )}
                  <div className="mt-5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGift(null)
                        setShowConfetti(false)
                      }}
                      className="h-9 flex-1 rounded-lg bg-[var(--text-primary)] text-xs font-semibold text-[var(--bg-panel)] transition-opacity hover:opacity-90"
                    >
                      Yay Thanks!
                    </button>
                    {activeGift.giftKind !== 'tokens' && onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGift(null)
                          setShowConfetti(false)
                          onOpenProfile(uid)
                        }}
                        className="h-9 flex-1 rounded-lg bg-[var(--text-primary)] text-xs font-semibold text-[var(--bg-panel)] transition-opacity hover:opacity-90"
                      >
                        Go to Profile
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
