import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Plus } from 'lucide-react'

// 4-frame 16x16 bouncy blue slime sprite (transparent background)
const SLIME_COLORS: Record<string, string> = {
  '.': '',
  'o': '#1e3a8a', // outline
  'b': '#2563eb', // body mid
  'l': '#60a5fa', // body light
  'w': '#eff6ff', // specular highlight
  'e': '#0f172a', // eye
  's': 'rgba(15, 23, 42, 0.28)', // subtle ground shadow
}

const SLIME_FRAMES: string[][] = [
  // Frame 1: resting
  [
    '................',
    '................',
    '................',
    '................',
    '.....oooooo.....',
    '....obllllbo....',
    '...obllwwllbo...',
    '..obllwllbbbbo..',
    '..obbbbbbbbbbo..',
    '..obebbbbebbbo..',
    '..obebbbbebbbo..',
    '..obbbbbbbbbbo..',
    '...oobbbbbboo...',
    '.....oooooo.....',
    '....ssssssss....',
    '................',
  ],
  // Frame 2: squash (anticipation)
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....oooooooo....',
    '..oobllllllboo..',
    '.obllwwllllbbbo.',
    '.obllwllbbbbbbo.',
    '.obbebbbbbebbbo.',
    '.obbbbbbbbbbbbo.',
    '..oobbbbbbbboo..',
    '....oooooooo....',
    '...ssssssssss...',
    '................',
  ],
  // Frame 3: jump up (stretch)
  [
    '......oooo......',
    '.....ollllo.....',
    '....ollwwllo....',
    '...obllwllbbo...',
    '...obbbbbbbbo...',
    '...obbebbbebbo..',
    '...obbebbbebbo..',
    '...obbbbbbbbo...',
    '....obbbbbbo....',
    '....obbbbbbo....',
    '.....oooooo.....',
    '................',
    '................',
    '................',
    '......ssss......',
    '................',
  ],
  // Frame 4: airborne rounded
  [
    '................',
    '.....oooooo.....',
    '....obllllbo....',
    '...obllwwllbo...',
    '..obllwllbbbbo..',
    '..obbbbbbbbbbo..',
    '..obebbbbebbbo..',
    '..obebbbbebbbo..',
    '..obbbbbbbbbbo..',
    '...oobbbbbboo...',
    '.....oooooo.....',
    '................',
    '................',
    '................',
    '.....ssssss.....',
    '................',
  ],
]

// Fix row length in frame 3 so every row is strictly 16 chars
const NORMALIZED_FRAMES = SLIME_FRAMES.map((rows) =>
  rows.map((r) => (r.length > 16 ? r.slice(0, 16) : r.padEnd(16, '.')))
)

function renderFrameToCanvas(frame: string[], size: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const cell = size / 16
  for (let y = 0; y < 16; y++) {
    const row = frame[y]
    for (let x = 0; x < 16; x++) {
      const hex = SLIME_COLORS[row[x]]
      if (!hex) continue
      ctx.fillStyle = hex
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  return c
}

type PreviewMode = 'standard' | 'smooth'
type PreviewBg = 'checker' | 'light' | 'dark'

function SlimeCanvas({
  frames,
  size,
  mode,
  fps,
  playing,
  activeFrame,
  onFrameChange,
}: {
  frames: HTMLCanvasElement[]
  size: number
  mode: PreviewMode
  fps: number
  playing: boolean
  activeFrame: number
  onFrameChange?: (idx: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const onFrameRef = useRef(onFrameChange)
  onFrameRef.current = onFrameChange

  // Draw static frame when paused
  useEffect(() => {
    if (playing) return
    const canvas = ref.current
    if (!canvas || frames.length === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, size, size)
    ctx.globalAlpha = 1
    ctx.drawImage(frames[activeFrame % frames.length], 0, 0)
  }, [frames, size, playing, activeFrame])

  // Continuous playback loop (must NOT depend on activeFrame so it never resets)
  useEffect(() => {
    if (!playing) return
    const canvas = ref.current
    if (!canvas || frames.length === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false

    let rafId = 0
    let lastReported = -1
    const start = performance.now()

    const draw = (now: number) => {
      const elapsedSec = (now - start) / 1000
      const frameFloat = elapsedSec * fps
      const currIdx = Math.floor(frameFloat) % frames.length
      const nextIdx = (currIdx + 1) % frames.length
      const frac = frameFloat - Math.floor(frameFloat)

      if (currIdx !== lastReported) {
        lastReported = currIdx
        onFrameRef.current?.(currIdx)
      }

      ctx.clearRect(0, 0, size, size)
      if (mode === 'standard') {
        ctx.globalAlpha = 1
        ctx.drawImage(frames[currIdx], 0, 0)
      } else {
        ctx.globalAlpha = 1 - frac
        ctx.drawImage(frames[currIdx], 0, 0)
        ctx.globalAlpha = frac
        ctx.drawImage(frames[nextIdx], 0, 0)
        ctx.globalAlpha = 1
      }
      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [frames, size, mode, fps, playing])

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="block h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

function FrameThumb({ frame, active, index, onClick }: { frame: string[]; active: boolean; index: number; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, 48, 48)
    const rendered = renderFrameToCanvas(frame, 48)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(rendered, 0, 0)
  }, [frame])

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border p-1 transition-all ${
        active
          ? 'border-[var(--accent)] bg-[var(--accent)]/15'
          : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
      }`}
      title={`Jump to frame ${index + 1}`}
    >
      <canvas
        ref={ref}
        width={48}
        height={48}
        className="checkerboard h-full w-full rounded"
        style={{ imageRendering: 'pixelated' }}
      />
      <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/75 px-1 text-[9px] font-semibold tabular-nums text-white leading-tight">
        {index + 1}
      </span>
    </button>
  )
}

export function LoopingSpriteDemo() {
  const [mode, setMode] = useState<PreviewMode>('smooth')
  const [bg, setBg] = useState<PreviewBg>('checker')
  const [fps, setFps] = useState(6)
  const [playing, setPlaying] = useState(true)
  const [activeFrame, setActiveFrame] = useState(0)
  const [frameCanvases, setFrameCanvases] = useState<HTMLCanvasElement[]>([])

  useEffect(() => {
    setFrameCanvases(NORMALIZED_FRAMES.map((f) => renderFrameToCanvas(f, 192)))
  }, [])

  const bgClass =
    bg === 'checker'
      ? 'checkerboard'
      : bg === 'light'
        ? 'bg-[#f8fafc]'
        : 'bg-[#0b0d12]'

  return (
    <section className="border-t border-[var(--border)] bg-[var(--bg-panel)]/40 py-16">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
            Live animation preview
          </span>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Crisp frame-by-frame or smooth crossfade
          </h2>
          <p className="mt-2.5 max-w-[54ch] text-sm leading-relaxed text-[var(--text-secondary)]">
            Preview transparent animated sprites before exporting. Toggle between stepped pixel
            playback and smooth crossfade transitions with 4×4 Bayer ordered alpha dithering.
          </p>

          {/* Controls */}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>

            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
              <button
                type="button"
                onClick={() => setMode('standard')}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  mode === 'standard'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => setMode('smooth')}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  mode === 'smooth'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Smooth crossfade
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
              <span className="w-11 tabular-nums font-medium">{fps} FPS</span>
              <input
                type="range"
                min={2}
                max={14}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                aria-label="Preview animation FPS"
              />
            </div>

            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] p-0.5">
              {(['checker', 'light', 'dark'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setBg(opt)}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-medium capitalize transition-colors ${
                    bg === opt
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt === 'checker' ? 'Transparent' : opt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive preview card with mini timeline */}
        <div className="lg:col-span-6">
          <div className="mx-auto max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3">
            <div className="mb-2.5 flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-secondary)]">slime-bounce.gif</span>
              <span className="tabular-nums">
                Frame {activeFrame + 1} / {NORMALIZED_FRAMES.length} · 16×16
              </span>
            </div>

            <div
              className={`${bgClass} flex aspect-square max-h-64 w-full items-center justify-center rounded-xl border border-[var(--border)] p-4 transition-colors`}
            >
              <div className="h-44 w-44 sm:h-48 sm:w-48">
                <SlimeCanvas
                  frames={frameCanvases}
                  size={192}
                  mode={mode}
                  fps={fps}
                  playing={playing}
                  activeFrame={activeFrame}
                  onFrameChange={setActiveFrame}
                />
              </div>
            </div>

            {/* Mini frame strip */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] p-2">
              <div className="flex items-center gap-1.5">
                {NORMALIZED_FRAMES.map((frame, idx) => (
                  <FrameThumb
                    key={idx}
                    frame={frame}
                    index={idx}
                    active={activeFrame === idx}
                    onClick={() => {
                      setPlaying(false)
                      setActiveFrame(idx)
                    }}
                  />
                ))}
              </div>
              <span className="hidden pr-1 text-[10px] font-medium text-[var(--text-muted)] sm:inline">
                {mode === 'smooth' ? 'Smooth GIF' : 'Stepped GIF'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const CHANGELOG_ITEMS = [
  {
    version: '1.4.3',
    tag: 'Latest',
    items: [
      'Installable PWA support for desktop, Android, and iPhone/iPad with an Install App button on the landing page',
      'Centered Projects | Community | Minigames header navigation with a new Minigames coming soon page',
      'Smooth project preview modal before entering the editor with Edit, Publish, Copy, Sync, Delete, and Open actions',
      'Real-time Live Collaboration with shared live session cards, rich chat invite previews, and automatic solo cleanup',
      'Mobile-friendly studio dock with pocket pen trays, collapsible desktop panels, and Current-Frame Wiggle GIF export',
    ],
  },
  {
    version: '1.3.9',
    tag: 'Alpha',
    items: [
      'Docked bottom-right 1-on-1 Chat with Mutuals list, creator search, online dots & live last-active status',
      'Edit, delete, and react to chat messages with 5 custom reaction icons (Heart, Like, Haha, Wow, Angry)',
      'Admin System Gifts with Activity | System notifications, animated gift reveal modal & atomic claiming',
      'Admin User Management Role selector (User / Developer) granting the shining Developer tag',
      'Avatar borders & improved light-mode contrast across notifications, follow toasts, chat & community',
    ],
  },
  {
    version: '1.3.0',
    tag: 'Alpha',
    items: [
      'Hex Token currency with real-time animated balance badge and /tokens store page',
      '13 avatar borders including 5 new Christmas editions (Elf, Festive Berries, Snowflake, Festive Candy, Fairy Lights)',
      'Profile banners with custom color wheel tinting and 5 animated WebGL2 profile backgrounds',
      'Side-by-side Customize Profile modal with live preview, smart sorting, discounts & confetti unlock celebration',
      'Admin sidebar console with Asset Creation border calibrator, Asset Management pricing/discounts & Give Tokens modal',
      'Avatar borders displayed across Community gallery cards, preview modals, headers & comments',
    ],
  },
  {
    version: '1.2.8',
    tag: 'Alpha',
    items: [
      'Real-time notifications with live top-right popup toasts (onSnapshot)',
      'Dynamic Open Graph share metadata for profiles (/u/:uid) and posts (/community?post=id)',
      'Make a copy / duplicate button on project cards',
      'Custom comment emojis (:love:, :like:, :haha:, :sad:, :angry:, :thinking:, :sob:, :wow:) with picker & autocomplete',
      'Drawing Fill Bucket (G), tool hover stroke previews, and clear Brush/Layer Opacity labels',
      'Fixed layer compositing order on published posts & 8-handle selection stretching',
    ],
  },
  {
    version: '1.2.5',
    tag: 'Alpha',
    items: [
      'Square edge-to-edge Community & Profile previews with hover checkerboard',
      'Compact anchored profile dropdown with View My Profile shortcut',
      'Facebook-style creator profile header with bio & inline posts · likes · followers · following',
      'Follow, Follow back, Mutual & Unfollow system with follow notifications and list modal',
      'Alpha Badge Event with admin toggle (/admin) & custom shining Developer badge with hover tooltips',
    ],
  },
  {
    version: '1.2.0',
    tag: 'Alpha',
    items: [
      'Community showcase tab with animated sprite/drawing previews & PulseHeart reactions',
      'Publish modal with live card preview, mode-locked categories & confetti celebration',
      'Threaded comments with replies, reactions, inline editing & undo-delete fuse',
      'Notifications bell for post hearts, comments, replies, and comment hearts',
      'Public creator profiles (/u/:uid) with stats, shareable links & works grid',
      'Interactive pixel-art 404 page and Open Graph / Twitter Card SEO meta tags',
    ],
  },
  {
    version: '1.1.0',
    tag: 'Alpha',
    items: [
      'Draggable timeline frames with live insertion indicator',
      'Local-to-account claiming for projects created before signing in',
      'Live TopBar save status (Saving, Synced, Local, offline/limit warnings)',
      'Account project isolation on logout + sign-out confirmation popup',
      'In-app Feedback modal with pixel confetti & admin dashboard (/admin)',
      'Code-split routes and modals for faster initial landing load',
    ],
  },
  {
    version: '1.0.0',
    tag: 'Alpha',
    items: [
      'Dual studio modes: snapped Pixel Art grid & 5-pen Paper Drawing',
      'Per-frame layers, blend modes, opacity, multi-select grouping (Ctrl+G)',
      'Select tool with Shift aspect resize, free-angle rotation, and All Frames transform',
      'Ctrl+V paste-to-pixel image import & one-click background removal',
      'GIF, Sprite Sheet, and PNG export with transparent smooth crossfade',
    ],
  },
]

export function ChangelogSection() {
  const latest = CHANGELOG_ITEMS.slice(0, 2)
  const older = CHANGELOG_ITEMS.slice(2)
  const [openOlder, setOpenOlder] = useState<string | null>(null)

  return (
    <section className="border-t border-[var(--border)] py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-8 max-w-xl">
          <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
            Alpha changelog
          </span>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            What&apos;s new in Hexel
          </h2>
        </div>

        {/* First 2 latest versions shown open */}
        <div className="grid gap-4 md:grid-cols-2">
          {latest.map((entry) => (
            <div
              key={entry.version}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg-panel)] p-6"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  v{entry.version}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    entry.tag === 'Latest'
                      ? 'border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {entry.tag}
                </span>
              </div>
              <ul className="mt-4 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {entry.items.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Older versions as smooth FAQ-style collapsible rows */}
        {older.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {older.map((entry) => {
              const isOpen = openOlder === entry.version
              return (
                <div
                  key={entry.version}
                  className={`overflow-hidden rounded-xl border transition-colors duration-200 ${
                    isOpen
                      ? 'border-[var(--accent)]/50 bg-[var(--bg-panel)]'
                      : 'border-[var(--border)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenOlder(isOpen ? null : entry.version)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        v{entry.version}
                      </span>
                      <span className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        {entry.tag}
                      </span>
                      <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
                        · {entry.items.length} updates
                      </span>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-all duration-300 ${
                        isOpen
                          ? 'rotate-45 border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]'
                          : 'rotate-0 border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <ul className="space-y-2 border-t border-[var(--border)] px-5 py-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {entry.items.map((line) => (
                          <li key={line} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

const FAQ_ITEMS = [
  {
    q: 'Do I need an account to draw or animate?',
    a: 'No. You can create pixel art, draw on paper, use layers, frames, and transforms right away as a guest. A free Google account is only needed when you want to export GIFs, sprite sheets, or PNGs — or sync projects across devices.',
  },
  {
    q: 'What happens to projects I made before signing in?',
    a: 'They stay safely in your browser. After signing in with Google, they appear with a Local badge and a dedicated Local filter pill so you can move them into your account one by one or all at once.',
  },
  {
    q: 'Can other people see my projects when I sign out?',
    a: 'No. Projects saved under your Google account are isolated to your account ID and hidden immediately when you sign out. Cloud Firestore rules strictly enforce owner-only access.',
  },
  {
    q: 'How do transparent smooth GIF exports work?',
    a: 'GIF only supports binary transparency (on or off). When you enable Smooth crossfade, Hexel uses 4×4 Bayer ordered alpha dithering to blend intermediate frames smoothly while keeping the background transparent.',
  },
  {
    q: 'What if a drawing is too large for cloud sync?',
    a: 'Cloud Firestore documents have a 1 MB size limit. If a large multi-layer drawing exceeds it, Hexel keeps your work saved safely in browser IndexedDB and shows a Local only indicator in the top bar.',
  },
  {
    q: 'Can I back up my editable projects offline?',
    a: 'Yes. Use Save or Save As anytime to download a portable .spritestudio file with every frame, layer, blend mode, and palette intact, and re-import it later on any device.',
  },
]

export function FaqSection({ onOpenFeedback }: { onOpenFeedback?: () => void }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <section className="border-t border-[var(--border)] bg-[var(--bg-panel)]/40 py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-8 text-center">
          <span className="text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
            Questions
          </span>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Frequently asked
          </h2>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Quick answers about saving, accounts, exports, and privacy in Hexel.
          </p>
        </div>

        <div className="space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx
            return (
              <div
                key={item.q}
                className={`overflow-hidden rounded-xl border transition-colors duration-200 ${
                  isOpen
                    ? 'border-[var(--accent)]/50 bg-[var(--bg-panel)]'
                    : 'border-[var(--border)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-[var(--text-primary)]"
                >
                  <span>{item.q}</span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-all duration-300 ${
                      isOpen
                        ? 'rotate-45 border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]'
                        : 'rotate-0 border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </button>

                {/* Smooth height + opacity accordion animation */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {onOpenFeedback && (
          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            Still have a question or found a bug?{' '}
            <button
              type="button"
              onClick={onOpenFeedback}
              className="font-medium text-[var(--accent)] hover:underline"
            >
              Send feedback
            </button>
          </p>
        )}
      </div>
    </section>
  )
}
