import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

export interface GlideSelectOption<T extends string = string> {
  value: T
  label: string
  avatar?: string
  isMutual?: boolean
  alwaysShow?: boolean
}

interface GlideSelectProps<T extends string = string> {
  value: T
  options: GlideSelectOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  placeholder?: string
  className?: string
  triggerClassName?: string
  menuClassName?: string
  menuAlign?: 'left' | 'right'
  ariaLabel?: string
  searchable?: boolean
  searchPlaceholder?: string
  mutualsOnlyByDefault?: boolean
}

export function GlideSelect<T extends string = string>({
  value,
  options,
  onChange,
  disabled = false,
  placeholder = 'Select…',
  className = '',
  triggerClassName = '',
  menuClassName = '',
  menuAlign = 'right',
  ariaLabel,
  searchable = false,
  searchPlaceholder = 'Search…',
  mutualsOnlyByDefault = false,
}: GlideSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIdxRef = useRef<number>(-1)

  const visibleOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) {
      return options.filter((o) => o.alwaysShow || o.label.toLowerCase().includes(q))
    }
    if (mutualsOnlyByDefault) {
      return options.filter((o) => o.alwaysShow || o.isMutual)
    }
    return options
  }, [options, query, mutualsOnlyByDefault])

  const selectedIndex = visibleOptions.findIndex((o) => o.value === value)
  const selectedOpt = options.find((o) => o.value === value)
  const selectedLabel = selectedOpt ? selectedOpt.label : placeholder

  const glideTo = useCallback((idx: number, instant = false) => {
    activeIdxRef.current = idx
    const pill = pillRef.current
    const btn = optionRefs.current[idx]
    if (!pill || !btn) {
      if (pill) pill.style.opacity = '0'
      return
    }
    if (instant) {
      pill.style.transition = 'none'
    } else {
      pill.style.transition =
        'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease'
    }
    pill.style.transform = `translate3d(0, ${btn.offsetTop}px, 0)`
    pill.style.height = `${btn.offsetHeight}px`
    pill.style.opacity = '1'
    if (instant) {
      // Force reflow so subsequent moves animate smoothly
      void pill.offsetHeight
      pill.style.transition =
        'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease'
    }
  }, [])

  // Position pill immediately when menu opens (no initial fly-in from y=0)
  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const startIdx = selectedIndex >= 0 ? selectedIndex : 0
    const raf = window.requestAnimationFrame(() => {
      glideTo(startIdx, true)
      if (searchable) searchRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, selectedIndex, glideTo, searchable])

  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      glideTo(visibleOptions.length > 0 ? Math.max(0, selectedIndex) : -1, true)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [query, open, visibleOptions.length, selectedIndex, glideTo])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        if (visibleOptions.length === 0) return
        const next = (activeIdxRef.current + 1) % visibleOptions.length
        glideTo(next)
        optionRefs.current[next]?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (visibleOptions.length === 0) return
        const next = (activeIdxRef.current - 1 + visibleOptions.length) % visibleOptions.length
        glideTo(next)
        optionRefs.current[next]?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter' && activeIdxRef.current >= 0 && visibleOptions[activeIdxRef.current]) {
        e.preventDefault()
        onChange(visibleOptions[activeIdxRef.current].value)
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, visibleOptions, onChange, glideTo])

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((v) => !v)
        }}
        className={`flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)] px-2.5 text-left text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50 ${
          open ? 'border-[var(--border-strong)]' : ''
        } ${triggerClassName}`}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--text-primary)]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl ${
            menuClassName
              ? `${menuAlign === 'left' ? 'left-0' : 'right-0'} ${menuClassName}`
              : 'left-0 right-0 min-w-full'
          }`}
        >
          {searchable && (
            <div className="border-b border-[var(--border)] p-1.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-7 w-full rounded-lg bg-[var(--bg-surface)] pr-2 pl-7 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:ring-1 focus:ring-[var(--border-strong)]"
                />
              </div>
            </div>
          )}

          <div
            onMouseLeave={() => {
              if (selectedIndex >= 0) glideTo(selectedIndex)
              else if (pillRef.current) pillRef.current.style.opacity = '0'
            }}
            className="tool-rail-scroll relative max-h-56 overflow-y-auto p-1"
          >
            {/* Neutral gray gliding hover pill (direct DOM transform for 60fps zero-lag) */}
            <span
              ref={pillRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-1 left-1 rounded-lg bg-[var(--bg-active)]"
              style={{ opacity: 0, willChange: 'transform, height' }}
            />

            {visibleOptions.map((opt, idx) => {
              const isSelected = opt.value === value
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => glideTo(idx)}
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                  className={`relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors duration-100 ${
                    isSelected
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {opt.avatar !== undefined &&
                      (opt.avatar ? (
                        <img
                          src={opt.avatar}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-5 w-5 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[9px] font-bold text-[var(--text-primary)]">
                          {opt.label.charAt(0).toUpperCase()}
                        </span>
                      ))}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />}
                </button>
              )
            })}

            {visibleOptions.length === 0 && (
              <p className="px-2.5 py-3 text-center text-[11px] text-[var(--text-muted)]">
                No matches
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
