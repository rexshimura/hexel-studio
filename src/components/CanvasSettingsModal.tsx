import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { saveCurrentProjectToLibrary } from '@/io/projectPersistence'
import { useEditorStore } from '@/store/useEditorStore'
import { CANVAS_PRESETS, DRAWING_PRESETS } from '@/types'

interface CanvasSettingsModalProps {
  open: boolean
  onClose: () => void
}

export function CanvasSettingsModal({ open, onClose }: CanvasSettingsModalProps) {
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const studioMode = useEditorStore((s) => s.studioMode)
  const resizeDocument = useEditorStore((s) => s.resizeDocument)

  const [w, setW] = useState(width)
  const [h, setH] = useState(height)
  const [scaleContent, setScaleContent] = useState(false)
  const [applyToAllFrames, setApplyToAllFrames] = useState(true)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!open) return
    setW(width)
    setH(height)
    setScaleContent(false)
    setApplyToAllFrames(true)
    setConfirming(false)
  }, [open, width, height])

  if (!open) return null

  const activeFrameNumber = frames.findIndex((f) => f.id === activeFrameId) + 1
  const safeW = Math.max(8, Math.min(1280, Math.round(Number.isFinite(w) ? w : width)))
  const safeH = Math.max(8, Math.min(1280, Math.round(Number.isFinite(h) ? h : height)))
  const unchanged = safeW === width && safeH === height
  const willCrop = !scaleContent && (safeW < width || safeH < height)
  const presets = studioMode === 'drawing' ? DRAWING_PRESETS : CANVAS_PRESETS

  const handleConfirm = async () => {
    resizeDocument(safeW, safeH, scaleContent, applyToAllFrames)
    await saveCurrentProjectToLibrary().catch(() => {})
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Canvas Settings
            </h2>
            <p className="text-xs tabular-nums text-[var(--text-secondary)]">
              Current size: {width}×{height} px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close canvas settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirming ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-3.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
                <div className="space-y-1 text-xs text-[var(--text-primary)]">
                  <p className="font-semibold">
                    Confirm resize: {width}×{height} → {safeW}×{safeH} px
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {scaleContent
                      ? applyToAllFrames
                        ? `All layers across all ${frames.length} frames will be scaled to the new size.`
                        : `Frame ${activeFrameNumber} will be scaled to the new size; other frames will stay centered at their original pixel scale.`
                      : willCrop
                        ? 'Pixels outside the smaller centered area will be cropped.'
                        : 'Extra transparent space will be added around your centered artwork.'}{' '}
                    Undo history will be cleared.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm()}
                className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Confirm Resize
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Quick presets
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

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Resize behavior
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setScaleContent(false)}
                  className={`h-8 rounded-md text-xs font-medium transition-colors ${
                    !scaleContent
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Crop / Extend
                </button>
                <button
                  type="button"
                  onClick={() => setScaleContent(true)}
                  className={`h-8 rounded-md text-xs font-medium transition-colors ${
                    scaleContent
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Scale artwork
                </button>
              </div>
            </div>

            {scaleContent && frames.length > 1 && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Apply scaling to
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
                  <button
                    type="button"
                    onClick={() => setApplyToAllFrames(true)}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      applyToAllFrames
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All frames ({frames.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyToAllFrames(false)}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      !applyToAllFrames
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Frame {activeFrameNumber} only
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unchanged}
                onClick={() => setConfirming(true)}
                className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40"
              >
                Apply Resize
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
