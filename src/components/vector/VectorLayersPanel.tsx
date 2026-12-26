import { useState } from 'react'
import { ArrowDown, ArrowUp, Layers, Merge, Spline, Trash2 } from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import type { VectorShape } from '@/types'
import { mergeVectorShapes } from '@/utils/vectorSvg'

function shapeLabel(shape: VectorShape, index: number): string {
  const num = index + 1
  if (shape.kind === 'path') {
    if (shape.subPaths && shape.subPaths.length > 1) return `Merged ${num}`
    return `Path ${num}`
  }
  if (shape.kind === 'line') return `Line ${num}`
  if (shape.kind === 'rect') return `Rectangle ${num}`
  return `Ellipse ${num}`
}

export function VectorLayersPanel() {
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const activeLayerId = useEditorStore((s) => s.activeLayerId)
  const vectorShapes = useEditorStore((s) => s.vectorShapes)
  const selectedVectorId = useEditorStore((s) => s.selectedVectorId)
  const setSelectedVectorId = useEditorStore((s) => s.setSelectedVectorId)
  const setVectorTool = useEditorStore((s) => s.setVectorTool)
  const commitVectorHistory = useEditorStore((s) => s.commitVectorHistory)
  const deleteVectorShape = useEditorStore((s) => s.deleteVectorShape)
  const reorderVectorShape = useEditorStore((s) => s.reorderVectorShape)
  const clearVectorShapes = useEditorStore((s) => s.clearVectorShapes)

  const [multiIds, setMultiIds] = useState<string[]>([])

  const frameShapes = vectorShapes.filter((s) => s.frameId === activeFrameId)
  const mergeableShapes = frameShapes.filter((s) => !s.guide)
  const activeSelectedIds = multiIds.filter((id) => frameShapes.some((s) => s.id === id))
  const effectiveSelectedSet = new Set(
    activeSelectedIds.length > 0
      ? activeSelectedIds
      : selectedVectorId
        ? [selectedVectorId]
        : []
  )

  const selectShape = (id: string, isMulti: boolean) => {
    if (isMulti) {
      const base = new Set(effectiveSelectedSet)
      if (base.has(id)) base.delete(id)
      else base.add(id)
      const next = Array.from(base)
      setMultiIds(next)
      setSelectedVectorId(next.length > 0 ? next[next.length - 1] : null)
      return
    }
    setMultiIds([])
    setSelectedVectorId(id)
    setVectorTool('select')
  }

  const mergeByIds = (ids: string[]) => {
    const idSet = new Set(ids)
    const toMerge = frameShapes.filter((s) => idSet.has(s.id))
    if (toMerge.length < 2) return
    const merged = mergeVectorShapes(toMerge, activeFrameId, activeLayerId)
    const firstIdx = vectorShapes.findIndex((s) => idSet.has(s.id))
    const remaining = vectorShapes.filter((s) => !idSet.has(s.id))
    const insertAt = Math.max(0, Math.min(remaining.length, firstIdx))
    const after = [
      ...remaining.slice(0, insertAt),
      merged,
      ...remaining.slice(insertAt),
    ]
    commitVectorHistory(vectorShapes, after)
    setMultiIds([])
    setSelectedVectorId(merged.id)
    setVectorTool('select')
  }

  return (
    <aside className="hidden w-52 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-panel)] md:flex">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border)] px-3">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            Layers ({frameShapes.length})
          </span>
        </div>
        {frameShapes.length > 0 && (
          <button
            type="button"
            onClick={clearVectorShapes}
            className="text-[10px] font-medium text-[var(--text-muted)] hover:text-red-400"
            title="Clear all shapes"
          >
            Clear
          </button>
        )}
      </div>

      {/* Merge controls */}
      {effectiveSelectedSet.size >= 2 ? (
        <div className="border-b border-[var(--border)] px-2 py-2">
          <button
            type="button"
            onClick={() => mergeByIds(Array.from(effectiveSelectedSet))}
            className="flex h-7 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <Merge className="h-3 w-3" />
            Merge Selected ({effectiveSelectedSet.size})
          </button>
        </div>
      ) : mergeableShapes.length >= 2 ? (
        <div className="flex items-center justify-between border-b border-[var(--border)] px-2.5 py-1.5">
          <span className="text-[9px] text-[var(--text-muted)]">Ctrl+click to multi-select</span>
          <button
            type="button"
            onClick={() => mergeByIds(mergeableShapes.map((s) => s.id))}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            title="Merge all non-guide shapes into one SVG path layer"
          >
            <Merge className="h-2.5 w-2.5" />
            Merge All
          </button>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
        {frameShapes.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] p-4 text-center">
            <Spline className="h-5 w-5 text-[var(--text-muted)]" />
            <p className="text-[11px] leading-snug text-[var(--text-muted)]">
              Every stroke and shape becomes its own editable SVG layer.
            </p>
          </div>
        ) : (
          [...frameShapes].reverse().map((shape) => {
            const idx = frameShapes.findIndex((s) => s.id === shape.id)
            const active = effectiveSelectedSet.has(shape.id)
            const isTop = idx === frameShapes.length - 1
            const isBottom = idx === 0

            return (
              <div
                key={shape.id}
                onClick={(e) => selectShape(shape.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border px-2 py-2 transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded border border-white/20"
                    style={{
                      backgroundColor: shape.fill !== 'none' ? shape.fill : 'transparent',
                      borderColor: shape.stroke !== 'none' ? shape.stroke : 'var(--border-strong)',
                      borderWidth: 2,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium leading-tight">
                      {shapeLabel(shape, idx)}
                    </div>
                    <div className="flex items-center gap-1 text-[9px] text-[var(--text-muted)] uppercase">
                      <span>{shape.kind}</span>
                      {shape.guide && (
                        <span className="rounded bg-sky-500/20 px-1 text-[8px] font-semibold text-sky-300">
                          Guide
                        </span>
                      )}
                      {shape.kind === 'path' && shape.subPaths && shape.subPaths.length > 1 && (
                        <span className="rounded bg-[var(--accent)]/20 px-1 text-[8px] font-semibold text-[var(--accent)]">
                          {shape.subPaths.length}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={isTop}
                    onClick={() => reorderVectorShape(shape.id, 'up')}
                    title="Bring forward"
                    className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isBottom}
                    onClick={() => reorderVectorShape(shape.id, 'down')}
                    title="Send backward"
                    className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteVectorShape(shape.id)}
                    title="Delete"
                    className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}
