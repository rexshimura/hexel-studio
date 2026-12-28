import { useEffect, useRef, useState } from 'react'
import {
  Brush,
  ChevronDown,
  Circle,
  Eraser,
  Feather,
  FlipHorizontal2,
  FlipVertical2,
  Highlighter,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  PenLine,
  Pencil,
  Pipette,
  Square,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import type { PenType, ToolId } from '@/types'

interface PixelToolDef {
  id: ToolId
  label: string
  shortcut: string
  description: string
  icon: typeof Pencil
}

interface DrawingToolDef {
  key: string
  label: string
  shortcut: string
  description: string
  icon: typeof Pencil
  image?: string
  imageClass?: string
  tintable?: boolean
  pen?: PenType
  tool: ToolId
  isWiggle?: boolean
  dividerBefore?: boolean
}

const PIXEL_TOOLS: PixelToolDef[] = [
  { id: 'pencil', label: 'Pencil / Brush', shortcut: '1', description: 'Draw crisp pixels or smooth strokes.', icon: Pencil },
  { id: 'eraser', label: 'Eraser', shortcut: '2', description: 'Erase pixels from the active layer.', icon: Eraser },
  { id: 'bucket', label: 'Fill Bucket', shortcut: '3', description: 'Flood-fill connected color regions.', icon: PaintBucket },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: '4', description: 'Sample a color from the canvas.', icon: Pipette },
  { id: 'line', label: 'Line', shortcut: '5', description: 'Draw straight pixel lines.', icon: Minus },
  { id: 'rect', label: 'Rectangle', shortcut: '6', description: 'Draw outlined or filled boxes.', icon: Square },
  { id: 'ellipse', label: 'Ellipse', shortcut: '7', description: 'Draw circles and ellipses.', icon: Circle },
  { id: 'move', label: 'Move Layer / Group', shortcut: '8', description: 'Drag the active layer or group.', icon: Move },
  { id: 'select', label: 'Select & Move Area', shortcut: '9', description: 'Select, move, resize & rotate pixels.', icon: MousePointer2 },
]

const DRAWING_TOOLS: DrawingToolDef[] = [
  // Static Pens (1-7) — zoomed-in, right-aligned so >half the body sits tucked off the left edge
  { key: 'ballpoint', label: 'Solid Pen', shortcut: '1', description: 'Clean, solid everyday ink line.', icon: PenLine, image: '/tools/drawing/ballpoint.png', imageClass: 'h-[28px] w-[196px]', tintable: true, pen: 'ballpoint', tool: 'pencil' },
  { key: 'brushpen', label: 'Ink Pen', shortcut: '2', description: 'Expressive speed-sensitive tapered ink.', icon: Feather, image: '/tools/drawing/brushpen.png', imageClass: 'h-[28px] w-[196px]', tintable: true, pen: 'brushpen', tool: 'pencil' },
  { key: 'paintbrush', label: 'Paint Brush', shortcut: '3', description: 'Bold flat-bristle acrylic paint stroke with ragged edges.', icon: Brush, image: '/tools/drawing/paintbrush.png', imageClass: 'h-[28px] w-[260px]', tintable: true, pen: 'paintbrush', tool: 'pencil' },
  { key: 'highlighter', label: 'Highlighter', shortcut: '4', description: 'One smooth, uniform translucent stroke.', icon: Highlighter, image: '/tools/drawing/highlighter.png', imageClass: 'h-[34px] w-[196px]', tintable: true, pen: 'highlighter', tool: 'pencil' },
  { key: 'pencil', label: 'Graphite Pencil', shortcut: '5', description: 'Bold textured graphite sketching.', icon: Pencil, image: '/tools/drawing/pencil.png', imageClass: 'h-[25px] w-[196px]', tintable: true, pen: 'pencil', tool: 'pencil' },
  { key: 'crayon', label: 'Crayon', shortcut: '6', description: 'Rich waxy textured crayon stroke.', icon: Brush, image: '/tools/drawing/crayon.png', imageClass: 'h-[27px] w-[196px]', tintable: true, pen: 'crayon', tool: 'pencil' },
  { key: 'pushmarker', label: 'Push Marker', shortcut: '7', description: 'Layered felt/bristle marker with dry-stroke streaks.', icon: PenLine, image: '/tools/drawing/pushmarker.png', imageClass: 'h-[28px] w-[196px]', tintable: true, pen: 'pushmarker', tool: 'pencil' },
  { key: 'spraycan', label: 'Spray Can', shortcut: '8', description: 'Aerosol spray paint with misty core, splatter & graffiti caps.', icon: Brush, image: '/tools/drawing/spraycan.png', imageClass: 'h-[32px] w-[158px]', tintable: true, pen: 'spraycan', tool: 'pencil' },

  // Animated Wiggle Pens (W+1 to W+6)
  { key: 'wiggle-solid', label: 'Wiggle Solid Pen', shortcut: 'W+1', description: 'Animated boiling solid line.', icon: PenLine, image: '/tools/drawing/wiggle-solid.png', imageClass: 'h-[30px] w-[196px]', tintable: true, pen: 'wiggle-solid', tool: 'pencil', isWiggle: true, dividerBefore: true },
  { key: 'wiggle-ink', label: 'Wiggle Ink Pen', shortcut: 'W+2', description: 'Animated boiling tapered ink.', icon: Feather, image: '/tools/drawing/wiggle-ink.png', imageClass: 'h-[28px] w-[196px]', tintable: true, pen: 'wiggle-ink', tool: 'pencil', isWiggle: true },
  { key: 'wiggle-paintbrush', label: 'Wiggle Paint Brush', shortcut: 'W+3', description: 'Animated boiling flat-bristle acrylic paint stroke.', icon: Brush, image: '/tools/drawing/wiggle-paintbrush.png', imageClass: 'h-[28px] w-[240px]', tintable: true, pen: 'wiggle-paintbrush', tool: 'pencil', isWiggle: true },
  { key: 'wiggle-highlighter', label: 'Wiggle Highlighter', shortcut: 'W+4', description: 'Animated boiling translucent tint.', icon: Highlighter, image: '/tools/drawing/wiggle-highlighter.png', imageClass: 'h-[34px] w-[196px]', tintable: true, pen: 'wiggle-highlighter', tool: 'pencil', isWiggle: true },
  { key: 'wiggle-graphite', label: 'Wiggle Graphite', shortcut: 'W+5', description: 'Animated boiling graphite texture.', icon: Pencil, image: '/tools/drawing/wiggle-graphite.png', imageClass: 'h-[26px] w-[196px]', tintable: true, pen: 'wiggle-graphite', tool: 'pencil', isWiggle: true },
  { key: 'wiggle-crayon', label: 'Wiggle Crayon', shortcut: 'W+6', description: 'Animated boiling waxy crayon.', icon: Brush, image: '/tools/drawing/wiggle-crayon.png', imageClass: 'h-[28px] w-[196px]', tintable: true, pen: 'wiggle-crayon', tool: 'pencil', isWiggle: true },

  // Drawing Utility Tools (B, E, J, X)
  { key: 'bucket', label: 'Fill Bucket', shortcut: 'B', description: 'Flood-fill enclosed areas with color.', icon: PaintBucket, image: '/tools/drawing/bucket.png', imageClass: 'h-[48px] w-[50px] -ml-[12px]', tintable: true, tool: 'bucket', dividerBefore: true },
  { key: 'eyedropper', label: 'Eyedropper', shortcut: 'E', description: 'Pick a color directly from the paper.', icon: Pipette, image: '/tools/drawing/eyedropper.png', imageClass: 'h-[30px] w-[136px]', tintable: true, tool: 'eyedropper' },
  { key: 'smudge', label: 'Smudge Tool', shortcut: 'J', description: 'Push, pull, and blend non-wiggle colors on the active layer.', icon: Brush, image: '/tools/drawing/smudge.png', imageClass: 'h-[28px] w-[220px]', tintable: false, tool: 'smudge' },
  { key: 'eraser', label: 'Eraser', shortcut: 'X', description: 'Clear strokes from the active layer.', icon: Eraser, image: '/tools/drawing/eraser.png', imageClass: 'h-[30px] w-[100px]', tintable: false, tool: 'eraser' },
]

const DRAWING_ACTION_TIPS: Record<string, { label: string; shortcut: string; description: string }> = {
  move: { label: 'Move Layer / Group', shortcut: 'M', description: 'Drag to reposition the active layer or group.' },
  select: { label: 'Select & Move Area', shortcut: 'S', description: 'Select, move, resize & rotate strokes.' },
  'flip-h': { label: 'Flip Horizontal', shortcut: 'Alt+I', description: 'Mirror the active layer left to right.' },
  'flip-v': { label: 'Flip Vertical', shortcut: 'Alt+O', description: 'Mirror the active layer top to bottom.' },
  'remove-bg': { label: 'Remove White BG', shortcut: 'Alt+R', description: 'Clear white or solid outer backgrounds.' },
  clear: { label: 'Clear Selected Frame Canvas', shortcut: 'Alt+C', description: 'Erase everything on the selected frame canvas.' },
}

const DRAWING_TRANSFORM_TOOLS: Array<{
  key: string
  label: string
  shortcut: string
  icon: typeof Move
  tool: ToolId
}> = [
  { key: 'move', label: 'Move Layer / Group', shortcut: 'M', icon: Move, tool: 'move' },
  { key: 'select', label: 'Select & Move Area', shortcut: 'S', icon: MousePointer2, tool: 'select' },
]

function TintedToolSprite({
  src,
  className,
  color,
  active,
  tintable,
  isWiggle,
  centered,
}: {
  src: string
  className: string
  color: string
  active: boolean
  tintable: boolean
  isWiggle?: boolean
  centered?: boolean
}) {
  const maskStyle = {
    backgroundColor: color,
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: centered ? 'center' : 'right center',
    maskPosition: centered ? 'center' : 'right center',
  } as const

  const motionClass = centered
    ? active
      ? 'scale-[1.1] -rotate-6 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]'
      : 'opacity-85 group-hover/tool:scale-[1.05] group-hover/tool:opacity-100'
    : active
      ? 'translate-x-[12px] scale-[1.03] drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]'
      : 'translate-x-0 opacity-90 group-hover/tool:translate-x-[6px] group-hover/tool:opacity-100'

  return (
    <div
      className={`pointer-events-none relative isolate shrink-0 transition-transform duration-200 ease-out will-change-transform ${
        centered ? '' : 'origin-right'
      } ${motionClass} ${isWiggle && active ? 'drop-shadow-[0_5px_14px_rgba(0,0,0,0.55)]' : ''} ${className}`}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className={`block h-full w-full select-none object-contain ${centered ? 'object-center' : 'object-right'}`}
      />
      {tintable && color && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              ...maskStyle,
              mixBlendMode: 'color',
              opacity: active ? 0.96 : 0.25,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              ...maskStyle,
              mixBlendMode: 'multiply',
              opacity: active ? 0.38 : 0,
            }}
          />
        </>
      )}
    </div>
  )
}

function StrokePreview({
  kind,
  color,
  highlighterTip = 'round',
}: {
  kind: string
  color: string
  highlighterTip?: 'round' | 'square'
}) {
  const strokeColor = color || 'currentColor'
  const hlCap = highlighterTip === 'square' ? 'butt' : 'round'

  if (kind === 'ballpoint') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 18 C34 6, 56 23, 78 13 C98 4, 114 20, 130 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (kind === 'brushpen') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        {/* True tapered calligraphic ink stroke: thin start -> thick belly -> flick tail */}
        <path
          d="M8 19 C24 9, 44 6, 62 14 C80 22, 102 18, 128 8 C114 14, 92 20, 74 17 C54 13, 34 11, 16 20 Z"
          fill={strokeColor}
          opacity="0.96"
        />
        <path
          d="M8 19 C26 8, 48 6, 68 14 C88 21, 110 16, 130 8"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (kind === 'highlighter') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M14 14 L126 14"
          fill="none"
          stroke={strokeColor}
          strokeWidth="16"
          strokeLinecap={hlCap}
          opacity="0.34"
        />
      </svg>
    )
  }
  if (kind === 'pencil') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 17 C34 8, 56 22, 78 13 C98 5, 114 19, 130 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeDasharray="1.6 1.1 2.2 0.9"
          opacity="0.72"
        />
        <path
          d="M11 18 C35 9, 57 23, 79 14 C99 6, 115 20, 129 13"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeDasharray="0.9 1.4 1.3 1"
          opacity="0.48"
        />
      </svg>
    )
  }
  if (kind === 'paintbrush') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        {/* Bold arched flat-bristle acrylic swoosh */}
        <path
          d="M16 18 C36 6, 54 7, 74 15 C92 22, 108 19, 125 14"
          fill="none"
          stroke={strokeColor}
          strokeWidth="9.5"
          strokeLinecap="butt"
          opacity="0.95"
        />
        {/* Ragged bristle fringes along top/bottom edges and entry/exit */}
        <path
          d="M13 14.5 C34 2.5, 54 3.5, 75 11.5 C93 18.5, 110 15.5, 127 10.5"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeDasharray="16 2 44 1.5 34 2.5"
          opacity="0.72"
        />
        <path
          d="M14 16.5 C35 4.5, 54 5.5, 74 13.5 C92 20.5, 109 17.5, 129 12.2"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          opacity="0.9"
        />
        <path
          d="M17 19.5 C37 7.5, 55 8.5, 74 16.5 C92 23.5, 108 20.5, 128 15.6"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
          opacity="0.9"
        />
        <path
          d="M19 21.5 C38 9.8, 56 10.8, 74 18.6 C92 25.4, 107 22.4, 126 17.4"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.25"
          strokeDasharray="22 2.5 38 2 28 2"
          opacity="0.68"
        />
      </svg>
    )
  }
  if (kind === 'pushmarker') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        {/* Pooled ink start & end dabs */}
        <circle cx="16" cy="18" r="4.2" fill={strokeColor} opacity="0.68" />
        <circle cx="16" cy="18" r="2.8" fill={strokeColor} opacity="0.55" />
        <circle cx="124" cy="13" r="4.2" fill={strokeColor} opacity="0.68" />
        <circle cx="124" cy="13" r="2.8" fill={strokeColor} opacity="0.55" />

        {/* Fast thin streaky drag: start -> top middle */}
        <path d="M16 18 L75 9" fill="none" stroke={strokeColor} strokeWidth="4.4" strokeLinecap="round" opacity="0.34" />
        <path d="M16 16.8 L75 7.8" fill="none" stroke={strokeColor} strokeWidth="0.9" strokeLinecap="round" opacity="0.55" />
        <path d="M16 18 L75 9" fill="none" stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" opacity="0.62" />
        <path d="M16 19.2 L75 10.2" fill="none" stroke={strokeColor} strokeWidth="0.9" strokeLinecap="round" opacity="0.52" />

        {/* Slow thick pooled ink vertical stroke in the middle */}
        <path d="M75 9 L74 20.5" fill="none" stroke={strokeColor} strokeWidth="8.2" strokeLinecap="round" opacity="0.92" />

        {/* Fast thin streaky drag: bottom middle -> end */}
        <path d="M74 20.5 L124 13" fill="none" stroke={strokeColor} strokeWidth="4.4" strokeLinecap="round" opacity="0.34" />
        <path d="M74 19.3 L124 11.8" fill="none" stroke={strokeColor} strokeWidth="0.9" strokeLinecap="round" opacity="0.55" />
        <path d="M74 20.5 L124 13" fill="none" stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" opacity="0.62" />
        <path d="M74 21.7 L124 14.2" fill="none" stroke={strokeColor} strokeWidth="0.9" strokeLinecap="round" opacity="0.52" />
      </svg>
    )
  }
  if (kind === 'spraycan') {
    const specks: Array<[number, number, number, number]> = [
      // Left dense puff halo
      [22, 10, 0.8, 0.75], [27, 7, 0.65, 0.55], [18, 17, 0.9, 0.65], [33, 21, 0.75, 0.6],
      [38, 10, 0.7, 0.7], [43, 19, 1.1, 0.72], [29, 23, 0.6, 0.45], [15, 13, 0.7, 0.5],
      // Middle aerosol trail & splatter
      [51, 13, 0.85, 0.7], [56, 17, 0.65, 0.55], [60, 9, 1.0, 0.68], [65, 19, 0.75, 0.65],
      [68, 12, 0.9, 0.78], [74, 21, 0.8, 0.55], [77, 8, 0.7, 0.6], [83, 16, 0.85, 0.75],
      [88, 11, 1.15, 0.7], [92, 20, 0.7, 0.6], [96, 9, 0.65, 0.5],
      // Right misty spray bursts
      [104, 15, 0.85, 0.72], [109, 10, 0.75, 0.62], [112, 20, 0.95, 0.7], [118, 12, 0.8, 0.75],
      [123, 18, 0.7, 0.55], [126, 9, 0.6, 0.45], [115, 7, 0.65, 0.48], [101, 22, 0.75, 0.5],
      // Subtle outer splatter dots
      [46, 6, 0.95, 0.42], [80, 24, 1.05, 0.48], [129, 15, 0.85, 0.4],
    ]
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <defs>
          <radialGradient id="spray-core-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.96" />
            <stop offset="52%" stopColor={strokeColor} stopOpacity="0.58" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Dense misty spray cloud on left + fading aerosol puffs along stroke */}
        <circle cx="30" cy="14" r="11" fill="url(#spray-core-grad)" />
        <circle cx="35" cy="15" r="8.5" fill="url(#spray-core-grad)" />
        <circle cx="64" cy="14" r="8.5" fill="url(#spray-core-grad)" opacity="0.82" />
        <circle cx="88" cy="15" r="7.5" fill="url(#spray-core-grad)" opacity="0.72" />
        <circle cx="114" cy="14" r="8" fill="url(#spray-core-grad)" opacity="0.78" />
        {/* Crisp aerosol droplets & outer splatter specks */}
        {specks.map(([cx, cy, r, op], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill={strokeColor} opacity={op} />
        ))}
      </svg>
    )
  }
  if (kind === 'wiggle-paintbrush') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path d="M16 18 C36 6, 54 7, 74 15 C92 22, 108 19, 125 14" fill="none" stroke={strokeColor} strokeWidth="9.2" strokeLinecap="butt" opacity="0.95">
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M16 18 C36 6, 54 7, 74 15 C92 22, 108 19, 125 14;M16 19 C35 8, 55 6, 74 16 C93 21, 107 20, 125 13;M15 17 C37 5, 53 8, 75 14 C91 23, 109 18, 126 15"
          />
        </path>
        <path d="M13 14.5 C34 2.5, 54 3.5, 75 11.5 C93 18.5, 110 15.5, 128 10.8" fill="none" stroke={strokeColor} strokeWidth="1.4" strokeDasharray="18 2 44 2 34 2" opacity="0.78">
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M13 14.5 C34 2.5, 54 3.5, 75 11.5 C93 18.5, 110 15.5, 128 10.8;M14 15.5 C33 4.5, 55 2.5, 75 12.5 C94 17.5, 109 16.5, 127 9.8;M12 13.5 C35 1.5, 53 4.5, 76 10.5 C92 19.5, 111 14.5, 129 11.8"
          />
        </path>
        <path d="M18 21.2 C38 9.5, 56 10.5, 74 18.4 C92 25.2, 107 22.2, 127 17" fill="none" stroke={strokeColor} strokeWidth="1.4" strokeDasharray="22 2 38 2.5 28 2" opacity="0.75">
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M18 21.2 C38 9.5, 56 10.5, 74 18.4 C92 25.2, 107 22.2, 127 17;M19 22 C37 11, 57 9.5, 74 19.2 C93 24.2, 106 23, 126 16.2;M17 20.4 C39 8.5, 55 11.5, 75 17.5 C91 26, 108 21.4, 128 17.8"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'smudge') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <defs>
          <linearGradient id="smudge-tip-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.95" />
            <stop offset="55%" stopColor={strokeColor} stopOpacity="0.48" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M14 14 C44 10, 80 18, 128 14" fill="none" stroke="url(#smudge-tip-grad)" strokeWidth="11" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'crayon') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M12 16 C34 8, 58 22, 82 12 C102 6, 116 19, 128 13"
          fill="none"
          stroke={strokeColor}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeDasharray="3.2 1.8 5.2 1.3 2 1.1"
          opacity="0.86"
        />
        <path
          d="M13 15 C35 7, 59 21, 83 11 C103 5, 117 18, 127 12"
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray="1.5 2.4 2.8 1.6"
          opacity="0.58"
        />
      </svg>
    )
  }
  if (kind === 'wiggle-solid') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 15 Q24 7, 38 15 T66 15 T94 15 T130 15"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.4"
          strokeLinecap="round"
        >
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M10 15 Q24 7, 38 15 T66 15 T94 15 T130 15;M10 13 Q24 21, 38 13 T66 14 T94 12 T130 14;M10 16 Q24 9, 38 14 T66 16 T94 14 T130 16"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'wiggle-ink') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 18 C26 7, 46 6, 66 14 C86 22, 108 18, 130 9 C116 15, 94 21, 74 17 C54 13, 34 11, 16 19 Z"
          fill={strokeColor}
          opacity="0.96"
        >
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M10 18 C26 7, 46 6, 66 14 C86 22, 108 18, 130 9 C116 15, 94 21, 74 17 C54 13, 34 11, 16 19 Z;M10 16 C28 11, 46 21, 66 13 C86 6, 108 16, 130 11 C116 17, 94 12, 74 16 C54 21, 34 14, 16 17 Z;M10 19 C26 9, 46 5, 66 15 C86 21, 108 15, 130 8 C116 14, 94 19, 74 18 C54 15, 34 11, 16 20 Z"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'wiggle-highlighter') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M14 14 L126 14"
          fill="none"
          stroke={strokeColor}
          strokeWidth="16"
          strokeLinecap={hlCap}
          opacity="0.34"
        >
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M14 14 L126 14;M14 13 L126 15;M14 15 L126 13"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'wiggle-graphite') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 15 Q24 8, 38 15 T66 15 T94 15 T130 15"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeDasharray="1.6 1.2 2.2 0.9"
          opacity="0.74"
        >
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M10 15 Q24 8, 38 15 T66 15 T94 15 T130 15;M10 13 Q24 20, 38 13 T66 14 T94 12 T130 14;M10 16 Q24 9, 38 14 T66 16 T94 14 T130 16"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'wiggle-crayon') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M12 15 Q28 7, 46 15 T82 15 T128 15"
          fill="none"
          stroke={strokeColor}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeDasharray="3.2 1.8 5 1.3"
          opacity="0.86"
        >
          <animate
            attributeName="d"
            dur="0.42s"
            calcMode="discrete"
            repeatCount="indefinite"
            values="M12 15 Q28 7, 46 15 T82 15 T128 15;M12 13 Q28 21, 46 13 T82 16 T128 13;M12 16 Q28 9, 46 14 T82 13 T128 16"
          />
        </path>
      </svg>
    )
  }
  if (kind === 'bucket') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M16 14 C24 6, 48 6, 62 11 C78 16, 102 6, 120 12 C130 16, 124 23, 108 22 C88 21, 68 24, 46 21 C26 19, 10 20, 16 14 Z"
          fill={strokeColor}
          opacity="0.86"
        />
        <ellipse cx="42" cy="11" rx="14" ry="2.6" fill="white" opacity="0.22" />
      </svg>
    )
  }
  if (kind === 'eraser') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path
          d="M10 17 C24 11, 36 15, 48 13"
          fill="none"
          stroke="var(--text-muted)"
          strokeWidth="6.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M92 14 C104 10, 116 17, 130 12"
          fill="none"
          stroke="var(--text-muted)"
          strokeWidth="6.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        <line x1="56" y1="7" x2="84" y2="21" stroke="var(--text-muted)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.45" />
      </svg>
    )
  }
  if (kind === 'move') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <rect x="46" y="7" width="16" height="14" rx="3" fill="none" stroke="var(--text-muted)" strokeWidth="1.3" strokeDasharray="2.5 2" opacity="0.45" />
        <g>
          <rect x="74" y="7" width="16" height="14" rx="3" fill="var(--accent)" opacity="0.88" />
          <animateTransform attributeName="transform" type="translate" dur="1.4s" repeatCount="indefinite" values="-18 0; 6 0; -18 0" />
        </g>
        <path d="M65 14 L76 14 M73 11 L76 14 L73 17" fill="none" stroke="var(--text-secondary)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
      </svg>
    )
  }
  if (kind === 'select') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <rect x="48" y="5" width="44" height="18" rx="3" fill="var(--accent)" opacity="0.14" />
        <rect x="48" y="5" width="44" height="18" rx="3" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 3">
          <animate attributeName="stroke-dashoffset" from="0" to="-14" dur="1s" repeatCount="indefinite" />
        </rect>
        <circle cx="48" cy="5" r="2" fill="var(--accent)" />
        <circle cx="92" cy="5" r="2" fill="var(--accent)" />
        <circle cx="48" cy="23" r="2" fill="var(--accent)" />
        <circle cx="92" cy="23" r="2" fill="var(--accent)" />
      </svg>
    )
  }
  if (kind === 'flip-h') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <line x1="70" y1="3" x2="70" y2="25" stroke="var(--text-muted)" strokeWidth="1.3" strokeDasharray="2.5 2.5" opacity="0.65" />
        <polygon points="44,21 62,14 44,7" fill="var(--text-muted)" opacity="0.35" />
        <polygon points="96,21 78,14 96,7" fill="var(--accent)" opacity="0.9" />
      </svg>
    )
  }
  if (kind === 'flip-v') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <line x1="40" y1="14" x2="100" y2="14" stroke="var(--text-muted)" strokeWidth="1.3" strokeDasharray="2.5 2.5" opacity="0.65" />
        <polygon points="60,11 70,3 80,11" fill="var(--text-muted)" opacity="0.35" />
        <polygon points="60,17 70,25 80,17" fill="var(--accent)" opacity="0.9" />
      </svg>
    )
  }
  if (kind === 'remove-bg') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <rect x="46" y="4" width="48" height="20" rx="3" fill="var(--text-muted)" opacity="0.16" stroke="var(--text-muted)" strokeDasharray="2.5 2.5" />
        <circle cx="70" cy="14" r="6" fill="var(--accent)" opacity="0.92" />
        <path d="M98 7 L99.2 9.8 L102 11 L99.2 12.2 L98 15 L96.8 12.2 L94 11 L96.8 9.8 Z" fill="var(--accent)" opacity="0.85" />
      </svg>
    )
  }
  if (kind === 'clear') {
    return (
      <svg viewBox="0 0 140 28" className="h-7 w-full" aria-hidden="true">
        <path d="M36 16 C48 7, 62 21, 76 11 C88 4, 98 19, 106 12" fill="none" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" opacity="0.45">
          <animate attributeName="opacity" values="0.65;0.12;0.65" dur="1.4s" repeatCount="indefinite" />
        </path>
        <line x1="48" y1="6" x2="92" y2="22" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        <line x1="92" y1="6" x2="48" y2="22" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
      </svg>
    )
  }
  return null
}

export function LeftToolbar() {
  const studioMode = useEditorStore((s) => s.studioMode)
  const tool = useEditorStore((s) => s.tool)
  const penType = useEditorStore((s) => s.penType)
  const highlighterTip = useEditorStore((s) => s.highlighterTip)
  const color = useEditorStore((s) => s.color)
  const setTool = useEditorStore((s) => s.setTool)
  const setPenType = useEditorStore((s) => s.setPenType)
  const flipActiveLayer = useEditorStore((s) => s.flipActiveLayer)
  const clearActiveLayer = useEditorStore((s) => s.clearActiveLayer)
  const removeActiveLayerBg = useEditorStore((s) => s.removeActiveLayerBg)

  const [bgOpen, setBgOpen] = useState(false)
  const [bgTolerance, setBgTolerance] = useState(40)
  const [wigglesCollapsed, setWigglesCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hexel-wiggles-collapsed') === '1'
    } catch {
      return false
    }
  })

  const toggleWigglesCollapsed = () => {
    setWigglesCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('hexel-wiggles-collapsed', next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }
  const [hoveredTip, setHoveredTip] = useState<{
    key: string
    label: string
    shortcut: string
    description: string
    hasPreview: boolean
    top: number
    left: number
  } | null>(null)
  const bgPopoverRef = useRef<HTMLDivElement>(null)

  const showTip = (
    el: HTMLElement,
    info: { key: string; label: string; shortcut: string; description: string; hasPreview: boolean }
  ) => {
    const rect = el.getBoundingClientRect()
    const rawTop = rect.top + rect.height / 2
    const clampedTop = Math.max(72, Math.min(window.innerHeight - 78, rawTop))
    setHoveredTip({
      ...info,
      top: clampedTop,
      left: rect.right + 10,
    })
  }

  useEffect(() => {
    if (!bgOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (bgPopoverRef.current && !bgPopoverRef.current.contains(e.target as Node)) {
        setBgOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBgOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [bgOpen])

  return (
    <aside
      className={`relative z-20 flex min-h-0 shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--bg-panel)] py-2 select-none ${
        studioMode === 'drawing' ? 'w-[84px]' : 'w-14'
      }`}
    >
      <div
        onScroll={() => setHoveredTip(null)}
        className={`flex w-full min-h-0 flex-1 flex-col items-center gap-1 ${
          studioMode === 'drawing'
            ? 'tool-rail-no-scrollbar overflow-y-auto overflow-x-hidden scroll-smooth py-1'
            : ''
        }`}
      >
        {studioMode === 'drawing' ? (() => {
          const staticTools = DRAWING_TOOLS.filter((d) => !d.isWiggle && d.pen)
          const wiggleTools = DRAWING_TOOLS.filter((d) => d.isWiggle)
          const utilityTools = DRAWING_TOOLS.filter((d) => !d.pen)

          const renderDrawingTool = (def: DrawingToolDef) => {
            const { key, label, shortcut, icon: Icon, image, imageClass, tintable, pen, tool: targetTool, isWiggle, dividerBefore } = def
            const active = pen
              ? tool === 'pencil' && penType === pen
              : tool === targetTool
            const isBucket = key === 'bucket'
            return (
              <div
                key={key}
                className="group/tool relative flex w-full shrink-0 flex-col items-center"
                onMouseEnter={(e) => {
                  showTip(e.currentTarget, {
                    key,
                    label,
                    shortcut,
                    description: def.description,
                    hasPreview: Boolean(pen) || ['bucket', 'eraser', 'smudge'].includes(key),
                  })
                }}
                onMouseLeave={() => setHoveredTip((cur) => (cur?.key === key ? null : cur))}
              >
                {dividerBefore && !isWiggle && (
                  <div aria-hidden="true" className="my-1.5 h-px w-10 bg-[var(--border-strong)]" />
                )}
                {image ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (pen) setPenType(pen)
                      setTool(targetTool)
                    }}
                    aria-label={label}
                    aria-pressed={active}
                    className={`relative flex w-full cursor-pointer items-center overflow-hidden transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] ${
                      isBucket ? 'h-[56px] justify-start' : 'h-[34px] justify-end pr-[16px]'
                    }`}
                  >
                    <TintedToolSprite
                      src={image}
                      className={imageClass || 'h-[30px] w-[196px]'}
                      color={color}
                      active={active}
                      tintable={Boolean(tintable)}
                      isWiggle={isWiggle}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (pen) setPenType(pen)
                      setTool(targetTool)
                    }}
                    aria-label={label}
                    aria-pressed={active}
                    className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-[16px] w-[16px]" strokeWidth={1.85} />
                    {shortcut && (
                      <span
                        className={`pointer-events-none absolute right-0.5 bottom-0 text-[8px] font-semibold tabular-nums leading-none ${
                          active ? 'text-white/90' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {shortcut}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )
          }

          return (
            <>
              {staticTools.map(renderDrawingTool)}

              {/* Smoothly collapsible Wiggle brushes accordion */}
              <div className="flex w-full shrink-0 flex-col items-center">
                <button
                  type="button"
                  onClick={toggleWigglesCollapsed}
                  title={wigglesCollapsed ? 'Expand Wiggle brushes' : 'Collapse Wiggle brushes'}
                  aria-expanded={!wigglesCollapsed}
                  className="my-1 flex w-full items-center justify-center gap-0.5 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[var(--text-muted)] uppercase transition-colors hover:text-[var(--text-primary)]"
                >
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform duration-200 ease-out ${
                      wigglesCollapsed ? '-rotate-90' : 'rotate-0'
                    }`}
                  />
                  <span>Wiggle</span>
                </button>
                <div
                  className={`grid w-full transition-[grid-template-rows,opacity] duration-250 ease-out ${
                    wigglesCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                  }`}
                >
                  <div className="flex min-h-0 flex-col items-center gap-1 overflow-hidden">
                    {wiggleTools.map(renderDrawingTool)}
                  </div>
                </div>
              </div>

              {utilityTools.map(renderDrawingTool)}
            </>
          )
        })() : PIXEL_TOOLS.map(({ id, label, shortcut, description, icon: Icon }) => {
              const active = tool === id
              const hasPreview = id === 'pencil' || id === 'bucket' || id === 'eraser'
              return (
                <div key={id} className="group/tool relative">
                  <button
                    type="button"
                    onClick={() => setTool(id)}
                    aria-label={label}
                    aria-pressed={active}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} />
                    <span
                      className={`pointer-events-none absolute right-1 bottom-0.5 text-[9px] font-semibold tabular-nums leading-none ${
                        active ? 'text-white/90' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {shortcut}
                    </span>
                  </button>

                  <div className="pointer-events-none absolute top-1/2 left-full z-50 ml-2.5 w-44 -translate-y-1/2 scale-95 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 opacity-0 shadow-2xl transition-all duration-150 group-hover/tool:scale-100 group-hover/tool:opacity-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {label}
                      </span>
                      <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)] leading-none">
                        {shortcut}
                      </kbd>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">
                      {description}
                    </p>
                    {hasPreview && (
                      <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1.5">
                        <StrokePreview
                          kind={id === 'pencil' ? 'ballpoint' : id}
                          color={color}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
      </div>

      <div
        className={`border-t border-[var(--border)] pt-2 ${
          studioMode === 'drawing'
            ? 'grid w-full grid-cols-2 justify-items-center gap-1 px-1.5'
            : 'flex flex-col items-center gap-1'
        }`}
      >
        {/* In Drawing mode, Move (M) and Select (S) sit at the top of the 2-column grid */}
        {studioMode === 'drawing' &&
          DRAWING_TRANSFORM_TOOLS.map(({ key, label, shortcut, icon: Icon, tool: targetTool }) => {
            const active = tool === targetTool
            const tip = DRAWING_ACTION_TIPS[key]
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTool(targetTool)}
                onMouseEnter={(e) => showTip(e.currentTarget, { key, ...tip, hasPreview: true })}
                onMouseLeave={() => setHoveredTip((cur) => (cur?.key === key ? null : cur))}
                aria-label={label}
                aria-pressed={active}
                className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.85} />
                <span
                  className={`pointer-events-none absolute right-0.5 bottom-0 text-[7px] font-semibold leading-none ${
                    active ? 'text-white/90' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {shortcut}
                </span>
              </button>
            )
          })}

        {studioMode !== 'drawing' && (
          <div ref={bgPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setBgOpen((v) => !v)}
              title="Remove Background"
              aria-label="Remove Background"
              aria-expanded={bgOpen}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                bgOpen
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <WandSparkles className="h-4 w-4" />
            </button>

            {bgOpen && (
              <div className="absolute bottom-0 left-full z-40 ml-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 shadow-2xl">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <WandSparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Remove Background</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBgOpen(false)}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Close Remove Background panel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mb-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Clears white or solid outer backgrounds from the active layer.
                </p>

                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)]">Tolerance</span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {bgTolerance}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="mb-3 block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                  aria-label="Background removal tolerance"
                />

                <button
                  type="button"
                  onClick={() => {
                    removeActiveLayerBg(bgTolerance)
                    setBgOpen(false)
                  }}
                  className="h-8 w-full rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                >
                  Remove Background
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => flipActiveLayer('horizontal')}
          onMouseEnter={
            studioMode === 'drawing'
              ? (e) => showTip(e.currentTarget, { key: 'flip-h', ...DRAWING_ACTION_TIPS['flip-h'], hasPreview: true })
              : undefined
          }
          onMouseLeave={
            studioMode === 'drawing'
              ? () => setHoveredTip((cur) => (cur?.key === 'flip-h' ? null : cur))
              : undefined
          }
          title={studioMode === 'drawing' ? undefined : 'Flip layer horizontally'}
          aria-label="Flip layer horizontally"
          className={`flex items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
            studioMode === 'drawing' ? 'h-8 w-8' : 'h-9 w-9'
          }`}
        >
          <FlipHorizontal2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => flipActiveLayer('vertical')}
          onMouseEnter={
            studioMode === 'drawing'
              ? (e) => showTip(e.currentTarget, { key: 'flip-v', ...DRAWING_ACTION_TIPS['flip-v'], hasPreview: true })
              : undefined
          }
          onMouseLeave={
            studioMode === 'drawing'
              ? () => setHoveredTip((cur) => (cur?.key === 'flip-v' ? null : cur))
              : undefined
          }
          title={studioMode === 'drawing' ? undefined : 'Flip layer vertically'}
          aria-label="Flip layer vertically"
          className={`flex items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
            studioMode === 'drawing' ? 'h-8 w-8' : 'h-9 w-9'
          }`}
        >
          <FlipVertical2 className="h-4 w-4" />
        </button>

        {studioMode === 'drawing' && (
          <div ref={bgPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setBgOpen((v) => !v)}
              onMouseEnter={(e) => {
                if (!bgOpen) showTip(e.currentTarget, { key: 'remove-bg', ...DRAWING_ACTION_TIPS['remove-bg'], hasPreview: true })
              }}
              onMouseLeave={() => setHoveredTip((cur) => (cur?.key === 'remove-bg' ? null : cur))}
              aria-label="Remove Background"
              aria-expanded={bgOpen}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                bgOpen
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <WandSparkles className="h-4 w-4" />
            </button>

            {bgOpen && (
              <div className="fixed bottom-4 left-[92px] z-50 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 shadow-2xl">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <WandSparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Remove Background</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBgOpen(false)}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Close Remove Background panel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mb-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Clears white or solid outer backgrounds from the active layer.
                </p>

                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)]">Tolerance</span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {bgTolerance}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="mb-3 block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
                  aria-label="Background removal tolerance"
                />

                <button
                  type="button"
                  onClick={() => {
                    removeActiveLayerBg(bgTolerance)
                    setBgOpen(false)
                  }}
                  className="h-8 w-full rounded-lg bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                >
                  Remove Background
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={clearActiveLayer}
          onMouseEnter={
            studioMode === 'drawing'
              ? (e) => showTip(e.currentTarget, { key: 'clear', ...DRAWING_ACTION_TIPS.clear, hasPreview: true })
              : undefined
          }
          onMouseLeave={
            studioMode === 'drawing'
              ? () => setHoveredTip((cur) => (cur?.key === 'clear' ? null : cur))
              : undefined
          }
          title={studioMode === 'drawing' ? undefined : 'Clear Selected Frame Canvas'}
          aria-label="Clear Selected Frame Canvas"
          className={`flex items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[#ef4444]/15 hover:text-[#ef4444] ${
            studioMode === 'drawing' ? 'h-8 w-8' : 'h-9 w-9'
          }`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Fixed-position tooltip for scrollable Drawing tool rail so it never clips */}
      {studioMode === 'drawing' && hoveredTip && !bgOpen && (
        <div
          className="pointer-events-none fixed z-50 w-48 -translate-y-1/2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 shadow-2xl transition-opacity duration-100"
          style={{
            top: hoveredTip.top,
            left: hoveredTip.left,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {hoveredTip.label}
            </span>
            {hoveredTip.shortcut && (
              <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)] leading-none">
                {hoveredTip.shortcut}
              </kbd>
            )}
          </div>
          <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">
            {hoveredTip.description}
          </p>
          {hoveredTip.hasPreview && (
            <div className="mt-2 bg-transparent px-1 py-0.5">
              <StrokePreview kind={hoveredTip.key} color={color} highlighterTip={highlighterTip} />
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
