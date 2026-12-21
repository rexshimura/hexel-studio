import { useEffect, useState } from 'react'
import { Check, Loader2, Share2, X } from 'lucide-react'
import { AnimatedPostPreview } from '@/components/AnimatedPostPreview'
import type { UserProfile } from '@/components/AuthModal'
import { ConfettiBurst } from '@/components/ConfettiBurst'
import PulseHeart from '@/components/PulseHeart'
import {
  COMMUNITY_MODE_LABELS,
  extractProjectFramesForPublish,
  publishProjectPost,
  type CommunityPostMode,
} from '@/io/communityPosts'
import type { ProjectSummary } from '@/types'

interface PublishModalProps {
  project: ProjectSummary | null
  user: UserProfile | null
  onClose: () => void
  onPublished: () => void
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

export function PublishModal({ project, user, onClose, onPublished }: PublishModalProps) {
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [mode, setMode] = useState<CommunityPostMode>('pixel')
  const [frameThumbnails, setFrameThumbnails] = useState<string[]>([])
  const [fps, setFps] = useState(8)
  const [loadingFrames, setLoadingFrames] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)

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
    setFrameThumbnails([])
    setFps(8)

    if (project.frameCount > 1) {
      let cancelled = false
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
      return () => {
        cancelled = true
      }
    }
  }, [project])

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

  const isAnimatedMode = mode === 'sprite' || mode === 'animation'
  const badgeLabel = COMMUNITY_MODE_LABELS[mode]
  const authorName = user?.name || 'Creator'
  const previewTitle = title.trim() || project.name || 'Untitled'

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setPublishing(true)
    try {
      const minDelay = new Promise((r) => window.setTimeout(r, 650))
      await Promise.all([
        publishProjectPost({
          project,
          title,
          caption,
          mode,
          frameThumbnails: isAnimatedMode ? frameThumbnails : undefined,
          fps: isAnimatedMode ? fps : undefined,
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
    <div
      className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <ConfettiBurst active={done} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-modal-title"
        className="animate-modal-pop-in w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--accent)]">
              <Share2 className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="publish-modal-title"
                className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
              >
                Publish to Community
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Preview how your post will appear on the public Community feed.
              </p>
            </div>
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
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-[var(--accent)]/25"
              />
              <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Publishing {badgeLabel}…
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isAnimatedMode && frameThumbnails.length > 1
                ? `Uploading ${frameThumbnails.length} frames to Community`
                : 'Sharing your artwork to the Community feed'}
            </p>
          </div>
        ) : done ? (
          <div className="animate-feedback-content flex flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-10 text-center">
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
              Published to Community!
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Your private project stays untouched in your Projects tab.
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
          <form onSubmit={(e) => void handlePublish(e)} className="grid gap-5 md:grid-cols-12">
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
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setMode(opt.id)
                            if (!title.trim() || DEFAULT_TITLES.has(title.trim())) {
                              setTitle(DEFAULT_TITLE_BY_MODE[opt.id])
                            }
                          }}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                    {isAnimatedMode
                      ? loadingFrames
                        ? 'Preparing animation frames…'
                        : frameThumbnails.length > 1
                          ? `Playing ${frameThumbnails.length} frames at ${fps} FPS`
                          : 'Single frame selected — add more frames in the editor to animate.'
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
                      Caption (optional)
                    </label>
                    <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                      {caption.length}/280
                    </span>
                  </div>
                  <textarea
                    id="publish-caption"
                    rows={3}
                    maxLength={280}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Share a quick note about your sprite or drawing…"
                    className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-2.5 text-xs leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing || (isAnimatedMode && loadingFrames)}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  {publishing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>{publishing ? 'Publishing…' : 'Publish'}</span>
                </button>
              </div>
            </div>

            {/* Right: Live Community Card Preview */}
            <div className="flex flex-col md:col-span-6">
              <span className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                Community card preview
              </span>

              <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)]">
                <div className="relative">
                  <AnimatedPostPreview
                    thumbnail={project.thumbnail}
                    frameThumbnails={frameThumbnails}
                    fps={fps}
                    animate={isAnimatedMode}
                    isDrawing={isProjectDrawing}
                    paperStyle={project.paperStyle}
                    alt={previewTitle}
                    className="h-44 p-3"
                  />
                  <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {badgeLabel}
                  </span>
                </div>

                <div className="border-t border-[var(--border)] bg-[var(--bg-panel)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {previewTitle}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        {user?.photoURL && !avatarFailed ? (
                          <img
                            src={user.photoURL}
                            alt={authorName}
                            referrerPolicy="no-referrer"
                            onError={() => setAvatarFailed(true)}
                            className="h-4 w-4 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] font-bold text-white">
                            {authorName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate text-[11px] text-[var(--text-secondary)]">
                          {authorName}
                        </span>
                      </div>
                    </div>

                    <div className="pointer-events-none shrink-0">
                      <PulseHeart
                        liked={false}
                        count={0}
                        size={16}
                        corner={10}
                        likedColor="#ff4d6d"
                        idleColor="var(--text-secondary)"
                        pillColor="var(--bg-surface)"
                        textColor="var(--text-primary)"
                        label="Likes preview"
                      />
                    </div>
                  </div>

                  {caption.trim() && (
                    <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {caption.trim()}
                    </p>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-[var(--text-muted)]">
                    <span>
                      {project.width}×{project.height} · {project.frameCount}f
                    </span>
                    <span>Just now</span>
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
