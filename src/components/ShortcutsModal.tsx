import { useState } from 'react'
import { X } from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'

interface ShortcutRow {
  keys: string
  action: string
}

interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const PIXEL_TOOL_KEYS: ShortcutRow[] = [
  { keys: '1 / B', action: 'Pencil / Brush' },
  { keys: '2 / E', action: 'Eraser (Solid or Soft)' },
  { keys: '3', action: 'Fill Bucket' },
  { keys: '4 / I', action: 'Eyedropper' },
  { keys: '5 / L', action: 'Line' },
  { keys: '6 / R', action: 'Rectangle' },
  { keys: '7 / O', action: 'Ellipse' },
  { keys: '8 / V', action: 'Move Layer / Group' },
  { keys: '9 / S', action: 'Select & Move Area' },
]

const DRAWING_TOOL_KEYS: ShortcutRow[] = [
  { keys: '1', action: 'Solid Pen' },
  { keys: '2', action: 'Ink Pen (tapered)' },
  { keys: '3', action: 'Highlighter (Round / Square)' },
  { keys: '4', action: 'Graphite Pencil' },
  { keys: '5', action: 'Crayon' },
  { keys: '6', action: 'Wiggle Solid Pen' },
  { keys: '7', action: 'Wiggle Ink Pen' },
  { keys: '8', action: 'Wiggle Highlighter' },
  { keys: '9', action: 'Wiggle Graphite' },
  { keys: '0', action: 'Wiggle Crayon' },
  { keys: 'B', action: 'Fill Bucket' },
  { keys: 'E', action: 'Eyedropper' },
  { keys: 'X', action: 'Eraser (incl. wiggle lines)' },
  { keys: 'M', action: 'Move Layer / Group' },
  { keys: 'S', action: 'Select & Move Area' },
]

const CANVAS_KEYS: ShortcutRow[] = [
  { keys: 'Alt + Scroll', action: 'Increase / decrease brush size (1–120px)' },
  { keys: '[ / ]', action: 'Step brush size down / up' },
  { keys: 'Right-Click', action: 'Quick erase (when enabled)' },
  { keys: 'Alt + Right-Click', action: 'Canvas quick actions menu' },
  { keys: 'Middle-Drag', action: 'Pan canvas' },
  { keys: 'Space + Drag', action: 'Pan canvas (alternate)' },
  { keys: 'Scroll', action: 'Zoom in / out' },
  { keys: 'Hold F', action: 'Spotlight active color' },
  { keys: 'G', action: 'Toggle pixel grid (Pixel Art)' },
]

const SELECTION_KEYS: ShortcutRow[] = [
  { keys: 'Drag inside', action: 'Lift & move selected pixels' },
  { keys: 'Drag corner', action: 'Resize selected pixels' },
  { keys: 'Shift + Corner', action: 'Resize (lock aspect ratio)' },
  { keys: 'Top handle', action: 'Rotate freely (any angle)' },
  { keys: 'Shift + Rotate', action: 'Snap rotation to 15° steps' },
  { keys: '↺ / ↻', action: 'Rotate 90° CCW / CW' },
  { keys: 'Backspace', action: 'Delete selected area' },
  { keys: 'Esc', action: 'Apply selection / close menu' },
]

const FRAME_KEYS: ShortcutRow[] = [
  { keys: 'Ctrl + D', action: 'Duplicate active frame' },
  { keys: 'Backspace', action: 'Delete active frame' },
  { keys: '← / →', action: 'Previous / next frame' },
  { keys: 'Enter', action: 'Play / pause animation' },
  { keys: 'Z', action: 'Toggle Onion Skin' },
]

const LAYER_COLOR_KEYS: ShortcutRow[] = [
  { keys: 'Ctrl/Shift + Click', action: 'Multi-select layers' },
  { keys: 'Ctrl + G', action: 'Group selected layers' },
  { keys: 'Double-click', action: 'Rename layer or project' },
  { keys: 'Drag color', action: 'Drop into Saved palette' },
  { keys: 'Right-click swatch', action: 'Remove saved color' },
]

const FILE_KEYS: ShortcutRow[] = [
  { keys: 'Ctrl + V', action: 'Paste image as new layer' },
  { keys: 'Ctrl + S', action: 'Save project (.spritestudio)' },
  { keys: 'Ctrl + Shift + S', action: 'Save project as…' },
  { keys: 'Ctrl + Shift + E', action: 'Export As (GIF / Sheet / PNG)' },
  { keys: 'Ctrl + Z', action: 'Undo (jumps to edited frame)' },
  { keys: 'Ctrl + Y', action: 'Redo (or Ctrl + Shift + Z)' },
  { keys: 'Alt + P', action: 'Toggle light / dark mode' },
  { keys: '?', action: 'Open shortcuts guidebook' },
]

function KeySection({ title, rows }: { title: string; rows: ShortcutRow[] }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]/70 p-3.5">
      <h3 className="mb-2.5 text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
        {title}
      </h3>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={`${row.keys}-${row.action}`} className="flex items-center justify-between gap-2.5 text-xs">
            <span className="text-[var(--text-secondary)]">{row.action}</span>
            <kbd className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-primary)]">
              {row.keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const studioMode = useEditorStore((s) => s.studioMode)
  const [tab, setTab] = useState<'pixel' | 'drawing'>(
    studioMode === 'drawing' ? 'drawing' : 'pixel'
  )

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Hexel Shortcuts Guidebook
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Complete reference for tools, selection transforms, canvas controls, frames, layers, and files.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close shortcuts guidebook"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {/* Mode-switchable tools card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]/70 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                  Tools
                </h3>
                <div className="flex items-center gap-0.5 rounded-md bg-[var(--bg-panel)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setTab('pixel')}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      tab === 'pixel'
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Pixel Art
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('drawing')}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      tab === 'drawing'
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Drawing
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {(tab === 'drawing' ? DRAWING_TOOL_KEYS : PIXEL_TOOL_KEYS).map((row) => (
                  <div key={row.keys} className="flex items-center justify-between gap-2.5 text-xs">
                    <span className="text-[var(--text-secondary)]">{row.action}</span>
                    <kbd className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-primary)]">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <KeySection title="Selection & Transform" rows={SELECTION_KEYS} />
            <KeySection title="Canvas & Brush" rows={CANVAS_KEYS} />
            <KeySection title="Frames & Animation" rows={FRAME_KEYS} />
            <KeySection title="Layers & Colors" rows={LAYER_COLOR_KEYS} />
            <KeySection title="File & General" rows={FILE_KEYS} />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg-surface)]/40 px-6 py-3">
          <span className="text-[11px] text-[var(--text-muted)]">
            Tip: drag &amp; drop PNG, JPG, WebP, GIF, or .spritestudio files directly onto the canvas.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}
