import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bell,
  CheckCheck,
  CornerDownRight,
  Heart,
  MessageSquare,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import {
  deleteNotification,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToMyNotifications,
  type AppNotification,
} from '@/io/notificationsAndProfiles'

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
  const [items, setItems] = useState<AppNotification[]>([])
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})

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
    const timers = toastTimersRef.current
    const unsub = subscribeToMyNotifications(uid, (list, newlyAdded) => {
      setItems(list)
      setLoading(false)
      if (newlyAdded.length > 0) {
        setToasts((prev) => {
          const existingIds = new Set(prev.map((t) => t.id))
          const fresh = newlyAdded.filter((n) => !existingIds.has(n.id))
          if (fresh.length === 0) return prev
          for (const n of fresh) {
            const timer = window.setTimeout(() => dismissToast(n.id), 5000)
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

  const unreadCount = items.filter((n) => !n.read).length

  const handleOpenItem = (n: AppNotification) => {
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

  const handleMarkAll = () => {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })))
    void markAllNotificationsRead(items)
  }

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setItems((prev) => prev.filter((x) => x.id !== id))
    void deleteNotification(id)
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
        className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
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
        <div className="animate-modal-pop-in absolute top-full right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Notifications
            </span>
            {unreadCount > 0 && (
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

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
            {loading && items.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Loading…
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                No notifications yet
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleOpenItem(n)}
                  className={`group flex cursor-pointer items-start gap-2.5 px-3.5 py-3 transition-colors hover:bg-[var(--bg-hover)]/60 ${
                    !n.read ? 'bg-[var(--accent)]/6' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpen(false)
                      onOpenProfile?.(n.actorUid)
                    }}
                    className="relative mt-0.5 shrink-0"
                  >
                    {n.actorPhotoURL && !failedAvatars[n.id] ? (
                      <img
                        src={n.actorPhotoURL}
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
                    <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--bg-panel)]">
                      {n.type === 'post_like' || n.type === 'comment_like' ? (
                        <Heart className="h-2.5 w-2.5 fill-[#ff4d6d] text-[#ff4d6d]" />
                      ) : n.type === 'comment_reply' ? (
                        <CornerDownRight className="h-2.5 w-2.5 text-[var(--accent)]" />
                      ) : n.type === 'follow' ? (
                        <UserPlus className="h-2.5 w-2.5 text-[#22c55e]" />
                      ) : (
                        <MessageSquare className="h-2.5 w-2.5 text-[var(--accent)]" />
                      )}
                    </span>
                  </button>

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
                    <span className="mt-0.5 block text-[10px] tabular-nums text-[var(--text-muted)]">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!n.read && (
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
          {toasts.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                dismissToast(n.id)
                handleOpenItem(n)
              }}
              className="animate-modal-pop-in pointer-events-auto relative cursor-pointer overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl transition-colors hover:border-[var(--accent)]/60"
            >
              <div className="flex items-start gap-2.5 p-3">
                <div className="relative mt-0.5 shrink-0">
                  {n.actorPhotoURL && !failedAvatars[n.id] ? (
                    <img
                      src={n.actorPhotoURL}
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
                  <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--bg-panel)]">
                    {n.type === 'post_like' || n.type === 'comment_like' ? (
                      <Heart className="h-2.5 w-2.5 fill-[#ff4d6d] text-[#ff4d6d]" />
                    ) : n.type === 'comment_reply' ? (
                      <CornerDownRight className="h-2.5 w-2.5 text-[var(--accent)]" />
                    ) : n.type === 'follow' ? (
                      <UserPlus className="h-2.5 w-2.5 text-[#22c55e]" />
                    ) : (
                      <MessageSquare className="h-2.5 w-2.5 text-[var(--accent)]" />
                    )}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug text-[var(--text-secondary)]">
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
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    dismissToast(n.id)
                  }}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="h-0.5 w-full bg-[var(--bg-surface)]">
                <div className="animate-fuse h-full w-full bg-[var(--accent)]" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
