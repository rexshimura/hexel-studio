import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  ImagePlus,
  Keyboard,
  Loader2,
  Menu,
  MessageSquare,
  Moon,
  PanelLeft,
  PanelRight,
  Radio,
  Redo2,
  Save,
  Share2,
  Sun,
  Trash2,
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
  onRequestPublish?: () => void
  onRequestDeleteProject?: () => void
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
  onRequestPublish,
  onRequestDeleteProject,
  onOpenProfile,
  onOpenAuth,
  onOpenFeedback,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuListRef = useRef<HTMLDivElement>(null)
  const glidePillRef = useRef<HTMLSpanElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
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
  const isSignedIn = Boolean(user && user.provider === 'google')

  const moveGlidePill = useCallback((target: HTMLElement | null) => {
    const pill = glidePillRef.current
    const list = menuListRef.current
    if (!pill || !list) return
    if (!target) {
      pill.style.opacity = '0'
      return
    }
    const listRect = list.getBoundingClientRect()
    const itemRect = target.getBoundingClientRect()
    const top = itemRect.top - listRect.top + list.scrollTop
    const left = itemRect.left - listRect.left
    const isHidden = pill.style.opacity === '0' || !pill.style.opacity
    if (isHidden) {
      pill.style.transition = 'none'
    } else {
      pill.style.transition =
        'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease'
    }
    pill.style.transform = `translate3d(${left}px, ${top}px, 0)`
    pill.style.height = `${itemRect.height}px`
    pill.style.width = `${itemRect.width}px`
    pill.style.opacity = '1'
    if (isHidden) {
      void pill.offsetHeight
      pill.style.transition =
        'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease'
    }
  }, [])

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    setImportOpen(false)
  }, [])

  useEffect(() => {
    if (!menuOpen) {
      setImportOpen(false)
      return
    }
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu()
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, closeMenu])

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
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-panel)] px-2.5 md:px-3 select-none">
      <div className="flex min-w-0 items-center gap-1.5 md:gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title="Back to projects"
          aria-label="Back to projects"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Projects</span>
        </button>

        <div className="h-5 w-px shrink-0 bg-[var(--border)]" />

        <div className="flex min-w-0 items-center gap-2 pr-1">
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
              className="h-7 w-32 md:w-40 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="min-w-0 max-w-36 md:max-w-44 truncate rounded px-1.5 py-0.5 text-sm font-semibold tracking-tight text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              title="Click to rename project"
            >
              {projectName}
            </button>
          )}
          <span className="hidden shrink-0 rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] md:inline-block">
            {studioMode === 'drawing' ? 'Drawing' : studioMode === 'vector' ? 'Vector' : 'Pixel Art'}
          </span>
          <button
            type="button"
            onClick={onOpenCanvasSettings}
            className="hidden shrink-0 rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)] md:inline-block"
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
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              showGrid
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
            title="Toggle pixel grid (G)"
            aria-label="Toggle pixel grid"
          >
            <Grid3X3 className="h-4 w-4" />
          </button>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className={`relative flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              menuOpen
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
            title="Menu"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <Menu className="h-4 w-4" />
            {collabRoom?.active && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#22c55e] ring-2 ring-[var(--bg-panel)]"
              />
            )}
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="animate-modal-pop-in absolute top-full right-0 z-40 mt-1.5 w-64 origin-top-right overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-2xl"
            >
              <div
                ref={menuListRef}
                onMouseLeave={() => moveGlidePill(null)}
                className="relative flex flex-col"
              >
                {/* Smooth gray GlideSelect hover indicator */}
                <span
                  ref={glidePillRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 rounded-lg bg-[var(--bg-hover)] opacity-0"
                />

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    setNewCanvasOpen(true)
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <FilePlus2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>New Project</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    void saveProject()
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Save className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Save Project</span>
                  </span>
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">Ctrl+S</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    void saveProjectAs()
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Save className="h-3.5 w-3.5 text-[var(--text-secondary)] opacity-70" />
                    <span>Save Project As</span>
                  </span>
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">
                    Ctrl+Shift+S
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={importOpen}
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => setImportOpen((v) => !v)}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Import</span>
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      importOpen ? 'rotate-90' : 'rotate-0'
                    }`}
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    importOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="ml-4 flex flex-col border-l border-[var(--border)] pl-1.5 py-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={importOpen ? 0 : -1}
                        onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                        onFocus={(e) => moveGlidePill(e.currentTarget)}
                        onClick={() => {
                          closeMenu()
                          projectInputRef.current?.click()
                        }}
                        className="relative z-10 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors"
                      >
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                        <div className="min-w-0">
                          <div className="font-medium">Project File</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {PROJECT_EXTENSION}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={importOpen ? 0 : -1}
                        onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                        onFocus={(e) => moveGlidePill(e.currentTarget)}
                        onClick={() => {
                          closeMenu()
                          fileInputRef.current?.click()
                        }}
                        className="relative z-10 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors"
                      >
                        <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                        <div className="min-w-0">
                          <div className="font-medium">Image as Layer</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            PNG, JPG, WebP, GIF
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    onRequestExport()
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Export As</span>
                  </span>
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">
                    Ctrl+Shift+E
                  </span>
                </button>

                {onRequestPublish && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!isSignedIn}
                    title={isSignedIn ? 'Publish to Community' : 'Sign in with Google to publish'}
                    onMouseEnter={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                    onFocus={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                    onClick={() => {
                      if (!isSignedIn) return
                      closeMenu()
                      onRequestPublish()
                    }}
                    className={`relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      isSignedIn
                        ? 'text-[var(--text-primary)]'
                        : 'cursor-not-allowed text-[var(--text-muted)] opacity-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Share2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>Publish As</span>
                    </span>
                    {!isSignedIn && (
                      <span className="text-[9px] font-medium text-[var(--text-muted)]">
                        Sign in
                      </span>
                    )}
                  </button>
                )}

                <div className="my-1.5 h-px bg-[var(--border)]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={!isSignedIn}
                  title={isSignedIn ? 'Live Collaboration' : 'Sign in with Google to collaborate live'}
                  onMouseEnter={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                  onFocus={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    if (!isSignedIn) return
                    closeMenu()
                    setCollabModalOpen(true)
                  }}
                  className={`relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isSignedIn
                      ? 'text-[var(--text-primary)]'
                      : 'cursor-not-allowed text-[var(--text-muted)] opacity-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Radio
                      className={`h-3.5 w-3.5 ${
                        collabRoom?.active ? 'text-[#22c55e]' : 'text-[var(--text-secondary)]'
                      }`}
                    />
                    <span>Live Collaboration</span>
                  </span>
                  {!isSignedIn ? (
                    <span className="text-[9px] font-medium text-[var(--text-muted)]">
                      Sign in
                    </span>
                  ) : (
                    collabRoom?.active && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#22c55e]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#22c55e]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                        {collabOthers.length + 1}
                      </span>
                    )
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    togglePanelSide()
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    {panelSide === 'right' ? (
                      <PanelLeft className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    ) : (
                      <PanelRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    )}
                    <span>Dock Panel to {panelSide === 'right' ? 'Left' : 'Right'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect()
                    closeMenu()
                    toggleTheme({
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    })
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    {theme === 'dark' ? (
                      <Sun className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    ) : (
                      <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    )}
                    <span>Switch Display ({theme === 'dark' ? 'Light' : 'Dark'})</span>
                  </span>
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">Alt+P</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                  onFocus={(e) => moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    closeMenu()
                    onOpenShortcuts()
                  }}
                  className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Keyboard className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">?</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={!isSignedIn}
                  title={isSignedIn ? 'Send Feedback' : 'Sign in with Google to send feedback'}
                  onMouseEnter={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                  onFocus={(e) => isSignedIn && moveGlidePill(e.currentTarget)}
                  onClick={() => {
                    if (!isSignedIn) return
                    closeMenu()
                    onOpenFeedback()
                  }}
                  className={`relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isSignedIn
                      ? 'text-[var(--text-primary)]'
                      : 'cursor-not-allowed text-[var(--text-muted)] opacity-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <MessageSquare className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Send Feedback</span>
                  </span>
                  {!isSignedIn && (
                    <span className="text-[9px] font-medium text-[var(--text-muted)]">
                      Sign in
                    </span>
                  )}
                </button>

                {onRequestDeleteProject && (
                  <>
                    <div className="my-1.5 h-px bg-[var(--border)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onMouseEnter={(e) => moveGlidePill(e.currentTarget)}
                      onFocus={(e) => moveGlidePill(e.currentTarget)}
                      onClick={() => {
                        closeMenu()
                        onRequestDeleteProject()
                      }}
                      className="relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#ef4444] transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Project</span>
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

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
            className="ml-1 inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] md:px-2.5"
            title="Sign in to Hexel with Google"
            aria-label="Sign in to Hexel with Google"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span className="hidden md:inline">Sign in</span>
          </button>
        )}
      </div>
    </header>
  )
}
