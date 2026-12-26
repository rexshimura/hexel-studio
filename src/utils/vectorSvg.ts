import {
  PAPER_PRESETS,
  type PaperStyle,
  type VectorPoint,
  type VectorShape,
} from '@/types'

export interface VectorBounds {
  x: number
  y: number
  w: number
  h: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Converts raw pointer points into a smooth quadratic Bézier SVG path string. */
export function pointsToSmoothPathD(points: VectorPoint[], closed = false): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const p = points[0]
    return `M ${r2(p.x)} ${r2(p.y)} L ${r2(p.x + 0.01)} ${r2(p.y)}`
  }
  if (points.length === 2) {
    const [a, b] = points
    return `M ${r2(a.x)} ${r2(a.y)} L ${r2(b.x)} ${r2(b.y)}${closed ? ' Z' : ''}`
  }

  if (closed) {
    const n = points.length
    const startMidX = (points[n - 1].x + points[0].x) / 2
    const startMidY = (points[n - 1].y + points[0].y) / 2
    let d = `M ${r2(startMidX)} ${r2(startMidY)}`
    for (let i = 0; i < n; i++) {
      const curr = points[i]
      const next = points[(i + 1) % n]
      const midX = (curr.x + next.x) / 2
      const midY = (curr.y + next.y) / 2
      d += ` Q ${r2(curr.x)} ${r2(curr.y)} ${r2(midX)} ${r2(midY)}`
    }
    return `${d} Z`
  }

  let d = `M ${r2(points[0].x)} ${r2(points[0].y)}`
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i]
    const next = points[i + 1]
    const midX = (curr.x + next.x) / 2
    const midY = (curr.y + next.y) / 2
    d += ` Q ${r2(curr.x)} ${r2(curr.y)} ${r2(midX)} ${r2(midY)}`
  }
  const last = points[points.length - 1]
  d += ` L ${r2(last.x)} ${r2(last.y)}`
  return d
}

/** Finds the best segment index to insert a new point along a path. */
export function findNearestSegmentIndex(
  points: VectorPoint[],
  x: number,
  y: number,
  closed = false,
  maxDist = 14
): number | null {
  if (points.length < 2) return null
  const count = closed ? points.length : points.length - 1
  let bestIdx: number | null = null
  let bestDist = maxDist
  for (let i = 0; i < count; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const d = distToSegment(x, y, a.x, a.y, b.x, b.y)
    if (d < bestDist) {
      bestDist = d
      bestIdx = i + 1
    }
  }
  return bestIdx
}

/** Downsamples points while drawing so SVG paths stay compact and smooth. */
export function simplifyPoints(points: VectorPoint[], minDist = 2.2): VectorPoint[] {
  if (points.length <= 2) return points
  const out: VectorPoint[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const prev = out[out.length - 1]
    const p = points[i]
    if (Math.hypot(p.x - prev.x, p.y - prev.y) >= minDist) {
      out.push(p)
    }
  }
  out.push(points[points.length - 1])
  return out
}

export function getShapeBounds(shape: VectorShape): VectorBounds {
  switch (shape.kind) {
    case 'line': {
      const minX = Math.min(shape.x1, shape.x2)
      const minY = Math.min(shape.y1, shape.y2)
      return {
        x: minX,
        y: minY,
        w: Math.max(1, Math.abs(shape.x2 - shape.x1)),
        h: Math.max(1, Math.abs(shape.y2 - shape.y1)),
      }
    }
    case 'rect':
      return {
        x: shape.x,
        y: shape.y,
        w: Math.max(1, shape.w),
        h: Math.max(1, shape.h),
      }
    case 'ellipse':
      return {
        x: shape.cx - shape.rx,
        y: shape.cy - shape.ry,
        w: Math.max(1, shape.rx * 2),
        h: Math.max(1, shape.ry * 2),
      }
    case 'path': {
      const allPts = shape.subPaths
        ? shape.subPaths.flatMap((sp) => sp.points)
        : shape.points
      if (allPts.length === 0) return { x: 0, y: 0, w: 1, h: 1 }
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const p of allPts) {
        if (p.x < minX) minX = p.x
        if (p.y < minY) minY = p.y
        if (p.x > maxX) maxX = p.x
        if (p.y > maxY) maxY = p.y
      }
      return {
        x: minX,
        y: minY,
        w: Math.max(1, maxX - minX),
        h: Math.max(1, maxY - minY),
      }
    }
  }
}

export function moveVectorShape(shape: VectorShape, dx: number, dy: number): VectorShape {
  switch (shape.kind) {
    case 'line':
      return {
        ...shape,
        x1: r2(shape.x1 + dx),
        y1: r2(shape.y1 + dy),
        x2: r2(shape.x2 + dx),
        y2: r2(shape.y2 + dy),
      }
    case 'rect':
      return {
        ...shape,
        x: r2(shape.x + dx),
        y: r2(shape.y + dy),
      }
    case 'ellipse':
      return {
        ...shape,
        cx: r2(shape.cx + dx),
        cy: r2(shape.cy + dy),
      }
    case 'path': {
      if (shape.subPaths && shape.subPaths.length > 0) {
        const subPaths = shape.subPaths.map((sp) => {
          const pts = sp.points.map((p) => ({ x: r2(p.x + dx), y: r2(p.y + dy) }))
          return { ...sp, points: pts, d: pointsToSmoothPathD(pts, sp.closed) }
        })
        return {
          ...shape,
          subPaths,
          points: subPaths.flatMap((sp) => sp.points),
          d: subPaths.map((sp) => sp.d).join(' '),
        }
      }
      const points = shape.points.map((p) => ({ x: r2(p.x + dx), y: r2(p.y + dy) }))
      return {
        ...shape,
        points,
        d: pointsToSmoothPathD(points, shape.closed),
      }
    }
  }
}

/** Scales a vector shape from `origBounds` to `nextBounds`. */
export function resizeVectorShape(
  shape: VectorShape,
  origBounds: VectorBounds,
  nextBounds: VectorBounds
): VectorShape {
  const sx = origBounds.w > 0 ? nextBounds.w / origBounds.w : 1
  const sy = origBounds.h > 0 ? nextBounds.h / origBounds.h : 1
  const mapX = (x: number) => r2(nextBounds.x + (x - origBounds.x) * sx)
  const mapY = (y: number) => r2(nextBounds.y + (y - origBounds.y) * sy)

  switch (shape.kind) {
    case 'line':
      return {
        ...shape,
        x1: mapX(shape.x1),
        y1: mapY(shape.y1),
        x2: mapX(shape.x2),
        y2: mapY(shape.y2),
      }
    case 'rect':
      return {
        ...shape,
        x: r2(nextBounds.x),
        y: r2(nextBounds.y),
        w: r2(Math.max(2, nextBounds.w)),
        h: r2(Math.max(2, nextBounds.h)),
      }
    case 'ellipse':
      return {
        ...shape,
        cx: r2(nextBounds.x + nextBounds.w / 2),
        cy: r2(nextBounds.y + nextBounds.h / 2),
        rx: r2(Math.max(1, nextBounds.w / 2)),
        ry: r2(Math.max(1, nextBounds.h / 2)),
      }
    case 'path': {
      if (shape.subPaths && shape.subPaths.length > 0) {
        const subPaths = shape.subPaths.map((sp) => {
          const pts = sp.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) }))
          return { ...sp, points: pts, d: pointsToSmoothPathD(pts, sp.closed) }
        })
        return {
          ...shape,
          subPaths,
          points: subPaths.flatMap((sp) => sp.points),
          d: subPaths.map((sp) => sp.d).join(' '),
        }
      }
      const points = shape.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) }))
      return {
        ...shape,
        points,
        d: pointsToSmoothPathD(points, shape.closed),
      }
    }
  }
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Returns true if point (x, y) hits the given shape within tolerance. */
export function hitTestVectorShape(shape: VectorShape, x: number, y: number, tol = 8): boolean {
  const pad = Math.max(tol, shape.strokeWidth / 2 + 4)
  if (shape.kind === 'rect') {
    const inside = x >= shape.x && x <= shape.x + shape.w && y >= shape.y && y <= shape.y + shape.h
    if (shape.fill !== 'none' && inside) return true
    const onLeft = Math.abs(x - shape.x) <= pad && y >= shape.y - pad && y <= shape.y + shape.h + pad
    const onRight = Math.abs(x - (shape.x + shape.w)) <= pad && y >= shape.y - pad && y <= shape.y + shape.h + pad
    const onTop = Math.abs(y - shape.y) <= pad && x >= shape.x - pad && x <= shape.x + shape.w + pad
    const onBottom = Math.abs(y - (shape.y + shape.h)) <= pad && x >= shape.x - pad && x <= shape.x + shape.w + pad
    return onLeft || onRight || onTop || onBottom
  }
  if (shape.kind === 'ellipse') {
    const rx = Math.max(1, shape.rx)
    const ry = Math.max(1, shape.ry)
    const norm = ((x - shape.cx) * (x - shape.cx)) / (rx * rx) + ((y - shape.cy) * (y - shape.cy)) / (ry * ry)
    if (shape.fill !== 'none' && norm <= 1) return true
    const rxOuter = rx + pad
    const ryOuter = ry + pad
    const rxInner = Math.max(0.5, rx - pad)
    const ryInner = Math.max(0.5, ry - pad)
    const normOuter = ((x - shape.cx) ** 2) / (rxOuter ** 2) + ((y - shape.cy) ** 2) / (ryOuter ** 2)
    const normInner = ((x - shape.cx) ** 2) / (rxInner ** 2) + ((y - shape.cy) ** 2) / (ryInner ** 2)
    return normOuter <= 1 && normInner >= 1
  }
  if (shape.kind === 'line') {
    return distToSegment(x, y, shape.x1, shape.y1, shape.x2, shape.y2) <= pad
  }
  if (shape.kind === 'path') {
    const pts = shape.points
    if (pts.length === 0) return false
    if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y) <= pad
    for (let i = 0; i < pts.length - 1; i++) {
      if (distToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= pad) {
        return true
      }
    }
    if (shape.fill !== 'none') {
      const b = getShapeBounds(shape)
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
    }
    return false
  }
  return false
}

function escAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function shapeToSvgMarkup(shape: VectorShape): string {
  const common = `stroke="${escAttr(shape.stroke)}" stroke-width="${r2(shape.strokeWidth)}" fill="${escAttr(shape.fill)}" opacity="${r2(shape.opacity)}" stroke-linecap="round" stroke-linejoin="round"`
  switch (shape.kind) {
    case 'path':
      if (shape.subPaths && shape.subPaths.length > 0) {
        const inner = shape.subPaths
          .map((sp) => {
            const spStroke = sp.stroke ?? shape.stroke
            const spSw = sp.strokeWidth ?? shape.strokeWidth
            const spFill = sp.fill ?? shape.fill
            const spOp = sp.opacity ?? 1
            return `    <path d="${escAttr(sp.d)}" stroke="${escAttr(spStroke)}" stroke-width="${r2(spSw)}" fill="${escAttr(spFill)}" opacity="${r2(spOp)}" stroke-linecap="round" stroke-linejoin="round" />`
          })
          .join('\n')
        return `  <g opacity="${r2(shape.opacity)}">\n${inner}\n  </g>`
      }
      return `  <path d="${escAttr(shape.d)}" ${common} />`
    case 'line':
      return `  <line x1="${r2(shape.x1)}" y1="${r2(shape.y1)}" x2="${r2(shape.x2)}" y2="${r2(shape.y2)}" ${common} />`
    case 'rect':
      return `  <rect x="${r2(shape.x)}" y="${r2(shape.y)}" width="${r2(shape.w)}" height="${r2(shape.h)}"${shape.rx ? ` rx="${r2(shape.rx)}"` : ''} ${common} />`
    case 'ellipse':
      return `  <ellipse cx="${r2(shape.cx)}" cy="${r2(shape.cy)}" rx="${r2(shape.rx)}" ry="${r2(shape.ry)}" ${common} />`
  }
}

/** Returns t in [0,1] where segment (a->b) intersects segment (c->d), if any. */
function intersectSegmentsT(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number
): number | null {
  const rx = bx - ax
  const ry = by - ay
  const sx = dx - cx
  const sy = dy - cy
  const denom = rx * sy - ry * sx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((cx - ax) * sy - (cy - ay) * sx) / denom
  const u = ((cx - ax) * ry - (cy - ay) * rx) / denom
  if (t >= -0.001 && t <= 1.001 && u >= -0.001 && u <= 1.001) {
    return Math.max(0, Math.min(1, t))
  }
  return null
}

/**
 * Samples the exact rendered quadratic Bézier curve generated by `pointsToSmoothPathD`
 * into a dense polyline so intersection math matches what the user actually sees.
 */
function sampleSmoothCurvePoints(points: VectorPoint[], closed = false, stepsPerCurve = 6): VectorPoint[] {
  if (points.length <= 2) return points
  const out: VectorPoint[] = []
  const evalQ = (p0: VectorPoint, p1: VectorPoint, p2: VectorPoint, t: number): VectorPoint => {
    const mt = 1 - t
    return {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    }
  }

  if (closed) {
    const n = points.length
    let prevMid: VectorPoint = {
      x: (points[n - 1].x + points[0].x) / 2,
      y: (points[n - 1].y + points[0].y) / 2,
    }
    out.push(prevMid)
    for (let i = 0; i < n; i++) {
      const curr = points[i]
      const next = points[(i + 1) % n]
      const mid: VectorPoint = { x: (curr.x + next.x) / 2, y: (curr.y + next.y) / 2 }
      for (let s = 1; s <= stepsPerCurve; s++) {
        out.push(evalQ(prevMid, curr, mid, s / stepsPerCurve))
      }
      prevMid = mid
    }
    return out
  }

  let prev: VectorPoint = points[0]
  out.push(prev)
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i]
    const next = points[i + 1]
    const mid: VectorPoint = { x: (curr.x + next.x) / 2, y: (curr.y + next.y) / 2 }
    for (let s = 1; s <= stepsPerCurve; s++) {
      out.push(evalQ(prev, curr, mid, s / stepsPerCurve))
    }
    prev = mid
  }
  out.push(points[points.length - 1])
  return out
}

/** Returns all t in (0,1) where segment (ax,ay)->(bx,by) intersects an ellipse. */
function intersectLineEllipseT(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, rx: number, ry: number
): number[] {
  const dx = bx - ax
  const dy = by - ay
  const ox = ax - cx
  const oy = ay - cy
  const rrx = Math.max(0.5, rx)
  const rry = Math.max(0.5, ry)
  const A = (dx * dx) / (rrx * rrx) + (dy * dy) / (rry * rry)
  if (A < 1e-9) return []
  const B = 2 * ((ox * dx) / (rrx * rrx) + (oy * dy) / (rry * rry))
  const C = (ox * ox) / (rrx * rrx) + (oy * oy) / (rry * rry) - 1
  const disc = B * B - 4 * A * C
  if (disc < 0) return []
  const sqrtD = Math.sqrt(disc)
  const out: number[] = []
  for (const t of [(-B - sqrtD) / (2 * A), (-B + sqrtD) / (2 * A)]) {
    if (t > 0.002 && t < 0.998) out.push(t)
  }
  return out
}

export interface LineSegmentHit {
  segment: { x1: number; y1: number; x2: number; y2: number }
  remainders: Array<{ x1: number; y1: number; x2: number; y2: number }>
}

/**
 * Splits a line at all intersections with other shapes and returns the exact sub-segment
 * under (px, py) along with the remaining segments after deleting it.
 */
export function getLineSegmentEraseTarget(
  line: Extract<VectorShape, { kind: 'line' }>,
  allShapes: VectorShape[],
  px: number,
  py: number
): LineSegmentHit | null {
  const { x1, y1, x2, y2 } = line
  const ts: number[] = [0, 1]

  for (const other of allShapes) {
    if (other.id === line.id || other.frameId !== line.frameId) continue
    if (other.kind === 'line') {
      const t = intersectSegmentsT(x1, y1, x2, y2, other.x1, other.y1, other.x2, other.y2)
      if (t !== null) ts.push(t)
    } else if (other.kind === 'rect') {
      const edges = [
        [other.x, other.y, other.x + other.w, other.y],
        [other.x + other.w, other.y, other.x + other.w, other.y + other.h],
        [other.x + other.w, other.y + other.h, other.x, other.y + other.h],
        [other.x, other.y + other.h, other.x, other.y],
      ]
      for (const [cx, cy, dx, dy] of edges) {
        const t = intersectSegmentsT(x1, y1, x2, y2, cx, cy, dx, dy)
        if (t !== null) ts.push(t)
      }
    } else if (other.kind === 'ellipse') {
      ts.push(...intersectLineEllipseT(x1, y1, x2, y2, other.cx, other.cy, other.rx, other.ry))
    } else if (other.kind === 'path' && other.points.length >= 2) {
      const count = other.closed ? other.points.length : other.points.length - 1
      for (let i = 0; i < count; i++) {
        const a = other.points[i]
        const b = other.points[(i + 1) % other.points.length]
        const t = intersectSegmentsT(x1, y1, x2, y2, a.x, a.y, b.x, b.y)
        if (t !== null) ts.push(t)
      }
    }
  }

  ts.sort((a, b) => a - b)
  const uniq: number[] = [ts[0]]
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - uniq[uniq.length - 1] > 0.004) uniq.push(ts[i])
  }
  if (uniq.length <= 2) return null

  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1) return null
  const ptT = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))

  let hitIdx = 0
  for (let i = 0; i < uniq.length - 1; i++) {
    if (ptT >= uniq[i] && ptT <= uniq[i + 1]) {
      hitIdx = i
      break
    }
  }

  const makeSeg = (t0: number, t1: number) => ({
    x1: r2(x1 + dx * t0),
    y1: r2(y1 + dy * t0),
    x2: r2(x1 + dx * t1),
    y2: r2(y1 + dy * t1),
  })

  const segment = makeSeg(uniq[hitIdx], uniq[hitIdx + 1])
  const remainders: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
  if (hitIdx > 0) remainders.push(makeSeg(0, uniq[hitIdx]))
  if (hitIdx < uniq.length - 2) remainders.push(makeSeg(uniq[hitIdx + 1], 1))

  return { segment, remainders }
}

/** Converts any VectorShape into one or more editable sub-paths while preserving its colors/style. */
export function shapeToSubPaths(
  shape: VectorShape
): Array<{
  d: string
  points: VectorPoint[]
  closed?: boolean
  stroke?: string
  strokeWidth?: number
  fill?: string
  opacity?: number
}> {
  const style = {
    stroke: shape.stroke,
    strokeWidth: shape.strokeWidth,
    fill: shape.fill,
    opacity: shape.opacity,
  }
  if (shape.kind === 'path') {
    if (shape.subPaths && shape.subPaths.length > 0) {
      return shape.subPaths.map((sp) => ({
        ...sp,
        stroke: sp.stroke ?? shape.stroke,
        strokeWidth: sp.strokeWidth ?? shape.strokeWidth,
        fill: sp.fill ?? shape.fill,
        opacity: (sp.opacity ?? 1) * shape.opacity,
      }))
    }
    return [{ d: shape.d, points: shape.points, closed: shape.closed, ...style }]
  }
  if (shape.kind === 'line') {
    const pts = [
      { x: r2(shape.x1), y: r2(shape.y1) },
      { x: r2(shape.x2), y: r2(shape.y2) },
    ]
    return [{ d: pointsToSmoothPathD(pts, false), points: pts, closed: false, ...style }]
  }
  if (shape.kind === 'rect') {
    const pts = [
      { x: r2(shape.x), y: r2(shape.y) },
      { x: r2(shape.x + shape.w), y: r2(shape.y) },
      { x: r2(shape.x + shape.w), y: r2(shape.y + shape.h) },
      { x: r2(shape.x), y: r2(shape.y + shape.h) },
    ]
    const d = `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[2].x} ${pts[2].y} L ${pts[3].x} ${pts[3].y} Z`
    return [{ d, points: pts, closed: true, ...style }]
  }
  // Sample ellipse into 24 smooth points so merged logos scale/move seamlessly
  const pts: VectorPoint[] = []
  const steps = 24
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    pts.push({
      x: r2(shape.cx + Math.cos(a) * shape.rx),
      y: r2(shape.cy + Math.sin(a) * shape.ry),
    })
  }
  return [{ d: pointsToSmoothPathD(pts, true), points: pts, closed: true, ...style }]
}

/** Merges 2+ vector shapes into one single layer while retaining each sub-shape's own colors. */
export function mergeVectorShapes(
  shapesToMerge: VectorShape[],
  frameId: string,
  layerId: string
): VectorShape {
  const top = shapesToMerge[shapesToMerge.length - 1]
  const subPaths = shapesToMerge.flatMap(shapeToSubPaths)
  return {
    id: `vec_merged_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'path',
    frameId,
    layerId,
    stroke: top.stroke,
    strokeWidth: top.strokeWidth,
    fill: top.fill,
    opacity: 1,
    subPaths,
    points: subPaths.flatMap((sp) => sp.points),
    d: subPaths.map((sp) => sp.d).join(' '),
  }
}

export interface PolylineSegment {
  points: VectorPoint[]
}

/** Collects every open/closed polyline segment from a shape for intersection math. */
function collectAllPolylines(
  shapes: VectorShape[]
): Array<{ shapeId: string; subIdx: number; pts: VectorPoint[]; closed: boolean }> {
  const out: Array<{ shapeId: string; subIdx: number; pts: VectorPoint[]; closed: boolean }> = []
  for (const s of shapes) {
    if (s.kind === 'line') {
      out.push({ shapeId: s.id, subIdx: -1, pts: [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }], closed: false })
    } else if (s.kind === 'rect') {
      out.push({
        shapeId: s.id,
        subIdx: -1,
        pts: [
          { x: s.x, y: s.y },
          { x: s.x + s.w, y: s.y },
          { x: s.x + s.w, y: s.y + s.h },
          { x: s.x, y: s.y + s.h },
        ],
        closed: true,
      })
    } else if (s.kind === 'ellipse') {
      const pts: VectorPoint[] = []
      const steps = 32
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2
        pts.push({ x: s.cx + Math.cos(a) * s.rx, y: s.cy + Math.sin(a) * s.ry })
      }
      out.push({ shapeId: s.id, subIdx: -1, pts, closed: true })
    } else if (s.kind === 'path') {
      if (s.subPaths && s.subPaths.length > 0) {
        s.subPaths.forEach((sp, idx) => {
          if (sp.points.length >= 2) {
            const sampled = sampleSmoothCurvePoints(sp.points, Boolean(sp.closed))
            out.push({ shapeId: s.id, subIdx: idx, pts: sampled, closed: Boolean(sp.closed) })
          }
        })
      } else if (s.points.length >= 2) {
        const sampled = sampleSmoothCurvePoints(s.points, Boolean(s.closed))
        out.push({ shapeId: s.id, subIdx: -1, pts: sampled, closed: Boolean(s.closed) })
      }
    }
  }
  return out
}

export interface PolylineTrimResult {
  /** The highlighted piece that will be removed. */
  removedPts: VectorPoint[]
  /** The remaining piece(s) after removing the hovered section. */
  remainders: VectorPoint[][]
  /** Which sub-path inside a merged path was hit (-1 for standalone shapes). */
  subIdx: number
}

/**
 * Finds the exact polyline section under (px, py) between intersections with other
 * paths/lines/shapes (including other sub-paths in the same merged layer & self-intersections).
 */
export function getPolylineTrimTarget(
  shape: VectorShape,
  allShapes: VectorShape[],
  px: number,
  py: number,
  tol = 12
): PolylineTrimResult | null {
  const allPolys = collectAllPolylines(allShapes)
  const targetPolys = allPolys.filter((p) => p.shapeId === shape.id)
  if (targetPolys.length === 0) return null

  // Find closest target sub-polyline & segment under cursor
  let chosen = targetPolys[0]
  let bestDist = Infinity
  let bestEdgeIdx = 0
  let bestEdgeT = 0

  for (const tp of targetPolys) {
    const count = tp.closed ? tp.pts.length : tp.pts.length - 1
    for (let i = 0; i < count; i++) {
      const a = tp.pts[i]
      const b = tp.pts[(i + 1) % tp.pts.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const lenSq = dx * dx + dy * dy
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq)) : 0
      const d = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
      if (d < bestDist) {
        bestDist = d
        chosen = tp
        bestEdgeIdx = i
        bestEdgeT = t
      }
    }
  }
  if (bestDist > tol) return null

  // Build cumulative arc-length along chosen polyline
  const pts = chosen.closed ? [...chosen.pts, chosen.pts[0]] : chosen.pts
  const cumLen: number[] = [0]
  for (let i = 0; i < pts.length - 1; i++) {
    cumLen.push(cumLen[i] + Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y))
  }
  const totalLen = cumLen[cumLen.length - 1]
  if (totalLen < 2) return null

  const cursorDist = cumLen[bestEdgeIdx] + (cumLen[bestEdgeIdx + 1] - cumLen[bestEdgeIdx]) * bestEdgeT

  // Find all intersection arc-length positions against all other polylines (and non-adjacent self edges)
  const cuts: number[] = [0, totalLen]
  const others = allPolys.filter((p) => !(p.shapeId === chosen.shapeId && p.subIdx === chosen.subIdx))

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const segLen = cumLen[i + 1] - cumLen[i]
    if (segLen < 0.01) continue

    // Check intersections with other shapes / sub-paths
    for (const op of others) {
      const oCount = op.closed ? op.pts.length : op.pts.length - 1
      for (let j = 0; j < oCount; j++) {
        const c = op.pts[j]
        const d = op.pts[(j + 1) % op.pts.length]
        const t = intersectSegmentsT(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)
        if (t !== null) {
          cuts.push(cumLen[i] + segLen * t)
        }
      }
    }

    // Check non-adjacent self intersections
    for (let j = i + 2; j < pts.length - 1; j++) {
      if (chosen.closed && i === 0 && j === pts.length - 2) continue
      const c = pts[j]
      const d = pts[j + 1]
      const t = intersectSegmentsT(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)
      if (t !== null) {
        cuts.push(cumLen[i] + segLen * t)
      }
    }
  }

  cuts.sort((a, b) => a - b)
  const uniq: number[] = [cuts[0]]
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - uniq[uniq.length - 1] > 1.5) uniq.push(cuts[i])
  }
  if (uniq.length <= 2) return null

  let cutIdx = 0
  for (let i = 0; i < uniq.length - 1; i++) {
    if (cursorDist >= uniq[i] && cursorDist <= uniq[i + 1]) {
      cutIdx = i
      break
    }
  }

  const sliceByArc = (s0: number, s1: number): VectorPoint[] => {
    const out: VectorPoint[] = []
    const sampleAt = (s: number): VectorPoint => {
      for (let i = 0; i < pts.length - 1; i++) {
        if (s <= cumLen[i + 1] + 1e-6) {
          const segL = Math.max(1e-6, cumLen[i + 1] - cumLen[i])
          const t = Math.max(0, Math.min(1, (s - cumLen[i]) / segL))
          return { x: r2(pts[i].x + (pts[i + 1].x - pts[i].x) * t), y: r2(pts[i].y + (pts[i + 1].y - pts[i].y) * t) }
        }
      }
      return { ...pts[pts.length - 1] }
    }
    out.push(sampleAt(s0))
    for (let i = 1; i < pts.length - 1; i++) {
      if (cumLen[i] > s0 + 0.5 && cumLen[i] < s1 - 0.5) out.push({ x: r2(pts[i].x), y: r2(pts[i].y) })
    }
    out.push(sampleAt(s1))
    return out
  }

  const removedPts = sliceByArc(uniq[cutIdx], uniq[cutIdx + 1])
  const remainders: VectorPoint[][] = []
  if (cutIdx > 0) {
    const left = sliceByArc(0, uniq[cutIdx])
    if (left.length >= 2) remainders.push(left)
  }
  if (cutIdx < uniq.length - 2) {
    const right = sliceByArc(uniq[cutIdx + 1], totalLen)
    if (right.length >= 2) remainders.push(right)
  }

  return { removedPts, remainders, subIdx: chosen.subIdx }
}

/** Finds which sub-path index inside a merged VectorPathShape is closest to (px, py). */
export function findHoveredSubPathIndex(
  shape: Extract<VectorShape, { kind: 'path' }>,
  px: number,
  py: number,
  tol = 14
): number | null {
  if (!shape.subPaths || shape.subPaths.length === 0) return null
  let bestIdx: number | null = null
  let bestDist = tol
  shape.subPaths.forEach((sp, idx) => {
    const pts = sp.points
    const count = sp.closed ? pts.length : pts.length - 1
    for (let i = 0; i < count; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const d = distToSegment(px, py, a.x, a.y, b.x, b.y)
      if (d < bestDist) {
        bestDist = d
        bestIdx = idx
      }
    }
  })
  return bestIdx
}

/** Builds a clean, standalone, infinitely scalable SVG document string. */
export function buildVectorSvgString(
  shapes: VectorShape[],
  width: number,
  height: number,
  options?: { backgroundColor?: string | null; frameId?: string; includeGuides?: boolean }
): string {
  const filtered = shapes.filter((s) => {
    if (options?.frameId && s.frameId !== options.frameId) return false
    if (!options?.includeGuides && s.guide) return false
    return true
  })
  const bg = options?.backgroundColor
    ? `  <rect width="${width}" height="${height}" fill="${escAttr(options.backgroundColor)}" />\n`
    : ''
  const body = filtered.map(shapeToSvgMarkup).join('\n')
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `${bg}${body}`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Traces the enclosed region at (startX, startY) formed by overlapping vector shapes
 * (including guide marks) and returns a clean closed polygon of VectorPoints.
 */
export function traceRegionFillPoints(
  shapes: VectorShape[],
  width: number,
  height: number,
  startX: number,
  startY: number
): VectorPoint[] | null {
  if (typeof document === 'undefined' || shapes.length === 0) return null

  const maxDim = 512
  const scale = Math.min(1, maxDim / Math.max(width, height))
  const cw = Math.max(16, Math.round(width * scale))
  const ch = Math.max(16, Math.round(height * scale))
  const sx = Math.floor(startX * scale)
  const sy = Math.floor(startY * scale)
  if (sx < 0 || sy < 0 || sx >= cw || sy >= ch) return null

  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, cw, ch)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#000000'

  for (const s of shapes) {
    const sw = Math.max(2, (s.guide ? 2 : Math.max(1, s.strokeWidth)) * scale)
    ctx.lineWidth = sw
    ctx.beginPath()
    if (s.kind === 'ellipse') {
      ctx.ellipse(s.cx * scale, s.cy * scale, Math.max(0.5, s.rx * scale), Math.max(0.5, s.ry * scale), 0, 0, Math.PI * 2)
      ctx.stroke()
    } else if (s.kind === 'rect') {
      ctx.rect(s.x * scale, s.y * scale, s.w * scale, s.h * scale)
      ctx.stroke()
    } else if (s.kind === 'line') {
      ctx.moveTo(s.x1 * scale, s.y1 * scale)
      ctx.lineTo(s.x2 * scale, s.y2 * scale)
      ctx.stroke()
    } else if (s.kind === 'path' && s.points.length >= 2) {
      const p2d = new Path2D(s.d)
      ctx.save()
      ctx.scale(scale, scale)
      ctx.lineWidth = Math.max(2, s.guide ? 2 : Math.max(1, s.strokeWidth))
      ctx.stroke(p2d)
      ctx.restore()
    }
  }

  const img = ctx.getImageData(0, 0, cw, ch)
  const data = img.data
  const total = cw * ch
  const isWall = new Uint8Array(total)
  for (let i = 0; i < total; i++) {
    if (data[i * 4 + 3] > 28) isWall[i] = 1
  }

  const startIdx = sy * cw + sx
  if (isWall[startIdx]) return null

  const visited = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0
  queue[tail++] = startIdx
  visited[startIdx] = 1

  let touchesBorder = false
  let count = 0
  while (head < tail) {
    const idx = queue[head++]
    count++
    const x = idx % cw
    const y = (idx - x) / cw
    if (x === 0 || y === 0 || x === cw - 1 || y === ch - 1) touchesBorder = true
    if (x > 0 && !visited[idx - 1] && !isWall[idx - 1]) {
      visited[idx - 1] = 1
      queue[tail++] = idx - 1
    }
    if (x < cw - 1 && !visited[idx + 1] && !isWall[idx + 1]) {
      visited[idx + 1] = 1
      queue[tail++] = idx + 1
    }
    if (y > 0 && !visited[idx - cw] && !isWall[idx - cw]) {
      visited[idx - cw] = 1
      queue[tail++] = idx - cw
    }
    if (y < ch - 1 && !visited[idx + cw] && !isWall[idx + cw]) {
      visited[idx + cw] = 1
      queue[tail++] = idx + cw
    }
  }

  if (count < 10 || touchesBorder) return null

  // Extract outer boundary via Moore-neighbor contour tracing
  let startBx = -1
  let startBy = -1
  outer: for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      if (visited[y * cw + x]) {
        startBx = x
        startBy = y
        break outer
      }
    }
  }
  if (startBx === -1) return null

  const dirs = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ]
  const rawPts: VectorPoint[] = []
  let cx = startBx
  let cy = startBy
  let dir = 0
  const maxSteps = cw * ch
  for (let step = 0; step < maxSteps; step++) {
    rawPts.push({ x: cx / scale, y: cy / scale })
    let found = false
    const checkStart = (dir + 6) % 8
    for (let i = 0; i < 8; i++) {
      const d = (checkStart + i) % 8
      const nx = cx + dirs[d][0]
      const ny = cy + dirs[d][1]
      if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && visited[ny * cw + nx]) {
        cx = nx
        cy = ny
        dir = d
        found = true
        break
      }
    }
    if (!found) break
    if (cx === startBx && cy === startBy && step > 4) break
  }

  if (rawPts.length < 3) return null
  return simplifyPoints(rawPts, 5)
}

export function getPaperHex(paperStyle: PaperStyle): string | null {
  if (paperStyle === 'transparent') return null
  return PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#ffffff'
}

/** Builds a crisp SVG data URL for thumbnails/previews without raster blurring. */
export function buildVectorThumbnailDataUrl(
  shapes: VectorShape[],
  width: number,
  height: number,
  paperStyle: PaperStyle,
  frameId?: string
): string {
  const svg = buildVectorSvgString(shapes, width, height, {
    backgroundColor: getPaperHex(paperStyle),
    frameId,
  })
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Rasterizes vector SVG onto an offscreen canvas at any export scale. */
export async function renderVectorSvgToCanvas(
  shapes: VectorShape[],
  width: number,
  height: number,
  scale = 1,
  backgroundColor: string | null = null,
  frameId?: string
): Promise<HTMLCanvasElement> {
  const svg = buildVectorSvgString(shapes, width, height, { backgroundColor, frameId })
  const outW = Math.max(1, Math.round(width * scale))
  const outH = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')!

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await new Promise<void>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      ctx.drawImage(img, 0, 0, outW, outH)
      resolve()
    }
    img.onerror = () => reject(new Error('Could not render vector SVG'))
    img.src = url
  })
  return canvas
}
