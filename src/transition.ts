export type NavDirection = 'enter' | 'return'

export function runViewTransition(
  direction: NavDirection,
  update: () => void
): void {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> }
  }

  if (!doc.startViewTransition || prefersReduced) {
    update()
    return
  }

  const root = document.documentElement
  root.setAttribute('data-nav-transition', direction)

  const transition = doc.startViewTransition(() => {
    update()
  })

  transition.finished.finally(() => {
    root.removeAttribute('data-nav-transition')
  })
}
