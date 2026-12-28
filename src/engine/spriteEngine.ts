import { drawWigglePath } from '@/engine/wiggleRenderer'
import type { BrushMode, EraserMode, FrameMeta, LayerMeta, PenType, SelectionRect, SprayCap, WiggleStroke } from '@/types'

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

  private smudgeCarry: Float32Array | null = null
  private smudgeWeights: Float32Array | null = null
  private smudgeDiameter = 0
  private smudgeLastHardness = -1

  private ensureSmudgeKernel(diameter: number, hardness = 0.35): {
    d: number
    weights: Float32Array
    carry: Float32Array
  } {
    const d = Math.max(4, Math.min(180, Math.round(diameter)))
    const h = Math.max(0, Math.min(1, Math.round(hardness * 20) / 20))
    if (
      !this.smudgeWeights ||
      !this.smudgeCarry ||
      this.smudgeDiameter !== d ||
      this.smudgeLastHardness !== h
    ) {
      const weights = new Float32Array(d * d)
      const r = d / 2
      const innerR = r * Math.min(0.92, h * 0.88)
      for (let py = 0; py < d; py++) {
        for (let px = 0; px < d; px++) {
          const dist = Math.hypot(px + 0.5 - r, py + 0.5 - r)
          if (dist >= r) {
            weights[py * d + px] = 0
          } else if (dist <= innerR) {
            weights[py * d + px] = 1
          } else {
            const t = (dist - innerR) / Math.max(0.001, r - innerR)
            // Smooth cubic falloff like Photoshop's soft round smudge tip
            weights[py * d + px] = (1 - t * t) * (1 - t * t)
          }
        }
      }
      this.smudgeWeights = weights
      this.smudgeCarry = new Float32Array(d * d * 4)
      this.smudgeDiameter = d
      this.smudgeLastHardness = h
    }
    return {
      d: this.smudgeDiameter,
      weights: this.smudgeWeights,
      carry: this.smudgeCarry,
    }
  }

  /** Flattens a layer's over-raster into the base raster (leaving animated wiggle strokes untouched) so Smudge works smoothly on all non-wiggle strokes. */
  flattenNonWiggleForSmudge(layerId: string): void {
    const overCanvas = this.overCanvases.get(layerId)
    if (!overCanvas) return
    const baseCtx = this.getContext(layerId)
    baseCtx.drawImage(overCanvas, 0, 0)
    const oCtx = overCanvas.getContext('2d')!
    oCtx.clearRect(0, 0, this.width, this.height)
  }

  /** Samples initial premultiplied RGBA pixels under the smudge tip at (x, y). */
  smudgeBegin(layerId: string, x: number, y: number, size: number, hardness = 0.35): void {
    const { d, carry } = this.ensureSmudgeKernel(size * 1.35, hardness)
    const ctx = this.getContext(layerId)
    const ox = Math.round(x - d / 2)
    const oy = Math.round(y - d / 2)
    const img = ctx.getImageData(ox, oy, d, d)
    const src = img.data
    for (let i = 0; i < d * d; i++) {
      const p = i * 4
      const a = src[p + 3] / 255
      carry[p] = src[p] * a
      carry[p + 1] = src[p + 1] * a
      carry[p + 2] = src[p + 2] * a
      carry[p + 3] = a
    }
  }

  /**
   * True Photoshop-style premultiplied-alpha pixel-pushing Smudge:
   * - Dragging from blank space into paint pushes/indents the edge inward
   * - Dragging from paint into blank space pulls & feathers a soft tail outward
   * - Dragging across two colors smoothly blends & mixes them with zero dark fringes
   */
  smudgeStep(
    layerId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    strength = 0.65,
    hardness = 0.35
  ): void {
    const { d, weights, carry } = this.ensureSmudgeKernel(size * 1.35, hardness)
    const ctx = this.getContext(layerId)
    const dist = Math.hypot(x1 - x0, y1 - y0)
    if (dist < 0.25) return

    const stepLen = Math.max(1, d * 0.14)
    const steps = Math.max(1, Math.min(48, Math.ceil(dist / stepLen)))
    const s = Math.max(0.05, Math.min(0.97, strength))
    const half = d / 2
    const cw = this.width
    const ch = this.height

    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      const cx = x0 + (x1 - x0) * t
      const cy = y0 + (y1 - y0) * t
      const ox = Math.round(cx - half)
      const oy = Math.round(cy - half)

      // Clamp read/write region to canvas bounds
      const sx = Math.max(0, ox)
      const sy = Math.max(0, oy)
      const ex = Math.min(cw, ox + d)
      const ey = Math.min(ch, oy + d)
      const rw = ex - sx
      const rh = ey - sy
      if (rw <= 0 || rh <= 0) continue

      const img = ctx.getImageData(sx, sy, rw, rh)
      const dst = img.data

      for (let ry = 0; ry < rh; ry++) {
        const ky = sy - oy + ry
        const kRow = ky * d
        const dRow = ry * rw
        for (let rx = 0; rx < rw; rx++) {
          const kx = sx - ox + rx
          const ki = kRow + kx
          const w = weights[ki]
          if (w <= 0.001) continue

          const kp = ki * 4
          const dp = (dRow + rx) * 4

          const da = dst[dp + 3] / 255
          const dpr = dst[dp] * da
          const dpg = dst[dp + 1] * da
          const dpb = dst[dp + 2] * da

          const cpr = carry[kp]
          const cpg = carry[kp + 1]
          const cpb = carry[kp + 2]
          const ca = carry[kp + 3]

          // Mix destination pixel toward carried pixel (true alpha + RGB push)
          const f = w * s
          const invF = 1 - f
          const na = da * invF + ca * f
          const npr = dpr * invF + cpr * f
          const npg = dpg * invF + cpg * f
          const npb = dpb * invF + cpb * f

          if (na > 0.002) {
            dst[dp] = Math.min(255, Math.max(0, Math.round(npr / na)))
            dst[dp + 1] = Math.min(255, Math.max(0, Math.round(npg / na)))
            dst[dp + 2] = Math.min(255, Math.max(0, Math.round(npb / na)))
            dst[dp + 3] = Math.min(255, Math.max(0, Math.round(na * 255)))
          } else {
            dst[dp] = 0
            dst[dp + 1] = 0
            dst[dp + 2] = 0
            dst[dp + 3] = 0
          }

          // Update carry buffer with the newly blended pixel so paint naturally dissipates
          carry[kp] = npr
          carry[kp + 1] = npg
          carry[kp + 2] = npb
          carry[kp + 3] = na
        }
      }

      ctx.putImageData(img, sx, sy)
    }
  }

  /** Initializes the wet smudgey Paint Brush carry buffer with a mix of the chosen paint color + underlying pixels. */
  paintBrushBegin(
    layerId: string,
    x: number,
    y: number,
    size: number,
    colorHex: string,
    opacity = 1
  ): void {
    const { d, weights, carry } = this.ensureSmudgeKernel(size * 1.25, 0.25)
    const ctx = this.getContext(layerId)
    const [cr, cg, cb] = hexToRgba(colorHex)
    const ox = Math.round(x - d / 2)
    const oy = Math.round(y - d / 2)
    const sx = Math.max(0, ox)
    const sy = Math.max(0, oy)
    const ex = Math.min(this.width, ox + d)
    const ey = Math.min(this.height, oy + d)
    const rw = ex - sx
    const rh = ey - sy
    if (rw <= 0 || rh <= 0) return

    const img = ctx.getImageData(sx, sy, rw, rh)
    const dst = img.data
    const paintA = Math.max(0.1, Math.min(1, opacity))
    const ppr = cr * paintA
    const ppg = cg * paintA
    const ppb = cb * paintA

    // Seed carry buffer with wet paint color blended slightly with existing canvas paint under tip
    for (let i = 0; i < d * d; i++) {
      const kp = i * 4
      carry[kp] = ppr
      carry[kp + 1] = ppg
      carry[kp + 2] = ppb
      carry[kp + 3] = paintA
    }

    for (let ry = 0; ry < rh; ry++) {
      const ky = sy - oy + ry
      const kRow = ky * d
      const dRow = ry * rw
      for (let rx = 0; rx < rw; rx++) {
        const kx = sx - ox + rx
        const ki = kRow + kx
        const w = weights[ki]
        if (w <= 0.001) continue
        const kp = ki * 4
        const dp = (dRow + rx) * 4

        const da = dst[dp + 3] / 255
        const dpr = dst[dp] * da
        const dpg = dst[dp + 1] * da
        const dpb = dst[dp + 2] * da

        // Deposit initial soft wet dab & mix carry with existing underlying paint
        const mix = w * 0.55 * paintA
        const inv = 1 - mix
        const na = da * inv + paintA * mix
        const npr = dpr * inv + ppr * mix
        const npg = dpg * inv + ppg * mix
        const npb = dpb * inv + ppb * mix

        if (na > 0.002) {
          dst[dp] = Math.min(255, Math.max(0, Math.round(npr / na)))
          dst[dp + 1] = Math.min(255, Math.max(0, Math.round(npg / na)))
          dst[dp + 2] = Math.min(255, Math.max(0, Math.round(npb / na)))
          dst[dp + 3] = Math.min(255, Math.max(0, Math.round(na * 255)))
        }
        // Carry picks up underlying paint (if any) mixed with brush color
        if (da > 0.02) {
          carry[kp] = ppr * 0.65 + dpr * 0.35
          carry[kp + 1] = ppg * 0.65 + dpg * 0.35
          carry[kp + 2] = ppb * 0.65 + dpb * 0.35
          carry[kp + 3] = Math.max(paintA * 0.65 + da * 0.35, 0.25)
        }
      }
    }
    ctx.putImageData(img, sx, sy)
  }

  /**
   * Wet smudgey Mixer Paint Brush step: lays down creamy wet paint while pushing & mixing
   * seamlessly with underlying colors on the layer (like Procreate Wet Mix / Photoshop Mixer Brush).
   */
  paintBrushStep(
    layerId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    size: number,
    colorHex: string,
    opacity = 1
  ): void {
    const { d, weights, carry } = this.ensureSmudgeKernel(size * 1.25, 0.25)
    const ctx = this.getContext(layerId)
    const dist = Math.hypot(x1 - x0, y1 - y0)
    if (dist < 0.25) return

    const [cr, cg, cb] = hexToRgba(colorHex)
    const paintA = Math.max(0.1, Math.min(1, opacity))
    const ppr = cr * paintA
    const ppg = cg * paintA
    const ppb = cb * paintA

    const stepLen = Math.max(1, d * 0.14)
    const steps = Math.max(1, Math.min(48, Math.ceil(dist / stepLen)))
    const half = d / 2
    const cw = this.width
    const ch = this.height

    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      const cx = x0 + (x1 - x0) * t
      const cy = y0 + (y1 - y0) * t
      const ox = Math.round(cx - half)
      const oy = Math.round(cy - half)

      const sx = Math.max(0, ox)
      const sy = Math.max(0, oy)
      const ex = Math.min(cw, ox + d)
      const ey = Math.min(ch, oy + d)
      const rw = ex - sx
      const rh = ey - sy
      if (rw <= 0 || rh <= 0) continue

      const img = ctx.getImageData(sx, sy, rw, rh)
      const dst = img.data

      for (let ry = 0; ry < rh; ry++) {
        const ky = sy - oy + ry
        const kRow = ky * d
        const dRow = ry * rw
        for (let rx = 0; rx < rw; rx++) {
          const kx = sx - ox + rx
          const ki = kRow + kx
          const w = weights[ki]
          if (w <= 0.001) continue

          const kp = ki * 4
          const dp = (dRow + rx) * 4

          const da = dst[dp + 3] / 255
          const dpr = dst[dp] * da
          const dpg = dst[dp + 1] * da
          const dpb = dst[dp + 2] * da

          // Slightly replenish carry with fresh paint color so the brush keeps painting while smudging
          const replenish = 0.14
          const cpr = carry[kp] * (1 - replenish) + ppr * replenish
          const cpg = carry[kp + 1] * (1 - replenish) + ppg * replenish
          const cpb = carry[kp + 2] * (1 - replenish) + ppb * replenish
          const ca = carry[kp + 3] * (1 - replenish) + paintA * replenish

          // Blend destination pixel toward wet carry pixel
          const f = w * 0.52
          const invF = 1 - f
          const na = da * invF + ca * f
          const npr = dpr * invF + cpr * f
          const npg = dpg * invF + cpg * f
          const npb = dpb * invF + cpb * f

          if (na > 0.002) {
            dst[dp] = Math.min(255, Math.max(0, Math.round(npr / na)))
            dst[dp + 1] = Math.min(255, Math.max(0, Math.round(npg / na)))
            dst[dp + 2] = Math.min(255, Math.max(0, Math.round(npb / na)))
            dst[dp + 3] = Math.min(255, Math.max(0, Math.round(na * 255)))
          }

          // Pick up the mixed wet color back into carry for creamy continuous smudging
          carry[kp] = cpr * 0.55 + npr * 0.45
          carry[kp + 1] = cpg * 0.55 + npg * 0.45
          carry[kp + 2] = cpb * 0.55 + npb * 0.45
          carry[kp + 3] = ca * 0.55 + na * 0.45
        }
      }

      ctx.putImageData(img, sx, sy)
    }
  }

  /**
   * Draws a single seamless, arc-length-tapered Pointed Tip Paint Brush stroke:
   * - Single tap (total length < 2px): organic painterly round dab
   * - Dragged stroke: smooth pointed entry -> lush acrylic belly -> long graceful pointed bristle tail
   */
  drawPointedPaintStroke(
    ctx: CanvasRenderingContext2D,
    rawPoints: Array<{ x: number; y: number }>,
    size: number,
    color: string,
    opacity = 1
  ): void {
    if (rawPoints.length === 0) return

    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = color
    ctx.strokeStyle = color

    // Compute total length
    let totalLen = 0
    for (let i = 1; i < rawPoints.length; i++) {
      totalLen += Math.hypot(rawPoints[i].x - rawPoints[i - 1].x, rawPoints[i].y - rawPoints[i - 1].y)
    }

    const brushW = Math.max(4, size * 1.1)

    // Single tap -> organic painterly round dot
    if (rawPoints.length === 1 || totalLen < 2) {
      const p0 = rawPoints[0]
      const r = Math.max(1.5, brushW * 0.44)
      const seed = Math.sin(p0.x * 12.9898 + p0.y * 78.233) * 43758.5453
      const baseRot = (seed - Math.floor(seed)) * Math.PI * 2
      const lobes = 22
      ctx.globalAlpha = 0.96 * opacity
      ctx.beginPath()
      for (let k = 0; k < lobes; k++) {
        const ang = baseRot + (k / lobes) * Math.PI * 2
        const n1 = Math.sin(k * 2.7 + seed * 3.1) * 0.08
        const n2 = Math.cos(k * 5.3 + seed * 7.7) * 0.06
        const rad = r * (0.94 + n1 + n2)
        const px = p0.x + Math.cos(ang) * rad
        const py = p0.y + Math.sin(ang) * rad
        if (k === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      const tufts = Math.max(10, Math.min(26, Math.round(r * 2.2)))
      for (let k = 0; k < tufts; k++) {
        const h1 = Math.sin(k * 19.19 + seed * 5.3) * 43758.5453
        const r1 = h1 - Math.floor(h1)
        const h2 = Math.sin(k * 47.73 + seed * 11.1) * 43758.5453
        const r2 = h2 - Math.floor(h2)
        const ang = baseRot + (k / tufts) * Math.PI * 2 + (r1 - 0.5) * 0.25
        const distR = r * (0.78 + r2 * 0.34)
        const tuftR = Math.max(0.6, r * (0.09 + r1 * 0.14))
        ctx.globalAlpha = (0.48 + r2 * 0.44) * opacity
        ctx.beginPath()
        ctx.arc(p0.x + Math.cos(ang) * distR, p0.y + Math.sin(ang) * distR, tuftR, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
      return
    }

    // 1) Smooth raw points with Chaikin / midpoint smoothing pass so curves are silky
    let pts = rawPoints
    if (pts.length >= 3) {
      const smoothed: Array<{ x: number; y: number }> = [pts[0]]
      for (let i = 1; i < pts.length - 1; i++) {
        smoothed.push({
          x: pts[i - 1].x * 0.2 + pts[i].x * 0.6 + pts[i + 1].x * 0.2,
          y: pts[i - 1].y * 0.2 + pts[i].y * 0.6 + pts[i + 1].y * 0.2,
        })
      }
      smoothed.push(pts[pts.length - 1])
      pts = smoothed
    }

    // 2) Resample uniformly along arc length (every ~2.5px) for smooth normals & crisp taper
    const sampled: Array<{ x: number; y: number; s: number }> = [{ x: pts[0].x, y: pts[0].y, s: 0 }]
    let accLen = 0
    const stepSize = Math.max(1.5, Math.min(3.5, totalLen / 40))
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const segLen = Math.hypot(b.x - a.x, b.y - a.y)
      if (segLen < 0.01) continue
      const subs = Math.max(1, Math.ceil(segLen / stepSize))
      for (let k = 1; k <= subs; k++) {
        const t = k / subs
        accLen += segLen / subs
        sampled.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          s: accLen,
        })
      }
    }
    const finalLen = Math.max(1, accLen)

    // 3) Compute smooth normals and tapered half-widths at every sample
    const nCount = sampled.length
    const normals: Array<{ nx: number; ny: number }> = new Array(nCount)
    const halfWidths: number[] = new Array(nCount)
    const maxHalfW = brushW * 0.48
    // Short strokes taper more gently; longer strokes get a classic calligraphic entry + long pointed tail
    const entryFrac = Math.min(0.22, Math.max(0.1, (brushW * 1.4) / finalLen))
    const exitFrac = Math.min(0.42, Math.max(0.24, (brushW * 3.2) / finalLen))

    for (let i = 0; i < nCount; i++) {
      const prev = sampled[Math.max(0, i - 1)]
      const next = sampled[Math.min(nCount - 1, i + 1)]
      const dx = next.x - prev.x
      const dy = next.y - prev.y
      const d = Math.hypot(dx, dy) || 1
      normals[i] = { nx: -dy / d, ny: dx / d }

      const u = sampled[i].s / finalLen
      let profile = 1
      if (u < entryFrac) {
        const t = u / entryFrac
        profile = 0.08 + 0.92 * Math.sin(t * Math.PI * 0.5)
      } else if (u > 1 - exitFrac) {
        const t = (1 - u) / exitFrac
        profile = Math.pow(Math.max(0, Math.sin(t * Math.PI * 0.5)), 1.15)
      }
      halfWidths[i] = Math.max(0.25, maxHalfW * profile)
    }

    // 4) Fill one seamless tapered ribbon core (zero blobs, zero bulges!)
    ctx.globalAlpha = 0.94 * opacity
    ctx.beginPath()
    for (let i = 0; i < nCount; i++) {
      const px = sampled[i].x + normals[i].nx * (halfWidths[i] * 0.86)
      const py = sampled[i].y + normals[i].ny * (halfWidths[i] * 0.86)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    for (let i = nCount - 1; i >= 0; i--) {
      const px = sampled[i].x - normals[i].nx * (halfWidths[i] * 0.86)
      const py = sampled[i].y - normals[i].ny * (halfWidths[i] * 0.86)
      ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()

    // 5) Overlay converging acrylic bristle hairs along the tapered ribbon
    const bristles = Math.max(12, Math.min(26, Math.round(brushW * 1.15)))
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let b = 0; b < bristles; b++) {
      const frac = bristles > 1 ? b / (bristles - 1) - 0.5 : 0
      const h1 = Math.sin(b * 12.9898 + 1.23) * 43758.5453
      const r1 = h1 - Math.floor(h1)
      const h2 = Math.sin(b * 78.233 + 4.56) * 43758.5453
      const r2 = h2 - Math.floor(h2)
      const isEdge = Math.abs(frac) > 0.36

      const hairW = Math.max(0.65, (brushW / bristles) * (isEdge ? 0.65 + r2 * 0.5 : 1.0 + r1 * 0.5))
      ctx.lineWidth = hairW
      ctx.globalAlpha = (isEdge ? 0.52 + r1 * 0.36 : 0.88) * opacity

      // Outer edge bristles start slightly later / end slightly earlier for natural organic dry-bristle feathering
      const startIdx = isEdge ? Math.min(nCount - 2, Math.floor(nCount * r2 * 0.08)) : 0
      const endIdx = isEdge ? Math.max(startIdx + 1, nCount - 1 - Math.floor(nCount * r1 * 0.1)) : nCount - 1

      ctx.beginPath()
      for (let i = startIdx; i <= endIdx; i++) {
        const off = (frac * 2 + (r1 - 0.5) * 0.08) * halfWidths[i]
        const px = sampled[i].x + normals[i].nx * off
        const py = sampled[i].y + normals[i].ny * off
        if (i === startIdx) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }

    ctx.restore()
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
    opacity = 1,
    sprayCap: SprayCap = 'fat',
    sprayStrength = 0.55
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

    if (pen === 'paintbrush') {
      // Bold flat-bristle acrylic paint brush: rich opaque flat core + crisp ragged bristle hairs & dry-brush entry/exit trails
      const dx = x1 - x0
      const dy = y1 - y0
      const dist = Math.hypot(dx, dy)
      const angle = dist > 0.01 ? Math.atan2(dy, dx) : 0
      const nx = -Math.sin(angle)
      const ny = Math.cos(angle)
      const tx = Math.cos(angle)
      const ty = Math.sin(angle)

      // Flat bristle brush width & crisp butt/square bristle tips
      const brushW = Math.max(4, size * 1.15)
      const bristles = Math.max(18, Math.min(44, Math.round(brushW * 1.4)))

      ctx.lineCap = 'butt'
      ctx.lineJoin = 'round'

      // 1) Rich solid flat acrylic core (85% of brush width so outer 15% is ragged bristle fringe)
      ctx.globalAlpha = 0.96 * opacity
      ctx.lineWidth = brushW * 0.84
      if (dist < 0.01) {
        // Organic painterly round brush dab (matching acrylic brush tap reference)
        const r = Math.max(1.5, brushW * 0.44)
        const seed = Math.sin(x0 * 12.9898 + y0 * 78.233) * 43758.5453
        const baseRot = (seed - Math.floor(seed)) * Math.PI * 2
        const lobes = 22

        // 1) Rich irregular organic paint core
        ctx.globalAlpha = 0.96 * opacity
        ctx.beginPath()
        for (let k = 0; k < lobes; k++) {
          const ang = baseRot + (k / lobes) * Math.PI * 2
          const n1 = Math.sin(k * 2.7 + seed * 3.1) * 0.08
          const n2 = Math.cos(k * 5.3 + seed * 7.7) * 0.06
          const rad = r * (0.94 + n1 + n2)
          const px = x0 + Math.cos(ang) * rad
          const py = y0 + Math.sin(ang) * rad
          if (k === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.fill()

        // 2) Textured bristle tufts & tiny organic edge flecks around the dab perimeter
        const tufts = Math.max(10, Math.min(26, Math.round(r * 2.2)))
        for (let k = 0; k < tufts; k++) {
          const h1 = Math.sin(k * 19.19 + seed * 5.3) * 43758.5453
          const r1 = h1 - Math.floor(h1)
          const h2 = Math.sin(k * 47.73 + seed * 11.1) * 43758.5453
          const r2 = h2 - Math.floor(h2)
          const ang = baseRot + (k / tufts) * Math.PI * 2 + (r1 - 0.5) * 0.25
          const distR = r * (0.78 + r2 * 0.34)
          const tuftR = Math.max(0.6, r * (0.09 + r1 * 0.14))
          ctx.globalAlpha = (0.48 + r2 * 0.44) * opacity
          ctx.beginPath()
          ctx.arc(x0 + Math.cos(ang) * distR, y0 + Math.sin(ang) * distR, tuftR, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
        return
      }

      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()

      // 2) Crisp individual hog-bristle strands extending slightly past start/end & carving ragged top/bottom edges
      for (let b = 0; b < bristles; b++) {
        const frac = bristles > 1 ? b / (bristles - 1) - 0.5 : 0
        const h1 = Math.sin(b * 12.9898 + 1.23) * 43758.5453
        const r1 = h1 - Math.floor(h1)
        const h2 = Math.sin(b * 78.233 + 4.56) * 43758.5453
        const r2 = h2 - Math.floor(h2)
        const h3 = Math.sin(b * 39.17 + Math.floor(x1 * 0.15) * 3.1) * 43758.5453
        const r3 = h3 - Math.floor(h3)

        const isEdge = Math.abs(frac) > 0.38
        // Edge hairs have organic dry-brush gaps like the reference orange acrylic stroke
        if (isEdge && r3 < 0.28) continue

        const off = (frac + (r1 - 0.5) * 0.06) * brushW
        const leadTail = brushW * (0.08 + r2 * 0.26)
        const endTail = brushW * (0.08 + r1 * 0.28)
        const hairW = Math.max(0.85, (brushW / bristles) * (isEdge ? 0.8 + r2 * 0.7 : 1.15 + r1 * 0.6))

        ctx.lineWidth = hairW
        ctx.globalAlpha = (isEdge ? 0.65 + r1 * 0.35 : 0.96) * opacity
        ctx.beginPath()
        ctx.moveTo(x0 + nx * off - tx * leadTail, y0 + ny * off - ty * leadTail)
        ctx.lineTo(x1 + nx * off + tx * endTail, y1 + ny * off + ty * endTail)
        ctx.stroke()
      }
      ctx.restore()
      return
    }

    if (pen === 'pushmarker') {
      // Push Marker: continuous deterministic bristle/felt tracks + soft glaze wash + dry-stroke feel
      const dx = x1 - x0
      const dy = y1 - y0
      const dist = Math.hypot(dx, dy)
      // Slower = fuller pressed brush; faster = lighter tapered sweep with airier bristle streaks
      const pressure = Math.max(0.55, Math.min(1.25, speedFactor))
      const dynamicWidth = Math.max(3, size * pressure)
      const dryFactor = Math.max(0, Math.min(1, (1.15 - pressure) * 1.4))
      const nx = dist > 0.01 ? -dy / dist : 0
      const ny = dist > 0.01 ? dx / dist : 1

      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // 1) Translucent painterly under-wash so overlapping brushstrokes glaze and build richness
      ctx.globalAlpha = (0.34 - dryFactor * 0.14) * opacity
      ctx.lineWidth = dynamicWidth * 0.92
      if (dist < 0.01) {
        ctx.beginPath()
        ctx.arc(x0, y0, dynamicWidth * 0.46, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }

      // 2) Continuous deterministic bristle hairs (no per-segment flicker — real carved paint ridges)
      const bristles = Math.max(9, Math.min(22, Math.round(dynamicWidth * 0.95)))
      const baseStrandW = Math.max(0.85, (dynamicWidth / bristles) * 1.35)
      for (let b = 0; b < bristles; b++) {
        // Deterministic pseudo-random per bristle index so hairs stay continuous along the whole stroke
        const h1 = Math.sin(b * 12.9898 + 1.23) * 43758.5453
        const h2 = Math.sin(b * 78.233 + 4.56) * 43758.5453
        const r1 = h1 - Math.floor(h1) // 0..1
        const r2 = h2 - Math.floor(h2) // 0..1

        // Skip outer bristles lightly on fast strokes for authentic dry-brush streaks
        if (dryFactor > 0.25 && r2 < dryFactor * 0.42) continue

        const frac = bristles > 1 ? b / (bristles - 1) - 0.5 : 0
        const jitter = (r1 - 0.5) * 0.12
        const offset = (frac + jitter) * dynamicWidth * 0.92
        const ox = nx * offset
        const oy = ny * offset

        const edgeBell = Math.max(0.15, 1 - Math.abs(frac) * 1.45)
        const strandW = baseStrandW * (0.65 + r2 * 0.75) * (0.7 + edgeBell * 0.35)
        ctx.lineWidth = strandW
        // Varied paint load across bristles creates textured oil/acrylic ridges
        ctx.globalAlpha = Math.min(0.92, (0.18 + edgeBell * 0.42 + r1 * 0.26) * (1 - dryFactor * 0.22)) * opacity

        if (dist < 0.01) {
          ctx.beginPath()
          ctx.arc(x0 + ox, y0 + oy, strandW * 0.5, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.moveTo(x0 + ox, y0 + oy)
          ctx.lineTo(x1 + ox, y1 + oy)
          ctx.stroke()
        }
      }
      ctx.restore()
      return
    }

    if (pen === 'spraycan') {
      const dx = x1 - x0
      const dy = y1 - y0
      const dist = Math.hypot(dx, dy)
      const [cr, cg, cb] = hexToRgba(color)
      const radius = Math.max(4, size * 0.95)
      const stepSpacing =
        sprayCap === 'chisel'
          ? Math.max(1.2, radius * 0.12)
          : sprayCap === 'drip'
            ? Math.max(1.5, radius * 0.16)
            : Math.max(2, radius * 0.22)
      const steps = Math.max(1, Math.min(40, Math.ceil(dist / stepSpacing)))
      // Slower movement = heavier paint buildup; scaled by user's Spray Strength (0.1..1)
      const strength = Math.max(0.1, Math.min(1, sprayStrength))
      const slowBoost = Math.max(0.45, Math.min(1.4, speedFactor)) * (0.28 + strength * 0.92)
      const countScale = 0.35 + strength * 0.85

      // Box-Muller Gaussian helper (centered around 0, sigma = 1)
      const randGauss = () => {
        const u1 = Math.max(1e-6, Math.random())
        const u2 = Math.random()
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      }

      for (let i = 0; i <= steps; i++) {
        const t = steps === 0 ? 0 : i / steps
        const cx = x0 + dx * t
        const cy = y0 + dy * t

        if (sprayCap === 'chisel') {
          // Angled flat calligraphy spray cap (-38 deg fan packed with fine aerosol grain)
          const fanAngle = -0.66 // ~-38 deg graffiti chisel angle
          const cosA = Math.cos(fanAngle)
          const sinA = Math.sin(fanAngle)
          const fanLen = radius * 1.15
          const fanThick = Math.max(1.5, radius * 0.18)

          // Soft misty fan ribbon core
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(fanAngle)
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, fanLen)
          grad.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(0.45, 0.15 * slowBoost * opacity).toFixed(3)})`)
          grad.addColorStop(0.7, `rgba(${cr},${cg},${cb},${Math.min(0.28, 0.085 * slowBoost * opacity).toFixed(3)})`)
          grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
          ctx.scale(1, fanThick / Math.max(1, fanLen))
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(0, 0, fanLen, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()

          // Fine aerosol grain along the chisel fan
          const dots = Math.max(10, Math.min(85, Math.round(radius * 1.65 * countScale)))
          ctx.fillStyle = color
          for (let d = 0; d < dots; d++) {
            const lx = (Math.random() * 2 - 1) * fanLen
            const ly = randGauss() * fanThick * 0.65
            const px = cx + lx * cosA - ly * sinA
            const py = cy + lx * sinA + ly * cosA
            const edgeFade = 1 - Math.abs(lx) / (fanLen * 1.1)
            const dotR = 0.45 + Math.random() * 0.9
            ctx.globalAlpha = Math.min(0.82, (0.12 + edgeFade * 0.42) * (0.45 + strength * 0.65) * opacity)
            ctx.fillRect(px - dotR * 0.5, py - dotR * 0.5, dotR, dotR)
          }
          continue
        }

        if (sprayCap === 'drip') {
          // High-pressure graffiti tag nozzle: crisp core + fuzzy overspray + slow/hold paint drips
          const coreR = radius * 0.55
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 1.45)
          grad.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(0.85, 0.36 * slowBoost * opacity).toFixed(3)})`)
          grad.addColorStop(0.55, `rgba(${cr},${cg},${cb},${Math.min(0.6, 0.2 * slowBoost * opacity).toFixed(3)})`)
          grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
          ctx.globalAlpha = 1
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(cx, cy, coreR * 1.45, 0, Math.PI * 2)
          ctx.fill()

          // Tight fuzzy edge droplets
          const dots = Math.max(10, Math.min(60, Math.round(radius * 1.2 * countScale)))
          ctx.fillStyle = color
          for (let d = 0; d < dots; d++) {
            const ang = Math.random() * Math.PI * 2
            const r = Math.abs(randGauss()) * coreR * 0.65
            const px = cx + Math.cos(ang) * r
            const py = cy + Math.sin(ang) * r
            const dotR = 0.45 + Math.random() * 1.05
            ctx.globalAlpha = (0.2 + Math.random() * 0.42) * (0.45 + strength * 0.65) * opacity
            ctx.beginPath()
            ctx.arc(px, py, dotR, 0, Math.PI * 2)
            ctx.fill()
          }

          // Subtle gravity paint drip when moving slowly or long-pressing in one spot
          if (speedFactor > 1.04 && Math.random() < 0.055 * (0.4 + strength * 0.85)) {
            const dripX = cx + (Math.random() - 0.5) * coreR * 0.9
            const dripLen = radius * (0.45 + Math.random() * 1.15)
            const dripW = Math.max(1, radius * (0.055 + Math.random() * 0.055))
            ctx.globalAlpha = (0.55 + Math.random() * 0.3) * opacity
            ctx.lineWidth = dripW
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(dripX, cy + coreR * 0.35)
            ctx.lineTo(dripX + (Math.random() - 0.5) * 1.2, cy + coreR * 0.35 + dripLen)
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(dripX, cy + coreR * 0.35 + dripLen, dripW * 0.72, 0, Math.PI * 2)
            ctx.fill()
          }
          continue
        }

        // Default 'fat' cap: gentle single-tap mist that builds smoothly into a dense core as you hold
        const mistGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.15)
        mistGrad.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(0.45, 0.14 * slowBoost * opacity).toFixed(3)})`)
        mistGrad.addColorStop(0.45, `rgba(${cr},${cg},${cb},${Math.min(0.28, 0.075 * slowBoost * opacity).toFixed(3)})`)
        mistGrad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
        ctx.globalAlpha = 1
        ctx.fillStyle = mistGrad
        ctx.beginPath()
        ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2)
        ctx.fill()

        // Fine aerosol droplets (Gaussian radial distribution)
        const dropletCount = Math.max(14, Math.min(110, Math.round(radius * 2.1 * countScale)))
        ctx.fillStyle = color
        for (let d = 0; d < dropletCount; d++) {
          const ang = Math.random() * Math.PI * 2
          const gaussR = Math.abs(randGauss()) * radius * 0.52
          if (gaussR > radius * 1.55) continue
          const px = cx + Math.cos(ang) * gaussR
          const py = cy + Math.sin(ang) * gaussR
          const normDist = gaussR / radius
          // Fine mist particles near core; occasional slightly chunkier splatter specks near edge
          const isSplatter = normDist > 0.65 && Math.random() < 0.065
          const dotR = isSplatter
            ? 0.85 + Math.random() * Math.min(2.2, radius * 0.085)
            : 0.45 + Math.random() * 0.9
          const alpha = isSplatter
            ? (0.42 + Math.random() * 0.38) * (0.45 + strength * 0.65) * opacity
            : Math.max(0.06, (0.62 - normDist * 0.38) * (0.4 + Math.random() * 0.55)) * (0.45 + strength * 0.65) * opacity
          ctx.globalAlpha = alpha
          if (dotR < 1.05) {
            ctx.fillRect(px - dotR * 0.5, py - dotR * 0.5, dotR, dotR)
          } else {
            ctx.beginPath()
            ctx.arc(px, py, dotR, 0, Math.PI * 2)
            ctx.fill()
          }
        }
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

  sampleColor(
    layers: LayerMeta[],
    x: number,
    y: number,
    backgroundColor: string | null = null
  ): string | null {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return null
    this.tempCtx.clearRect(0, 0, this.width, this.height)
    if (backgroundColor) {
      this.tempCtx.fillStyle = backgroundColor
      this.tempCtx.fillRect(0, 0, this.width, this.height)
    }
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
