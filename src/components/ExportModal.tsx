import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import {
  downloadBlob,
  exportFramesToGifBlob,
  exportFrameToPng,
  exportSpriteSheetPng,
  exportWiggleFrameToGifBlob,
} from '@/io/exportGif'
import { useEditorStore } from '@/store/useEditorStore'

type ExportFormat = 'gif' | 'spritesheet' | 'png'

const SCALE_OPTIONS = [1, 2, 4, 8]

const FORMAT_OPTIONS: Array<{ id: ExportFormat; label: string; ext: string }> = [
  { id: 'gif', label: 'GIF', ext: '.gif' },
  { id: 'spritesheet', label: 'Sprite Sheet', ext: '.png' },
  { id: 'png', label: 'Current Frame', ext: '.png' },
]

export function ExportModal() {
  const open = useEditorStore((s) => s.exportOpen)
  const setOpen = useEditorStore((s) => s.setExportOpen)
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const studioMode = useEditorStore((s) => s.studioMode)
  const storeFps = useEditorStore((s) => s.fps)
  const wiggleStrokes = useEditorStore((s) => s.wiggleStrokes)

  const [format, setFormat] = useState<ExportFormat>('gif')
  const [scale, setScale] = useState(width <= 64 ? 4 : width <= 128 ? 2 : 1)
  const [fps, setFps] = useState(storeFps)
  const [loop, setLoop] = useState(true)
  const [transparent, setTransparent] = useState(true)
  const [bgColor, setBgColor] = useState('#111113')
  const [smoothBlend, setSmoothBlend] = useState(false)
  const [smoothSteps, setSmoothSteps] = useState(2)
  const [exportFrameWiggle, setExportFrameWiggle] = useState(true)
  const [filename, setFilename] = useState('sprite-animation')
  const [busy, setBusy] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const activeFrame = frames.find((f) => f.id === activeFrameId) ?? frames[0]
  const activeFrameHasWiggle = Boolean(
    activeFrame && wiggleStrokes.some((s) => s.frameId === activeFrame.id)
  )
  const currentFrameAsWiggleGif = format === 'png' && activeFrameHasWiggle && exportFrameWiggle

  useEffect(() => {
    if (open) {
      setFps(storeFps)
      setScale(width <= 64 ? 4 : width <= 128 ? 2 : 1)
    }
  }, [open, storeFps, width])

  useEffect(() => {
    if (!open) {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
        setPreviewUrl(null)
      }
      return
    }

    const timer = window.setTimeout(() => {
      try {
        if (format === 'gif') {
          const blob = exportFramesToGifBlob({
            frames,
            fps,
            scale: Math.min(scale, 4),
            loop,
            backgroundColor: transparent ? null : bgColor,
            smoothSteps: smoothBlend ? smoothSteps : 0,
          })
          const nextUrl = URL.createObjectURL(blob)
          setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev)
            return nextUrl
          })
          return
        }

        if (format === 'spritesheet') {
          const s = Math.min(scale, 2)
          const frameW = spriteEngine.width * s
          const frameH = spriteEngine.height * s
          const sheet = document.createElement('canvas')
          sheet.width = frameW * Math.max(1, frames.length)
          sheet.height = frameH
          const ctx = sheet.getContext('2d')!
          ctx.imageSmoothingEnabled = studioMode === 'drawing'
          frames.forEach((frame, idx) => {
            const rendered = spriteEngine.renderFrameToCanvas(frame, s)
            ctx.drawImage(rendered, idx * frameW, 0)
          })
          const dataUrl = sheet.toDataURL('image/png')
          setPreviewUrl((prev) => {
            if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev)
            return dataUrl
          })
          return
        }

        // Current frame preview (Animated Wiggle GIF or Static PNG)
        if (!activeFrame) return
        if (currentFrameAsWiggleGif) {
          const blob = exportWiggleFrameToGifBlob({
            frame: activeFrame,
            scale: Math.min(scale, 2),
            backgroundColor: transparent ? null : bgColor,
            fps: 7,
            loop: true,
          })
          const nextUrl = URL.createObjectURL(blob)
          setPreviewUrl((prev) => {
            if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev)
            return nextUrl
          })
          return
        }
        const rendered = spriteEngine.renderFrameToCanvas(activeFrame, Math.min(scale, 2))
        const dataUrl = rendered.toDataURL('image/png')
        setPreviewUrl((prev) => {
          if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev)
          return dataUrl
        })
      } catch {
        // Ignore transient preview errors
      }
    }, 90)
    return () => window.clearTimeout(timer)
  }, [open, format, frames, activeFrame, activeFrameId, currentFrameAsWiggleGif, studioMode, fps, scale, loop, transparent, bgColor, smoothBlend, smoothSteps])

  if (!open) return null

  const outW = format === 'spritesheet' ? width * scale * frames.length : width * scale
  const outH = height * scale
  const totalGifFrames =
    format === 'gif' && smoothBlend && frames.length > 1
      ? frames.length + (loop ? frames.length : frames.length - 1) * smoothSteps
      : frames.length
  const safeName = (filename.trim() || 'sprite-animation').replace(/\.(gif|png)$/i, '')
  const activeExt = currentFrameAsWiggleGif
    ? '.gif'
    : (FORMAT_OPTIONS.find((f) => f.id === format)?.ext ?? '.gif')

  const handleExport = () => {
    if (format === 'png') {
      if (!activeFrame) return
      if (currentFrameAsWiggleGif) {
        setBusy(true)
        window.setTimeout(() => {
          try {
            const blob = exportWiggleFrameToGifBlob({
              frame: activeFrame,
              scale,
              backgroundColor: transparent ? null : bgColor,
              fps: 7,
              loop: true,
            })
            downloadBlob(blob, `${safeName}.gif`)
          } finally {
            setBusy(false)
          }
        }, 20)
        return
      }
      exportFrameToPng(activeFrame, scale, `${safeName}.png`)
      return
    }

    if (format === 'spritesheet') {
      exportSpriteSheetPng(frames, scale, `${safeName}-sheet.png`)
      return
    }

    setBusy(true)
    window.setTimeout(() => {
      try {
        const blob = exportFramesToGifBlob({
          frames,
          fps,
          scale,
          loop,
          backgroundColor: transparent ? null : bgColor,
          smoothSteps: smoothBlend ? smoothSteps : 0,
        })
        downloadBlob(blob, `${safeName}.gif`)
      } finally {
        setBusy(false)
      }
    }, 20)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        className="flex h-[590px] max-h-[90vh] w-full max-w-md flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Export As</h2>
            <p className="text-xs tabular-nums text-[var(--text-secondary)]">
              {totalGifFrames !== frames.length
                ? `${frames.length} → ${totalGifFrames} frames`
                : `${frames.length} frame${frames.length === 1 ? '' : 's'}`}{' '}
              · {outW}×{outH} px output
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close export modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format picker */}
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormat(opt.id)}
              className={`h-8 rounded-md text-xs font-medium transition-colors ${
                format === opt.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Live preview for GIF, Sprite Sheet, and Current Frame */}
        <div className="checkerboard mb-4 flex h-40 shrink-0 items-center justify-center overflow-x-auto overflow-y-hidden rounded-xl border border-[var(--border)] p-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${format} preview`}
              className={
                format === 'spritesheet'
                  ? 'max-h-32 max-w-none object-contain'
                  : 'max-h-32 max-w-full object-contain'
              }
              style={{ imageRendering: studioMode === 'drawing' ? 'auto' : 'pixelated' }}
            />
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Generating preview…</span>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              File name
            </label>
            <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)]">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="h-9 flex-1 bg-transparent px-3 text-sm text-[var(--text-primary)] outline-none"
                placeholder="sprite-animation"
              />
              <span className="pr-3 text-xs font-medium text-[var(--text-muted)]">
                {format === 'spritesheet' ? '-sheet.png' : activeExt}
              </span>
            </div>
          </div>

          <div className={`grid gap-3 ${format === 'gif' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Export Scale
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
                {SCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setScale(opt)}
                    className={`h-7 rounded-md text-xs font-medium tabular-nums transition-colors ${
                      scale === opt
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt}×
                  </button>
                ))}
              </div>
            </div>

            {format === 'gif' && (
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                  <span>Speed</span>
                  <span className="tabular-nums text-[var(--text-primary)]">{fps} FPS</span>
                </label>
                <div className="flex h-9 items-center rounded-lg bg-[var(--bg-surface)] px-3">
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-panel)] accent-[var(--accent)]"
                  />
                </div>
              </div>
            )}
          </div>

          {format === 'gif' && (
            <>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={transparent}
                    onChange={(e) => setTransparent(e.target.checked)}
                    className="h-4 w-4 rounded accent-[var(--accent)]"
                  />
                  Transparent background
                </label>
                {!transparent && (
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="h-6 w-8 cursor-pointer rounded border border-[var(--border-strong)] bg-transparent p-0"
                    aria-label="GIF background color"
                  />
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 px-1 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={loop}
                  onChange={(e) => setLoop(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--accent)]"
                />
                Loop animation forever
              </label>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
                <label className="flex cursor-pointer items-center justify-between text-xs text-[var(--text-primary)]">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={smoothBlend}
                      onChange={(e) => setSmoothBlend(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--accent)]"
                    />
                    Smooth crossfade between frames
                  </span>
                  {smoothBlend && (
                    <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                      +{smoothSteps} in-between
                    </span>
                  )}
                </label>

                {smoothBlend && (
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Blend frames
                    </span>
                    <div className="grid grid-cols-4 gap-1 rounded-md bg-[var(--bg-panel)] p-0.5">
                      {[1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setSmoothSteps(n)}
                          className={`h-6 w-7 rounded text-[11px] font-medium tabular-nums transition-colors ${
                            smoothSteps === n
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {smoothBlend && transparent && (
                  <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                    Uses pixel-dithered fade so transparency stays crisp in GIF.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

          {format === 'png' && activeFrameHasWiggle && (
            <div className="mt-2 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Squiggly Animation
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  3 boil frames · 7 FPS
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-panel)] p-0.5">
                <button
                  type="button"
                  onClick={() => setExportFrameWiggle(true)}
                  className={`h-7 rounded-md text-xs font-medium transition-colors ${
                    exportFrameWiggle
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Wiggle GIF
                </button>
                <button
                  type="button"
                  onClick={() => setExportFrameWiggle(false)}
                  className={`h-7 rounded-md text-xs font-medium transition-colors ${
                    !exportFrameWiggle
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Static PNG
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex shrink-0 items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {busy
              ? 'Encoding…'
              : format === 'gif'
                ? 'Export GIF'
                : format === 'spritesheet'
                  ? 'Export Sprite Sheet'
                  : currentFrameAsWiggleGif
                    ? 'Export Wiggle GIF'
                    : 'Export PNG'}
          </button>
        </div>
      </div>
    </div>
  )
}
