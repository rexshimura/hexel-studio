import { FolderKanban, Gamepad2, Globe, User } from 'lucide-react'

export type PrimaryTab = 'projects' | 'community' | 'minigames' | 'profile' | 'none'

interface AppNavTabsProps {
  active: PrimaryTab
  onGoProjects: () => void
  onGoCommunity: () => void
  onGoMinigames: () => void
  onGoProfile?: () => void
  variant?: 'desktop' | 'mobile'
}

export function AppNavTabs({
  active,
  onGoProjects,
  onGoCommunity,
  onGoMinigames,
  onGoProfile,
  variant = 'desktop',
}: AppNavTabsProps) {
  if (variant === 'mobile') {
    const items: Array<{
      id: PrimaryTab
      label: string
      icon: typeof FolderKanban
      onClick: () => void
    }> = [
      { id: 'projects', label: 'Projects', icon: FolderKanban, onClick: onGoProjects },
      { id: 'community', label: 'Community', icon: Globe, onClick: onGoCommunity },
      { id: 'minigames', label: 'Minigames', icon: Gamepad2, onClick: onGoMinigames },
      ...(onGoProfile
        ? [{ id: 'profile' as PrimaryTab, label: 'Profile', icon: User, onClick: onGoProfile }]
        : []),
    ]

    return (
      <nav
        aria-label="Primary navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border)] bg-[var(--bg-panel)]/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'max(1.1rem, env(safe-area-inset-bottom))' }}
      >
        <div
          className={`grid h-14 ${items.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}
          role="tablist"
        >
          {items.map(({ id, label, icon: Icon, onClick }) => {
            const isActive = active === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={isActive ? undefined : onClick}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] active:text-[var(--text-secondary)]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-0.5 w-10 -translate-x-1/2 rounded-full bg-[var(--accent)]"
                  />
                )}
                <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    )
  }

  const baseClass = 'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors'
  const activeClass = 'bg-[var(--bg-active)] text-[var(--text-primary)]'
  const idleClass = 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'

  return (
    <div
      className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5"
      role="tablist"
      aria-label="Primary navigation"
    >
      <button
        type="button"
        role="tab"
        aria-selected={active === 'projects'}
        title="Projects"
        onClick={active === 'projects' ? undefined : onGoProjects}
        className={`${baseClass} ${active === 'projects' ? activeClass : idleClass}`}
      >
        <FolderKanban className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden lg:inline">Projects</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={active === 'community'}
        title="Community"
        onClick={active === 'community' ? undefined : onGoCommunity}
        className={`${baseClass} ${active === 'community' ? activeClass : idleClass}`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden lg:inline">Community</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={active === 'minigames'}
        title="Minigames"
        onClick={active === 'minigames' ? undefined : onGoMinigames}
        className={`${baseClass} ${active === 'minigames' ? activeClass : idleClass}`}
      >
        <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden lg:inline">Minigames</span>
      </button>
    </div>
  )
}
