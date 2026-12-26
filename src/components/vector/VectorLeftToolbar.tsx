import {
  Circle,
  Eraser,
  Minus,
  MousePointer2,
  PaintBucket,
  Scan,
  Spline,
  Square,
  Waypoints,
} from 'lucide-react'
import { useEditorStore } from '@/store/useEditorStore'
import type { VectorTool } from '@/types'

const VECTOR_TOOLS: Array<{
  id: VectorTool
  label: string
  shortcut: string
  icon: typeof MousePointer2
}> = [
  { id: 'select', label: 'Select & Move', shortcut: 'V', icon: MousePointer2 },
  { id: 'node', label: 'Edit Points (Direct Select)', shortcut: 'A', icon: Waypoints },
  { id: 'pen', label: 'Smooth Pen', shortcut: 'P', icon: Spline },
  { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse / Circle', shortcut: 'O', icon: Circle },
  { id: 'bucket', label: 'Fill Bucket (Enclosed Areas)', shortcut: 'G', icon: PaintBucket },
  { id: 'eraser', label: 'Shape Eraser', shortcut: 'E', icon: Eraser },
]

export function VectorLeftToolbar() {
  const vectorTool = useEditorStore((s) => s.vectorTool)
  const setVectorTool = useEditorStore((s) => s.setVectorTool)
  const setSelectedVectorId = useEditorStore((s) => s.setSelectedVectorId)
  const vectorWireframe = useEditorStore((s) => s.vectorWireframe)
  const setVectorWireframe = useEditorStore((s) => s.setVectorWireframe)

  const pick = (id: VectorTool) => {
    setVectorTool(id)
    if (id !== 'select' && id !== 'node') setSelectedVectorId(null)
  }

  return (
    <aside className="flex w-14 shrink-0 flex-col items-center gap-1.5 border-r border-[var(--border)] bg-[var(--bg-panel)] py-3">
      {VECTOR_TOOLS.map((tool) => {
        const Icon = tool.icon
        const active = vectorTool === tool.id
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => pick(tool.id)}
            title={`${tool.label} (${tool.shortcut})`}
            aria-label={tool.label}
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
              active
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={1.9} />
            <span
              className={`absolute right-1 bottom-0.5 text-[8px] font-semibold leading-none ${
                active ? 'text-white/80' : 'text-[var(--text-muted)]'
              }`}
            >
              {tool.shortcut}
            </span>
          </button>
        )
      })}

      <div className="my-1 h-px w-7 bg-[var(--border)]" />

      <button
        type="button"
        onClick={() => setVectorWireframe(!vectorWireframe)}
        title="View Wireframe (Z)"
        aria-label="View Wireframe"
        aria-pressed={vectorWireframe}
        className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
          vectorWireframe
            ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Scan className="h-4 w-4" strokeWidth={1.9} />
        <span
          className={`absolute right-1 bottom-0.5 text-[8px] font-semibold leading-none ${
            vectorWireframe ? 'text-sky-300/90' : 'text-[var(--text-muted)]'
          }`}
        >
          Z
        </span>
      </button>
    </aside>
  )
}
