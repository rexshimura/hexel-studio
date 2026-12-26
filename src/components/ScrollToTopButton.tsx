import { useEffect, useState, type RefObject } from 'react'
import { ArrowUp } from 'lucide-react'

interface ScrollToTopButtonProps {
  scrollRef: RefObject<HTMLElement | null>
  threshold?: number
}

export function ScrollToTopButton({ scrollRef, threshold = 280 }: ScrollToTopButtonProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const onScroll = () => {
      setVisible(el.scrollTop > threshold)
    }

    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [scrollRef, threshold])

  return (
    <button
      type="button"
      onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Scroll to top"
      title="Scroll to top"
      className={`fixed bottom-[5.5rem] left-4 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 text-[var(--text-primary)] shadow-lg backdrop-blur-md transition-all duration-200 hover:bg-[var(--bg-hover)] active:scale-95 md:bottom-6 md:left-6 ${
        visible
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-2 opacity-0'
      }`}
    >
      <ArrowUp className="h-4 w-4" />
    </button>
  )
}
