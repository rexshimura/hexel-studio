import { useEffect, useState } from 'react'
import { Download, Spline, X } from 'lucide-react'
import { downloadBlob } from '@/io/exportGif'
import { useEditorStore } from '@/store/useEditorStore'
import {
  buildVectorSvgString,
  getPaperHex,
  renderVectorSvgToCanvas,
} from '@/utils/vectorSvg'

type VectorExportFormat = 'svg' | 'png'
const PNG_SCALES = [1, 2, 4, 8]

export function VectorExportModal() {
  const open = useEditorStore((s) => s.exportOpen)
  const setOpen = useEditorStore((s) => s.setExportOpen)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const paperStyle = useEditorStore((s) => s.paperStyle)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const projectName = useEditorStore((s) => s.projectName)
  const vectorShapes = useEditorStore((s) => s.vectorShapes)

  const [format, setFormat] = useState<VectorExportFormat>('svg')
  const [scale, setScale] = useState(2)
  const [transparent, setTransparent] = useState(paperStyle === 'transparent')
  const [filename, setFilename] = useState('vector-artwork')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTransparent(paperStyle === 'transparent')
    const slug = (projectName || 'vector-artwork')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
    setFilename(slug || 'vector-artwork')
  }, [open, projectName, paperStyle])

  if (!open) return null

  const bgColor = transparent ? null : getPaperHex(paperStyle) ?? '#ffffff'
  const svgMarkup = buildVectorSvgString(vectorShapes, width, height, {
    backgroundColor: bgColor,
    frameId: activeFrameId,
  })
  const previewUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`

  const handleExport = async () => {
    setBusy(true)
    try {
      const safeName = filename.trim() || 'vector-artwork'
      if (format === 'svg') {
        const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
        downloadBlob(blob, `${safeName}.svg`)
      } else {
        const canvas = await renderVectorSvgToCanvas(
          vectorShapes,
          width,
          height,
          scale,
          bgColor,
          activeFrameId
        )
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => {
            if (b) resolve(b)
            else reject(new Error('Could not encode PNG'))
          }, 'image/png')
        })
        downloadBlob(blob, `${safeName}-${width * scale}x${height * scale}.png`)
      }
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Spline className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Export Vector Artwork
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 p-5 md:grid-cols-2">
          {/* Preview */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Live Preview
            </span>
            <div className="checkerboard flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] p-4">
              <img
                src={previewUrl}
                alt="Vector export preview"
                className="max-h-full max-w-full rounded-sm shadow-md"
              />
            </div>
            <span className="text-center text-[11px] tabular-nums text-[var(--text-muted)]">
              {format === 'svg'
                ? 'Lossless vector · scales infinitely'
                : `${width * scale}×${height * scale} px raster PNG`}
            </span>
          </div>

          {/* Options */}
          <div className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('svg')}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                    format === 'svg'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                      : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="text-xs font-semibold">.SVG</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Infinite sharpness</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('png')}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                    format === 'png'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                      : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="text-xs font-semibold">.PNG</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Crisp scaled image</span>
                </button>
              </div>
            </div>

            {format === 'png' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Scale
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {PNG_SCALES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`h-8 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                        scale === s
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
              <span className="text-xs text-[var(--text-primary)]">Transparent background</span>
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                className="accent-[var(--accent)]"
              />
            </label>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Filename
              </label>
              <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)]">
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="h-9 flex-1 bg-transparent px-3 text-xs text-[var(--text-primary)] outline-none"
                />
                <span className="pr-3 text-xs font-medium text-[var(--text-muted)]">
                  .{format}
                </span>
              </div>
            </div>

            <div className="mt-auto flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExport()}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {busy ? 'Exporting…' : `Download .${format.toUpperCase()}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
