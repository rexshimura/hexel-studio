import { useEffect, useRef, useState } from 'react'
import { reauthenticateWithPopup, updateProfile } from 'firebase/auth'
import { doc, updateDoc } from 'firebase/firestore'
import {
  Bell,
  CalendarCheck,
  Check,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  RefreshCw,
  Sun,
  User,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { auth, db, googleProvider } from '@/lib/firebase'
import { upsertPublicProfile } from '@/io/notificationsAndProfiles'
import { useEditorStore } from '@/store/useEditorStore'

interface MobileHeaderMenuProps {
  user: UserProfile | null
  onOpenAuth: () => void
  onViewProfile: (uid: string) => void
  onOpenFeedback: () => void
  onOpenTokens?: () => void
  onSignOut: () => void
}

export function MobileHeaderMenu({
  user,
  onOpenAuth,
  onViewProfile,
  onOpenFeedback,
  onOpenTokens,
  onSignOut,
}: MobileHeaderMenuProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const [open, setOpen] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [syncingPhoto, setSyncingPhoto] = useState(false)
  const [photoStatus, setPhotoStatus] = useState<'idle' | 'done' | 'error'>('idle')
  const ref = useRef<HTMLDivElement>(null)

  const isSignedIn = Boolean(user && user.provider === 'google')

  useEffect(() => {
    setAvatarFailed(false)
  }, [user?.photoURL])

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
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleRefreshGooglePhoto = async () => {
    if (!user || !auth?.currentUser || !googleProvider || syncingPhoto) return
    setSyncingPhoto(true)
    setPhotoStatus('idle')
    try {
      const cred = await reauthenticateWithPopup(auth.currentUser, googleProvider)
      const freshProvider = cred.user.providerData.find((p) => p.providerId === 'google.com')
      const freshPhoto = freshProvider?.photoURL || cred.user.photoURL || ''
      const freshName = cred.user.displayName || user.name
      if (freshPhoto) {
        await updateProfile(auth.currentUser, { photoURL: freshPhoto })
      }
      await upsertPublicProfile({
        uid: user.uid,
        name: freshName,
        photoURL: freshPhoto,
      })
      if (db && freshPhoto) {
        await updateDoc(doc(db, 'users', user.uid), {
          photoURL: freshPhoto,
          lastSeenAt: Date.now(),
        })
      }
      setAvatarFailed(false)
      setPhotoStatus('done')
      window.setTimeout(() => window.location.reload(), 650)
    } catch {
      setPhotoStatus('error')
    } finally {
      setSyncingPhoto(false)
    }
  }

  return (
    <div ref={ref} className="relative flex items-center gap-1.5 md:hidden">
      {isSignedIn && user && (
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            onViewProfile(user.uid)
          }}
          aria-label="View my profile"
          title={`Signed in as ${user.name}`}
          className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] transition-opacity active:opacity-80"
        >
          {user.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-[var(--accent)] text-[11px] font-bold text-white">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
          open
            ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
            : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Menu className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-modal-pop-in absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-2xl"
        >
          {isSignedIn && user ? (
            <>
              {onOpenTokens && (
                <div className="mb-1 flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Balance
                  </span>
                  <HexTokenBadge
                    uid={user.uid}
                    onClick={() => {
                      setOpen(false)
                      onOpenTokens()
                    }}
                  />
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  window.dispatchEvent(new Event('hexel:open-daily-login'))
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <CalendarCheck className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span>Daily Login</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  window.dispatchEvent(new Event('hexel:open-notifications'))
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Bell className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span>Notifications</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onViewProfile(user.uid)
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-[var(--border-strong)]"
                  />
                ) : (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="truncate">View My Profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={syncingPhoto}
                onClick={() => void handleRefreshGooglePhoto()}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-60"
              >
                {syncingPhoto ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--text-secondary)]" />
                ) : photoStatus === 'done' ? (
                  <Check className="h-4 w-4 shrink-0 text-[#22c55e]" />
                ) : (
                  <RefreshCw className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                )}
                <span>
                  {syncingPhoto
                    ? 'Syncing Google photo…'
                    : photoStatus === 'done'
                      ? 'Photo updated!'
                      : photoStatus === 'error'
                        ? 'Try again'
                        : 'Refresh my Google Photo'}
                </span>
              </button>

              <div className="my-1 border-t border-[var(--border)]" />
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onOpenAuth()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <User className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span>Sign in with Google</span>
              </button>

              <div className="my-1 border-t border-[var(--border)]" />
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              setOpen(false)
              toggleTheme({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              })
            }}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
              ) : (
                <Sun className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
              )}
              <span>Display: {theme === 'dark' ? 'Dark' : 'Light'}</span>
            </span>
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Switch
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onOpenFeedback()
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <MessageSquare className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
            <span>Send Feedback</span>
          </button>

          {isSignedIn && (
            <>
              <div className="my-1 border-t border-[var(--border)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onSignOut()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#ef4444] transition-colors hover:bg-[#ef4444]/10"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
