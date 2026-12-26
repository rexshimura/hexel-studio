import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Folder,
  Lock,
  Plus,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import { useEditorStore } from '@/store/useEditorStore'
import { BLEND_MODE_LABELS, type BlendMode } from '@/types'

function LayerThumb({ layerId, renderTick }: { layerId: string; renderTick: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.imageSmoothingEnabled = false
    const src = spriteEngine.ensureLayer(layerId)
    const scale = Math.min(c.width / width, c.height / height)
    const dw = width * scale
    const dh = height * scale
    const dx = (c.width - dw) / 2
    const dy = (c.height - dh) / 2
    ctx.drawImage(src, dx, dy, dw, dh)
    // Also render any wiggle strokes belonging to this layer into its thumbnail
    if (spriteEngine.getWiggleStrokesForLayer(layerId).length > 0) {
      ctx.save()
      ctx.translate(dx, dy)
      ctx.scale(scale, scale)
      spriteEngine.drawLayerWiggles(ctx, layerId, 1, 0)
      ctx.restore()
    }
  }, [layerId, width, height, renderTick])

  return (
    <canvas
      ref={ref}
      width={30}
      height={30}
      className="checkerboard h-[30px] w-[30px] shrink-0 rounded border border-[var(--border)]"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

export function LayersPanel() {
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const activeLayerId = useEditorStore((s) => s.activeLayerId)
  const selectedLayerIds = useEditorStore((s) => s.selectedLayerIds)
  const panelSide = useEditorStore((s) => s.panelSide)
  const layersPanelCollapsed = useEditorStore((s) => s.layersPanelCollapsed)
  const toggleLayersPanelCollapsed = useEditorStore((s) => s.toggleLayersPanelCollapsed)
  const renderTick = useEditorStore((s) => s.renderTick)

  const selectLayer = useEditorStore((s) => s.selectLayer)
  const groupSelectedLayers = useEditorStore((s) => s.groupSelectedLayers)
  const ungroupLayerGroup = useEditorStore((s) => s.ungroupLayerGroup)
  const toggleGroupVisibility = useEditorStore((s) => s.toggleGroupVisibility)
  const addLayer = useEditorStore((s) => s.addLayer)
  const duplicateLayer = useEditorStore((s) => s.duplicateLayer)
  const deleteLayer = useEditorStore((s) => s.deleteLayer)
  const toggleLayerVisibility = useEditorStore((s) => s.toggleLayerVisibility)
  const toggleLayerLock = useEditorStore((s) => s.toggleLayerLock)
  const setLayerBlendMode = useEditorStore((s) => s.setLayerBlendMode)
  const renameLayer = useEditorStore((s) => s.renameLayer)
  const moveLayerOrder = useEditorStore((s) => s.moveLayerOrder)

  const [editingLayerId, setEditingLayerId] = useState<string | null>(null)

  const activeFrame = frames.find((f) => f.id === activeFrameId) ?? frames[0]
  const activeLayer = activeFrame?.layers.find((l) => l.id === activeLayerId)
  const frameNumber = frames.findIndex((f) => f.id === activeFrameId) + 1
  const layerCount = activeFrame?.layers.length ?? 0

  return (
    <aside
      className={`relative flex shrink-0 flex-col overflow-hidden bg-[var(--bg-panel)] select-none transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        layersPanelCollapsed ? 'w-9' : 'w-64'
      } ${
        panelSide === 'left'
          ? 'border-r border-[var(--border)]'
          : 'border-l border-[var(--border)]'
      }`}
    >
      {/* Collapsed slim vertical rail */}
      <button
        type="button"
        onClick={toggleLayersPanelCollapsed}
        tabIndex={layersPanelCollapsed ? 0 : -1}
        aria-hidden={!layersPanelCollapsed}
        className={`absolute inset-y-0 left-0 z-10 flex w-9 flex-col items-center gap-3 py-3 text-[var(--text-secondary)] transition-all duration-200 ease-out hover:text-[var(--text-primary)] ${
          layersPanelCollapsed
            ? 'opacity-100 delay-75'
            : 'pointer-events-none opacity-0'
        }`}
        title="Expand layers panel"
        aria-label="Expand layers panel"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-hover)]">
          {panelSide === 'right' ? (
            <ChevronLeft className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
        <span className="flex flex-1 items-center text-[10px] font-semibold tracking-[0.18em] text-[var(--text-muted)] uppercase [writing-mode:vertical-rl]">
          Layers
        </span>
        {layerCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-1 text-[9px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {layerCount}
          </span>
        )}
      </button>

      {/* Expanded panel content */}
      <div
        aria-hidden={layersPanelCollapsed}
        className={`flex h-full w-64 shrink-0 flex-col overflow-hidden p-3 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          layersPanelCollapsed
            ? panelSide === 'right'
              ? 'pointer-events-none translate-x-2 opacity-0'
              : 'pointer-events-none -translate-x-2 opacity-0'
            : 'translate-x-0 opacity-100'
        }`}
      >
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
          Layers · Frame {frameNumber}
        </h2>
        <div className="flex items-center gap-1">
          {selectedLayerIds.length >= 2 && (
            <button
              type="button"
              onClick={groupSelectedLayers}
              className="flex h-6 items-center gap-1 rounded bg-[var(--accent)]/15 px-1.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/25"
              title="Group selected layers (Ctrl+G)"
            >
              <Folder className="h-3 w-3" />
              Group
            </button>
          )}
          <button
            type="button"
            onClick={() => addLayer()}
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Add layer"
            aria-label="Add layer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleLayersPanelCollapsed}
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Collapse layers panel"
            aria-label="Collapse layers panel"
          >
            {panelSide === 'right' ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {activeLayer && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-2">
          <label
            htmlFor="blend-mode-select"
            className="shrink-0 pl-1 text-[11px] font-medium text-[var(--text-secondary)]"
          >
            Blend
          </label>
          <select
            id="blend-mode-select"
            value={activeLayer.blendMode}
            onChange={(e) => setLayerBlendMode(activeLayer.id, e.target.value as BlendMode)}
            className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          >
            {(Object.keys(BLEND_MODE_LABELS) as BlendMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {BLEND_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {activeFrame?.layers.map((layer, index) => {
          const isSelected = selectedLayerIds.includes(layer.id) || layer.id === activeLayerId
          const canDelete = activeFrame.layers.length > 1
          return (
            <div
              key={layer.id}
              onClick={(e) => selectLayer(layer.id, e.ctrlKey || e.metaKey || e.shiftKey)}
              onDoubleClick={() => setEditingLayerId(layer.id)}
              className={`group flex cursor-pointer flex-col gap-1.5 rounded-lg border px-2 py-2 transition-colors ${
                isSelected
                  ? 'border-[var(--accent)]/60 bg-[var(--accent)]/12 text-[var(--text-primary)]'
                  : 'border-transparent bg-[var(--bg-surface)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              } ${layer.groupId ? 'ml-2 border-l-2 border-l-[var(--accent)]/60' : ''}`}
              title="Ctrl/Shift+Click to select multiple layers and group"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleLayerVisibility(layer.id)
                  }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                  aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 opacity-45" />
                  )}
                </button>

                <LayerThumb layerId={layer.id} renderTick={renderTick} />

                <div className="min-w-0 flex-1">
                  {editingLayerId === layer.id ? (
                    <input
                      autoFocus
                      type="text"
                      defaultValue={layer.name}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        renameLayer(layer.id, e.target.value.trim() || layer.name)
                        setEditingLayerId(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameLayer(
                            layer.id,
                            (e.target as HTMLInputElement).value.trim() || layer.name
                          )
                          setEditingLayerId(null)
                        } else if (e.key === 'Escape') {
                          setEditingLayerId(null)
                        }
                      }}
                      className="h-6 w-full rounded border border-[var(--accent)] bg-[var(--bg-panel)] px-1.5 text-xs text-[var(--text-primary)] outline-none"
                    />
                  ) : (
                    <div className="truncate text-xs font-medium">{layer.name}</div>
                  )}
                  <div className="flex items-center gap-1 text-[10px] tabular-nums text-[var(--text-muted)]">
                    <span>{Math.round(layer.opacity * 100)}%</span>
                    {layer.blendMode !== 'source-over' && (
                      <span>· {BLEND_MODE_LABELS[layer.blendMode]}</span>
                    )}
                    {layer.groupId && layer.groupName && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleGroupVisibility(layer.groupId!)
                        }}
                        className="ml-0.5 inline-flex items-center gap-0.5 rounded bg-[var(--bg-active)] px-1 text-[9px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        title={`Toggle ${layer.groupName} visibility`}
                      >
                        <Folder className="h-2.5 w-2.5" />
                        {layer.groupName}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Action row — plenty of breathing room, never crowds the layer name */}
              <div className="flex items-center justify-end gap-0.5 border-t border-[var(--border)]/60 pt-1">
                {layer.groupId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      ungroupLayerGroup(layer.groupId!)
                    }}
                    className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-active)]"
                    title={`Ungroup ${layer.groupName || 'group'}`}
                  >
                    <Ungroup className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleLayerLock(layer.id)
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-active)]"
                  title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                >
                  {layer.locked ? (
                    <Lock className="h-3 w-3 text-[#f59e0b]" />
                  ) : (
                    <Unlock className="h-3 w-3 opacity-55" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={(e) => {
                    e.stopPropagation()
                    moveLayerOrder(layer.id, 'up')
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-active)] disabled:opacity-25"
                  title="Move layer up"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={index === activeFrame.layers.length - 1}
                  onClick={(e) => {
                    e.stopPropagation()
                    moveLayerOrder(layer.id, 'down')
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-active)] disabled:opacity-25"
                  title="Move layer down"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    duplicateLayer(layer.id)
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-active)]"
                  title="Duplicate layer"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={!canDelete}
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteLayer(layer.id)
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ef4444]/15 hover:text-[#ef4444] disabled:opacity-25"
                  title="Delete layer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <p className="mt-2 border-t border-[var(--border)] pt-2 text-[10px] text-[var(--text-muted)]">
        Ctrl/Shift+Click to select multiple &amp; group.
      </p>
      </div>
    </aside>
  )
}
