import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, PanelLeft, PanelRight, Plus, X } from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import { useEditorStore } from '@/store/useEditorStore'
import { ARTBOARD_PRESETS } from '@/types'
import {
  applyToneToImageData,
  DEFAULT_TONE,
  isToneDefault,
  type ToneSettings,
} from '@/utils/toneAdjust'

function generateMonochromeGrid(hex: string): string[][] {
  const clean = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean) && !/^[0-9a-fA-F]{3}$/.test(clean)) {
    return []
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      default:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }

  const hslToHex = (hh: number, ss: number, ll: number): string => {
    const wrapH = ((hh % 1) + 1) % 1
    const clampS = Math.max(0, Math.min(1, ss))
    const clampL = Math.max(0, Math.min(1, ll))
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t
      if (tt < 0) tt += 1
      if (tt > 1) tt -= 1
      if (tt < 1 / 6) return p + (q - p) * 6 * tt
      if (tt < 1 / 2) return q
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
      return p
    }
    let rr: number
    let gg: number
    let bb: number
    if (clampS === 0) {
      rr = gg = bb = clampL
    } else {
      const q = clampL < 0.5 ? clampL * (1 + clampS) : clampL + clampS - clampL * clampS
      const p = 2 * clampL - q
      rr = hue2rgb(p, q, wrapH + 1 / 3)
      gg = hue2rgb(p, q, wrapH)
      bb = hue2rgb(p, q, wrapH - 1 / 3)
    }
    return (
      '#' +
      [rr, gg, bb]
        .map((n) => Math.round(n * 255).toString(16).padStart(2, '0'))
        .join('')
    )
  }

  const lightnessStops = [0.92, 0.82, 0.7, 0.58, 0.46, 0.34, 0.22, 0.12]
  const satFactors = [1, 0.68, 0.38, 0.14]

  // If the anchor color is achromatic (black/white/gray), step lightness slightly per row
  // so no two rows in the same column ever repeat the exact same color.
  if (s <= 0.02) {
    const grayOffsets = [0.05, 0.01, -0.04, -0.09]
    return grayOffsets.map((offset) =>
      lightnessStops.map((stop) => hslToHex(0, 0, Math.max(0.02, Math.min(0.99, stop + offset))))
    )
  }

  return satFactors.map((factor) =>
    lightnessStops.map((stop) => hslToHex(h, s * factor, stop))
  )
}

export function RightPanel() {
  const tool = useEditorStore((s) => s.tool)
  const studioMode = useEditorStore((s) => s.studioMode)
  const paperStyle = useEditorStore((s) => s.paperStyle)
  const panelSide = useEditorStore((s) => s.panelSide)
  const togglePanelSide = useEditorStore((s) => s.togglePanelSide)
  const toolPanelCollapsed = useEditorStore((s) => s.toolPanelCollapsed)
  const toggleToolPanelCollapsed = useEditorStore((s) => s.toggleToolPanelCollapsed)
  const color = useEditorStore((s) => s.color)
  const palette = useEditorStore((s) => s.palette)
  const savedPalette = useEditorStore((s) => s.savedPalette)
  const brushSize = useEditorStore((s) => s.brushSize)
  const brushOpacity = useEditorStore((s) => s.brushOpacity)
  const smudgeStrength = useEditorStore((s) => s.smudgeStrength)
  const smudgeHardness = useEditorStore((s) => s.smudgeHardness)
  const brushMode = useEditorStore((s) => s.brushMode)
  const penType = useEditorStore((s) => s.penType)
  const highlighterTip = useEditorStore((s) => s.highlighterTip)
  const paintBrushTip = useEditorStore((s) => s.paintBrushTip)
  const sprayCap = useEditorStore((s) => s.sprayCap)
  const sprayStrength = useEditorStore((s) => s.sprayStrength)
  const eraserMode = useEditorStore((s) => s.eraserMode)
  const shapeFilled = useEditorStore((s) => s.shapeFilled)
  const rightClickErase = useEditorStore((s) => s.rightClickErase)

  const setColor = useEditorStore((s) => s.setColor)
  const addSavedPaletteColor = useEditorStore((s) => s.addSavedPaletteColor)
  const removeSavedPaletteColor = useEditorStore((s) => s.removeSavedPaletteColor)
  const setBrushSize = useEditorStore((s) => s.setBrushSize)
  const setBrushOpacity = useEditorStore((s) => s.setBrushOpacity)
  const setSmudgeStrength = useEditorStore((s) => s.setSmudgeStrength)
  const setSmudgeHardness = useEditorStore((s) => s.setSmudgeHardness)
  const setBrushMode = useEditorStore((s) => s.setBrushMode)
  const setHighlighterTip = useEditorStore((s) => s.setHighlighterTip)
  const setPaintBrushTip = useEditorStore((s) => s.setPaintBrushTip)
  const setSprayCap = useEditorStore((s) => s.setSprayCap)
  const setSprayStrength = useEditorStore((s) => s.setSprayStrength)
  const setEraserMode = useEditorStore((s) => s.setEraserMode)
  const setPaperStyle = useEditorStore((s) => s.setPaperStyle)
  const setShapeFilled = useEditorStore((s) => s.setShapeFilled)
  const setRightClickErase = useEditorStore((s) => s.setRightClickErase)

  const [draggingSwatchOver, setDraggingSwatchOver] = useState(false)
  const [anchorColor, setAnchorColor] = useState(color)
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null)
  const [inspectorTab, setInspectorTab] = useState<'tool' | 'adjust'>('tool')
  const [layerTone, setLayerTone] = useState<ToneSettings>({ ...DEFAULT_TONE })
  const layerBaseRef = useRef<{ layerId: string; snapshot: ImageData } | null>(null)

  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const activeLayerId = useEditorStore((s) => s.activeLayerId)
  const selectionActive = useEditorStore((s) => s.selectionActive)
  const selectionTone = useEditorStore((s) => s.selectionTone)
  const setSelectionTone = useEditorStore((s) => s.setSelectionTone)
  const resetSelectionTone = useEditorStore((s) => s.resetSelectionTone)
  const setLayerOpacity = useEditorStore((s) => s.setLayerOpacity)
  const bumpRender = useEditorStore((s) => s.bumpRender)
  const syncHistoryFlags = useEditorStore((s) => s.syncHistoryFlags)

  const activeFrame = frames.find((f) => f.id === activeFrameId) ?? frames[0]
  const activeLayer = activeFrame?.layers.find((l) => l.id === activeLayerId)
  const activeTone = selectionActive ? selectionTone : layerTone
  const isDefaultTone = isToneDefault(activeTone)

  const applyLiveLayerTone = (layerId: string, nextTone: ToneSettings) => {
    const canvas = spriteEngine.ensureLayer(layerId)
    const ctx = canvas.getContext('2d')!
    if (!layerBaseRef.current || layerBaseRef.current.layerId !== layerId) {
      layerBaseRef.current = {
        layerId,
        snapshot: ctx.getImageData(0, 0, canvas.width, canvas.height),
      }
    }
    const next = applyToneToImageData(layerBaseRef.current.snapshot, nextTone)
    ctx.putImageData(next, 0, 0)
    bumpRender()
  }

  const updateToneField = (patch: Partial<ToneSettings>) => {
    if (!activeLayer) return
    if (selectionActive) {
      setSelectionTone(patch)
    } else {
      if (activeLayer.locked) return
      const next: ToneSettings = { ...layerTone, ...patch }
      setLayerTone(next)
      applyLiveLayerTone(activeLayer.id, next)
    }
  }

  const commitLayerHistoryIfPending = () => {
    const base = layerBaseRef.current
    if (!base) return
    spriteEngine.pushHistory(base.layerId, base.snapshot)
    syncHistoryFlags()
  }

  const handleResetTone = () => {
    if (selectionActive) {
      resetSelectionTone()
      return
    }
    if (layerBaseRef.current) {
      const { layerId, snapshot } = layerBaseRef.current
      const canvas = spriteEngine.ensureLayer(layerId)
      const ctx = canvas.getContext('2d')!
      ctx.putImageData(snapshot, 0, 0)
      layerBaseRef.current = null
      bumpRender()
    }
    setLayerTone({ ...DEFAULT_TONE })
  }

  useEffect(() => {
    const base = layerBaseRef.current
    if (base && base.layerId !== activeLayerId) {
      spriteEngine.pushHistory(base.layerId, base.snapshot)
      layerBaseRef.current = null
      setLayerTone({ ...DEFAULT_TONE })
      syncHistoryFlags()
    }
  }, [activeLayerId, syncHistoryFlags])

  const handleColorDragStart = (e: React.DragEvent, hex: string) => {
    e.dataTransfer.setData('text/x-hexel-color', hex)
    e.dataTransfer.setData('text/plain', hex)
    e.dataTransfer.effectAllowed = 'copy'
  }

  const handleSavedDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDraggingSwatchOver(false)
    const hex =
      e.dataTransfer.getData('text/x-hexel-color') ||
      e.dataTransfer.getData('text/plain')
    if (hex && /^#[0-9a-fA-F]{3,6}$/.test(hex.trim())) {
      addSavedPaletteColor(hex.trim())
    }
  }

  const isShapeTool = tool === 'rect' || tool === 'ellipse'
  const shadeRows = generateMonochromeGrid(anchorColor)

  return (
    <aside
      className={`relative flex shrink-0 flex-col overflow-hidden bg-[var(--bg-panel)] select-none transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        toolPanelCollapsed ? 'w-9' : 'w-64'
      } ${
        panelSide === 'left'
          ? 'border-r border-[var(--border)]'
          : 'border-l border-[var(--border)]'
      }`}
    >
      {/* Collapsed slim vertical rail */}
      <button
        type="button"
        onClick={toggleToolPanelCollapsed}
        tabIndex={toolPanelCollapsed ? 0 : -1}
        aria-hidden={!toolPanelCollapsed}
        className={`absolute inset-y-0 left-0 z-10 flex w-9 flex-col items-center gap-3 py-3 text-[var(--text-secondary)] transition-all duration-200 ease-out hover:text-[var(--text-primary)] ${
          toolPanelCollapsed
            ? 'opacity-100 delay-75'
            : 'pointer-events-none opacity-0'
        }`}
        title="Expand tool & adjust panel"
        aria-label="Expand tool & adjust panel"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-hover)]">
          {panelSide === 'right' ? (
            <ChevronLeft className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
        <span className="flex flex-1 items-center text-[10px] font-semibold tracking-[0.18em] text-[var(--text-muted)] uppercase [writing-mode:vertical-rl]">
          Tool
        </span>
      </button>

      {/* Expanded panel content */}
      <div
        aria-hidden={toolPanelCollapsed}
        className={`flex h-full w-64 shrink-0 flex-col overflow-y-auto transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          toolPanelCollapsed
            ? panelSide === 'right'
              ? 'pointer-events-none translate-x-2 opacity-0'
              : 'pointer-events-none -translate-x-2 opacity-0'
            : 'translate-x-0 opacity-100'
        }`}
      >
      {/* Tool / Adjustments tabbed section */}
      <section className="border-b border-[var(--border)] p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-2 gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setInspectorTab('tool')}
              className={`h-6.5 rounded-md text-[11px] font-medium transition-colors ${
                inspectorTab === 'tool'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Tool
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('adjust')}
              className={`flex h-6.5 items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors ${
                inspectorTab === 'adjust'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>Adjust</span>
              {!isDefaultTone && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={togglePanelSide}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title={panelSide === 'right' ? 'Move panel to left' : 'Move panel to right'}
              aria-label={panelSide === 'right' ? 'Move panel to left' : 'Move panel to right'}
            >
              {panelSide === 'right' ? (
                <PanelLeft className="h-3.5 w-3.5" />
              ) : (
                <PanelRight className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleToolPanelCollapsed}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Collapse tool & adjust panel"
              aria-label="Collapse tool & adjust panel"
            >
              {panelSide === 'right' ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {inspectorTab === 'tool' ? (
          <div className="h-[228px]">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Size</span>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {brushSize}px
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={120}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="mb-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
              aria-label="Brush size"
            />

        {tool === 'smudge' ? (
          <>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Smudge Strength</span>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {Math.round(smudgeStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(smudgeStrength * 100)}
              onChange={(e) => setSmudgeStrength(Number(e.target.value) / 100)}
              className="mb-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
              aria-label="Smudge strength"
            />

            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Hardness</span>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {Math.round(smudgeHardness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(smudgeHardness * 100)}
              onChange={(e) => setSmudgeHardness(Number(e.target.value) / 100)}
              className="mb-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
              aria-label="Smudge hardness"
            />
          </>
        ) : (
          <>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">Brush Opacity</span>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {Math.round(brushOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(brushOpacity * 100)}
              onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
              className="mb-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
              aria-label="Brush opacity"
            />
          </>
        )}

        {studioMode === 'drawing' ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-[var(--text-secondary)]">Paper</span>
            <div className="flex items-center gap-1.5">
              {ARTBOARD_PRESETS.map((paper) => {
                const active = paperStyle === paper.id
                return (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => setPaperStyle(paper.id)}
                    title={`${paper.label} paper`}
                    aria-label={`${paper.label} paper`}
                    style={paper.color ? { backgroundColor: paper.color } : undefined}
                    className={`h-5 w-5 rounded-full border transition-transform ${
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
        ) : (
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setBrushMode('pixel')}
              className={`h-7 rounded-md text-xs font-medium transition-colors ${
                brushMode === 'pixel'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Pixel Crisp
            </button>
            <button
              type="button"
              onClick={() => setBrushMode('smooth')}
              className={`h-7 rounded-md text-xs font-medium transition-colors ${
                brushMode === 'smooth'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Smooth
            </button>
          </div>
        )}

        {isShapeTool && (
          <label className="mt-2.5 flex cursor-pointer items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Fill shape</span>
            <input
              type="checkbox"
              checked={shapeFilled}
              onChange={(e) => setShapeFilled(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent)]"
            />
          </label>
        )}

        {studioMode === 'drawing' && (penType === 'highlighter' || penType === 'wiggle-highlighter') && (
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">Tip</span>
            <div className="grid grid-cols-2 gap-0.5 rounded-md bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setHighlighterTip('round')}
                className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                  highlighterTip === 'round'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Smooth rounded highlighter tip"
              >
                Round
              </button>
              <button
                type="button"
                onClick={() => setHighlighterTip('square')}
                className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                  highlighterTip === 'square'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Flat square chisel highlighter tip"
              >
                Square
              </button>
            </div>
          </div>
        )}

        {studioMode === 'drawing' && penType === 'paintbrush' && tool === 'pencil' && (
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">Tip</span>
            <div className="grid grid-cols-2 gap-0.5 rounded-md bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setPaintBrushTip('flat')}
                className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                  paintBrushTip === 'flat'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Bold flat-bristle acrylic brush tip"
              >
                Flat
              </button>
              <button
                type="button"
                onClick={() => setPaintBrushTip('pointed')}
                className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                  paintBrushTip === 'pointed'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Tapered pointed-tip brush with sharp pointy ends"
              >
                Pointed
              </button>
            </div>
          </div>
        )}

        {studioMode === 'drawing' && penType === 'spraycan' && tool === 'pencil' && (
          <div className="mt-2.5 space-y-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] text-[var(--text-secondary)]">Spray Strength</span>
                <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                  {Math.round(sprayStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(sprayStrength * 100)}
                onChange={(e) => setSprayStrength(Number(e.target.value) / 100)}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                aria-label="Spray strength"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--text-secondary)]">Cap</span>
              <div className="grid grid-cols-3 gap-0.5 rounded-md bg-[var(--bg-surface)] p-0.5">
                {(
                  [
                    { id: 'fat', label: 'Fat', title: 'Soft aerosol mist core with fine splatter halo' },
                    { id: 'chisel', label: 'Chisel', title: 'Angled calligraphy graffiti spray fan' },
                    { id: 'drip', label: 'Drip', title: 'High-pressure tag nozzle with slow-stroke drips' },
                  ] as const
                ).map((cap) => (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => setSprayCap(cap.id)}
                    className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                      sprayCap === cap.id
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title={cap.title}
                  >
                    {cap.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-secondary)]">Eraser</span>
          <div className="grid grid-cols-2 gap-0.5 rounded-md bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setEraserMode('solid')}
              className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                eraserMode === 'solid'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Hard 100% eraser"
            >
              Solid
            </button>
            <button
              type="button"
              onClick={() => setEraserMode('soft')}
              className={`h-6 rounded px-2 text-[11px] font-medium transition-colors ${
                eraserMode === 'soft'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Gentle faded soft eraser"
            >
              Soft
            </button>
          </div>
        </div>

        <label className="mt-2.5 flex cursor-pointer items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>Right-click to erase</span>
          <input
            type="checkbox"
            checked={rightClickErase}
            onChange={(e) => setRightClickErase(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--accent)]"
          />
        </label>
          </div>
        ) : (
          <div className="flex h-[228px] flex-col justify-between">
            {activeLayer ? (
              <>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="truncate pr-2 text-[var(--text-muted)]">
                    Target:{' '}
                    <span className="font-medium text-[var(--text-primary)]">
                      {selectionActive ? 'Selected pixels' : activeLayer.name}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={isDefaultTone}
                    onClick={handleResetTone}
                    className="shrink-0 font-medium text-[var(--accent)] hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    Reset
                  </button>
                </div>

                {/* 1. Exposure */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Exposure</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {activeTone.exposure > 0 ? `+${activeTone.exposure}` : activeTone.exposure}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    disabled={!selectionActive && activeLayer.locked}
                    value={activeTone.exposure}
                    onChange={(e) => updateToneField({ exposure: Number(e.target.value) })}
                    onPointerUp={commitLayerHistoryIfPending}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)] disabled:opacity-40"
                    aria-label="Exposure"
                  />
                </div>

                {/* 2. Brightness */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Brightness</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {activeTone.brightness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    disabled={!selectionActive && activeLayer.locked}
                    value={activeTone.brightness}
                    onChange={(e) => updateToneField({ brightness: Number(e.target.value) })}
                    onPointerUp={commitLayerHistoryIfPending}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)] disabled:opacity-40"
                    aria-label="Brightness"
                  />
                </div>

                {/* 3. Contrast */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Contrast</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {activeTone.contrast}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    disabled={!selectionActive && activeLayer.locked}
                    value={activeTone.contrast}
                    onChange={(e) => updateToneField({ contrast: Number(e.target.value) })}
                    onPointerUp={commitLayerHistoryIfPending}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)] disabled:opacity-40"
                    aria-label="Contrast"
                  />
                </div>

                {/* 4. Opacity */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Layer Opacity</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {Math.round(activeLayer.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(activeLayer.opacity * 100)}
                    onChange={(e) => setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                    aria-label="Opacity"
                  />
                </div>

                {/* 5. Saturation */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Saturation</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {activeTone.saturation}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    disabled={!selectionActive && activeLayer.locked}
                    value={activeTone.saturation}
                    onChange={(e) => updateToneField({ saturation: Number(e.target.value) })}
                    onPointerUp={commitLayerHistoryIfPending}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)] disabled:opacity-40"
                    aria-label="Saturation"
                  />
                </div>

                {/* 6. Vibrance */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">Vibrance</span>
                    <span className="font-medium tabular-nums text-[var(--text-muted)]">
                      {activeTone.vibrance > 0 ? `+${activeTone.vibrance}` : activeTone.vibrance}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    disabled={!selectionActive && activeLayer.locked}
                    value={activeTone.vibrance}
                    onChange={(e) => updateToneField({ vibrance: Number(e.target.value) })}
                    onPointerUp={commitLayerHistoryIfPending}
                    className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)] disabled:opacity-40"
                    aria-label="Vibrance"
                  />
                </div>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No active layer
              </div>
            )}
          </div>
        )}
      </section>

      {/* Color & Palette section (hidden when Smudge tool is active) */}
      {tool === 'smudge' ? (
        <section className="p-3">
          <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-surface)]/50 px-3 py-4 text-center">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Smudge Tool Active
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Drag across paint on the active layer to push, pull, and blend colors. Higher strength carries paint farther.
            </p>
            <p className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-2 py-1.5 text-[10px] leading-snug text-[var(--text-secondary)]">
              Note: Smudge works on non-wiggle strokes only (animated wiggle strokes stay intact).
            </p>
          </div>
        </section>
      ) : (
      <section className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            Color
          </h2>
          <button
            type="button"
            onClick={() => addSavedPaletteColor(color)}
            className="flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Save current color to Saved palette"
          >
            <Plus className="h-3 w-3" />
            Save
          </button>
        </div>

        <div className="mb-2.5 flex items-center gap-2">
          <label
            draggable
            onDragStart={(e) => handleColorDragStart(e, color)}
            title="Click to pick color, or drag into Saved palette"
            className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-[var(--border-strong)]"
          >
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value)
                setAnchorColor(e.target.value)
                setSelectedCell(null)
              }}
              className="absolute -inset-2 h-12 w-12 cursor-pointer border-0 bg-transparent p-0"
              aria-label="Pick color"
            />
          </label>
          <input
            type="text"
            value={color.toUpperCase()}
            onChange={(e) => {
              const val = e.target.value
              if (/^#[0-9a-fA-F]{0,6}$/.test(val)) {
                setColor(val)
                setSelectedCell(null)
                if (/^#[0-9a-fA-F]{6}$/.test(val)) setAnchorColor(val)
              }
            }}
            className="h-8 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            aria-label="Hex color"
          />
        </div>

        {/* Monochrome shades (4 saturation rows × 8 lightness steps) */}
        {shadeRows.length > 0 && (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[10px] font-medium text-[var(--text-muted)]">
                Shades (monochrome)
              </span>
            </div>
            <div className="space-y-1 overflow-visible rounded-md border border-[var(--border)] bg-[var(--bg-surface)] p-1">
              {shadeRows.map((row, rowIdx) => (
                <div key={`sat-row-${rowIdx}`} className="grid grid-cols-8 gap-1">
                  {row.map((shade, colIdx) => {
                    const selected = selectedCell
                      ? selectedCell.row === rowIdx && selectedCell.col === colIdx
                      : rowIdx === 0 && shade.toLowerCase() === color.toLowerCase()
                    return (
                      <button
                        key={`mono-${rowIdx}-${colIdx}-${shade}`}
                        type="button"
                        draggable
                        onDragStart={(e) => handleColorDragStart(e, shade)}
                        onClick={() => {
                          setColor(shade)
                          setSelectedCell({ row: rowIdx, col: colIdx })
                        }}
                        style={{ backgroundColor: shade }}
                        title={`Shade ${shade.toUpperCase()} (drag to save)`}
                        aria-label={`Shade ${shade}`}
                        aria-pressed={selected}
                        className={`h-4.5 w-full cursor-pointer rounded-[3px] border border-black/10 transition-transform active:scale-95 ${
                          selected
                            ? 'z-10 scale-115 ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                            : 'hover:scale-110'
                        }`}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Default quick colors */}
        <div className="mb-3 grid grid-cols-8 gap-1.5">
          {palette.map((swatch) => {
            const selected = swatch.toLowerCase() === color.toLowerCase()
            return (
              <button
                key={swatch}
                type="button"
                draggable
                onDragStart={(e) => handleColorDragStart(e, swatch)}
                onClick={() => {
                  setColor(swatch)
                  setAnchorColor(swatch)
                  setSelectedCell(null)
                }}
                style={{ backgroundColor: swatch }}
                title={`${swatch.toUpperCase()} (drag to save)`}
                aria-label={`Color ${swatch}`}
                aria-pressed={selected}
                className={`h-5 w-full cursor-pointer rounded border transition-transform active:scale-95 ${
                  selected
                    ? 'z-10 scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-panel)]'
                    : 'border-black/15 hover:scale-105'
                }`}
              />
            )
          })}
        </div>

        {/* Dedicated Saved palette row (empty by default, drag colors in) */}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('text/x-hexel-color')) {
              e.preventDefault()
              e.stopPropagation()
              setDraggingSwatchOver(true)
            }
          }}
          onDragLeave={() => setDraggingSwatchOver(false)}
          onDrop={handleSavedDrop}
          className={`rounded-lg border border-dashed p-2 transition-colors ${
            draggingSwatchOver
              ? 'border-[var(--accent)] bg-[var(--accent)]/12'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/60'
          }`}
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-medium text-[var(--text-secondary)]">
              Saved palette ({savedPalette.length})
            </span>
          </div>

          {savedPalette.length === 0 ? (
            <div className="py-2 text-center text-[10px] text-[var(--text-muted)]">
              Drag any color here or click + Save
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-1">
              {savedPalette.map((swatch) => {
                const selected = swatch.toLowerCase() === color.toLowerCase()
                return (
                  <div key={swatch} className="group relative">
                    <button
                      type="button"
                      onClick={() => {
                        setColor(swatch)
                        setAnchorColor(swatch)
                        setSelectedCell(null)
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        removeSavedPaletteColor(swatch)
                      }}
                      style={{ backgroundColor: swatch }}
                      title={`${swatch.toUpperCase()} (right-click to remove)`}
                      aria-label={`Saved color ${swatch}`}
                      className={`block h-5 w-full rounded border transition-transform active:scale-95 ${
                        selected
                          ? 'z-10 scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                          : 'border-black/15 hover:scale-105'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeSavedPaletteColor(swatch)
                      }}
                      className="absolute -top-1 -right-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-black/80 text-white group-hover:flex"
                      title="Remove from saved palette"
                      aria-label={`Remove ${swatch}`}
                    >
                      <X className="h-2 w-2" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>
      )}
      </div>
    </aside>
  )
}
