import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'

export interface PublicProfile {
  uid: string
  name: string
  photoURL: string
  updatedAt: number
}

export type NotificationType =
  | 'post_like'
  | 'post_comment'
  | 'comment_reply'
  | 'comment_like'

export interface AppNotification {
  id: string
  type: NotificationType
  actorUid: string
  actorName: string
  actorPhotoURL: string
  postId: string
  postTitle: string
  commentPreview: string
  read: boolean
  createdAt: number
}

export async function upsertPublicProfile(params: {
  uid: string
  name: string
  photoURL?: string | null
}): Promise<void> {
  if (!db || !params.uid) return
  await setDoc(
    doc(db, 'publicProfiles', params.uid),
    {
      uid: params.uid,
      name: (params.name.trim() || 'Creator').slice(0, 120),
      photoURL: (params.photoURL || '').slice(0, 1000),
      updatedAt: Date.now(),
    },
    { merge: true }
  ).catch(() => {})
}

export async function getPublicProfile(uid: string): Promise<PublicProfile | null> {
  if (!db || !uid) return null
  const snap = await getDoc(doc(db, 'publicProfiles', uid)).catch(() => null)
  if (!snap || !snap.exists()) return null
  const d = snap.data() as Partial<PublicProfile>
  return {
    uid: d.uid || uid,
    name: d.name || 'Creator',
    photoURL: d.photoURL || '',
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
  }
}

export async function createNotification(params: {
  recipientUid: string
  type: NotificationType
  postId: string
  postTitle: string
  commentPreview?: string
}): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser || !params.recipientUid) return
  if (fbUser.uid === params.recipientUid) return

  await addDoc(collection(db, 'users', params.recipientUid, 'notifications'), {
    type: params.type,
    actorUid: fbUser.uid,
    actorName: (fbUser.displayName || fbUser.email || 'Someone').slice(0, 120),
    actorPhotoURL: (fbUser.photoURL || '').slice(0, 1000),
    postId: params.postId.slice(0, 128),
    postTitle: (params.postTitle || 'Untitled').slice(0, 120),
    commentPreview: (params.commentPreview || '').trim().slice(0, 160),
    read: false,
    createdAt: Date.now(),
  }).catch(() => {})
}

export async function listMyNotifications(): Promise<AppNotification[]> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return []
  const q = query(
    collection(db, 'users', fbUser.uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(30)
  )
  const snap = await getDocs(q)
  const list: AppNotification[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<AppNotification>
    list.push({
      id: docSnap.id,
      type: d.type || 'post_like',
      actorUid: d.actorUid || '',
      actorName: d.actorName || 'Someone',
      actorPhotoURL: d.actorPhotoURL || '',
      postId: d.postId || '',
      postTitle: d.postTitle || 'Untitled',
      commentPreview: d.commentPreview || '',
      read: Boolean(d.read),
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return list
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return
  await updateDoc(doc(db, 'users', fbUser.uid, 'notifications', notifId), {
    read: true,
  }).catch(() => {})
}

export async function markAllNotificationsRead(notifs: AppNotification[]): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return
  const unread = notifs.filter((n) => !n.read)
  if (unread.length === 0) return
  const batch = writeBatch(db)
  for (const n of unread) {
    batch.update(doc(db, 'users', fbUser.uid, 'notifications', n.id), { read: true })
  }
  await batch.commit().catch(() => {})
}

export async function deleteNotification(notifId: string): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return
  await deleteDoc(doc(db, 'users', fbUser.uid, 'notifications', notifId)).catch(() => {})
}
