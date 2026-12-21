import { useEffect, useState } from 'react'
import { updateProfile } from 'firebase/auth'
import { Check, Cloud, LogOut, Pencil, X } from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { auth } from '@/lib/firebase'
import type { ProjectSummary } from '@/types'

interface ProfileModalProps {
  open: boolean
  user: UserProfile | null
  projects: ProjectSummary[]
  onClose: () => void
  onSignOut: () => void
  onNameUpdated?: (nextName: string) => void
}

export function ProfileModal({
  open,
  user,
  projects,
  onClose,
  onSignOut,
  onNameUpdated,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Hexel Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close profile dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Identity card */}
        <div className="mb-4 flex items-center gap-3.5">
          {user.photoURL && !imgFailed ? (
            <img
              src={user.photoURL}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-14 w-14 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-semibold text-white">
              {initial}
            </div>
          )}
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
                    else if (e.key === 'Escape') {
                      setEditingName(false)
                      setDraftName(user.name)
                      setSaveError(null)
                    }
                  }}
                  className="h-7 min-w-0 flex-1 rounded-md border border-[var(--accent)] bg-[var(--bg-surface)] px-2 text-sm font-semibold text-[var(--text-primary)] outline-none"
                  aria-label="Display name"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveName()}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  title="Save display name"
                  aria-label="Save display name"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {user.name}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(user.name)
                    setEditingName(true)
                    setSaveError(null)
                  }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  title="Edit display name"
                  aria-label="Edit display name"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              </div>
            )}
            {saveError && (
              <div className="mt-0.5 text-[10px] text-[#ef4444]">{saveError}</div>
            )}
            <div className="truncate text-xs text-[var(--text-secondary)]">
              {user.email}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 rounded bg-[var(--accent)]/12 px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
              <Cloud className="h-3 w-3" />
              <span>Google account · Synced</span>
            </div>
          </div>
        </div>

        {/* Stats grid */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Projects</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {projects.length}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Total Frames</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {totalFrames}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Pixel Art</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {pixelCount}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Drawings</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {drawingCount}
            </div>
          </div>
        </div>

        <p className="mb-5 text-[11px] leading-relaxed text-[var(--text-muted)]">
          Your projects are stored privately under your Google account ID with owner-only Cloud
          Firestore security rules.
        </p>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setConfirmingSignOut(true)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium text-[#ef4444] transition-colors hover:bg-[#ef4444]/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Done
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
    </div>
  )
}
