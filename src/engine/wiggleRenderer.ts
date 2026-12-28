import type { HighlighterTip, WigglePenStyle } from '@/types'

function wiggleHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1 // -1..1
}

export function traceSmoothPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>
) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y)
    return
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2
    const my = (pts[i].y + pts[i + 1].y) / 2
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my)
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
}

export function drawCleanHighlighterPath(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  size: number,
  color: string,
  opacity: number,
  tip: HighlighterTip = 'round'
) {
  if (points.length === 0) return
  const lineWidth = Math.max(4, size * 1.25)
  ctx.save()
  ctx.globalAlpha = 0.34 * opacity
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = tip === 'square' ? 'square' : 'round'
  ctx.lineJoin = tip === 'square' ? 'bevel' : 'round'
  if (points.length === 1) {
    if (tip === 'square') {
      ctx.fillRect(points[0].x - lineWidth / 2, points[0].y - lineWidth / 2, lineWidth, lineWidth)
    } else {
      ctx.beginPath()
      ctx.arc(points[0].x, points[0].y, lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    traceSmoothPath(ctx, points)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawWigglePath(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  size: number,
  color: string,
  opacity: number,
  boilFrame: number,
  seed: number,
  style: WigglePenStyle = 'solid',
  tip: HighlighterTip = 'round'
) {
  if (points.length === 0) return
  const amp = Math.max(1.4, Math.min(4.2, 1.4 + size * 0.14))
  const jPts = points.map((p, idx) => ({
    x: p.x + wiggleHash(seed + idx * 13.7 + boilFrame * 97.3) * amp,
    y: p.y + wiggleHash(seed + idx * 29.1 + boilFrame * 131.7 + 53.9) * amp,
  }))

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (style === 'highlighter') {
    drawCleanHighlighterPath(ctx, jPts, size, color, opacity, tip)
    ctx.restore()
    return
  }

  if (style === 'ink') {
    if (jPts.length === 1) {
      ctx.globalAlpha = 0.98 * opacity
      ctx.beginPath()
      ctx.arc(jPts[0].x, jPts[0].y, Math.max(0.6, size / 2), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      return
    }
    ctx.globalAlpha = 0.98 * opacity
    for (let i = 0; i < jPts.length - 1; i++) {
      const t = jPts.length > 2 ? i / (jPts.length - 2) : 0.5
      // Expressive ink taper at start and end of stroke
      const taper = 0.5 + 0.85 * Math.sin(t * Math.PI)
      ctx.lineWidth = Math.max(1, size * taper)
      ctx.beginPath()
      ctx.moveTo(jPts[i].x, jPts[i].y)
      ctx.lineTo(jPts[i + 1].x, jPts[i + 1].y)
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  if (style === 'graphite') {
    ctx.globalAlpha = 0.3 * opacity
    ctx.lineWidth = Math.max(1, size * 0.78)
    if (jPts.length === 1) {
      ctx.beginPath()
      ctx.arc(jPts[0].x, jPts[0].y, Math.max(0.8, size * 0.4), 0, Math.PI * 2)
      ctx.fill()
    } else {
      traceSmoothPath(ctx, jPts)
      ctx.stroke()
    }
    const radius = Math.max(1, size * 0.46)
    const dotSize = Math.max(1, Math.min(2.4, size * 0.22))
    for (let i = 0; i < jPts.length; i++) {
      for (let g = 0; g < 6; g++) {
        const a = (wiggleHash(seed + i * 19.3 + g * 7.7 + boilFrame * 41.1) + 1) * Math.PI
        const r = ((wiggleHash(seed + i * 31.7 + g * 11.3 + boilFrame * 23.9) + 1) * 0.5) * radius
        ctx.globalAlpha = (0.32 + ((wiggleHash(seed + i * 5.3 + g * 17.1) + 1) * 0.16)) * opacity
        ctx.fillRect(jPts[i].x + Math.cos(a) * r, jPts[i].y + Math.sin(a) * r, dotSize, dotSize)
      }
    }
    ctx.restore()
    return
  }

  if (style === 'paintbrush') {
    // Bold flat-bristle acrylic paint stroke with boiling ragged bristle edges & dry-brush tips
    const brushW = Math.max(4, size * 1.15)
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'

    // 1) Rich solid flat acrylic core
    ctx.globalAlpha = 0.95 * opacity
    ctx.lineWidth = brushW * 0.84
    if (jPts.length === 1) {
      ctx.beginPath()
      ctx.arc(jPts[0].x, jPts[0].y, Math.max(2, brushW * 0.42), 0, Math.PI * 2)
      ctx.fill()
    } else {
      traceSmoothPath(ctx, jPts)
      ctx.stroke()
    }

    // 2) Boiling ragged flat-brush bristles extending slightly past entry/exit & top/bottom edges
    const bristles = Math.max(14, Math.min(28, Math.round(brushW * 1.15)))
    const baseHairW = Math.max(0.9, (brushW / bristles) * 1.2)
    for (let b = 0; b < bristles; b++) {
      const frac = bristles > 1 ? b / (bristles - 1) - 0.5 : 0
      const r1 = (wiggleHash(seed + b * 19.3) + 1) * 0.5
      const r2 = (wiggleHash(seed + b * 41.7 + boilFrame * 13.1) + 1) * 0.5
      const isEdge = Math.abs(frac) > 0.38
      if (isEdge && r2 < 0.25) continue

      const baseOff = (frac + (r1 - 0.5) * 0.05) * brushW
      ctx.lineWidth = baseHairW * (isEdge ? 0.75 + r1 * 0.65 : 1.05 + r1 * 0.5)
      ctx.globalAlpha = (isEdge ? 0.7 + r1 * 0.3 : 0.96) * opacity

      const bPts = jPts.map((p, i) => {
        const prev = jPts[Math.max(0, i - 1)]
        const next = jPts[Math.min(jPts.length - 1, i + 1)]
        const ddx = next.x - prev.x
        const ddy = next.y - prev.y
        const dl = Math.hypot(ddx, ddy) || 1
        const tx = ddx / dl
        const ty = ddy / dl
        const nx = -ty
        const ny = tx
        const tailExt =
          i === 0
            ? -brushW * (0.06 + r1 * 0.24)
            : i === jPts.length - 1
              ? brushW * (0.06 + r2 * 0.26)
              : 0
        const w = wiggleHash(seed + b * 13.7 + i * 7.1 + boilFrame * 37.3) * brushW * 0.03
        return {
          x: p.x + nx * (baseOff + w) + tx * tailExt,
          y: p.y + ny * (baseOff + w) + ty * tailExt,
        }
      })
      if (bPts.length >= 2) {
        traceSmoothPath(ctx, bPts)
        ctx.stroke()
      }
    }
    ctx.restore()
    return
  }

  if (style === 'crayon') {
    ctx.globalAlpha = 0.45 * opacity
    ctx.lineWidth = Math.max(2, size * 0.88)
    if (jPts.length === 1) {
      ctx.beginPath()
      ctx.arc(jPts[0].x, jPts[0].y, Math.max(1, size * 0.44), 0, Math.PI * 2)
      ctx.fill()
    } else {
      traceSmoothPath(ctx, jPts)
      ctx.stroke()
    }
    const radius = Math.max(1.5, size * 0.52)
    const dotSize = Math.max(1.4, Math.min(3.4, size * 0.24))
    for (let i = 0; i < jPts.length; i++) {
      for (let g = 0; g < 9; g++) {
        const a = (wiggleHash(seed + i * 23.1 + g * 9.3 + boilFrame * 59.7) + 1) * Math.PI
        const r = ((wiggleHash(seed + i * 37.9 + g * 13.7 + boilFrame * 29.3) + 1) * 0.5) * radius
        ctx.globalAlpha = (0.38 + ((wiggleHash(seed + i * 8.1 + g * 19.7) + 1) * 0.22)) * opacity
        ctx.fillRect(
          jPts[i].x + Math.cos(a) * r - dotSize * 0.5,
          jPts[i].y + Math.sin(a) * r - dotSize * 0.5,
          dotSize,
          dotSize * 0.9
        )
      }
    }
    ctx.restore()
    return
  }

  // Default: solid boiling stroke
  ctx.globalAlpha = opacity
  ctx.lineWidth = Math.max(1, size)
  if (jPts.length === 1) {
    ctx.beginPath()
    ctx.arc(jPts[0].x, jPts[0].y, Math.max(0.5, size / 2), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }
  traceSmoothPath(ctx, jPts)
  ctx.stroke()
  ctx.restore()
}
