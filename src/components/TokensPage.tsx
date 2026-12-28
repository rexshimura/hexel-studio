import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Moon,
  Sun,
  X,
} from 'lucide-react'
import { AppNavTabs } from '@/components/AppNavTabs'
import type { UserProfile } from '@/components/AuthModal'
import { DailyLoginButton } from '@/components/DailyLoginModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { MobileHeaderMenu } from '@/components/MobileHeaderMenu'
import { NotificationsBell } from '@/components/NotificationsBell'
import { subscribeUserWallet } from '@/io/notificationsAndProfiles'
import { useEditorStore } from '@/store/useEditorStore'

interface TokensPageProps {
  user: UserProfile | null
  onGoProjects: () => void
  onGoCommunity: () => void
  onGoMinigames: () => void
  onBackToLanding: () => void
  onOpenAuth: () => void
  onOpenMyProfile: () => void
  onOpenFeedback?: () => void
  onOpenProfile?: (uid: string) => void
  onOpenPostFromNotif?: (postId: string) => void
  onSignOut?: () => void
}

interface TokenPack {
  id: string
  name: string
  amount: number
  bonus: string
  priceLabel: string
  tagline: string
  highlight?: boolean
}

const TOKEN_PACKS: TokenPack[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    amount: 300,
    bonus: '',
    priceLabel: '$2 · ~₱116',
    tagline: 'Enough to unlock 1 custom profile banner.',
  },
  {
    id: 'creator',
    name: 'Creator Pack',
    amount: 600,
    bonus: '+50 bonus',
    priceLabel: '$3 · ~₱174',
    tagline: 'Unlock any animated profile background or 2 banners.',
    highlight: true,
  },
  {
    id: 'studio',
    name: 'Studio Pack',
    amount: 1500,
    bonus: '+200 bonus',
    priceLabel: '$6 · ~₱348',
    tagline: 'Best value for mixing borders, banners, and backgrounds.',
  },
  {
    id: 'pro',
    name: 'Collector Pack',
    amount: 3500,
    bonus: '+600 bonus',
    priceLabel: '$12 · ~₱696',
    tagline: 'Built for collectors who want every seasonal drop.',
  },
]

export function TokensPage({
  user,
  onGoProjects,
  onGoCommunity,
  onGoMinigames,
  onBackToLanding,
  onOpenAuth,
  onOpenMyProfile,
  onOpenFeedback,
  onOpenProfile,
  onOpenPostFromNotif,
  onSignOut,
}: TokensPageProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const isSignedIn = Boolean(user && user.provider === 'google')
  const [balance, setBalance] = useState(0)
  const [selectedPack, setSelectedPack] = useState<TokenPack | null>(null)
  const [copiedUid, setCopiedUid] = useState(false)

  const KOFI_URL = 'https://ko-fi.com/rexshimura'

  useEffect(() => {
    document.title = 'Hex Tokens — Hexel'
    return () => {
      document.title = 'Hexel — Sprite & Paint Maker Studio'
    }
  }, [])

  useEffect(() => {
    if (!isSignedIn || !user) {
      setBalance(0)
      return
    }
    return subscribeUserWallet(user.uid, (w) => setBalance(w.hexTokens))
  }, [isSignedIn, user])

  useEffect(() => {
    if (!selectedPack) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPack(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedPack])

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Unified Header matching Projects / Community / Minigames / Profile */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)]">
        <div className="relative flex h-14 items-center justify-between gap-2 px-3.5 md:px-6">
          {/* Mobile Left: Back button */}
          <button
            type="button"
            onClick={onOpenMyProfile}
            title="Back to profile"
            aria-label="Back to profile"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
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

          {/* Center: Projects | Community | Minigames (desktop) */}
          <div className="hidden md:block 2xl:absolute 2xl:left-1/2 2xl:-translate-x-1/2">
            <AppNavTabs
              active="none"
              onGoProjects={onGoProjects}
              onGoCommunity={onGoCommunity}
              onGoMinigames={onGoMinigames}
              variant="desktop"
            />
          </div>

          {/* Right: Actions */}
          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            {isSignedIn && user && (
              <>
                <DailyLoginButton uid={user.uid} />
                <div className="hidden md:block">
                  <HexTokenBadge uid={user.uid} showPlus={false} />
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
                onOpenPost={(postId) => onOpenPostFromNotif?.(postId)}
                onOpenProfile={(uid) => onOpenProfile?.(uid)}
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
            {!isSignedIn && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] md:inline-flex"
              >
                Sign in
              </button>
            )}

            <MobileHeaderMenu
              user={user}
              onOpenAuth={onOpenAuth}
              onViewProfile={(uid) => onOpenProfile?.(uid)}
              onOpenFeedback={onOpenFeedback ?? (() => {})}
              onOpenTokens={() => {}}
              onSignOut={onSignOut ?? (() => {})}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-8 pb-24 md:px-6 md:py-10 md:pb-12">
        <div className="mx-auto max-w-5xl">
          {/* Top navigation + Balance Hero */}
          <button
            type="button"
            onClick={isSignedIn ? onOpenMyProfile : onGoProjects}
            className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isSignedIn ? 'Back to profile' : 'Back to projects'}</span>
          </button>

          <div className="mb-8 flex flex-col justify-between gap-6 rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-sm">
                <img
                  src="/images/hex-token.png"
                  alt="Hex Token"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  Hex Tokens
                </h1>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                  Unlock custom profile borders, banners, and animated WebGL backgrounds across Hexel Studio.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-3 sm:items-end">
              <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Your balance
              </span>
              <div className="mt-1 flex items-center gap-2">
                <img
                  src="/images/hex-token.png"
                  alt=""
                  className="h-5 w-5 object-contain"
                />
                <span className="text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
                  {balance.toLocaleString()}
                </span>
              </div>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="mt-1.5 text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  Sign in to sync balance
                </button>
              )}
            </div>
          </div>

          {/* Token Packs Grid */}
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Token Bundles
            </h2>
            <span className="rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              Checkout preview · Coming soon
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TOKEN_PACKS.map((pack) => (
              <div
                key={pack.id}
                className={`relative flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  pack.highlight
                    ? 'border-[var(--accent)]/60 bg-[var(--bg-panel)] ring-1 ring-[var(--accent)]/25'
                    : 'border-[var(--border)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                }`}
              >
                {pack.highlight && (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[9px] font-semibold tracking-wider text-white uppercase">
                    Popular!
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {pack.name}
                    </span>
                    {pack.bonus && (
                      <span className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-primary)]">
                        {pack.bonus}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2.5">
                    <img
                      src="/images/hex-token.png"
                      alt=""
                      className="h-8 w-8 shrink-0 object-contain"
                    />
                    <span className="text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
                      {pack.amount.toLocaleString()}
                    </span>
                  </div>

                  <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {pack.tagline}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setSelectedPack(pack)}
                    className={`flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                      pack.highlight
                        ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                        : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {pack.priceLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* What you can unlock */}
          <div className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] p-5">
            <h3 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              What Hex Tokens unlock
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { label: 'Avatar Borders', desc: 'Custom & seasonal frames (admin-priced)' },
                { label: 'Profile Banners', desc: 'Starting at 300 Hex Tokens' },
                { label: 'Animated Backgrounds', desc: 'WebGL shaders · 599 Hex Tokens' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {item.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Ko-fi checkout modal */}
      {selectedPack && (
        <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedPack.name}
            className="animate-modal-pop-in w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src="/images/hex-token.png" alt="" className="h-5 w-5 object-contain" />
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {selectedPack.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPack(null)
                  setCopiedUid(false)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-baseline justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {selectedPack.amount.toLocaleString()} Hex Tokens
                  {selectedPack.bonus ? (
                    <span className="ml-1.5 text-[10px] font-medium text-[var(--accent)]">
                      {selectedPack.bonus}
                    </span>
                  ) : null}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Paid via Ko-fi (Card / PayPal)</div>
              </div>
              <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {selectedPack.priceLabel}
              </span>
            </div>

            {isSignedIn && user ? (
              <>
                <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                    Paste your Hexel UID in the Ko-fi message
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                    So your tokens credit automatically the instant payment completes.
                  </p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[10px] text-[var(--text-secondary)]">
                      uid:{user.uid}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(`uid:${user.uid}`)
                        setCopiedUid(true)
                        window.setTimeout(() => setCopiedUid(false), 1800)
                      }}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      {copiedUid ? (
                        <>
                          <Check className="h-3 w-3 text-[#22c55e]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <a
                  href={KOFI_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <span>Continue to Ko-fi ({selectedPack.priceLabel})</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <p className="mt-2 text-center text-[10px] text-[var(--text-muted)]">
                  Or pay using your Hexel email ({user.email}).
                </p>
              </>
            ) : (
              <>
                <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Sign in with Google first so we know which account to credit your Hex Tokens to.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPack(null)
                    onOpenAuth()
                  }}
                  className="mt-4 h-9 w-full rounded-lg bg-[var(--accent)] text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  Sign in to purchase
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile bottom tab bar */}
      <AppNavTabs
        active="none"
        onGoProjects={onGoProjects}
        onGoCommunity={onGoCommunity}
        onGoMinigames={onGoMinigames}
        onGoProfile={() => (isSignedIn && user ? onOpenMyProfile() : onOpenAuth())}
        variant="mobile"
      />
    </div>
  )
}
