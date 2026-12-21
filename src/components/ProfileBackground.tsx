import { lazy, Suspense } from 'react'
import { useEditorStore } from '@/store/useEditorStore'

const ParticleRays = lazy(() => import('@/components/backgrounds/ParticleRays'))
const Heatwave = lazy(() => import('@/components/backgrounds/Heatwave'))
const GhostFibers = lazy(() => import('@/components/backgrounds/GhostFibers'))
const HoloMosaic = lazy(() => import('@/components/backgrounds/HoloMosaic'))
const Lightfall = lazy(() => import('@/components/backgrounds/Lightfall'))

interface ProfileBackgroundProps {
  backgroundId: string
  /** Subtle readability scrim opacity (0..1) */
  scrimOpacity?: number
  /** Force dark-mode shader palette (e.g. inside dark preview cards) */
  forceDark?: boolean
  className?: string
}

export function ProfileBackground({
  backgroundId,
  scrimOpacity = 0.42,
  forceDark = false,
  className = '',
}: ProfileBackgroundProps) {
  const theme = useEditorStore((s) => s.theme)
  const isLight = !forceDark && theme === 'light'

  if (!backgroundId) return null

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
    >
      <Suspense fallback={null}>
        {backgroundId === 'particle-rays' && (
          <ParticleRays
            className="h-full w-full"
            color={isLight ? '#dc2626' : '#ef4444'}
            particleColor={isLight ? '#b91c1c' : '#fca5a5'}
            intensity={isLight ? 1.15 : 0.95}
            speed={0.8}
            lightMode={isLight}
          />
        )}
        {backgroundId === 'heatwave' && (
          <Heatwave
            className="h-full w-full"
            backgroundColor={isLight ? '#f4f4f5' : '#09090b'}
            speed={0.75}
            opacity={isLight ? 0.85 : 0.95}
          />
        )}
        {backgroundId === 'ghost-fibers' && (
          <GhostFibers
            className="h-full w-full"
            glowColor={isLight ? '#6d28d9' : '#a855f7'}
            lineColor={isLight ? '#7c3aed' : '#d8b4fe'}
            secondaryColor={isLight ? '#2563eb' : '#6d28d9'}
            speed={0.7}
            lightMode={isLight}
          />
        )}
        {backgroundId === 'holo-mosaic' && (
          <HoloMosaic
            className="h-full w-full"
            spectrum="pearl"
            intensity={isLight ? 0.92 : 0.85}
            saturation={isLight ? 0.45 : 0.2}
            lightMode={isLight}
          />
        )}
        {backgroundId === 'lightfall' && (
          <Lightfall
            className="h-full w-full"
            colors={isLight ? ['#0f172a', '#334155', '#475569'] : ['#ffffff', '#e2e8f0', '#cbd5e1']}
            backgroundColor={isLight ? '#f8fafc' : '#09090b'}
            speed={0.85}
            lightMode={isLight}
          />
        )}
      </Suspense>
      {scrimOpacity > 0 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isLight
              ? `linear-gradient(to bottom, rgba(255,255,255,${scrimOpacity * 0.14}), rgba(255,255,255,${scrimOpacity * 0.28}))`
              : `linear-gradient(to bottom, rgba(9,10,14,${scrimOpacity * 0.65}), rgba(9,10,14,${scrimOpacity}))`,
          }}
        />
      )}
    </div>
  )
}
