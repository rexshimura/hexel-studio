import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Move,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Moon,
  Trash2,
  Upload,
  X,
  Image as ImageIcon,
} from 'lucide-react'
import {
  AVATAR_BORDERS,
  clampBorderTransform,
  getBorderOverlayStyle,
  getBorderTransform,
  type AvatarBorderDef,
  type BorderTransform,
  type BorderTransformsMap,
} from '@/utils/profileCosmetics'
import { getBorderConfig, saveBorderConfig } from '@/io/notificationsAndProfiles'

interface AdminBordersEditorProps {
  samplePhotoURL?: string
  sampleName?: string
}

const AVATAR_SIZE = 160 // px inside the 380x380 interactive stage
const CATEGORY_PRESETS = ['Christmas', 'Halloween', 'Exclusive', 'Theme', 'Event', 'Custom']

function isTransformDirty(a: BorderTransform, b: BorderTransform): boolean {
  return (
    Math.abs(a.scale - b.scale) > 0.0005 ||
    Math.abs(a.offsetX - b.offsetX) > 0.005 ||
    Math.abs(a.offsetY - b.offsetY) > 0.005
  )
}

/** Resize any uploaded image onto a crisp <= 256x256 transparent PNG data URL for Firestore storage. */
function fileToCompactBorderPng(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read file.'))
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : ''
      const img = new Image()
      img.onerror = () => reject(new Error('Selected file is not a valid image.'))
      img.onload = () => {
        const ratio = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
        const w = Math.max(1, Math.round((img.naturalWidth || maxSize) * ratio))
        const h = Math.max(1, Math.round((img.naturalHeight || maxSize) * ratio))
        const canvas = document.createElement('canvas')
        canvas.width = maxSize
        canvas.height = maxSize
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'))
          return
        }
        ctx.clearRect(0, 0, maxSize, maxSize)
        const dx = Math.round((maxSize - w) / 2)
        const dy = Math.round((maxSize - h) / 2)
        ctx.drawImage(img, dx, dy, w, h)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}

export function AdminBordersEditor({
  samplePhotoURL,
  sampleName = 'Hexel',
}: AdminBordersEditorProps) {
  const [customBorders, setCustomBorders] = useState<AvatarBorderDef[]>([])
  const [hiddenBorderIds, setHiddenBorderIds] = useState<string[]>([])
  const [borderPrices, setBorderPrices] = useState<Record<string, number>>({})
  const [itemMeta, setItemMeta] = useState<Record<string, import('@/utils/profileCosmetics').ItemStoreMeta>>({})
  const allBorders = useMemo(
    () => [...AVATAR_BORDERS, ...customBorders],
    [customBorders]
  )
  const hiddenSet = useMemo(() => new Set(hiddenBorderIds), [hiddenBorderIds])

  const [selectedId, setSelectedId] = useState(AVATAR_BORDERS[0].id)
  const [savedMap, setSavedMap] = useState<BorderTransformsMap>({})
  const [draftMap, setDraftMap] = useState<BorderTransformsMap>({})
  const [loading, setLoading] = useState(true)
  const [savingBatch, setSavingBatch] = useState(false)
  const [savingOne, setSavingOne] = useState(false)
  const [savedBatchToast, setSavedBatchToast] = useState(false)
  const [savedOneToast, setSavedOneToast] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showGuides, setShowGuides] = useState(true)
  const [lightStage, setLightStage] = useState(false)
  const [usePhoto, setUsePhoto] = useState(Boolean(samplePhotoURL))
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Add custom border modal state
  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState('Custom')
  const [newRequiredBadge, setNewRequiredBadge] = useState<'none' | 'developer' | 'alpha'>('none')
  const [newSrc, setNewSrc] = useState('')
  const [newFileName, setNewFileName] = useState('')
  const [addingBusy, setAddingBusy] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<
    | {
        mode: 'move'
        startX: number
        startY: number
        orig: BorderTransform
      }
    | {
        mode: 'resize'
        centerX: number
        centerY: number
        startDist: number
        orig: BorderTransform
      }
    | null
  >(null)

  const selectedBorder = useMemo(
    () => allBorders.find((b) => b.id === selectedId) ?? allBorders[0],
    [allBorders, selectedId]
  )

  const activeTransform = getBorderTransform(selectedBorder, draftMap)
  const savedActiveTransform = getBorderTransform(selectedBorder, savedMap)
  const selectedDirty = isTransformDirty(activeTransform, savedActiveTransform)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const remote = await getBorderConfig()
        if (!alive) return
        setCustomBorders(remote.customBorders)
        setHiddenBorderIds(remote.hiddenBorderIds)
        setBorderPrices(remote.borderPrices)
        setItemMeta(remote.itemMeta)
        setSavedMap(remote.transforms)
        setDraftMap(remote.transforms)
      } catch {
        // fallback silently to defaults
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!addOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [addOpen])

  const dirtyCount = useMemo(() => {
    let n = 0
    for (const b of allBorders) {
      if (isTransformDirty(getBorderTransform(b, draftMap), getBorderTransform(b, savedMap))) {
        n += 1
      }
    }
    return n
  }, [allBorders, savedMap, draftMap])

  const updateSelected = (patch: Partial<BorderTransform>) => {
    setDraftMap((prev) => {
      const current = getBorderTransform(selectedBorder, prev)
      const next = clampBorderTransform({ ...current, ...patch }, selectedBorder)
      return { ...prev, [selectedBorder.id]: next }
    })
    setSavedBatchToast(false)
    setSavedOneToast(false)
    setError(null)
  }

  const handleResetSelected = () => {
    setDraftMap((prev) => ({
      ...prev,
      [selectedBorder.id]: {
        scale: selectedBorder.scale,
        offsetX: selectedBorder.offsetX ?? 0,
        offsetY: selectedBorder.offsetY ?? 0,
      },
    }))
    setSavedOneToast(false)
    setSavedBatchToast(false)
  }

  const handleResetAll = () => {
    const next: BorderTransformsMap = {}
    for (const b of allBorders) {
      next[b.id] = {
        scale: b.scale,
        offsetX: b.offsetX ?? 0,
        offsetY: b.offsetY ?? 0,
      }
    }
    setDraftMap(next)
    setSavedOneToast(false)
    setSavedBatchToast(false)
  }

  const formatSaveError = (err: unknown) => {
    const code = (err as { code?: string })?.code
    if (code === 'permission-denied') {
      return 'Firestore denied writing config/borders. Publish the updated firestore.rules in Firebase Console.'
    }
    return 'Could not save border config to Firestore.'
  }

  /** Immediately toggle whether a border is visible to users in Customize Profile. */
  const handleToggleVisibility = async (id: string) => {
    setError(null)
    const isHidden = hiddenSet.has(id)
    const nextHidden = isHidden
      ? hiddenBorderIds.filter((x) => x !== id)
      : [...hiddenBorderIds, id]
    setHiddenBorderIds(nextHidden)
    try {
      const res = await saveBorderConfig({
        transforms: savedMap,
        customBorders,
        hiddenBorderIds: nextHidden,
        borderPrices,
        itemMeta,
      })
      setHiddenBorderIds(res.hiddenBorderIds)
    } catch (err) {
      setHiddenBorderIds(hiddenBorderIds)
      setError(formatSaveError(err))
    }
  }

  /** Save ONLY the currently selected border's transform while keeping other borders' unsaved drafts intact. */
  const handleSaveSelected = async () => {
    setSavingOne(true)
    setError(null)
    try {
      const merged: BorderTransformsMap = { ...savedMap }
      merged[selectedBorder.id] = getBorderTransform(selectedBorder, draftMap)
      const res = await saveBorderConfig({
        transforms: merged,
        customBorders,
        hiddenBorderIds,
        borderPrices,
        itemMeta,
      })
      setSavedMap(res.transforms)
      setSavedOneToast(true)
      window.setTimeout(() => setSavedOneToast(false), 2200)
    } catch (err) {
      setError(formatSaveError(err))
    } finally {
      setSavingOne(false)
    }
  }

  /** Batch save ALL borders' current draft positions + custom borders. */
  const handleSaveAll = async () => {
    setSavingBatch(true)
    setError(null)
    try {
      const fullMap: BorderTransformsMap = {}
      for (const b of allBorders) {
        fullMap[b.id] = getBorderTransform(b, draftMap)
      }
      const res = await saveBorderConfig({
        transforms: fullMap,
        customBorders,
        hiddenBorderIds,
        borderPrices,
        itemMeta,
      })
      setSavedMap(res.transforms)
      setDraftMap(res.transforms)
      setSavedBatchToast(true)
      window.setTimeout(() => setSavedBatchToast(false), 2500)
    } catch (err) {
      setError(formatSaveError(err))
    } finally {
      setSavingBatch(false)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAddError(null)
    try {
      const dataUrl = await fileToCompactBorderPng(file, 256)
      if (dataUrl.length > 220_000) {
        setAddError('Image is too complex/large after resizing. Please try a simpler PNG.')
        return
      }
      setNewSrc(dataUrl)
      setNewFileName(file.name)
      if (!newName.trim()) {
        setNewName(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 40))
      }
    } catch (err) {
      setAddError((err as Error)?.message || 'Could not process image.')
    }
  }

  const handleCreateCustomBorder = async () => {
    const cleanName = newName.trim().slice(0, 60)
    const cleanCat = (newCategory.trim() || 'Custom').slice(0, 40)
    if (!newSrc) {
      setAddError('Please upload a PNG or circle image first.')
      return
    }
    if (!cleanName) {
      setAddError('Please enter a name for the border.')
      return
    }
    setAddingBusy(true)
    setAddError(null)
    try {
      const id = `custom-${Date.now().toString(36)}`
      const entry: AvatarBorderDef = {
        id,
        name: cleanName,
        category: cleanCat,
        src: newSrc,
        isCustom: true,
        scale: 1.5,
        offsetX: 0,
        offsetY: 0,
        ...(newRequiredBadge !== 'none' ? { requiredBadge: newRequiredBadge } : {}),
      }
      const nextCustom = [...customBorders, entry]
      const nextSaved = { ...savedMap, [id]: { scale: 1.5, offsetX: 0, offsetY: 0 } }
      const res = await saveBorderConfig({
        transforms: nextSaved,
        customBorders: nextCustom,
        hiddenBorderIds,
        borderPrices,
        itemMeta,
      })
      setCustomBorders(res.customBorders)
      setSavedMap(res.transforms)
      setDraftMap((prev) => ({ ...prev, [id]: res.transforms[id] }))
      setSelectedId(id)
      setAddOpen(false)
      setNewName('')
      setNewCategory('Custom')
      setNewRequiredBadge('none')
      setNewSrc('')
      setNewFileName('')
    } catch (err) {
      setAddError(formatSaveError(err))
    } finally {
      setAddingBusy(false)
    }
  }

  const handleDeleteCustomBorder = async (id: string) => {
    setError(null)
    try {
      const nextCustom = customBorders.filter((b) => b.id !== id)
      const nextSaved = { ...savedMap }
      delete nextSaved[id]
      const res = await saveBorderConfig({
        transforms: nextSaved,
        customBorders: nextCustom,
        hiddenBorderIds,
        borderPrices,
        itemMeta,
      })
      setCustomBorders(res.customBorders)
      setSavedMap(res.transforms)
      setDraftMap((prev) => {
        const copy = { ...prev }
        delete copy[id]
        return copy
      })
      setConfirmDeleteId(null)
      if (selectedId === id) {
        setSelectedId(AVATAR_BORDERS[0].id)
      }
    } catch (err) {
      setError(formatSaveError(err))
    }
  }

  const handleCopyCode = async () => {
    const lines = AVATAR_BORDERS.map((b) => {
      const t = getBorderTransform(b, draftMap)
      const badge = b.requiredBadge ? `, requiredBadge: '${b.requiredBadge}'` : ''
      return `  { id: '${b.id}', name: '${b.name}', category: '${b.category}', src: '${b.src}'${badge}, scale: ${t.scale}, offsetX: ${t.offsetX}, offsetY: ${t.offsetY} },`
    })
    const text = `export const AVATAR_BORDERS: AvatarBorderDef[] = [\n${lines.join('\n')}\n]`
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  // Pointer drag move / corner resize handlers
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      if (drag.mode === 'move') {
        const dx = ((e.clientX - drag.startX) / AVATAR_SIZE) * 100
        const dy = ((e.clientY - drag.startY) / AVATAR_SIZE) * 100
        updateSelected({
          offsetX: drag.orig.offsetX + dx,
          offsetY: drag.orig.offsetY + dy,
        })
      } else {
        const dist = Math.hypot(e.clientX - drag.centerX, e.clientY - drag.centerY)
        const ratio = dist / Math.max(8, drag.startDist)
        updateSelected({
          scale: drag.orig.scale * ratio,
        })
      }
    }
    const onPointerUp = () => {
      dragRef.current = null
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  })

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 2 : 0.5
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      updateSelected({ offsetX: activeTransform.offsetX - step })
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      updateSelected({ offsetX: activeTransform.offsetX + step })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      updateSelected({ offsetY: activeTransform.offsetY - step })
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      updateSelected({ offsetY: activeTransform.offsetY + step })
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      updateSelected({ scale: activeTransform.scale + (e.shiftKey ? 0.05 : 0.02) })
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      updateSelected({ scale: activeTransform.scale - (e.shiftKey ? 0.05 : 0.02) })
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const step = e.shiftKey ? 0.01 : 0.04
    const dir = e.deltaY < 0 ? 1 : -1
    updateSelected({ scale: activeTransform.scale + dir * step })
  }

  const startMove = (e: React.PointerEvent) => {
    e.preventDefault()
    stageRef.current?.focus()
    dragRef.current = {
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      orig: activeTransform,
    }
  }

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const stageEl = stageRef.current
    if (!stageEl) return
    stageEl.focus()
    const rect = stageEl.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2 + (activeTransform.offsetX / 100) * AVATAR_SIZE
    const centerY = rect.top + rect.height / 2 + (activeTransform.offsetY / 100) * AVATAR_SIZE
    const startDist = Math.hypot(e.clientX - centerX, e.clientY - centerY)
    dragRef.current = {
      mode: 'resize',
      centerX,
      centerY,
      startDist,
      orig: activeTransform,
    }
  }

  const borderBoxPx = activeTransform.scale * AVATAR_SIZE
  const borderBoxLeft = (activeTransform.offsetX / 100) * AVATAR_SIZE
  const borderBoxTop = (activeTransform.offsetY / 100) * AVATAR_SIZE

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-3 text-xs text-[var(--text-primary)]">
          {error}
        </div>
      )}

      {/* Top batch action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Move className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>
            Drag border to move · Drag corner or scroll to resize · Arrow keys to nudge
          </span>
          {dirtyCount > 0 && (
            <span className="ml-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-400">
              {dirtyCount} unsaved
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetAll}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset all</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy TS'}</span>
          </button>
          <button
            type="button"
            disabled={savingBatch || loading}
            onClick={() => void handleSaveAll()}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {savedBatchToast ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Saved all</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>{savingBatch ? 'Saving…' : 'Save all'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 3-column calibrator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr_290px]">
        {/* Border selector + Add button */}
        <div className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-2">
          <div className="flex items-center justify-between px-2 pb-2 pt-1">
            <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Avatar Borders ({allBorders.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setAddError(null)
                setAddOpen(true)
              }}
              className="flex h-6 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-[10px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              title="Add custom border image"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          </div>
          <div className="max-h-[430px] space-y-1 overflow-y-auto pr-0.5">
            {allBorders.map((b) => {
              const active = b.id === selectedId
              const isHidden = hiddenSet.has(b.id)
              const dirty = isTransformDirty(
                getBorderTransform(b, draftMap),
                getBorderTransform(b, savedMap)
              )
              return (
                <div
                  key={b.id}
                  onClick={() => {
                    setSelectedId(b.id)
                    setSavedOneToast(false)
                    setConfirmDeleteId(null)
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedId(b.id)
                      setSavedOneToast(false)
                      setConfirmDeleteId(null)
                    }
                  }}
                  className={`group flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]/60'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  } ${isHidden ? 'opacity-55' : ''}`}
                >
                  <div className="relative h-8 w-8 shrink-0">
                    <div className="h-full w-full rounded-full bg-[var(--bg-surface)]" />
                    <img
                      src={b.src}
                      alt=""
                      className="pointer-events-none absolute max-w-none select-none object-contain"
                      style={getBorderOverlayStyle(b, draftMap)}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-medium">{b.name}</span>
                      {b.isCustom && (
                        <span className="shrink-0 rounded bg-[var(--accent)]/15 px-1 py-px text-[8px] font-semibold text-[var(--accent)] uppercase">
                          New
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      {isHidden ? 'Hidden from users' : b.category}
                    </div>
                  </div>
                  {dirty && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
                      title="Unsaved edit"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void handleToggleVisibility(b.id)
                    }}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                      isHidden
                        ? 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] group-hover:opacity-100'
                    }`}
                    title={isHidden ? 'Show border to users' : 'Hide border from users'}
                    aria-label={isHidden ? `Show ${b.name} to users` : `Hide ${b.name} from users`}
                  >
                    {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        {/* Interactive Stage */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-5">
          <div className="mb-3 flex w-full items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {selectedBorder.name}
              </span>
              <span className="rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                {selectedBorder.category}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  showGuides
                    ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
                title="Toggle center guides"
              >
                <Crosshair className="h-3 w-3" />
                Guides
              </button>
              <button
                type="button"
                onClick={() => setLightStage((v) => !v)}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                title="Toggle light/dark backdrop"
              >
                {lightStage ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              {samplePhotoURL && (
                <button
                  type="button"
                  onClick={() => setUsePhoto((v) => !v)}
                  className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                    usePhoto
                      ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                  title="Toggle avatar photo preview"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div
            ref={stageRef}
            tabIndex={0}
            onWheel={handleWheel}
            onKeyDown={handleStageKeyDown}
            onPointerDown={startMove}
            className={`relative flex h-[380px] w-full max-w-[380px] cursor-grab items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] outline-none active:cursor-grabbing focus:ring-2 focus:ring-[var(--accent)]/50 ${
              lightStage ? 'bg-[#e5e7eb]' : 'bg-[#12141a]'
            }`}
          >
            {showGuides && (
              <>
                <div
                  className={`pointer-events-none absolute inset-x-0 top-1/2 h-px ${
                    lightStage ? 'bg-black/15' : 'bg-white/15'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute inset-y-0 left-1/2 w-px ${
                    lightStage ? 'bg-black/15' : 'bg-white/15'
                  }`}
                />
              </>
            )}

            <div
              className="pointer-events-none relative shrink-0"
              style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
            >
              {usePhoto && samplePhotoURL ? (
                <img
                  src={samplePhotoURL}
                  alt={sampleName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-full object-cover ring-2 ring-[#10b981]/50"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-full bg-[#3b82f6]/25 text-4xl font-bold text-[#60a5fa] ring-2 ring-[#10b981]/70">
                  {sampleName.slice(0, 1).toUpperCase()}
                </div>
              )}

              <img
                src={selectedBorder.src}
                alt={selectedBorder.name}
                draggable={false}
                className="pointer-events-none absolute max-w-none select-none object-contain"
                style={getBorderOverlayStyle(selectedBorder, draftMap)}
              />
            </div>

            <div
              className="pointer-events-none absolute border border-dashed border-[#38bdf8]/65"
              style={{
                width: borderBoxPx,
                height: borderBoxPx,
                left: `calc(50% + ${borderBoxLeft}px)`,
                top: `calc(50% + ${borderBoxTop}px)`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              {[
                '-top-1.5 -left-1.5 cursor-nwse-resize',
                '-top-1.5 -right-1.5 cursor-nesw-resize',
                '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                '-bottom-1.5 -right-1.5 cursor-nwse-resize',
              ].map((pos, idx) => (
                <div
                  key={idx}
                  onPointerDown={startResize}
                  className={`pointer-events-auto absolute h-3 w-3 rounded-full border border-white bg-[#0ea5e9] shadow ${pos}`}
                />
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-4 text-[11px] tabular-nums text-[var(--text-muted)]">
            <span>Scale: {Math.round(activeTransform.scale * 100)}%</span>
            <span>X: {activeTransform.offsetX.toFixed(1)}%</span>
            <span>Y: {activeTransform.offsetY.toFixed(1)}%</span>
          </div>
        </div>

        {/* Fine controls, individual Save/Reset, & multi-size preview */}
        <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Transform
            </span>
            {selectedDirty && (
              <span className="text-[10px] font-medium text-amber-400">Modified</span>
            )}
          </div>

          {/* Visibility toggle for all users */}
          <button
            type="button"
            onClick={() => void handleToggleVisibility(selectedBorder.id)}
            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
              hiddenSet.has(selectedBorder.id)
                ? 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15'
            }`}
          >
            <span className="flex items-center gap-2 font-medium">
              {hiddenSet.has(selectedBorder.id) ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>
                {hiddenSet.has(selectedBorder.id) ? 'Hidden from users' : 'Visible to users'}
              </span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
              {hiddenSet.has(selectedBorder.id) ? 'Show' : 'Hide'}
            </span>
          </button>

          {/* Scale */}
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Scale</span>
              <input
                type="number"
                step="0.01"
                min="0.8"
                max="3.0"
                value={activeTransform.scale}
                onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
                className="h-6 w-16 rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 text-right text-xs tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <input
              type="range"
              min="0.8"
              max="2.6"
              step="0.01"
              value={activeTransform.scale}
              onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          {/* Offset X */}
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Offset X (%)</span>
              <input
                type="number"
                step="0.5"
                min="-50"
                max="50"
                value={activeTransform.offsetX}
                onChange={(e) => updateSelected({ offsetX: Number(e.target.value) })}
                className="h-6 w-16 rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 text-right text-xs tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <input
              type="range"
              min="-30"
              max="30"
              step="0.5"
              value={activeTransform.offsetX}
              onChange={(e) => updateSelected({ offsetX: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          {/* Offset Y */}
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Offset Y (%)</span>
              <input
                type="number"
                step="0.5"
                min="-50"
                max="50"
                value={activeTransform.offsetY}
                onChange={(e) => updateSelected({ offsetY: Number(e.target.value) })}
                className="h-6 w-16 rounded border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 text-right text-xs tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <input
              type="range"
              min="-30"
              max="30"
              step="0.5"
              value={activeTransform.offsetY}
              onChange={(e) => updateSelected({ offsetY: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          {/* Individual Save / Reset buttons */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleResetSelected}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset border</span>
            </button>
            <button
              type="button"
              disabled={savingOne || loading}
              onClick={() => void handleSaveSelected()}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {savedOneToast ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="h-3 w-3" />
                  <span>{savingOne ? 'Saving…' : 'Save border'}</span>
                </>
              )}
            </button>
          </div>

          {selectedBorder.isCustom && (
            <div className="pt-0.5">
              {confirmDeleteId === selectedBorder.id ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 p-2">
                  <span className="flex-1 text-[11px] text-[var(--text-primary)]">
                    Delete border?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-6 rounded px-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustomBorder(selectedBorder.id)}
                    className="h-6 rounded bg-[#ef4444] px-2 text-[11px] font-semibold text-white hover:bg-[#dc2626]"
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedBorder.id)}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/5 text-xs font-medium text-[#ef4444] hover:bg-[#ef4444]/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete custom border</span>
                </button>
              )}
            </div>
          )}

          <div className="h-px bg-[var(--border)]" />

          {/* Multi-size preview */}
          <div className="space-y-2.5">
            <div className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Live Size Preview
            </div>
            <div className="flex items-end justify-around rounded-lg border border-[var(--border)] bg-[var(--bg-app)] px-2 py-5">
              {[
                { size: 88, label: 'Profile' },
                { size: 56, label: 'Modal' },
                { size: 32, label: 'Small' },
              ].map(({ size, label }) => (
                <div key={label} className="flex flex-col items-center gap-2">
                  <div className="relative shrink-0" style={{ width: size, height: size }}>
                    {usePhoto && samplePhotoURL ? (
                      <img
                        src={samplePhotoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full rounded-full object-cover ring-1 ring-[var(--bg-app)]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
                        {sampleName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <img
                      src={selectedBorder.src}
                      alt=""
                      className="pointer-events-none absolute max-w-none select-none object-contain"
                      style={getBorderOverlayStyle(selectedBorder, draftMap)}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)]">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Changes sync live to all users from <code className="text-[var(--text-secondary)]">config/borders</code>.
          </p>
        </div>
      </div>

      {/* Add Custom Border Modal (close with X / Escape only) */}
      {addOpen && (
        <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add custom avatar border"
            className="animate-modal-pop-in flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <div className="flex h-12 items-center justify-between border-b border-[var(--border)] px-5">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Add Custom Border
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close add border modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {addError && (
                <div className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 p-2.5 text-xs text-[var(--text-primary)]">
                  {addError}
                </div>
              )}

              {/* Upload PNG */}
              <div className="flex items-center gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-app)]">
                  <div className="relative h-14 w-14">
                    {samplePhotoURL ? (
                      <img
                        src={samplePhotoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-bold text-[var(--text-muted)]">
                        H
                      </div>
                    )}
                    {newSrc && (
                      <img
                        src={newSrc}
                        alt="Border preview"
                        className="pointer-events-none absolute top-1/2 left-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 select-none object-contain"
                        style={{ width: '150%', height: '150%' }}
                      />
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/webp,image/gif,image/jpeg"
                    className="hidden"
                    onChange={(e) => void handleFileChange(e)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{newSrc ? 'Change image' : 'Upload PNG image'}</span>
                  </button>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {newFileName || 'Any transparent PNG circle works best (auto-scaled to 256×256).'}
                  </p>
                </div>
              </div>

              {/* Border Name */}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Border name
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Sakura Ring"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                />
              </label>

              {/* Border Type / Category */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Type / Category
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="e.g. Christmas, Halloween, Event, Custom"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {CATEGORY_PRESETS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewCategory(cat)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        newCategory === cat
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional badge lock */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Availability
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'Everyone' },
                      { id: 'alpha', label: 'Alpha only' },
                      { id: 'developer', label: 'Dev only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewRequiredBadge(opt.id)}
                      className={`h-8 rounded-lg border text-[11px] font-medium transition-colors ${
                        newRequiredBadge === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addingBusy}
                onClick={() => void handleCreateCustomBorder()}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{addingBusy ? 'Adding…' : 'Add border'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
