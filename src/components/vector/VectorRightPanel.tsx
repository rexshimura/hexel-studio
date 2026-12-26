import {
  ArrowDown,
  ArrowUp,
  Ban,
  Copy,
  EyeOff,
  Minimize2,
  Spline,
  Trash2,
  Waypoints,
} from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import { ARTBOARD_PRESETS, DEFAULT_PALETTE } from '@/types'
import { pointsToSmoothPathD, simplifyPoints } from '@/utils/vectorSvg'

export function VectorRightPanel() {
  const paperStyle = useEditorStore((s) => s.paperStyle)
  const setPaperStyle = useEditorStore((s) => s.setPaperStyle)
  const vectorTool = useEditorStore((s) => s.vectorTool)
  const setVectorTool = useEditorStore((s) => s.setVectorTool)
  const vectorEraserMode = useEditorStore((s) => s.vectorEraserMode)
  const setVectorEraserMode = useEditorStore((s) => s.setVectorEraserMode)
  const vectorShapes = useEditorStore((s) => s.vectorShapes)
  const selectedVectorId = useEditorStore((s) => s.selectedVectorId)
  const vectorStroke = useEditorStore((s) => s.vectorStroke)
  const setVectorStroke = useEditorStore((s) => s.setVectorStroke)
  const vectorFill = useEditorStore((s) => s.vectorFill)
  const setVectorFill = useEditorStore((s) => s.setVectorFill)
  const vectorStrokeWidth = useEditorStore((s) => s.vectorStrokeWidth)
  const setVectorStrokeWidth = useEditorStore((s) => s.setVectorStrokeWidth)
  const vectorOpacity = useEditorStore((s) => s.vectorOpacity)
  const setVectorOpacity = useEditorStore((s) => s.setVectorOpacity)
  const updateVectorShape = useEditorStore((s) => s.updateVectorShape)
  const deleteVectorShape = useEditorStore((s) => s.deleteVectorShape)
  const duplicateVectorShape = useEditorStore((s) => s.duplicateVectorShape)
  const reorderVectorShape = useEditorStore((s) => s.reorderVectorShape)

  const selectedShape = selectedVectorId
    ? vectorShapes.find((s) => s.id === selectedVectorId) ?? null
    : null

  const activeStroke = selectedShape ? selectedShape.stroke : vectorStroke
  const activeFill = selectedShape ? selectedShape.fill : vectorFill
  const activeStrokeWidth = selectedShape ? selectedShape.strokeWidth : vectorStrokeWidth
  const activeOpacity = selectedShape ? selectedShape.opacity : vectorOpacity

  const applyStroke = (val: string) => {
    setVectorStroke(val)
    if (selectedShape) {
      updateVectorShape(selectedShape.id, (sh) => ({ ...sh, stroke: val }))
    }
  }

  const applyFill = (val: string) => {
    setVectorFill(val)
    if (selectedShape) {
      updateVectorShape(selectedShape.id, (sh) => ({ ...sh, fill: val }))
    }
  }

  const applyStrokeWidth = (val: number) => {
    setVectorStrokeWidth(val)
    if (selectedShape) {
      updateVectorShape(selectedShape.id, (sh) => ({ ...sh, strokeWidth: val }))
    }
  }

  const applyOpacity = (val: number) => {
    setVectorOpacity(val)
    if (selectedShape) {
      updateVectorShape(selectedShape.id, (sh) => ({ ...sh, opacity: val }))
    }
  }

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-panel)] md:flex">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <Spline className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            {selectedShape ? 'Selected Shape' : 'Vector Style'}
          </span>
        </div>
        <span className="rounded bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
          SVG
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3.5">
        {/* Eraser mode toggle (shown when Eraser tool is active) */}
        {vectorTool === 'eraser' && (
          <div className="rounded-xl border border-red-500/25 bg-red-500/8 p-2.5">
            <span className="mb-1.5 block text-[10px] font-semibold tracking-wider text-red-300 uppercase">
              Eraser Mode
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'segment', label: 'Segment' },
                  { id: 'subpath', label: 'Path' },
                  { id: 'layer', label: 'Layer' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVectorEraserMode(m.id)}
                  className={`h-7 rounded-lg text-[10px] font-semibold transition-colors ${
                    vectorEraserMode === m.id
                      ? 'bg-red-500 text-white'
                      : 'border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-[var(--text-muted)]">
              {vectorEraserMode === 'segment'
                ? 'Trim only the section between intersections.'
                : vectorEraserMode === 'subpath'
                  ? 'Delete one continuous line/path (even inside a merged layer).'
                  : 'Delete the entire layer / merged group.'}
            </p>
          </div>
        )}

        {/* Artboard color */}
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
            Artboard color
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
                  aria-label={`${paper.label} artboard`}
                  style={paper.color ? { backgroundColor: paper.color } : undefined}
                  className={`h-6 w-6 rounded-full border transition-transform ${
                    paper.color === null ? 'checkerboard' : ''
                  } ${
                    active
                      ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/35'
                      : 'border-[var(--border-strong)] hover:scale-105'
                  }`}
                />
              )
            })}
          </div>
        </div>

        {/* Stroke */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Stroke</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyStroke('none')}
                title="No stroke"
                className={`flex h-6 w-6 items-center justify-center rounded border text-[var(--text-secondary)] ${
                  activeStroke === 'none'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Ban className="h-3 w-3" />
              </button>
              <input
                type="color"
                value={activeStroke === 'none' ? '#09090b' : activeStroke}
                onChange={(e) => applyStroke(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
              />
            </div>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {DEFAULT_PALETTE.map((c) => (
              <button
                key={`s-${c}`}
                type="button"
                onClick={() => applyStroke(c)}
                style={{ backgroundColor: c }}
                className={`h-5 w-full rounded border transition-transform ${
                  activeStroke === c
                    ? 'scale-110 border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'border-white/10 hover:scale-105'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Fill */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Fill</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyFill('none')}
                title="Transparent fill"
                className={`flex h-6 w-6 items-center justify-center rounded border text-[var(--text-secondary)] ${
                  activeFill === 'none'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Ban className="h-3 w-3" />
              </button>
              <input
                type="color"
                value={activeFill === 'none' ? '#3b82f6' : activeFill}
                onChange={(e) => applyFill(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
              />
            </div>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {DEFAULT_PALETTE.map((c) => (
              <button
                key={`f-${c}`}
                type="button"
                onClick={() => applyFill(c)}
                style={{ backgroundColor: c }}
                className={`h-5 w-full rounded border transition-transform ${
                  activeFill === c
                    ? 'scale-110 border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'border-white/10 hover:scale-105'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Stroke width */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--text-secondary)]">Stroke width</span>
            <span className="tabular-nums text-[var(--text-primary)]">{activeStrokeWidth}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={48}
            step={0.5}
            value={activeStrokeWidth}
            onChange={(e) => applyStrokeWidth(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
        </div>

        {/* Opacity */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--text-secondary)]">Opacity</span>
            <span className="tabular-nums text-[var(--text-primary)]">
              {Math.round(activeOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            step={1}
            value={Math.round(activeOpacity * 100)}
            onChange={(e) => applyOpacity(Number(e.target.value) / 100)}
            className="w-full accent-[var(--accent)]"
          />
        </div>

        {/* Selected shape actions */}
        {selectedShape && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-2.5">
            <div className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Arrange &amp; Edit
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => reorderVectorShape(selectedShape.id, 'up')}
                title="Bring forward"
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => reorderVectorShape(selectedShape.id, 'down')}
                title="Send backward"
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => duplicateVectorShape(selectedShape.id)}
                title="Duplicate"
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteVectorShape(selectedShape.id)}
                title="Delete shape"
                className="flex h-8 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                updateVectorShape(selectedShape.id, (sh) => ({
                  ...sh,
                  guide: !sh.guide,
                }))
              }
              title="Thin construction mark (visible while editing, hidden on export)"
              className={`mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                selectedShape.guide
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                  : 'border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" />
              {selectedShape.guide ? 'Guide Mark (Hidden on Export)' : 'Set as Guide Mark'}
            </button>

            {(selectedShape.kind === 'path' || selectedShape.kind === 'line') && (
              <div className="mt-2 flex flex-col gap-1.5 border-t border-[var(--border)] pt-2">
                <button
                  type="button"
                  onClick={() => setVectorTool(vectorTool === 'node' ? 'select' : 'node')}
                  className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                    vectorTool === 'node'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Waypoints className="h-3.5 w-3.5" />
                  {vectorTool === 'node' ? 'Done Editing Points' : 'Edit Points (A)'}
                </button>

                {selectedShape.kind === 'path' && !selectedShape.subPaths && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateVectorShape(selectedShape.id, (sh) => {
                          if (sh.kind !== 'path') return sh
                          const closed = !sh.closed
                          return { ...sh, closed, d: pointsToSmoothPathD(sh.points, closed) }
                        })
                      }
                      className="flex h-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {selectedShape.closed ? 'Open Path' : 'Close Path'}
                    </button>
                    <button
                      type="button"
                      disabled={selectedShape.points.length <= 3}
                      onClick={() =>
                        updateVectorShape(selectedShape.id, (sh) => {
                          if (sh.kind !== 'path') return sh
                          const nextPts = simplifyPoints(sh.points, 22)
                          if (nextPts.length === sh.points.length) return sh
                          return { ...sh, points: nextPts, d: pointsToSmoothPathD(nextPts, sh.closed) }
                        })
                      }
                      title="Reduce extra points for smoother logo curves"
                      className="flex h-7 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Minimize2 className="h-3 w-3" />
                      Simplify
                    </button>
                  </div>
                )}

                {vectorTool === 'node' && (
                  <p className="text-[10px] leading-snug text-[var(--text-muted)]">
                    Drag nodes to reshape. Click line to add a point. Alt+click a node to remove it.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
