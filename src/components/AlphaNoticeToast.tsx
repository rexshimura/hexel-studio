import { useEffect, useRef, useState } from 'react'
import { MessageSquare, X } from 'lucide-react'

const AUTO_DISMISS_MS = 5000

interface AlphaNoticeToastProps {
  open: boolean
  onDismiss: () => void
  onOpenFeedback: () => void
}

export function AlphaNoticeToast({
  open,
  onDismiss,
  onOpenFeedback,
}: AlphaNoticeToastProps) {
  const [paused, setPaused] = useState(false)
  const [remainingMs, setRemainingMs] = useState(AUTO_DISMISS_MS)
  const lastTickRef = useRef<number | null>(null)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  useEffect(() => {
    if (open) {
      setRemainingMs(AUTO_DISMISS_MS)
      setPaused(false)
    }
  }, [open])

  useEffect(() => {
    if (!open || paused) {
      lastTickRef.current = null
      return
    }
    lastTickRef.current = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const dt = lastTickRef.current ? now - lastTickRef.current : 50
      lastTickRef.current = now
      setRemainingMs((prev) => {
        const next = Math.max(0, prev - dt)
        if (next === 0) {
          window.clearInterval(id)
          onDismissRef.current()
        }
        return next
      })
    }, 50)
    return () => window.clearInterval(id)
  }, [open, paused])

  if (!open) return null

  const pct = Math.max(0, Math.min(100, (remainingMs / AUTO_DISMISS_MS) * 100))

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="animate-modal-pop-in fixed bottom-4 left-4 z-40 w-[calc(100vw-2rem)] max-w-[300px] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 p-3.5 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[var(--text-primary)] uppercase">
            Alpha
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Early access notice
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="Dismiss alpha notice"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        Hexel is still in alpha, so you may run into a few bugs or rough edges. If something breaks
        or feels off, send us feedback so we can fix it.
      </p>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onDismiss()
            onOpenFeedback()
          }}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          <MessageSquare className="h-3 w-3" />
          <span>Send feedback</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex h-7 items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          Got it
        </button>
      </div>

      {/* 5s countdown fuse bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--border)]"
      >
        <div
          className="h-full bg-[var(--accent)] transition-[width] duration-75 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
