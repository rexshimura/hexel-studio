import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Cloud,
  Download,
  Eraser,
  ExternalLink,
  Film,
  FolderOpen,
  HardDrive,
  Heart,
  Layers,
  Moon,
  Palette,
  PanelLeft,
  PenTool,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { ChangelogSection, FaqSection, LoopingSpriteDemo } from '@/components/LandingExtras'
import { useEditorStore } from '@/store/useEditorStore'
import { isRunningAsPwa, promptPwaInstall, subscribePwaInstall } from '@/pwa'

interface LandingPageProps {
  user: UserProfile | null
  onEnterStudio: () => void
  onOpenAuth: (mode: 'signin' | 'signup') => void
  onOpenProfile: () => void
  onOpenFeedback: () => void
}

const FEATURES = [
  {
    title: 'Pixel Art & Paper Drawing',
    description:
      'Pick your mode and ratio preset before you start. Pixel Art opens a crisp snapped grid; Drawing opens a smooth paper sheet with five pens.',
    image: '/images/drawing-create.png',
    alt: 'Hexel Create New Project modal showing Drawing mode with live paper preview',
    tag: 'Two modes',
  },
  {
    title: 'Select, Resize & Free Rotate',
    description:
      'Lift any area, drag corners with Shift aspect lock, spin freely to any angle, or check All Frames to apply the same transform across your animation.',
    image: '/images/pixel-transform.jpg',
    alt: 'Pixel sphere selected with corner resize handles and coordinates badge',
    tag: 'Transforms',
  },
  {
    title: 'Paste Images & Remove BG',
    description:
      'Press Ctrl+V to drop copied images straight onto a new pixelized layer, then strip white or solid backgrounds in one click with adjustable tolerance.',
    image: '/images/pixel-sword.jpg',
    alt: 'Pasted pixel sword inside Hexel editor with layers and brush controls',
    tag: 'Image import',
  },
  {
    title: 'GIF, Sprite Sheet & PNG Export',
    description:
      'Preview animated GIFs (with dithered transparent crossfade), horizontal sprite sheets, and single-frame PNGs at crisp 1×–8× scale before downloading.',
    image: '/images/export-gif.png',
    alt: 'Hexel Export As modal showing animated GIF preview and scale options',
    tag: 'Export',
  },
]

const MORE_FEATURES = [
  {
    icon: Layers,
    title: 'Layers & Grouping',
    description:
      'Per-frame layers with blend modes, opacity, locking, and multi-select grouping (Ctrl+G).',
  },
  {
    icon: Film,
    title: 'Timeline & Onion Skin',
    description:
      'Adjust FPS, preview motion with Z onion skinning, and right-click frames for quick actions.',
  },
  {
    icon: Palette,
    title: 'Color Ramps & Saved Palette',
    description:
      'A 4×8 hue-anchored saturation grid, drag-to-save palette slots, and Hold F pixel spotlight.',
  },
  {
    icon: PenTool,
    title: 'Five Drawing Pens',
    description:
      'Ballpoint, Brush Pen, Marker, Highlighter, and Pencil on Warm, White, Sketch, or Dark paper.',
  },
  {
    icon: Eraser,
    title: 'Solid & Soft Erasers',
    description:
      'Switch between crisp pixel erasing and feathered erasing, plus right-click quick erase.',
  },
  {
    icon: PanelLeft,
    title: 'Dockable Workspace',
    description:
      'Flip the Inspector and Layers columns between left and right, with crisp zoom and middle-drag pan.',
  },
  {
    icon: FolderOpen,
    title: 'Portable .spritestudio Files',
    description:
      'Save, Save As, and import editable project files with full frames, layers, and palettes intact.',
  },
  {
    icon: Cloud,
    title: 'Cloud Sync & Local Recovery',
    description:
      'Create freely as a guest, then sign in with Google to sync and claim your existing browser projects.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by Default',
    description:
      'Projects stay under your account with owner-only Cloud Firestore rules. Only essential storage is used.',
  },
]

function HexelMark() {
  return (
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
  )
}

export function LandingPage({
  user,
  onEnterStudio,
  onOpenAuth,
  onOpenProfile,
  onOpenFeedback,
}: LandingPageProps) {
  const theme = useEditorStore((s) => s.theme)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [installHelpOpen, setInstallHelpOpen] = useState(false)
  const [canInstall, setCanInstall] = useState(false)
  const [isInstalled, setIsInstalled] = useState(() => isRunningAsPwa())

  useEffect(() => {
    const unsubscribe = subscribePwaInstall(setCanInstall)
    const onInstalled = () => setIsInstalled(true)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      unsubscribe()
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (canInstall) {
      const outcome = await promptPwaInstall()
      if (outcome === 'accepted') {
        setIsInstalled(true)
      }
      return
    }
    setInstallHelpOpen(true)
  }

  const isSignedIn = Boolean(user && user.provider === 'google')
  const firstName = user?.name?.split(' ')[0] || 'Creator'

  return (
    <div className="h-screen w-screen overflow-y-auto bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-panel)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <HexelMark />
            <span className="text-base font-semibold tracking-tight">Hexel</span>
            <span className="alpha-badge rounded border border-[var(--border-strong)] bg-[var(--bg-active)] px-1.5 py-0.5 text-[9px] font-normal tracking-widest text-[var(--text-primary)] uppercase leading-none">
              Alpha
            </span>
            <span className="text-[10px] font-medium tabular-nums text-[var(--text-muted)] leading-none">
              1.3.9
            </span>
          </div>

          <nav className="flex items-center gap-2">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="hidden h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:inline-flex"
                title="Install Hexel app"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="hidden h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
              title="Support the developer"
            >
              <Heart className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Support</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                toggleTheme({
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                })
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title={theme === 'dark' ? 'Switch to light mode (Alt+P)' : 'Switch to dark mode (Alt+P)'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isSignedIn && user ? (
              <button
                type="button"
                onClick={onOpenProfile}
                className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] py-1 pr-2.5 pl-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:inline-flex"
                title="View Hexel profile"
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
                <span className="max-w-28 truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="hidden h-9 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:inline-flex"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={onEnterStudio}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
            >
              <span>{isSignedIn ? 'Go to Projects' : 'Open Studio'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero section */}
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20">
          <div className="max-w-2xl">
            {isSignedIn && (
              <p className="mb-3 text-sm font-medium text-[var(--accent)]">
                Welcome back, {firstName}
              </p>
            )}
            <h1 className="text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
              {isSignedIn ? 'Pick up where you left off' : 'Sprite & Paint Maker Studio'}
            </h1>
            <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[var(--text-secondary)]">
              {isSignedIn
                ? 'Your sprites, drawings, frames, and layers are synced to your Google account. Jump straight into your projects or start a fresh canvas.'
                : 'Frame-by-frame pixel art and pen-and-paper drawing in one fast browser workspace. Layers per frame, onion skinning, background removal, and clean GIF or sprite sheet exports — saved automatically in your browser.'}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onEnterStudio}
                className="flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.99]"
              >
                <span>{isSignedIn ? 'Open Your Projects' : 'Start Creating'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {isSignedIn ? (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  View Profile
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  Sign up with Google
                </button>
              )}

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Download className="h-4 w-4" />
                  <span>Install App</span>
                </button>
              )}
            </div>
          </div>

          {/* Primary product screenshot */}
          <div className="mt-10 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2">
            <img
              src="/images/studio-light.png"
              alt="Hexel full studio workspace in light mode showing tools, pixel grid canvas, layers, and timeline"
              className="block w-full rounded-lg border border-[var(--border)] object-cover"
            />
          </div>
        </section>

        {/* Feature screenshots grid */}
        <section className="border-t border-[var(--border)] bg-[var(--bg-panel)]/40 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                Built for speed and control
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Every control sits one click or one shortcut away, with no account required to
                start editing.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {FEATURES.map((feature) => (
                <article
                  key={feature.title}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] p-3"
                >
                  <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-app)]">
                    <img
                      src={feature.image}
                      alt={feature.alt}
                      className="block aspect-[16/10] w-full object-cover object-center"
                      loading="lazy"
                    />
                  </div>
                  <div className="px-1 pt-4 pb-1">
                    <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                      {feature.tag}
                    </span>
                    <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {feature.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Shortcuts highlight band */}
        <section className="border-t border-[var(--border)] py-16">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                Keyboard first
              </span>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Every tool mapped to your hand
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                Switch tools with 1–9, resize brushes with Alt + Scroll, spotlight matching pixels
                by holding F, toggle onion skin with Z, and duplicate frames with Ctrl+D.
              </p>
              <button
                type="button"
                onClick={onEnterStudio}
                className="mt-6 flex h-10 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <span>Open your projects</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 lg:col-span-7">
              <img
                src="/images/shortcuts.jpg"
                alt="Hexel shortcuts guidebook showing tools, canvas, frames, and file shortcuts"
                className="block w-full rounded-lg border border-[var(--border)] object-cover"
                loading="lazy"
              />
            </div>
          </div>
        </section>

        {/* Additional features grid */}
        <section className="border-t border-[var(--border)] bg-[var(--bg-panel)]/40 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-xl">
              <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                Full toolkit
              </span>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                Everything else under the hood
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Thoughtful details for pixel animators and sketchers who want a fast, focused studio.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MORE_FEATURES.map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.title}
                    className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-5"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Live looping sprite animation demo */}
        <LoopingSpriteDemo />

        {/* Guest vs Google account comparison */}
        <section className="border-t border-[var(--border)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-xl">
              <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                Flexible saving
              </span>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Start locally, sync when you want
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                No sign-up wall to draw or animate. Sign in with Google when you are ready to export or keep projects across devices.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] p-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <HardDrive className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Without an account</span>
                  </div>
                  <ul className="mt-4 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <li>• Draw, animate, use layers, pens, and transforms freely</li>
                    <li>• Auto-saved locally in your browser via IndexedDB</li>
                    <li>• Save and import .spritestudio project files</li>
                    <li>• Local projects remain visible and ready to claim later</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="mt-6 flex h-9 w-fit items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <span>Start as guest</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                    <Cloud className="h-4 w-4 text-[var(--accent)]" />
                    <span>With a Google account</span>
                  </div>
                  <ul className="mt-4 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <li>• Everything in guest mode, plus GIF, Sprite Sheet &amp; PNG exports</li>
                    <li>• Automatic cloud sync to private, owner-only storage</li>
                    <li>• One-click &ldquo;Save to account&rdquo; for pre-existing local projects</li>
                    <li>• Customize your Hexel display name from your profile</li>
                  </ul>
                </div>
                {isSignedIn ? (
                  <button
                    type="button"
                    onClick={onEnterStudio}
                    className="mt-6 flex h-9 w-fit items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <span>Open Your Projects</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="mt-6 flex h-9 w-fit items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <span>Continue with Google</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
        {/* Changelog & FAQ */}
        <ChangelogSection />
        <FaqSection onOpenFeedback={onOpenFeedback} />
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--bg-panel)]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <HexelMark />
            <span className="font-semibold text-[var(--text-primary)]">Hexel</span>
            <span className="tabular-nums">v1.3.9</span>
            <span className="text-[var(--border-strong)]">·</span>
            <span>
              Built by{' '}
              <span className="font-medium text-[var(--text-primary)]">Rexshimura</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="https://rexshimura-portfolio.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
              title="Visit Rexshimura's portfolio"
            >
              Portfolio
            </a>
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="hover:text-[var(--text-primary)]"
            >
              Support the dev
            </button>
            <button
              type="button"
              onClick={onOpenFeedback}
              className="hover:text-[var(--text-primary)]"
            >
              Send feedback
            </button>
            {isSignedIn ? (
              <button
                type="button"
                onClick={onOpenProfile}
                className="hover:text-[var(--text-primary)]"
              >
                Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="hover:text-[var(--text-primary)]"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={onEnterStudio}
              className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
            >
              Open Studio
            </button>
          </div>
        </div>
      </footer>

      {supportOpen && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setSupportOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-modal-title"
            className="animate-modal-pop-in w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--accent)]">
                  <Heart className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="support-modal-title"
                    className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    Support Rexshimura
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Follow along for Hexel updates &amp; new builds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close support modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <a
                href="https://www.instagram.com/rexshimura/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 text-[var(--text-primary)]" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                  <span>Instagram</span>
                  <span className="text-[var(--text-muted)]">@rexshimura</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </a>

              <a
                href="https://www.tiktok.com/@rexshimura"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 text-[var(--text-primary)]" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                  </svg>
                  <span>TikTok</span>
                  <span className="text-[var(--text-muted)]">@rexshimura</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </a>

              <a
                href="https://rexshimura-portfolio.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-4 w-4 items-center justify-center text-[11px] font-bold text-[var(--accent)]">
                    R
                  </span>
                  <span>Portfolio</span>
                  <span className="text-[var(--text-muted)]">rexshimura-portfolio.vercel.app</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </a>
            </div>
          </div>
        </div>
      )}
      {installHelpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setInstallHelpOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install Hexel app"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border)]">
                  <Download className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Install Hexel
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Run Hexel in its own standalone window
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInstallHelpOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                <p className="font-medium text-[var(--text-primary)]">Desktop (Chrome / Edge)</p>
                <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                  Click the install icon on the right side of your address bar, or open the browser menu and select <span className="font-medium text-[var(--text-secondary)]">Install Hexel</span>.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                <p className="font-medium text-[var(--text-primary)]">Android (Chrome)</p>
                <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                  Tap the menu button (<span className="font-medium text-[var(--text-secondary)]">⋮</span>) and choose <span className="font-medium text-[var(--text-secondary)]">Install app</span>.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                <p className="font-medium text-[var(--text-primary)]">iPhone / iPad (Safari)</p>
                <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                  Tap <span className="font-medium text-[var(--text-secondary)]">Share</span>, then scroll down and tap <span className="font-medium text-[var(--text-secondary)]">Add to Home Screen</span>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
