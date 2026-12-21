import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, MessageSquare, Send, X } from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { submitFeedback, type FeedbackCategory } from '@/io/adminAndFeedback'

interface FeedbackModalProps {
  open: boolean
  user: UserProfile | null
  onClose: () => void
}

const CATEGORIES: Array<{ id: FeedbackCategory; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'bug', label: 'Bug report' },
  { id: 'feature', label: 'Feature idea' },
]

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

function ConfettiBurst({ active }: { active: boolean }) {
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

    const addBurst = (cx: number, cy: number, count: number, spreadX: number, baseAngle: number, fan: number) => {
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

export function FeedbackModal({ open, user, onClose }: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('general')
  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(user?.name || '')
    setEmail(user?.email || '')
    setError(null)
    setSent(false)
    setClosing(false)
  }, [open, user])

  const requestClose = () => {
    if (closing) return
    setClosing(true)
    window.setTimeout(() => {
      setClosing(false)
      onClose()
    }, 160)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (message.trim().length < 5) {
      setError('Please write at least 5 characters so we know what to improve.')
      return
    }
    setSubmitting(true)
    try {
      await submitFeedback({
        userName: name.trim() || 'Guest',
        userEmail: email.trim(),
        category,
        message,
      })
      setMessage('')
      setSent(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send feedback right now. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px] transition-opacity duration-150 ${
        closing ? 'opacity-0' : 'animate-modal-backdrop-in opacity-100'
      }`}
      onClick={requestClose}
    >
      <ConfettiBurst active={sent && !closing} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        className={`relative w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl transition-all duration-150 ${
          closing ? 'scale-95 translate-y-2 opacity-0' : 'animate-modal-pop-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--accent)]">
              <MessageSquare className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
              >
                Send feedback
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Report a bug, request a feature, or share a note about Hexel.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close feedback modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <div className="animate-feedback-content flex flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-8 text-center">
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span
                aria-hidden="true"
                className="animate-success-ring absolute inset-0 rounded-full border-2 border-[var(--accent)]"
              />
              <span className="animate-success-pop flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)]/18 text-[var(--accent)]">
                <Check className="h-6 w-6 stroke-[2.5]" />
              </span>
            </div>
            <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Thanks for your feedback
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Your note has been sent to the Hexel team.
            </p>
            <button
              type="button"
              onClick={requestClose}
              className="mt-5 h-9 rounded-lg bg-[var(--accent)] px-5 text-xs font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] active:scale-[0.97]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="animate-feedback-content space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                Category
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {CATEGORIES.map((item) => {
                  const active = category === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`h-8 rounded-lg border text-xs font-medium transition-all active:scale-[0.97] ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {!user && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="feedback-name"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    Name (optional)
                  </label>
                  <input
                    id="feedback-name"
                    type="text"
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Guest"
                    className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="feedback-email"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    Email (optional)
                  </label>
                  <input
                    id="feedback-email"
                    type="email"
                    maxLength={200}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="feedback-message"
                  className="text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Message
                </label>
                <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                  {message.length}/2000
                </span>
              </div>
              <textarea
                id="feedback-message"
                required
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what happened or what you'd love to see next…"
                className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            {error && (
              <p className="animate-feedback-content rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={requestClose}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-all hover:bg-[var(--accent-hover)] active:scale-[0.97] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{submitting ? 'Sending…' : 'Send feedback'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
