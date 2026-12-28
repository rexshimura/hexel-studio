export type StudioMode = 'pixel' | 'drawing' | 'vector'

export type VectorTool = 'select' | 'node' | 'pen' | 'line' | 'rect' | 'ellipse' | 'bucket' | 'eraser'

export interface VectorPoint {
  x: number
  y: number
}

interface VectorShapeBase {
  id: string
  frameId: string
  layerId: string
  stroke: string // hex color or 'none'
  strokeWidth: number
  fill: string // hex color or 'none'
  opacity: number // 0..1
  /** When true, renders as a thin construction guide mark on canvas and is hidden in exported SVG/PNG. */
  guide?: boolean
}

export interface VectorPathShape extends VectorShapeBase {
  kind: 'path'
  d: string
  points: VectorPoint[]
  closed?: boolean
  /** Present when multiple shapes/paths were merged into a single group/compound layer. */
  subPaths?: Array<{
    d: string
    points: VectorPoint[]
    closed?: boolean
    stroke?: string
    strokeWidth?: number
    fill?: string
    opacity?: number
  }>
}

export interface VectorLineShape extends VectorShapeBase {
  kind: 'line'
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface VectorRectShape extends VectorShapeBase {
  kind: 'rect'
  x: number
  y: number
  w: number
  h: number
  rx?: number
}

export interface VectorEllipseShape extends VectorShapeBase {
  kind: 'ellipse'
  cx: number
  cy: number
  rx: number
  ry: number
}

export type VectorShape =
  | VectorPathShape
  | VectorLineShape
  | VectorRectShape
  | VectorEllipseShape

export type PenType =
  | 'ballpoint'
  | 'brushpen'
  | 'paintbrush'
  | 'highlighter'
  | 'pencil'
  | 'crayon'
  | 'pushmarker'
  | 'spraycan'
  | 'wiggle-solid'
  | 'wiggle-ink'
  | 'wiggle-paintbrush'
  | 'wiggle-highlighter'
  | 'wiggle-graphite'
  | 'wiggle-crayon'

export type WigglePenStyle = 'solid' | 'ink' | 'paintbrush' | 'highlighter' | 'graphite' | 'crayon'
export type HighlighterTip = 'round' | 'square'
export type PaintBrushTip = 'flat' | 'pointed'
export type SprayCap = 'fat' | 'chisel' | 'drip'

export interface WiggleStroke {
  id: string
  frameId: string
  layerId: string
  style?: WigglePenStyle
  tip?: HighlighterTip
  color: string
  size: number
  opacity: number
  points: Array<{ x: number; y: number }>
  /** When true, renders above the layer's over-raster canvas (drawn after normal strokes over earlier wiggles). */
  over?: boolean
}

export type PaperStyle = 'transparent' | 'warm' | 'white' | 'sketch' | 'slate'

export interface PenPreset {
  id: PenType
  label: string
  defaultSize: number
  description: string
}

export const PEN_PRESETS: PenPreset[] = [
  { id: 'ballpoint', label: 'Solid Pen', defaultSize: 5, description: 'Clean, solid everyday ink line' },
  { id: 'brushpen', label: 'Ink Pen', defaultSize: 7, description: 'Expressive speed-sensitive ink' },
  { id: 'paintbrush', label: 'Paint Brush', defaultSize: 18, description: 'Wet smudgey paint brush that mixes colors' },
  { id: 'highlighter', label: 'Highlighter', defaultSize: 22, description: 'One smooth, even translucent stroke' },
  { id: 'pencil', label: 'Graphite Pencil', defaultSize: 6, description: 'Bold textured graphite sketching' },
  { id: 'crayon', label: 'Crayon', defaultSize: 12, description: 'Rich waxy textured crayon stroke' },
  { id: 'pushmarker', label: 'Push Marker', defaultSize: 14, description: 'Layered bristle marker with dry-stroke streaks' },
  { id: 'spraycan', label: 'Spray Can', defaultSize: 28, description: 'Aerosol spray paint with fine mist, splatter & graffiti caps' },
  { id: 'wiggle-solid', label: 'Wiggle Solid Pen', defaultSize: 6, description: 'Animated boiling solid line' },
  { id: 'wiggle-ink', label: 'Wiggle Ink Pen', defaultSize: 8, description: 'Animated boiling tapered ink' },
  { id: 'wiggle-paintbrush', label: 'Wiggle Paint Brush', defaultSize: 16, description: 'Animated boiling bristle paint stroke' },
  { id: 'wiggle-highlighter', label: 'Wiggle Highlighter', defaultSize: 22, description: 'Animated boiling translucent tint' },
  { id: 'wiggle-graphite', label: 'Wiggle Graphite', defaultSize: 7, description: 'Animated boiling graphite texture' },
  { id: 'wiggle-crayon', label: 'Wiggle Crayon', defaultSize: 12, description: 'Animated boiling waxy crayon' },
]

export const PAPER_PRESETS: Array<{ id: PaperStyle; label: string; color: string }> = [
  { id: 'warm', label: 'Warm', color: '#faf6ee' },
  { id: 'white', label: 'White', color: '#ffffff' },
  { id: 'sketch', label: 'Sketch', color: '#e9eaed' },
  { id: 'slate', label: 'Dark', color: '#1c1d22' },
]

export const ARTBOARD_PRESETS: Array<{ id: PaperStyle; label: string; color: string | null }> = [
  { id: 'transparent', label: 'Transparent', color: null },
  { id: 'warm', label: 'Warm', color: '#faf6ee' },
  { id: 'white', label: 'White', color: '#ffffff' },
  { id: 'sketch', label: 'Sketch', color: '#e9eaed' },
  { id: 'slate', label: 'Dark', color: '#1c1d22' },
]

export type ToolId =
  | 'pencil'
  | 'eraser'
  | 'bucket'
  | 'eyedropper'
  | 'smudge'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'move'
  | 'select'

export type BrushMode = 'pixel' | 'smooth'

export type EraserMode = 'solid' | 'soft'

export interface SelectionRect {
  x: number
  y: number
  w: number
  h: number
}

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'

export interface LayerMeta {
  id: string
  name: string
  visible: boolean
  opacity: number // 0..1
  blendMode: BlendMode
  locked: boolean
  groupId?: string
  groupName?: string
}

export interface FrameMeta {
  id: string
  layers: LayerMeta[]
}

export const BLEND_MODE_LABELS: Record<BlendMode, string> = {
  'source-over': 'Normal',
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
}

export const DEFAULT_PALETTE = [
  '#09090b',
  '#ffffff',
  '#e4e4e7',
  '#a1a1aa',
  '#52525b',
  '#27272a',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#a855f7',
  '#ec4899',
]

export const CANVAS_PRESETS = [
  { label: '1:1', width: 32, height: 32 },
  { label: '1:1', width: 64, height: 64 },
  { label: '1:1', width: 128, height: 128 },
  { label: '4:3', width: 64, height: 48 },
  { label: '16:9', width: 64, height: 36 },
  { label: '2:3', width: 32, height: 48 },
]

export const DRAWING_PRESETS = [
  { label: '1:1', width: 600, height: 600 },
  { label: '4:3', width: 800, height: 600 },
  { label: '3:2', width: 768, height: 512 },
  { label: '16:9', width: 960, height: 540 },
  { label: '4:5', width: 640, height: 800 },
  { label: '2:3', width: 512, height: 768 },
]

export const VECTOR_PRESETS = [
  { label: '1:1', width: 512, height: 512 },
  { label: '1:1', width: 1024, height: 1024 },
  { label: '4:3', width: 800, height: 600 },
  { label: '16:9', width: 1024, height: 576 },
  { label: '4:5', width: 640, height: 800 },
  { label: '2:3', width: 512, height: 768 },
]

export interface ProjectSummary {
  id: string
  name: string
  studioMode: StudioMode
  paperStyle: PaperStyle
  width: number
  height: number
  frameCount: number
  thumbnail: string
  updatedAt: number
  /** Client-only flag indicating whether the project is synced to Firestore or only in local IndexedDB. */
  source?: 'cloud' | 'local'
}
