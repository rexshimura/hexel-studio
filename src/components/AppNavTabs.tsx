import { FolderKanban, Gamepad2, Globe } from 'lucide-react'

export type PrimaryTab = 'projects' | 'community' | 'minigames'

interface AppNavTabsProps {
  active: PrimaryTab
  onGoProjects: () => void
  onGoCommunity: () => void
  onGoMinigames: () => void
  variant?: 'desktop' | 'mobile'
}

export function AppNavTabs({
  active,
  onGoProjects,
  onGoCommunity,
  onGoMinigames,
  variant = 'desktop',
}: AppNavTabsProps) {
  const isMobile = variant === 'mobile'

  const baseClass = isMobile
    ? 'flex h-8 items-center justify-center gap-1.5 rounded-md px-1.5 text-xs font-medium transition-colors'
    : 'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors'

  const activeClass = 'bg-[var(--bg-active)] text-[var(--text-primary)]'
  const idleClass = isMobile
    ? 'text-[var(--text-secondary)]'
    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'

  return (
    <div
      className={
        isMobile
          ? 'grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5'
          : 'flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5'
      }
      role="tablist"
      aria-label="Primary navigation"
    >
      <button
        type="button"
        role="tab"
        aria-selected={active === 'projects'}
        onClick={active === 'projects' ? undefined : onGoProjects}
        className={`${baseClass} ${active === 'projects' ? activeClass : idleClass}`}
      >
        <FolderKanban className="h-3.5 w-3.5 shrink-0" />
        <span>Projects</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={active === 'community'}
        onClick={active === 'community' ? undefined : onGoCommunity}
        className={`${baseClass} ${active === 'community' ? activeClass : idleClass}`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0" />
        <span>Community</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={active === 'minigames'}
        onClick={active === 'minigames' ? undefined : onGoMinigames}
        className={`${baseClass} ${active === 'minigames' ? activeClass : idleClass}`}
      >
        <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
        <span>Minigames</span>
      </button>
    </div>
  )
}
