export type StudioMode = 'pixel' | 'drawing'

export type PenType = 'ballpoint' | 'marker' | 'highlighter' | 'pencil' | 'brushpen'

export type PaperStyle = 'warm' | 'white' | 'sketch' | 'slate'

export interface PenPreset {
  id: PenType
  label: string
  defaultSize: number
  description: string
}

export const PEN_PRESETS: PenPreset[] = [
  { id: 'ballpoint', label: 'Ballpoint', defaultSize: 3, description: 'Crisp, steady ink line' },
  { id: 'brushpen', label: 'Brush Pen', defaultSize: 7, description: 'Expressive speed-sensitive ink' },
  { id: 'marker', label: 'Marker', defaultSize: 12, description: 'Bold translucent felt tip' },
  { id: 'highlighter', label: 'Highlighter', defaultSize: 20, description: 'Wide soft tint stroke' },
  { id: 'pencil', label: 'Pencil', defaultSize: 5, description: 'Soft grainy graphite' },
]

export const PAPER_PRESETS: Array<{ id: PaperStyle; label: string; color: string }> = [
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
