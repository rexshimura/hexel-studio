import { useEffect, useState } from 'react'
import {
  Brush,
  Circle,
  Eraser,
  Grid3X3,
  Highlighter,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  Pen,
  Pencil,
  PenTool,
  Pipette,
  Spline,
  Square,
  Waypoints,
  X,
} from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import { auth } from '@/lib/firebase'
import { clearActiveFileHandle, saveCurrentProjectToLibrary } from '@/io/projectPersistence'
import { useEditorStore } from '@/store/useEditorStore'
import {
  ARTBOARD_PRESETS,
  CANVAS_PRESETS,
  DRAWING_PRESETS,
  VECTOR_PRESETS,
  type PaperStyle,
  type StudioMode,
} from '@/types'

interface NewCanvasModalProps {
  onCreated?: () => void
}

const PREVIEW_PIXEL_TOOLS: Array<{ icon: typeof Pencil; key: string }> = [
  { icon: Pencil, key: 'B' },
  { icon: Eraser, key: 'E' },
  { icon: PaintBucket, key: 'G' },
  { icon: Pipette, key: 'I' },
  { icon: Minus, key: 'L' },
  { icon: Square, key: 'R' },
  { icon: Circle, key: 'O' },
  { icon: Move, key: 'M' },
  { icon: MousePointer2, key: 'S' },
]

const PREVIEW_DRAWING_TOOLS: Array<{ icon: typeof Pencil; key: string }> = [
  { icon: Pen, key: '1' },
  { icon: PenTool, key: '2' },
  { icon: Highlighter, key: '3' },
  { icon: Pencil, key: '4' },
  { icon: Brush, key: '5' },
  { icon: Eraser, key: 'E' },
  { icon: Pipette, key: 'I' },
  { icon: Move, key: 'M' },
  { icon: MousePointer2, key: 'S' },
]

const PREVIEW_VECTOR_TOOLS: Array<{ icon: typeof Pencil; key: string }> = [
  { icon: MousePointer2, key: 'V' },
  { icon: Waypoints, key: 'A' },
  { icon: Spline, key: 'P' },
  { icon: Minus, key: 'L' },
  { icon: Square, key: 'R' },
  { icon: Circle, key: 'O' },
  { icon: PaintBucket, key: 'G' },
  { icon: Eraser, key: 'E' },
]

export function NewCanvasModal({ onCreated }: NewCanvasModalProps) {
  const open = useEditorStore((s) => s.newCanvasOpen)
  const setOpen = useEditorStore((s) => s.setNewCanvasOpen)
  const newDocument = useEditorStore((s) => s.newDocument)

  const [mode, setMode] = useState<StudioMode>('pixel')
  const [name, setName] = useState('Untitled Sprite')
  const [w, setW] = useState(64)
  const [h, setH] = useState(64)
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('transparent')
  const isDevUser = auth?.currentUser?.email?.toLowerCase() === 'mortpauljpm03@gmail.com'

  useEffect(() => {
    if (!open) return
    setMode('pixel')
    setName('Untitled Sprite')
    setW(64)
    setH(64)
    setPaperStyle('transparent')
  }, [open])

  if (!open) return null

  const selectMode = (next: StudioMode) => {
    setMode(next)
    const isDefaultName =
      name === 'Untitled Sprite' || name === 'Untitled Drawing' || name === 'Untitled Vector'
    if (next === 'drawing') {
      if (isDefaultName) setName('Untitled Drawing')
      setW(768)
      setH(512)
      setPaperStyle('warm')
    } else if (next === 'vector') {
      if (isDefaultName) setName('Untitled Vector')
      setW(800)
      setH(600)
      setPaperStyle('white')
    } else {
      if (isDefaultName) setName('Untitled Sprite')
      setW(64)
      setH(64)
      setPaperStyle('transparent')
    }
  }

  const presets =
    mode === 'drawing'
      ? DRAWING_PRESETS
      : mode === 'vector'
        ? VECTOR_PRESETS
        : CANVAS_PRESETS
  const isArtboard = mode === 'drawing' || mode === 'vector'
  const modeLabel = mode === 'drawing' ? 'Drawing' : mode === 'vector' ? 'Vector' : 'Pixel Art'
  const createLabel = mode === 'drawing' ? 'Drawing' : mode === 'vector' ? 'Vector' : 'Sprite'
  const safeW = Math.max(8, Math.min(1280, Number.isFinite(w) ? w : 64))
  const safeH = Math.max(8, Math.min(1280, Number.isFinite(h) ? h : 64))
  const selectedBg = ARTBOARD_PRESETS.find((p) => p.id === paperStyle) ?? ARTBOARD_PRESETS[0]
  const paperColor = selectedBg.color
  const isTransparentBg = paperColor === null

  // Compute proportional preview canvas inside 220x190 stage
  const maxPrevW = 220
  const maxPrevH = 190
  const ratio = Math.min(maxPrevW / safeW, maxPrevH / safeH)
  const previewW = Math.max(36, Math.round(safeW * ratio))
  const previewH = Math.max(36, Math.round(safeH * ratio))
  const orientation =
    safeW === safeH ? 'Square' : safeW > safeH ? 'Landscape' : 'Portrait'

  const previewTools =
    mode === 'drawing'
      ? PREVIEW_DRAWING_TOOLS
      : mode === 'vector'
        ? PREVIEW_VECTOR_TOOLS
        : PREVIEW_PIXEL_TOOLS
  const displayTitle =
    name.trim() ||
    (mode === 'drawing'
      ? 'Untitled Drawing'
      : mode === 'vector'
        ? 'Untitled Vector'
        : 'Untitled Sprite')

  const handleCreate = async () => {
    newDocument(safeW, safeH, {
      name: displayTitle,
      studioMode: mode,
      paperStyle,
    })
    if (mode === 'pixel' && paperColor) {
      const layerId = useEditorStore.getState().activeLayerId
      const ctx = spriteEngine.getContext(layerId)
      ctx.fillStyle = paperColor
      ctx.fillRect(0, 0, safeW, safeH)
      useEditorStore.getState().bumpRender()
    }
    clearActiveFileHandle()
    await saveCurrentProjectToLibrary().catch(() => {})
    setOpen(false)
    onCreated?.()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl md:h-[560px] md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left column: selection & settings */}
        <div className="flex w-full flex-col justify-between p-5 md:w-[390px] md:shrink-0 md:border-r md:border-[var(--border)]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Create New Project
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Choose Pixel Art, Drawing, or Vector — each opens its own toolset.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
                aria-label="Close new project modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode selector */}
            <div className="mb-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => selectMode('pixel')}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                  mode === 'pixel'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Grid3X3 className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-xs font-semibold">Pixel Art</span>
                <span className="text-[10px] leading-tight text-[var(--text-muted)]">
                  Grid &amp; pixels
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectMode('drawing')}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                  mode === 'drawing'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <PenTool className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-xs font-semibold">Drawing</span>
                <span className="text-[10px] leading-tight text-[var(--text-muted)]">
                  Paper &amp; pens
                </span>
              </button>

              <button
                type="button"
                disabled={!isDevUser}
                onClick={() => {
                  if (!isDevUser) return
                  selectMode('vector')
                }}
                title={isDevUser ? 'Vector (dev preview — Soon for others)' : 'Vector is coming soon'}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                  mode === 'vector'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                } ${!isDevUser ? 'cursor-not-allowed opacity-60 hover:border-[var(--border)]' : ''}`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <Spline className="h-4 w-4 text-[var(--accent)]" />
                  <span className="rounded border border-[var(--border-strong)] bg-[var(--bg-app)]/70 px-1.5 py-0.5 text-[9px] font-medium tracking-wide leading-none uppercase text-[var(--text-muted)]">
                    Soon
                  </span>
                </div>
                <span className="text-xs font-semibold">Vector</span>
                <span className="text-[10px] leading-tight text-[var(--text-muted)]">
                  Crisp SVG paths
                </span>
              </button>
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Project name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate()
                }}
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                placeholder="My Sprite"
              />
            </div>

            <div className="mb-4 flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {mode === 'vector'
                  ? 'Artboard color'
                  : mode === 'drawing'
                    ? 'Paper color'
                    : 'Starting BG'}
              </span>
              <div className="flex items-center gap-2">
                {ARTBOARD_PRESETS.map((paper) => {
                  const active = paperStyle === paper.id
                  return (
                    <button
                      key={paper.id}
                      type="button"
                      onClick={() => setPaperStyle(paper.id)}
                      title={paper.label}
                      aria-label={`${paper.label} background`}
                      style={paper.color ? { backgroundColor: paper.color } : undefined}
                      className={`h-6 w-6 rounded-full border transition-transform ${
                        paper.color === null ? 'checkerboard' : ''
                      } ${
                        active
                          ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                          : 'border-[var(--border-strong)] hover:scale-105'
                      }`}
                    />
                  )
                })}
              </div>
            </div>

            <div className="mb-3">
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {mode === 'drawing' ? 'Paper ratio' : mode === 'vector' ? 'Artboard ratio' : 'Canvas ratio'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {presets.map((preset) => {
                  const active = safeW === preset.width && safeH === preset.height
                  return (
                    <button
                      key={`${preset.label}-${preset.width}x${preset.height}`}
                      type="button"
                      onClick={() => {
                        setW(preset.width)
                        setH(preset.height)
                      }}
                      className={`flex h-11 flex-col items-center justify-center rounded-lg border py-1.5 transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="text-xs font-semibold tabular-nums leading-tight">
                        {preset.label}
                      </span>
                      <span className="text-[10px] tabular-nums leading-tight text-[var(--text-muted)]">
                        {preset.width}×{preset.height}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Width (px)
                </label>
                <input
                  type="number"
                  min={8}
                  max={1280}
                  value={w}
                  onChange={(e) => setW(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Height (px)
                </label>
                <input
                  type="number"
                  min={8}
                  max={1280}
                  value={h}
                  onChange={(e) => setH(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleCreate()}
              className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Create {createLabel}
            </button>
          </div>
        </div>

        {/* Right column: live workspace preview */}
        <div className="relative hidden flex-1 flex-col bg-[var(--bg-app)] p-5 md:flex">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              Studio Preview
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="hidden h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
              aria-label="Close new project modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mini studio frame */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)]">
            {/* Mini top bar */}
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                  {displayTitle}
                </span>
                <span className="shrink-0 rounded bg-[var(--bg-surface)] px-1 py-0.5 text-[9px] font-medium text-[var(--text-secondary)]">
                  {modeLabel}
                </span>
              </div>
              <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">
                {safeW}×{safeH}
              </span>
            </div>

            {/* Mini middle workspace */}
            <div className="flex min-h-[250px] flex-1 overflow-hidden">
              {/* Mini left toolbar (pens / pixel tools / vector tools) */}
              <div className="flex w-9 shrink-0 flex-col items-center gap-1 border-r border-[var(--border)] bg-[var(--bg-panel)] py-1.5">
                {previewTools.map(({ icon: Icon, key }, idx) => {
                  const active = mode === 'vector' ? key === 'P' : idx === 0
                  return (
                    <div
                      key={`${mode}-${key}`}
                      className={`relative flex h-6 w-6 items-center justify-center rounded ${
                        active
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Icon className="h-3 w-3" strokeWidth={1.8} />
                      <span
                        className={`absolute right-0.5 bottom-0 text-[6px] font-semibold leading-none ${
                          active ? 'text-white/90' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {key}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Mini center canvas stage */}
              <div className="flex flex-1 items-center justify-center bg-[var(--bg-app)] p-4">
                <div
                  className={`flex items-center justify-center transition-all duration-200 ${
                    isTransparentBg ? 'checkerboard' : isArtboard ? 'rounded-sm' : ''
                  }`}
                  style={{
                    width: previewW,
                    height: previewH,
                    backgroundColor: !isTransparentBg && paperColor ? paperColor : undefined,
                    boxShadow:
                      isArtboard
                        ? '0 8px 22px rgba(0,0,0,0.28), 0 0 0 1px rgba(128,128,128,0.28)'
                        : '0 0 0 1px var(--canvas-ring)',
                  }}
                >
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                    style={{
                      backgroundColor:
                        isTransparentBg ? 'rgba(0,0,0,0.55)' : 'transparent',
                      color:
                        isTransparentBg
                          ? '#ffffff'
                          : paperStyle === 'slate'
                            ? '#e4e4e7'
                            : '#3f3f46',
                    }}
                  >
                    {safeW}×{safeH}
                  </span>
                </div>
              </div>

              {/* Mini right style panel */}
              <div className="hidden w-20 shrink-0 flex-col gap-2 border-l border-[var(--border)] bg-[var(--bg-panel)] p-2 sm:flex">
                <div className="space-y-1">
                  <div className="h-1.5 w-10 rounded bg-[var(--bg-active)]" />
                  <div className="flex items-center gap-0.5 pt-0.5">
                    {ARTBOARD_PRESETS.map((paper) => (
                      <span
                        key={paper.id}
                        style={paper.color ? { backgroundColor: paper.color } : undefined}
                        className={`h-2.5 w-2.5 rounded-full border ${
                          paper.color === null ? 'checkerboard' : ''
                        } ${
                          paperStyle === paper.id
                            ? 'border-[var(--accent)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-0.5 pt-0.5">
                  {['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#6366f1', '#18181b', '#ffffff'].map(
                    (c) => (
                      <span
                        key={c}
                        style={{ backgroundColor: c }}
                        className="h-2.5 rounded-[2px] border border-white/10"
                      />
                    )
                  )}
                </div>

                <div className="space-y-1 pt-1">
                  <div className="h-1 w-full rounded bg-[var(--bg-surface)]">
                    <div className="h-1 w-2/3 rounded bg-[var(--accent)]" />
                  </div>
                  <div className="h-1 w-full rounded bg-[var(--bg-surface)]">
                    <div className="h-1 w-4/5 rounded bg-[var(--accent)]/60" />
                  </div>
                </div>
              </div>

              {/* Mini Layers column (matches Drawing & Vector workspace) */}
              <div className="hidden w-16 shrink-0 flex-col gap-1 border-l border-[var(--border)] bg-[var(--bg-panel)] p-1.5 lg:flex">
                <div className="text-[7px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Layers
                </div>
                <div className="flex h-5 items-center gap-1 rounded border border-[var(--accent)]/50 bg-[var(--accent)]/12 px-1">
                  <span className="h-2 w-2 rounded-[2px] bg-[var(--accent)]/60" />
                  <span className="h-1.5 w-7 rounded bg-[var(--text-secondary)]/50" />
                </div>
                <div className="flex h-5 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1">
                  <span className="h-2 w-2 rounded-[2px] bg-[var(--text-muted)]/35" />
                  <span className="h-1.5 w-6 rounded bg-[var(--text-muted)]/35" />
                </div>
              </div>
            </div>

            {/* Mini bottom bar (timeline for Pixel/Drawing, static status for Vector) */}
            <div className="flex h-10 shrink-0 items-center gap-1.5 border-t border-[var(--border)] bg-[var(--bg-panel)] px-2.5">
              {mode === 'vector' ? (
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  Single artboard · Infinite SVG zoom
                </span>
              ) : (
                <>
                  <div className="flex h-6 w-6 items-center justify-center rounded border border-[var(--accent)] bg-[var(--accent)]/15 text-[8px] font-semibold tabular-nums text-[var(--text-primary)]">
                    1
                  </div>
                  <div className="flex h-6 w-6 items-center justify-center rounded border border-dashed border-[var(--border-strong)] text-[10px] text-[var(--text-muted)]">
                    +
                  </div>
                </>
              )}
              <span className="ml-auto text-[10px] tabular-nums text-[var(--text-muted)]">
                {orientation}
                {mode === 'drawing'
                  ? ` · ${selectedBg.label} paper`
                  : mode === 'vector'
                    ? ` · ${selectedBg.label}`
                    : ` · ${selectedBg.label} · Grid enabled`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
