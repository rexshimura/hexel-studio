import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  ImagePlus,
  Keyboard,
  Loader2,
  MessageSquare,
  Moon,
  PanelLeft,
  PanelRight,
  Radio,
  Redo2,
  Save,
  Sun,
  Undo2,
} from 'lucide-react'
import type { UserProfile } from '@/components/AuthModal'
import { importImageToNewLayer } from '@/io/importImage'
import {
  openProjectFile,
  PROJECT_EXTENSION,
  saveProject,
  saveProjectAs,
} from '@/io/projectPersistence'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'

interface TopBarProps {
  user: UserProfile | null
  onBackHome: () => void
  onOpenShortcuts: () => void
  onOpenCanvasSettings: () => void
  onRequestExport: () => void
  onOpenProfile: () => void
  onOpenAuth: () => void
  onOpenFeedback: () => void
}

export function TopBar({
  user,
  onBackHome,
  onOpenShortcuts,
  onOpenCanvasSettings,
  onRequestExport,
  onOpenProfile,
  onOpenAuth,
  onOpenFeedback,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  const importMenuRef = useRef<HTMLDivElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)

  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const studioMode = useEditorStore((s) => s.studioMode)
  const projectName = useEditorStore((s) => s.projectName)
  const setProjectName = useEditorStore((s) => s.setProjectName)
  const canUndo = useEditorStore((s) => s.canUndo)
  const canRedo = useEditorStore((s) => s.canRedo)
  const showGrid = useEditorStore((s) => s.showGrid)
  const theme = useEditorStore((s) => s.theme)
  const panelSide = useEditorStore((s) => s.panelSide)
  const togglePanelSide = useEditorStore((s) => s.togglePanelSide)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const saveError = useEditorStore((s) => s.saveError)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const toggleTheme = useEditorStore((s) => s.toggleTheme)
  const setNewCanvasOpen = useEditorStore((s) => s.setNewCanvasOpen)
  const collabRoom = useCollabStore((s) => s.room)
  const collabOthers = useCollabStore((s) => s.others)
  const setCollabModalOpen = useCollabStore((s) => s.setModalOpen)

  useEffect(() => {
    if (!importOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setImportOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [importOpen])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    await importImageToNewLayer(file)
  }

  const handleOpenProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    try {
      await openProjectFile(file)
    } catch {
      window.alert('Could not open project file. Please choose a valid .spritestudio file.')
    }
  }

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-panel)] px-3 select-none">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Back to projects"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Projects</span>
        </button>

        <div className="h-5 w-px bg-[var(--border)]" />

        <div className="flex items-center gap-2 pr-1">
          {editingName ? (
            <input
              autoFocus
              type="text"
              defaultValue={projectName}
              onBlur={(e) => {
                setProjectName(e.target.value.trim() || projectName)
                setEditingName(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                else if (e.key === 'Escape') setEditingName(false)
              }}
              className="h-7 w-40 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="max-w-44 truncate rounded px-1.5 py-0.5 text-sm font-semibold tracking-tight text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              title="Click to rename project"
            >
              {projectName}
            </button>
          )}
          <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            {studioMode === 'drawing' ? 'Drawing' : 'Pixel Art'}
          </span>
          <button
            type="button"
            onClick={onOpenCanvasSettings}
            className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            title="Canvas settings (resize canvas)"
          >
            {width}×{height}
          </button>

          {saveStatus !== 'idle' && (
            <span
              title={
                saveError ??
                (saveStatus === 'saved'
                  ? 'Synced to your Google account'
                  : saveStatus === 'local'
                    ? 'Saved locally in your browser'
                    : 'Saving changes…')
              }
              className={`hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium lg:inline-flex ${
                saveStatus === 'error'
                  ? 'border border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#f59e0b]'
                  : saveStatus === 'saved'
                    ? 'text-[#22c55e]'
                    : 'text-[var(--text-muted)]'
              }`}
            >
              {saveStatus === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
              {saveStatus === 'saved' && <Cloud className="h-3 w-3" />}
              {saveStatus === 'local' && <CloudOff className="h-3 w-3" />}
              {saveStatus === 'error' && <AlertCircle className="h-3 w-3" />}
              <span>
                {saveStatus === 'saving'
                  ? 'Saving…'
                  : saveStatus === 'saved'
                    ? 'Synced'
                    : saveStatus === 'local'
                      ? 'Local'
                      : 'Local only'}
              </span>
            </span>
          )}
        </div>

        <div className="h-5 w-px bg-[var(--border)]" />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setNewCanvasOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="New project"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>New</span>
          </button>

          <button
            type="button"
            onClick={() => void saveProject()}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Save project (Ctrl+S)"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => void saveProjectAs()}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title={`Save project as ${PROJECT_EXTENSION} (Ctrl+Shift+S)`}
          >
            <span>Save As</span>
          </button>

          <div ref={importMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                importOpen
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              aria-expanded={importOpen}
              aria-haspopup="menu"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Import</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {importOpen && (
              <div
                role="menu"
                className="absolute top-full left-0 z-30 mt-1 w-56 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setImportOpen(false)
                    fileInputRef.current?.click()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <div>
                    <div className="font-medium">Image as Layer</div>
                    <div className="text-[10px] text-[var(--text-muted)]">PNG, JPG, WebP, GIF</div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setImportOpen(false)
                    projectInputRef.current?.click()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <div>
                    <div className="font-medium">Project File</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{PROJECT_EXTENSION}</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={projectInputRef}
            type="file"
            accept={`${PROJECT_EXTENSION},application/json`}
            className="hidden"
            onChange={handleOpenProject}
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:hover:bg-transparent"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:hover:bg-transparent"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-[var(--border)]" />

        {studioMode === 'pixel' && (
          <button
            type="button"
            onClick={() => setShowGrid(!showGrid)}
            className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
              showGrid
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
            title="Toggle pixel grid (G)"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            <span>Grid</span>
          </button>
        )}

        <button
          type="button"
          onClick={togglePanelSide}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title={panelSide === 'right' ? 'Dock panel to left' : 'Dock panel to right'}
          aria-label="Toggle inspector panel side"
        >
          {panelSide === 'right' ? (
            <PanelLeft className="h-4 w-4" />
          ) : (
            <PanelRight className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
        >
          <Keyboard className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenFeedback}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Send feedback"
          aria-label="Send feedback"
        >
          <MessageSquare className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            toggleTheme({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            })
          }}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title={theme === 'dark' ? 'Switch to light mode (Alt+P)' : 'Switch to dark mode (Alt+P)'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => setCollabModalOpen(true)}
          className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
            collabRoom?.active
              ? 'border-[#22c55e]/45 bg-[#22c55e]/12 text-[#22c55e] hover:bg-[#22c55e]/20'
              : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
          title={
            collabRoom?.active
              ? `Live session active (${collabOthers.length + 1} in room)`
              : 'Start a live collaborative session'
          }
        >
          <Radio className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
            {collabRoom?.active ? `Live · ${collabOthers.length + 1}` : 'Live'}
          </span>
        </button>

        <button
          type="button"
          onClick={onRequestExport}
          className="ml-1 flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          title="Export as GIF, Sprite Sheet, or PNG (Ctrl+Shift+E)"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export As</span>
        </button>

        {user && user.provider === 'google' ? (
          <button
            type="button"
            onClick={onOpenProfile}
            className="relative ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] transition-transform hover:scale-105"
            title={`Signed in as ${user.name} — view Hexel profile`}
            aria-label={`Signed in as ${user.name}`}
          >
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <span className="text-[11px] font-bold text-[var(--text-primary)]">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-panel)] bg-[#22c55e]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="ml-1 flex h-8 items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Sign in
          </button>
        )}
      </div>
    </header>
  )
}
