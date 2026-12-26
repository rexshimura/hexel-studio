import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Radio, X } from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { spriteEngine } from '@/engine/spriteEngine'
import { drawCleanHighlighterPath } from '@/engine/wiggleRenderer'
import {
  getCollabRoom,
  getCollabRoomIdFromUrl,
  leaveCollabPresence,
  parseActionPayload,
  parseRasterPayload,
  parseWigglePayload,
  recordJoinedCollabRoom,
  runAsRemoteCollab,
  setCollabRoomActive,
  subscribeCollabPresence,
  subscribeCollabRoom,
  subscribeCollabStrokes,
  wigglePayloadToStroke,
} from '@/io/collabSession'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'

interface CollabManagerProps {
  user: UserProfile | null
  onBackToProjects?: () => void
}

export function CollabManager({ user, onBackToProjects }: CollabManagerProps) {
  const room = useCollabStore((s) => s.room)
  const others = useCollabStore((s) => s.others)
  const endedNotice = useCollabStore((s) => s.endedNotice)
  const leaveConfirmOpen = useCollabStore((s) => s.leaveConfirmOpen)
  const pendingLeaveAction = useCollabStore((s) => s.pendingLeaveAction)
  const setRoom = useCollabStore((s) => s.setRoom)
  const setOthers = useCollabStore((s) => s.setOthers)
  const setEndedNotice = useCollabStore((s) => s.setEndedNotice)
  const cancelLeaveConfirm = useCollabStore((s) => s.cancelLeaveConfirm)
  const reset = useCollabStore((s) => s.reset)
  const [leavingBusy, setLeavingBusy] = useState(false)
  const appliedStrokeIdsRef = useRef<Set<string>>(new Set())

  const stripCollabQueryParam = () => {
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('collab')) {
        url.searchParams.delete('collab')
        window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash)
      }
    } catch {
      // Ignore
    }
  }

  // Auto-join room when opening a ?collab=ROOM_ID link
  useEffect(() => {
    const urlRoomId = getCollabRoomIdFromUrl()
    if (!urlRoomId || !user || user.provider !== 'google') return
    if (useCollabStore.getState().room?.id === urlRoomId) return

    let cancelled = false
    void getCollabRoom(urlRoomId).then((meta) => {
      if (cancelled) return
      if (!meta || !meta.active) {
        stripCollabQueryParam()
        setEndedNotice('expired')
        return
      }
      const s = useEditorStore.getState()
      // Match the host's canvas dimensions/mode when joining as a guest
      if (meta.ownerUid !== user.uid) {
        recordJoinedCollabRoom(user.uid, meta.id)
        if (
          s.width !== meta.width ||
          s.height !== meta.height ||
          s.studioMode !== meta.studioMode
        ) {
          s.newDocument(meta.width, meta.height, {
            studioMode: meta.studioMode,
            paperStyle: meta.paperStyle,
            name: meta.name,
          })
        } else {
          s.setPaperStyle(meta.paperStyle)
          s.setFps(meta.fps)
        }
      }
      setRoom(meta)
    })

    return () => {
      cancelled = true
    }
  }, [user, setRoom, setEndedNotice])

  // Subscribe to room metadata, live cursor presence, and incoming strokes
  useEffect(() => {
    if (!room?.id || !user || user.provider !== 'google') {
      setOthers([])
      return
    }
    const roomId = room.id
    const ownerUid = room.ownerUid
    const myUid = user.uid
    const isHost = ownerUid === myUid
    appliedStrokeIdsRef.current = new Set()

    const unsubRoom = subscribeCollabRoom(roomId, (nextMeta) => {
      if (!nextMeta || !nextMeta.active) {
        stripCollabQueryParam()
        setRoom(null)
        setOthers([])
        if (!isHost) {
          setEndedNotice('ended')
        }
        return
      }
      setRoom(nextMeta)
    })

    const unsubPresence = subscribeCollabPresence(roomId, myUid, (others) => {
      setOthers(others)
    })

    const unsubStrokes = subscribeCollabStrokes(roomId, (ev) => {
      if (ev.senderUid === myUid) return
      if (appliedStrokeIdsRef.current.has(ev.id)) return
      appliedStrokeIdsRef.current.add(ev.id)

      if (ev.kind === 'action') {
        const action = parseActionPayload(ev.payloadJson)
        if (!action) return
        runAsRemoteCollab(() => {
          const st = useEditorStore.getState()
          const targetF = (idx: number) => st.frames[idx] ?? st.frames[st.frames.length - 1]
          switch (action.type) {
            case 'add-frame':
              st.addFrame()
              break
            case 'duplicate-frame': {
              const f = targetF(action.frameIndex)
              if (f) st.duplicateFrame(f.id)
              break
            }
            case 'delete-frame': {
              const f = st.frames[action.frameIndex]
              if (f && st.frames.length > 1) st.deleteFrame(f.id)
              break
            }
            case 'add-layer': {
              const f = targetF(action.frameIndex)
              if (f) {
                const prevActive = st.activeFrameId
                useEditorStore.setState({ activeFrameId: f.id })
                useEditorStore.getState().addLayer(action.name)
                useEditorStore.setState({ activeFrameId: prevActive })
              }
              break
            }
            case 'duplicate-layer': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l) {
                const prevActive = st.activeFrameId
                useEditorStore.setState({ activeFrameId: f.id })
                useEditorStore.getState().duplicateLayer(l.id)
                useEditorStore.setState({ activeFrameId: prevActive })
              }
              break
            }
            case 'delete-layer': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l && f.layers.length > 1) {
                const prevActive = st.activeFrameId
                useEditorStore.setState({ activeFrameId: f.id })
                useEditorStore.getState().deleteLayer(l.id)
                useEditorStore.setState({ activeFrameId: prevActive })
              }
              break
            }
            case 'clear-layer': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l) {
                spriteEngine.clearLayer(l.id)
                useEditorStore.setState((prev) => ({
                  wiggleStrokes: prev.wiggleStrokes.filter(
                    (w) => !(w.frameId === f.id && w.layerId === l.id)
                  ),
                  renderTick: prev.renderTick + 1,
                }))
              }
              break
            }
            case 'set-layer-png': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l && typeof action.dataUrl === 'string' && action.dataUrl.startsWith('data:image/png;base64,')) {
                const img = new Image()
                img.onload = () => {
                  const ctx = spriteEngine.getContext(l.id)
                  ctx.clearRect(0, 0, spriteEngine.width, spriteEngine.height)
                  ctx.drawImage(img, 0, 0, spriteEngine.width, spriteEngine.height)
                  useEditorStore.getState().bumpRender()
                }
                img.src = action.dataUrl
              }
              break
            }
            case 'set-layer-over-png': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l && typeof action.dataUrl === 'string' && action.dataUrl.startsWith('data:image/png;base64,')) {
                const img = new Image()
                img.onload = () => {
                  const ctx = spriteEngine.getOverContext(l.id)
                  ctx.clearRect(0, 0, spriteEngine.width, spriteEngine.height)
                  ctx.drawImage(img, 0, 0, spriteEngine.width, spriteEngine.height)
                  useEditorStore.getState().bumpRender()
                }
                img.src = action.dataUrl
              }
              break
            }
            case 'wiggle-replace-layer': {
              const f = targetF(action.frameIndex)
              const l = f?.layers[action.layerIndex]
              if (f && l) {
                const nextLayerWiggles = action.strokes.map((p) =>
                  wigglePayloadToStroke(p, f.id, l.id)
                )
                useEditorStore.setState((prev) => ({
                  wiggleStrokes: [
                    ...prev.wiggleStrokes.filter(
                      (w) => !(w.frameId === f.id && w.layerId === l.id)
                    ),
                    ...nextLayerWiggles,
                  ],
                  renderTick: prev.renderTick + 1,
                }))
              }
              break
            }
          }
        })
        return
      }

      const s = useEditorStore.getState()
      // Ensure target frame exists (without echoing back)
      if (useEditorStore.getState().frames.length <= ev.frameIndex) {
        runAsRemoteCollab(() => {
          while (useEditorStore.getState().frames.length <= ev.frameIndex) {
            useEditorStore.getState().addFrame()
          }
        })
      }
      const framesNow = useEditorStore.getState().frames
      const targetFrame = framesNow[ev.frameIndex] ?? framesNow[0]
      if (!targetFrame) return
      const targetLayer = targetFrame.layers[ev.layerIndex] ?? targetFrame.layers[0]
      if (!targetLayer) return

      if (ev.kind === 'wiggle') {
        const payload = parseWigglePayload(ev.payloadJson)
        if (!payload) return
        const exists = s.wiggleStrokes.some((w) => w.id === payload.id)
        if (!exists) {
          const stroke = wigglePayloadToStroke(payload, targetFrame.id, targetLayer.id)
          useEditorStore.setState((prev) => ({
            wiggleStrokes: prev.wiggleStrokes.some((w) => w.id === stroke.id)
              ? prev.wiggleStrokes
              : [...prev.wiggleStrokes, stroke],
            renderTick: prev.renderTick + 1,
          }))
        }
        return
      }

      if (ev.kind === 'raster') {
        const payload = parseRasterPayload(ev.payloadJson)
        if (!payload || payload.points.length === 0) return
        const pts = payload.points
        const erase = payload.tool === 'eraser'
        if (!erase && payload.penType === 'highlighter') {
          const ctx = spriteEngine.getContext(targetLayer.id)
          drawCleanHighlighterPath(
            ctx,
            pts,
            payload.size,
            payload.color,
            payload.opacity,
            payload.highlighterTip
          )
        } else if (!erase && payload.brushMode === 'smooth') {
          for (let i = 0; i < pts.length; i += 1) {
            const p0 = i === 0 ? pts[0] : pts[i - 1]
            const p1 = pts[i]
            spriteEngine.drawPenSegment(
              targetLayer.id,
              p0.x,
              p0.y,
              p1.x,
              p1.y,
              payload.size,
              payload.color,
              payload.penType,
              1,
              payload.opacity
            )
          }
        } else {
          for (let i = 0; i < pts.length; i += 1) {
            const p0 = i === 0 ? pts[0] : pts[i - 1]
            const p1 = pts[i]
            spriteEngine.drawStrokeSegment(
              targetLayer.id,
              p0.x,
              p0.y,
              p1.x,
              p1.y,
              payload.size,
              payload.color,
              payload.brushMode,
              erase,
              payload.eraserMode,
              payload.opacity
            )
          }
        }
        useEditorStore.getState().bumpRender()
      }
    })

    const onBeforeUnload = () => {
      leaveCollabPresence(roomId, myUid)
      if (isHost) {
        void setCollabRoomActive(roomId, false).catch(() => {})
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', onBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('pagehide', onBeforeUnload)
      leaveCollabPresence(roomId, myUid)
      unsubRoom?.()
      unsubPresence?.()
      unsubStrokes?.()
    }
  }, [room?.id, room?.ownerUid, user, setRoom, setOthers, setEndedNotice])

  const isHost = Boolean(room && user && room.ownerUid === user.uid)

  // Auto-close host's live session after 10 minutes if alone
  useEffect(() => {
    if (!room?.id || !room.active || !user || !isHost) return
    if (others.length > 0) return

    const MAX_SOLO_MS = 10 * 60 * 1000
    const elapsed = Date.now() - (room.createdAt || Date.now())
    const remaining = Math.max(0, MAX_SOLO_MS - elapsed)

    const timer = window.setTimeout(() => {
      const latest = useCollabStore.getState()
      if (!latest.room || latest.room.id !== room.id || !latest.room.active) return
      if (latest.others.length > 0) return
      leaveCollabPresence(room.id, user.uid)
      void setCollabRoomActive(room.id, false).catch(() => {})
      stripCollabQueryParam()
      latest.setRoom(null)
      latest.setOthers([])
      latest.setEndedNotice('idle-closed')
    }, remaining)

    return () => window.clearTimeout(timer)
  }, [room?.id, room?.active, room?.createdAt, user, isHost, others.length])

  const handleConfirmLeave = async () => {
    const action = pendingLeaveAction
    setLeavingBusy(true)
    try {
      if (room && user) {
        leaveCollabPresence(room.id, user.uid)
        if (isHost) {
          await setCollabRoomActive(room.id, false).catch(() => {})
        }
      }
      stripCollabQueryParam()
      reset()
      action?.()
    } finally {
      setLeavingBusy(false)
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      {endedNotice && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={() => setEndedNotice(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Live session ended"
            className="animate-modal-pop-in relative w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEndedNotice(null)}
              className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
              <Radio className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {endedNotice === 'expired'
                ? 'Live session expired'
                : endedNotice === 'idle-closed'
                  ? 'Live session auto-closed'
                  : 'Live session ended'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {endedNotice === 'expired'
                ? 'This live collaboration link has expired or been closed by the host. Ask them for a new link to collaborate again.'
                : endedNotice === 'idle-closed'
                  ? 'Your live session ran for over 10 minutes with no other collaborators, so it was automatically closed.'
                  : 'The host ended this live collaboration session. Ask them to share a new link to collaborate again.'}
            </p>
            <button
              type="button"
              onClick={() => {
                const wasIdle = endedNotice === 'idle-closed'
                setEndedNotice(null)
                if (!wasIdle) onBackToProjects?.()
              }}
              className="mt-5 flex h-10 w-full items-center justify-center rounded-xl bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              {endedNotice === 'idle-closed' ? 'Keep Drawing' : 'Back to Projects'}
            </button>
          </div>
        </div>
      )}

      {leaveConfirmOpen && (
        <div
          className="animate-modal-backdrop-in fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          onClick={cancelLeaveConfirm}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isHost ? 'End live session' : 'Leave live session'}
            className="animate-modal-pop-in relative w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#22c55e]/35 bg-[#22c55e]/12 text-[#22c55e]">
                <Radio className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {isHost ? 'End live session?' : 'Leave live session?'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  {isHost
                    ? 'Returning to Projects will end this live collaboration session for all collaborators and expire the invite link.'
                    : 'Returning to Projects will disconnect you from this live collaboration session.'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={leavingBusy}
                onClick={cancelLeaveConfirm}
                className="h-9 rounded-xl border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Keep Live Going
              </button>
              <button
                type="button"
                disabled={leavingBusy}
                onClick={() => void handleConfirmLeave()}
                className="h-9 rounded-xl bg-[#ef4444] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#dc2626] disabled:opacity-50"
              >
                {leavingBusy
                  ? 'Leaving…'
                  : isHost
                    ? 'End & Return'
                    : 'Leave Session'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  )
}
