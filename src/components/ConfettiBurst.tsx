import { useEffect, useRef } from 'react'

interface ConfettiPiece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  rotation: number
  vRot: number
  swayPhase: number
  swaySpeed: number
  life: number
  maxLife: number
}

const CONFETTI_COLORS = [
  '#3b82f6', // accent blue
  '#60a5fa', // sky
  '#22c55e', // emerald
  '#f59e0b', // amber
  '#f4f4f6', // crisp white
  '#a855f7', // violet
]

export function ConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!active) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const originX = width / 2
    const originY = height / 2 - 20
    const pieces: ConfettiPiece[] = []

    const addBurst = (
      cx: number,
      cy: number,
      count: number,
      spreadX: number,
      baseAngle: number,
      fan: number
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * fan
        const speed = 3.2 + Math.random() * 8.2
        pieces.push({
          x: cx + (Math.random() - 0.5) * spreadX,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed * 1.45,
          vy: Math.sin(angle) * speed - (2.4 + Math.random() * 3.0),
          size: Math.random() < 0.45 ? 6 : 9,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.14,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.05 + Math.random() * 0.05,
          life: 0,
          maxLife: 135 + Math.floor(Math.random() * 85),
        })
      }
    }

    // Center wide fan + left & right side bursts for full-width spread
    addBurst(originX, originY, 55, Math.min(360, width * 0.4), -Math.PI / 2, Math.PI * 1.15)
    addBurst(width * 0.2, height * 0.55, 35, 90, -Math.PI * 0.36, Math.PI * 0.65)
    addBurst(width * 0.8, height * 0.55, 35, 90, -Math.PI * 0.64, Math.PI * 0.65)

    let rafId = 0
    const tick = () => {
      ctx.clearRect(0, 0, width, height)
      let alive = 0

      for (const p of pieces) {
        p.life += 1
        if (p.life >= p.maxLife) continue
        alive += 1

        p.swayPhase += p.swaySpeed
        p.x += p.vx + Math.sin(p.swayPhase) * 0.9
        p.y += p.vy
        p.vx *= 0.988
        p.vy = Math.min(p.vy * 0.992 + 0.085, 3.2)
        p.rotation += p.vRot

        const t = p.life / p.maxLife
        const alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rotation)
        ctx.globalAlpha = alpha
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66)
        ctx.restore()
      }

      if (alive > 0) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      ctx.clearRect(0, 0, width, height)
    }
  }, [active])

  if (!active) return null
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70]"
    />
  )
}
