import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Share2, X } from 'lucide-react'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import type { UserProfile } from '@/components/AuthModal'
import { ConfettiBurst } from '@/components/ConfettiBurst'
import PulseHeart from '@/components/PulseHeart'
import { spriteEngine } from '@/engine/spriteEngine'
import { drawWigglePath } from '@/engine/wiggleRenderer'
import {
  COMMUNITY_MODE_LABELS,
  extractProjectFramesForPublish,
  publishProjectPost,
  type CommunityPostMode,
} from '@/io/communityPosts'
import { getRawProjectFromLibrary } from '@/io/projectPersistence'
import { useEditorStore } from '@/store/useEditorStore'
import { PAPER_PRESETS, type PaperStyle, type ProjectSummary } from '@/types'

interface PublishModalProps {
  project: ProjectSummary | null
  user: UserProfile | null
  onClose: () => void
  onPublished: () => void
}

type BgChoice = PaperStyle | 'transparent'

const PAPER_LABELS: Record<BgChoice, string> = {
  warm: 'Default',
  white: 'Pure White',
  sketch: 'Gray',
  slate: 'Dark',
  transparent: 'Transparent',
}

const DEFAULT_TITLE_BY_MODE: Record<CommunityPostMode, string> = {
  pixel: 'Untitled Pixel Art',
  sprite: 'Untitled Pixel Sprite',
  drawing: 'Untitled Drawing',
  animation: 'Untitled Animation',
}

const DEFAULT_TITLES = new Set([
  'Untitled',
  'Untitled Sprite',
  'Untitled Pixel Art',
  'Untitled Pixel Sprite',
  'Untitled Drawing',
  'Untitled Animation',
])

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

async function renderWithBackground(
  srcDataUrl: string,
  srcW: number,
  srcH: number,
  bgColor: string | null,
  pixelated: boolean,
  maxDim = 720
): Promise<{ dataUrl: string; outW: number; outH: number }> {
  const img = await loadImage(srcDataUrl)
  if (!img) return { dataUrl: srcDataUrl, outW: srcW, outH: srcH }

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
  const outW = Math.max(8, Math.round(srcW * scale))
  const outH = Math.max(8, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')!
  if (bgColor) {
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, outW, outH)
  }
  ctx.imageSmoothingEnabled = !pixelated
  ctx.drawImage(img, 0, 0, outW, outH)
  return { dataUrl: canvas.toDataURL('image/png'), outW, outH }
}

function renderLiveWiggleBoilFrames(frameIndex = 0): string[] {
  const state = useEditorStore.getState()
  const frame = state.frames[frameIndex] ?? state.frames[0]
  if (!frame) return []
  const w = state.width
  const h = state.height
  const scale = Math.min(1, 420 / Math.max(w, h))
  const outW = Math.max(1, Math.round(w * scale))
  const outH = Math.max(1, Math.round(h * scale))

  const results: string[] = []
  for (let boil = 0; boil < 3; boil++) {
    const c = document.createElement('canvas')
    c.width = outW
    c.height = outH
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = state.studioMode === 'drawing'
    ctx.save()
    ctx.scale(scale, scale)
    spriteEngine.compositeLayers(ctx, frame.layers, (layer, layerCtx, pass) => {
      spriteEngine.drawLayerWiggles(layerCtx, layer.id, layer.opacity, boil, pass)
    })
    ctx.restore()
    results.push(c.toDataURL('image/png'))
  }
  return results
}

async function renderSavedWiggleBoilFrames(
  data: NonNullable<Awaited<ReturnType<typeof getRawProjectFromLibrary>>>
): Promise<string[]> {
  const frame = data.frames[0]
  const wiggles = data.wiggleStrokes
  if (!frame || !Array.isArray(wiggles) || wiggles.length === 0) return []

  const w = data.width
  const h = data.height
  const scale = Math.min(1, 420 / Math.max(w, h))
  const outW = Math.max(1, Math.round(w * scale))
  const outH = Math.max(1, Math.round(h * scale))

  const layerImages = new Map<string, HTMLImageElement | null>()
  const layerOverImages = new Map<string, HTMLImageElement | null>()
  for (const layer of frame.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const png = data.layerPngs[layer.id]
    if (png) layerImages.set(layer.id, await loadImage(png))
    const overPng = data.layerPngs[`${layer.id}__over`]
    if (overPng) layerOverImages.set(layer.id, await loadImage(overPng))
  }

  const results: string[] = []
  for (let boil = 0; boil < 3; boil++) {
    const c = document.createElement('canvas')
    c.width = outW
    c.height = outH
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = data.studioMode === 'drawing'
    ctx.save()
    ctx.scale(scale, scale)

    for (let li = frame.layers.length - 1; li >= 0; li--) {
      const layer = frame.layers[li]
      if (!layer.visible || layer.opacity <= 0) continue
      ctx.save()
      ctx.globalAlpha = layer.opacity
      ctx.globalCompositeOperation = (layer.blendMode || 'source-over') as GlobalCompositeOperation
      const img = layerImages.get(layer.id)
      if (img) ctx.drawImage(img, 0, 0, w, h)
      const drawWigglesPass = (overPass: boolean) => {
        let sIdx = 0
        for (const stroke of wiggles) {
          if (stroke.frameId !== frame.id || stroke.layerId !== layer.id) continue
          if (Boolean(stroke.over) === overPass) {
            drawWigglePath(
              ctx,
              stroke.points,
              stroke.size,
              stroke.color,
              stroke.opacity * layer.opacity,
              boil,
              sIdx * 17.3 + 7.1,
              stroke.style ?? 'solid',
              stroke.tip ?? 'round'
            )
          }
          sIdx++
        }
      }
      drawWigglesPass(false)
      const overImg = layerOverImages.get(layer.id)
      if (overImg) ctx.drawImage(overImg, 0, 0, w, h)
      drawWigglesPass(true)
      ctx.restore()
    }
    ctx.restore()
    results.push(c.toDataURL('image/png'))
  }
  return results
}

export function PublishModal({ project, user, onClose, onPublished }: PublishModalProps) {
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [mode, setMode] = useState<CommunityPostMode>('pixel')
  const [frameThumbnails, setFrameThumbnails] = useState<string[]>([])
  const [wiggleFrames, setWiggleFrames] = useState<string[]>([])
  const [fps, setFps] = useState(8)
  const [loadingFrames, setLoadingFrames] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [bgChoice, setBgChoice] = useState<BgChoice>('warm')
  const [previewLiked, setPreviewLiked] = useState(false)

  const liveProjectId = useEditorStore((s) => s.projectId)
  const liveWiggleCount = useEditorStore((s) => s.wiggleStrokes.length)

  const hasWiggleDrawing = useMemo(() => {
    if (!project || project.studioMode !== 'drawing') return false
    return wiggleFrames.length > 1 || (liveProjectId === project.id && liveWiggleCount > 0)
  }, [project, wiggleFrames.length, liveProjectId, liveWiggleCount])

  useEffect(() => {
    if (!project) return
    const initialMode: CommunityPostMode =
      project.studioMode === 'drawing'
        ? project.frameCount > 1
          ? 'animation'
          : 'drawing'
        : project.frameCount > 1
          ? 'sprite'
          : 'pixel'

    setMode(initialMode)
    const cleanName = project.name.trim()
    setTitle(
      !cleanName || DEFAULT_TITLES.has(cleanName)
        ? DEFAULT_TITLE_BY_MODE[initialMode]
        : project.name
    )
    setCaption('')
    setError(null)
    setDone(false)
    setAvatarFailed(false)
    setPreviewLiked(false)
    setFrameThumbnails([])
    setBgChoice(project.studioMode === 'drawing' ? project.paperStyle || 'warm' : 'transparent')

    let cancelled = false

    if (project.studioMode === 'drawing' && liveProjectId === project.id && liveWiggleCount > 0) {
      setWiggleFrames(renderLiveWiggleBoilFrames(0))
      setFps(7)
    } else if (project.studioMode === 'drawing') {
      setWiggleFrames([])
      setFps(8)
      void getRawProjectFromLibrary(project.id)
        .then(async (raw) => {
          if (cancelled || !raw || !Array.isArray(raw.wiggleStrokes) || raw.wiggleStrokes.length === 0) return
          const frames = await renderSavedWiggleBoilFrames(raw)
          if (cancelled || frames.length < 2) return
          setWiggleFrames(frames)
          setFps(7)
        })
        .catch(() => {})
    } else {
      setWiggleFrames([])
      setFps(8)
    }

    if (project.frameCount > 1) {
      setLoadingFrames(true)
      void extractProjectFramesForPublish(project.id)
        .then((res) => {
          if (cancelled) return
          setFrameThumbnails(res.frameThumbnails)
          setFps(res.fps)
        })
        .finally(() => {
          if (!cancelled) setLoadingFrames(false)
        })
    }

    return () => {
      cancelled = true
    }
  }, [project, liveProjectId, liveWiggleCount])

  useEffect(() => {
    if (!project) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [project, onClose])

  if (!project) return null

  const isProjectDrawing = project.studioMode === 'drawing'
  const categoryOptions: Array<{ id: CommunityPostMode; label: string }> = isProjectDrawing
    ? [
        { id: 'drawing', label: 'Drawing' },
        { id: 'animation', label: 'Animation' },
      ]
    : [
        { id: 'pixel', label: 'Pixel Art' },
        { id: 'sprite', label: 'Pixel Sprite' },
      ]

  const isSingleFrameDrawing = isProjectDrawing && project.frameCount <= 1
  const isSquigglyDrawing =
    isProjectDrawing && hasWiggleDrawing && wiggleFrames.length > 1
  const isAnimatedMode = mode === 'sprite' || mode === 'animation'
  const badgeLabel = COMMUNITY_MODE_LABELS[mode]
  const authorName = user?.name || 'Creator'
  const previewTitle = title.trim() || project.name || 'Untitled'
  const previewCaption = caption.trim()
  const selectedBgColor =
    bgChoice === 'transparent'
      ? null
      : !isProjectDrawing && bgChoice === 'slate'
        ? '#000000'
        : PAPER_PRESETS.find((p) => p.id === bgChoice)?.color ?? '#faf6ee'

  const activePreviewFrames = isSquigglyDrawing
    ? wiggleFrames
    : isAnimatedMode && frameThumbnails.length > 1
      ? frameThumbnails
      : undefined

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setPublishing(true)
    try {
      const minDelay = new Promise((r) => window.setTimeout(r, 650))
      const pixelated = !isProjectDrawing
      const baseThumb = isSquigglyDrawing ? wiggleFrames[0] : project.thumbnail || ''
      const mainOut = await renderWithBackground(
        baseThumb,
        project.width,
        project.height,
        selectedBgColor,
        pixelated,
        512
      )

      let outFrames: string[] | undefined
      let outFps: number | undefined
      if (isSquigglyDrawing) {
        const boilRendered: string[] = []
        let total = mainOut.dataUrl.length
        for (const f of wiggleFrames) {
          const r = await renderWithBackground(f, project.width, project.height, selectedBgColor, false, 420)
          if (total + r.dataUrl.length > 900_000) break
          total += r.dataUrl.length
          boilRendered.push(r.dataUrl)
        }
        if (boilRendered.length > 1) {
          outFrames = boilRendered
          outFps = 7
        }
      } else if (isAnimatedMode && frameThumbnails.length > 1) {
        const renderedList: string[] = []
        let total = 0
        for (const f of frameThumbnails) {
          const r = await renderWithBackground(f, project.width, project.height, selectedBgColor, pixelated, 480)
          if (total + r.dataUrl.length > 820_000) break
          total += r.dataUrl.length
          renderedList.push(r.dataUrl)
        }
        if (renderedList.length > 1) {
          outFrames = renderedList
          outFps = fps
        }
      }

      await Promise.all([
        publishProjectPost({
          project,
          title,
          caption,
          mode,
          thumbnailOverride: mainOut.dataUrl,
          paperStyleOverride: bgChoice === 'transparent' ? project.paperStyle : bgChoice,
          widthOverride: mainOut.outW,
          heightOverride: mainOut.outH,
          frameThumbnails: outFrames,
          fps: outFps,
        }),
        minDelay,
      ])
      setDone(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not publish right now. Make sure the updated firestore.rules are published.'
      )
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <ConfettiBurst active={done} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-modal-title"
        className="animate-modal-pop-in max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2
              id="publish-modal-title"
              className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Publish to Community
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Preview how your post appears on the public feed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close publish dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {publishing ? (
          <div className="animate-feedback-content flex flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
            <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Publishing {isSquigglyDrawing ? 'Squiggly Drawing' : badgeLabel}…
            </p>
          </div>
        ) : done ? (
          <div className="animate-feedback-content flex flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-10 text-center">
            <span className="animate-success-pop flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)]/18 text-[var(--accent)]">
              <Check className="h-6 w-6 stroke-[2.5]" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Published to Community!
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onPublished()
                }}
                className="h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                View in Community
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handlePublish(e)} className="grid gap-6 md:grid-cols-12">
            {/* Left: Form fields */}
            <div className="flex flex-col justify-between space-y-4 md:col-span-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Category
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
                    {categoryOptions.map((opt) => {
                      const active = mode === opt.id
                      const disabled = isSingleFrameDrawing && opt.id === 'animation'
                      return (
                        <div key={opt.id} className="group/cat relative">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              if (disabled) return
                              setMode(opt.id)
                              if (!title.trim() || DEFAULT_TITLES.has(title.trim())) {
                                setTitle(DEFAULT_TITLE_BY_MODE[opt.id])
                              }
                            }}
                            className={`h-8 w-full rounded-md text-xs font-medium transition-colors ${
                              disabled
                                ? 'cursor-not-allowed text-[var(--text-muted)] opacity-45'
                                : active
                                  ? 'bg-[var(--accent)] text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                          {disabled && (
                            <span className="pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-100 group-hover/cat:opacity-100">
                              Requires more than 1 frame
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                    {isSquigglyDrawing
                      ? 'Auto-tagged Squiggly — animates live even on 1 frame.'
                      : isAnimatedMode
                        ? loadingFrames
                          ? 'Preparing animation frames…'
                          : frameThumbnails.length > 1
                            ? `Playing ${frameThumbnails.length} frames at ${fps} FPS.`
                            : 'Single frame — add frames in the editor to animate.'
                        : 'Publishes frame 1 as a still image.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="publish-title"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    Title
                  </label>
                  <input
                    id="publish-title"
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="publish-caption"
                      className="text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Description (optional)
                    </label>
                    <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                      {caption.length}/280
                    </span>
                  </div>
                  <textarea
                    id="publish-caption"
                    rows={4}
                    maxLength={280}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Write a short note about your drawing…"
                    className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-[11px] text-[#f87171]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Publish
                </button>
              </div>
            </div>

            {/* Right: Accurate Community card preview + Paper background */}
            <div className="flex flex-col md:col-span-6">
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]">
                <div
                  className="relative aspect-[4/3] w-full overflow-hidden"
                  style={
                    selectedBgColor
                      ? { backgroundColor: selectedBgColor }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          backgroundImage:
                            'linear-gradient(45deg, rgba(148,163,184,0.28) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.28) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.28) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.28) 75%)',
                          backgroundSize: '16px 16px',
                          backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                        }
                  }
                >
                  <AnimatedPostPreview
                    thumbnail={isSquigglyDrawing ? wiggleFrames[0] : project.thumbnail}
                    frameThumbnails={activePreviewFrames}
                    fps={isSquigglyDrawing ? 7 : fps}
                    animate={Boolean(activePreviewFrames && activePreviewFrames.length > 1)}
                    isDrawing={Boolean(selectedBgColor)}
                    transparentBg={!selectedBgColor}
                    pixelated={!isProjectDrawing}
                    paperStyle={bgChoice === 'transparent' ? project.paperStyle : bgChoice}
                    alt={previewTitle}
                    className="h-full w-full"
                  />
                  <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1">
                    <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {badgeLabel}
                    </span>
                    {isSquigglyDrawing && (
                      <span className="animate-squiggle-tag rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                        Squiggly
                      </span>
                    )}
                  </div>
                </div>

                {/* Mirrors CommunityGallery card footer 1:1 */}
                <div className="border-t border-[var(--border)] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      {previewTitle}
                    </div>
                    <div className="shrink-0">
                      <PulseHeart
                        liked={previewLiked}
                        count={previewLiked ? 1 : 0}
                        size={15}
                        corner={10}
                        likedColor="#ff4d6d"
                        idleColor="var(--text-secondary)"
                        pillColor="var(--bg-surface)"
                        textColor="var(--text-primary)"
                        label={`Heart ${previewTitle}`}
                        onChange={() => setPreviewLiked((v) => !v)}
                      />
                    </div>
                  </div>

                  {previewCaption && (
                    <p className="mt-1.5 line-clamp-2 max-w-[65ch] text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {previewCaption}
                    </p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {user?.photoURL && !avatarFailed ? (
                        <img
                          src={user.photoURL}
                          alt={authorName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="h-6 w-6 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                          {authorName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                        {authorName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">
                      {project.width}×{project.height} · {project.frameCount}f
                    </span>
                  </div>
                </div>
              </div>

              {/* Background Color (Pixel) / Paper Background (Drawing) */}
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]/70 px-3.5 py-2.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {isProjectDrawing ? 'Paper background' : 'Background color'}
                </span>
                <div className="flex items-center gap-2">
                  {(isProjectDrawing
                    ? PAPER_PRESETS
                    : PAPER_PRESETS.filter((p) => p.id !== 'warm')
                  ).map((p) => {
                    const active = bgChoice === p.id
                    const displayName = !isProjectDrawing
                      ? p.id === 'white'
                        ? 'White'
                        : p.id === 'sketch'
                          ? 'Gray'
                          : 'Black'
                      : PAPER_LABELS[p.id]
                    return (
                      <div key={p.id} className="group/bg relative">
                        <button
                          type="button"
                          onClick={() => setBgChoice(p.id)}
                          aria-label={`${displayName} background`}
                          className={`h-6 w-6 rounded-full border-2 transition-transform ${
                            active
                              ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                              : 'border-[var(--border-strong)] hover:scale-105'
                          }`}
                          style={{ backgroundColor: !isProjectDrawing && p.id === 'slate' ? '#000000' : p.color }}
                        />
                        <span className="pointer-events-none absolute -top-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-100 group-hover/bg:opacity-100">
                          {displayName}
                        </span>
                      </div>
                    )
                  })}
                  <div className="group/bg relative">
                    <button
                      type="button"
                      onClick={() => setBgChoice('transparent')}
                      aria-label="Transparent background"
                      className={`h-6 w-6 rounded-full border-2 transition-transform ${
                        bgChoice === 'transparent'
                          ? 'scale-110 border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                          : 'border-[var(--border-strong)] hover:scale-105'
                      }`}
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        backgroundImage:
                          'linear-gradient(45deg, rgba(148,163,184,0.45) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.45) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.45) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.45) 75%)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                      }}
                    />
                    <span className="pointer-events-none absolute -top-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-100 group-hover/bg:opacity-100">
                      Transparent
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
