import { useState } from 'react'
import { signInWithPopup } from 'firebase/auth'
import { ShieldCheck, X } from 'lucide-react'
import { auth, googleProvider, isFirebaseConfigured } from '@/lib/firebase'

export interface UserProfile {
  uid: string
  name: string
  email: string
  photoURL?: string | null
  provider: 'google' | 'guest'
}

interface AuthModalProps {
  open: boolean
  initialMode?: 'signin' | 'signup'
  reason?: string | null
  onClose: () => void
  onAuthenticated: (profile: UserProfile) => void
}

const CONSENT_KEY = 'hexel-terms-accepted-v1'

function hasAcceptedConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'true'
  } catch {
    return false
  }
}

function saveAcceptedConsent(): void {
  try {
    localStorage.setItem(CONSENT_KEY, 'true')
  } catch {
    // Ignore storage errors
  }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export function AuthModal({
  open,
  initialMode = 'signin',
  reason = null,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode)
  const [step, setStep] = useState<'auth' | 'consent'>('auth')
  const [accepted, setAccepted] = useState(hasAcceptedConsent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const runGoogleSignIn = async () => {
    setError(null)
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setError(
        'Firebase keys are not set yet. Copy .env.example to .env, add your Firebase Web App config, and restart the dev server.'
      )
      return
    }
    setBusy(true)
    try {
      const cred = await signInWithPopup(auth, googleProvider)
      const u = cred.user
      saveAcceptedConsent()
      setStep('auth')
      onAuthenticated({
        uid: u.uid,
        name: u.displayName || u.email || 'Creator',
        email: u.email || '',
        photoURL: u.photoURL,
        provider: 'google',
      })
      onClose()
    } catch (err) {
      const msg = (err as { code?: string })?.code
      if (msg === 'auth/popup-closed-by-user') {
        setError(null)
      } else {
        setError('Could not complete Google sign-in. Please check your Firebase Auth settings.')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleGoogleClick = () => {
    setError(null)
    if (!hasAcceptedConsent()) {
      setStep('consent')
      return
    }
    void runGoogleSignIn()
  }

  const handleGuest = () => {
    setStep('auth')
    onAuthenticated({
      uid: 'guest',
      name: 'Guest',
      email: 'Local browser workspace',
      provider: 'guest',
    })
    onClose()
  }

  const handleClose = () => {
    setStep('auth')
    setError(null)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {step === 'consent' ? (
          <div>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/12 text-[var(--accent)]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    Privacy &amp; Terms
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Quick check before continuing with Google.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Your artwork stays private.
                </span>{' '}
                Sprites and drawings are saved under your Google account ID with strict owner-only
                security rules — only you can read, edit, or delete them.
              </div>
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Essential cookies &amp; local storage.
                </span>{' '}
                Used only to keep you signed in, remember theme/panel preferences, and cache offline
                drafts. No ads or third-party tracking.
              </div>
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Account data.
                </span>{' '}
                We only read your basic Google profile (name, email, avatar) to identify your
                workspace. You can export or delete your projects anytime.
              </div>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--accent)]"
              />
              <span>
                I accept the essential cookies, privacy notice, and terms of use for Hexel.
              </span>
            </label>

            {error && (
              <div className="mt-3 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                {error}
              </div>
            )}

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('auth')
                  setError(null)
                }}
                className="h-10 rounded-xl border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!accepted || busy}
                onClick={() => void runGoogleSignIn()}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
              >
                <GoogleIcon />
                <span>{busy ? 'Connecting…' : 'Accept & Continue'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  {reason
                    ? 'Sign in to export'
                    : mode === 'signin'
                      ? 'Sign in to Hexel'
                      : 'Create a Hexel account'}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {reason ??
                    'Save your sprites and drawings privately under your Google account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close sign in dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleClick}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] active:scale-[0.99] disabled:opacity-60"
            >
              <GoogleIcon />
              <span>
                {busy
                  ? 'Connecting…'
                  : mode === 'signin'
                    ? 'Sign in with Google'
                    : 'Sign up with Google'}
              </span>
            </button>

            {error && (
              <div className="mt-3 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                {error}
              </div>
            )}

            {!reason && (
              <>
                <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border)]" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>

                <button
                  type="button"
                  onClick={handleGuest}
                  className="h-10 w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.99]"
                >
                  Continue without account
                </button>
              </>
            )}

            <p className="mt-4 text-center text-xs text-[var(--text-secondary)]">
              {mode === 'signin' ? 'New to Hexel?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signin' ? 'signup' : 'signin')
                  setError(null)
                }}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                {mode === 'signin' ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
