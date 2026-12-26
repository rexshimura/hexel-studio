import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type {
  HighlighterTip,
  PaperStyle,
  PenType,
  StudioMode,
  WigglePenStyle,
  WiggleStroke,
} from '@/types'

export interface CollabRoomMeta {
  id: string
  ownerUid: string
  name: string
  studioMode: StudioMode
  paperStyle: PaperStyle
  width: number
  height: number
  fps: number
  active: boolean
  createdAt: number
  updatedAt: number
}

export interface CollabPresence {
  uid: string
  name: string
  photoURL: string
  color: string
  x: number
  y: number
  activeFrameIndex: number
  tool: string
  isDrawing: boolean
  updatedAt: number
}

export interface CollabRasterPayload {
  tool: 'pencil' | 'eraser'
  brushMode: 'pixel' | 'smooth'
  penType: PenType
  eraserMode: 'solid' | 'soft'
  highlighterTip: HighlighterTip
  color: string
  size: number
  opacity: number
  points: Array<{ x: number; y: number }>
}

export interface CollabWigglePayload {
  id: string
  style?: WigglePenStyle
  tip?: HighlighterTip
  color: string
  size: number
  opacity: number
  points: Array<{ x: number; y: number }>
  over?: boolean
}

export type CollabActionPayload =
  | { type: 'add-frame' }
  | { type: 'duplicate-frame'; frameIndex: number }
  | { type: 'delete-frame'; frameIndex: number }
  | { type: 'add-layer'; frameIndex: number; name?: string }
  | { type: 'duplicate-layer'; frameIndex: number; layerIndex: number }
  | { type: 'delete-layer'; frameIndex: number; layerIndex: number }
  | { type: 'clear-layer'; frameIndex: number; layerIndex: number }
  | { type: 'wiggle-replace-layer'; frameIndex: number; layerIndex: number; strokes: CollabWigglePayload[] }
  | { type: 'set-layer-png'; frameIndex: number; layerIndex: number; dataUrl: string }
  | { type: 'set-layer-over-png'; frameIndex: number; layerIndex: number; dataUrl: string }

export interface CollabStrokeEvent {
  id: string
  senderUid: string
  frameIndex: number
  layerIndex: number
  kind: 'wiggle' | 'raster' | 'action'
  payloadJson: string
  createdAt: number
}

let applyingRemoteDepth = 0
export function isApplyingRemoteCollab(): boolean {
  return applyingRemoteDepth > 0
}
export function runAsRemoteCollab(fn: () => void): void {
  applyingRemoteDepth += 1
  try {
    fn()
  } finally {
    applyingRemoteDepth = Math.max(0, applyingRemoteDepth - 1)
  }
}

const CURSOR_COLORS = [
  '#38bdf8',
  '#f472b6',
  '#4ade80',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#fb923c',
]

export function getCollaboratorColor(uid: string): string {
  let hash = 0
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length]
}

export function generateCollabRoomId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  let out = ''
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export function getCollabRoomIdFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('collab')?.trim()
    return id ? id : null
  } catch {
    return null
  }
}

export function getJoinedCollabRoomIds(myUid: string): string[] {
  if (!myUid) return []
  try {
    const raw = window.localStorage.getItem(`hexel:joined-collab-rooms:${myUid}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function recordJoinedCollabRoom(myUid: string, roomId: string): void {
  if (!myUid || !roomId) return
  try {
    const existing = getJoinedCollabRoomIds(myUid).filter((id) => id !== roomId)
    const next = [roomId, ...existing].slice(0, 20)
    window.localStorage.setItem(`hexel:joined-collab-rooms:${myUid}`, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
}

export function removeJoinedCollabRoom(myUid: string, roomId: string): void {
  if (!myUid || !roomId) return
  try {
    const next = getJoinedCollabRoomIds(myUid).filter((id) => id !== roomId)
    window.localStorage.setItem(`hexel:joined-collab-rooms:${myUid}`, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
}

export function buildCollabShareUrl(projectId: string, roomId: string): string {
  return `${window.location.origin}/editor/${encodeURIComponent(projectId)}?collab=${encodeURIComponent(roomId)}`
}

export async function createCollabRoom(params: {
  roomId?: string
  ownerUid: string
  name: string
  studioMode: StudioMode
  paperStyle: PaperStyle
  width: number
  height: number
  fps: number
}): Promise<CollabRoomMeta> {
  if (!db) throw new Error('Firestore is not initialized')
  const roomId = params.roomId || generateCollabRoomId()
  const now = Date.now()
  const data = {
    ownerUid: params.ownerUid,
    name: (params.name.trim() || 'Untitled').slice(0, 120),
    studioMode: params.studioMode,
    paperStyle: params.paperStyle,
    width: Math.max(8, Math.min(1280, Math.round(params.width))),
    height: Math.max(8, Math.min(1280, Math.round(params.height))),
    fps: Math.max(1, Math.min(30, Math.round(params.fps))),
    active: true,
    createdAt: now,
    updatedAt: now,
  }
  await setDoc(doc(db, 'collabRooms', roomId), data)
  return { id: roomId, ...data }
}

export async function getCollabRoom(roomId: string): Promise<CollabRoomMeta | null> {
  if (!db || !roomId) return null
  const snap = await getDoc(doc(db, 'collabRooms', roomId))
  if (!snap.exists()) return null
  return { id: snap.id, ...(snap.data() as Omit<CollabRoomMeta, 'id'>) }
}

export async function listActiveSharedCollabRooms(myUid: string): Promise<CollabRoomMeta[]> {
  if (!db || !myUid) return []
  try {
    const q = query(collection(db, 'collabRooms'), where('active', '==', true))
    const snap = await getDocs(q)
    const list: CollabRoomMeta[] = []
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Omit<CollabRoomMeta, 'id'>
      if (!data || !data.active || data.ownerUid === myUid) return
      list.push({ id: docSnap.id, ...data })
    })
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  } catch {
    return []
  }
}

export async function getCollabRoomPreviewDataUrl(roomId: string): Promise<string | null> {
  if (!db || !roomId) return null
  try {
    const q = query(
      collection(db, 'collabRooms', roomId, 'strokes'),
      orderBy('createdAt', 'asc'),
      limit(25)
    )
    const snap = await getDocs(q)
    let fallback: string | null = null
    for (const docSnap of snap.docs) {
      const ev = docSnap.data() as Omit<CollabStrokeEvent, 'id'>
      if (ev.kind !== 'action' || !ev.payloadJson) continue
      const action = parseActionPayload(ev.payloadJson)
      if (!action) continue
      if (
        (action.type === 'set-layer-png' || action.type === 'set-layer-over-png') &&
        typeof action.dataUrl === 'string' &&
        action.dataUrl.startsWith('data:image/png;base64,')
      ) {
        if (ev.frameIndex === 0 && action.type === 'set-layer-png') {
          return action.dataUrl
        }
        if (!fallback) fallback = action.dataUrl
      }
    }
    return fallback
  } catch {
    return null
  }
}

export async function getCollabRoomActiveUserCount(roomId: string): Promise<number> {
  if (!db || !roomId) return 1
  try {
    const snap = await getDocs(collection(db, 'collabRooms', roomId, 'presence'))
    const now = Date.now()
    let count = 0
    snap.forEach((docSnap) => {
      const p = docSnap.data() as { updatedAt?: number }
      if (now - (p.updatedAt || 0) <= 30_000) count += 1
    })
    return Math.max(1, count)
  } catch {
    return 1
  }
}

export async function setCollabRoomActive(roomId: string, active: boolean): Promise<void> {
  if (!db || !roomId) return
  await updateDoc(doc(db, 'collabRooms', roomId), {
    active,
    updatedAt: Date.now(),
  })
}

export function subscribeCollabRoom(
  roomId: string,
  onUpdate: (room: CollabRoomMeta | null) => void
): Unsubscribe | null {
  if (!db || !roomId) return null
  return onSnapshot(
    doc(db, 'collabRooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null)
        return
      }
      onUpdate({ id: snap.id, ...(snap.data() as Omit<CollabRoomMeta, 'id'>) })
    },
    () => onUpdate(null)
  )
}

export function subscribeCollabPresence(
  roomId: string,
  myUid: string,
  onUpdate: (others: CollabPresence[]) => void
): Unsubscribe | null {
  if (!db || !roomId) return null
  return onSnapshot(
    collection(db, 'collabRooms', roomId, 'presence'),
    (snap) => {
      const now = Date.now()
      const list: CollabPresence[] = []
      snap.forEach((docSnap) => {
        const p = docSnap.data() as CollabPresence
        if (!p || !p.uid || p.uid === myUid) return
        // Hide cursors inactive for more than 20 seconds
        if (now - (p.updatedAt || 0) > 20_000) return
        list.push(p)
      })
      onUpdate(list)
    },
    () => onUpdate([])
  )
}

let lastPresenceWrite = 0
export function publishCollabPresence(
  roomId: string,
  presence: Omit<CollabPresence, 'updatedAt' | 'color'>,
  force = false
): void {
  if (!db || !roomId || !presence.uid) return
  const now = Date.now()
  if (!force && now - lastPresenceWrite < 90) return
  lastPresenceWrite = now
  void setDoc(doc(db, 'collabRooms', roomId, 'presence', presence.uid), {
    uid: presence.uid,
    name: (presence.name || 'Artist').slice(0, 80),
    photoURL: (presence.photoURL || '').slice(0, 1000),
    color: getCollaboratorColor(presence.uid),
    x: Number.isFinite(presence.x) ? Math.round(presence.x * 10) / 10 : 0,
    y: Number.isFinite(presence.y) ? Math.round(presence.y * 10) / 10 : 0,
    activeFrameIndex: Math.max(0, Math.round(presence.activeFrameIndex)),
    tool: (presence.tool || 'pencil').slice(0, 32),
    isDrawing: Boolean(presence.isDrawing),
    updatedAt: now,
  }).catch(() => {})
}

export function leaveCollabPresence(roomId: string, uid: string): void {
  if (!db || !roomId || !uid) return
  void deleteDoc(doc(db, 'collabRooms', roomId, 'presence', uid)).catch(() => {})
}

export function publishCollabStroke(
  roomId: string,
  params: {
    senderUid: string
    frameIndex: number
    layerIndex: number
    kind: 'wiggle' | 'raster' | 'action'
    payload: CollabWigglePayload | CollabRasterPayload | CollabActionPayload
    createdAt?: number
  }
): void {
  if (!db || !roomId || !params.senderUid) return
  const payloadJson = JSON.stringify(params.payload)
  if (payloadJson.length > 60_000) return
  const ts = params.createdAt ?? Date.now()
  const strokeId = `${ts.toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  void setDoc(doc(db, 'collabRooms', roomId, 'strokes', strokeId), {
    senderUid: params.senderUid,
    frameIndex: Math.max(0, Math.min(499, params.frameIndex)),
    layerIndex: Math.max(0, Math.min(99, params.layerIndex)),
    kind: params.kind,
    payloadJson,
    createdAt: ts,
  }).catch(() => {})
}

export async function publishCollabStrokeAsync(
  roomId: string,
  params: {
    senderUid: string
    frameIndex: number
    layerIndex: number
    kind: 'wiggle' | 'raster' | 'action'
    payload: CollabWigglePayload | CollabRasterPayload | CollabActionPayload
    createdAt?: number
  }
): Promise<void> {
  if (!db || !roomId || !params.senderUid) return
  const payloadJson = JSON.stringify(params.payload)
  if (payloadJson.length > 60_000) return
  const ts = params.createdAt ?? Date.now()
  const strokeId = `${ts.toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  await setDoc(doc(db, 'collabRooms', roomId, 'strokes', strokeId), {
    senderUid: params.senderUid,
    frameIndex: Math.max(0, Math.min(499, params.frameIndex)),
    layerIndex: Math.max(0, Math.min(99, params.layerIndex)),
    kind: params.kind,
    payloadJson,
    createdAt: ts,
  }).catch(() => {})
}

export function subscribeCollabStrokes(
  roomId: string,
  onStroke: (event: CollabStrokeEvent) => void
): Unsubscribe | null {
  if (!db || !roomId) return null
  const q = query(collection(db, 'collabRooms', roomId, 'strokes'), orderBy('createdAt', 'asc'))
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return
        const d = change.doc.data() as Omit<CollabStrokeEvent, 'id'>
        onStroke({ id: change.doc.id, ...d })
      })
    },
    () => {}
  )
}

export function parseWigglePayload(json: string): CollabWigglePayload | null {
  try {
    const p = JSON.parse(json) as CollabWigglePayload
    if (!p || !Array.isArray(p.points) || p.points.length === 0) return null
    return p
  } catch {
    return null
  }
}

export function parseRasterPayload(json: string): CollabRasterPayload | null {
  try {
    const p = JSON.parse(json) as CollabRasterPayload
    if (!p || !Array.isArray(p.points) || p.points.length === 0) return null
    return p
  } catch {
    return null
  }
}

export function parseActionPayload(json: string): CollabActionPayload | null {
  try {
    const p = JSON.parse(json) as CollabActionPayload
    if (!p || typeof p.type !== 'string') return null
    return p
  } catch {
    return null
  }
}

export function wigglePayloadToStroke(
  payload: CollabWigglePayload,
  frameId: string,
  layerId: string
): WiggleStroke {
  return {
    id: payload.id,
    frameId,
    layerId,
    style: payload.style,
    tip: payload.tip,
    color: payload.color,
    size: payload.size,
    opacity: payload.opacity,
    points: payload.points,
    ...(payload.over ? { over: true } : {}),
  }
}
