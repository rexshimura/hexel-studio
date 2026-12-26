import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import type { VectorPoint, VectorShape } from '@/types'
import {
  findHoveredSubPathIndex,
  findNearestSegmentIndex,
  getPaperHex,
  getPolylineTrimTarget,
  getShapeBounds,
  hitTestVectorShape,
  moveVectorShape,
  pointsToSmoothPathD,
  resizeVectorShape,
  simplifyPoints,
  traceRegionFillPoints,
  type PolylineTrimResult,
  type VectorBounds,
} from '@/utils/vectorSvg'

type Corner = 'nw' | 'ne' | 'sw' | 'se'

type DragState =
  | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
  | { kind: 'pen'; points: VectorPoint[] }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'ellipse'; x1: number; y1: number; x2: number; y2: number }
  | {
      kind: 'move'
      shapeId: string
      startX: number
      startY: number
      origShape: VectorShape
      beforeShapes: VectorShape[]
    }
  | {
      kind: 'resize'
      shapeId: string
      corner: Corner
      origBounds: VectorBounds
      origShape: VectorShape
      beforeShapes: VectorShape[]
    }
  | {
      kind: 'node-drag'
      shapeId: string
      pointIndex: number
      beforeShapes: VectorShape[]
    }
  | {
      kind: 'erase'
      beforeShapes: VectorShape[]
      erasedAny: boolean
    }

function renderShapeEl(shape: VectorShape, isSelected = false, zoom = 1, wireframe = false) {
  const isGuide = Boolean(shape.guide)
  const hair = Math.max(0.9, 1.15 / Math.max(0.35, zoom))
  const effectiveStroke = wireframe
    ? isGuide
      ? '#38bdf8'
      : '#22d3ee'
    : isGuide
      ? shape.stroke === 'none'
        ? '#38bdf8'
        : shape.stroke
      : shape.stroke
  const effectiveStrokeWidth = wireframe
    ? hair
    : isGuide
      ? Math.max(1, shape.strokeWidth > 0 ? shape.strokeWidth : 1.2) / Math.max(0.35, zoom)
      : shape.strokeWidth
  const common = {
    stroke: effectiveStroke,
    strokeWidth: effectiveStrokeWidth,
    strokeDasharray: isGuide
      ? `${5 / Math.max(0.35, zoom)} ${4 / Math.max(0.35, zoom)}`
      : undefined,
    fill: wireframe || isGuide ? 'none' : shape.fill,
    opacity: wireframe ? (isGuide ? 0.65 : 0.95) : isGuide ? (shape.stroke === 'none' ? 0.65 : shape.opacity) : shape.opacity,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'data-shape-id': shape.id,
    className: isSelected ? 'cursor-move' : undefined,
  }
  switch (shape.kind) {
    case 'path':
      if (shape.subPaths && shape.subPaths.length > 0 && !isGuide) {
        return (
          <g
            key={shape.id}
            opacity={wireframe ? 0.95 : shape.opacity}
            data-shape-id={shape.id}
            className={isSelected ? 'cursor-move' : undefined}
          >
            {shape.subPaths.map((sp, i) => (
              <path
                key={i}
                d={sp.d}
                stroke={wireframe ? '#22d3ee' : sp.stroke ?? shape.stroke}
                strokeWidth={wireframe ? hair : sp.strokeWidth ?? shape.strokeWidth}
                fill={wireframe ? 'none' : sp.fill ?? shape.fill}
                opacity={wireframe ? 1 : sp.opacity ?? 1}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
        )
      }
      return <path key={shape.id} d={shape.d} {...common} />
    case 'line':
      return (
        <line
          key={shape.id}
          x1={shape.x1}
          y1={shape.y1}
          x2={shape.x2}
          y2={shape.y2}
          {...common}
        />
      )
    case 'rect':
      return (
        <rect
          key={shape.id}
          x={shape.x}
          y={shape.y}
          width={shape.w}
          height={shape.h}
          rx={shape.rx}
          {...common}
        />
      )
    case 'ellipse':
      return (
        <ellipse
          key={shape.id}
          cx={shape.cx}
          cy={shape.cy}
          rx={shape.rx}
          ry={shape.ry}
          {...common}
        />
      )
  }
}

export function VectorViewport() {
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const paperStyle = useEditorStore((s) => s.paperStyle)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const activeLayerId = useEditorStore((s) => s.activeLayerId)
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const panX = useEditorStore((s) => s.panX)
  const panY = useEditorStore((s) => s.panY)
  const setPan = useEditorStore((s) => s.setPan)
  const vectorShapes = useEditorStore((s) => s.vectorShapes)
  const vectorTool = useEditorStore((s) => s.vectorTool)
  const setVectorTool = useEditorStore((s) => s.setVectorTool)
  const vectorEraserMode = useEditorStore((s) => s.vectorEraserMode)
  const vectorWireframe = useEditorStore((s) => s.vectorWireframe)
  const setVectorWireframe = useEditorStore((s) => s.setVectorWireframe)
  const selectedVectorId = useEditorStore((s) => s.selectedVectorId)
  const setSelectedVectorId = useEditorStore((s) => s.setSelectedVectorId)
  const vectorStroke = useEditorStore((s) => s.vectorStroke)
  const vectorFill = useEditorStore((s) => s.vectorFill)
  const vectorStrokeWidth = useEditorStore((s) => s.vectorStrokeWidth)
  const vectorOpacity = useEditorStore((s) => s.vectorOpacity)
  const addVectorShape = useEditorStore((s) => s.addVectorShape)
  const setVectorShapesLive = useEditorStore((s) => s.setVectorShapesLive)
  const commitVectorHistory = useEditorStore((s) => s.commitVectorHistory)
  const deleteVectorShape = useEditorStore((s) => s.deleteVectorShape)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const spaceDownRef = useRef(false)
  const [previewShape, setPreviewShape] = useState<DragState | null>(null)
  const [shiftDown, setShiftDown] = useState(false)
  const [hoverErase, setHoverErase] = useState<
    | { kind: 'trim'; shapeId: string; trim: PolylineTrimResult }
    | { kind: 'subpath'; shapeId: string; subIdx: number; d: string; strokeWidth: number }
    | { kind: 'shape'; shape: VectorShape }
    | null
  >(null)

  useEffect(() => {
    if (vectorTool !== 'eraser') setHoverErase(null)
  }, [vectorTool])

  const frameShapes = vectorShapes.filter((s) => s.frameId === activeFrameId)
  const selectedShape = selectedVectorId
    ? frameShapes.find((s) => s.id === selectedVectorId) ?? null
    : null
  const paperColor = getPaperHex(paperStyle)

  const fitView = () => {
    const el = containerRef.current
    if (!el) return
    const pad = 48
    const zx = (el.clientWidth - pad * 2) / width
    const zy = (el.clientHeight - pad * 2) / height
    const nextZoom = Math.max(0.1, Math.min(4, Math.min(zx, zy)))
    setZoom(Math.round(nextZoom * 100) / 100)
    setPan(0, 0)
  }

  useEffect(() => {
    fitView()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.code === 'Space') {
        spaceDownRef.current = true
      }
      if (e.key === 'Shift') setShiftDown(true)
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedVectorId) {
        e.preventDefault()
        deleteVectorShape(selectedVectorId)
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase()
        if (k === 'v') setVectorTool('select')
        else if (k === 'a') setVectorTool('node')
        else if (k === 'p') setVectorTool('pen')
        else if (k === 'l') setVectorTool('line')
        else if (k === 'r') setVectorTool('rect')
        else if (k === 'o') setVectorTool('ellipse')
        else if (k === 'g') setVectorTool('bucket')
        else if (k === 'e') setVectorTool('eraser')
        else if (k === 'z') setVectorWireframe(!useEditorStore.getState().vectorWireframe)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false
      if (e.key === 'Shift') setShiftDown(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [selectedVectorId, deleteVectorShape, setVectorTool, setVectorWireframe])

  const getSvgCoords = (clientX: number, clientY: number): VectorPoint => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height,
    }
  }

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
    const next = Math.max(0.1, Math.min(20, Math.round(zoom * factor * 100) / 100))
    setZoom(next)
  }

  const findEraseTargetAt = (pt: VectorPoint) => {
    const tol = 12 / Math.max(0.25, zoom)
    const current = useEditorStore.getState().vectorShapes
    const hit = [...current]
      .reverse()
      .find((s) => s.frameId === activeFrameId && hitTestVectorShape(s, pt.x, pt.y, tol))
    if (!hit) return null

    if (vectorEraserMode === 'segment' && (hit.kind === 'line' || hit.kind === 'path')) {
      const trim = getPolylineTrimTarget(hit, current, pt.x, pt.y, tol * 1.4)
      if (trim) {
        return { kind: 'trim' as const, shapeId: hit.id, trim }
      }
    }

    if (vectorEraserMode === 'subpath' && hit.kind === 'path' && hit.subPaths && hit.subPaths.length > 1) {
      const subIdx = findHoveredSubPathIndex(hit, pt.x, pt.y, tol * 1.5)
      if (subIdx !== null) {
        const sp = hit.subPaths[subIdx]
        return {
          kind: 'subpath' as const,
          shapeId: hit.id,
          subIdx,
          d: sp.d,
          strokeWidth: sp.strokeWidth ?? hit.strokeWidth,
        }
      }
    }

    return { kind: 'shape' as const, shape: hit }
  }

  const eraseAt = (pt: VectorPoint) => {
    const current = useEditorStore.getState().vectorShapes
    const hit = [...current]
      .reverse()
      .find((s) => s.frameId === activeFrameId && hitTestVectorShape(s, pt.x, pt.y, 10 / Math.max(0.25, zoom)))
    if (hit && dragRef.current?.kind === 'erase') {
      dragRef.current.erasedAny = true
      setVectorShapesLive(current.filter((s) => s.id !== hit.id))
      if (selectedVectorId === hit.id) setSelectedVectorId(null)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || spaceDownRef.current) {
      e.preventDefault()
      dragRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: panX,
        origPanY: panY,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0) return

    const pt = getSvgCoords(e.clientX, e.clientY)
    e.currentTarget.setPointerCapture(e.pointerId)

    if (vectorTool === 'pen') {
      const next: DragState = { kind: 'pen', points: [pt] }
      dragRef.current = next
      setPreviewShape(next)
      return
    }

    if (vectorTool === 'line' || vectorTool === 'rect' || vectorTool === 'ellipse') {
      const next: DragState = {
        kind: vectorTool,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      }
      dragRef.current = next
      setPreviewShape(next)
      return
    }

    if (vectorTool === 'bucket') {
      const regionPts = traceRegionFillPoints(frameShapes, width, height, pt.x, pt.y)
      if (regionPts && regionPts.length >= 3) {
        const fillColor =
          vectorFill !== 'none'
            ? vectorFill
            : vectorStroke !== 'none'
              ? vectorStroke
              : '#3b82f6'
        addVectorShape({
          kind: 'path',
          frameId: activeFrameId,
          layerId: activeLayerId,
          points: regionPts,
          d: pointsToSmoothPathD(regionPts, true),
          closed: true,
          stroke: 'none',
          strokeWidth: 0,
          fill: fillColor,
          opacity: vectorOpacity,
        } as Omit<VectorShape, 'id'>)
      }
      dragRef.current = null
      return
    }

    if (vectorTool === 'eraser') {
      const target = findEraseTargetAt(pt)
      if (target?.kind === 'trim') {
        const before = useEditorStore.getState().vectorShapes
        const orig = before.find((s) => s.id === target.shapeId)
        if (orig) {
          const { trim } = target
          let after: VectorShape[]

          if (orig.kind === 'line') {
            const replacementLines: VectorShape[] = trim.remainders.map((pts, idx) => ({
              ...orig,
              id: idx === 0 ? orig.id : `vec_${Date.now().toString(36)}_seg_${idx}_${Math.random().toString(36).slice(2, 6)}`,
              x1: pts[0].x,
              y1: pts[0].y,
              x2: pts[pts.length - 1].x,
              y2: pts[pts.length - 1].y,
            }))
            const idx = before.findIndex((s) => s.id === target.shapeId)
            after = [...before.slice(0, idx), ...replacementLines, ...before.slice(idx + 1)]
          } else if (orig.kind === 'path' && orig.subPaths && trim.subIdx >= 0) {
            const targetSp = orig.subPaths[trim.subIdx]
            const newSubPaths = orig.subPaths.flatMap((sp, idx) => {
              if (idx !== trim.subIdx) return [sp]
              return trim.remainders.map((pts) => ({
                ...targetSp,
                points: pts,
                closed: false,
                d: pointsToSmoothPathD(pts, false),
              }))
            })
            if (newSubPaths.length === 0) {
              after = before.filter((s) => s.id !== orig.id)
            } else {
              const updated: VectorShape = {
                ...orig,
                subPaths: newSubPaths,
                points: newSubPaths.flatMap((sp) => sp.points),
                d: newSubPaths.map((sp) => sp.d).join(' '),
              }
              after = before.map((s) => (s.id === orig.id ? updated : s))
            }
          } else if (orig.kind === 'path') {
            const replacements: VectorShape[] = trim.remainders.map((pts, idx) => ({
              ...orig,
              id: idx === 0 ? orig.id : `vec_${Date.now().toString(36)}_p_${idx}_${Math.random().toString(36).slice(2, 6)}`,
              points: pts,
              closed: false,
              d: pointsToSmoothPathD(pts, false),
            }))
            const idx = before.findIndex((s) => s.id === target.shapeId)
            after = [...before.slice(0, idx), ...replacements, ...before.slice(idx + 1)]
          } else {
            after = before
          }

          commitVectorHistory(before, after)
          setHoverErase(null)
        }
        dragRef.current = null
        return
      }

      if (target?.kind === 'subpath') {
        const before = useEditorStore.getState().vectorShapes
        const orig = before.find((s) => s.id === target.shapeId)
        if (orig && orig.kind === 'path' && orig.subPaths) {
          const remaining = orig.subPaths.filter((_, i) => i !== target.subIdx)
          const after =
            remaining.length === 0
              ? before.filter((s) => s.id !== orig.id)
              : before.map((s) =>
                  s.id === orig.id
                    ? {
                        ...orig,
                        subPaths: remaining.length > 1 ? remaining : undefined,
                        ...(remaining.length === 1
                          ? {
                              stroke: remaining[0].stroke ?? orig.stroke,
                              strokeWidth: remaining[0].strokeWidth ?? orig.strokeWidth,
                              fill: remaining[0].fill ?? orig.fill,
                              opacity: remaining[0].opacity ?? orig.opacity,
                              closed: remaining[0].closed,
                            }
                          : {}),
                        points: remaining.flatMap((sp) => sp.points),
                        d: remaining.map((sp) => sp.d).join(' '),
                      }
                    : s
                )
          commitVectorHistory(before, after)
          setHoverErase(null)
        }
        dragRef.current = null
        return
      }

      dragRef.current = {
        kind: 'erase',
        beforeShapes: useEditorStore.getState().vectorShapes,
        erasedAny: false,
      }
      eraseAt(pt)
      setHoverErase(null)
      return
    }

    if (vectorTool === 'node') {
      const nodeTol = 11 / Math.max(0.25, zoom)

      // First check if user clicked an anchor node on the currently selected path or line
      if (selectedShape && selectedShape.kind === 'path') {
        const hitIdx = selectedShape.points.findIndex(
          (p) => Math.hypot(pt.x - p.x, pt.y - p.y) <= nodeTol
        )
        if (hitIdx !== -1) {
          if (e.altKey && selectedShape.points.length > 2) {
            const before = useEditorStore.getState().vectorShapes
            const nextPts = selectedShape.points.filter((_, i) => i !== hitIdx)
            const nextShape: VectorShape = {
              ...selectedShape,
              points: nextPts,
              d: pointsToSmoothPathD(nextPts, selectedShape.closed),
            }
            commitVectorHistory(
              before,
              before.map((s) => (s.id === selectedShape.id ? nextShape : s))
            )
            return
          }
          dragRef.current = {
            kind: 'node-drag',
            shapeId: selectedShape.id,
            pointIndex: hitIdx,
            beforeShapes: useEditorStore.getState().vectorShapes,
          }
          return
        }

        // Click on segment between nodes -> insert a new editable anchor point!
        const insertAt = findNearestSegmentIndex(
          selectedShape.points,
          pt.x,
          pt.y,
          selectedShape.closed,
          12 / Math.max(0.25, zoom)
        )
        if (insertAt !== null) {
          const before = useEditorStore.getState().vectorShapes
          const nextPts = [
            ...selectedShape.points.slice(0, insertAt),
            { x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 },
            ...selectedShape.points.slice(insertAt),
          ]
          const nextShape: VectorShape = {
            ...selectedShape,
            points: nextPts,
            d: pointsToSmoothPathD(nextPts, selectedShape.closed),
          }
          const after = before.map((s) => (s.id === selectedShape.id ? nextShape : s))
          setVectorShapesLive(after)
          dragRef.current = {
            kind: 'node-drag',
            shapeId: selectedShape.id,
            pointIndex: insertAt,
            beforeShapes: before,
          }
          return
        }
      }

      if (selectedShape && selectedShape.kind === 'line') {
        const endpoints = [
          { idx: 0, x: selectedShape.x1, y: selectedShape.y1 },
          { idx: 1, x: selectedShape.x2, y: selectedShape.y2 },
        ]
        const hitEnd = endpoints.find((ep) => Math.hypot(pt.x - ep.x, pt.y - ep.y) <= nodeTol)
        if (hitEnd) {
          dragRef.current = {
            kind: 'node-drag',
            shapeId: selectedShape.id,
            pointIndex: hitEnd.idx,
            beforeShapes: useEditorStore.getState().vectorShapes,
          }
          return
        }
      }

      // Otherwise select topmost shape under pointer to edit its points
      const hit = [...frameShapes]
        .reverse()
        .find((s) => hitTestVectorShape(s, pt.x, pt.y, 10 / Math.max(0.25, zoom)))
      setSelectedVectorId(hit ? hit.id : null)
      dragRef.current = null
      return
    }

    // Select tool: check resize handles on selected shape first
    if (selectedShape) {
      const b = getShapeBounds(selectedShape)
      const handleTol = 12 / Math.max(0.25, zoom)
      const corners: Array<{ id: Corner; x: number; y: number }> = [
        { id: 'nw', x: b.x, y: b.y },
        { id: 'ne', x: b.x + b.w, y: b.y },
        { id: 'sw', x: b.x, y: b.y + b.h },
        { id: 'se', x: b.x + b.w, y: b.y + b.h },
      ]
      const hitCorner = corners.find((c) => Math.hypot(pt.x - c.x, pt.y - c.y) <= handleTol)
      if (hitCorner) {
        dragRef.current = {
          kind: 'resize',
          shapeId: selectedShape.id,
          corner: hitCorner.id,
          origBounds: b,
          origShape: selectedShape,
          beforeShapes: useEditorStore.getState().vectorShapes,
        }
        return
      }
    }

    // Otherwise hit-test topmost shape
    const hit = [...frameShapes]
      .reverse()
      .find((s) => hitTestVectorShape(s, pt.x, pt.y, 10 / Math.max(0.25, zoom)))
    if (hit) {
      setSelectedVectorId(hit.id)
      dragRef.current = {
        kind: 'move',
        shapeId: hit.id,
        startX: pt.x,
        startY: pt.y,
        origShape: hit,
        beforeShapes: useEditorStore.getState().vectorShapes,
      }
    } else {
      setSelectedVectorId(null)
      dragRef.current = null
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) {
      if (vectorTool === 'eraser') {
        const pt = getSvgCoords(e.clientX, e.clientY)
        setHoverErase(findEraseTargetAt(pt))
      }
      return
    }

    if (drag.kind === 'pan') {
      setPan(drag.origPanX + (e.clientX - drag.startX), drag.origPanY + (e.clientY - drag.startY))
      return
    }

    const pt = getSvgCoords(e.clientX, e.clientY)

    if (drag.kind === 'pen') {
      const nextPts = [...drag.points, pt]
      drag.points = nextPts
      setPreviewShape({ kind: 'pen', points: nextPts })
      return
    }

    if (drag.kind === 'line' || drag.kind === 'rect' || drag.kind === 'ellipse') {
      let x2 = pt.x
      let y2 = pt.y
      if (e.shiftKey || shiftDown) {
        const dx = x2 - drag.x1
        const dy = y2 - drag.y1
        if (drag.kind === 'rect' || drag.kind === 'ellipse') {
          const size = Math.max(Math.abs(dx), Math.abs(dy))
          x2 = drag.x1 + Math.sign(dx || 1) * size
          y2 = drag.y1 + Math.sign(dy || 1) * size
        } else {
          const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
          const len = Math.hypot(dx, dy)
          x2 = drag.x1 + Math.cos(angle) * len
          y2 = drag.y1 + Math.sin(angle) * len
        }
      }
      drag.x2 = x2
      drag.y2 = y2
      setPreviewShape({ ...drag })
      return
    }

    if (drag.kind === 'erase') {
      eraseAt(pt)
      return
    }

    if (drag.kind === 'move') {
      const dx = pt.x - drag.startX
      const dy = pt.y - drag.startY
      const moved = moveVectorShape(drag.origShape, dx, dy)
      setVectorShapesLive(
        drag.beforeShapes.map((s) => (s.id === drag.shapeId ? moved : s))
      )
      return
    }

    if (drag.kind === 'node-drag') {
      const current = useEditorStore.getState().vectorShapes
      const rx = Math.round(pt.x * 100) / 100
      const ry = Math.round(pt.y * 100) / 100
      setVectorShapesLive(
        current.map((s) => {
          if (s.id !== drag.shapeId) return s
          if (s.kind === 'path') {
            const nextPts = s.points.map((p, i) => (i === drag.pointIndex ? { x: rx, y: ry } : p))
            return { ...s, points: nextPts, d: pointsToSmoothPathD(nextPts, s.closed) }
          }
          if (s.kind === 'line') {
            return drag.pointIndex === 0 ? { ...s, x1: rx, y1: ry } : { ...s, x2: rx, y2: ry }
          }
          return s
        })
      )
      return
    }

    if (drag.kind === 'resize') {
      const ob = drag.origBounds
      let x1 = ob.x
      let y1 = ob.y
      let x2 = ob.x + ob.w
      let y2 = ob.y + ob.h
      if (drag.corner === 'nw' || drag.corner === 'sw') x1 = pt.x
      if (drag.corner === 'ne' || drag.corner === 'se') x2 = pt.x
      if (drag.corner === 'nw' || drag.corner === 'ne') y1 = pt.y
      if (drag.corner === 'sw' || drag.corner === 'se') y2 = pt.y
      const nextBounds: VectorBounds = {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        w: Math.max(4, Math.abs(x2 - x1)),
        h: Math.max(4, Math.abs(y2 - y1)),
      }
      const resized = resizeVectorShape(drag.origShape, ob, nextBounds)
      setVectorShapesLive(
        drag.beforeShapes.map((s) => (s.id === drag.shapeId ? resized : s))
      )
    }
  }

  const handlePointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setPreviewShape(null)
    if (!drag) return

    if (drag.kind === 'pen') {
      const pts = simplifyPoints(drag.points, 8)
      if (pts.length >= 1) {
        addVectorShape({
          kind: 'path',
          frameId: activeFrameId,
          layerId: activeLayerId,
          points: pts,
          d: pointsToSmoothPathD(pts),
          stroke: vectorStroke === 'none' && vectorFill === 'none' ? '#09090b' : vectorStroke,
          strokeWidth: vectorStrokeWidth,
          fill: vectorFill,
          opacity: vectorOpacity,
        } as Omit<VectorShape, 'id'>)
      }
      return
    }

    if (drag.kind === 'line') {
      if (Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) >= 2) {
        addVectorShape({
          kind: 'line',
          frameId: activeFrameId,
          layerId: activeLayerId,
          x1: drag.x1,
          y1: drag.y1,
          x2: drag.x2,
          y2: drag.y2,
          stroke: vectorStroke === 'none' ? '#09090b' : vectorStroke,
          strokeWidth: Math.max(1, vectorStrokeWidth),
          fill: 'none',
          opacity: vectorOpacity,
        } as Omit<VectorShape, 'id'>)
      }
      return
    }

    if (drag.kind === 'rect') {
      const w = Math.abs(drag.x2 - drag.x1)
      const h = Math.abs(drag.y2 - drag.y1)
      if (w >= 2 || h >= 2) {
        addVectorShape({
          kind: 'rect',
          frameId: activeFrameId,
          layerId: activeLayerId,
          x: Math.min(drag.x1, drag.x2),
          y: Math.min(drag.y1, drag.y2),
          w: Math.max(2, w),
          h: Math.max(2, h),
          stroke: vectorStroke,
          strokeWidth: vectorStrokeWidth,
          fill: vectorFill === 'none' && vectorStroke === 'none' ? '#3b82f6' : vectorFill,
          opacity: vectorOpacity,
        } as Omit<VectorShape, 'id'>)
      }
      return
    }

    if (drag.kind === 'ellipse') {
      const rx = Math.abs(drag.x2 - drag.x1) / 2
      const ry = Math.abs(drag.y2 - drag.y1) / 2
      if (rx >= 1 || ry >= 1) {
        addVectorShape({
          kind: 'ellipse',
          frameId: activeFrameId,
          layerId: activeLayerId,
          cx: (drag.x1 + drag.x2) / 2,
          cy: (drag.y1 + drag.y2) / 2,
          rx: Math.max(1, rx),
          ry: Math.max(1, ry),
          stroke: vectorStroke,
          strokeWidth: vectorStrokeWidth,
          fill: vectorFill === 'none' && vectorStroke === 'none' ? '#3b82f6' : vectorFill,
          opacity: vectorOpacity,
        } as Omit<VectorShape, 'id'>)
      }
      return
    }

    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'node-drag') {
      const after = useEditorStore.getState().vectorShapes
      if (after !== drag.beforeShapes) {
        commitVectorHistory(drag.beforeShapes, after)
      }
      return
    }

    if (drag.kind === 'erase' && drag.erasedAny) {
      commitVectorHistory(drag.beforeShapes, useEditorStore.getState().vectorShapes)
    }
  }

  const selBounds = selectedShape ? getShapeBounds(selectedShape) : null
  const handleR = 5.5 / Math.max(0.25, zoom)

  const cursorClass =
    vectorTool === 'select'
      ? 'cursor-default'
      : vectorTool === 'eraser'
        ? 'cursor-cell'
        : 'cursor-crosshair'

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--bg-app)] select-none"
    >
      {/* Crisp scalable SVG artboard */}
      <div
        style={{
          transform: `translate(${panX}px, ${panY}px)`,
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          width={Math.round(width * zoom)}
          height={Math.round(height * zoom)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setHoverErase(null)}
          onDoubleClick={(e) => {
            if (vectorTool !== 'select') return
            const pt = getSvgCoords(e.clientX, e.clientY)
            const hit = [...frameShapes]
              .reverse()
              .find((s) => hitTestVectorShape(s, pt.x, pt.y, 10 / Math.max(0.25, zoom)))
            if (hit && (hit.kind === 'path' || hit.kind === 'line')) {
              setSelectedVectorId(hit.id)
              setVectorTool('node')
            }
          }}
          className={`block touch-none rounded-sm shadow-2xl ${paperColor === null ? 'checkerboard' : ''} ${cursorClass}`}
          style={{
            backgroundColor: paperColor ?? undefined,
            boxShadow: '0 14px 42px rgba(0,0,0,0.34), 0 0 0 1px rgba(128,128,128,0.28)',
          }}
        >
          {/* Saved vector shapes */}
          {frameShapes.map((shape) => renderShapeEl(shape, shape.id === selectedVectorId, zoom, vectorWireframe))}

          {/* Wireframe anchor & center points overlay */}
          {vectorWireframe && (
            <g pointerEvents="none">
              {frameShapes.map((shape) => {
                const pr = Math.max(1.8, 2.8 / Math.max(0.35, zoom))
                const sw = Math.max(0.8, 1.1 / Math.max(0.35, zoom))
                const dot = (cx: number, cy: number, key: string, accent = false) => (
                  <circle
                    key={key}
                    cx={cx}
                    cy={cy}
                    r={accent ? pr * 1.15 : pr}
                    fill={accent ? '#0ea5e9' : '#0b0f17'}
                    stroke="#38bdf8"
                    strokeWidth={sw}
                  />
                )
                if (shape.kind === 'line') {
                  return (
                    <g key={`wp-${shape.id}`}>
                      {dot(shape.x1, shape.y1, 'a')}
                      {dot(shape.x2, shape.y2, 'b')}
                    </g>
                  )
                }
                if (shape.kind === 'rect') {
                  return (
                    <g key={`wp-${shape.id}`}>
                      {dot(shape.x, shape.y, 'nw')}
                      {dot(shape.x + shape.w, shape.y, 'ne')}
                      {dot(shape.x + shape.w, shape.y + shape.h, 'se')}
                      {dot(shape.x, shape.y + shape.h, 'sw')}
                      {dot(shape.x + shape.w / 2, shape.y + shape.h / 2, 'c', true)}
                    </g>
                  )
                }
                if (shape.kind === 'ellipse') {
                  return (
                    <g key={`wp-${shape.id}`}>
                      {dot(shape.cx, shape.cy - shape.ry, 'n')}
                      {dot(shape.cx + shape.rx, shape.cy, 'e')}
                      {dot(shape.cx, shape.cy + shape.ry, 's')}
                      {dot(shape.cx - shape.rx, shape.cy, 'w')}
                      {dot(shape.cx, shape.cy, 'c', true)}
                    </g>
                  )
                }
                const allPts = shape.subPaths
                  ? shape.subPaths.flatMap((sp) => sp.points)
                  : shape.points
                return (
                  <g key={`wp-${shape.id}`}>
                    {allPts.map((p, idx) => dot(p.x, p.y, `${idx}`, idx === 0))}
                  </g>
                )
              })}
            </g>
          )}

          {/* Glowing red Eraser hover highlight (Segment, Path, or Layer) */}
          {vectorTool === 'eraser' && hoverErase?.kind === 'trim' && (
            <g pointerEvents="none">
              <path
                d={pointsToSmoothPathD(hoverErase.trim.removedPts, false)}
                fill="none"
                stroke="#ef4444"
                strokeWidth={Math.max(6, 7 / Math.max(0.35, zoom))}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.45}
              />
              <path
                d={pointsToSmoothPathD(hoverErase.trim.removedPts, false)}
                fill="none"
                stroke="#ef4444"
                strokeWidth={Math.max(2.5, 3 / Math.max(0.35, zoom))}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {vectorTool === 'eraser' && hoverErase?.kind === 'subpath' && (
            <g pointerEvents="none">
              <path
                d={hoverErase.d}
                fill="none"
                stroke="#ef4444"
                strokeWidth={Math.max(hoverErase.strokeWidth + 4, 6 / Math.max(0.35, zoom))}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />
            </g>
          )}
          {vectorTool === 'eraser' && hoverErase?.kind === 'shape' && (
            <g pointerEvents="none" opacity={0.85}>
              {hoverErase.shape.kind === 'line' && (
                <line
                  x1={hoverErase.shape.x1}
                  y1={hoverErase.shape.y1}
                  x2={hoverErase.shape.x2}
                  y2={hoverErase.shape.y2}
                  stroke="#ef4444"
                  strokeWidth={Math.max(hoverErase.shape.strokeWidth + 4, 5 / Math.max(0.35, zoom))}
                  strokeLinecap="round"
                />
              )}
              {hoverErase.shape.kind === 'rect' && (
                <rect
                  x={hoverErase.shape.x}
                  y={hoverErase.shape.y}
                  width={hoverErase.shape.w}
                  height={hoverErase.shape.h}
                  rx={hoverErase.shape.rx}
                  fill="rgba(239,68,68,0.18)"
                  stroke="#ef4444"
                  strokeWidth={Math.max(2.5, 3 / Math.max(0.35, zoom))}
                />
              )}
              {hoverErase.shape.kind === 'ellipse' && (
                <ellipse
                  cx={hoverErase.shape.cx}
                  cy={hoverErase.shape.cy}
                  rx={hoverErase.shape.rx}
                  ry={hoverErase.shape.ry}
                  fill="rgba(239,68,68,0.18)"
                  stroke="#ef4444"
                  strokeWidth={Math.max(2.5, 3 / Math.max(0.35, zoom))}
                />
              )}
              {hoverErase.shape.kind === 'path' && (
                <path
                  d={hoverErase.shape.d}
                  fill={hoverErase.shape.fill !== 'none' ? 'rgba(239,68,68,0.22)' : 'none'}
                  stroke="#ef4444"
                  strokeWidth={Math.max(hoverErase.shape.strokeWidth + 4, 5 / Math.max(0.35, zoom))}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          )}

          {/* Live drawing preview */}
          {previewShape?.kind === 'pen' && previewShape.points.length > 0 && (
            <path
              d={pointsToSmoothPathD(previewShape.points)}
              stroke={vectorStroke === 'none' && vectorFill === 'none' ? '#09090b' : vectorStroke}
              strokeWidth={vectorStrokeWidth}
              fill={vectorFill}
              opacity={vectorOpacity}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}
          {previewShape?.kind === 'line' && (
            <line
              x1={previewShape.x1}
              y1={previewShape.y1}
              x2={previewShape.x2}
              y2={previewShape.y2}
              stroke={vectorStroke === 'none' ? '#09090b' : vectorStroke}
              strokeWidth={Math.max(1, vectorStrokeWidth)}
              opacity={vectorOpacity}
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}
          {previewShape?.kind === 'rect' && (
            <rect
              x={Math.min(previewShape.x1, previewShape.x2)}
              y={Math.min(previewShape.y1, previewShape.y2)}
              width={Math.abs(previewShape.x2 - previewShape.x1)}
              height={Math.abs(previewShape.y2 - previewShape.y1)}
              stroke={vectorStroke}
              strokeWidth={vectorStrokeWidth}
              fill={vectorFill}
              opacity={vectorOpacity}
              pointerEvents="none"
            />
          )}
          {previewShape?.kind === 'ellipse' && (
            <ellipse
              cx={(previewShape.x1 + previewShape.x2) / 2}
              cy={(previewShape.y1 + previewShape.y2) / 2}
              rx={Math.abs(previewShape.x2 - previewShape.x1) / 2}
              ry={Math.abs(previewShape.y2 - previewShape.y1) / 2}
              stroke={vectorStroke}
              strokeWidth={vectorStrokeWidth}
              fill={vectorFill}
              opacity={vectorOpacity}
              pointerEvents="none"
            />
          )}

          {/* Selection bounding box + corner resize handles (Select tool) */}
          {selBounds && vectorTool === 'select' && (
            <g pointerEvents="none">
              <rect
                x={selBounds.x}
                y={selBounds.y}
                width={selBounds.w}
                height={selBounds.h}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={1.5 / Math.max(0.25, zoom)}
                strokeDasharray={`${4 / Math.max(0.25, zoom)} ${3 / Math.max(0.25, zoom)}`}
              />
              {[
                [selBounds.x, selBounds.y],
                [selBounds.x + selBounds.w, selBounds.y],
                [selBounds.x, selBounds.y + selBounds.h],
                [selBounds.x + selBounds.w, selBounds.y + selBounds.h],
              ].map(([cx, cy], idx) => (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={handleR}
                  fill="#ffffff"
                  stroke="#3b82f6"
                  strokeWidth={1.5 / Math.max(0.25, zoom)}
                />
              ))}
            </g>
          )}

          {/* Adobe-style Anchor Node Handles (Edit Points tool) */}
          {vectorTool === 'node' && selectedShape && selectedShape.kind === 'path' && (
            <g pointerEvents="none">
              <path
                d={selectedShape.d}
                fill="none"
                stroke="#3b82f6"
                strokeWidth={1.2 / Math.max(0.25, zoom)}
                strokeDasharray={`${3 / Math.max(0.25, zoom)} ${2 / Math.max(0.25, zoom)}`}
              />
              {selectedShape.points.map((p, idx) => (
                <circle
                  key={idx}
                  cx={p.x}
                  cy={p.y}
                  r={4.8 / Math.max(0.25, zoom)}
                  fill={idx === 0 ? '#3b82f6' : '#ffffff'}
                  stroke="#3b82f6"
                  strokeWidth={1.5 / Math.max(0.25, zoom)}
                />
              ))}
            </g>
          )}

          {vectorTool === 'node' && selectedShape && selectedShape.kind === 'line' && (
            <g pointerEvents="none">
              <line
                x1={selectedShape.x1}
                y1={selectedShape.y1}
                x2={selectedShape.x2}
                y2={selectedShape.y2}
                stroke="#3b82f6"
                strokeWidth={1.2 / Math.max(0.25, zoom)}
                strokeDasharray={`${3 / Math.max(0.25, zoom)} ${2 / Math.max(0.25, zoom)}`}
              />
              {[
                { x: selectedShape.x1, y: selectedShape.y1 },
                { x: selectedShape.x2, y: selectedShape.y2 },
              ].map((p, idx) => (
                <circle
                  key={idx}
                  cx={p.x}
                  cy={p.y}
                  r={5.2 / Math.max(0.25, zoom)}
                  fill="#ffffff"
                  stroke="#3b82f6"
                  strokeWidth={1.6 / Math.max(0.25, zoom)}
                />
              ))}
            </g>
          )}
        </svg>
      </div>

      {/* Crisp floating zoom controls */}
      <div className="absolute right-4 bottom-4 flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 p-1 shadow-lg backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setZoom(Math.max(0.1, Math.round((zoom / 1.25) * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-12 text-center text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom(Math.min(20, Math.round(zoom * 1.25 * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Zoom in (lossless)"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={fitView}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Fit artboard"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
