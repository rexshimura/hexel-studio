import { useEffect, useState } from 'react'
import { updateProfile } from 'firebase/auth'
import { Check, Cloud, LogOut, Pencil, User } from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { auth } from '@/lib/firebase'
import type { ProjectSummary } from '@/types'

interface ProfileModalProps {
  open: boolean
  user: UserProfile | null
  projects: ProjectSummary[]
  anchorRect?: { top: number; bottom: number; left: number; right: number } | null
  onClose: () => void
  onSignOut: () => void
  onNameUpdated?: (nextName: string) => void
  onViewPublicProfile?: (uid: string) => void
}

export function ProfileModal({
  open,
  user,
  projects,
  anchorRect,
  onClose,
  onSignOut,
  onNameUpdated,
  onViewPublicProfile,
}: ProfileModalProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)

  useEffect(() => {
    if (open && user) {
      setDraftName(user.name)
      setEditingName(false)
      setSaveError(null)
      setConfirmingSignOut(false)
    }
  }, [open, user])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmingSignOut) setConfirmingSignOut(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, confirmingSignOut, onClose])

  if (!open || !user) return null

  const handleSaveName = async () => {
    const trimmed = draftName.trim().slice(0, 40)
    if (!trimmed) {
      setSaveError('Display name cannot be empty.')
      return
    }
    if (trimmed === user.name) {
      setEditingName(false)
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      if (auth?.currentUser) {
        await updateProfile(auth.currentUser, { displayName: trimmed })
      }
      onNameUpdated?.(trimmed)
      setEditingName(false)
    } catch {
      setSaveError('Could not update display name. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const pixelCount = projects.filter((p) => p.studioMode === 'pixel').length
  const drawingCount = projects.filter((p) => p.studioMode === 'drawing').length
  const totalFrames = projects.reduce((sum, p) => sum + p.frameCount, 0)

  const initial = (user.name || user.email || 'H').slice(0, 1).toUpperCase()

  const dropdownStyle = anchorRect
    ? {
        top: Math.min(anchorRect.bottom + 8, window.innerHeight - 260),
        right: Math.max(12, window.innerWidth - anchorRect.right),
      }
    : {
        top: 56,
        right: 16,
      }

  return (
    <>
      {/* Transparent click-away backdrop */}
      <div className="fixed inset-0 z-50" onClick={onClose} />

      {/* Compact anchored dropdown */}
      <div
        role="menu"
        aria-label="Hexel Profile"
        style={dropdownStyle}
        className="animate-modal-pop-in fixed z-50 w-72 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Identity row */}
        <div className="flex items-center gap-2.5">
          {user.photoURL && !imgFailed ? (
            <img
              src={user.photoURL}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-10 w-10 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-semibold text-white">
              {initial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-1">
                <input
                  autoFocus
                  type="text"
                  maxLength={40}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveName()
                    else if (e.key === 'Escape') {
                      setEditingName(false)
                      setDraftName(user.name)
                      setSaveError(null)
                    }
                  }}
                  className="h-6 min-w-0 flex-1 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                  aria-label="Display name"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveName()}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  title="Save display name"
                  aria-label="Save display name"
                >
                  <Check className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {user.name}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(user.name)
                    setEditingName(true)
                    setSaveError(null)
                  }}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  title="Edit display name"
                  aria-label="Edit display name"
                >
                  <Pencil className="h-2.5 w-2.5" />
                </button>
              </div>
            )}
            {saveError && (
              <div className="mt-0.5 text-[10px] text-[#ef4444]">{saveError}</div>
            )}
            <div className="truncate text-[11px] text-[var(--text-secondary)]">
              {user.email}
            </div>
          </div>
        </div>

        {/* Synced badge */}
        <div className="mt-2.5 inline-flex items-center gap-1 rounded bg-[var(--accent)]/12 px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
          <Cloud className="h-2.5 w-2.5" />
          <span>Google account · Synced</span>
        </div>

        {/* Compact 4-stat strip */}
        <div className="mt-3 grid grid-cols-4 divide-x divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] py-2 text-center">
          <div>
            <div className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {projects.length}
            </div>
            <div className="text-[9px] text-[var(--text-muted)]">Projects</div>
          </div>
          <div>
            <div className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {totalFrames}
            </div>
            <div className="text-[9px] text-[var(--text-muted)]">Frames</div>
          </div>
          <div>
            <div className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {pixelCount}
            </div>
            <div className="text-[9px] text-[var(--text-muted)]">Pixel</div>
          </div>
          <div>
            <div className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {drawingCount}
            </div>
            <div className="text-[9px] text-[var(--text-muted)]">Draw</div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-2.5 flex flex-col gap-0.5 border-t border-[var(--border)] pt-2">
          {onViewPublicProfile && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onViewPublicProfile(user.uid)
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span>View My Profile</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmingSignOut(true)}
            className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium text-[#ef4444] transition-colors hover:bg-[#ef4444]/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {confirmingSignOut && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
          onClick={(e) => {
            e.stopPropagation()
            setConfirmingSignOut(false)
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="signout-confirm-title"
            className="w-full max-w-xs rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="signout-confirm-title"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Sign out of Hexel?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Your account projects will be hidden on this device until you sign back in with{' '}
              <span className="font-medium text-[var(--text-primary)]">
                {user.email || user.name}
              </span>
              .
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingSignOut(false)}
                className="h-8 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingSignOut(false)
                  onClose()
                  onSignOut()
                }}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#ef4444] px-3.5 text-xs font-semibold text-white hover:bg-[#dc2626]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
