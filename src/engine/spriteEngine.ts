import { drawWigglePath } from '@/engine/wiggleRenderer'
import type { BrushMode, EraserMode, FrameMeta, LayerMeta, PenType, SelectionRect, WiggleStroke } from '@/types'

interface HistoryEntry {
  layerId: string
  before: ImageData
  after: ImageData
  over?: boolean
}

const MAX_HISTORY = 50

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6)
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  return [r, g, b, 255]
}

export function rgbaToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
      .join('')
  )
}

export class SpriteEngine {
  width: number
  height: number
  private canvases = new Map<string, HTMLCanvasElement>()
  private overCanvases = new Map<string, HTMLCanvasElement>()
  private overTargetLayers = new Set<string>()
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private wiggleStrokes: WiggleStroke[] = []
  onPushHistory: (() => void) | null = null
  private tempCanvas: HTMLCanvasElement
  private tempCtx: CanvasRenderingContext2D
  private tintCanvas: HTMLCanvasElement
  private tintCtx: CanvasRenderingContext2D

  constructor(width = 64, height = 64) {
    this.width = width
    this.height = height
    this.tempCanvas = document.createElement('canvas')
    this.tempCanvas.width = width
    this.tempCanvas.height = height
    this.tempCtx = this.tempCanvas.getContext('2d', { willReadFrequently: true })!
    this.tintCanvas = document.createElement('canvas')
    this.tintCanvas.width = width
    this.tintCanvas.height = height
    this.tintCtx = this.tintCanvas.getContext('2d')!
  }

  private createBlankCanvas(w = this.width, h = this.height): HTMLCanvasElement {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }

  ensureLayer(layerId: string): HTMLCanvasElement {
    let c = this.canvases.get(layerId)
    if (!c) {
      c = this.createBlankCanvas()
      this.canvases.set(layerId, c)
    }
    return c
  }

  hasOverLayer(layerId: string): boolean {
    return this.overCanvases.has(layerId)
  }

  getOverCanvas(layerId: string): HTMLCanvasElement | undefined {
    return this.overCanvases.get(layerId)
  }

  ensureOverLayer(layerId: string): HTMLCanvasElement {
    let c = this.overCanvases.get(layerId)
    if (!c) {
      c = this.createBlankCanvas()
      this.overCanvases.set(layerId, c)
    }
    return c
  }

  setLayerStrokeTarget(layerId: string, over: boolean): void {
    if (over) {
      this.overTargetLayers.add(layerId)
    } else {
      this.overTargetLayers.delete(layerId)
    }
  }

  isLayerStrokeTargetOver(layerId: string): boolean {
    return this.overTargetLayers.has(layerId)
  }

  private getDrawContext(layerId: string): CanvasRenderingContext2D {
    return this.overTargetLayers.has(layerId)
      ? this.getOverContext(layerId)
      : this.getContext(layerId)
  }

  cloneLayer(sourceLayerId: string, targetLayerId: string): void {
    const src = this.canvases.get(sourceLayerId)
    const dst = this.createBlankCanvas()
    if (src) {
      const ctx = dst.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(src, 0, 0)
    }
    this.canvases.set(targetLayerId, dst)

    const srcOver = this.overCanvases.get(sourceLayerId)
    if (srcOver) {
      const dstOver = this.createBlankCanvas()
      const oCtx = dstOver.getContext('2d')!
      oCtx.imageSmoothingEnabled = false
      oCtx.drawImage(srcOver, 0, 0)
      this.overCanvases.set(targetLayerId, dstOver)
    } else {
      this.overCanvases.delete(targetLayerId)
    }
  }

  deleteLayer(layerId: string): void {
    this.canvases.delete(layerId)
    this.overCanvases.delete(layerId)
    this.overTargetLayers.delete(layerId)
    this.undoStack = this.undoStack.filter((h) => h.layerId !== layerId)
    this.redoStack = this.redoStack.filter((h) => h.layerId !== layerId)
  }

  reset(width: number, height: number): void {
    this.width = width
    this.height = height
    this.canvases.clear()
    this.overCanvases.clear()
    this.overTargetLayers.clear()
    this.undoStack = []
    this.redoStack = []
    this.tempCanvas.width = width
    this.tempCanvas.height = height
    this.tintCanvas.width = width
    this.tintCanvas.height = height
  }

  resizeDocument(
    width: number,
    height: number,
    scaleContent = false,
    onlyScaleLayerIds?: Set<string>
  ): void {
    const resizeMap = (map: Map<string, HTMLCanvasElement>) => {
      map.forEach((canvas, id) => {
        const next = this.createBlankCanvas(width, height)
        const ctx = next.getContext('2d')!
        ctx.imageSmoothingEnabled = false
        const shouldScale = scaleContent && (!onlyScaleLayerIds || onlyScaleLayerIds.has(id))
        if (shouldScale) {
          ctx.drawImage(canvas, 0, 0, width, height)
        } else {
          const dx = Math.floor((width - canvas.width) / 2)
          const dy = Math.floor((height - canvas.height) / 2)
          ctx.drawImage(canvas, dx, dy)
        }
        map.set(id, next)
      })
    }
    resizeMap(this.canvases)
    resizeMap(this.overCanvases)
    this.width = width
    this.height = height
    this.tempCanvas.width = width
    this.tempCanvas.height = height
    this.tintCanvas.width = width
    this.tintCanvas.height = height
    this.undoStack = []
    this.redoStack = []
  }

  getContext(layerId: string): CanvasRenderingContext2D {
    return this.ensureLayer(layerId).getContext('2d', { willReadFrequently: true })!
  }

  getOverContext(layerId: string): CanvasRenderingContext2D {
    return this.ensureOverLayer(layerId).getContext('2d', { willReadFrequently: true })!
  }

  snapshotLayer(layerId: string): ImageData {
    const ctx = this.getContext(layerId)
    return ctx.getImageData(0, 0, this.width, this.height)
  }

  snapshotOverLayer(layerId: string): ImageData {
    const ctx = this.getOverContext(layerId)
    return ctx.getImageData(0, 0, this.width, this.height)
  }

  restoreSnapshot(layerId: string, data: ImageData): void {
    const ctx = this.getContext(layerId)
    ctx.putImageData(data, 0, 0)
  }

  restoreOverSnapshot(layerId: string, data: ImageData): void {
    const ctx = this.getOverContext(layerId)
    ctx.putImageData(data, 0, 0)
  }

  pushHistory(layerId: string, before: ImageData, over = false): void {
    const after = over ? this.snapshotOverLayer(layerId) : this.snapshotLayer(layerId)
    this.undoStack.push({ layerId, before, after, over: over || undefined })
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift()
    }
    this.redoStack = []
    this.onPushHistory?.()
  }

  clearRedo(): void {
    this.redoStack = []
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  canRedo(): boolean {
    return this.redoStack.length > 0
  }

  undo(): string | null {
    const entry = this.undoStack.pop()
    if (!entry) return null
    if (entry.over) {
      this.restoreOverSnapshot(entry.layerId, entry.before)
    } else {
      this.restoreSnapshot(entry.layerId, entry.before)
    }
    this.redoStack.push(entry)
    return entry.layerId
  }

  redo(): string | null {
    const entry = this.redoStack.pop()
    if (!entry) return null
    if (entry.over) {
      this.restoreOverSnapshot(entry.layerId, entry.after)
    } else {
      this.restoreSnapshot(entry.layerId, entry.after)
    }
    this.undoStack.push(entry)
    return entry.layerId
  }

  clearLayer(layerId: string): void {
    const ctx = this.getContext(layerId)
    ctx.clearRect(0, 0, this.width, this.height)
    const over = this.overCanvases.get(layerId)
    if (over) {
      over.getContext('2d')!.clearRect(0, 0, this.width, this.height)
    }
  }

  removeLayerBackground(layerId: string, tolerance = 40): boolean {
    const ctx = this.getContext(layerId)
    const img = ctx.getImageData(0, 0, this.width, this.height)
    const data = img.data
    const w = this.width
    const h = this.height

    // Gather opaque corner colors as background seeds (default white if transparent)
    const corners: Array<[number, number]> = [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ]

    const seeds: Array<[number, number, number]> = []
    for (const [cx, cy] of corners) {
      const o = (cy * w + cx) * 4
      if (data[o + 3] > 20) {
        seeds.push([data[o], data[o + 1], data[o + 2]])
      }
    }

    // Also include near-white if no opaque corners found (common for padded pasted images)
    if (seeds.length === 0) {
      seeds.push([255, 255, 255])
    }

    const matchesBg = (idx: number): boolean => {
      if (data[idx + 3] === 0) return false
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      for (const [sr, sg, sb] of seeds) {
        if (
          Math.abs(r - sr) <= tolerance &&
          Math.abs(g - sg) <= tolerance &&
          Math.abs(b - sb) <= tolerance
        ) {
          return true
        }
      }
      return false
    }

    const visited = new Uint8Array(w * h)
    const stack: number[] = []

    // Seed flood fill from outer edges AND from any opaque pixel touching transparency
    for (let x = 0; x < w; x++) {
      stack.push(x, 0, x, h - 1)
    }
    for (let y = 0; y < h; y++) {
      stack.push(0, y, w - 1, y)
    }

    if (seeds.every(([sr, sg, sb]) => sr > 235 && sg > 235 && sb > 235)) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4
          if (data[o + 3] === 0) continue
          const touchesTransparent =
            (x > 0 && data[o - 4 + 3] === 0) ||
            (x < w - 1 && data[o + 4 + 3] === 0) ||
            (y > 0 && data[o - w * 4 + 3] === 0) ||
            (y < h - 1 && data[o + w * 4 + 3] === 0)
          if (touchesTransparent && matchesBg(o)) {
            stack.push(x, y)
          }
        }
      }
    }

    let removedAny = false
    while (stack.length > 0) {
      const cy = stack.pop()!
      const cx = stack.pop()!
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue
      const p = cy * w + cx
      if (visited[p]) continue
      visited[p] = 1
      const o = p * 4
      if (!matchesBg(o)) continue

      data[o + 3] = 0
      removedAny = true

      stack.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1)
    }

    // Also clear any isolated inner near-white pockets if seeds are bright white
    const isBrightWhite = seeds.every(([sr, sg, sb]) => sr > 235 && sg > 235 && sb > 235)
    if (!removedAny && isBrightWhite) {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 0 && matchesBg(i)) {
          data[i + 3] = 0
          removedAny = true
        }
      }
    }

    if (removedAny) {
      ctx.putImageData(img, 0, 0)
    }
    return removedAny
  }

  flipLayer(layerId: string, direction: 'horizontal' | 'vertical'): void {
    const canvas = this.ensureLayer(layerId)
    const copy = this.createBlankCanvas()
    const copyCtx = copy.getContext('2d')!
    copyCtx.drawImage(canvas, 0, 0)

    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.save()
    if (direction === 'horizontal') {
      ctx.translate(this.width, 0)
      ctx.scale(-1, 1)
    } else {
      ctx.translate(0, this.height)
      ctx.scale(1, -1)
    }
    ctx.drawImage(copy, 0, 0)
    ctx.restore()
  }

  drawImageToLayer(
    layerId: string,
    img: HTMLImageElement,
    fitMode: 'contain' | 'cover' | 'original' = 'contain'
  ): void {
    const ctx = this.getContext(layerId)
    ctx.imageSmoothingEnabled = img.width > this.width || img.height > this.height
    ctx.clearRect(0, 0, this.width, this.height)

    if (fitMode === 'original') {
      const dx = Math.floor((this.width - img.width) / 2)
      const dy = Math.floor((this.height - img.height) / 2)
      ctx.drawImage(img, dx, dy)
      return
    }

    const scale =
      fitMode === 'cover'
        ? Math.max(this.width / img.width, this.height / img.height)
        : Math.min(this.width / img.width, this.height / img.height)
    const dw = Math.round(img.width * scale)
    const dh = Math.round(img.height * scale)
    const dx = Math.floor((this.width - dw) / 2)
    const dy = Math.floor((this.height - dh) / 2)
    ctx.drawImage(img, dx, dy, dw, dh)
  }

  drawBrushDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string,
    mode: BrushMode,
    erase: boolean,
    eraserMode: EraserMode = 'solid',
    opacity = 1
  ): void {
    ctx.save()
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
    if (!erase) ctx.globalAlpha = opacity

    if (erase && eraserMode === 'soft') {
      const r = Math.max(2, size * 0.8)
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, 'rgba(0,0,0,0.32)')
      grad.addColorStop(0.55, 'rgba(0,0,0,0.16)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      return
    }

    ctx.fillStyle = erase ? '#000000' : color

    if (mode === 'pixel') {
      const half = Math.floor(size / 2)
      const px = Math.floor(x) - half
      const py = Math.floor(y) - half
      ctx.fillRect(px, py, size, size)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  drawStrokeSegment(
    layerId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    color: string,
    mode: BrushMode,
    erase: boolean,
    eraserMode: EraserMode = 'solid',
    opacity = 1
  ): void {
    const drawOnCtx = (ctx: CanvasRenderingContext2D) => {
      if (erase && eraserMode === 'soft') {
        const dx = x1 - x0
        const dy = y1 - y0
        const dist = Math.hypot(dx, dy)
        const step = Math.max(1, size * 0.25)
        const count = Math.max(1, Math.ceil(dist / step))
        for (let i = 0; i <= count; i++) {
          const t = i / count
          this.drawBrushDot(ctx, x0 + dx * t, y0 + dy * t, size, color, 'smooth', true, 'soft', opacity)
        }
        return
      }

      if (mode === 'smooth') {
        ctx.save()
        ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
        if (!erase) ctx.globalAlpha = opacity
        ctx.strokeStyle = erase ? '#000000' : color
        ctx.lineWidth = size
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
        ctx.restore()
        return
      }

      // Crisp Bresenham line for pixel art
      let ix0 = Math.floor(x0)
      let iy0 = Math.floor(y0)
      const ix1 = Math.floor(x1)
      const iy1 = Math.floor(y1)
      const dx = Math.abs(ix1 - ix0)
      const dy = Math.abs(iy1 - iy0)
      const sx = ix0 < ix1 ? 1 : -1
      const sy = iy0 < iy1 ? 1 : -1
      let err = dx - dy

      while (true) {
        this.drawBrushDot(ctx, ix0, iy0, size, color, 'pixel', erase, eraserMode, opacity)
        if (ix0 === ix1 && iy0 === iy1) break
        const e2 = 2 * err
        if (e2 > -dy) {
          err -= dy
          ix0 += sx
        }
        if (e2 < dx) {
          err += dx
          iy0 += sy
        }
      }
    }

    if (erase) {
      drawOnCtx(this.getContext(layerId))
      const over = this.overCanvases.get(layerId)
      if (over) {
        drawOnCtx(over.getContext('2d', { willReadFrequently: true })!)
      }
      return
    }
    drawOnCtx(this.getDrawContext(layerId))
  }

  drawPenSegment(
    layerId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    color: string,
    pen: PenType,
    speedFactor = 1,
    opacity = 1
  ): void {
    const ctx = this.getDrawContext(layerId)
    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (pen === 'ballpoint') {
      const lw = Math.max(1, size * 0.75)
      ctx.globalAlpha = 0.96 * opacity
      ctx.lineWidth = lw
      if (Math.hypot(x1 - x0, y1 - y0) < 0.01) {
        ctx.beginPath()
        ctx.arc(x0, y0, lw / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      ctx.restore()
      return
    }

    if (pen === 'brushpen') {
      // Slower stroke = slightly thicker expressive ink; faster stroke = tapered
      const dynamicWidth = Math.max(1, size * Math.max(0.35, Math.min(1.5, speedFactor)))
      ctx.globalAlpha = 0.98 * opacity
      ctx.lineWidth = dynamicWidth
      if (Math.hypot(x1 - x0, y1 - y0) < 0.01) {
        ctx.beginPath()
        ctx.arc(x0, y0, dynamicWidth / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      ctx.restore()
      return
    }

    if (pen === 'highlighter') {
      // Static highlighter is normally committed as one smooth path from Viewport,
      // but keep a clean fallback segment here as well.
      const lw = Math.max(4, size * 1.25)
      ctx.globalAlpha = 0.34 * opacity
      ctx.lineWidth = lw
      ctx.lineCap = 'round'
      if (Math.hypot(x1 - x0, y1 - y0) < 0.01) {
        ctx.beginPath()
        ctx.arc(x0, y0, lw / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      ctx.restore()
      return
    }

    if (pen === 'crayon') {
      const dx = x1 - x0
      const dy = y1 - y0
      const dist = Math.hypot(dx, dy)
      const steps = Math.max(1, Math.ceil(dist / Math.max(1, size * 0.22)))
      const radius = Math.max(1.4, size * 0.52)

      // Rich waxy core so crayon strokes are immediately bold and visible
      ctx.globalAlpha = 0.42 * opacity
      ctx.lineWidth = size * 0.88
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()

      // Textured wax tooth flecks along the stroke
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const cx = x0 + dx * t
        const cy = y0 + dy * t
        const grains = Math.max(6, Math.min(18, Math.round(size * 1.35)))
        for (let g = 0; g < grains; g++) {
          const angle = Math.random() * Math.PI * 2
          const r = Math.pow(Math.random(), 0.65) * radius
          const gx = cx + Math.cos(angle) * r
          const gy = cy + Math.sin(angle) * r
          ctx.globalAlpha = (0.35 + Math.random() * 0.42) * opacity
          const dot = Math.max(1.1, Math.min(3.2, size * 0.22))
          ctx.fillRect(gx - dot * 0.5, gy - dot * 0.5, dot, dot * (0.7 + Math.random() * 0.7))
        }
      }
      ctx.restore()
      return
    }

    // Graphite Pencil: bold, clearly visible textured sketching stroke
    const dx = x1 - x0
    const dy = y1 - y0
    const dist = Math.hypot(dx, dy)
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.75, size * 0.22)))
    const radius = Math.max(1, size * 0.46)

    // Subtle soft graphite core so strokes read clearly at any size
    ctx.globalAlpha = 0.28 * opacity
    ctx.lineWidth = Math.max(1, size * 0.75)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()

    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const cx = x0 + dx * t
      const cy = y0 + dy * t
      const grains = Math.max(5, Math.min(14, Math.round(size * 1.25)))
      for (let g = 0; g < grains; g++) {
        const angle = Math.random() * Math.PI * 2
        const r = Math.sqrt(Math.random()) * radius
        const gx = cx + Math.cos(angle) * r
        const gy = cy + Math.sin(angle) * r
        ctx.globalAlpha = (0.28 + Math.random() * 0.34) * opacity
        const dot = Math.max(0.9, Math.min(2.4, size * 0.2))
        ctx.fillRect(gx, gy, dot, dot)
      }
    }
    ctx.restore()
  }

  drawLineToCtx(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    color: string,
    mode: BrushMode
  ): void {
    if (mode === 'smooth') {
      ctx.save()
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
      ctx.restore()
      return
    }

    let ix0 = Math.floor(x0)
    let iy0 = Math.floor(y0)
    const ix1 = Math.floor(x1)
    const iy1 = Math.floor(y1)
    const dx = Math.abs(ix1 - ix0)
    const dy = Math.abs(iy1 - iy0)
    const sx = ix0 < ix1 ? 1 : -1
    const sy = iy0 < iy1 ? 1 : -1
    let err = dx - dy

    while (true) {
      this.drawBrushDot(ctx, ix0, iy0, size, color, 'pixel', false)
      if (ix0 === ix1 && iy0 === iy1) break
      const e2 = 2 * err
      if (e2 > -dy) {
        err -= dy
        ix0 += sx
      }
      if (e2 < dx) {
        err += dx
        iy0 += sy
      }
    }
  }

  drawRectToCtx(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    color: string,
    filled: boolean
  ): void {
    const left = Math.min(Math.floor(x0), Math.floor(x1))
    const top = Math.min(Math.floor(y0), Math.floor(y1))
    const right = Math.max(Math.floor(x0), Math.floor(x1))
    const bottom = Math.max(Math.floor(y0), Math.floor(y1))
    const w = right - left + 1
    const h = bottom - top + 1

    ctx.save()
    ctx.fillStyle = color
    if (filled) {
      ctx.fillRect(left, top, w, h)
    } else {
      const t = Math.max(1, Math.min(size, Math.min(w, h)))
      ctx.fillRect(left, top, w, t)
      ctx.fillRect(left, bottom - t + 1, w, t)
      ctx.fillRect(left, top, t, h)
      ctx.fillRect(right - t + 1, top, t, h)
    }
    ctx.restore()
  }

  drawEllipseToCtx(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    color: string,
    filled: boolean
  ): void {
    const left = Math.min(x0, x1)
    const top = Math.min(y0, y1)
    const right = Math.max(x0, x1)
    const bottom = Math.max(y0, y1)
    const cx = (left + right) / 2
    const cy = (top + bottom) / 2
    const rx = Math.max(0.5, (right - left) / 2)
    const ry = Math.max(0.5, (bottom - top) / 2)

    ctx.save()
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    if (filled) {
      ctx.fill()
    } else {
      ctx.stroke()
    }
    ctx.restore()
  }

  floodFill(layerId: string, startX: number, startY: number, hexColor: string): boolean {
    const x = Math.floor(startX)
    const y = Math.floor(startY)
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false

    const ctx = this.getContext(layerId)
    const img = ctx.getImageData(0, 0, this.width, this.height)
    const data = img.data
    const [fr, fg, fb, fa] = hexToRgba(hexColor)

    const idx = (y * this.width + x) * 4
    const tr = data[idx]
    const tg = data[idx + 1]
    const tb = data[idx + 2]
    const ta = data[idx + 3]

    if (tr === fr && tg === fg && tb === fb && ta === fa) return false

    const w = this.width
    const h = this.height
    const stack: number[] = [x, y]
    const visited = new Uint8Array(w * h)

    while (stack.length > 0) {
      const cy = stack.pop()!
      const cx = stack.pop()!
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue
      const p = cy * w + cx
      if (visited[p]) continue
      const o = p * 4
      if (
        Math.abs(data[o] - tr) > 4 ||
        Math.abs(data[o + 1] - tg) > 4 ||
        Math.abs(data[o + 2] - tb) > 4 ||
        Math.abs(data[o + 3] - ta) > 4
      ) {
        continue
      }
      visited[p] = 1
      data[o] = fr
      data[o + 1] = fg
      data[o + 2] = fb
      data[o + 3] = fa

      stack.push(cx + 1, cy)
      stack.push(cx - 1, cy)
      stack.push(cx, cy + 1)
      stack.push(cx, cy - 1)
    }

    ctx.putImageData(img, 0, 0)
    return true
  }

  sampleColor(layers: LayerMeta[], x: number, y: number): string | null {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return null
    this.tempCtx.clearRect(0, 0, this.width, this.height)
    this.compositeLayers(this.tempCtx, layers)
    const pixel = this.tempCtx.getImageData(ix, iy, 1, 1).data
    if (pixel[3] === 0) return null
    return rgbaToHex(pixel[0], pixel[1], pixel[2])
  }

  setWiggleStrokes(strokes: WiggleStroke[]): void {
    this.wiggleStrokes = strokes
  }

  getWiggleStrokesForLayer(layerId: string): WiggleStroke[] {
    return this.wiggleStrokes.filter((s) => s.layerId === layerId)
  }

  drawLayerWiggles(
    ctx: CanvasRenderingContext2D,
    layerId: string,
    opacity = 1,
    boilFrame = 0,
    pass?: 'under' | 'over'
  ): void {
    let idx = 0
    for (const stroke of this.wiggleStrokes) {
      if (stroke.layerId !== layerId) continue
      const isOver = Boolean(stroke.over)
      if (!pass || (pass === 'over') === isOver) {
        drawWigglePath(
          ctx,
          stroke.points,
          stroke.size,
          stroke.color,
          stroke.opacity * opacity,
          boilFrame,
          idx * 17.3 + 7.1,
          stroke.style ?? 'solid',
          stroke.tip ?? 'round'
        )
      }
      idx++
    }
  }

  compositeLayers(
    ctx: CanvasRenderingContext2D,
    layers: LayerMeta[],
    layerOverlay?: (layer: LayerMeta, ctx: CanvasRenderingContext2D, pass: 'under' | 'over') => void
  ): void {
    // Bottom-to-top render order (layers array stored top-to-bottom for UI list)
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i]
      if (!layer.visible || layer.opacity <= 0) continue
      const canvas = this.canvases.get(layer.id)
      const overCanvas = this.overCanvases.get(layer.id)
      ctx.save()
      ctx.globalAlpha = layer.opacity
      ctx.globalCompositeOperation = layer.blendMode
      ctx.imageSmoothingEnabled = false
      if (canvas) {
        ctx.drawImage(canvas, 0, 0)
      }
      if (layerOverlay) {
        layerOverlay(layer, ctx, 'under')
      } else {
        this.drawLayerWiggles(ctx, layer.id, layer.opacity, 0, 'under')
      }
      if (overCanvas) {
        ctx.drawImage(overCanvas, 0, 0)
      }
      if (layerOverlay) {
        layerOverlay(layer, ctx, 'over')
      } else {
        this.drawLayerWiggles(ctx, layer.id, layer.opacity, 0, 'over')
      }
      ctx.restore()
    }
  }

  compositeOnionSkin(
    ctx: CanvasRenderingContext2D,
    frame: FrameMeta,
    tintColor: string,
    alpha: number
  ): void {
    this.tempCtx.clearRect(0, 0, this.width, this.height)
    this.compositeLayers(this.tempCtx, frame.layers)

    this.tintCtx.clearRect(0, 0, this.width, this.height)
    this.tintCtx.globalCompositeOperation = 'source-over'
    this.tintCtx.drawImage(this.tempCanvas, 0, 0)
    this.tintCtx.globalCompositeOperation = 'source-in'
    this.tintCtx.fillStyle = tintColor
    this.tintCtx.fillRect(0, 0, this.width, this.height)

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.tintCanvas, 0, 0)
    ctx.restore()
  }

  renderFrameToCanvas(frame: FrameMeta, scale = 1): HTMLCanvasElement {
    const out = document.createElement('canvas')
    out.width = this.width * scale
    out.height = this.height * scale
    const ctx = out.getContext('2d')!
    ctx.imageSmoothingEnabled = false

    this.tempCtx.clearRect(0, 0, this.width, this.height)
    this.compositeLayers(this.tempCtx, frame.layers)
    ctx.drawImage(this.tempCanvas, 0, 0, out.width, out.height)
    return out
  }

  renderFrameImageData(frame: FrameMeta, scale = 1): ImageData {
    const c = this.renderFrameToCanvas(frame, scale)
    return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  }

  getLayerPngDataUrl(layerId: string): string {
    return this.ensureLayer(layerId).toDataURL('image/png')
  }

  getOverLayerPngDataUrl(layerId: string): string | null {
    const c = this.overCanvases.get(layerId)
    return c ? c.toDataURL('image/png') : null
  }

  cutSelection(layerId: string, rect: SelectionRect): HTMLCanvasElement {
    const sx = Math.max(0, Math.floor(rect.x))
    const sy = Math.max(0, Math.floor(rect.y))
    const sw = Math.max(1, Math.min(this.width - sx, Math.ceil(rect.w)))
    const sh = Math.max(1, Math.min(this.height - sy, Math.ceil(rect.h)))

    const floating = document.createElement('canvas')
    floating.width = sw
    floating.height = sh
    const fCtx = floating.getContext('2d')!
    const layerCanvas = this.ensureLayer(layerId)
    fCtx.drawImage(layerCanvas, sx, sy, sw, sh, 0, 0, sw, sh)

    const ctx = this.getContext(layerId)
    ctx.clearRect(sx, sy, sw, sh)
    return floating
  }

  stampCanvasToLayer(layerId: string, src: HTMLCanvasElement, x: number, y: number): void {
    const ctx = this.getContext(layerId)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(src, Math.round(x), Math.round(y))
    ctx.restore()
  }

  offsetMultipleLayers(layerIds: string[], snapshots: Map<string, ImageData>, dx: number, dy: number): void {
    layerIds.forEach((id) => {
      const snap = snapshots.get(id)
      if (!snap) return
      const ctx = this.getContext(id)
      ctx.clearRect(0, 0, this.width, this.height)
      ctx.putImageData(snap, dx, dy)
    })
  }

  loadLayerFromDataUrl(layerId: string, dataUrl: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const ctx = this.getContext(layerId)
        ctx.clearRect(0, 0, this.width, this.height)
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(img, 0, 0)
        resolve()
      }
      img.onerror = () => reject(new Error(`Failed to decode layer ${layerId}`))
      img.src = dataUrl
    })
  }

  loadOverLayerFromDataUrl(layerId: string, dataUrl: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const ctx = this.getOverContext(layerId)
        ctx.clearRect(0, 0, this.width, this.height)
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(img, 0, 0)
        resolve()
      }
      img.onerror = () => reject(new Error(`Failed to decode over-layer ${layerId}`))
      img.src = dataUrl
    })
  }
}

export const spriteEngine = new SpriteEngine(64, 64)
