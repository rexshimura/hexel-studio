import { useMemo, useState } from 'react'
import { ArrowLeft, FolderKanban, Globe, RotateCcw } from 'lucide-react'

interface NotFoundPageProps {
  path: string
  onGoHome: () => void
  onGoProjects: () => void
  onGoCommunity: () => void
}

// 17x7 pixel-art "404" grid
const BASE_404: string[] = [
  '1...1..111..1...1',
  '1...1.1...1.1...1',
  '1...1.1..11.1...1',
  '11111.1.1.1.11111',
  '....1.11..1.....1',
  '....1.1...1.....1',
  '....1..111......1',
]

function buildInitialCells(): boolean[][] {
  return BASE_404.map((row) => row.split('').map((ch) => ch === '1'))
}

export function NotFoundPage({
  path,
  onGoHome,
  onGoProjects,
  onGoCommunity,
}: NotFoundPageProps) {
  const initialCells = useMemo(() => buildInitialCells(), [])
  const [cells, setCells] = useState<boolean[][]>(initialCells)
  const [modified, setModified] = useState(false)
  const [isPainting, setIsPainting] = useState(false)
  const [paintValue, setPaintValue] = useState(true)

  const toggleCell = (r: number, c: number, forceValue?: boolean) => {
    setCells((prev) =>
      prev.map((row, ri) =>
        ri === r
          ? row.map((val, ci) => (ci === c ? (forceValue ?? !val) : val))
          : row
      )
    )
    setModified(true)
  }

  const handleReset = () => {
    setCells(buildInitialCells())
    setModified(false)
  }

  return (
    <div
      className="flex min-h-screen w-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)] select-none"
      onPointerUp={() => setIsPainting(false)}
      onPointerLeave={() => setIsPainting(false)}
    >
      {/* Minimal header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2 rounded-lg py-1 pr-2 transition-opacity hover:opacity-80"
          title="Back to Hexel"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 128 128"
            fill="none"
            className="h-6 w-6 shrink-0 text-[var(--text-primary)]"
            aria-hidden="true"
          >
            <path
              d="M64 10L111 37V91L64 118L17 91V37L64 10Z"
              stroke="currentColor"
              strokeWidth="10"
              strokeLinejoin="round"
            />
            <rect x="41" y="38" width="13" height="52" rx="1.5" fill="currentColor" />
            <rect x="74" y="38" width="13" height="52" rx="1.5" fill="currentColor" />
            <rect x="54" y="57.5" width="20" height="13" fill="currentColor" />
            <rect x="61" y="42" width="6" height="6" fill="currentColor" />
          </svg>
          <span className="text-base font-semibold tracking-tight">Hexel</span>
        </button>

        <span className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Error 404
        </span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl sm:p-8">
          {/* Interactive pixel-art 404 grid */}
          <div className="checkerboard relative mx-auto mb-5 inline-flex flex-col rounded-xl border border-[var(--border-strong)] p-3 sm:p-4">
            <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${cells[0].length}, minmax(0, 1fr))` }}>
              {cells.map((row, r) =>
                row.map((filled, c) => (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onPointerDown={() => {
                      const next = !filled
                      setPaintValue(next)
                      setIsPainting(true)
                      toggleCell(r, c, next)
                    }}
                    onPointerEnter={() => {
                      if (isPainting) toggleCell(r, c, paintValue)
                    }}
                    aria-label={`Pixel ${c + 1}, ${r + 1}`}
                    className={`h-3.5 w-3.5 rounded-[2px] transition-colors sm:h-4.5 sm:w-4.5 ${
                      filled
                        ? 'bg-[var(--accent)] hover:brightness-110'
                        : 'bg-transparent hover:bg-[var(--accent)]/25'
                    }`}
                  />
                ))
              )}
            </div>
          </div>

          <div className="mb-4 flex items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
            <span>Click or drag the pixels above to edit</span>
            {modified && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            This canvas doesn&apos;t exist
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
            We couldn&apos;t find{' '}
            <code className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
              {path}
            </code>
            . Double-check the URL or jump back into Hexel.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </button>
            <button
              type="button"
              onClick={onGoProjects}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Projects</span>
            </button>
            <button
              type="button"
              onClick={onGoCommunity}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Community</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
