import { useState } from 'react'
import { Check, Copy, Link2, Loader2, Radio, Users, X } from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { spriteEngine } from '@/engine/spriteEngine'
import {
  buildCollabShareUrl,
  createCollabRoom,
  getCollaboratorColor,
  leaveCollabPresence,
  publishCollabStrokeAsync,
  setCollabRoomActive,
} from '@/io/collabSession'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'

function isCanvasEmpty(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return true
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) return false
  }
  return true
}

function encodeCanvasUnderLimit(canvas: HTMLCanvasElement, maxLen = 54_000): string | null {
  if (isCanvasEmpty(canvas)) return null
  let dataUrl = canvas.toDataURL('image/png')
  if (dataUrl.length <= maxLen) return dataUrl

  const scales = [0.75, 0.5, 0.35, 0.25]
  for (const scale of scales) {
    const tmp = document.createElement('canvas')
    tmp.width = Math.max(1, Math.round(canvas.width * scale))
    tmp.height = Math.max(1, Math.round(canvas.height * scale))
    const tCtx = tmp.getContext('2d')!
    tCtx.imageSmoothingEnabled = true
    tCtx.drawImage(canvas, 0, 0, tmp.width, tmp.height)
    dataUrl = tmp.toDataURL('image/png')
    if (dataUrl.length <= maxLen) return dataUrl
  }
  return null
}

async function seedExistingProjectIntoRoom(roomId: string, ownerUid: string): Promise<void> {
  const s = useEditorStore.getState()
  // Use strictly increasing timestamps strictly before "now" so live strokes always replay after
  let seqTs = Date.now() - 10_000
  const nextTs = () => {
    seqTs += 1
    return seqTs
  }

  // 1. Ensure extra frames exist on joiner
  for (let fi = 1; fi < s.frames.length; fi++) {
    await publishCollabStrokeAsync(roomId, {
      senderUid: ownerUid,
      frameIndex: fi,
      layerIndex: 0,
      kind: 'action',
      payload: { type: 'add-frame' },
      createdAt: nextTs(),
    })
  }

  // 2. Ensure extra layers exist per frame & upload non-empty raster/over canvases + wiggle strokes
  for (let fi = 0; fi < s.frames.length; fi++) {
    const frame = s.frames[fi]
    for (let li = 1; li < frame.layers.length; li++) {
      await publishCollabStrokeAsync(roomId, {
        senderUid: ownerUid,
        frameIndex: fi,
        layerIndex: li,
        kind: 'action',
        payload: { type: 'add-layer', frameIndex: fi, name: frame.layers[li].name },
        createdAt: nextTs(),
      })
    }

    for (let li = 0; li < frame.layers.length; li++) {
      const layer = frame.layers[li]
      const baseCanvas = spriteEngine.ensureLayer(layer.id)
      const baseUrl = encodeCanvasUnderLimit(baseCanvas)
      if (baseUrl) {
        await publishCollabStrokeAsync(roomId, {
          senderUid: ownerUid,
          frameIndex: fi,
          layerIndex: li,
          kind: 'action',
          payload: { type: 'set-layer-png', frameIndex: fi, layerIndex: li, dataUrl: baseUrl },
          createdAt: nextTs(),
        })
      }

      const overCanvas = spriteEngine.getOverCanvas(layer.id)
      if (overCanvas) {
        const overUrl = encodeCanvasUnderLimit(overCanvas)
        if (overUrl) {
          await publishCollabStrokeAsync(roomId, {
            senderUid: ownerUid,
            frameIndex: fi,
            layerIndex: li,
            kind: 'action',
            payload: { type: 'set-layer-over-png', frameIndex: fi, layerIndex: li, dataUrl: overUrl },
            createdAt: nextTs(),
          })
        }
      }

      const layerWiggles = s.wiggleStrokes.filter(
        (w) => w.frameId === frame.id && w.layerId === layer.id
      )
      for (const w of layerWiggles) {
        await publishCollabStrokeAsync(roomId, {
          senderUid: ownerUid,
          frameIndex: fi,
          layerIndex: li,
          kind: 'wiggle',
          payload: {
            id: w.id,
            style: w.style,
            tip: w.tip,
            color: w.color,
            size: w.size,
            opacity: w.opacity,
            points: w.points.map((p) => ({
              x: Math.round(p.x * 10) / 10,
              y: Math.round(p.y * 10) / 10,
            })),
            ...(w.over ? { over: true } : {}),
          },
          createdAt: nextTs(),
        })
      }
    }
  }
}

interface CollabModalProps {
  user: UserProfile | null
  onOpenAuth: () => void
}

export function CollabModal({ user, onOpenAuth }: CollabModalProps) {
  const open = useCollabStore((s) => s.modalOpen)
  const room = useCollabStore((s) => s.room)
  const others = useCollabStore((s) => s.others)
  const busy = useCollabStore((s) => s.busy)
  const error = useCollabStore((s) => s.error)
  const setModalOpen = useCollabStore((s) => s.setModalOpen)
  const setRoom = useCollabStore((s) => s.setRoom)
  const setBusy = useCollabStore((s) => s.setBusy)
  const setError = useCollabStore((s) => s.setError)
  const reset = useCollabStore((s) => s.reset)

  const [copied, setCopied] = useState(false)

  if (!open) return null

  const projectId = useEditorStore.getState().projectId
  const shareUrl = room ? buildCollabShareUrl(projectId, room.id) : ''
  const isHost = Boolean(room && user && room.ownerUid === user.uid)

  const handleStart = async () => {
    if (!user || user.provider !== 'google') {
      setModalOpen(false)
      onOpenAuth()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const s = useEditorStore.getState()
      const created = await createCollabRoom({
        ownerUid: user.uid,
        name: s.projectName || 'Untitled',
        studioMode: s.studioMode,
        paperStyle: s.paperStyle,
        width: s.width,
        height: s.height,
        fps: s.fps,
      })
      // Seed the host's existing frames, layers, raster PNGs, and wiggle strokes into the room
      await seedExistingProjectIntoRoom(created.id, user.uid)
      setRoom(created)
      const url = buildCollabShareUrl(s.projectId, created.id)
      window.history.replaceState(null, '', url)
      try {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
      } catch {
        // Ignore clipboard errors
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not start live session. Make sure you are signed in.'
      )
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore
    }
  }

  const handleLeaveOrStop = async () => {
    if (!room || !user) {
      reset()
      return
    }
    setBusy(true)
    try {
      leaveCollabPresence(room.id, user.uid)
      if (isHost) {
        await setCollabRoomActive(room.id, false).catch(() => {})
      }
      const cleanUrl = window.location.pathname
      window.history.replaceState(null, '', cleanUrl)
      reset()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="animate-modal-backdrop-in fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={() => setModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Live Collaboration"
        className="animate-modal-pop-in w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Radio
                className={`h-4 w-4 ${room?.active ? 'text-[#22c55e]' : 'text-[var(--text-muted)]'}`}
              />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Live Collaboration
              </h2>
              {room?.active && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-semibold text-[#22c55e]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
                  Live
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Draw together in real time — friends see your cursor and strokes live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close live collaboration modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
            {error}
          </p>
        )}

        {!room ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Start a room to get a shareable link. Anyone signed into Hexel with the link can join
              and draw with you live.
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStart()}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Starting room…</span>
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4" />
                  <span>{user?.provider === 'google' ? 'Start Live Session' : 'Sign in to start'}</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Share Link */}
            <div>
              <span className="mb-1.5 block text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Invite link
              </span>
              <div className="flex items-center gap-2">
                <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate text-xs text-[var(--text-primary)]">{shareUrl}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Active participants */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                <Users className="h-3 w-3" />
                <span>In this room ({others.length + 1})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {user && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 pr-2.5 pl-1.5 text-xs text-[var(--text-primary)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: getCollaboratorColor(user.uid) }}
                    />
                    <span className="font-medium">{user.name}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">(you)</span>
                  </div>
                )}
                {others.map((p) => (
                  <div
                    key={p.uid}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] py-1 pr-2.5 pl-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="font-medium">{p.name}</span>
                    <span className="rounded bg-[var(--bg-panel)] px-1 py-0.5 text-[9px] font-semibold tabular-nums text-[var(--text-muted)]">
                      F{p.activeFrameIndex + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLeaveOrStop()}
                className="h-8 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 text-xs font-semibold text-[#ef4444] transition-colors hover:bg-[#ef4444]/20 disabled:opacity-50"
              >
                {isHost ? 'Stop live session' : 'Leave session'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
