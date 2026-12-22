import { useEffect, useRef } from 'react'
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
  runAsRemoteCollab,
  subscribeCollabPresence,
  subscribeCollabRoom,
  subscribeCollabStrokes,
  wigglePayloadToStroke,
} from '@/io/collabSession'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'

interface CollabManagerProps {
  user: UserProfile | null
}

export function CollabManager({ user }: CollabManagerProps) {
  const room = useCollabStore((s) => s.room)
  const setRoom = useCollabStore((s) => s.setRoom)
  const setOthers = useCollabStore((s) => s.setOthers)
  const appliedStrokeIdsRef = useRef<Set<string>>(new Set())

  // Auto-join room when opening a ?collab=ROOM_ID link
  useEffect(() => {
    const urlRoomId = getCollabRoomIdFromUrl()
    if (!urlRoomId || !user || user.provider !== 'google') return
    if (useCollabStore.getState().room?.id === urlRoomId) return

    let cancelled = false
    void getCollabRoom(urlRoomId).then((meta) => {
      if (cancelled || !meta || !meta.active) return
      const s = useEditorStore.getState()
      // Match the host's canvas dimensions/mode when joining as a guest
      if (meta.ownerUid !== user.uid) {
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
  }, [user, setRoom])

  // Subscribe to room metadata, live cursor presence, and incoming strokes
  useEffect(() => {
    if (!room?.id || !user || user.provider !== 'google') {
      setOthers([])
      return
    }
    const roomId = room.id
    const myUid = user.uid
    appliedStrokeIdsRef.current = new Set()

    const unsubRoom = subscribeCollabRoom(roomId, (nextMeta) => {
      if (!nextMeta || !nextMeta.active) {
        setRoom(null)
        setOthers([])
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
                  ctx.drawImage(img, 0, 0)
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
    }
    window.addEventListener('beforeunload', onBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      leaveCollabPresence(roomId, myUid)
      unsubRoom?.()
      unsubPresence?.()
      unsubStrokes?.()
    }
  }, [room?.id, user, setRoom, setOthers])

  return null
}
