import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImageDown,
  Layers,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'
import { spriteEngine } from '@/engine/spriteEngine'
import { exportFrameToPng } from '@/io/exportGif'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'
import type { FrameMeta } from '@/types'

function FrameThumb({ frame, renderTick }: { frame: FrameMeta; renderTick: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const rendered = spriteEngine.renderFrameToCanvas(frame, 1)
    const scale = Math.min(canvas.width / width, canvas.height / height)
    const dw = width * scale
    const dh = height * scale
    const dx = (canvas.width - dw) / 2
    const dy = (canvas.height - dh) / 2
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(rendered, dx, dy, dw, dh)
  }, [frame, width, height, renderTick])

  return (
    <canvas
      ref={ref}
      width={60}
      height={60}
      className="checkerboard h-[60px] w-[60px] rounded-[5px]"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

export function Timeline() {
  const frames = useEditorStore((s) => s.frames)
  const activeFrameId = useEditorStore((s) => s.activeFrameId)
  const collabRoom = useCollabStore((s) => s.room)
  const collabOthers = useCollabStore((s) => s.others)
  const isPlaying = useEditorStore((s) => s.isPlaying)
  const fps = useEditorStore((s) => s.fps)
  const onionSkin = useEditorStore((s) => s.onionSkin)
  const timelineCollapsed = useEditorStore((s) => s.timelineCollapsed)
  const toggleTimelineCollapsed = useEditorStore((s) => s.toggleTimelineCollapsed)
  const renderTick = useEditorStore((s) => s.renderTick)

  const selectFrame = useEditorStore((s) => s.selectFrame)
  const addFrame = useEditorStore((s) => s.addFrame)
  const duplicateFrame = useEditorStore((s) => s.duplicateFrame)
  const deleteFrame = useEditorStore((s) => s.deleteFrame)
  const moveFrame = useEditorStore((s) => s.moveFrame)
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying)
  const setFps = useEditorStore((s) => s.setFps)
  const setOnionSkin = useEditorStore((s) => s.setOnionSkin)

  const [frameMenu, setFrameMenu] = useState<{
    x: number
    y: number
    frameId: string
    index: number
  } | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndicator, setDropIndicator] = useState<{
    index: number
    side: 'before' | 'after'
  } | null>(null)

  const activeIdx = frames.findIndex((f) => f.id === activeFrameId)

  useEffect(() => {
    if (!frameMenu) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFrameMenu(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [frameMenu])

  // Animation playback loop
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return
    const intervalMs = Math.max(33, Math.round(1000 / Math.max(1, fps)))
    const timer = window.setInterval(() => {
      useEditorStore.getState().stepFrame(1)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [isPlaying, fps, frames.length])

  return (
    <footer
      className={`flex shrink-0 flex-col overflow-hidden border-t border-[var(--border)] bg-[var(--bg-panel)] select-none transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        timelineCollapsed ? 'h-9' : 'h-30'
      }`}
    >
      {/* Timeline toolbar */}
      <div
        className={`flex h-9 shrink-0 items-center justify-between px-3 transition-colors duration-200 ${
          timelineCollapsed ? 'border-b border-transparent' : 'border-b border-[var(--border)]'
        }`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={frames.length <= 1}
            onClick={() => setIsPlaying(!isPlaying)}
            className={`flex h-6 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${
              isPlaying
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title={isPlaying ? 'Pause playback (Enter)' : 'Play animation'}
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <div className="flex items-center gap-1.5 pl-1 text-xs text-[var(--text-secondary)]">
            <span className="tabular-nums font-medium">{fps} FPS</span>
            <input
              type="range"
              min={1}
              max={24}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-[var(--bg-surface)] accent-[var(--accent)]"
              aria-label="Frames per second"
            />
          </div>

          <div className="mx-1 h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            onClick={() => setOnionSkin(!onionSkin)}
            className={`flex h-6 items-center gap-1.5 rounded px-2 text-xs font-medium transition-colors ${
              onionSkin
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
            title="Show ghost of previous and next frame (Z)"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Onion Skin</span>
          </button>
        </div>

        <div className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
          <span className="mr-2 tabular-nums">
            Frame {activeIdx + 1} / {frames.length}
          </span>
          <button
            type="button"
            disabled={activeIdx <= 0}
            onClick={() => moveFrame(activeIdx, activeIdx - 1)}
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
            title="Move frame left"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={activeIdx >= frames.length - 1}
            onClick={() => moveFrame(activeIdx, activeIdx + 1)}
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
            title="Move frame right"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => duplicateFrame(activeFrameId)}
            className="flex h-6 items-center gap-1 rounded px-2 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Duplicate active frame (Ctrl+D)"
          >
            <Copy className="h-3 w-3" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            disabled={frames.length <= 1}
            onClick={() => deleteFrame(activeFrameId)}
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ef4444]/15 hover:text-[#ef4444] disabled:opacity-30"
            title="Delete active frame (Backspace)"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            onClick={toggleTimelineCollapsed}
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title={timelineCollapsed ? 'Expand animation timeline' : 'Collapse animation timeline'}
            aria-label={timelineCollapsed ? 'Expand animation timeline' : 'Collapse animation timeline'}
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                timelineCollapsed ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Frames strip */}
      <div
        aria-hidden={timelineCollapsed}
        className={`flex flex-1 items-center gap-2 overflow-x-auto px-3 py-2 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          timelineCollapsed
            ? 'pointer-events-none translate-y-2 opacity-0'
            : 'translate-y-0 opacity-100'
        }`}
        onDragOver={(e) => {
          if (dragIndex !== null) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
          }
        }}
        onDrop={(e) => {
          e.preventDefault()
          if (dragIndex !== null && dropIndicator !== null) {
            let toIndex =
              dropIndicator.side === 'after' ? dropIndicator.index + 1 : dropIndicator.index
            if (dragIndex < toIndex) toIndex -= 1
            toIndex = Math.max(0, Math.min(frames.length - 1, toIndex))
            if (toIndex !== dragIndex) {
              moveFrame(dragIndex, toIndex)
            }
          }
          setDragIndex(null)
          setDropIndicator(null)
        }}
      >
        {frames.map((frame, index) => {
          const active = frame.id === activeFrameId
          const isDragging = dragIndex === index
          const showBefore =
            dragIndex !== null &&
            dropIndicator?.index === index &&
            dropIndicator.side === 'before' &&
            dragIndex !== index &&
            dragIndex !== index - 1
          const showAfter =
            dragIndex !== null &&
            dropIndicator?.index === index &&
            dropIndicator.side === 'after' &&
            dragIndex !== index &&
            dragIndex !== index + 1

          return (
            <button
              key={frame.id}
              type="button"
              draggable={frames.length > 1}
              onDragStart={(e) => {
                setFrameMenu(null)
                setDragIndex(index)
                setDropIndicator(null)
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', frame.id)
              }}
              onDragOver={(e) => {
                if (dragIndex === null) return
                e.preventDefault()
                e.stopPropagation()
                e.dataTransfer.dropEffect = 'move'
                const rect = e.currentTarget.getBoundingClientRect()
                const side = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
                if (dropIndicator?.index !== index || dropIndicator?.side !== side) {
                  setDropIndicator({ index, side })
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (dragIndex !== null) {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const side = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
                  let toIndex = side === 'after' ? index + 1 : index
                  if (dragIndex < toIndex) toIndex -= 1
                  toIndex = Math.max(0, Math.min(frames.length - 1, toIndex))
                  if (toIndex !== dragIndex) {
                    moveFrame(dragIndex, toIndex)
                  }
                }
                setDragIndex(null)
                setDropIndicator(null)
              }}
              onDragEnd={() => {
                setDragIndex(null)
                setDropIndicator(null)
              }}
              onClick={() => selectFrame(frame.id)}
              onContextMenu={(e) => {
                e.preventDefault()
                selectFrame(frame.id)
                setFrameMenu({
                  x: e.clientX,
                  y: e.clientY,
                  frameId: frame.id,
                  index,
                })
              }}
              className={`group relative shrink-0 rounded-lg border p-1 transition-all ${
                frames.length > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              } ${
                isDragging ? 'opacity-40 scale-95' : 'opacity-100'
              } ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15'
                  : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
              }`}
              title={`Frame ${index + 1} (${frame.layers.length} layer${frame.layers.length === 1 ? '' : 's'}) — drag to reorder, right-click for options`}
            >
              {showBefore && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-0.5 -bottom-0.5 -left-[5.5px] z-10 w-[3px] rounded-full bg-[var(--accent)]"
                />
              )}
              <FrameThumb frame={frame} renderTick={renderTick} />
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1 text-[10px] font-semibold tabular-nums text-white">
                {index + 1}
              </span>
              {collabRoom?.active && (() => {
                const peersHere = collabOthers.filter((p) => p.activeFrameIndex === index)
                if (peersHere.length === 0) return null
                return (
                  <span
                    className="pointer-events-none absolute top-1 right-1 flex items-center -space-x-1"
                    title={peersHere.map((p) => `${p.name} is on Frame ${index + 1}`).join(', ')}
                  >
                    {peersHere.slice(0, 3).map((peer) => (
                      <span
                        key={peer.uid}
                        className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white ring-1 ring-black/60 shadow"
                        style={{ backgroundColor: peer.color }}
                      >
                        {(peer.name || '?').slice(0, 1).toUpperCase()}
                      </span>
                    ))}
                  </span>
                )
              })()}
              {collabRoom?.active && (() => {
                const firstPeer = collabOthers.find((p) => p.activeFrameIndex === index)
                if (!firstPeer || active) return null
                return (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-lg"
                    style={{ boxShadow: `inset 0 0 0 2px ${firstPeer.color}` }}
                  />
                )
              })()}
              {showAfter && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-0.5 -right-[5.5px] -bottom-0.5 z-10 w-[3px] rounded-full bg-[var(--accent)]"
                />
              )}
            </button>
          )
        })}

        <button
          type="button"
          onClick={addFrame}
          className="flex h-[70px] w-[70px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)]/10 hover:text-[var(--text-primary)]"
          title="Add blank frame"
        >
          <Plus className="h-4 w-4" />
          <span className="text-[10px] font-medium">Frame</span>
        </button>
      </div>

      {/* Right-click frame context menu */}
      {frameMenu && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setFrameMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault()
            setFrameMenu(null)
          }}
        >
          <div
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.min(frameMenu.x, window.innerWidth - 216),
              top: Math.max(8, frameMenu.y - 216),
            }}
            className="fixed w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-2xl"
          >
            <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Frame {frameMenu.index + 1}
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                duplicateFrame(frameMenu.frameId)
                setFrameMenu(null)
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
                setFrameMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Add Blank Frame
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={frameMenu.index <= 0}
              onClick={() => {
                moveFrame(frameMenu.index, frameMenu.index - 1)
                setFrameMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Move Frame Left
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={frameMenu.index >= frames.length - 1}
              onClick={() => {
                moveFrame(frameMenu.index, frameMenu.index + 1)
                setFrameMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Move Frame Right
            </button>

            <div className="my-1 h-px bg-[var(--border)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = frames.find((f) => f.id === frameMenu.frameId)
                if (target) {
                  exportFrameToPng(target, 4, `frame-${frameMenu.index + 1}.png`)
                }
                setFrameMenu(null)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ImageDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              Export Frame as PNG
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={frames.length <= 1}
              onClick={() => {
                deleteFrame(frameMenu.frameId)
                setFrameMenu(null)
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
    </footer>
  )
}
