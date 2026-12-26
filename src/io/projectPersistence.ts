import { spriteEngine } from '@/engine/spriteEngine'
import { auth } from '@/lib/firebase'
import {
  deleteProjectFromCloud,
  getProjectCloudUpdatedAt,
  getProjectFromCloud,
  isCloudSyncActive,
  listProjectsFromCloud,
  renameProjectInCloud,
  saveProjectToCloud,
} from '@/io/cloudProjects'
import { downloadBlob } from '@/io/exportGif'
import { useCollabStore } from '@/store/useCollabStore'
import { useEditorStore } from '@/store/useEditorStore'
import {
  PAPER_PRESETS,
  type FrameMeta,
  type PaperStyle,
  type ProjectSummary,
  type StudioMode,
  type VectorShape,
  type WiggleStroke,
} from '@/types'
import { buildVectorThumbnailDataUrl } from '@/utils/vectorSvg'

export const PROJECT_EXTENSION = '.spritestudio'

interface FileSystemWritableLike {
  write: (data: Blob | string) => Promise<void>
  close: () => Promise<void>
}

interface FileSystemFileHandleLike {
  name: string
  createWritable: () => Promise<FileSystemWritableLike>
}

interface SavePickerOptions {
  suggestedName?: string
  types?: Array<{
    description: string
    accept: Record<string, string[]>
  }>
}

let activeFileHandle: FileSystemFileHandleLike | null = null
let activeProjectName = 'sprite-project'

export function getActiveProjectName(): string {
  return activeProjectName
}

export function clearActiveFileHandle(): void {
  activeFileHandle = null
  activeProjectName = useEditorStore.getState().projectName || 'sprite-project'
}

export interface ProjectFileData {
  format: 'sprite-studio'
  version: 1
  id?: string
  name?: string
  studioMode?: StudioMode
  paperStyle?: PaperStyle
  width: number
  height: number
  fps: number
  palette: string[]
  activeFrameId: string
  activeLayerId: string
  frames: FrameMeta[]
  layerPngs: Record<string, string>
  wiggleStrokes?: WiggleStroke[]
  vectorShapes?: VectorShape[]
  thumbnail?: string
  updatedAt: number
  /** Local-only IndexedDB owner tag so signed-in account projects stay hidden after logout. */
  ownerUid?: string
}

const DB_NAME = 'sprite-studio-db'
const DB_VERSION = 2
const LEGACY_DRAFT_STORE = 'drafts'
const LEGACY_DRAFT_KEY = 'current-draft'
const PROJECTS_STORE = 'projects'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(LEGACY_DRAFT_STORE)) {
        db.createObjectStore(LEGACY_DRAFT_STORE)
      }
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'))
  })
}

function buildThumbnail(
  frame: FrameMeta,
  studioMode: StudioMode,
  paperStyle: PaperStyle
): string {
  const maxDim = 220
  const scale = Math.min(maxDim / spriteEngine.width, maxDim / spriteEngine.height)
  const w = Math.max(1, Math.round(spriteEngine.width * scale))
  const h = Math.max(1, Math.round(spriteEngine.height * scale))
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!

  if (studioMode === 'drawing' && paperStyle !== 'transparent') {
    const paper = PAPER_PRESETS.find((p) => p.id === paperStyle)?.color ?? '#faf6ee'
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
  }

  const rendered = spriteEngine.renderFrameToCanvas(frame, 1)
  ctx.imageSmoothingEnabled = studioMode === 'drawing'
  ctx.drawImage(rendered, 0, 0, w, h)
  return out.toDataURL('image/png')
}

let lastKnownCloudProjectId: string | null = null
let lastKnownCloudUpdatedAt = 0

function setLastKnownCloudVersion(projectId: string | null, updatedAt: number): void {
  lastKnownCloudProjectId = projectId
  lastKnownCloudUpdatedAt = updatedAt
}

export function serializeProject(): ProjectFileData {
  const s = useEditorStore.getState()
  const layerPngs: Record<string, string> = {}

  for (const frame of s.frames) {
    for (const layer of frame.layers) {
      layerPngs[layer.id] = spriteEngine.getLayerPngDataUrl(layer.id)
      const overPng = spriteEngine.getOverLayerPngDataUrl(layer.id)
      if (overPng) {
        layerPngs[`${layer.id}__over`] = overPng
      }
    }
  }

  const firstFrame = s.frames[0]
  const thumbnail =
    s.studioMode === 'vector'
      ? buildVectorThumbnailDataUrl(s.vectorShapes, s.width, s.height, s.paperStyle, firstFrame?.id)
      : firstFrame
        ? buildThumbnail(firstFrame, s.studioMode, s.paperStyle)
        : undefined

  return {
    format: 'sprite-studio',
    version: 1,
    id: s.projectId,
    name: s.projectName || 'Untitled Sprite',
    studioMode: s.studioMode,
    paperStyle: s.paperStyle,
    width: s.width,
    height: s.height,
    fps: s.fps,
    palette: s.palette,
    activeFrameId: s.activeFrameId,
    activeLayerId: s.activeLayerId,
    frames: s.frames,
    layerPngs,
    ...(s.wiggleStrokes.length > 0 ? { wiggleStrokes: s.wiggleStrokes } : {}),
    ...(s.vectorShapes.length > 0 ? { vectorShapes: s.vectorShapes } : {}),
    thumbnail,
    updatedAt: Date.now(),
  }
}

export function isValidProjectData(value: unknown): value is ProjectFileData {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<ProjectFileData>
  return (
    v.format === 'sprite-studio' &&
    v.version === 1 &&
    typeof v.width === 'number' &&
    typeof v.height === 'number' &&
    Array.isArray(v.frames) &&
    v.frames.length > 0 &&
    typeof v.layerPngs === 'object' &&
    v.layerPngs !== null
  )
}

export async function deserializeProject(data: ProjectFileData): Promise<void> {
  const width = Math.max(8, Math.min(1280, Math.round(data.width)))
  const height = Math.max(8, Math.min(1280, Math.round(data.height)))
  const studioMode: StudioMode =
    data.studioMode === 'drawing'
      ? 'drawing'
      : data.studioMode === 'vector'
        ? 'vector'
        : 'pixel'
  const paperStyle: PaperStyle =
    data.paperStyle === 'transparent' ||
    data.paperStyle === 'white' ||
    data.paperStyle === 'sketch' ||
    data.paperStyle === 'slate' ||
    data.paperStyle === 'warm'
      ? data.paperStyle
      : 'warm'
  const id = data.id || `proj_${Date.now().toString(36)}`
  const name =
    data.name?.trim() ||
    (studioMode === 'drawing'
      ? 'Untitled Drawing'
      : studioMode === 'vector'
        ? 'Untitled Vector'
        : 'Untitled Sprite')

  spriteEngine.reset(width, height)

  const loads: Promise<void>[] = []
  for (const frame of data.frames) {
    for (const layer of frame.layers) {
      const png = data.layerPngs[layer.id]
      spriteEngine.ensureLayer(layer.id)
      if (png) {
        loads.push(spriteEngine.loadLayerFromDataUrl(layer.id, png))
      }
      const overPng = data.layerPngs[`${layer.id}__over`]
      if (overPng) {
        loads.push(spriteEngine.loadOverLayerFromDataUrl(layer.id, overPng))
      }
    }
  }
  await Promise.all(loads)

  const activeFrame =
    data.frames.find((f) => f.id === data.activeFrameId) ?? data.frames[0]
  const activeLayer =
    activeFrame.layers.find((l) => l.id === data.activeLayerId) ??
    activeFrame.layers[0]

  const maxDim = Math.max(width, height)
  const zoom =
    maxDim <= 16 ? 24 : maxDim <= 32 ? 14 : maxDim <= 64 ? 8 : maxDim <= 128 ? 4 : maxDim <= 256 ? 2 : maxDim <= 512 ? 1 : 0.75

  activeProjectName = name
  setLastKnownCloudVersion(id, typeof data.updatedAt === 'number' ? data.updatedAt : 0)

  useEditorStore.setState((s) => ({
    projectId: id,
    projectName: name,
    studioMode,
    paperStyle,
    wiggleStrokes: Array.isArray(data.wiggleStrokes) ? data.wiggleStrokes : [],
    vectorShapes: Array.isArray(data.vectorShapes) ? data.vectorShapes : [],
    selectedVectorId: null,
    vectorTool: 'pen',
    tool: 'pencil',
    brushMode: studioMode === 'drawing' ? 'smooth' : 'pixel',
    brushSize: studioMode === 'drawing' ? 3 : 2,
    showGrid: studioMode === 'pixel',
    width,
    height,
    frames: data.frames,
    activeFrameId: activeFrame.id,
    activeLayerId: activeLayer.id,
    fps: typeof data.fps === 'number' ? Math.max(1, Math.min(30, Math.round(data.fps))) : s.fps,
    palette: Array.isArray(data.palette) && data.palette.length > 0 ? data.palette : s.palette,
    zoom,
    panX: 0,
    panY: 0,
    isPlaying: false,
    canUndo: false,
    canRedo: false,
    renderTick: s.renderTick + 1,
  }))
}

async function migrateLegacyDraftIfNeeded(db: IDBDatabase): Promise<void> {
  if (
    !db.objectStoreNames.contains(LEGACY_DRAFT_STORE) ||
    !db.objectStoreNames.contains(PROJECTS_STORE)
  ) {
    return
  }
  const legacy = await new Promise<unknown>((resolve) => {
    const tx = db.transaction(LEGACY_DRAFT_STORE, 'readonly')
    const req = tx.objectStore(LEGACY_DRAFT_STORE).get(LEGACY_DRAFT_KEY)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
  })
  if (!isValidProjectData(legacy)) return

  const migrated: ProjectFileData = {
    ...legacy,
    id: legacy.id || 'proj_legacy_draft',
    name: legacy.name || 'Recovered Draft',
    studioMode: legacy.studioMode || 'pixel',
    paperStyle: legacy.paperStyle || 'warm',
  }

  await new Promise<void>((resolve) => {
    const tx = db.transaction([PROJECTS_STORE, LEGACY_DRAFT_STORE], 'readwrite')
    tx.objectStore(PROJECTS_STORE).put(migrated)
    tx.objectStore(LEGACY_DRAFT_STORE).delete(LEGACY_DRAFT_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

export async function saveCurrentProjectToLibrary(): Promise<void> {
  const store = useEditorStore.getState()
  // Never save a guest's copy of someone else's live collaboration session into their own library
  const collabRoom = useCollabStore.getState().room
  const authUid = auth?.currentUser?.uid
  if (
    store.projectId.startsWith('collab_') ||
    (collabRoom && authUid && collabRoom.ownerUid !== authUid)
  ) {
    return
  }
  store.setSaveStatus('saving', null)

  const data = serializeProject()

  // Prevent a stale tab from overwriting newer progress saved from another tab/device
  if (isCloudSyncActive() && data.id) {
    try {
      const remoteUpdatedAt = await getProjectCloudUpdatedAt(data.id)
      const knownUpdatedAt =
        lastKnownCloudProjectId === data.id ? lastKnownCloudUpdatedAt : 0
      if (remoteUpdatedAt && knownUpdatedAt > 0 && remoteUpdatedAt > knownUpdatedAt + 1500) {
        store.setSaveStatus(
          'error',
          'Updated in another tab — refresh this tab to avoid overwriting newer progress.'
        )
        return
      }
    } catch {
      // Offline or unable to verify remote version; allow local fallback save
    }
  }

  const currentUid = auth?.currentUser?.uid
  const localRecord: ProjectFileData = currentUid
    ? { ...data, ownerUid: currentUid }
    : data

  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(PROJECTS_STORE, 'readwrite')
        tx.objectStore(PROJECTS_STORE).put(localRecord)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('Failed to save project'))
      })
      db.close()
    } catch {
      store.setSaveStatus('error', 'Could not save to browser storage.')
      return
    }
  }

  if (isCloudSyncActive()) {
    try {
      const approxBytes = JSON.stringify(data).length
      if (approxBytes > 980_000) {
        store.setSaveStatus(
          'error',
          'Saved locally only — project exceeds the 1 MB cloud limit. Try fewer layers or smaller canvas.'
        )
        return
      }
      const savedAt = await saveProjectToCloud(data)
      if (data.id) setLastKnownCloudVersion(data.id, savedAt)
      store.setSaveStatus('saved', null)
    } catch (err) {
      const code = (err as { code?: string })?.code
      const msg =
        code === 'permission-denied'
          ? 'Cloud sync denied — check Firestore rules. Saved locally.'
          : code === 'unavailable' || (typeof navigator !== 'undefined' && !navigator.onLine)
            ? 'Offline — saved locally on this browser.'
            : 'Cloud sync failed — saved locally on this browser.'
      store.setSaveStatus('error', msg)
    }
  } else {
    store.setSaveStatus('local', null)
  }
}

async function listLocalIndexedDbSummaries(): Promise<ProjectSummary[]> {
  if (typeof indexedDB === 'undefined') return []
  const db = await openDb()
  await migrateLegacyDraftIfNeeded(db)

  const records = await new Promise<ProjectFileData[]>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly')
    const req = tx.objectStore(PROJECTS_STORE).getAll()
    req.onsuccess = () => resolve((req.result as ProjectFileData[]) ?? [])
    req.onerror = () => reject(req.error ?? new Error('Failed to list projects'))
  })
  db.close()

  const currentUid = auth?.currentUser?.uid ?? null

  return records
    .filter(isValidProjectData)
    .filter((p) => {
      // When signed out, never show projects belonging to an account.
      if (!currentUid) return !p.ownerUid
      // When signed in, show unclaimed guest drafts (to claim) or this user's own cached copies.
      return !p.ownerUid || p.ownerUid === currentUid
    })
    .map((p): ProjectSummary => ({
      id: p.id || `proj_${p.updatedAt}`,
      name: p.name || (p.studioMode === 'drawing' ? 'Untitled Drawing' : 'Untitled Sprite'),
      studioMode: p.studioMode === 'drawing' ? 'drawing' : 'pixel',
      paperStyle: p.paperStyle || 'warm',
      width: p.width,
      height: p.height,
      frameCount: p.frames.length,
      thumbnail: p.thumbnail || '',
      updatedAt: p.updatedAt || 0,
      source: 'local',
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function listProjectsFromLibrary(): Promise<ProjectSummary[]> {
  if (isCloudSyncActive()) {
    try {
      const cloudList = (await listProjectsFromCloud()).map((p): ProjectSummary => ({
        ...p,
        source: 'cloud',
      }))
      const cloudIds = new Set(cloudList.map((p) => p.id))
      const localList = await listLocalIndexedDbSummaries().catch(() => [] as ProjectSummary[])
      const localOnly = localList.filter((p) => !cloudIds.has(p.id))
      return [...cloudList, ...localOnly].sort((a, b) => b.updatedAt - a.updatedAt)
    } catch {
      // Fall back to local cache if offline
    }
  }

  return listLocalIndexedDbSummaries()
}

export async function syncLocalProjectToCloud(id: string): Promise<boolean> {
  const currentUid = auth?.currentUser?.uid
  if (!isCloudSyncActive() || !currentUid || typeof indexedDB === 'undefined') return false
  const db = await openDb()
  const record = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly')
    const req = tx.objectStore(PROJECTS_STORE).get(id)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to read local project'))
  })
  if (!isValidProjectData(record)) {
    db.close()
    return false
  }
  await saveProjectToCloud(record)
  // Mark local copy as owned by this account so it hides on logout.
  await new Promise<void>((resolve) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite')
    tx.objectStore(PROJECTS_STORE).put({ ...record, ownerUid: currentUid })
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
  db.close()
  return true
}

export async function syncAllLocalProjectsToCloud(ids: string[]): Promise<number> {
  if (!isCloudSyncActive() || ids.length === 0) return 0
  let synced = 0
  for (const id of ids) {
    const ok = await syncLocalProjectToCloud(id).catch(() => false)
    if (ok) synced += 1
  }
  return synced
}

export async function loadProjectFromLibrary(id: string): Promise<boolean> {
  let localRecord: ProjectFileData | null = null
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openDb()
      const rec = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(PROJECTS_STORE, 'readonly')
        const req = tx.objectStore(PROJECTS_STORE).get(id)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error ?? new Error('Failed to load project'))
      })
      db.close()
      if (isValidProjectData(rec)) {
        const currentUid = auth?.currentUser?.uid ?? null
        if (!rec.ownerUid || rec.ownerUid === currentUid) {
          localRecord = rec
        }
      }
    } catch {
      // Ignore local read errors
    }
  }

  if (isCloudSyncActive()) {
    try {
      const cloudRecord = await getProjectFromCloud(id)
      if (isValidProjectData(cloudRecord)) {
        // Recover local squiggly strokes if the cloud copy predates wiggle sync
        if (
          (!Array.isArray(cloudRecord.wiggleStrokes) || cloudRecord.wiggleStrokes.length === 0) &&
          localRecord?.wiggleStrokes &&
          localRecord.wiggleStrokes.length > 0
        ) {
          cloudRecord.wiggleStrokes = localRecord.wiggleStrokes
        }
        activeFileHandle = null
        await deserializeProject(cloudRecord)
        return true
      }
    } catch {
      // Fall back to IndexedDB
    }
  }

  if (!localRecord) return false
  activeFileHandle = null
  await deserializeProject(localRecord)
  return true
}

export async function deleteProjectFromLibrary(id: string): Promise<void> {
  if (isCloudSyncActive()) {
    await deleteProjectFromCloud(id).catch(() => {})
  }
  if (typeof indexedDB === 'undefined') return
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite')
    tx.objectStore(PROJECTS_STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete project'))
  })
  db.close()
}

export async function getRawProjectFromLibrary(id: string): Promise<ProjectFileData | null> {
  if (isCloudSyncActive()) {
    const cloudRecord = await getProjectFromCloud(id).catch(() => null)
    if (isValidProjectData(cloudRecord)) return cloudRecord
  }
  if (typeof indexedDB === 'undefined') return null
  const db = await openDb()
  const record = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly')
    const req = tx.objectStore(PROJECTS_STORE).get(id)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to read project'))
  })
  db.close()
  return isValidProjectData(record) ? record : null
}

export async function restoreRawProjectToLibrary(data: ProjectFileData): Promise<void> {
  if (isCloudSyncActive()) {
    await saveProjectToCloud(data).catch(() => {})
  }
  if (typeof indexedDB === 'undefined') return
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite')
    tx.objectStore(PROJECTS_STORE).put(data)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to restore project'))
  })
  db.close()
}

export async function duplicateProjectInLibrary(id: string): Promise<string | null> {
  const source = await getRawProjectFromLibrary(id)
  if (!source) return null
  const newId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const baseName = (source.name || 'Untitled').trim().slice(0, 113)
  const copy: ProjectFileData = {
    ...source,
    id: newId,
    name: `${baseName} (Copy)`,
    updatedAt: Date.now(),
  }
  await restoreRawProjectToLibrary(copy)
  return newId
}

export async function renameProjectInLibrary(id: string, name: string): Promise<void> {
  if (isCloudSyncActive()) {
    await renameProjectInCloud(id, name).catch(() => {})
  }
  if (typeof indexedDB === 'undefined') return
  const db = await openDb()
  const record = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly')
    const req = tx.objectStore(PROJECTS_STORE).get(id)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to read project'))
  })
  if (isValidProjectData(record)) {
    const updated: ProjectFileData = {
      ...record,
      name: name.trim() || record.name || 'Untitled',
      updatedAt: Date.now(),
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readwrite')
      tx.objectStore(PROJECTS_STORE).put(updated)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to rename project'))
    })
  }
  db.close()
}

// Keep alias for compatibility
export const saveDraftToIndexedDB = saveCurrentProjectToLibrary

export function downloadProjectFile(name = useEditorStore.getState().projectName): void {
  const data = serializeProject()
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const safeName = (name.trim() || 'sprite-project').replace(/\.spritestudio$/i, '')
  activeProjectName = safeName
  downloadBlob(blob, `${safeName}${PROJECT_EXTENSION}`)
}

async function writeToFileHandle(handle: FileSystemFileHandleLike): Promise<void> {
  const data = serializeProject()
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const writable = await handle.createWritable()
  await writable.write(blob)
  await writable.close()
  activeFileHandle = handle
  activeProjectName = handle.name.replace(/\.spritestudio$/i, '') || activeProjectName
  useEditorStore.getState().setProjectName(activeProjectName)
}

export async function saveProjectAs(): Promise<void> {
  const win = window as Window & {
    showSaveFilePicker?: (opts?: SavePickerOptions) => Promise<FileSystemFileHandleLike>
  }
  const currentName = useEditorStore.getState().projectName || activeProjectName

  if (win.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: `${currentName}${PROJECT_EXTENSION}`,
        types: [
          {
            description: 'Sprite Studio Project',
            accept: { 'application/json': [PROJECT_EXTENSION] },
          },
        ],
      })
      await writeToFileHandle(handle)
      await saveCurrentProjectToLibrary().catch(() => {})
      return
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return
    }
  }

  const chosen = window.prompt('Save project as:', currentName)
  if (chosen === null) return
  useEditorStore.getState().setProjectName(chosen.trim() || currentName)
  downloadProjectFile(chosen)
  await saveCurrentProjectToLibrary().catch(() => {})
}

export async function saveProject(): Promise<void> {
  if (activeFileHandle) {
    try {
      await writeToFileHandle(activeFileHandle)
      await saveCurrentProjectToLibrary().catch(() => {})
      return
    } catch {
      activeFileHandle = null
    }
  }
  await saveProjectAs()
}

export async function openProjectFile(file: File): Promise<boolean> {
  const text = await file.text()
  const parsed: unknown = JSON.parse(text)
  if (!isValidProjectData(parsed)) {
    throw new Error('Invalid .spritestudio project file.')
  }
  const imported: ProjectFileData = {
    ...parsed,
    id: `proj_${Date.now().toString(36)}`,
    name: parsed.name || file.name.replace(/\.spritestudio$/i, '') || 'Imported Project',
  }
  await deserializeProject(imported)
  activeFileHandle = null
  await saveCurrentProjectToLibrary().catch(() => {})
  return true
}
