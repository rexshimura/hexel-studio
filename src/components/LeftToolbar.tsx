import { useEffect, useRef, useState } from 'react'
import {
  Brush,
  Circle,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Highlighter,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  Pen,
  Pencil,
  PenTool,
  Pipette,
  Square,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import type { PenType, ToolId } from '@/types'

interface PixelToolDef {
  id: ToolId
  label: string
  shortcut: string
  description: string
  icon: typeof Pencil
}

interface DrawingToolDef {
  key: string
  label: string
  shortcut: string
  description: string
  icon: typeof Pencil
  pen?: PenType
  tool: ToolId
}

const PIXEL_TOOLS: PixelToolDef[] = [
  { id: 'pencil', label: 'Pencil / Brush', shortcut: '1', description: 'Draw crisp pixels or smooth strokes.', icon: Pencil },
  { id: 'eraser', label: 'Eraser', shortcut: '2', description: 'Erase pixels from the active layer.', icon: Eraser },
  { id: 'bucket', label: 'Fill Bucket', shortcut: '3', description: 'Flood-fill connected color regions.', icon: PaintBucket },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: '4', description: 'Sample a color from the canvas.', icon: Pipette },
  { id: 'line', label: 'Line', shortcut: '5', description: 'Draw straight pixel lines.', icon: Minus },
  { id: 'rect', label: 'Rectangle', shortcut: '6', description: 'Draw outlined or filled boxes.', icon: Square },
  { id: 'ellipse', label: 'Ellipse', shortcut: '7', description: 'Draw circles and ellipses.', icon: Circle },
  { id: 'move', label: 'Move Layer / Group', shortcut: '8', description: 'Drag the active layer or group.', icon: Move },
  { id: 'select', label: 'Select & Move Area', shortcut: '9', description: 'Select, move, resize & rotate pixels.', icon: MousePointer2 },
]

const DRAWING_TOOLS: DrawingToolDef[] = [
  { key: 'ballpoint', label: 'Ballpoint Pen', shortcut: '1', description: 'Smooth, consistent everyday ink line.', icon: Pen, pen: 'ballpoint', tool: 'pencil' },
  { key: 'brushpen', label: 'Brush Pen', shortcut: '2', description: 'Tapered stroke with expressive flow.', icon: PenTool, pen: 'brushpen', tool: 'pencil' },
  { key: 'marker', label: 'Marker', shortcut: '3', description: 'Bold, solid broad-tip coverage.', icon: Brush, pen: 'marker', tool: 'pencil' },
  { key: 'highlighter', label: 'Highlighter', shortcut: '4', description: 'Translucent flat stroke for tinting.', icon: Highlighter, pen: 'highlighter', tool: 'pencil' },
  { key: 'pencil', label: 'Graphite Pencil', shortcut: '5', description: 'Soft sketching texture with subtle grain.', icon: Pencil, pen: 'pencil', tool: 'pencil' },
  { key: 'bucket', label: 'Fill Bucket', shortcut: 'G', description: 'Flood-fill enclosed areas with color.', icon: PaintBucket, tool: 'bucket' },
  { key: 'eraser', label: 'Eraser', shortcut: '6', description: 'Clear strokes from the active layer.', icon: Eraser, tool: 'eraser' },
  { key: 'eyedropper', label: 'Eyedropper', shortcut: '7', description: 'Pick a color directly from the paper.', icon: Pipette, tool: 'eyedropper' },
  { key: 'move', label: 'Move Layer / Group', shortcut: '8', description: 'Reposition the active layer or group.', icon: Move, tool: 'move' },
  { key: 'select', label: 'Select & Move Area', shortcut: '9', description: 'Select, move, resize & rotate strokes.', icon: MousePointer2, tool: 'select' },
]

function StrokePreview({ kind, color }: { kind: string; color: string }) {
  const strokeColor = color || 'currentColor'
  if (kind === 'ballpoint') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M8 17 C26 6, 44 22, 64 12 C82 3, 98 20, 112 11"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (kind === 'brushpen') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M8 18 C22 5, 42 22, 62 11 C80 2, 98 20, 112 10"
          fill="none"
          stroke={strokeColor}
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M6 19 C14 13, 24 8, 34 10"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (kind === 'marker') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M10 17 C28 9, 52 19, 76 11 C94 6, 102 15, 110 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="10"
          strokeLinecap="square"
          opacity="0.92"
        />
      </svg>
    )
  }
  if (kind === 'highlighter') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M8 14 L112 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="13"
          strokeLinecap="butt"
          opacity="0.38"
        />
        <line x1="8" y1="13" x2="112" y2="11" stroke={strokeColor} strokeWidth="0.75" opacity="0.25" />
      </svg>
    )
  }
  if (kind === 'pencil') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M8 17 C28 7, 46 21, 66 12 C84 4, 98 18, 112 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray="1.5 1.2"
          opacity="0.78"
        />
        <path
          d="M9 18 C29 8, 47 22, 67 13 C85 5, 99 19, 111 13"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.45"
        />
      </svg>
    )
  }
  if (kind === 'bucket') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <rect x="8" y="4" width="104" height="18" rx="4" fill={strokeColor} opacity="0.88" />
        <rect x="12" y="7" width="32" height="4" rx="2" fill="white" opacity="0.28" />
      </svg>
    )
  }
  if (kind === 'eraser') {
    return (
      <svg viewBox="0 0 120 26" className="h-6 w-full" aria-hidden="true">
        <path
          d="M8 16 C28 8, 48 18, 66 12 C84 6, 98 16, 112 12"
          fill="none"
          stroke="var(--text-muted)"
          strokeWidth="6"
          strokeLinecap="round"
          opacity="0.4"
        />
        <rect x="44" y="5" width="32" height="16" rx="4" fill="var(--bg-panel)" stroke="var(--border-strong)" />
      </svg>
    )
  }
  return null
}

export function LeftToolbar() {
  const studioMode = useEditorStore((s) => s.studioMode)
  const tool = useEditorStore((s) => s.tool)
  const penType = useEditorStore((s) => s.penType)
  const color = useEditorStore((s) => s.color)
  const setTool = useEditorStore((s) => s.setTool)
  const setPenType = useEditorStore((s) => s.setPenType)
  const flipActiveLayer = useEditorStore((s) => s.flipActiveLayer)
  const clearActiveLayer = useEditorStore((s) => s.clearActiveLayer)
  const removeActiveLayerBg = useEditorStore((s) => s.removeActiveLayerBg)

  const [bgOpen, setBgOpen] = useState(false)
  const [bgTolerance, setBgTolerance] = useState(40)
  const bgPopoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!bgOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (bgPopoverRef.current && !bgPopoverRef.current.contains(e.target as Node)) {
        setBgOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBgOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [bgOpen])

  return (
    <aside className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--bg-panel)] py-2 select-none">
      <div className="flex flex-col items-center gap-1">
        {studioMode === 'drawing'
          ? DRAWING_TOOLS.map(({ key, label, shortcut, description, icon: Icon, pen, tool: targetTool }) => {
              const active = pen
                ? tool === 'pencil' && penType === pen
                : tool === targetTool
              const hasPreview = ['ballpoint', 'brushpen', 'marker', 'highlighter', 'pencil', 'bucket', 'eraser'].includes(key)
              return (
                <div key={key} className="group/tool relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (pen) setPenType(pen)
                      setTool(targetTool)
                    }}
                    aria-label={label}
                    aria-pressed={active}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} />
                    <span
                      className={`pointer-events-none absolute right-1 bottom-0.5 text-[9px] font-semibold tabular-nums leading-none ${
                        active ? 'text-white/90' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {shortcut}
                    </span>
                  </button>

                  {/* Rich hover tooltip with stroke preview */}
                  <div className="pointer-events-none absolute top-1/2 left-full z-50 ml-2.5 w-48 -translate-y-1/2 scale-95 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 opacity-0 shadow-2xl transition-all duration-150 group-hover/tool:scale-100 group-hover/tool:opacity-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {label}
                      </span>
                      <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)] leading-none">
                        {shortcut}
                      </kbd>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">
                      {description}
                    </p>
                    {hasPreview && (
                      <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1.5">
                        <StrokePreview kind={key} color={color} />
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          : PIXEL_TOOLS.map(({ id, label, shortcut, description, icon: Icon }) => {
              const active = tool === id
              const hasPreview = id === 'pencil' || id === 'bucket' || id === 'eraser'
              return (
                <div key={id} className="group/tool relative">
                  <button
                    type="button"
                    onClick={() => setTool(id)}
                    aria-label={label}
                    aria-pressed={active}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} />
                    <span
                      className={`pointer-events-none absolute right-1 bottom-0.5 text-[9px] font-semibold tabular-nums leading-none ${
                        active ? 'text-white/90' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {shortcut}
                    </span>
                  </button>

                  <div className="pointer-events-none absolute top-1/2 left-full z-50 ml-2.5 w-44 -translate-y-1/2 scale-95 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 opacity-0 shadow-2xl transition-all duration-150 group-hover/tool:scale-100 group-hover/tool:opacity-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {label}
                      </span>
                      <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)] leading-none">
                        {shortcut}
                      </kbd>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">
                      {description}
                    </p>
                    {hasPreview && (
                      <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1.5">
                        <StrokePreview
                          kind={id === 'pencil' ? 'ballpoint' : id}
                          color={color}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
      </div>

      <div className="flex flex-col items-center gap-1 border-t border-[var(--border)] pt-2">
        {/* Remove Background tool with dedicated popover panel */}
        <div ref={bgPopoverRef} className="relative">
          <button
            type="button"
            onClick={() => setBgOpen((v) => !v)}
            title="Remove Background"
            aria-label="Remove Background"
            aria-expanded={bgOpen}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              bgOpen
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <WandSparkles className="h-4 w-4" />
          </button>

          {bgOpen && (
            <div className="absolute bottom-0 left-full z-40 ml-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 shadow-2xl">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <WandSparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Remove Background</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBgOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Close Remove Background panel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="mb-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Clears white or solid outer backgrounds from the active layer.
              </p>

              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">Tolerance</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {bgTolerance}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={bgTolerance}
                onChange={(e) => setBgTolerance(Number(e.target.value))}
                className="mb-3 block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                aria-label="Background removal tolerance"
              />

              <button
                type="button"
                onClick={() => {
                  removeActiveLayerBg(bgTolerance)
                  setBgOpen(false)
                }}
                className="h-8 w-full rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
              >
                Remove Background
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => flipActiveLayer('horizontal')}
          title="Flip layer horizontally"
          aria-label="Flip layer horizontally"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <FlipHorizontal2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => flipActiveLayer('vertical')}
          title="Flip layer vertically"
          aria-label="Flip layer vertically"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <FlipVertical2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={clearActiveLayer}
          title="Clear active layer"
          aria-label="Clear active layer"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </aside>
  )
}
