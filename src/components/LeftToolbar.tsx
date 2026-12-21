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
  icon: typeof Pencil
}

interface DrawingToolDef {
  key: string
  label: string
  shortcut: string
  icon: typeof Pencil
  pen?: PenType
  tool: ToolId
}

const PIXEL_TOOLS: PixelToolDef[] = [
  { id: 'pencil', label: 'Pencil / Brush', shortcut: '1', icon: Pencil },
  { id: 'eraser', label: 'Eraser', shortcut: '2', icon: Eraser },
  { id: 'bucket', label: 'Fill Bucket', shortcut: '3', icon: PaintBucket },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: '4', icon: Pipette },
  { id: 'line', label: 'Line', shortcut: '5', icon: Minus },
  { id: 'rect', label: 'Rectangle', shortcut: '6', icon: Square },
  { id: 'ellipse', label: 'Ellipse', shortcut: '7', icon: Circle },
  { id: 'move', label: 'Move Layer / Group', shortcut: '8', icon: Move },
  { id: 'select', label: 'Select & Move Area', shortcut: '9', icon: MousePointer2 },
]

const DRAWING_TOOLS: DrawingToolDef[] = [
  { key: 'ballpoint', label: 'Ballpoint Pen', shortcut: '1', icon: Pen, pen: 'ballpoint', tool: 'pencil' },
  { key: 'brushpen', label: 'Brush Pen', shortcut: '2', icon: PenTool, pen: 'brushpen', tool: 'pencil' },
  { key: 'marker', label: 'Marker', shortcut: '3', icon: Brush, pen: 'marker', tool: 'pencil' },
  { key: 'highlighter', label: 'Highlighter', shortcut: '4', icon: Highlighter, pen: 'highlighter', tool: 'pencil' },
  { key: 'pencil', label: 'Graphite Pencil', shortcut: '5', icon: Pencil, pen: 'pencil', tool: 'pencil' },
  { key: 'eraser', label: 'Eraser', shortcut: '6', icon: Eraser, tool: 'eraser' },
  { key: 'eyedropper', label: 'Eyedropper', shortcut: '7', icon: Pipette, tool: 'eyedropper' },
  { key: 'move', label: 'Move Layer / Group', shortcut: '8', icon: Move, tool: 'move' },
  { key: 'select', label: 'Select & Move Area', shortcut: '9', icon: MousePointer2, tool: 'select' },
]

export function LeftToolbar() {
  const studioMode = useEditorStore((s) => s.studioMode)
  const tool = useEditorStore((s) => s.tool)
  const penType = useEditorStore((s) => s.penType)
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
          ? DRAWING_TOOLS.map(({ key, label, shortcut, icon: Icon, pen, tool: targetTool }) => {
              const active = pen
                ? tool === 'pencil' && penType === pen
                : tool === targetTool
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (pen) setPenType(pen)
                    setTool(targetTool)
                  }}
                  title={`${label} (${shortcut})`}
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
              )
            })
          : PIXEL_TOOLS.map(({ id, label, shortcut, icon: Icon }) => {
              const active = tool === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  title={`${label} (${shortcut})`}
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
