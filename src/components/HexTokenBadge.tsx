import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { subscribeUserWallet } from '@/io/notificationsAndProfiles'

const ABSORB_PARTICLES: { x: number; y: number; size: number; delay: number }[] = [
  { x: -34, y: -22, size: 5, delay: 0 },
  { x: 32, y: -24, size: 4, delay: 45 },
  { x: -40, y: 8, size: 4, delay: 80 },
  { x: 40, y: 10, size: 5, delay: 30 },
  { x: -18, y: 28, size: 4, delay: 110 },
  { x: 18, y: 26, size: 4, delay: 65 },
  { x: 0, y: -28, size: 3.5, delay: 90 },
  { x: -26, y: -12, size: 3, delay: 130 },
]

interface HexTokenBadgeProps {
  uid: string
  onClick?: () => void
  className?: string
  showPlus?: boolean
}

interface TokenDelta {
  id: number
  amount: number
}

/**
 * Clean, neutral Hex Token balance button with real-time count-up (green + shine)
 * and count-down (red flash) animations whenever the balance updates via Firestore.
 */
export function HexTokenBadge({
  uid,
  onClick,
  className = '',
  showPlus = true,
}: HexTokenBadgeProps) {
  const [target, setTarget] = useState(0)
  const [display, setDisplay] = useState(0)
  const [direction, setDirection] = useState<'none' | 'gain' | 'spend'>('none')
  const [delta, setDelta] = useState<TokenDelta | null>(null)
  const [animKey, setAnimKey] = useState(0)

  const initializedRef = useRef(false)
  const prevTargetRef = useRef(0)
  const displayRef = useRef(0)
  const clearTimerRef = useRef<number | null>(null)

  useEffect(() => {
    initializedRef.current = false
    if (!uid) return
    return subscribeUserWallet(uid, (w) => {
      const next = w.hexTokens
      if (!initializedRef.current) {
        initializedRef.current = true
        prevTargetRef.current = next
        displayRef.current = next
        setTarget(next)
        setDisplay(next)
        return
      }
      const diff = next - prevTargetRef.current
      prevTargetRef.current = next
      setTarget(next)
      if (diff !== 0) {
        const id = Date.now()
        setDirection(diff > 0 ? 'gain' : 'spend')
        setDelta({ id, amount: diff })
        setAnimKey((k) => k + 1)
        if (clearTimerRef.current !== null) {
          window.clearTimeout(clearTimerRef.current)
        }
        clearTimerRef.current = window.setTimeout(() => {
          setDirection('none')
          setDelta((curr) => (curr?.id === id ? null : curr))
          clearTimerRef.current = null
        }, 1700)
      }
    })
  }, [uid])

  // Smooth ease-out count-up / count-down
  useEffect(() => {
    const start = displayRef.current
    const end = target
    if (start === end) return
    const duration = Math.min(1100, Math.max(520, Math.abs(end - start) * 1.4))
    const startTime = performance.now()
    let rafId = 0

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const val = Math.round(start + (end - start) * eased)
      displayRef.current = val
      setDisplay(val)
      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        displayRef.current = end
        setDisplay(end)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [target])

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current)
      }
    }
  }, [])

  const isGain = direction === 'gain'
  const isSpend = direction === 'spend'

  return (
    <div className={`relative inline-flex ${className}`}>
      {/* Clean crisp absorption particles pulling inward into the value (no outer glow) */}
      {animKey > 0 && isGain && (
        <span
          key={`burst-${animKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-40"
        >
          {ABSORB_PARTICLES.map((p, i) => (
            <span
              key={i}
              className="animate-token-absorb absolute -top-1 -left-1 bg-[#16a34a]"
              style={
                {
                  width: p.size,
                  height: p.size,
                  '--px': `${p.x}px`,
                  '--py': `${p.y}px`,
                  animationDelay: `${p.delay}ms`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      )}

      <button
        key={animKey > 0 ? `btn-${animKey}` : 'btn-init'}
        type="button"
        onClick={onClick}
        className={`group relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold tabular-nums text-[var(--text-primary)] transition-colors duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] ${
          isGain
            ? 'animate-token-pop-gain'
            : isSpend
              ? 'animate-token-pop-spend'
              : ''
        }`}
        title="View or get Hex Tokens"
        aria-label={`${target.toLocaleString()} Hex Tokens — open token store`}
      >
        {/* Crisp diagonal shine sweep */}
        {animKey > 0 && direction !== 'none' && (
          <span
            key={`shine-${animKey}`}
            aria-hidden="true"
            className={`animate-token-shine pointer-events-none absolute inset-y-0 left-0 w-9 ${
              isGain
                ? 'bg-gradient-to-r from-transparent via-[#16a34a]/25 to-transparent'
                : 'bg-gradient-to-r from-transparent via-[#dc2626]/20 to-transparent'
            }`}
          />
        )}

        <img
          src="/images/hex-token.png"
          alt=""
          className={`relative z-10 h-4 w-4 shrink-0 object-contain transition-transform duration-200 ${
            isGain
              ? 'scale-110'
              : isSpend
                ? 'scale-95'
                : 'group-hover:scale-105'
          }`}
        />
        <span
          className={`relative z-10 transition-colors duration-200 ${
            isGain
              ? 'text-[#16a34a]'
              : isSpend
                ? 'text-[#dc2626]'
                : 'text-[var(--text-primary)]'
          }`}
        >
          {display.toLocaleString()}
        </span>
        {showPlus && (
          <span className="relative z-10 ml-0.5 flex h-4 w-4 items-center justify-center rounded bg-[var(--bg-active)] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
            <Plus className="h-2.5 w-2.5" />
          </span>
        )}
      </button>

      {/* Crisp floating +100 / -599 delta label (clean text only, no border/glow) */}
      {delta && (
        <span
          key={`delta-${delta.id}`}
          aria-live="polite"
          className={`animate-token-delta pointer-events-none absolute top-full left-1/2 z-50 whitespace-nowrap text-xs font-bold tabular-nums ${
            delta.amount > 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'
          }`}
        >
          {delta.amount > 0
            ? `+${delta.amount.toLocaleString()}`
            : delta.amount.toLocaleString()}
        </span>
      )}
    </div>
  )
}
