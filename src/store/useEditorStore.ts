import { create } from 'zustand'
import { spriteEngine } from '@/engine/spriteEngine'
import {
  isApplyingRemoteCollab,
  publishCollabStroke,
  type CollabActionPayload,
} from '@/io/collabSession'
import { auth } from '@/lib/firebase'
import { useCollabStore } from '@/store/useCollabStore'
import { getInitialTheme, transitionThemeWave, type ThemeMode } from '@/theme'

function emitCollabAction(payload: CollabActionPayload, frameIndex = 0, layerIndex = 0) {
  if (isApplyingRemoteCollab()) return
  const room = useCollabStore.getState().room
  const uid = auth?.currentUser?.uid
  if (!room?.active || !uid) return
  publishCollabStroke(room.id, {
    senderUid: uid,
    frameIndex,
    layerIndex,
    kind: 'action',
    payload,
  })
}

function emitCollabLayerPngSync(frameId: string, layerId: string) {
  if (isApplyingRemoteCollab()) return
  const room = useCollabStore.getState().room
  const uid = auth?.currentUser?.uid
  if (!room?.active || !uid) return
  const frames = useEditorStore.getState().frames
  const fIdx = frames.findIndex((f) => f.id === frameId)
  if (fIdx === -1) return
  const lIdx = frames[fIdx].layers.findIndex((l) => l.id === layerId)
  if (lIdx === -1) return
  try {
    const dataUrl = spriteEngine.getContext(layerId).canvas.toDataURL('image/png')
    if (dataUrl.length <= 58_000) {
      publishCollabStroke(room.id, {
        senderUid: uid,
        frameIndex: fIdx,
        layerIndex: lIdx,
        kind: 'action',
        payload: { type: 'set-layer-png', frameIndex: fIdx, layerIndex: lIdx, dataUrl },
      })
    }
  } catch {
    // Ignore if canvas cannot be serialized
  }
}

function emitCollabWiggleSync(frameId: string, layerId: string) {
  if (isApplyingRemoteCollab()) return
  const room = useCollabStore.getState().room
  const uid = auth?.currentUser?.uid
  if (!room?.active || !uid) return
  const s = useEditorStore.getState()
  const fIdx = s.frames.findIndex((f) => f.id === frameId)
  if (fIdx === -1) return
  const lIdx = s.frames[fIdx].layers.findIndex((l) => l.id === layerId)
  if (lIdx === -1) return
  const strokes = s.wiggleStrokes
    .filter((w) => w.frameId === frameId && w.layerId === layerId)
    .map((w) => ({
      id: w.id,
      style: w.style,
      tip: w.tip,
      color: w.color,
      size: w.size,
      opacity: w.opacity,
      points: w.points.map((p) => ({
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
      })),
    }))
  publishCollabStroke(room.id, {
    senderUid: uid,
    frameIndex: fIdx,
    layerIndex: lIdx,
    kind: 'action',
    payload: { type: 'wiggle-replace-layer', frameIndex: fIdx, layerIndex: lIdx, strokes },
  })
}
import { DEFAULT_TONE, type ToneSettings } from '@/utils/toneAdjust'
import {
  DEFAULT_PALETTE,
  PEN_PRESETS,
  type BlendMode,
  type BrushMode,
  type EraserMode,
  type FrameMeta,
  type HighlighterTip,
  type PaintBrushTip,
  type SprayCap,
  type LayerMeta,
  type PaperStyle,
  type PenType,
  type StudioMode,
  type ToolId,
  type VectorShape,
  type VectorTool,
  type WiggleStroke,
} from '@/types'

let uidCounter = 1

type UnifiedHistoryItem =
  | { kind: 'pixel' }
  | { kind: 'wiggle-add'; stroke: WiggleStroke }
  | { kind: 'wiggle-replace'; before: WiggleStroke[]; after: WiggleStroke[] }
  | { kind: 'vector-replace'; before: VectorShape[]; after: VectorShape[] }
  | {
      kind: 'frame-delete'
      frame: FrameMeta
      index: number
      layerSnapshots: Record<string, ImageData>
      wiggleStrokes: WiggleStroke[]
    }
  | {
      kind: 'layer-delete'
      frameId: string
      layer: LayerMeta
      index: number
      snapshot: ImageData
      wiggleStrokes: WiggleStroke[]
    }

let historyUndo: UnifiedHistoryItem[] = []
let historyRedo: UnifiedHistoryItem[] = []

spriteEngine.onPushHistory = () => {
  historyUndo.push({ kind: 'pixel' })
  if (historyUndo.length > 100) historyUndo.shift()
  historyRedo = []
}

function resetUnifiedHistory() {
  historyUndo = []
  historyRedo = []
}

function hasAnyUndo() {
  return historyUndo.length > 0 || spriteEngine.canUndo()
}

function hasAnyRedo() {
  return historyRedo.length > 0 || spriteEngine.canRedo()
}
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${uidCounter++}`

function makeLayer(name: string): LayerMeta {
  const id = uid('layer')
  spriteEngine.ensureLayer(id)
  return {
    id,
    name,
    visible: true,
    opacity: 1,
    blendMode: 'source-over',
    locked: false,
  }
}

function makeFrame(layerName = 'Layer 1'): FrameMeta {
  return {
    id: uid('frame'),
    layers: [makeLayer(layerName)],
  }
}

function computeInitialZoom(width: number, height: number): number {
  const maxDim = Math.max(width, height)
  if (maxDim <= 16) return 24
  if (maxDim <= 32) return 14
  if (maxDim <= 64) return 8
  if (maxDim <= 128) return 4
  if (maxDim <= 256) return 2
  return 1
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'local' | 'error'

export interface EditorState {
  width: number
  height: number
  projectId: string
  projectName: string
  frames: FrameMeta[]
  activeFrameId: string
  activeLayerId: string
  selectedLayerIds: string[]

  tool: ToolId
  previousTool: ToolId | null
  studioMode: StudioMode
  penType: PenType
  paperStyle: PaperStyle
  color: string
  palette: string[]
  savedPalette: string[]
  brushSize: number
  brushOpacity: number // 0.05..1
  smudgeStrength: number // 0.05..1
  smudgeHardness: number // 0..1
  brushMode: BrushMode
  highlighterTip: HighlighterTip
  paintBrushTip: PaintBrushTip
  sprayCap: SprayCap
  sprayStrength: number // 0.1..1
  eraserMode: EraserMode
  shapeFilled: boolean
  rightClickErase: boolean
  snapToGrid: boolean

  zoom: number
  panX: number
  panY: number
  showGrid: boolean
  onionSkin: boolean
  fps: number
  isPlaying: boolean

  renderTick: number
  canUndo: boolean
  canRedo: boolean
  cursorPos: { x: number; y: number } | null

  exportOpen: boolean
  newCanvasOpen: boolean
  theme: ThemeMode
  panelSide: 'left' | 'right'
  toolPanelCollapsed: boolean
  layersPanelCollapsed: boolean
  timelineCollapsed: boolean
  saveStatus: SaveStatus
  saveError: string | null
  selectionActive: boolean
  selectionTone: ToneSettings
  wiggleStrokes: WiggleStroke[]

  // Vector studio state
  vectorShapes: VectorShape[]
  vectorTool: VectorTool
  selectedVectorId: string | null
  vectorStroke: string
  vectorFill: string
  vectorStrokeWidth: number
  vectorOpacity: number
  vectorEraserMode: 'segment' | 'subpath' | 'layer'
  vectorWireframe: boolean

  setVectorTool: (tool: VectorTool) => void
  setVectorEraserMode: (mode: 'segment' | 'subpath' | 'layer') => void
  setVectorWireframe: (on: boolean) => void
  setSelectedVectorId: (id: string | null) => void
  setVectorStroke: (color: string) => void
  setVectorFill: (color: string) => void
  setVectorStrokeWidth: (width: number) => void
  setVectorOpacity: (opacity: number) => void
  setVectorShapesLive: (shapes: VectorShape[]) => void
  commitVectorHistory: (before: VectorShape[], after: VectorShape[]) => void
  addVectorShape: (shape: Omit<VectorShape, 'id'>) => string
  updateVectorShape: (id: string, updater: (shape: VectorShape) => VectorShape, recordHistory?: boolean) => void
  deleteVectorShape: (id: string) => void
  duplicateVectorShape: (id: string) => void
  reorderVectorShape: (id: string, direction: 'up' | 'down') => void
  clearVectorShapes: () => void

  addWiggleStroke: (stroke: Omit<WiggleStroke, 'id'>) => void
  setWiggleStrokesLive: (strokes: WiggleStroke[]) => void
  commitWiggleEraseHistory: (before: WiggleStroke[], after: WiggleStroke[]) => void
  removeLastWiggleStroke: (frameId: string, layerId: string) => void
  clearWiggleStrokes: () => void

  bumpRender: () => void
  syncHistoryFlags: () => void
  setSaveStatus: (status: SaveStatus, error?: string | null) => void
  setSelectionActive: (active: boolean) => void
  setSelectionTone: (patch: Partial<ToneSettings>) => void
  resetSelectionTone: () => void
  toggleTheme: (origin?: { x: number; y: number }) => void
  togglePanelSide: () => void
  toggleToolPanelCollapsed: () => void
  toggleLayersPanelCollapsed: () => void
  toggleTimelineCollapsed: () => void

  setTool: (tool: ToolId) => void
  returnToPreviousTool: () => void
  setStudioMode: (mode: StudioMode) => void
  setPenType: (pen: PenType) => void
  setPaperStyle: (paper: PaperStyle) => void
  setColor: (color: string) => void
  addPaletteColor: (color: string) => void
  removePaletteColor: (color: string) => void
  addSavedPaletteColor: (color: string) => void
  removeSavedPaletteColor: (color: string) => void
  setBrushSize: (size: number) => void
  setBrushOpacity: (opacity: number) => void
  setSmudgeStrength: (strength: number) => void
  setSmudgeHardness: (hardness: number) => void
  setBrushMode: (mode: BrushMode) => void
  setHighlighterTip: (tip: HighlighterTip) => void
  setPaintBrushTip: (tip: PaintBrushTip) => void
  setSprayCap: (cap: SprayCap) => void
  setSprayStrength: (strength: number) => void
  setEraserMode: (mode: EraserMode) => void
  setShapeFilled: (filled: boolean) => void
  setRightClickErase: (enabled: boolean) => void
  setSnapToGrid: (enabled: boolean) => void
  setZoom: (zoom: number) => void
  setPan: (x: number, y: number) => void
  resetView: () => void
  setShowGrid: (show: boolean) => void
  setOnionSkin: (show: boolean) => void
  setFps: (fps: number) => void
  setIsPlaying: (playing: boolean) => void
  setCursorPos: (pos: { x: number; y: number } | null) => void
  setExportOpen: (open: boolean) => void
  setNewCanvasOpen: (open: boolean) => void

  newDocument: (
    width: number,
    height: number,
    options?: {
      id?: string
      name?: string
      studioMode?: StudioMode
      paperStyle?: PaperStyle
    }
  ) => void
  setProjectName: (name: string) => void
  resizeDocument: (
    width: number,
    height: number,
    scaleContent?: boolean,
    applyToAllFrames?: boolean
  ) => void

  // Frames
  selectFrame: (frameId: string) => void
  addFrame: () => void
  duplicateFrame: (frameId: string) => void
  deleteFrame: (frameId: string) => void
  moveFrame: (fromIndex: number, toIndex: number) => void
  stepFrame: (delta: number) => void

  // Layers
  selectLayer: (layerId: string, multi?: boolean) => void
  groupSelectedLayers: () => void
  ungroupLayerGroup: (groupId: string) => void
  toggleGroupVisibility: (groupId: string) => void
  addLayer: (name?: string) => string
  duplicateLayer: (layerId: string) => void
  deleteLayer: (layerId: string) => void
  toggleLayerVisibility: (layerId: string) => void
  toggleLayerLock: (layerId: string) => void
  setLayerOpacity: (layerId: string, opacity: number) => void
  setLayerBlendMode: (layerId: string, blendMode: BlendMode) => void
  renameLayer: (layerId: string, name: string) => void
  moveLayerOrder: (layerId: string, direction: 'up' | 'down') => void
  clearActiveLayer: () => void
  removeActiveLayerBg: (tolerance?: number) => boolean
  flipActiveLayer: (direction: 'horizontal' | 'vertical') => void

  // History
  undo: () => void
  redo: () => void
}

const initialFrame = makeFrame('Layer 1')
const initialLayerId = initialFrame.layers[0].id

function getInitialSavedPalette(): string[] {
  try {
    const raw = localStorage.getItem('hexel-saved-palette')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter((c): c is string => typeof c === 'string')
      }
    }
  } catch {
    // Ignore storage errors
  }
  return []
}

function getInitialPanelSide(): 'left' | 'right' {
  try {
    const saved = localStorage.getItem('hexel-panel-side')
    if (saved === 'left' || saved === 'right') return saved
  } catch {
    // Ignore storage errors
  }
  return 'right'
}

function getInitialBool(key: string, fallback = false): boolean {
  try {
    const saved = localStorage.getItem(key)
    if (saved === '1' || saved === 'true') return true
    if (saved === '0' || saved === 'false') return false
  } catch {
    // Ignore storage errors
  }
  return fallback
}

export const useEditorStore = create<EditorState>((set, get) => ({
  width: 64,
  height: 64,
  projectId: uid('proj'),
  projectName: 'Untitled Sprite',
  frames: [initialFrame],
  activeFrameId: initialFrame.id,
  activeLayerId: initialLayerId,
  selectedLayerIds: [initialLayerId],

  tool: 'pencil',
  previousTool: null,
  studioMode: 'pixel',
  penType: 'ballpoint',
  paperStyle: 'warm',
  wiggleStrokes: [],
  vectorShapes: [],
  vectorTool: 'pen',
  selectedVectorId: null,
  vectorStroke: '#09090b',
  vectorFill: 'none',
  vectorStrokeWidth: 4,
  vectorOpacity: 1,
  vectorEraserMode: 'segment',
  vectorWireframe: false,
  color: '#3b82f6',
  palette: DEFAULT_PALETTE,
  savedPalette: getInitialSavedPalette(),
  brushSize: 2,
  brushOpacity: 1,
  smudgeStrength: 0.65,
  smudgeHardness: 0.35,
  brushMode: 'pixel',
  highlighterTip: 'round',
  paintBrushTip: 'flat',
  sprayCap: 'fat',
  sprayStrength: 0.55,
  eraserMode: 'solid',
  shapeFilled: false,
  rightClickErase: true,
  snapToGrid: true,

  zoom: computeInitialZoom(64, 64),
  panX: 0,
  panY: 0,
  showGrid: true,
  onionSkin: false,
  fps: 8,
  isPlaying: false,

  renderTick: 0,
  canUndo: false,
  canRedo: false,
  cursorPos: null,

  exportOpen: false,
  newCanvasOpen: false,
  theme: getInitialTheme(),
  panelSide: getInitialPanelSide(),
  toolPanelCollapsed: getInitialBool('hexel-tool-panel-collapsed', false),
  layersPanelCollapsed: getInitialBool('hexel-layers-panel-collapsed', false),
  timelineCollapsed: getInitialBool('hexel-timeline-collapsed', false),
  saveStatus: 'idle',
  saveError: null,
  selectionActive: false,
  selectionTone: { ...DEFAULT_TONE },

  bumpRender: () => set((s) => ({ renderTick: s.renderTick + 1 })),
  syncHistoryFlags: () =>
    set({
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
    }),
  setSaveStatus: (status, error = null) =>
    set({ saveStatus: status, saveError: error }),
  setSelectionActive: (active) => set({ selectionActive: active }),
  setSelectionTone: (patch) =>
    set((s) => {
      const next = { ...s.selectionTone, ...patch }
      return {
        selectionTone: {
          exposure: Math.max(-100, Math.min(100, Math.round(next.exposure))),
          brightness: Math.max(0, Math.min(200, Math.round(next.brightness))),
          contrast: Math.max(0, Math.min(200, Math.round(next.contrast))),
          saturation: Math.max(0, Math.min(200, Math.round(next.saturation))),
          vibrance: Math.max(-100, Math.min(100, Math.round(next.vibrance))),
        },
      }
    }),
  resetSelectionTone: () => set({ selectionTone: { ...DEFAULT_TONE } }),
  toggleTheme: (origin) => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark'
    transitionThemeWave(next, origin)
    set({ theme: next })
  },
  togglePanelSide: () =>
    set((s) => {
      const next = s.panelSide === 'right' ? 'left' : 'right'
      try {
        localStorage.setItem('hexel-panel-side', next)
      } catch {
        // Ignore storage errors
      }
      return { panelSide: next }
    }),
  toggleToolPanelCollapsed: () =>
    set((s) => {
      const next = !s.toolPanelCollapsed
      try {
        localStorage.setItem('hexel-tool-panel-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return { toolPanelCollapsed: next }
    }),
  toggleLayersPanelCollapsed: () =>
    set((s) => {
      const next = !s.layersPanelCollapsed
      try {
        localStorage.setItem('hexel-layers-panel-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return { layersPanelCollapsed: next }
    }),
  toggleTimelineCollapsed: () =>
    set((s) => {
      const next = !s.timelineCollapsed
      try {
        localStorage.setItem('hexel-timeline-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return { timelineCollapsed: next }
    }),

  setTool: (tool) =>
    set((s) => ({
      previousTool: tool === 'eyedropper' && s.tool !== 'eyedropper' ? s.tool : s.previousTool,
      tool,
    })),
  returnToPreviousTool: () =>
    set((s) => ({
      tool: s.previousTool && s.previousTool !== 'eyedropper' ? s.previousTool : 'pencil',
      previousTool: null,
    })),
  setStudioMode: (studioMode) =>
    set((s) => ({
      studioMode,
      brushMode: studioMode === 'drawing' ? 'smooth' : 'pixel',
      showGrid: studioMode === 'drawing' ? false : s.showGrid,
    })),
  setPenType: (penType) => {
    const preset = PEN_PRESETS.find((p) => p.id === penType)
    set({
      penType,
      ...(preset ? { brushSize: preset.defaultSize } : {}),
    })
  },

  addWiggleStroke: (stroke) => {
    const newStroke: WiggleStroke = { ...stroke, id: uid('wig') }
    historyUndo.push({ kind: 'wiggle-add', stroke: newStroke })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    spriteEngine.clearRedo()
    set((s) => ({
      wiggleStrokes: [...s.wiggleStrokes, newStroke],
      canUndo: true,
      canRedo: false,
      renderTick: s.renderTick + 1,
    }))
  },

  setWiggleStrokesLive: (wiggleStrokes) =>
    set((s) => ({
      wiggleStrokes,
      renderTick: s.renderTick + 1,
    })),

  commitWiggleEraseHistory: (before, after) => {
    historyUndo.push({ kind: 'wiggle-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    spriteEngine.clearRedo()
    set({
      canUndo: true,
      canRedo: false,
    })
  },

  removeLastWiggleStroke: (frameId, layerId) =>
    set((s) => {
      for (let i = s.wiggleStrokes.length - 1; i >= 0; i--) {
        const st = s.wiggleStrokes[i]
        if (st.frameId === frameId && st.layerId === layerId) {
          const next = s.wiggleStrokes.slice()
          next.splice(i, 1)
          return { wiggleStrokes: next }
        }
      }
      return s
    }),

  clearWiggleStrokes: () => {
    resetUnifiedHistory()
    set({
      wiggleStrokes: [],
      canUndo: spriteEngine.canUndo(),
      canRedo: spriteEngine.canRedo(),
    })
  },
  setPaperStyle: (paperStyle) => set({ paperStyle }),
  setColor: (color) => set({ color }),
  addPaletteColor: (color) =>
    set((s) => {
      const lower = color.toLowerCase()
      if (s.palette.some((c) => c.toLowerCase() === lower)) return s
      return { palette: [...s.palette.slice(-31), color] }
    }),
  removePaletteColor: (color) =>
    set((s) => {
      const lower = color.toLowerCase()
      return { palette: s.palette.filter((c) => c.toLowerCase() !== lower) }
    }),
  addSavedPaletteColor: (color) =>
    set((s) => {
      const normalized = color.trim().toLowerCase()
      if (!/^#[0-9a-f]{3,6}$/.test(normalized)) return s
      if (s.savedPalette.some((c) => c.toLowerCase() === normalized)) return s
      const next = [...s.savedPalette.slice(-23), normalized]
      try {
        localStorage.setItem('hexel-saved-palette', JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      return { savedPalette: next }
    }),
  removeSavedPaletteColor: (color) =>
    set((s) => {
      const lower = color.toLowerCase()
      const next = s.savedPalette.filter((c) => c.toLowerCase() !== lower)
      try {
        localStorage.setItem('hexel-saved-palette', JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      return { savedPalette: next }
    }),
  setBrushSize: (brushSize) => set({ brushSize: Math.max(1, Math.min(120, Math.round(brushSize))) }),
  setBrushOpacity: (brushOpacity) => set({ brushOpacity: Math.max(0.05, Math.min(1, brushOpacity)) }),
  setSmudgeStrength: (smudgeStrength) => set({ smudgeStrength: Math.max(0.05, Math.min(1, smudgeStrength)) }),
  setSmudgeHardness: (smudgeHardness) => set({ smudgeHardness: Math.max(0, Math.min(1, smudgeHardness)) }),
  setBrushMode: (brushMode) => set({ brushMode }),
  setHighlighterTip: (highlighterTip) => set({ highlighterTip }),
  setPaintBrushTip: (paintBrushTip) => set({ paintBrushTip }),
  setSprayCap: (sprayCap) => set({ sprayCap }),
  setSprayStrength: (sprayStrength) => set({ sprayStrength: Math.max(0.1, Math.min(1, sprayStrength)) }),
  setEraserMode: (eraserMode) => set({ eraserMode }),
  setShapeFilled: (shapeFilled) => set({ shapeFilled }),
  setRightClickErase: (rightClickErase) => set({ rightClickErase }),
  setSnapToGrid: (snapToGrid) => set({ snapToGrid }),
  setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(48, zoom)) }),
  setPan: (panX, panY) => set({ panX, panY }),
  resetView: () => {
    const { width, height } = get()
    set({ zoom: computeInitialZoom(width, height), panX: 0, panY: 0 })
  },
  setShowGrid: (showGrid) => set({ showGrid }),
  setOnionSkin: (onionSkin) => set({ onionSkin }),
  setFps: (fps) => set({ fps: Math.max(1, Math.min(30, Math.round(fps))) }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setCursorPos: (cursorPos) => set({ cursorPos }),
  setExportOpen: (exportOpen) => set({ exportOpen, isPlaying: exportOpen ? false : get().isPlaying }),
  setNewCanvasOpen: (newCanvasOpen) => set({ newCanvasOpen }),

  setVectorTool: (vectorTool) => set({ vectorTool }),
  setVectorEraserMode: (vectorEraserMode) => set({ vectorEraserMode }),
  setVectorWireframe: (vectorWireframe) => set({ vectorWireframe }),
  setSelectedVectorId: (selectedVectorId) => set({ selectedVectorId }),
  setVectorStroke: (vectorStroke) => set({ vectorStroke }),
  setVectorFill: (vectorFill) => set({ vectorFill }),
  setVectorStrokeWidth: (vectorStrokeWidth) =>
    set({ vectorStrokeWidth: Math.max(0, Math.min(64, vectorStrokeWidth)) }),
  setVectorOpacity: (vectorOpacity) =>
    set({ vectorOpacity: Math.max(0.05, Math.min(1, vectorOpacity)) }),
  setVectorShapesLive: (vectorShapes) => set({ vectorShapes }),
  commitVectorHistory: (before, after) => {
    historyUndo.push({ kind: 'vector-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: after,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },
  addVectorShape: (shapeInput) => {
    const id = uid('vec')
    const shape = { ...shapeInput, id } as VectorShape
    const before = get().vectorShapes
    const after = [...before, shape]
    historyUndo.push({ kind: 'vector-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: after,
      selectedVectorId: id,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
    return id
  },
  updateVectorShape: (id, updater, recordHistory = true) => {
    const before = get().vectorShapes
    let changed = false
    const after = before.map((shape) => {
      if (shape.id !== id) return shape
      changed = true
      return updater(shape)
    })
    if (!changed) return
    if (recordHistory) {
      historyUndo.push({ kind: 'vector-replace', before, after })
      if (historyUndo.length > 100) historyUndo.shift()
      historyRedo = []
    }
    set((s) => ({
      vectorShapes: after,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },
  deleteVectorShape: (id) => {
    const before = get().vectorShapes
    const after = before.filter((shape) => shape.id !== id)
    if (after.length === before.length) return
    historyUndo.push({ kind: 'vector-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: after,
      selectedVectorId: s.selectedVectorId === id ? null : s.selectedVectorId,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },
  duplicateVectorShape: (id) => {
    const before = get().vectorShapes
    const target = before.find((shape) => shape.id === id)
    if (!target) return
    const copyId = uid('vec')
    let copy: VectorShape
    if (target.kind === 'line') {
      copy = { ...target, id: copyId, x1: target.x1 + 16, y1: target.y1 + 16, x2: target.x2 + 16, y2: target.y2 + 16 }
    } else if (target.kind === 'rect') {
      copy = { ...target, id: copyId, x: target.x + 16, y: target.y + 16 }
    } else if (target.kind === 'ellipse') {
      copy = { ...target, id: copyId, cx: target.cx + 16, cy: target.cy + 16 }
    } else {
      const pts = target.points.map((p) => ({ x: p.x + 16, y: p.y + 16 }))
      copy = { ...target, id: copyId, points: pts, d: pts.length > 0 ? `M ${pts[0].x} ${pts[0].y} ` + pts.slice(1).map((p) => `L ${p.x} ${p.y}`).join(' ') : target.d }
    }
    const after = [...before, copy]
    historyUndo.push({ kind: 'vector-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: after,
      selectedVectorId: copyId,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },
  reorderVectorShape: (id, direction) => {
    const before = get().vectorShapes
    const idx = before.findIndex((s) => s.id === id)
    if (idx === -1) return
    const nextIdx = direction === 'up' ? idx + 1 : idx - 1
    if (nextIdx < 0 || nextIdx >= before.length) return
    const after = [...before]
    const [item] = after.splice(idx, 1)
    after.splice(nextIdx, 0, item)
    historyUndo.push({ kind: 'vector-replace', before, after })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: after,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },
  clearVectorShapes: () => {
    const before = get().vectorShapes
    if (before.length === 0) return
    historyUndo.push({ kind: 'vector-replace', before, after: [] })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    set((s) => ({
      vectorShapes: [],
      selectedVectorId: null,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
  },

  setProjectName: (projectName) => set({ projectName }),

  newDocument: (width, height, options) => {
    const w = Math.max(8, Math.min(1280, Math.round(width)))
    const h = Math.max(8, Math.min(1280, Math.round(height)))
    const studioMode: StudioMode = options?.studioMode ?? get().studioMode
    const paperStyle: PaperStyle = options?.paperStyle ?? get().paperStyle
    spriteEngine.reset(w, h)
    const frame = makeFrame('Layer 1')
    resetUnifiedHistory()
    const defaultName =
      studioMode === 'drawing'
        ? 'Untitled Drawing'
        : studioMode === 'vector'
          ? 'Untitled Vector'
          : 'Untitled Sprite'
    set({
      width: w,
      height: h,
      projectId: options?.id ?? uid('proj'),
      projectName: options?.name?.trim() || defaultName,
      studioMode,
      paperStyle,
      tool: 'pencil',
      brushMode: studioMode === 'drawing' ? 'smooth' : 'pixel',
      brushSize: studioMode === 'drawing' ? 10 : 2,
      ...(studioMode === 'drawing' ? { color: '#000000' } : {}),
      penType: 'ballpoint',
      wiggleStrokes: [],
      vectorShapes: [],
      vectorTool: 'pen',
      selectedVectorId: null,
      vectorStroke: paperStyle === 'slate' ? '#f4f4f5' : '#09090b',
      vectorFill: 'none',
      vectorStrokeWidth: 4,
      vectorOpacity: 1,
      showGrid: studioMode === 'pixel',
      frames: [frame],
      activeFrameId: frame.id,
      activeLayerId: frame.layers[0].id,
      zoom: computeInitialZoom(w, h),
      panX: 0,
      panY: 0,
      isPlaying: false,
      canUndo: false,
      canRedo: false,
      renderTick: get().renderTick + 1,
    })
  },

  resizeDocument: (width, height, scaleContent = false, applyToAllFrames = true) => {
    const w = Math.max(8, Math.min(1280, Math.round(width)))
    const h = Math.max(8, Math.min(1280, Math.round(height)))
    let onlyScaleLayerIds: Set<string> | undefined
    if (scaleContent && !applyToAllFrames) {
      const activeFrame = get().frames.find((f) => f.id === get().activeFrameId)
      if (activeFrame) {
        onlyScaleLayerIds = new Set(activeFrame.layers.map((l) => l.id))
      }
    }
    spriteEngine.resizeDocument(w, h, scaleContent, onlyScaleLayerIds)
    set((s) => ({
      width: w,
      height: h,
      zoom: computeInitialZoom(w, h),
      panX: 0,
      panY: 0,
      canUndo: false,
      canRedo: false,
      renderTick: s.renderTick + 1,
    }))
  },

  selectFrame: (frameId) => {
    const frame = get().frames.find((f) => f.id === frameId)
    if (!frame) return
    set((s) => {
      const currentLayerIdx = s.frames
        .find((f) => f.id === s.activeFrameId)
        ?.layers.findIndex((l) => l.id === s.activeLayerId)
      const nextLayer =
        currentLayerIdx !== undefined && currentLayerIdx >= 0 && frame.layers[currentLayerIdx]
          ? frame.layers[currentLayerIdx]
          : frame.layers[0]
      return {
        activeFrameId: frame.id,
        activeLayerId: nextLayer ? nextLayer.id : s.activeLayerId,
      }
    })
  },

  addFrame: () => {
    const frame = makeFrame('Layer 1')
    set((s) => ({
      frames: [...s.frames, frame],
      activeFrameId: frame.id,
      activeLayerId: frame.layers[0].id,
      renderTick: s.renderTick + 1,
    }))
    emitCollabAction({ type: 'add-frame' })
  },

  duplicateFrame: (frameId) => {
    const { frames, wiggleStrokes } = get()
    const idx = frames.findIndex((f) => f.id === frameId)
    if (idx === -1) return
    const src = frames[idx]
    const layerIdMap = new Map<string, string>()
    const clonedLayers: LayerMeta[] = src.layers.map((layer) => {
      const newId = uid('layer')
      layerIdMap.set(layer.id, newId)
      spriteEngine.cloneLayer(layer.id, newId)
      return { ...layer, id: newId }
    })
    const clonedFrame: FrameMeta = {
      id: uid('frame'),
      layers: clonedLayers,
    }
    const clonedWiggles: WiggleStroke[] = wiggleStrokes
      .filter((st) => st.frameId === src.id)
      .map((st) => ({
        ...st,
        id: uid('wiggle'),
        frameId: clonedFrame.id,
        layerId: layerIdMap.get(st.layerId) ?? clonedLayers[0]?.id ?? st.layerId,
        points: st.points.map((pt) => ({ x: pt.x, y: pt.y })),
      }))
    const nextFrames = [...frames.slice(0, idx + 1), clonedFrame, ...frames.slice(idx + 1)]
    set((s) => ({
      frames: nextFrames,
      wiggleStrokes: clonedWiggles.length > 0 ? [...s.wiggleStrokes, ...clonedWiggles] : s.wiggleStrokes,
      activeFrameId: clonedFrame.id,
      activeLayerId: clonedLayers[0]?.id ?? s.activeLayerId,
      renderTick: s.renderTick + 1,
    }))
    emitCollabAction({ type: 'duplicate-frame', frameIndex: idx }, idx)
  },

  deleteFrame: (frameId) => {
    const { frames, activeFrameId, wiggleStrokes } = get()
    if (frames.length <= 1) return
    const idx = frames.findIndex((f) => f.id === frameId)
    if (idx === -1) return
    const removed = frames[idx]
    const layerSnapshots: Record<string, ImageData> = {}
    removed.layers.forEach((l) => {
      layerSnapshots[l.id] = spriteEngine.snapshotLayer(l.id)
      spriteEngine.deleteLayer(l.id)
    })
    const removedWiggles = wiggleStrokes
      .filter((st) => st.frameId === frameId)
      .map((st) => ({ ...st, points: st.points.map((pt) => ({ x: pt.x, y: pt.y })) }))
    historyUndo.push({
      kind: 'frame-delete',
      frame: {
        ...removed,
        layers: removed.layers.map((l) => ({ ...l })),
      },
      index: idx,
      layerSnapshots,
      wiggleStrokes: removedWiggles,
    })
    if (historyUndo.length > 100) historyUndo.shift()
    historyRedo = []
    const nextFrames = frames.filter((f) => f.id !== frameId)
    const fallback = nextFrames[Math.min(idx, nextFrames.length - 1)]
    set((s) => ({
      frames: nextFrames,
      wiggleStrokes: s.wiggleStrokes.filter((st) => st.frameId !== frameId),
      activeFrameId: activeFrameId === frameId ? fallback.id : activeFrameId,
      activeLayerId: activeFrameId === frameId ? fallback.layers[0].id : s.activeLayerId,
      isPlaying: nextFrames.length <= 1 ? false : s.isPlaying,
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
    emitCollabAction({ type: 'delete-frame', frameIndex: idx }, idx)
  },

  moveFrame: (fromIndex, toIndex) => {
    set((s) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= s.frames.length ||
        toIndex >= s.frames.length
      ) {
        return s
      }
      const next = [...s.frames]
      const [item] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, item)
      return { frames: next, renderTick: s.renderTick + 1 }
    })
  },

  stepFrame: (delta) => {
    const { frames, activeFrameId, selectFrame } = get()
    if (frames.length <= 1) return
    const idx = frames.findIndex((f) => f.id === activeFrameId)
    const nextIdx = (idx + delta + frames.length) % frames.length
    selectFrame(frames[nextIdx].id)
  },

  selectLayer: (layerId, multi = false) =>
    set((s) => {
      if (!multi) {
        return { activeLayerId: layerId, selectedLayerIds: [layerId] }
      }
      const exists = s.selectedLayerIds.includes(layerId)
      const next = exists
        ? s.selectedLayerIds.length > 1
          ? s.selectedLayerIds.filter((id) => id !== layerId)
          : s.selectedLayerIds
        : [...s.selectedLayerIds, layerId]
      return {
        activeLayerId: layerId,
        selectedLayerIds: next,
      }
    }),

  groupSelectedLayers: () =>
    set((s) => {
      const frame = s.frames.find((f) => f.id === s.activeFrameId)
      if (!frame || s.selectedLayerIds.length < 2) return s
      const existingGroups = new Set(
        frame.layers.map((l) => l.groupName).filter((n): n is string => Boolean(n))
      )
      let num = 1
      while (existingGroups.has(`Group ${num}`)) num++
      const groupId = uid('group')
      const groupName = `Group ${num}`
      const selected = new Set(s.selectedLayerIds)
      return {
        frames: s.frames.map((f) =>
          f.id === s.activeFrameId
            ? {
                ...f,
                layers: f.layers.map((l) =>
                  selected.has(l.id) ? { ...l, groupId, groupName } : l
                ),
              }
            : f
        ),
        renderTick: s.renderTick + 1,
      }
    }),

  ungroupLayerGroup: (groupId) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) =>
                l.groupId === groupId ? { ...l, groupId: undefined, groupName: undefined } : l
              ),
            }
          : f
      ),
      renderTick: s.renderTick + 1,
    })),

  toggleGroupVisibility: (groupId) =>
    set((s) => {
      const frame = s.frames.find((f) => f.id === s.activeFrameId)
      if (!frame) return s
      const members = frame.layers.filter((l) => l.groupId === groupId)
      const shouldShow = members.some((l) => !l.visible)
      return {
        frames: s.frames.map((f) =>
          f.id === s.activeFrameId
            ? {
                ...f,
                layers: f.layers.map((l) =>
                  l.groupId === groupId ? { ...l, visible: shouldShow } : l
                ),
              }
            : f
        ),
        renderTick: s.renderTick + 1,
      }
    }),

  addLayer: (name) => {
    const { frames, activeFrameId } = get()
    const fIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
    const frame = frames[fIdx]
    const nextNum = (frame?.layers.length ?? 0) + 1
    const finalName = name ?? `Layer ${nextNum}`
    const layer = makeLayer(finalName)
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId ? { ...f, layers: [layer, ...f.layers] } : f
      ),
      activeLayerId: layer.id,
      renderTick: s.renderTick + 1,
    }))
    emitCollabAction({ type: 'add-layer', frameIndex: fIdx, name: finalName }, fIdx, 0)
    return layer.id
  },

  duplicateLayer: (layerId) => {
    let fIdxOut = -1
    let lIdxOut = -1
    set((s) => {
      let clonedWiggles: WiggleStroke[] = []
      const nextFrames = s.frames.map((f, fi) => {
        if (f.id !== s.activeFrameId) return f
        const idx = f.layers.findIndex((l) => l.id === layerId)
        if (idx === -1) return f
        fIdxOut = fi
        lIdxOut = idx
        const src = f.layers[idx]
        const newId = uid('layer')
        spriteEngine.cloneLayer(src.id, newId)
        clonedWiggles = s.wiggleStrokes
          .filter((st) => st.frameId === f.id && st.layerId === src.id)
          .map((st) => ({
            ...st,
            id: uid('wiggle'),
            layerId: newId,
            points: st.points.map((pt) => ({ x: pt.x, y: pt.y })),
          }))
        const clone: LayerMeta = { ...src, id: newId, name: `${src.name} copy` }
        const nextLayers = [...f.layers.slice(0, idx), clone, ...f.layers.slice(idx)]
        return { ...f, layers: nextLayers }
      })
      return {
        frames: nextFrames,
        wiggleStrokes: clonedWiggles.length > 0 ? [...s.wiggleStrokes, ...clonedWiggles] : s.wiggleStrokes,
        renderTick: s.renderTick + 1,
      }
    })
    if (fIdxOut >= 0 && lIdxOut >= 0) {
      emitCollabAction({ type: 'duplicate-layer', frameIndex: fIdxOut, layerIndex: lIdxOut }, fIdxOut, lIdxOut)
    }
  },

  deleteLayer: (layerId) => {
    let fIdxOut = -1
    let lIdxOut = -1
    set((s) => {
      const fIdx = s.frames.findIndex((f) => f.id === s.activeFrameId)
      const frame = s.frames[fIdx]
      if (!frame || frame.layers.length <= 1) return s
      const idx = frame.layers.findIndex((l) => l.id === layerId)
      if (idx === -1) return s
      fIdxOut = fIdx
      lIdxOut = idx
      const removedLayer = frame.layers[idx]
      const snapshot = spriteEngine.snapshotLayer(layerId)
      const removedWiggles = s.wiggleStrokes
        .filter((st) => st.frameId === frame.id && st.layerId === layerId)
        .map((st) => ({ ...st, points: st.points.map((pt) => ({ x: pt.x, y: pt.y })) }))
      historyUndo.push({
        kind: 'layer-delete',
        frameId: frame.id,
        layer: { ...removedLayer },
        index: idx,
        snapshot,
        wiggleStrokes: removedWiggles,
      })
      if (historyUndo.length > 100) historyUndo.shift()
      historyRedo = []
      spriteEngine.deleteLayer(layerId)
      const nextLayers = frame.layers.filter((l) => l.id !== layerId)
      const fallback = nextLayers[Math.min(idx, nextLayers.length - 1)]
      return {
        frames: s.frames.map((f) => (f.id === frame.id ? { ...f, layers: nextLayers } : f)),
        wiggleStrokes: s.wiggleStrokes.filter((st) => st.layerId !== layerId),
        activeLayerId: s.activeLayerId === layerId ? fallback.id : s.activeLayerId,
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }
    })
    if (fIdxOut >= 0 && lIdxOut >= 0) {
      emitCollabAction({ type: 'delete-layer', frameIndex: fIdxOut, layerIndex: lIdxOut }, fIdxOut, lIdxOut)
    }
  },

  toggleLayerVisibility: (layerId) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
            }
          : f
      ),
      renderTick: s.renderTick + 1,
    })),

  toggleLayerLock: (layerId) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l)),
            }
          : f
      ),
    })),

  setLayerOpacity: (layerId, opacity) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) =>
                l.id === layerId ? { ...l, opacity: Math.max(0, Math.min(1, opacity)) } : l
              ),
            }
          : f
      ),
      renderTick: s.renderTick + 1,
    })),

  setLayerBlendMode: (layerId, blendMode) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) => (l.id === layerId ? { ...l, blendMode } : l)),
            }
          : f
      ),
      renderTick: s.renderTick + 1,
    })),

  renameLayer: (layerId, name) =>
    set((s) => ({
      frames: s.frames.map((f) =>
        f.id === s.activeFrameId
          ? {
              ...f,
              layers: f.layers.map((l) => (l.id === layerId ? { ...l, name } : l)),
            }
          : f
      ),
    })),

  moveLayerOrder: (layerId, direction) =>
    set((s) => ({
      frames: s.frames.map((f) => {
        if (f.id !== s.activeFrameId) return f
        const idx = f.layers.findIndex((l) => l.id === layerId)
        if (idx === -1) return f
        const target = direction === 'up' ? idx - 1 : idx + 1
        if (target < 0 || target >= f.layers.length) return f
        const next = [...f.layers]
        const [item] = next.splice(idx, 1)
        next.splice(target, 0, item)
        return { ...f, layers: next }
      }),
      renderTick: s.renderTick + 1,
    })),

  clearActiveLayer: () => {
    const { activeFrameId, activeLayerId, wiggleStrokes } = get()
    const before = spriteEngine.snapshotLayer(activeLayerId)
    spriteEngine.clearLayer(activeLayerId)
    spriteEngine.pushHistory(activeLayerId, before)
    const nextWiggles = wiggleStrokes.filter(
      (w) => !(w.frameId === activeFrameId && w.layerId === activeLayerId)
    )
    const clearedWiggles = nextWiggles.length !== wiggleStrokes.length
    if (clearedWiggles) {
      historyUndo.push({ kind: 'wiggle-replace', before: wiggleStrokes, after: nextWiggles })
      if (historyUndo.length > 100) historyUndo.shift()
      historyRedo = []
    }
    set((s) => ({
      ...(clearedWiggles ? { wiggleStrokes: nextWiggles } : {}),
      canUndo: hasAnyUndo(),
      canRedo: hasAnyRedo(),
      renderTick: s.renderTick + 1,
    }))
    const fIdx = Math.max(0, get().frames.findIndex((f) => f.id === activeFrameId))
    const lIdx = Math.max(0, get().frames[fIdx]?.layers.findIndex((l) => l.id === activeLayerId) ?? 0)
    emitCollabAction({ type: 'clear-layer', frameIndex: fIdx, layerIndex: lIdx }, fIdx, lIdx)
  },

  removeActiveLayerBg: (tolerance = 40) => {
    const { activeLayerId } = get()
    const before = spriteEngine.snapshotLayer(activeLayerId)
    const changed = spriteEngine.removeLayerBackground(activeLayerId, tolerance)
    if (!changed) return false
    spriteEngine.pushHistory(activeLayerId, before)
    set((s) => ({
      canUndo: spriteEngine.canUndo(),
      canRedo: spriteEngine.canRedo(),
      renderTick: s.renderTick + 1,
    }))
    return true
  },

  flipActiveLayer: (direction) => {
    const { activeLayerId } = get()
    const before = spriteEngine.snapshotLayer(activeLayerId)
    spriteEngine.flipLayer(activeLayerId, direction)
    spriteEngine.pushHistory(activeLayerId, before)
    set((s) => ({
      canUndo: spriteEngine.canUndo(),
      canRedo: spriteEngine.canRedo(),
      renderTick: s.renderTick + 1,
    }))
  },

  undo: () => {
    const top = historyUndo.pop()
    if (top?.kind === 'layer-delete') {
      historyRedo.push(top)
      spriteEngine.restoreSnapshot(top.layer.id, top.snapshot)
      set((s) => {
        const frame = s.frames.find((f) => f.id === top.frameId)
        if (!frame || frame.layers.some((l) => l.id === top.layer.id)) return s
        const insertAt = Math.max(0, Math.min(frame.layers.length, top.index))
        const nextLayers = [
          ...frame.layers.slice(0, insertAt),
          top.layer,
          ...frame.layers.slice(insertAt),
        ]
        const existingIds = new Set(s.wiggleStrokes.map((w) => w.id))
        const restoredWiggles = top.wiggleStrokes.filter((w) => !existingIds.has(w.id))
        return {
          frames: s.frames.map((f) => (f.id === top.frameId ? { ...f, layers: nextLayers } : f)),
          wiggleStrokes:
            restoredWiggles.length > 0 ? [...s.wiggleStrokes, ...restoredWiggles] : s.wiggleStrokes,
          activeFrameId: top.frameId,
          activeLayerId: top.layer.id,
          selectedLayerIds: [top.layer.id],
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      return
    }
    if (top?.kind === 'frame-delete') {
      historyRedo.push(top)
      top.frame.layers.forEach((l) => {
        const snap = top.layerSnapshots[l.id]
        if (snap) spriteEngine.restoreSnapshot(l.id, snap)
      })
      set((s) => {
        if (s.frames.some((f) => f.id === top.frame.id)) return s
        const insertAt = Math.max(0, Math.min(s.frames.length, top.index))
        const nextFrames = [
          ...s.frames.slice(0, insertAt),
          top.frame,
          ...s.frames.slice(insertAt),
        ]
        const existingIds = new Set(s.wiggleStrokes.map((w) => w.id))
        const restoredWiggles = top.wiggleStrokes.filter((w) => !existingIds.has(w.id))
        return {
          frames: nextFrames,
          wiggleStrokes:
            restoredWiggles.length > 0 ? [...s.wiggleStrokes, ...restoredWiggles] : s.wiggleStrokes,
          activeFrameId: top.frame.id,
          activeLayerId: top.frame.layers[0]?.id ?? s.activeLayerId,
          selectedLayerIds: top.frame.layers[0]?.id ? [top.frame.layers[0].id] : s.selectedLayerIds,
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      return
    }
    if (top?.kind === 'vector-replace') {
      historyRedo.push(top)
      set((s) => ({
        vectorShapes: top.before,
        selectedVectorId: top.before.some((sh) => sh.id === s.selectedVectorId) ? s.selectedVectorId : null,
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }))
      return
    }
    if (top?.kind === 'wiggle-replace') {
      historyRedo.push(top)
      set((s) => ({
        wiggleStrokes: top.before,
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }))
      emitCollabWiggleSync(get().activeFrameId, get().activeLayerId)
      return
    }
    if (top?.kind === 'wiggle-add') {
      historyRedo.push(top)
      set((s) => {
        const nextWiggles = s.wiggleStrokes.filter((w) => w.id !== top.stroke.id)
        const ownerFrame = s.frames.find((f) => f.id === top.stroke.frameId)
        const ownerLayer = ownerFrame?.layers.find((l) => l.id === top.stroke.layerId)
        return {
          wiggleStrokes: nextWiggles,
          ...(ownerFrame && ownerLayer
            ? {
                activeFrameId: ownerFrame.id,
                activeLayerId: ownerLayer.id,
                selectedLayerIds: [ownerLayer.id],
              }
            : {}),
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      emitCollabWiggleSync(top.stroke.frameId, top.stroke.layerId)
      return
    }
    const changedLayerId = spriteEngine.undo()
    if (!changedLayerId) {
      set({ canUndo: hasAnyUndo(), canRedo: hasAnyRedo() })
      return
    }
    if (top?.kind === 'pixel') {
      historyRedo.push(top)
    } else {
      historyRedo.push({ kind: 'pixel' })
    }
    set((s) => {
      const ownerFrame = s.frames.find((f) =>
        f.layers.some((l) => l.id === changedLayerId)
      )
      return {
        ...(ownerFrame
          ? {
              activeFrameId: ownerFrame.id,
              activeLayerId: changedLayerId,
              selectedLayerIds: [changedLayerId],
            }
          : {}),
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }
    })
    const undoFrame = get().frames.find((f) => f.layers.some((l) => l.id === changedLayerId))
    if (undoFrame) emitCollabLayerPngSync(undoFrame.id, changedLayerId)
  },

  redo: () => {
    const top = historyRedo.pop()
    if (top?.kind === 'layer-delete') {
      historyUndo.push(top)
      spriteEngine.deleteLayer(top.layer.id)
      set((s) => {
        const frame = s.frames.find((f) => f.id === top.frameId)
        if (!frame || frame.layers.length <= 1) return s
        const idx = frame.layers.findIndex((l) => l.id === top.layer.id)
        if (idx === -1) return s
        const nextLayers = frame.layers.filter((l) => l.id !== top.layer.id)
        const fallback = nextLayers[Math.min(idx, nextLayers.length - 1)]
        return {
          frames: s.frames.map((f) => (f.id === top.frameId ? { ...f, layers: nextLayers } : f)),
          wiggleStrokes: s.wiggleStrokes.filter((st) => st.layerId !== top.layer.id),
          activeFrameId: top.frameId,
          activeLayerId: s.activeLayerId === top.layer.id ? fallback.id : s.activeLayerId,
          selectedLayerIds:
            s.activeLayerId === top.layer.id ? [fallback.id] : s.selectedLayerIds,
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      return
    }
    if (top?.kind === 'frame-delete') {
      historyUndo.push(top)
      top.frame.layers.forEach((l) => spriteEngine.deleteLayer(l.id))
      set((s) => {
        const idx = s.frames.findIndex((f) => f.id === top.frame.id)
        if (idx === -1 || s.frames.length <= 1) return s
        const nextFrames = s.frames.filter((f) => f.id !== top.frame.id)
        const fallback = nextFrames[Math.min(idx, nextFrames.length - 1)]
        return {
          frames: nextFrames,
          wiggleStrokes: s.wiggleStrokes.filter((st) => st.frameId !== top.frame.id),
          activeFrameId: s.activeFrameId === top.frame.id ? fallback.id : s.activeFrameId,
          activeLayerId:
            s.activeFrameId === top.frame.id ? fallback.layers[0].id : s.activeLayerId,
          selectedLayerIds:
            s.activeFrameId === top.frame.id && fallback.layers[0]?.id
              ? [fallback.layers[0].id]
              : s.selectedLayerIds,
          isPlaying: nextFrames.length <= 1 ? false : s.isPlaying,
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      return
    }
    if (top?.kind === 'vector-replace') {
      historyUndo.push(top)
      set((s) => ({
        vectorShapes: top.after,
        selectedVectorId: top.after.some((sh) => sh.id === s.selectedVectorId) ? s.selectedVectorId : null,
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }))
      return
    }
    if (top?.kind === 'wiggle-replace') {
      historyUndo.push(top)
      set((s) => ({
        wiggleStrokes: top.after,
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }))
      return
    }
    if (top?.kind === 'wiggle-add') {
      historyUndo.push(top)
      set((s) => {
        const ownerFrame = s.frames.find((f) => f.id === top.stroke.frameId)
        const ownerLayer = ownerFrame?.layers.find((l) => l.id === top.stroke.layerId)
        return {
          wiggleStrokes: s.wiggleStrokes.some((w) => w.id === top.stroke.id)
            ? s.wiggleStrokes
            : [...s.wiggleStrokes, top.stroke],
          ...(ownerFrame && ownerLayer
            ? {
                activeFrameId: ownerFrame.id,
                activeLayerId: ownerLayer.id,
                selectedLayerIds: [ownerLayer.id],
              }
            : {}),
          canUndo: hasAnyUndo(),
          canRedo: hasAnyRedo(),
          renderTick: s.renderTick + 1,
        }
      })
      emitCollabWiggleSync(top.stroke.frameId, top.stroke.layerId)
      return
    }
    const changedLayerId = spriteEngine.redo()
    if (!changedLayerId) {
      set({ canUndo: hasAnyUndo(), canRedo: hasAnyRedo() })
      return
    }
    historyUndo.push({ kind: 'pixel' })
    set((s) => {
      const ownerFrame = s.frames.find((f) =>
        f.layers.some((l) => l.id === changedLayerId)
      )
      return {
        ...(ownerFrame
          ? {
              activeFrameId: ownerFrame.id,
              activeLayerId: changedLayerId,
              selectedLayerIds: [changedLayerId],
            }
          : {}),
        canUndo: hasAnyUndo(),
        canRedo: hasAnyRedo(),
        renderTick: s.renderTick + 1,
      }
    })
    const redoFrame = get().frames.find((f) => f.layers.some((l) => l.id === changedLayerId))
    if (redoFrame) emitCollabLayerPngSync(redoFrame.id, changedLayerId)
  },
}))

// Keep spriteEngine's compositing engine synced with wiggleStrokes for thumbnails, export, & publish
spriteEngine.setWiggleStrokes(useEditorStore.getState().wiggleStrokes)
let lastSyncedWiggles = useEditorStore.getState().wiggleStrokes
useEditorStore.subscribe((state) => {
  if (state.wiggleStrokes !== lastSyncedWiggles) {
    lastSyncedWiggles = state.wiggleStrokes
    spriteEngine.setWiggleStrokes(state.wiggleStrokes)
  }
})
