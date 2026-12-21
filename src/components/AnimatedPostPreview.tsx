import { useEffect, useState } from 'react'
import { PAPER_PRESETS, type PaperStyle } from '@/types'

interface AnimatedPostPreviewProps {
  thumbnail: string
  frameThumbnails?: string[]
  fps?: number
  animate: boolean
  isDrawing: boolean
  paperStyle: PaperStyle
  alt: string
  className?: string
  showCheckerOnHover?: boolean
}

export function AnimatedPostPreview({
  thumbnail,
  frameThumbnails,
  fps = 8,
  animate,
  isDrawing,
  paperStyle,
  alt,
  className = '',
  showCheckerOnHover = true,
}: AnimatedPostPreviewProps) {
  const frames =
    animate && frameThumbnails && frameThumbnails.length > 1 ? frameThumbnails : null
  const [frameIndex, setFrameIndex] = useState(0)

  useEffect(() => {
    setFrameIndex(0)
    if (!frames) return
    const intervalMs = Math.max(40, Math.round(1000 / Math.max(1, Math.min(30, fps))))
    const timer = window.setInterval(() => {
      setFrameIndex((i) => (i + 1) % frames.length)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [frames, fps])

  const src = frames ? frames[frameIndex % frames.length] : thumbnail
  const paperColor = PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#faf6ee'

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${
        isDrawing ? '' : showCheckerOnHover ? 'bg-[#16161a]' : 'checkerboard'
      } ${className}`}
      style={isDrawing ? { backgroundColor: paperColor } : undefined}
    >
      {!isDrawing && showCheckerOnHover && (
        <div
          aria-hidden="true"
          className="checkerboard pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />
      )}
      {src ? (
        <img
          src={src}
          alt={alt}
          className="relative h-full w-full object-contain"
          style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
        />
      ) : (
        <span className="relative text-xs text-[var(--text-muted)]">No preview</span>
      )}
    </div>
  )
}
