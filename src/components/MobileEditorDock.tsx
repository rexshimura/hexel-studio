import { useState } from 'react'
import {
  Brush,
  Circle,
  Copy,
  Eraser,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Layers,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
  Waves,
  X,
} from 'lucide-react'
import { LayersPanel } from '@/components/LayersPanel'
import { RightPanel } from '@/components/RightPanel'
import { useEditorStore } from '@/store/useEditorStore'
import type { PenType, ToolId } from '@/types'

type SheetKind = 'tools' | 'inspector' | 'layers' | 'timeline' | null
type MobileDrawingTab = 'static' | 'wiggly' | 'utilities'

const MOBILE_DRAWING_PENS: Array<{
  pen: PenType
  label: string
  image: string
  wiggle?: boolean
  widthClass?: string
}> = [
  { pen: 'ballpoint', label: 'Solid', image: '/tools/drawing/ballpoint.png', widthClass: 'h-[26px] w-[142px]' },
  { pen: 'brushpen', label: 'Ink', image: '/tools/drawing/brushpen.png', widthClass: 'h-[26px] w-[142px]' },
  { pen: 'paintbrush', label: 'Paint', image: '/tools/drawing/paintbrush.png', widthClass: 'h-[30px] w-[142px]' },
  { pen: 'highlighter', label: 'High.', image: '/tools/drawing/highlighter.png', widthClass: 'h-[32px] w-[142px]' },
  { pen: 'pencil', label: 'Pencil', image: '/tools/drawing/pencil.png', widthClass: 'h-[22px] w-[142px]' },
  { pen: 'crayon', label: 'Crayon', image: '/tools/drawing/crayon.png', widthClass: 'h-[24px] w-[142px]' },
  { pen: 'pushmarker', label: 'Marker', image: '/tools/drawing/pushmarker.png', widthClass: 'h-[30px] w-[142px]' },
  { pen: 'spraycan', label: 'Spray', image: '/tools/drawing/spraycan.png', widthClass: 'h-[32px] w-[132px]' },
  { pen: 'wiggle-solid', label: 'Solid', image: '/tools/drawing/wiggle-solid.png', wiggle: true, widthClass: 'h-[26px] w-[142px]' },
  { pen: 'wiggle-ink', label: 'Ink', image: '/tools/drawing/wiggle-ink.png', wiggle: true, widthClass: 'h-[26px] w-[142px]' },
  { pen: 'wiggle-paintbrush', label: 'Paint', image: '/tools/drawing/wiggle-paintbrush.png', wiggle: true, widthClass: 'h-[32px] w-[142px]' },
  { pen: 'wiggle-highlighter', label: 'High.', image: '/tools/drawing/wiggle-highlighter.png', wiggle: true, widthClass: 'h-[32px] w-[142px]' },
  { pen: 'wiggle-graphite', label: 'Pencil', image: '/tools/drawing/wiggle-graphite.png', wiggle: true, widthClass: 'h-[22px] w-[142px]' },
  { pen: 'wiggle-crayon', label: 'Crayon', image: '/tools/drawing/wiggle-crayon.png', wiggle: true, widthClass: 'h-[24px] w-[142px]' },
]

function PocketPen({
  src,
  color,
  active,
  sizeClass,
}: {
  src: string
  color: string
  active: boolean
  sizeClass: string
}) {
  const maskStyle = {
    backgroundColor: color,
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'right center',
    maskPosition: 'right center',
  } as const

  return (
    <div
      className={`pointer-events-none relative shrink-0 origin-center -rotate-90 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? 'translate-y-[24px] scale-[1.06] drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]'
          : 'translate-y-[36px] opacity-90'
      } ${sizeClass}`}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="block h-full w-full select-none object-contain object-right"
      />
      {color && (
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

function PocketPenTray({
  pens,
  tool,
  penType,
  color,
  onPick,
  columns = 4,
}: {
  pens: typeof MOBILE_DRAWING_PENS
  tool: ToolId
  penType: PenType
  color: string
  onPick: (pen: PenType) => void
  columns?: 3 | 4
}) {
  // Split into clean rows so every pen sits in its own upright pocket sleeve with zero wrap overlap
  const rows: Array<typeof MOBILE_DRAWING_PENS> = []
  for (let i = 0; i < pens.length; i += columns) {
    rows.push(pens.slice(i, i + columns))
  }
  const gridColsClass = columns === 3 ? 'grid-cols-3' : 'grid-cols-4'

  return (
    <div className="space-y-2.5">
      {rows.map((row, rowIdx) => (
        <div
          key={rowIdx}
          className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)]/60 pt-2"
        >
          <div className={`relative grid ${gridColsClass} items-end overflow-hidden px-1.5`}>
            {row.map((p) => {
              const active = tool === 'pencil' && penType === p.pen
              return (
                <button
                  key={p.pen}
                  type="button"
                  onClick={() => onPick(p.pen)}
                  className="group relative flex h-[74px] flex-col items-center justify-end overflow-visible focus:outline-none"
                  aria-label={p.label}
                  aria-pressed={active}
                >
                  <div className="relative flex h-[66px] w-full items-center justify-center overflow-visible">
                    <PocketPen
                      src={p.image}
                      color={color}
                      active={active}
                      sizeClass={p.widthClass ?? 'h-[26px] w-[142px]'}
                    />
                  </div>
                </button>
              )
            })}
          </div>

          {/* Pocket sleeve lip covering the lower half of each pen */}
          <div
            className={`relative z-10 grid ${gridColsClass} border-t border-[var(--border-strong)] bg-gradient-to-b from-[var(--bg-panel)] to-[var(--bg-app)] px-1.5 py-1.5 shadow-[0_-6px_14px_rgba(0,0,0,0.35)]`}
          >
            {row.map((p) => {
              const active = tool === 'pencil' && penType === p.pen
              return (
                <button
                  key={`${p.pen}-lbl`}
                  type="button"
                  onClick={() => onPick(p.pen)}
                  className="flex flex-col items-center gap-0.5 py-0.5 focus:outline-none"
                >
                  <span
                    className={`text-[11px] font-semibold tracking-tight transition-colors ${
                      active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {p.label}
                  </span>
                  <span
                    className={`h-1 w-4 rounded-full transition-all duration-200 ${
                      active ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

const MOBILE_UTILITY_TOOLS: Array<{
  id: ToolId
  label: string
  icon: typeof Pencil
}> = [
  { id: 'bucket', label: 'Fill', icon: PaintBucket },
  { id: 'eyedropper', label: 'Pick', icon: Pipette },
  { id: 'smudge', label: 'Smudge', icon: Brush },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
  { id: 'move', label: 'Move', icon: Move },
  { id: 'select', label: 'Select', icon: MousePointer2 },
]

const MOBILE_PIXEL_TOOLS: Array<{
  id: ToolId
  label: string
  icon: typeof Pencil
}> = [
  { id: 'pencil', label: 'Pencil', icon: Pencil },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
  { id: 'bucket', label: 'Fill', icon: PaintBucket },
  { id: 'eyedropper', label: 'Pick', icon: Pipette },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'rect', label: 'Rect', icon: Square },
  { id: 'ellipse', label: 'Ellipse', icon: Circle },
  { id: 'move', label: 'Move', icon: Move },
  { id: 'select', label: 'Select', icon: MousePointer2 },
]

export function MobileEditorDock() {
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [drawingTab, setDrawingTab] = useState<MobileDrawingTab>('static')

  const studioMode = useEditorStore((s) => s.studioMode)
  const tool = useEditorStore((s) => s.tool)
  const penType = useEditorStore((s) => s.penType)
  const color = useEditorStore((s) => s.color)
  const brushSize = useEditorStore((s) => s.brushSize)
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const isPlaying = useEditorStore((s) => s.isPlaying)
  const fps = useEditorStore((s) => s.fps)
  const onionSkin = useEditorStore((s) => s.onionSkin)

  const setTool = useEditorStore((s) => s.setTool)
  const setPenType = useEditorStore((s) => s.setPenType)
  const flipActiveLayer = useEditorStore((s) => s.flipActiveLayer)
  const clearActiveLayer = useEditorStore((s) => s.clearActiveLayer)
  const selectFrame = useEditorStore((s) => s.selectFrame)
  const addFrame = useEditorStore((s) => s.addFrame)
  const duplicateFrame = useEditorStore((s) => s.duplicateFrame)
  const deleteFrame = useEditorStore((s) => s.deleteFrame)
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying)
  const setFps = useEditorStore((s) => s.setFps)
  const setOnionSkin = useEditorStore((s) => s.setOnionSkin)

  const activeFrameIdx = Math.max(0, frames.findIndex((f) => f.id === activeFrameId))
  const activeFrame = frames[activeFrameIdx] ?? frames[0]
  const layerCount = activeFrame?.layers.length ?? 0

  const toggleSheet = (next: Exclude<SheetKind, null>) => {
    if (next === 'tools' && sheet !== 'tools' && studioMode === 'drawing') {
      if (tool !== 'pencil') {
        setDrawingTab('utilities')
      } else if (penType.startsWith('wiggle-')) {
        setDrawingTab('wiggly')
      } else {
        setDrawingTab('static')
      }
    }
    setSheet((cur) => (cur === next ? null : next))
  }

  return (
    <>
      {/* Mobile-only slide-up bottom sheet */}
      {sheet && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setSheet(null)}
        >
          <div
            className="animate-modal-pop-in flex max-h-[76dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl select-none pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet grab handle + header */}
            <div className="flex shrink-0 flex-col border-b border-[var(--border)] px-4 pt-2 pb-2.5">
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                  {sheet === 'tools'
                    ? studioMode === 'drawing'
                      ? 'Pens & Tools'
                      : 'Pixel Tools'
                    : sheet === 'inspector'
                      ? 'Color & Brush'
                      : sheet === 'layers'
                        ? `Layers · Frame ${activeFrameIdx + 1}`
                        : `Animation · ${frames.length} Frame${frames.length === 1 ? '' : 's'}`}
                </h2>
                <button
                  type="button"
                  onClick={() => setSheet(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Close panel"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sheet body */}
            {sheet === 'tools' && (
              <div className="overflow-y-auto p-3.5 space-y-4">
                {studioMode === 'drawing' ? (() => {
                  const tabIndex = drawingTab === 'static' ? 0 : drawingTab === 'wiggly' ? 1 : 2
                  return (
                    <>
                      {/* 3-tab segmented switcher with animated sliding pill */}
                      <div
                        role="tablist"
                        aria-label="Drawing tool categories"
                        className="relative grid grid-cols-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-1"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--accent)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{ transform: `translateX(${tabIndex * 100}%)` }}
                        />
                        {(
                          [
                            { id: 'static', label: 'Static' },
                            { id: 'wiggly', label: 'Wiggly' },
                            { id: 'utilities', label: 'Utilities' },
                          ] as const
                        ).map((tab) => {
                          const active = drawingTab === tab.id
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setDrawingTab(tab.id)}
                              className={`relative z-10 flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors duration-200 ${
                                active
                                  ? 'text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {tab.id === 'wiggly' && <Waves className="h-3 w-3" />}
                              <span>{tab.label}</span>
                            </button>
                          )
                        })}
                      </div>

                      {/* Seamless horizontal sliding 3-pane carousel (locked identical height across all tabs) */}
                      <div className="overflow-hidden">
                        <div
                          className="flex w-[300%] items-stretch transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                          style={{ transform: `translateX(-${(tabIndex * 100) / 3}%)` }}
                        >
                          {/* Pane 1: Static Pens */}
                          <div
                            className={`w-1/3 shrink-0 transition-opacity duration-200 ${
                              tabIndex === 0 ? 'opacity-100' : 'pointer-events-none opacity-40'
                            }`}
                            aria-hidden={tabIndex !== 0}
                          >
                            <PocketPenTray
                              pens={MOBILE_DRAWING_PENS.filter((p) => !p.wiggle)}
                              tool={tool}
                              penType={penType}
                              color={color}
                              columns={4}
                              onPick={(pen) => {
                                setTool('pencil')
                                setPenType(pen)
                                setSheet(null)
                              }}
                            />
                          </div>

                          {/* Pane 2: Wiggly Pens */}
                          <div
                            className={`w-1/3 shrink-0 transition-opacity duration-200 ${
                              tabIndex === 1 ? 'opacity-100' : 'pointer-events-none opacity-40'
                            }`}
                            aria-hidden={tabIndex !== 1}
                          >
                            <PocketPenTray
                              pens={MOBILE_DRAWING_PENS.filter((p) => p.wiggle)}
                              tool={tool}
                              penType={penType}
                              color={color}
                              columns={3}
                              onPick={(pen) => {
                                setTool('pencil')
                                setPenType(pen)
                                setSheet(null)
                              }}
                            />
                          </div>

                          {/* Pane 3: Utilities */}
                          <div
                            className={`flex w-1/3 shrink-0 flex-col justify-between transition-opacity duration-200 ${
                              tabIndex === 2 ? 'opacity-100' : 'pointer-events-none opacity-40'
                            }`}
                            aria-hidden={tabIndex !== 2}
                          >
                            <div className="grid grid-cols-3 gap-2.5">
                              {MOBILE_UTILITY_TOOLS.map((u) => {
                                const Icon = u.icon
                                const active = tool === u.id
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => {
                                      setTool(u.id)
                                      setSheet(null)
                                    }}
                                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border py-4 text-xs font-medium transition-colors ${
                                      active
                                        ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                                        : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                    }`}
                                  >
                                    <Icon className="h-4.5 w-4.5" />
                                    <span>{u.label}</span>
                                  </button>
                                )
                              })}
                            </div>

                            <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
                              <button
                                type="button"
                                onClick={() => {
                                  flipActiveLayer('horizontal')
                                  setSheet(null)
                                }}
                                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]"
                              >
                                <FlipHorizontal2 className="h-3.5 w-3.5" />
                                <span>Flip H</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  flipActiveLayer('vertical')
                                  setSheet(null)
                                }}
                                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]"
                              >
                                <FlipVertical2 className="h-3.5 w-3.5" />
                                <span>Flip V</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  clearActiveLayer()
                                  setSheet(null)
                                }}
                                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 text-xs font-medium text-[#ef4444]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Clear</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )
                })() : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {MOBILE_PIXEL_TOOLS.map((t) => {
                        const Icon = t.icon
                        const active = tool === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setTool(t.id)
                              setSheet(null)
                            }}
                            className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border py-3 text-xs font-medium transition-colors ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                                : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{t.label}</span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          flipActiveLayer('horizontal')
                          setSheet(null)
                        }}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]"
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                        <span>Flip H</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          flipActiveLayer('vertical')
                          setSheet(null)
                        }}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]"
                      >
                        <FlipVertical2 className="h-3.5 w-3.5" />
                        <span>Flip V</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearActiveLayer()
                          setSheet(null)
                        }}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 text-xs font-medium text-[#ef4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {sheet === 'inspector' && (
              <div className="overflow-y-auto [&>aside]:w-full [&>aside]:border-none [&>aside>div]:w-full [&>aside>div]:translate-x-0 [&>aside>div]:opacity-100 [&>aside>div]:pointer-events-auto [&>aside>button]:hidden">
                <RightPanel />
              </div>
            )}

            {sheet === 'layers' && (
              <div className="min-h-[300px] overflow-y-auto [&>aside]:w-full [&>aside]:border-none [&>aside>div]:w-full [&>aside>div]:translate-x-0 [&>aside>div]:opacity-100 [&>aside>div]:pointer-events-auto [&>aside>button]:hidden">
                <LayersPanel />
              </div>
            )}

            {sheet === 'timeline' && (
              <div className="space-y-3 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={frames.length <= 1}
                      onClick={() => setIsPlaying(!isPlaying)}
                      className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                        isPlaying
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnionSkin(!onionSkin)}
                      className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                        onionSkin
                          ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Onion</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => duplicateFrame(activeFrameId)}
                      className="flex h-9 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      disabled={frames.length <= 1}
                      onClick={() => deleteFrame(activeFrameId)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 text-[#ef4444] disabled:opacity-30"
                      aria-label="Delete frame"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
                  <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                    {fps} FPS
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--bg-panel)] accent-[var(--accent)]"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {frames.map((frame, i) => {
                    const active = frame.id === activeFrameId
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => selectFrame(frame.id)}
                        className={`flex h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text-primary)]'
                            : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span>F{i + 1}</span>
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={addFrame}
                    className="flex h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[10px] font-medium text-[var(--text-secondary)]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact thumb-friendly mobile bottom dock */}
      <nav
        aria-label="Mobile drawing toolbar"
        className="flex shrink-0 items-center justify-around border-t border-[var(--border)] bg-[var(--bg-panel)]/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md select-none md:hidden"
      >
        <button
          type="button"
          onClick={() => {
            if (tool === 'pencil') {
              toggleSheet('tools')
            } else {
              setTool('pencil')
            }
          }}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
            tool === 'pencil'
              ? 'bg-[var(--accent)]/15 text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {studioMode === 'drawing' && penType.startsWith('wiggle-') ? (
            <Waves className="h-4.5 w-4.5 text-[var(--accent)]" />
          ) : (
            <Pencil className="h-4.5 w-4.5" />
          )}
          <span>Pens</span>
        </button>

        <button
          type="button"
          onClick={() => setTool(tool === 'eraser' ? 'pencil' : 'eraser')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
            tool === 'eraser'
              ? 'bg-[var(--accent)]/15 text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <Eraser className="h-4.5 w-4.5" />
          <span>Eraser</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSheet('inspector')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
            sheet === 'inspector'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <span className="flex h-4.5 items-center gap-1">
            <span
              className="h-3.5 w-3.5 rounded-full border border-white/40 shadow-sm"
              style={{ backgroundColor: color }}
            />
            <SlidersHorizontal className="h-3 w-3 opacity-80" />
          </span>
          <span className="tabular-nums">{brushSize}px</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSheet('layers')}
          className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
            sheet === 'layers'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <span className="relative">
            <Layers className="h-4.5 w-4.5" />
            {layerCount > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[8px] font-bold text-white tabular-nums">
                {layerCount}
              </span>
            )}
          </span>
          <span>Layers</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSheet('timeline')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition-colors ${
            sheet === 'timeline'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <Film className="h-4.5 w-4.5" />
          <span className="tabular-nums">
            {activeFrameIdx + 1}/{frames.length}
          </span>
        </button>
      </nav>
    </>
  )
}
