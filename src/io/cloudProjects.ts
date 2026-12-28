import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import type { ProjectFileData } from '@/io/projectPersistence'
import type { ProjectSummary } from '@/types'

function getCurrentUid(): string | null {
  return auth?.currentUser?.uid ?? null
}

function userProjectsCol(uid: string) {
  if (!db) throw new Error('Firestore is not initialized')
  return collection(db, 'users', uid, 'projects')
}

function userProjectDoc(uid: string, projectId: string) {
  if (!db) throw new Error('Firestore is not initialized')
  return doc(db, 'users', uid, 'projects', projectId)
}

export function isCloudSyncActive(): boolean {
  return Boolean(db && getCurrentUid())
}

export async function getProjectCloudUpdatedAt(projectId: string): Promise<number | null> {
  const uid = getCurrentUid()
  if (!uid || !db || !projectId) return null
  const snap = await getDoc(userProjectDoc(uid, projectId))
  if (!snap.exists()) return null
  const raw = snap.data() as { updatedAt?: unknown }
  return typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : null
}

export async function saveProjectToCloud(data: ProjectFileData): Promise<number> {
  const uid = getCurrentUid()
  if (!uid || !db || !data.id) return data.updatedAt
  const savedAt = Date.now()
  const payload: Record<string, unknown> = {
    format: 'sprite-studio',
    version: 1,
    id: data.id,
    name: (data.name?.trim() || 'Untitled').slice(0, 120),
    studioMode:
      data.studioMode === 'drawing'
        ? 'drawing'
        : data.studioMode === 'vector'
          ? 'vector'
          : 'pixel',
    paperStyle: data.paperStyle || 'warm',
    width: Math.max(8, Math.min(1280, Math.round(data.width))),
    height: Math.max(8, Math.min(1280, Math.round(data.height))),
    fps: Math.max(1, Math.min(30, Math.round(data.fps))),
    palette: data.palette,
    activeFrameId: data.activeFrameId,
    activeLayerId: data.activeLayerId,
    frames: data.frames,
    layerPngs: data.layerPngs,
    thumbnail: data.thumbnail || '',
    updatedAt: savedAt,
  }
  if (Array.isArray(data.vectorShapes) && data.vectorShapes.length > 0) {
    payload.vectorShapes = data.vectorShapes.slice(0, 5000)
  }
  if (Array.isArray(data.wiggleStrokes) && data.wiggleStrokes.length > 0) {
    const json = JSON.stringify(data.wiggleStrokes)
    if (json.length <= 700_000) {
      payload.wiggleStrokesJson = json
    } else {
      throw new Error('Squiggly strokes are too large to sync to the cloud. Save a local backup (.spritestudio).')
    }
  }
  await setDoc(userProjectDoc(uid, data.id), payload)
  return savedAt
}

export async function listProjectsFromCloud(): Promise<ProjectSummary[]> {
  const uid = getCurrentUid()
  if (!uid || !db) return []
  const snap = await getDocs(userProjectsCol(uid))
  const list: ProjectSummary[] = []
  snap.forEach((docSnap) => {
    const p = docSnap.data() as ProjectFileData
    if (!p || !Array.isArray(p.frames)) return
    list.push({
      id: p.id || docSnap.id,
      name:
        p.name ||
        (p.studioMode === 'drawing'
          ? 'Untitled Drawing'
          : p.studioMode === 'vector'
            ? 'Untitled Vector'
            : 'Untitled Sprite'),
      studioMode:
        p.studioMode === 'drawing'
          ? 'drawing'
          : p.studioMode === 'vector'
            ? 'vector'
            : 'pixel',
      paperStyle: p.paperStyle || 'warm',
      width: p.width,
      height: p.height,
      frameCount: p.frames.length,
      thumbnail: p.thumbnail || '',
      updatedAt: p.updatedAt || 0,
    })
  })
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getProjectFromCloud(projectId: string): Promise<ProjectFileData | null> {
  const uid = getCurrentUid()
  if (!uid || !db) return null
  const snap = await getDoc(userProjectDoc(uid, projectId))
  if (!snap.exists()) return null
  const raw = snap.data() as ProjectFileData & { wiggleStrokesJson?: unknown }
  if (
    (!Array.isArray(raw.wiggleStrokes) || raw.wiggleStrokes.length === 0) &&
    typeof raw.wiggleStrokesJson === 'string' &&
    raw.wiggleStrokesJson.length > 0
  ) {
    try {
      const parsed = JSON.parse(raw.wiggleStrokesJson)
      if (Array.isArray(parsed)) {
        raw.wiggleStrokes = parsed
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return raw
}

export async function deleteProjectFromCloud(projectId: string): Promise<void> {
  const uid = getCurrentUid()
  if (!uid || !db) return
  await deleteDoc(userProjectDoc(uid, projectId))
}

export async function renameProjectInCloud(projectId: string, name: string): Promise<void> {
  const uid = getCurrentUid()
  if (!uid || !db) return
  await updateDoc(userProjectDoc(uid, projectId), {
    name: (name.trim() || 'Untitled').slice(0, 120),
    updatedAt: Date.now(),
  })
}
