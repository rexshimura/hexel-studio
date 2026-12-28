import { useEffect, useState } from 'react'
import {
  ChevronDown,
  Gamepad2,
  MessageSquare,
  Moon,
  Plus,
  Sun,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { AppNavTabs } from '@/components/AppNavTabs'
import { DailyLoginButton } from '@/components/DailyLoginModal'
import { HexTokenBadge } from '@/components/HexTokenBadge'
import { MobileHeaderMenu } from '@/components/MobileHeaderMenu'
import { NotificationsBell } from '@/components/NotificationsBell'
import { ProfileModal } from '@/components/ProfileModal'
import { useEditorStore } from '@/store/useEditorStore'
import type { ProjectSummary } from '@/types'

interface MinigamesPageProps {
  user: UserProfile | null
  projects: ProjectSummary[]
  onGoLanding: () => void
  onGoProjects: () => void
  onGoCommunity: () => void
  onCreateNew: () => void
  onOpenAuth: () => void
  onOpenUserProfile: (uid: string) => void
  onOpenPostFromNotif: (postId: string) => void
  onOpenFeedback: () => void
  onOpenTokens: () => void
  onNameUpdated: (nextName: string) => void
  onSignOut: () => void
}

export function MinigamesPage({
  user,
  projects,
  onGoLanding,
  onGoProjects,
  onGoCommunity,
  onCreateNew,
  onOpenAuth,
  onOpenUserProfile,
  onOpenPostFromNotif,
  onOpenFeedback,
  onOpenTokens,
  onNameUpdated,
  onSignOut,
}: MinigamesPageProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileAnchor, setProfileAnchor] = useState<{
    top: number
    bottom: number
    left: number
    right: number
  } | null>(null)

  const isSignedIn = Boolean(user && user.provider === 'google')

  useEffect(() => {
    document.title = 'Minigames — Hexel'
  }, [])

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)]">
        <div className="relative flex h-14 items-center justify-between gap-2 px-3.5 md:px-6">
          {/* Mobile Left: [+] New Project button */}
          <button
            type="button"
            onClick={onCreateNew}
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
              onClick={onGoLanding}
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
              active="minigames"
              onGoProjects={onGoProjects}
              onGoCommunity={onGoCommunity}
              onGoMinigames={() => {}}
              variant="desktop"
            />
          </div>

          {/* Right: Actions */}
          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            {isSignedIn && user && (
              <>
                <DailyLoginButton uid={user.uid} />
                <div className="hidden md:block">
                  <HexTokenBadge uid={user.uid} onClick={onOpenTokens} />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onOpenFeedback}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              title="Send feedback"
              aria-label="Send feedback"
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            {isSignedIn && user && (
              <NotificationsBell
                uid={user.uid}
                onOpenPost={onOpenPostFromNotif}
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
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              title={theme === 'dark' ? 'Switch to light mode (Alt+P)' : 'Switch to dark mode (Alt+P)'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && user.provider === 'google' ? (
              <button
                type="button"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  setProfileAnchor({
                    top: r.top,
                    bottom: r.bottom,
                    left: r.left,
                    right: r.right,
                  })
                  setProfileOpen((v) => !v)
                }}
                className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] md:inline-flex md:py-1 md:pr-2.5 md:pl-1.5"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                title="Open account menu"
              >
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-28 truncate text-xs font-medium text-[var(--text-primary)] md:inline">
                  {user.name}
                </span>
                <ChevronDown
                  className={`hidden h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 md:block ${
                    profileOpen ? 'rotate-180 text-[var(--text-primary)]' : ''
                  }`}
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] md:inline-flex"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={onCreateNew}
              className="hidden h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] md:flex md:px-4"
            >
              <Plus className="h-4 w-4" />
              <span>New</span>
            </button>

            <MobileHeaderMenu
              user={user}
              onOpenAuth={onOpenAuth}
              onViewProfile={onOpenUserProfile}
              onOpenFeedback={onOpenFeedback}
              onOpenTokens={onOpenTokens}
              onSignOut={onSignOut}
            />
          </div>
        </div>
      </header>

      {/* Body */}
      <main className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-10 pb-24 md:px-6 md:pb-10">
        <div className="w-full max-w-xl px-4 py-8 text-center sm:px-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
            <Gamepad2 className="h-6 w-6" />
          </div>

          <span className="mt-5 inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[10px] font-semibold tracking-widest text-[var(--text-secondary)] uppercase">
            Coming soon
          </span>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Hexel Minigames
          </h1>

          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
            Quick pixel drawing challenges and playful mini-games to earn Hex Tokens with friends are on the way.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoProjects}
              className="flex h-9 items-center rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Back to Projects
            </button>
            <button
              type="button"
              onClick={onGoCommunity}
              className="flex h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              Explore Community
            </button>
          </div>
        </div>
      </main>

      <ProfileModal
        open={profileOpen}
        user={user}
        projects={projects}
        anchorRect={profileAnchor}
        onClose={() => setProfileOpen(false)}
        onSignOut={onSignOut}
        onNameUpdated={onNameUpdated}
        onViewPublicProfile={onOpenUserProfile}
      />

      {/* Mobile bottom tab bar */}
      <AppNavTabs
        active="minigames"
        onGoProjects={onGoProjects}
        onGoCommunity={onGoCommunity}
        onGoMinigames={() => {}}
        onGoProfile={() => (user && user.provider === 'google' ? onOpenUserProfile(user.uid) : onOpenAuth())}
        variant="mobile"
      />
    </div>
  )
}
