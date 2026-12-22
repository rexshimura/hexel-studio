import { lazy, Suspense } from 'react'
import { useEditorStore } from '@/store/useEditorStore'
import { parseBackgroundValue, type BackgroundColorVariant } from '@/utils/profileCosmetics'

const ParticleRays = lazy(() => import('@/components/backgrounds/ParticleRays'))
const Heatwave = lazy(() => import('@/components/backgrounds/Heatwave'))
const GhostFibers = lazy(() => import('@/components/backgrounds/GhostFibers'))
const HoloMosaic = lazy(() => import('@/components/backgrounds/HoloMosaic'))
const Lightfall = lazy(() => import('@/components/backgrounds/Lightfall'))
const MagicRings = lazy(() => import('@/components/backgrounds/MagicRings'))
const GridScan = lazy(() => import('@/components/backgrounds/GridScan'))
const Beams = lazy(() => import('@/components/backgrounds/Beams'))
const PrismaticBurst = lazy(() => import('@/components/backgrounds/PrismaticBurst'))
const PixelSnow = lazy(() => import('@/components/backgrounds/PixelSnow'))

interface VariantPalette {
  primary: string
  secondary: string
  accent: string
  lightPrimary: string
  lightSecondary: string
  lightAccent: string
  cssFilter?: string
}

const VARIANT_PALETTES: Record<Exclude<BackgroundColorVariant, 'default'>, VariantPalette> = {
  purple: {
    primary: '#a855f7',
    secondary: '#7e22ce',
    accent: '#d8b4fe',
    lightPrimary: '#7c3aed',
    lightSecondary: '#6d28d9',
    lightAccent: '#9333ea',
    cssFilter: 'grayscale(1) sepia(1) hue-rotate(235deg) saturate(3.8)',
  },
  red: {
    primary: '#ef4444',
    secondary: '#b91c1c',
    accent: '#fca5a5',
    lightPrimary: '#dc2626',
    lightSecondary: '#b91c1c',
    lightAccent: '#e11d48',
    cssFilter: 'grayscale(1) sepia(1) hue-rotate(-50deg) saturate(4.5)',
  },
  gold: {
    primary: '#f59e0b',
    secondary: '#b45309',
    accent: '#fde68a',
    lightPrimary: '#d97706',
    lightSecondary: '#b45309',
    lightAccent: '#ca8a04',
    cssFilter: 'grayscale(1) sepia(1) hue-rotate(8deg) saturate(3.8)',
  },
  blue: {
    primary: '#3b82f6',
    secondary: '#1d4ed8',
    accent: '#93c5fd',
    lightPrimary: '#2563eb',
    lightSecondary: '#1d4ed8',
    lightAccent: '#0284c7',
    cssFilter: 'grayscale(1) sepia(1) hue-rotate(175deg) saturate(4.2)',
  },
  bw: {
    primary: '#e4e4e7',
    secondary: '#71717a',
    accent: '#ffffff',
    lightPrimary: '#18181b',
    lightSecondary: '#3f3f46',
    lightAccent: '#52525b',
    cssFilter: 'grayscale(1) contrast(1.08)',
  },
}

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

  const { id: baseId, variant } = parseBackgroundValue(backgroundId)
  const p = variant === 'default' ? null : VARIANT_PALETTES[variant]

  // Shaders with built-in multi-stop rainbow/prism spectrums get a clean CSS filter so the selected hue is unmistakable
  const filterWrapper =
    p &&
    (baseId === 'heatwave' ||
      baseId === 'holo-mosaic' ||
      baseId === 'prismatic-burst' ||
      variant === 'bw')
      ? { filter: p.cssFilter }
      : undefined

  const shaderKey = `${baseId}-${variant}-${isLight ? 'l' : 'd'}`

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
    >
      <div key={shaderKey} className="h-full w-full" style={filterWrapper}>
        <Suspense fallback={null}>
          {baseId === 'particle-rays' && (
            <ParticleRays
              className="h-full w-full"
              color={p ? (isLight ? p.lightPrimary : p.primary) : isLight ? '#dc2626' : '#ef4444'}
              particleColor={p ? (isLight ? p.lightSecondary : p.accent) : isLight ? '#b91c1c' : '#fca5a5'}
              intensity={isLight ? 1.15 : 0.95}
              speed={0.8}
              lightMode={isLight}
            />
          )}
          {baseId === 'heatwave' && (
            <Heatwave
              className="h-full w-full"
              backgroundColor={isLight ? '#f4f4f5' : '#09090b'}
              speed={0.75}
              opacity={isLight ? 0.85 : 0.95}
            />
          )}
          {baseId === 'ghost-fibers' && (
            <GhostFibers
              className="h-full w-full"
              glowColor={p ? (isLight ? p.lightPrimary : p.primary) : isLight ? '#6d28d9' : '#a855f7'}
              lineColor={p ? (isLight ? p.lightAccent : p.accent) : isLight ? '#7c3aed' : '#d8b4fe'}
              secondaryColor={p ? (isLight ? p.lightSecondary : p.secondary) : isLight ? '#2563eb' : '#6d28d9'}
              speed={0.7}
              lightMode={isLight}
            />
          )}
          {baseId === 'holo-mosaic' && (
            <HoloMosaic
              className="h-full w-full"
              spectrum="pearl"
              intensity={isLight ? 0.92 : 0.85}
              saturation={p ? (variant === 'bw' ? 0 : 0.65) : isLight ? 0.45 : 0.2}
              lightMode={isLight}
            />
          )}
          {baseId === 'lightfall' && (
            <Lightfall
              className="h-full w-full"
              colors={
                p
                  ? isLight
                    ? [p.lightPrimary, p.lightSecondary, p.lightAccent]
                    : [p.accent, p.primary, p.secondary]
                  : isLight
                    ? ['#0f172a', '#334155', '#475569']
                    : ['#ffffff', '#e2e8f0', '#cbd5e1']
              }
              backgroundColor={isLight ? '#f8fafc' : '#09090b'}
              speed={0.85}
              lightMode={isLight}
            />
          )}
          {baseId === 'magic-rings' && (
            <MagicRings
              className="h-full w-full"
              color={p ? (isLight ? p.lightPrimary : p.primary) : isLight ? '#7c3aed' : '#a855f7'}
              colorTwo={p ? (isLight ? p.lightAccent : p.accent) : isLight ? '#0284c7' : '#38bdf8'}
              speed={0.85}
              theme={isLight ? 'light' : 'dark'}
              followMouse={false}
              clickBurst={false}
            />
          )}
          {baseId === 'grid-scan' && (
            <GridScan
              className="h-full w-full"
              linesColor={p ? (isLight ? p.lightSecondary : p.secondary) : isLight ? '#4f46e5' : '#392e4e'}
              scanColor={p ? (isLight ? p.lightPrimary : p.accent) : isLight ? '#db2777' : '#ff9ffc'}
              autoScan
              interactive={false}
              lightMode={isLight}
            />
          )}
          {baseId === 'beams' && (
            <Beams
              className="h-full w-full"
              color={p ? (isLight ? p.lightPrimary : p.primary) : isLight ? '#334155' : '#e4e4e7'}
              backgroundColor={isLight ? '#f4f4f5' : '#09090b'}
              speed={0.9}
              lightMode={isLight}
              mouseInteraction={false}
            />
          )}
          {baseId === 'prismatic-burst' && (
            <PrismaticBurst
              className="h-full w-full"
              colors={
                p
                  ? isLight
                    ? [p.lightPrimary, p.lightSecondary, p.lightAccent]
                    : [p.primary, p.secondary, p.accent]
                  : isLight
                    ? ['#e11d48', '#4f46e5', '#0284c7']
                    : ['#ff007a', '#4d3dff', '#00e0ff']
              }
              intensity={isLight ? 1.1 : 1.0}
              speed={0.45}
              lightMode={isLight}
              mouseInteraction={false}
              clickBurst={false}
            />
          )}
          {baseId === 'pixel-snow' && (
            <PixelSnow
              className="h-full w-full"
              variant="snowflake"
              color={p ? (isLight ? p.lightPrimary : p.primary) : isLight ? '#475569' : '#f4f4f5'}
              speed={0.85}
              density={0.95}
              lightMode={isLight}
              mouseInteraction={false}
            />
          )}
        </Suspense>
      </div>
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
