import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  Layers,
  LocateFixed,
  MousePointer2,
  Pipette,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import type { UserProfile } from '@/components/AuthModal'
import { publishCollabPresence, publishCollabStroke } from '@/io/collabSession'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'
import { recordDrawingStreak } from '@/io/dailyRewards'
import { auth } from '@/lib/firebase'
import { drawCleanHighlighterPath, drawWigglePath } from '@/engine/wiggleRenderer'
import { PAPER_PRESETS, type HighlighterTip, type PenType, type SelectionRect, type WigglePenStyle, type WiggleStroke } from '@/types'

function distToSegment(px: number, py: number, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0
  const dy = y1 - y0
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x0, py - y0)
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq))
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))
}

function eraseWiggleStrokesAlongSegment(
  strokes: WiggleStroke[],
  frameId: string,
  layerId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  eraserRadius: number
): { next: WiggleStroke[]; changed: boolean } {
  let changed = false
  const next: WiggleStroke[] = []
  let splitCounter = 0

  for (const s of strokes) {
    if (s.frameId !== frameId || s.layerId !== layerId) {
      next.push(s)
      continue
    }
    const r = eraserRadius + Math.max(2, s.size * 0.55)
    let cur: Array<{ x: number; y: number }> = []
    let strokeTouched = false
    const chunks: Array<Array<{ x: number; y: number }>> = []

    for (const pt of s.points) {
      if (distToSegment(pt.x, pt.y, x0, y0, x1, y1) <= r) {
        strokeTouched = true
        if (cur.length > 0) {
          chunks.push(cur)
          cur = []
        }
      } else {
        cur.push(pt)
      }
    }
    if (cur.length > 0) chunks.push(cur)

    if (!strokeTouched) {
      next.push(s)
    } else {
      changed = true
      chunks.forEach((pts, idx) => {
        if (pts.length > 0) {
          next.push({
            ...s,
            id: idx === 0 ? s.id : `${s.id}_e${Date.now()}_${splitCounter++}`,
            points: pts,
          })
        }
      })
    }
  }
  return { next, changed }
}
import { applyToneToCanvas } from '@/utils/toneAdjust'

function getWiggleStyle(pen: PenType): WigglePenStyle | null {
  switch (pen) {
    case 'wiggle-solid':
      return 'solid'
    case 'wiggle-ink':
      return 'ink'
    case 'wiggle-paintbrush':
      return 'paintbrush'
    case 'wiggle-highlighter':
      return 'highlighter'
    case 'wiggle-graphite':
      return 'graphite'
    case 'wiggle-crayon':
      return 'crayon'
    default:
      return null
  }
}

interface ViewportProps {
  user?: UserProfile | null
}

export function Viewport({ user = null }: ViewportProps) {
  const collabRoom = useCollabStore((s) => s.room)
  const collabOthers = useCollabStore((s) => s.others)
  const collabRasterPointsRef = useRef<{
    tool: 'pencil' | 'eraser'
    points: Array<{ x: number; y: number }>
    lastFlushAt: number
  } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wiggleCanvasRef = useRef<HTMLCanvasElement>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const activeWiggleRef = useRef<{
    points: Array<{ x: number; y: number }>
    style: WigglePenStyle
    tip: HighlighterTip
    color: string
    size: number
    opacity: number
    layerId: string
  } | null>(null)
  const activeHighlighterRef = useRef<{
    points: Array<{ x: number; y: number }>
    tip: HighlighterTip
    color: string
    size: number
    opacity: number
    layerId: string
    snapshot: ImageData
  } | null>(null)
  const wiggleEraseBeforeRef = useRef<WiggleStroke[] | null>(null)
  const wiggleEraseChangedRef = useRef(false)
  const wiggleResizeRef = useRef<{
    before: WiggleStroke[]
    startRect: SelectionRect
    matchedIds: Set<string>
  } | null>(null)
  const [boilFrame, setBoilFrame] = useState(0)

  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const projectId = useEditorStore((s) => s.projectId)
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const activeLayerId = useEditorStore((s) => s.activeLayerId)
  const tool = useEditorStore((s) => s.tool)
  const studioMode = useEditorStore((s) => s.studioMode)
  const penType = useEditorStore((s) => s.penType)
  const highlighterTip = useEditorStore((s) => s.highlighterTip)
  const paintBrushTip = useEditorStore((s) => s.paintBrushTip)
  const sprayCap = useEditorStore((s) => s.sprayCap)
  const sprayStrength = useEditorStore((s) => s.sprayStrength)
  const wiggleStrokes = useEditorStore((s) => s.wiggleStrokes)
  const addWiggleStroke = useEditorStore((s) => s.addWiggleStroke)
  const setWiggleStrokesLive = useEditorStore((s) => s.setWiggleStrokesLive)
  const commitWiggleEraseHistory = useEditorStore((s) => s.commitWiggleEraseHistory)
  const paperStyle = useEditorStore((s) => s.paperStyle)
  const color = useEditorStore((s) => s.color)
  const brushSize = useEditorStore((s) => s.brushSize)
  const brushOpacity = useEditorStore((s) => s.brushOpacity)
  const smudgeStrength = useEditorStore((s) => s.smudgeStrength)
  const smudgeHardness = useEditorStore((s) => s.smudgeHardness)
  const brushMode = useEditorStore((s) => s.brushMode)
  const eraserMode = useEditorStore((s) => s.eraserMode)
  const shapeFilled = useEditorStore((s) => s.shapeFilled)
  const rightClickErase = useEditorStore((s) => s.rightClickErase)
  const zoom = useEditorStore((s) => s.zoom)
  const panX = useEditorStore((s) => s.panX)
  const panY = useEditorStore((s) => s.panY)
  const showGrid = useEditorStore((s) => s.showGrid)
  const onionSkin = useEditorStore((s) => s.onionSkin)
  const renderTick = useEditorStore((s) => s.renderTick)
  const cursorPos = useEditorStore((s) => s.cursorPos)

  const setZoom = useEditorStore((s) => s.setZoom)
  const setPan = useEditorStore((s) => s.setPan)
  const resetView = useEditorStore((s) => s.resetView)
  const setColor = useEditorStore((s) => s.setColor)
  const addPaletteColor = useEditorStore((s) => s.addPaletteColor)
  const addLayer = useEditorStore((s) => s.addLayer)
  const setTool = useEditorStore((s) => s.setTool)
  const returnToPreviousTool = useEditorStore((s) => s.returnToPreviousTool)
  const setBrushSize = useEditorStore((s) => s.setBrushSize)
  const setOnionSkin = useEditorStore((s) => s.setOnionSkin)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const addFrame = useEditorStore((s) => s.addFrame)
  const duplicateFrame = useEditorStore((s) => s.duplicateFrame)
  const deleteFrame = useEditorStore((s) => s.deleteFrame)
  const flipActiveLayer = useEditorStore((s) => s.flipActiveLayer)
  const clearActiveLayer = useEditorStore((s) => s.clearActiveLayer)

  // Live 7 FPS hand-drawn line boil animation loop for Wiggle Pen strokes
  const frameWiggles = useMemo(
    () => wiggleStrokes.filter((s) => s.frameId === activeFrameId),
    [wiggleStrokes, activeFrameId]
  )

  useEffect(() => {
    if (frameWiggles.length === 0) return
    const id = window.setInterval(() => {
      setBoilFrame((f) => (f + 1) % 3)
    }, 140)
    return () => window.clearInterval(id)
  }, [frameWiggles.length])

  useEffect(() => {
    const wc = wiggleCanvasRef.current
    if (!wc) return
    if (wc.width !== width || wc.height !== height) {
      wc.width = width
      wc.height = height
    }
    const wCtx = wc.getContext('2d')!
    wCtx.clearRect(0, 0, width, height)

    // Render onion-skinned wiggle strokes from previous / next frames (matching pixel onion skin tints)
    if (onionSkin && frames.length > 1) {
      const idx = frames.findIndex((f) => f.id === activeFrameId)
      const prevFrame = idx > 0 ? frames[idx - 1] : null
      const nextFrame = idx >= 0 && idx < frames.length - 1 ? frames[idx + 1] : null

      const drawOnionWiggles = (targetFrame: (typeof frames)[number], tint: string, alpha: number) => {
        const layerMap = new Map(targetFrame.layers.map((l) => [l.id, l]))
        wiggleStrokes
          .filter((s) => s.frameId === targetFrame.id)
          .forEach((stroke, sIdx) => {
            const layer = layerMap.get(stroke.layerId)
            if (!layer || !layer.visible) return
            drawWigglePath(
              wCtx,
              stroke.points,
              stroke.size,
              tint,
              alpha * layer.opacity,
              boilFrame,
              sIdx * 17.3 + 7.1,
              stroke.style ?? 'solid',
              stroke.tip ?? 'round'
            )
          })
      }

      if (prevFrame) drawOnionWiggles(prevFrame, '#ef4444', 0.28)
      if (nextFrame) drawOnionWiggles(nextFrame, '#38bdf8', 0.22)
    }

    // Committed frame wiggles are now composited INLINE in exact layer z-order inside compositeLayers().
    // This overlay canvas renders only onion-skin wiggles and the live in-progress wiggle stroke.
    if (activeWiggleRef.current) {
      const aw = activeWiggleRef.current
      drawWigglePath(wCtx, aw.points, aw.size, aw.color, aw.opacity, boilFrame, 999, aw.style, aw.tip)
    }
  }, [wiggleStrokes, onionSkin, frames, activeFrameId, boilFrame, width, height])
  const setCursorPos = useEditorStore((s) => s.setCursorPos)
  const bumpRender = useEditorStore((s) => s.bumpRender)
  const syncHistoryFlags = useEditorStore((s) => s.syncHistoryFlags)

  const [isPanning, setIsPanning] = useState(false)
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchGestureRef = useRef<{
    startDist: number
    startZoom: number
    startMidX: number
    startMidY: number
    startPanX: number
    startPanY: number
    startedAt: number
    maxPointers: number
    moved: boolean
  } | null>(null)

  // Auto-fit canvas neatly on phone-sized viewports
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 768) return
    const raf = window.requestAnimationFrame(() => {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.width < 10 || rect.height < 10) return
      const pad = 20
      const fitZoom = Math.min((rect.width - pad) / width, (rect.height - pad) / height)
      const clamped = Math.max(0.2, Math.min(48, Math.round(fitZoom * 100) / 100))
      useEditorStore.getState().setZoom(clamped)
      useEditorStore.getState().setPan(0, 0)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [projectId, width, height])

  // Broadcast cursor position across the entire window (including tools, layers, and frames)
  useEffect(() => {
    if (!collabRoom?.active || !user || user.provider !== 'google') return
    const onWinMove = (e: PointerEvent) => {
      const canvasEl = canvasRef.current
      if (!canvasEl) return
      const rect = canvasEl.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const cx = ((e.clientX - rect.left) / rect.width) * width
      const cy = ((e.clientY - rect.top) / rect.height) * height
      const s = useEditorStore.getState()
      const frameIdx = Math.max(0, s.frames.findIndex((f) => f.id === s.activeFrameId))
      publishCollabPresence(collabRoom.id, {
        uid: user.uid,
        name: user.name,
        photoURL: user.photoURL || '',
        x: cx,
        y: cy,
        activeFrameIndex: frameIdx,
        tool: s.tool,
        isDrawing: interactionRef.current.active && interactionRef.current.mode === 'draw',
      })
    }
    window.addEventListener('pointermove', onWinMove, { passive: true })
    return () => window.removeEventListener('pointermove', onWinMove)
  }, [collabRoom?.active, collabRoom?.id, user, width, height])

  // Broadcast frame switches immediately so peer timeline indicators stay instant
  useEffect(() => {
    if (!collabRoom?.active || !user || user.provider !== 'google') return
    const s = useEditorStore.getState()
    const frameIdx = Math.max(0, s.frames.findIndex((f) => f.id === activeFrameId))
    publishCollabPresence(
      collabRoom.id,
      {
        uid: user.uid,
        name: user.name,
        photoURL: user.photoURL || '',
        x: cursorPos?.x ?? width / 2,
        y: cursorPos?.y ?? height / 2,
        activeFrameIndex: frameIdx,
        tool: s.tool,
        isDrawing: false,
      },
      true
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFrameId, collabRoom?.active, collabRoom?.id])
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [selection, setSelection] = useState<SelectionRect | null>(null)
  const [applyToAllFrames, setApplyToAllFrames] = useState(false)
  const [rotationDeg, setRotationDeg] = useState(0)
  const [spotlightActive, setSpotlightActive] = useState(false)

  const selectionTone = useEditorStore((s) => s.selectionTone)
  const setSelectionActive = useEditorStore((s) => s.setSelectionActive)
  const resetSelectionTone = useEditorStore((s) => s.resetSelectionTone)
  const [brushClientPos, setBrushClientPos] = useState<{ x: number; y: number } | null>(null)
  const [eyedropperColor, setEyedropperColor] = useState<string | null>(null)
  const [showSizeBadge, setShowSizeBadge] = useState(false)
  const sizeBadgeTimerRef = useRef<number | null>(null)
  const floatingRef = useRef<{
    canvas: HTMLCanvasElement
    sourceCanvas: HTMLCanvasElement
    originRect: SelectionRect
    layerId: string
    layerIndex: number
    beforeSnapshot: ImageData
  } | null>(null)

  const spaceDownRef = useRef(false)

  type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w'

  const sprayHoldTimerRef = useRef<number | null>(null)
  const activePointedBrushRef = useRef<{
    points: Array<{ x: number; y: number }>
    color: string
    size: number
    opacity: number
    layerId: string
    snapshot: ImageData
  } | null>(null)
  const stopSprayHold = useCallback(() => {
    if (sprayHoldTimerRef.current !== null) {
      window.clearInterval(sprayHoldTimerRef.current)
      sprayHoldTimerRef.current = null
    }
  }, [])

  useEffect(() => stopSprayHold, [stopSprayHold])

  const interactionRef = useRef<{
    active: boolean
    mode:
      | 'draw'
      | 'shape'
      | 'move'
      | 'pan'
      | 'select-create'
      | 'select-drag'
      | 'select-resize'
      | 'select-rotate'
      | null
    resizeCorner?: ResizeCorner | null
    resizeStartRect?: SelectionRect | null
    rotateCenterX?: number
    rotateCenterY?: number
    rotateStartAngle?: number
    rotateBaseDeg?: number
    startX: number
    startY: number
    lastX: number
    lastY: number
    panStartX: number
    panStartY: number
    selStartX: number
    selStartY: number
    snapshot: ImageData | null
    groupSnapshots: Map<string, ImageData> | null
    groupLayerIds: string[]
    layerId: string | null
    erase: boolean
    lastTime: number
  }>({
    active: false,
    mode: null,
    resizeCorner: null,
    resizeStartRect: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    panStartX: 0,
    panStartY: 0,
    selStartX: 0,
    selStartY: 0,
    snapshot: null,
    groupSnapshots: null,
    groupLayerIds: [],
    layerId: null,
    erase: false,
    lastTime: 0,
  })

  const activeFrameIndex = frames.findIndex((f) => f.id === activeFrameId)
  const activeFrame = frames[activeFrameIndex] ?? frames[0]
  const activeLayer = activeFrame?.layers.find((l) => l.id === activeLayerId)

  const clearPreview = useCallback(() => {
    const pCanvas = previewCanvasRef.current
    if (!pCanvas) return
    pCanvas.getContext('2d')!.clearRect(0, 0, pCanvas.width, pCanvas.height)
  }, [])

  const drawFloatingPreview = useCallback(
    (rect: SelectionRect | null) => {
      const pCanvas = previewCanvasRef.current
      if (!pCanvas) return
      if (pCanvas.width !== width || pCanvas.height !== height) {
        pCanvas.width = width
        pCanvas.height = height
      }
      const pCtx = pCanvas.getContext('2d')!
      pCtx.clearRect(0, 0, width, height)
      if (floatingRef.current && rect) {
        pCtx.imageSmoothingEnabled = studioMode === 'drawing'
        pCtx.drawImage(
          floatingRef.current.canvas,
          Math.round(rect.x),
          Math.round(rect.y),
          Math.max(1, Math.round(rect.w)),
          Math.max(1, Math.round(rect.h))
        )
      }
    },
    [width, height, studioMode]
  )

  // Sync live 6-slider adjustments from RightPanel onto floating selection
  // (never clobber an active resize drag back to unresized sourceCanvas dimensions!)
  useEffect(() => {
    const fl = floatingRef.current
    if (!fl || !selection) return
    const targetW = Math.max(1, Math.round(selection.w))
    const targetH = Math.max(1, Math.round(selection.h))
    let base = fl.sourceCanvas
    if (base.width !== targetW || base.height !== targetH) {
      const scaled = document.createElement('canvas')
      scaled.width = targetW
      scaled.height = targetH
      const sCtx = scaled.getContext('2d')!
      sCtx.imageSmoothingEnabled = studioMode === 'drawing'
      sCtx.drawImage(base, 0, 0, targetW, targetH)
      base = scaled
    }
    fl.canvas = applyToneToCanvas(base, selectionTone)
    drawFloatingPreview(selection)
  }, [selectionTone, selection, studioMode, drawFloatingPreview])

  // Report floating selection presence to LayersPanel
  useEffect(() => {
    setSelectionActive(Boolean(floatingRef.current && selection))
    return () => {
      setSelectionActive(false)
    }
  }, [selection, setSelectionActive])

  const commitFloatingSelection = useCallback(() => {
    const fl = floatingRef.current
    if (!fl || !selection) {
      floatingRef.current = null
      setSelection(null)
      setRotationDeg(0)
      resetSelectionTone()
      setSelectionActive(false)
      clearPreview()
      return
    }
    spriteEngine.stampCanvasToLayer(fl.layerId, fl.canvas, selection.x, selection.y)
    spriteEngine.pushHistory(fl.layerId, fl.beforeSnapshot)

    // Optionally apply the exact same selection resize/move/color adjust to all other frames
    if (applyToAllFrames && frames.length > 1) {
      const origin = fl.originRect
      frames.forEach((frame) => {
        if (frame.id === activeFrameId) return
        const targetLayer = frame.layers[fl.layerIndex] ?? frame.layers[0]
        if (!targetLayer || targetLayer.locked) return
        const before = spriteEngine.snapshotLayer(targetLayer.id)
        const cut = spriteEngine.cutSelection(targetLayer.id, origin)
        const transformed = document.createElement('canvas')
        transformed.width = Math.max(1, Math.round(selection.w))
        transformed.height = Math.max(1, Math.round(selection.h))
        const tCtx = transformed.getContext('2d')!
        tCtx.imageSmoothingEnabled = studioMode === 'drawing'
        tCtx.drawImage(cut, 0, 0, transformed.width, transformed.height)
        const adjusted = applyToneToCanvas(transformed, selectionTone)
        spriteEngine.stampCanvasToLayer(targetLayer.id, adjusted, selection.x, selection.y)
        spriteEngine.pushHistory(targetLayer.id, before)
      })
    }

    floatingRef.current = null
    setSelection(null)
    setRotationDeg(0)
    resetSelectionTone()
    setSelectionActive(false)
    clearPreview()
    syncHistoryFlags()
    bumpRender()
  }, [
    selection,
    applyToAllFrames,
    frames,
    activeFrameId,
    studioMode,
    selectionTone,
    resetSelectionTone,
    setSelectionActive,
    clearPreview,
    syncHistoryFlags,
    bumpRender,
  ])

  const deleteFloatingSelection = useCallback(() => {
    const fl = floatingRef.current
    if (fl) {
      spriteEngine.pushHistory(fl.layerId, fl.beforeSnapshot)
      floatingRef.current = null
      syncHistoryFlags()
      bumpRender()
    }
    setSelection(null)
    resetSelectionTone()
    setSelectionActive(false)
    clearPreview()
  }, [clearPreview, syncHistoryFlags, bumpRender, resetSelectionTone, setSelectionActive])

  const liftSelectionToNewLayer = useCallback(() => {
    const fl = floatingRef.current
    if (!fl || !selection) return
    spriteEngine.pushHistory(fl.layerId, fl.beforeSnapshot)
    const newLayerId = addLayer('Selection')
    spriteEngine.stampCanvasToLayer(newLayerId, fl.canvas, selection.x, selection.y)
    floatingRef.current = null
    setSelection(null)
    setRotationDeg(0)
    resetSelectionTone()
    setSelectionActive(false)
    clearPreview()
    syncHistoryFlags()
    bumpRender()
  }, [selection, addLayer, clearPreview, syncHistoryFlags, bumpRender, resetSelectionTone, setSelectionActive])

  // Commit floating selection when switching tool/frame
  useEffect(() => {
    if (tool !== 'select' && floatingRef.current) {
      commitFloatingSelection()
    } else if (tool !== 'select' && selection) {
      setSelection(null)
    }
  }, [tool, activeFrameId])

  // Escape commits, Delete removes active floating selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return
      }
      if (e.code === 'Space') spaceDownRef.current = true
      if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setSpotlightActive(true)
      }
      if (e.key === 'Escape' && contextMenu) {
        e.preventDefault()
        setContextMenu(null)
        return
      }
      if (e.key === 'Escape' && selection) {
        e.preventDefault()
        commitFloatingSelection()
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && floatingRef.current && selection) {
        e.preventDefault()
        e.stopPropagation()
        deleteFloatingSelection()
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false
        setIsPanning(false)
      }
      if (e.key.toLowerCase() === 'f') {
        setSpotlightActive(false)
      }
    }
    const onWindowBlur = () => {
      spaceDownRef.current = false
      setIsPanning(false)
      setSpotlightActive(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [selection, contextMenu, commitFloatingSelection, deleteFloatingSelection])

  // Paint composited canvas (onion skin + active frame layers)
  const redrawMainCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !activeFrame) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, width, height)

    if (onionSkin && frames.length > 1) {
      const prevFrame = frames[activeFrameIndex - 1]
      const nextFrame = frames[activeFrameIndex + 1]
      if (prevFrame) {
        spriteEngine.compositeOnionSkin(ctx, prevFrame, '#ef4444', 0.28)
      }
      if (nextFrame) {
        spriteEngine.compositeOnionSkin(ctx, nextFrame, '#38bdf8', 0.22)
      }
    }

    spriteEngine.compositeLayers(ctx, activeFrame.layers, (layer, layerCtx, pass) => {
      if (frameWiggles.length === 0) return
      frameWiggles.forEach((stroke, idx) => {
        if (stroke.layerId !== layer.id) return
        const isOver = Boolean(stroke.over)
        if ((pass === 'over') !== isOver) return
        drawWigglePath(
          layerCtx,
          stroke.points,
          stroke.size,
          stroke.color,
          stroke.opacity * layer.opacity,
          boilFrame,
          idx * 17.3 + 7.1,
          stroke.style ?? 'solid',
          stroke.tip ?? 'round'
        )
      })
    })

    // Hold F: spotlight pixels matching active color, dim everything else
    if (spotlightActive) {
      const clean = color.replace('#', '')
      const full =
        clean.length === 3
          ? clean
              .split('')
              .map((c) => c + c)
              .join('')
          : clean.padEnd(6, '0').slice(0, 6)
      const tr = parseInt(full.slice(0, 2), 16)
      const tg = parseInt(full.slice(2, 4), 16)
      const tb = parseInt(full.slice(4, 6), 16)

      const img = ctx.getImageData(0, 0, width, height)
      const d = img.data
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue
        const match =
          Math.abs(d[i] - tr) <= 6 &&
          Math.abs(d[i + 1] - tg) <= 6 &&
          Math.abs(d[i + 2] - tb) <= 6
        if (!match) {
          d[i + 3] = Math.round(d[i + 3] * 0.12)
        }
      }
      ctx.putImageData(img, 0, 0)
    }
  }, [activeFrame, activeFrameIndex, frames, width, height, onionSkin, spotlightActive, color, frameWiggles, boilFrame])

  const rotateFloatingSelection = useCallback(
    (direction: 'cw' | 'ccw') => {
      if (!selection || !activeLayer) return

      // Lift selection first if not already lifted
      if (!floatingRef.current) {
        const before = spriteEngine.snapshotLayer(activeLayer.id)
        const lifted = spriteEngine.cutSelection(activeLayer.id, selection)
        const layerIndex = Math.max(0, activeFrame?.layers.findIndex((l) => l.id === activeLayer.id) ?? 0)
        floatingRef.current = {
          canvas: lifted,
          sourceCanvas: lifted,
          originRect: { ...selection },
          layerId: activeLayer.id,
          layerIndex,
          beforeSnapshot: before,
        }
        redrawMainCanvas()
      }

      const fl = floatingRef.current
      if (!fl) return

      const rotateCanvas = (src: HTMLCanvasElement) => {
        const out = document.createElement('canvas')
        out.width = src.height
        out.height = src.width
        const rCtx = out.getContext('2d')!
        rCtx.imageSmoothingEnabled = false
        rCtx.save()
        if (direction === 'cw') {
          rCtx.translate(out.width, 0)
          rCtx.rotate(Math.PI / 2)
        } else {
          rCtx.translate(0, out.height)
          rCtx.rotate(-Math.PI / 2)
        }
        rCtx.drawImage(src, 0, 0)
        rCtx.restore()
        return out
      }

      const rotated = rotateCanvas(fl.canvas)
      fl.canvas = rotated
      fl.sourceCanvas = rotateCanvas(fl.sourceCanvas)

      // Keep rotation centered around the previous selection center
      const cx = selection.x + selection.w / 2
      const cy = selection.y + selection.h / 2
      const nextRect: SelectionRect = {
        x: Math.round(cx - rotated.width / 2),
        y: Math.round(cy - rotated.height / 2),
        w: rotated.width,
        h: rotated.height,
      }
      setSelection(nextRect)
      drawFloatingPreview(nextRect)
    },
    [selection, activeLayer, redrawMainCanvas, drawFloatingPreview]
  )

  useEffect(() => {
    redrawMainCanvas()
  }, [redrawMainCanvas, renderTick])

  useEffect(() => {
    if (floatingRef.current && selection) {
      drawFloatingPreview(selection)
    }
  }, [selection, drawFloatingPreview])

  const getCanvasPoint = (e: React.PointerEvent): { x: number; y: number } => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    const rawX = ((e.clientX - rect.left) / rect.width) * width
    const rawY = ((e.clientY - rect.top) / rect.height) * height
    if (studioMode === 'pixel') {
      return { x: Math.floor(rawX) + 0.5, y: Math.floor(rawY) + 0.5 }
    }
    return { x: rawX, y: rawY }
  }

  const startFreeRotate = (e: React.PointerEvent) => {
    if (!selection || !activeLayer || activeLayer.locked) return
    e.stopPropagation()
    e.preventDefault()

    if (!floatingRef.current) {
      const before = spriteEngine.snapshotLayer(activeLayer.id)
      const lifted = spriteEngine.cutSelection(activeLayer.id, selection)
      const layerIndex = Math.max(0, activeFrame?.layers.findIndex((l) => l.id === activeLayer.id) ?? 0)
      floatingRef.current = {
        canvas: lifted,
        sourceCanvas: lifted,
        originRect: { ...selection },
        layerId: activeLayer.id,
        layerIndex,
        beforeSnapshot: before,
      }
      redrawMainCanvas()
      drawFloatingPreview(selection)
    }

    // Snapshot wiggle strokes inside the selection for live vector resizing
    // (if the active layer is in a group, include all unlocked layers in that group!)
    const allWiggles = useEditorStore.getState().wiggleStrokes
    const targetLayerIds = new Set<string>([activeLayer.id])
    if (activeLayer.groupId && activeFrame) {
      activeFrame.layers.forEach((l) => {
        if (l.groupId === activeLayer.groupId && !l.locked) targetLayerIds.add(l.id)
      })
    }
    const matchedIds = new Set<string>()
    for (const w of allWiggles) {
      if (w.frameId !== activeFrameId || !targetLayerIds.has(w.layerId)) continue
      const inside = w.points.some(
        (p) =>
          p.x >= selection.x - 16 &&
          p.x <= selection.x + selection.w + 16 &&
          p.y >= selection.y - 16 &&
          p.y <= selection.y + selection.h + 16
      )
      if (inside) matchedIds.add(w.id)
    }
    wiggleResizeRef.current =
      matchedIds.size > 0
        ? {
            before: allWiggles,
            startRect: { ...selection },
            matchedIds,
          }
        : null

    containerRef.current?.setPointerCapture(e.pointerId)
    const pt = getCanvasPoint(e)
    const cx = selection.x + selection.w / 2
    const cy = selection.y + selection.h / 2
    const startAngle = Math.atan2(pt.y - cy, pt.x - cx)

    interactionRef.current = {
      active: true,
      mode: 'select-rotate',
      rotateCenterX: cx,
      rotateCenterY: cy,
      rotateStartAngle: startAngle,
      rotateBaseDeg: rotationDeg,
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      panStartX: panX,
      panStartY: panY,
      selStartX: selection.x,
      selStartY: selection.y,
      snapshot: null,
      groupSnapshots: null,
      groupLayerIds: [],
      layerId: activeLayer.id,
      erase: false,
      lastTime: 0,
    }
  }

  const startCornerResize = (e: React.PointerEvent, corner: ResizeCorner) => {
    if (!selection || !activeLayer || activeLayer.locked) return
    e.stopPropagation()
    e.preventDefault()

    // Lift pixels first if not lifted yet
    if (!floatingRef.current) {
      const before = spriteEngine.snapshotLayer(activeLayer.id)
      const lifted = spriteEngine.cutSelection(activeLayer.id, selection)
      const layerIndex = Math.max(0, activeFrame?.layers.findIndex((l) => l.id === activeLayer.id) ?? 0)
      floatingRef.current = {
        canvas: lifted,
        sourceCanvas: lifted,
        originRect: { ...selection },
        layerId: activeLayer.id,
        layerIndex,
        beforeSnapshot: before,
      }
      redrawMainCanvas()
      drawFloatingPreview(selection)
    }

    // Snapshot wiggle strokes inside the selection for live vector resizing
    // (if the active layer is in a group, include all unlocked layers in that group!)
    const allWiggles = useEditorStore.getState().wiggleStrokes
    const targetLayerIds = new Set<string>([activeLayer.id])
    if (activeLayer.groupId && activeFrame) {
      activeFrame.layers.forEach((l) => {
        if (l.groupId === activeLayer.groupId && !l.locked) targetLayerIds.add(l.id)
      })
    }
    const matchedIds = new Set<string>()
    for (const w of allWiggles) {
      if (w.frameId !== activeFrameId || !targetLayerIds.has(w.layerId)) continue
      const inside = w.points.some(
        (p) =>
          p.x >= selection.x - 16 &&
          p.x <= selection.x + selection.w + 16 &&
          p.y >= selection.y - 16 &&
          p.y <= selection.y + selection.h + 16
      )
      if (inside) matchedIds.add(w.id)
    }
    wiggleResizeRef.current =
      matchedIds.size > 0
        ? {
            before: allWiggles,
            startRect: { ...selection },
            matchedIds,
          }
        : null

    containerRef.current?.setPointerCapture(e.pointerId)
    const pt = getCanvasPoint(e)
    interactionRef.current = {
      active: true,
      mode: 'select-resize',
      resizeCorner: corner,
      resizeStartRect: { ...selection },
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      panStartX: panX,
      panStartY: panY,
      selStartX: selection.x,
      selStartY: selection.y,
      snapshot: null,
      groupSnapshots: null,
      groupLayerIds: [],
      layerId: activeLayer.id,
      erase: false,
      lastTime: 0,
    }
  }

  const isInsideSelection = (pt: { x: number; y: number }, sel: SelectionRect) =>
    pt.x >= sel.x && pt.x <= sel.x + sel.w && pt.y >= sel.y && pt.y <= sel.y + sel.h

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!activeFrame || !activeLayer) return

    // Mobile multi-touch pinch-to-zoom, 2-finger pan, and 2/3-finger tap Undo/Redo
    if (e.pointerType === 'touch') {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const count = touchPointersRef.current.size
      if (count >= 2) {
        // Cancel any active single-finger drawing stroke so zooming never leaves a stray dot
        const st = interactionRef.current
        if (st.active && st.mode === 'draw') {
          if (st.snapshot && st.layerId) {
            const useOver = spriteEngine.isLayerStrokeTargetOver(st.layerId)
            if (useOver) {
              spriteEngine.restoreOverSnapshot(st.layerId, st.snapshot)
            } else {
              spriteEngine.restoreSnapshot(st.layerId, st.snapshot)
            }
            spriteEngine.setLayerStrokeTarget(st.layerId, false)
          }
          activeWiggleRef.current = null
          activeHighlighterRef.current = null
          clearPreview()
          interactionRef.current = { ...st, active: false, mode: null, snapshot: null }
          redrawMainCanvas()
        }
        const pts = Array.from(touchPointersRef.current.values())
        const dx = pts[1].x - pts[0].x
        const dy = pts[1].y - pts[0].y
        const dist = Math.hypot(dx, dy)
        const midX = (pts[0].x + pts[1].x) / 2
        const midY = (pts[0].y + pts[1].y) / 2
        pinchGestureRef.current = {
          startDist: Math.max(1, dist),
          startZoom: zoom,
          startMidX: midX,
          startMidY: midY,
          startPanX: panX,
          startPanY: panY,
          startedAt: pinchGestureRef.current?.startedAt ?? performance.now(),
          maxPointers: Math.max(pinchGestureRef.current?.maxPointers ?? 0, count),
          moved: pinchGestureRef.current?.moved ?? false,
        }
        return
      }
    }

    if (e.button === 1 || spaceDownRef.current) {
      e.preventDefault()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      setIsPanning(true)
      interactionRef.current = {
        active: true,
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: null,
        groupSnapshots: null,
        groupLayerIds: [],
        layerId: null,
        erase: false,
        lastTime: 0,
      }
      return
    }

    if (e.button === 2 && e.altKey) {
      e.preventDefault()
      setContextMenu({ x: e.clientX, y: e.clientY })
      return
    }

    if (contextMenu) {
      setContextMenu(null)
    }

    const isRightErase = e.button === 2 && rightClickErase
    if (e.button !== 0 && !isRightErase) return

    const pt = getCanvasPoint(e)

    if (isRightErase) {
      if (activeLayer.locked) return
      e.preventDefault()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      const before = spriteEngine.snapshotLayer(activeLayer.id)
      collabRasterPointsRef.current = {
        tool: 'eraser',
        points: [{ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }],
        lastFlushAt: performance.now(),
      }
      spriteEngine.drawStrokeSegment(
        activeLayer.id,
        pt.x,
        pt.y,
        pt.x,
        pt.y,
        brushSize,
        color,
        brushMode,
        true,
        eraserMode
      )
      interactionRef.current = {
        active: true,
        mode: 'draw',
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: before,
        groupSnapshots: null,
        groupLayerIds: [],
        layerId: activeLayer.id,
        erase: true,
        lastTime: performance.now(),
      }
      redrawMainCanvas()
      return
    }

    if (tool === 'eyedropper') {
      const bg =
        studioMode === 'drawing' && paperStyle !== 'transparent'
          ? (PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#faf6ee')
          : null
      const sampled = spriteEngine.sampleColor(activeFrame.layers, pt.x, pt.y, bg)
      if (sampled) {
        setColor(sampled)
        addPaletteColor(sampled)
      }
      setEyedropperColor(null)
      returnToPreviousTool()
      return
    }

    if (activeLayer.locked) return

    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)

    if (tool === 'select') {
      if (selection && isInsideSelection(pt, selection)) {
        // Lift pixels on first drag if not lifted yet
        if (!floatingRef.current) {
          const before = spriteEngine.snapshotLayer(activeLayer.id)
          const floatingCanvas = spriteEngine.cutSelection(activeLayer.id, selection)
          const layerIndex = Math.max(0, activeFrame.layers.findIndex((l) => l.id === activeLayer.id))
          floatingRef.current = {
            canvas: floatingCanvas,
            sourceCanvas: floatingCanvas,
            originRect: { ...selection },
            layerId: activeLayer.id,
            layerIndex,
            beforeSnapshot: before,
          }
          redrawMainCanvas()
          drawFloatingPreview(selection)
        }
        interactionRef.current = {
          active: true,
          mode: 'select-drag',
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          panStartX: panX,
          panStartY: panY,
          selStartX: selection.x,
          selStartY: selection.y,
          snapshot: null,
          groupSnapshots: null,
          groupLayerIds: [],
          layerId: activeLayer.id,
          erase: false,
          lastTime: 0,
        }
        return
      }

      // Clicking outside an existing floating selection commits it first
      if (floatingRef.current) {
        commitFloatingSelection()
      }
      setSelection({ x: Math.floor(pt.x), y: Math.floor(pt.y), w: 1, h: 1 })
      interactionRef.current = {
        active: true,
        mode: 'select-create',
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: null,
        groupSnapshots: null,
        groupLayerIds: [],
        layerId: activeLayer.id,
        erase: false,
        lastTime: 0,
      }
      return
    }

    if (tool === 'bucket') {
      const before = spriteEngine.snapshotLayer(activeLayer.id)
      const changed = spriteEngine.floodFill(activeLayer.id, pt.x, pt.y, color)
      if (changed) {
        spriteEngine.pushHistory(activeLayer.id, before)
        syncHistoryFlags()
        bumpRender()
      }
      return
    }

    if (tool === 'pencil' || tool === 'eraser' || tool === 'smudge') {
      const isErase = tool === 'eraser'
      const isSmudge = tool === 'smudge'
      const hasUnderWiggle =
        !isErase &&
        !isSmudge &&
        wiggleStrokes.some(
          (s) => s.frameId === activeFrameId && s.layerId === activeLayer.id && !s.over
        )
      const useOverTarget = !isErase && !isSmudge && hasUnderWiggle
      const before = useOverTarget
        ? spriteEngine.snapshotOverLayer(activeLayer.id)
        : spriteEngine.snapshotLayer(activeLayer.id)
      const wiggleStyle =
        tool === 'pencil' && studioMode === 'drawing' ? getWiggleStyle(penType) : null
      if (wiggleStyle) {
        spriteEngine.setLayerStrokeTarget(activeLayer.id, false)
        activeWiggleRef.current = {
          points: [{ x: pt.x, y: pt.y }],
          style: wiggleStyle,
          tip: highlighterTip,
          color,
          size: brushSize,
          opacity: brushOpacity,
          layerId: activeLayer.id,
        }
        interactionRef.current = {
          active: true,
          mode: 'draw',
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          panStartX: panX,
          panStartY: panY,
          selStartX: 0,
          selStartY: 0,
          snapshot: null,
          groupSnapshots: null,
          groupLayerIds: [],
          layerId: activeLayer.id,
          erase: false,
          lastTime: performance.now(),
        }
        return
      }
      spriteEngine.setLayerStrokeTarget(activeLayer.id, useOverTarget)
      if (tool === 'pencil' && studioMode === 'drawing' && penType === 'highlighter') {
        activeHighlighterRef.current = {
          points: [{ x: pt.x, y: pt.y }],
          tip: highlighterTip,
          color,
          size: brushSize,
          opacity: brushOpacity,
          layerId: activeLayer.id,
          snapshot: before,
        }
        const pCanvas = previewCanvasRef.current
        if (pCanvas) {
          const pCtx = pCanvas.getContext('2d')!
          pCtx.clearRect(0, 0, width, height)
          drawCleanHighlighterPath(pCtx, activeHighlighterRef.current.points, brushSize, color, brushOpacity, highlighterTip)
        }
        interactionRef.current = {
          active: true,
          mode: 'draw',
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          panStartX: panX,
          panStartY: panY,
          selStartX: 0,
          selStartY: 0,
          snapshot: before,
          groupSnapshots: null,
          groupLayerIds: [],
          layerId: activeLayer.id,
          erase: false,
          lastTime: performance.now(),
        }
        return
      }
      if (tool === 'pencil' && studioMode === 'drawing' && penType === 'paintbrush' && paintBrushTip === 'pointed') {
        activePointedBrushRef.current = {
          points: [{ x: pt.x, y: pt.y }],
          color,
          size: brushSize,
          opacity: brushOpacity,
          layerId: activeLayer.id,
          snapshot: before,
        }
        const pCanvas = previewCanvasRef.current
        if (pCanvas) {
          const pCtx = pCanvas.getContext('2d')!
          pCtx.clearRect(0, 0, width, height)
          spriteEngine.drawPointedPaintStroke(pCtx, activePointedBrushRef.current.points, brushSize, color, brushOpacity)
        }
        interactionRef.current = {
          active: true,
          mode: 'draw',
          startX: pt.x,
          startY: pt.y,
          lastX: pt.x,
          lastY: pt.y,
          panStartX: panX,
          panStartY: panY,
          selStartX: 0,
          selStartY: 0,
          snapshot: before,
          groupSnapshots: null,
          groupLayerIds: [],
          layerId: activeLayer.id,
          erase: false,
          lastTime: performance.now(),
        }
        return
      }
      if (tool === 'smudge' && !isErase) {
        if (spriteEngine.hasOverLayer(activeLayer.id)) {
          spriteEngine.flattenNonWiggleForSmudge(activeLayer.id)
        }
        spriteEngine.smudgeBegin(activeLayer.id, pt.x, pt.y, brushSize, smudgeHardness)
      } else if (studioMode === 'drawing' && !isErase) {
        collabRasterPointsRef.current = {
          tool: 'pencil',
          points: [{ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }],
          lastFlushAt: performance.now(),
        }
        // Single tap with Spray Can gives a gentle burst; holding in place sprays continuously
        const initialSpeed = penType === 'spraycan' ? 0.72 : 1
        spriteEngine.drawPenSegment(activeLayer.id, pt.x, pt.y, pt.x, pt.y, brushSize, color, penType, initialSpeed, brushOpacity, sprayCap, sprayStrength)
        if (penType === 'spraycan') {
          stopSprayHold()
          const targetLayerId = activeLayer.id
          sprayHoldTimerRef.current = window.setInterval(() => {
            const st = interactionRef.current
            if (!st.active || st.mode !== 'draw' || st.erase) {
              stopSprayHold()
              return
            }
            const store = useEditorStore.getState()
            spriteEngine.drawPenSegment(
              targetLayerId,
              st.lastX,
              st.lastY,
              st.lastX,
              st.lastY,
              store.brushSize,
              store.color,
              'spraycan',
              1.25,
              store.brushOpacity,
              store.sprayCap,
              store.sprayStrength
            )
            redrawMainCanvas()
          }, 42)
        }
      } else {
        collabRasterPointsRef.current = {
          tool: tool === 'eraser' ? 'eraser' : 'pencil',
          points: [{ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }],
          lastFlushAt: performance.now(),
        }
        spriteEngine.drawStrokeSegment(
          activeLayer.id,
          pt.x,
          pt.y,
          pt.x,
          pt.y,
          brushSize,
          color,
          brushMode,
          isErase,
          eraserMode,
          brushOpacity
        )
        if (isErase && wiggleStrokes.length > 0) {
          const eraserR = (eraserMode === 'soft' ? brushSize * 0.8 : brushSize * 0.5)
          const res = eraseWiggleStrokesAlongSegment(
            wiggleStrokes,
            activeFrameId,
            activeLayer.id,
            pt.x,
            pt.y,
            pt.x,
            pt.y,
            eraserR
          )
          wiggleEraseBeforeRef.current = wiggleStrokes
          wiggleEraseChangedRef.current = res.changed
          if (res.changed) {
            setWiggleStrokesLive(res.next)
          }
        } else {
          wiggleEraseBeforeRef.current = null
          wiggleEraseChangedRef.current = false
        }
      }
      interactionRef.current = {
        active: true,
        mode: 'draw',
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: before,
        groupSnapshots: null,
        groupLayerIds: [],
        layerId: activeLayer.id,
        erase: isErase,
        lastTime: performance.now(),
      }
      redrawMainCanvas()
      return
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      const before = spriteEngine.snapshotLayer(activeLayer.id)
      interactionRef.current = {
        active: true,
        mode: 'shape',
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: before,
        groupSnapshots: null,
        groupLayerIds: [],
        layerId: activeLayer.id,
        erase: false,
        lastTime: performance.now(),
      }
      return
    }

    if (tool === 'move') {
      // If active layer belongs to a group, move the whole group together!
      const groupIds = activeLayer.groupId
        ? activeFrame.layers
            .filter((l) => l.groupId === activeLayer.groupId && !l.locked)
            .map((l) => l.id)
        : [activeLayer.id]
      const snaps = new Map<string, ImageData>()
      groupIds.forEach((id) => snaps.set(id, spriteEngine.snapshotLayer(id)))

      interactionRef.current = {
        active: true,
        mode: 'move',
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        panStartX: panX,
        panStartY: panY,
        selStartX: 0,
        selStartY: 0,
        snapshot: snaps.get(activeLayer.id) ?? null,
        groupSnapshots: snaps,
        groupLayerIds: groupIds,
        layerId: activeLayer.id,
        erase: false,
        lastTime: performance.now(),
      }
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pinch = pinchGestureRef.current
      if (pinch && touchPointersRef.current.size >= 2) {
        const pts = Array.from(touchPointersRef.current.values())
        const dx = pts[1].x - pts[0].x
        const dy = pts[1].y - pts[0].y
        const dist = Math.hypot(dx, dy)
        const midX = (pts[0].x + pts[1].x) / 2
        const midY = (pts[0].y + pts[1].y) / 2
        const moveDist = Math.hypot(midX - pinch.startMidX, midY - pinch.startMidY)
        if (moveDist > 8 || Math.abs(dist - pinch.startDist) > 10) {
          pinch.moved = true
        }
        const scale = dist / Math.max(1, pinch.startDist)
        const nextZoom = Math.max(0.2, Math.min(48, Math.round(pinch.startZoom * scale * 100) / 100))
        setZoom(nextZoom)
        setPan(
          pinch.startPanX + (midX - pinch.startMidX),
          pinch.startPanY + (midY - pinch.startMidY)
        )
        return
      }
    }

    const pt = getCanvasPoint(e)
    const ix = Math.floor(pt.x)
    const iy = Math.floor(pt.y)
    if (ix >= 0 && iy >= 0 && ix < width && iy < height) {
      setCursorPos({ x: ix, y: iy })
      setBrushClientPos({ x: e.clientX, y: e.clientY })
      if (tool === 'eyedropper' && activeFrame) {
        const bg =
          studioMode === 'drawing' && paperStyle !== 'transparent'
            ? (PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#faf6ee')
            : null
        const sampled = spriteEngine.sampleColor(activeFrame.layers, pt.x, pt.y, bg)
        setEyedropperColor(sampled ?? bg)
      }
    } else {
      setCursorPos(null)
      setBrushClientPos(null)
      if (tool === 'eyedropper') setEyedropperColor(null)
    }

    if (collabRoom?.active && user?.provider === 'google') {
      const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
      publishCollabPresence(collabRoom.id, {
        uid: user.uid,
        name: user.name,
        photoURL: user.photoURL || '',
        x: pt.x,
        y: pt.y,
        activeFrameIndex: frameIdx,
        tool,
        isDrawing: interactionRef.current.active && interactionRef.current.mode === 'draw',
      })
    }

    const st = interactionRef.current
    if (!st.active) return

    if (st.mode === 'draw' && collabRoom?.active && user?.provider === 'google' && collabRasterPointsRef.current) {
      const r = collabRasterPointsRef.current
      const pts = r.points
      const last = pts[pts.length - 1]
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
        pts.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 })
      }
      // Stream live mid-stroke chunks every ~120ms so peers see you drawing in real time
      const nowPerf = performance.now()
      if (pts.length >= 2 && nowPerf - r.lastFlushAt >= 120) {
        const chunk = pts.slice()
        r.points = [chunk[chunk.length - 1]]
        r.lastFlushAt = nowPerf
        const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
        const fMeta = frames[frameIdx]
        const layerIdx = Math.max(0, fMeta?.layers.findIndex((l) => l.id === st.layerId) ?? 0)
        publishCollabStroke(collabRoom.id, {
          senderUid: user.uid,
          frameIndex: frameIdx,
          layerIndex: layerIdx,
          kind: 'raster',
          payload: {
            tool: r.tool,
            brushMode,
            penType,
            eraserMode,
            highlighterTip,
            color,
            size: brushSize,
            opacity: brushOpacity,
            points: chunk,
          },
        })
      }
    }

    if (st.mode === 'pan') {
      setPan(st.panStartX + (e.clientX - st.startX), st.panStartY + (e.clientY - st.startY))
      return
    }

    if (st.mode === 'select-create') {
      const x = Math.max(0, Math.min(st.startX, pt.x))
      const y = Math.max(0, Math.min(st.startY, pt.y))
      const right = Math.min(width, Math.max(st.startX, pt.x))
      const bottom = Math.min(height, Math.max(st.startY, pt.y))
      setSelection({
        x: Math.floor(x),
        y: Math.floor(y),
        w: Math.max(1, Math.ceil(right - x)),
        h: Math.max(1, Math.ceil(bottom - y)),
      })
      return
    }

    if (st.mode === 'select-drag') {
      const dx = Math.round(pt.x - st.startX)
      const dy = Math.round(pt.y - st.startY)
      setSelection((prev) =>
        prev
          ? {
              ...prev,
              x: st.selStartX + dx,
              y: st.selStartY + dy,
            }
          : prev
      )
      return
    }

    if (st.mode === 'select-rotate' && floatingRef.current) {
      const cx = st.rotateCenterX ?? 0
      const cy = st.rotateCenterY ?? 0
      const currAngle = Math.atan2(pt.y - cy, pt.x - cx)
      let deg = (st.rotateBaseDeg ?? 0) + ((currAngle - (st.rotateStartAngle ?? 0)) * 180) / Math.PI
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15
      }
      const rad = (deg * Math.PI) / 180
      const src = floatingRef.current.sourceCanvas
      const cos = Math.abs(Math.cos(rad))
      const sin = Math.abs(Math.sin(rad))
      const rotW = Math.max(1, Math.ceil(src.width * cos + src.height * sin))
      const rotH = Math.max(1, Math.ceil(src.width * sin + src.height * cos))

      const out = document.createElement('canvas')
      out.width = rotW
      out.height = rotH
      const oCtx = out.getContext('2d')!
      oCtx.imageSmoothingEnabled = studioMode === 'drawing'
      oCtx.save()
      oCtx.translate(rotW / 2, rotH / 2)
      oCtx.rotate(rad)
      oCtx.drawImage(src, -src.width / 2, -src.height / 2)
      oCtx.restore()

      floatingRef.current.canvas = out
      const nextRect: SelectionRect = {
        x: Math.round(cx - rotW / 2),
        y: Math.round(cy - rotH / 2),
        w: rotW,
        h: rotH,
      }
      setRotationDeg(Math.round(deg))
      setSelection(nextRect)
      drawFloatingPreview(nextRect)
      return
    }

    if (st.mode === 'select-resize' && st.resizeCorner && st.resizeStartRect && floatingRef.current) {
      const sr = st.resizeStartRect
      let left = sr.x
      let top = sr.y
      let right = sr.x + sr.w
      let bottom = sr.y + sr.h

      const px = Math.round(pt.x)
      const py = Math.round(pt.y)

      if (st.resizeCorner.includes('w')) left = Math.min(right - 1, px)
      if (st.resizeCorner.includes('e')) right = Math.max(left + 1, px)
      if (st.resizeCorner.includes('n')) top = Math.min(bottom - 1, py)
      if (st.resizeCorner.includes('s')) bottom = Math.max(top + 1, py)

      let nextW = Math.max(1, right - left)
      let nextH = Math.max(1, bottom - top)

      // Shift locks aspect ratio cleanly on corner handles
      if (e.shiftKey && st.resizeCorner.length === 2 && sr.w > 0 && sr.h > 0) {
        const aspect = sr.w / sr.h
        const scale = Math.max(nextW / sr.w, nextH / sr.h)
        nextW = Math.max(1, Math.round(sr.w * scale))
        nextH = Math.max(1, Math.round(nextW / aspect))

        if (st.resizeCorner.includes('w')) left = right - nextW
        if (st.resizeCorner.includes('n')) top = bottom - nextH
      }

      const scaled = document.createElement('canvas')
      scaled.width = nextW
      scaled.height = nextH
      const sCtx = scaled.getContext('2d')!
      sCtx.imageSmoothingEnabled = studioMode === 'drawing'
      sCtx.drawImage(floatingRef.current.sourceCanvas, 0, 0, nextW, nextH)
      floatingRef.current.canvas = scaled

      const nextRect: SelectionRect = { x: left, y: top, w: nextW, h: nextH }
      if (wiggleResizeRef.current) {
        const wr = wiggleResizeRef.current
        const o = wr.startRect
        const sx = nextW / Math.max(1, o.w)
        const sy = nextH / Math.max(1, o.h)
        const sizeScale = Math.max(0.25, (sx + sy) / 2)
        const nextWiggles = wr.before.map((w) => {
          if (!wr.matchedIds.has(w.id)) return w
          return {
            ...w,
            size: Math.max(1, Math.min(120, w.size * sizeScale)),
            points: w.points.map((p) => ({
              x: left + (p.x - o.x) * sx,
              y: top + (p.y - o.y) * sy,
            })),
          }
        })
        setWiggleStrokesLive(nextWiggles)
      }
      setSelection(nextRect)
      drawFloatingPreview(nextRect)
      return
    }

    if (st.mode === 'draw' && st.layerId) {
      if (activeWiggleRef.current) {
        const aw = activeWiggleRef.current
        const prevPt = aw.points[aw.points.length - 1]
        if (!prevPt || Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) >= 2.5) {
          aw.points.push({ x: pt.x, y: pt.y })
          const wc = wiggleCanvasRef.current
          if (wc) {
            const wCtx = wc.getContext('2d')!
            drawWigglePath(wCtx, aw.points, aw.size, aw.color, aw.opacity, boilFrame, 999, aw.style, aw.tip)
          }
        }
        st.lastX = pt.x
        st.lastY = pt.y
        return
      }
      if (activeHighlighterRef.current) {
        const ah = activeHighlighterRef.current
        const prevPt = ah.points[ah.points.length - 1]
        if (!prevPt || Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) >= 1.5) {
          ah.points.push({ x: pt.x, y: pt.y })
          const pCanvas = previewCanvasRef.current
          if (pCanvas) {
            const pCtx = pCanvas.getContext('2d')!
            pCtx.clearRect(0, 0, width, height)
            drawCleanHighlighterPath(pCtx, ah.points, ah.size, ah.color, ah.opacity, ah.tip)
          }
        }
        st.lastX = pt.x
        st.lastY = pt.y
        return
      }
      if (activePointedBrushRef.current) {
        const ap = activePointedBrushRef.current
        const prevPt = ap.points[ap.points.length - 1]
        if (!prevPt || Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) >= 1.5) {
          ap.points.push({ x: pt.x, y: pt.y })
          const pCanvas = previewCanvasRef.current
          if (pCanvas) {
            const pCtx = pCanvas.getContext('2d')!
            pCtx.clearRect(0, 0, width, height)
            spriteEngine.drawPointedPaintStroke(pCtx, ap.points, ap.size, ap.color, ap.opacity)
          }
        }
        st.lastX = pt.x
        st.lastY = pt.y
        return
      }
      const now = performance.now()
      const dt = Math.max(8, now - st.lastTime)
      const dist = Math.hypot(pt.x - st.lastX, pt.y - st.lastY)
      const velocity = dist / dt
      const speedFactor = 1.35 - Math.min(0.95, velocity * 0.75)

      if (tool === 'smudge' && !st.erase) {
        spriteEngine.smudgeStep(st.layerId, st.lastX, st.lastY, pt.x, pt.y, brushSize, smudgeStrength, smudgeHardness)
      } else if (studioMode === 'drawing' && !st.erase) {
        spriteEngine.drawPenSegment(
          st.layerId,
          st.lastX,
          st.lastY,
          pt.x,
          pt.y,
          brushSize,
          color,
          penType,
          speedFactor,
          brushOpacity,
          sprayCap,
          sprayStrength
        )
      } else {
        spriteEngine.drawStrokeSegment(
          st.layerId,
          st.lastX,
          st.lastY,
          pt.x,
          pt.y,
          brushSize,
          color,
          brushMode,
          st.erase,
          eraserMode,
          brushOpacity
        )
        if (st.erase) {
          const curWiggles = useEditorStore.getState().wiggleStrokes
          if (curWiggles.length > 0) {
            const eraserR = (eraserMode === 'soft' ? brushSize * 0.8 : brushSize * 0.5)
            const res = eraseWiggleStrokesAlongSegment(
              curWiggles,
              activeFrameId,
              st.layerId,
              st.lastX,
              st.lastY,
              pt.x,
              pt.y,
              eraserR
            )
            if (res.changed) {
              if (!wiggleEraseBeforeRef.current) {
                wiggleEraseBeforeRef.current = curWiggles
              }
              wiggleEraseChangedRef.current = true
              setWiggleStrokesLive(res.next)
            }
          }
        }
      }
      st.lastX = pt.x
      st.lastY = pt.y
      st.lastTime = now
      redrawMainCanvas()
      return
    }

    if (st.mode === 'shape') {
      st.lastX = pt.x
      st.lastY = pt.y
      const pCanvas = previewCanvasRef.current
      if (!pCanvas) return
      if (pCanvas.width !== width || pCanvas.height !== height) {
        pCanvas.width = width
        pCanvas.height = height
      }
      const pCtx = pCanvas.getContext('2d')!
      pCtx.clearRect(0, 0, width, height)
      if (tool === 'line') {
        spriteEngine.drawLineToCtx(pCtx, st.startX, st.startY, pt.x, pt.y, brushSize, color, brushMode)
      } else if (tool === 'rect') {
        spriteEngine.drawRectToCtx(pCtx, st.startX, st.startY, pt.x, pt.y, brushSize, color, shapeFilled)
      } else if (tool === 'ellipse') {
        spriteEngine.drawEllipseToCtx(pCtx, st.startX, st.startY, pt.x, pt.y, brushSize, color, shapeFilled)
      }
      return
    }

    if (st.mode === 'move' && st.groupSnapshots && st.groupLayerIds.length > 0) {
      const dx = Math.round(pt.x - st.startX)
      const dy = Math.round(pt.y - st.startY)
      spriteEngine.offsetMultipleLayers(st.groupLayerIds, st.groupSnapshots, dx, dy)
      redrawMainCanvas()
    }
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    stopSprayHold()
    if (e.pointerType === 'touch') {
      touchPointersRef.current.delete(e.pointerId)
      const pinch = pinchGestureRef.current
      if (pinch) {
        if (touchPointersRef.current.size === 0) {
          const elapsed = performance.now() - pinch.startedAt
          if (!pinch.moved && elapsed < 280) {
            if (pinch.maxPointers === 2) {
              useEditorStore.getState().undo()
            } else if (pinch.maxPointers >= 3) {
              useEditorStore.getState().redo()
            }
          }
          pinchGestureRef.current = null
        }
        return
      }
    }

    const st = interactionRef.current
    if (!st.active) return

    if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
      ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
    }

    if (st.mode === 'pan') {
      setIsPanning(false)
    } else if (st.mode === 'select-rotate' && floatingRef.current) {
      // Lock the rotated result so subsequent resizes keep the rotation
      floatingRef.current.sourceCanvas = floatingRef.current.canvas
      setRotationDeg(0)
    } else if (st.mode === 'select-resize' && floatingRef.current) {
      // Lock the resized result so subsequent rotates keep the new size
      floatingRef.current.sourceCanvas = floatingRef.current.canvas
      if (wiggleResizeRef.current) {
        commitWiggleEraseHistory(
          wiggleResizeRef.current.before,
          useEditorStore.getState().wiggleStrokes
        )
        wiggleResizeRef.current = null
      }
    } else if (st.mode === 'select-create') {
      setSelection((prev) => (prev && prev.w >= 2 && prev.h >= 2 ? prev : null))
    } else if (st.mode === 'draw' && activeWiggleRef.current) {
      const aw = activeWiggleRef.current
      activeWiggleRef.current = null
      const placeOver = spriteEngine.hasOverLayer(aw.layerId)
      addWiggleStroke({
        frameId: activeFrameId,
        layerId: aw.layerId,
        style: aw.style,
        tip: aw.tip,
        color: aw.color,
        size: aw.size,
        opacity: aw.opacity,
        points: aw.points,
        ...(placeOver ? { over: true } : {}),
      })
      if (collabRoom?.active && user?.provider === 'google') {
        const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
        const fMeta = frames[frameIdx]
        const layerIdx = Math.max(0, fMeta?.layers.findIndex((l) => l.id === aw.layerId) ?? 0)
        publishCollabStroke(collabRoom.id, {
          senderUid: user.uid,
          frameIndex: frameIdx,
          layerIndex: layerIdx,
          kind: 'wiggle',
          payload: {
            id: `wg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            style: aw.style,
            tip: aw.tip,
            color: aw.color,
            size: aw.size,
            opacity: aw.opacity,
            points: aw.points.map((p) => ({
              x: Math.round(p.x * 10) / 10,
              y: Math.round(p.y * 10) / 10,
            })),
          },
        })
      }
      if (auth?.currentUser?.uid) void recordDrawingStreak(auth.currentUser.uid)
      bumpRender()
    } else if (st.mode === 'draw' && activeHighlighterRef.current) {
      const ah = activeHighlighterRef.current
      activeHighlighterRef.current = null
      const useOver = spriteEngine.isLayerStrokeTargetOver(ah.layerId)
      const ctx = useOver
        ? spriteEngine.getOverContext(ah.layerId)
        : spriteEngine.getContext(ah.layerId)
      drawCleanHighlighterPath(ctx, ah.points, ah.size, ah.color, ah.opacity, ah.tip)
      if (collabRoom?.active && user?.provider === 'google' && ah.points.length > 0) {
        const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
        const fMeta = frames[frameIdx]
        const layerIdx = Math.max(0, fMeta?.layers.findIndex((l) => l.id === ah.layerId) ?? 0)
        publishCollabStroke(collabRoom.id, {
          senderUid: user.uid,
          frameIndex: frameIdx,
          layerIndex: layerIdx,
          kind: 'raster',
          payload: {
            tool: 'pencil',
            brushMode: 'smooth',
            penType: 'highlighter',
            eraserMode,
            highlighterTip: ah.tip,
            color: ah.color,
            size: ah.size,
            opacity: ah.opacity,
            points: ah.points.map((p) => ({
              x: Math.round(p.x * 10) / 10,
              y: Math.round(p.y * 10) / 10,
            })),
          },
        })
      }
      clearPreview()
      spriteEngine.pushHistory(ah.layerId, ah.snapshot, useOver)
      spriteEngine.setLayerStrokeTarget(ah.layerId, false)
      syncHistoryFlags()
      if (auth?.currentUser?.uid) void recordDrawingStreak(auth.currentUser.uid)
      bumpRender()
    } else if (st.mode === 'draw' && activePointedBrushRef.current) {
      const ap = activePointedBrushRef.current
      activePointedBrushRef.current = null
      const useOver = spriteEngine.isLayerStrokeTargetOver(ap.layerId)
      const ctx = useOver
        ? spriteEngine.getOverContext(ap.layerId)
        : spriteEngine.getContext(ap.layerId)
      spriteEngine.drawPointedPaintStroke(ctx, ap.points, ap.size, ap.color, ap.opacity)
      clearPreview()
      spriteEngine.pushHistory(ap.layerId, ap.snapshot, useOver)
      spriteEngine.setLayerStrokeTarget(ap.layerId, false)
      syncHistoryFlags()
      if (auth?.currentUser?.uid) void recordDrawingStreak(auth.currentUser.uid)
      bumpRender()
    } else if (st.mode === 'draw' && st.layerId && st.snapshot) {
      const useOver = spriteEngine.isLayerStrokeTargetOver(st.layerId)
      spriteEngine.pushHistory(st.layerId, st.snapshot, useOver)
      spriteEngine.setLayerStrokeTarget(st.layerId, false)
      if (wiggleEraseChangedRef.current && wiggleEraseBeforeRef.current) {
        commitWiggleEraseHistory(
          wiggleEraseBeforeRef.current,
          useEditorStore.getState().wiggleStrokes
        )
        if (collabRoom?.active && user?.provider === 'google') {
          const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
          const fMeta = frames[frameIdx]
          const layerIdx = Math.max(0, fMeta?.layers.findIndex((l) => l.id === st.layerId) ?? 0)
          const remaining = useEditorStore
            .getState()
            .wiggleStrokes.filter((w) => w.frameId === activeFrameId && w.layerId === st.layerId)
            .map((w) => ({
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
            }))
          publishCollabStroke(collabRoom.id, {
            senderUid: user.uid,
            frameIndex: frameIdx,
            layerIndex: layerIdx,
            kind: 'action',
            payload: {
              type: 'wiggle-replace-layer',
              frameIndex: frameIdx,
              layerIndex: layerIdx,
              strokes: remaining,
            },
          })
        }
      }
      wiggleEraseBeforeRef.current = null
      wiggleEraseChangedRef.current = false
      if (collabRoom?.active && user?.provider === 'google' && collabRasterPointsRef.current) {
        const r = collabRasterPointsRef.current
        collabRasterPointsRef.current = null
        if (r.points.length > 0) {
          const frameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
          const fMeta = frames[frameIdx]
          const layerIdx = Math.max(0, fMeta?.layers.findIndex((l) => l.id === st.layerId) ?? 0)
          publishCollabStroke(collabRoom.id, {
            senderUid: user.uid,
            frameIndex: frameIdx,
            layerIndex: layerIdx,
            kind: 'raster',
            payload: {
              tool: r.tool,
              brushMode,
              penType,
              eraserMode,
              highlighterTip,
              color,
              size: brushSize,
              opacity: brushOpacity,
              points: r.points,
            },
          })
        }
      }
      syncHistoryFlags()
      if (auth?.currentUser?.uid) void recordDrawingStreak(auth.currentUser.uid)
      bumpRender()
    } else if (st.mode === 'shape' && st.layerId && st.snapshot) {
      const ctx = spriteEngine.getContext(st.layerId)
      if (tool === 'line') {
        spriteEngine.drawLineToCtx(ctx, st.startX, st.startY, st.lastX, st.lastY, brushSize, color, brushMode)
      } else if (tool === 'rect') {
        spriteEngine.drawRectToCtx(ctx, st.startX, st.startY, st.lastX, st.lastY, brushSize, color, shapeFilled)
      } else if (tool === 'ellipse') {
        spriteEngine.drawEllipseToCtx(ctx, st.startX, st.startY, st.lastX, st.lastY, brushSize, color, shapeFilled)
      }
      clearPreview()
      spriteEngine.pushHistory(st.layerId, st.snapshot)
      syncHistoryFlags()
      bumpRender()
    } else if (st.mode === 'move' && st.groupSnapshots && st.groupLayerIds.length > 0) {
      st.groupLayerIds.forEach((id) => {
        const snap = st.groupSnapshots?.get(id)
        if (snap) spriteEngine.pushHistory(id, snap)
      })
      syncHistoryFlags()
      bumpRender()
    }

    interactionRef.current = {
      active: false,
      mode: null,
      resizeCorner: null,
      resizeStartRect: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      panStartX: 0,
      panStartY: 0,
      selStartX: 0,
      selStartY: 0,
      snapshot: null,
      groupSnapshots: null,
      groupLayerIds: [],
      layerId: null,
      erase: false,
      lastTime: 0,
    }
  }

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()

    // Alt + Scroll adjusts brush size instead of zooming
    if (e.altKey) {
      const step = e.deltaY < 0 ? 1 : -1
      setBrushSize(brushSize + step)
      setBrushClientPos({ x: e.clientX, y: e.clientY })
      setShowSizeBadge(true)
      if (sizeBadgeTimerRef.current !== null) {
        window.clearTimeout(sizeBadgeTimerRef.current)
      }
      sizeBadgeTimerRef.current = window.setTimeout(() => {
        setShowSizeBadge(false)
        sizeBadgeTimerRef.current = null
      }, 900)
      return
    }

    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
    const nextZoom = Math.round(zoom * factor * 10) / 10
    setZoom(nextZoom)
  }

  const displayW = Math.round(width * zoom)
  const displayH = Math.round(height * zoom)
  const isDrawing = studioMode === 'drawing'
  const showPixelGrid = !isDrawing && showGrid && zoom >= 6
  const paperColor =
    paperStyle === 'transparent'
      ? null
      : PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#faf6ee'

  const showBrushPreview =
    !isPanning &&
    !contextMenu &&
    brushClientPos !== null &&
    (tool === 'pencil' || tool === 'eraser' || tool === 'smudge')

  const previewDiameter = Math.max(
    4,
    (tool === 'eraser' && eraserMode === 'soft' ? brushSize * 1.6 : brushSize) * zoom
  )

  const showEyedropperCursor =
    !isPanning && !contextMenu && brushClientPos !== null && tool === 'eyedropper'

  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : showBrushPreview || showEyedropperCursor
      ? 'cursor-none'
      : tool === 'move'
        ? 'cursor-move'
        : tool === 'select'
          ? 'cursor-default'
          : 'cursor-crosshair'

  return (
    <main
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault()
      }}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault()
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={(e) => {
        if (e.pointerType === 'touch') {
          touchPointersRef.current.delete(e.pointerId)
          if (touchPointersRef.current.size === 0) {
            pinchGestureRef.current = null
          }
        }
      }}
      onPointerLeave={() => {
        setCursorPos(null)
        setBrushClientPos(null)
      }}
      onContextMenu={(e) => {
        if (rightClickErase || e.altKey) e.preventDefault()
      }}
      className={`relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--bg-app)] select-none touch-none ${cursorClass}`}
    >
      {/* Outer wrapper owns exact size + pan transform (shrink-0 prevents distortion at high zoom) */}
      <div
        className="relative shrink-0"
        style={{
          flex: '0 0 auto',
          width: displayW,
          height: displayH,
          transform: `translate(${panX}px, ${panY}px)`,
        }}
      >
        {/* Inner wrapper owns entrance animation + paper/checkerboard surface */}
        <div
          key={`${projectId}-${studioMode}`}
          className={`relative h-full w-full ${
            isDrawing
              ? `animate-paper-slide-in rounded-sm ${paperColor === null ? 'checkerboard' : ''}`
              : 'animate-pixel-canvas-in checkerboard'
          }`}
          style={{
            backgroundColor: isDrawing && paperColor ? paperColor : undefined,
            boxShadow: isDrawing
              ? '0 10px 30px rgba(0,0,0,0.22), 0 0 0 1px var(--canvas-ring)'
              : '0 0 0 1px var(--canvas-ring)',
          }}
        >
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="block h-full w-full"
            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
          />
          <canvas
            ref={wiggleCanvasRef}
            width={width}
            height={height}
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
          />
          <canvas
            ref={previewCanvasRef}
            width={width}
            height={height}
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ imageRendering: isDrawing ? 'auto' : 'pixelated' }}
          />
          {/* Live collaborator cursors (pixel-accurate on canvas; hidden off-canvas to avoid panel-layout mismatch) */}
          {collabRoom?.active &&
            typeof document !== 'undefined' &&
            collabOthers.length > 0 &&
            createPortal(
              <>
                {collabOthers.map((peer) => {
                  const onCanvas =
                    peer.x >= 0 && peer.y >= 0 && peer.x <= width && peer.y <= height
                  if (!onCanvas) return null
                  const canvasEl = canvasRef.current
                  if (!canvasEl) return null
                  const rect = canvasEl.getBoundingClientRect()
                  const screenX = rect.left + (peer.x / Math.max(1, width)) * rect.width
                  const screenY = rect.top + (peer.y / Math.max(1, height)) * rect.height
                  const myFrameIdx = frames.findIndex((f) => f.id === activeFrameId)
                  const sameFrame = peer.activeFrameIndex === myFrameIdx
                  return (
                    <div
                      key={peer.uid}
                      aria-hidden="true"
                      className={`pointer-events-none fixed z-[70] transition-[left,top,opacity] duration-75 ease-linear ${
                        sameFrame ? 'opacity-100' : 'opacity-65'
                      }`}
                      style={{ left: screenX, top: screenY }}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill={peer.color}
                        stroke="#000"
                        strokeWidth="1.5"
                        className="-translate-x-0.5 -translate-y-0.5 drop-shadow-md"
                      >
                        <path d="M5.5 3.5l13 7.5-6 1.8-2.2 6.2-4.8-15.5z" />
                      </svg>
                      <span
                        className="ml-3 -mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white shadow-md"
                        style={{ backgroundColor: peer.color }}
                      >
                        <span>{peer.name}</span>
                        {!sameFrame && (
                          <span className="rounded bg-black/25 px-1 text-[9px] tabular-nums">
                            F{peer.activeFrameIndex + 1}
                          </span>
                        )}
                      </span>
                    </div>
                  )
                })}
              </>,
              document.body
            )}
          {showPixelGrid && (
            <div
              className="animate-pixel-grid-sweep pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to right, var(--grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px)',
                backgroundSize: `${displayW / width}px ${displayH / height}px`,
              }}
            />
          )}

          {/* Pixel-exact snapped brush reticle for Pixel Art mode */}
          {showBrushPreview && !isDrawing && brushMode === 'pixel' && cursorPos && !(tool === 'eraser' && eraserMode === 'soft') && (
            <div
              className="pointer-events-none absolute"
              style={{
                left: (cursorPos.x - Math.floor(brushSize / 2)) * (displayW / width),
                top: (cursorPos.y - Math.floor(brushSize / 2)) * (displayH / height),
                width: brushSize * (displayW / width),
                height: brushSize * (displayH / height),
                border:
                  tool === 'eraser'
                    ? '1.5px solid rgba(239,68,68,0.95)'
                    : '1.5px solid #ffffff',
                boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.45), 0 0 0 1px rgba(0,0,0,0.45)',
              }}
            >
              {showSizeBadge && (
                <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white shadow">
                  {brushSize}px
                </span>
              )}
            </div>
          )}
        </div>

        {/* Active selection bounding box + floating X/Y + action bar */}
        {selection && (
          <div
            className="pointer-events-none absolute border border-dashed border-[var(--accent)] bg-[var(--accent)]/6"
            style={{
              left: selection.x * zoom,
              top: selection.y * zoom,
              width: selection.w * zoom,
              height: selection.h * zoom,
            }}
          >
            {/* Free-angle rotation handle above selection top center */}
            <div className="pointer-events-none absolute -top-10 left-1/2 flex -translate-x-1/2 flex-col items-center">
              <button
                type="button"
                onPointerDown={startFreeRotate}
                title="Drag to rotate freely (hold Shift to snap 15°)"
                aria-label="Rotate selection freely"
                className="pointer-events-auto flex h-4 w-4 cursor-grab items-center justify-center rounded-full border border-[var(--accent)] bg-white shadow active:cursor-grabbing"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              </button>
              <span className="h-6 w-px bg-[var(--accent)]" />
            </div>

            {/* X / Y / Size / Angle coordinate badge */}
            <div className="pointer-events-none absolute -top-7 left-0 rounded bg-[#ef4444] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white shadow">
              X {selection.x} · Y {selection.y} · {selection.w}×{selection.h}
              {rotationDeg !== 0 ? ` · ${rotationDeg}°` : ''}
            </div>

            {/* Interactive corner resize handles (hold Shift to lock aspect ratio) */}
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'nw')}
              title="Drag to resize (hold Shift to keep aspect ratio)"
              aria-label="Resize top-left corner"
              className="pointer-events-auto absolute -top-1.5 -left-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'ne')}
              title="Drag to resize (hold Shift to keep aspect ratio)"
              aria-label="Resize top-right corner"
              className="pointer-events-auto absolute -top-1.5 -right-1.5 h-3 w-3 cursor-nesw-resize rounded-sm border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'sw')}
              title="Drag to resize (hold Shift to keep aspect ratio)"
              aria-label="Resize bottom-left corner"
              className="pointer-events-auto absolute -bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize rounded-sm border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'se')}
              title="Drag to resize (hold Shift to keep aspect ratio)"
              aria-label="Resize bottom-right corner"
              className="pointer-events-auto absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-[var(--accent)] bg-white shadow"
            />

            {/* Edge stretch handles (horizontal / vertical) */}
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'n')}
              title="Drag to stretch height"
              aria-label="Resize top edge"
              className="pointer-events-auto absolute -top-1 left-1/2 h-2 w-5 -translate-x-1/2 cursor-ns-resize rounded-full border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 's')}
              title="Drag to stretch height"
              aria-label="Resize bottom edge"
              className="pointer-events-auto absolute -bottom-1 left-1/2 h-2 w-5 -translate-x-1/2 cursor-ns-resize rounded-full border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'w')}
              title="Drag to stretch width"
              aria-label="Resize left edge"
              className="pointer-events-auto absolute top-1/2 -left-1 h-5 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[var(--accent)] bg-white shadow"
            />
            <button
              type="button"
              onPointerDown={(e) => startCornerResize(e, 'e')}
              title="Drag to stretch width"
              aria-label="Resize right edge"
              className="pointer-events-auto absolute top-1/2 -right-1 h-5 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[var(--accent)] bg-white shadow"
            />

            {/* Action bar above selection */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute -top-9 right-0 flex items-center gap-0.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)] p-0.5 shadow-lg"
            >
              <button
                type="button"
                onClick={() => rotateFloatingSelection('ccw')}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="Rotate 90° counter-clockwise"
                aria-label="Rotate left 90 degrees"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => rotateFloatingSelection('cw')}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="Rotate 90° clockwise"
                aria-label="Rotate right 90 degrees"
              >
                <RotateCw className="h-3 w-3" />
              </button>
              {frames.length > 1 && (
                <label
                  className="flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  title="When checked, applying this selection resize/move also updates the same area on all other frames"
                >
                  <input
                    type="checkbox"
                    checked={applyToAllFrames}
                    onChange={(e) => setApplyToAllFrames(e.target.checked)}
                    className="h-3 w-3 rounded accent-[var(--accent)]"
                  />
                  <span>All Frames</span>
                </label>
              )}
              {floatingRef.current && (
                <button
                  type="button"
                  onClick={liftSelectionToNewLayer}
                  className="flex h-6 items-center gap-1 rounded px-1.5 text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  title="Move selection into its own layer"
                >
                  <Layers className="h-3 w-3" />
                  <span>New Layer</span>
                </button>
              )}
              <button
                type="button"
                onClick={commitFloatingSelection}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="Apply selection (Esc)"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={deleteFloatingSelection}
                className="flex h-6 w-6 items-center justify-center rounded text-[#ef4444] hover:bg-[#ef4444]/15"
                title="Delete selected area (Backspace)"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom status overlay (desktop only) */}
      <div className="pointer-events-none hidden md:flex absolute bottom-3 left-3 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-panel)]/95 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
        <span>{cursorPos ? `${cursorPos.x}, ${cursorPos.y}` : '— , —'}</span>
        <span className="h-3 w-px bg-[var(--border)]" />
        <span>{Math.round(zoom * 100)}%</span>
        <span className="h-3 w-px bg-[var(--border)]" />
        <span className="text-[var(--text-muted)]">Middle-drag or Space + Drag to pan</span>
      </div>

      <div
        className="absolute right-3 bottom-3 z-20 flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-panel)]/92 p-0.5 backdrop-blur-sm"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerMove={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setZoom(Math.max(0.2, Math.round(zoom * 0.75 * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="px-1 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)] md:hidden">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && window.innerWidth < 768 && containerRef.current) {
              const rect = containerRef.current.getBoundingClientRect()
              const pad = 20
              const fitZoom = Math.min((rect.width - pad) / width, (rect.height - pad) / height)
              setZoom(Math.max(0.2, Math.min(48, Math.round(fitZoom * 100) / 100)))
              setPan(0, 0)
              return
            }
            resetView()
          }}
          className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Reset view"
          aria-label="Reset view"
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(Math.min(48, Math.round(zoom * 1.35 * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live round brush reticle for Smooth / Drawing / Soft Eraser */}
      {showBrushPreview &&
        brushClientPos &&
        (isDrawing || brushMode === 'smooth' || (tool === 'eraser' && eraserMode === 'soft')) && (
          <div
            className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: brushClientPos.x,
              top: brushClientPos.y,
              width: previewDiameter,
              height: previewDiameter,
              border:
                tool === 'eraser'
                  ? eraserMode === 'soft'
                    ? '1.5px dashed rgba(255,255,255,0.9)'
                    : '1.5px solid rgba(239,68,68,0.95)'
                  : `1.5px solid ${color}`,
              boxShadow: '0 0 0 1px rgba(0,0,0,0.45)',
            }}
          >
            {showSizeBadge && (
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white shadow">
                {brushSize}px
              </span>
            )}
          </div>
        )}

      {/* Live Eyedropper cursor indicator + color swatch preview */}
      {showEyedropperCursor && brushClientPos && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: brushClientPos.x,
            top: brushClientPos.y,
          }}
        >
          {/* Eyedropper tip positioned directly at cursor coordinate */}
          <Pipette
            className="h-5 w-5 -translate-x-0.5 -translate-y-4.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
            strokeWidth={2.2}
          />
          {/* Live sampled color pill + swatch */}
          <div className="flex -translate-y-2 translate-x-4 items-center gap-1.5 rounded-full border border-white/20 bg-black/85 px-2 py-0.5 shadow-lg backdrop-blur-sm">
            <span
              className={`h-3.5 w-3.5 shrink-0 rounded-full border border-white/60 ${
                !eyedropperColor ? 'checkerboard' : ''
              }`}
              style={eyedropperColor ? { backgroundColor: eyedropperColor } : undefined}
            />
            <span className="font-mono text-[10px] font-semibold uppercase text-white">
              {eyedropperColor ?? 'none'}
            </span>
          </div>
        </div>
      )}

      {/* Alt + Right-Click Quick Context Menu */}
      {contextMenu && (
        <div
          className="fixed inset-0 z-50"
          onPointerDown={(e) => {
            e.stopPropagation()
            setContextMenu(null)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            setContextMenu(null)
          }}
        >
          <div
            role="menu"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.min(contextMenu.x, window.innerWidth - 220),
              top: Math.min(contextMenu.y, window.innerHeight - 320),
            }}
            className="fixed w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-2xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setTool('select')
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <span className="flex items-center gap-2">
                <MousePointer2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Select Pixels
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">9</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                duplicateFrame(activeFrameId)
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <span className="flex items-center gap-2">
                <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Duplicate Frame
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">Ctrl+D</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                addFrame()
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Add Blank Frame
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                addLayer()
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Layers className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              New Layer
            </button>

            <div className="my-1 h-px bg-[var(--border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                flipActiveLayer('horizontal')
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Flip Horizontal
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                flipActiveLayer('vertical')
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <FlipVertical2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Flip Vertical
            </button>

            <div className="my-1 h-px bg-[var(--border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOnionSkin(!onionSkin)
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <span className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                {onionSkin ? 'Hide Onion Skin' : 'Show Onion Skin'}
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">Z</span>
            </button>

            {studioMode === 'pixel' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowGrid(!showGrid)
                  setContextMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2">
                  <Grid3X3 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  {showGrid ? 'Hide Grid' : 'Show Grid'}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">G</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                resetView()
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Reset View
            </button>

            <div className="my-1 h-px bg-[var(--border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                clearActiveLayer()
                setContextMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Clear Layer
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={frames.length <= 1}
              onClick={() => {
                deleteFrame(activeFrameId)
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[#ef4444] hover:bg-[#ef4444]/12 disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <span className="flex items-center gap-2">
                <Trash2 className="h-3.5 w-3.5" />
                Delete Frame
              </span>
              <span className="text-[10px] opacity-80">Backspace</span>
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
