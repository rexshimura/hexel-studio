import {
  addDoc,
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
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'

export interface PublicProfile {
  uid: string
  name: string
  photoURL: string
  bio: string
  badges: string[]
  updatedAt: number
}

export interface FollowEntry {
  uid: string
  name: string
  photoURL: string
  createdAt: number
}

export type NotificationType =
  | 'post_like'
  | 'post_comment'
  | 'comment_reply'
  | 'comment_like'
  | 'follow'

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

export async function getAlphaEventActive(): Promise<boolean> {
  if (!db) return true
  const snap = await getDoc(doc(db, 'config', 'events')).catch(() => null)
  if (!snap || !snap.exists()) return true
  const d = snap.data() as { alphaBadgeEventActive?: boolean }
  return d.alphaBadgeEventActive !== false
}

export async function setAlphaEventActive(active: boolean): Promise<void> {
  if (!db) return
  await setDoc(doc(db, 'config', 'events'), {
    alphaBadgeEventActive: active,
    updatedAt: Date.now(),
  })
}

export async function upsertPublicProfile(params: {
  uid: string
  name: string
  photoURL?: string | null
  bio?: string
}): Promise<void> {
  if (!db || !params.uid) return
  const ref = doc(db, 'publicProfiles', params.uid)
  const payload: Record<string, unknown> = {
    uid: params.uid,
    name: (params.name.trim() || 'Creator').slice(0, 120),
    photoURL: (params.photoURL || '').slice(0, 1000),
    updatedAt: Date.now(),
  }
  if (typeof params.bio === 'string') {
    payload.bio = params.bio.trim().slice(0, 160)
  }

  // Automatically award "alpha" badge if the Alpha event is active and user doesn't have it yet
  const existing = await getDoc(ref).catch(() => null)
  const currentBadges: string[] =
    existing && existing.exists() && Array.isArray((existing.data() as { badges?: unknown }).badges)
      ? ((existing.data() as { badges: string[] }).badges)
      : []

  const nextBadges = [...currentBadges]
  let badgesChanged = false

  if (!nextBadges.includes('alpha')) {
    const active = await getAlphaEventActive()
    if (active) {
      nextBadges.push('alpha')
      badgesChanged = true
    }
  }

  // Automatically award "developer" badge to the verified developer account
  const isDevEmail = auth?.currentUser?.email?.toLowerCase() === 'mortpauljpm03@gmail.com'
  if (isDevEmail && !nextBadges.includes('developer')) {
    nextBadges.push('developer')
    badgesChanged = true
  }

  if (badgesChanged) {
    payload.badges = nextBadges
  }

  await setDoc(ref, payload, { merge: true }).catch(() => {})
}

export async function updatePublicProfileBio(params: {
  uid: string
  name: string
  photoURL?: string | null
  bio: string
}): Promise<void> {
  if (!db || !params.uid) return
  await setDoc(
    doc(db, 'publicProfiles', params.uid),
    {
      uid: params.uid,
      name: (params.name.trim() || 'Creator').slice(0, 120),
      photoURL: (params.photoURL || '').slice(0, 1000),
      bio: params.bio.trim().slice(0, 160),
      updatedAt: Date.now(),
    },
    { merge: true }
  )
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
    bio: typeof d.bio === 'string' ? d.bio : '',
    badges: Array.isArray(d.badges) ? d.badges.filter((b): b is string => typeof b === 'string') : [],
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
  }
}

export async function getPublicProfilesMap(
  uids: string[]
): Promise<Record<string, PublicProfile>> {
  const unique = Array.from(new Set(uids.filter(Boolean)))
  if (!db || unique.length === 0) return {}
  const results = await Promise.all(unique.map((uid) => getPublicProfile(uid)))
  const map: Record<string, PublicProfile> = {}
  for (const p of results) {
    if (p) map[p.uid] = p
  }
  return map
}

export async function listFollowers(uid: string): Promise<FollowEntry[]> {
  if (!db || !uid) return []
  const snap = await getDocs(
    query(collection(db, 'publicProfiles', uid, 'followers'), orderBy('createdAt', 'desc'), limit(200))
  ).catch(() => null)
  if (!snap) return []
  const out: FollowEntry[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<FollowEntry>
    out.push({
      uid: d.uid || docSnap.id,
      name: d.name || 'Creator',
      photoURL: d.photoURL || '',
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return out
}

export async function listFollowing(uid: string): Promise<FollowEntry[]> {
  if (!db || !uid) return []
  const snap = await getDocs(
    query(collection(db, 'publicProfiles', uid, 'following'), orderBy('createdAt', 'desc'), limit(200))
  ).catch(() => null)
  if (!snap) return []
  const out: FollowEntry[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<FollowEntry>
    out.push({
      uid: d.uid || docSnap.id,
      name: d.name || 'Creator',
      photoURL: d.photoURL || '',
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return out
}

export async function followUser(target: {
  uid: string
  name: string
  photoURL?: string
}): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser || !target.uid || fbUser.uid === target.uid) return
  const now = Date.now()
  const batch = writeBatch(db)
  batch.set(doc(db, 'publicProfiles', target.uid, 'followers', fbUser.uid), {
    uid: fbUser.uid,
    name: (fbUser.displayName || fbUser.email || 'Creator').slice(0, 120),
    photoURL: (fbUser.photoURL || '').slice(0, 1000),
    createdAt: now,
  })
  batch.set(doc(db, 'publicProfiles', fbUser.uid, 'following', target.uid), {
    uid: target.uid,
    name: (target.name.trim() || 'Creator').slice(0, 120),
    photoURL: (target.photoURL || '').slice(0, 1000),
    createdAt: now,
  })
  await batch.commit()

  void createNotification({
    recipientUid: target.uid,
    type: 'follow',
  })
}

export async function unfollowUser(targetUid: string): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser || !targetUid || fbUser.uid === targetUid) return
  const batch = writeBatch(db)
  batch.delete(doc(db, 'publicProfiles', targetUid, 'followers', fbUser.uid))
  batch.delete(doc(db, 'publicProfiles', fbUser.uid, 'following', targetUid))
  await batch.commit()
}

export async function createNotification(params: {
  recipientUid: string
  type: NotificationType
  postId?: string
  postTitle?: string
  commentPreview?: string
}): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser || !params.recipientUid) return
  if (fbUser.uid === params.recipientUid) return

  const payload: Record<string, unknown> = {
    type: params.type,
    actorUid: fbUser.uid,
    actorName: (fbUser.displayName || fbUser.email || 'Someone').slice(0, 120),
    actorPhotoURL: (fbUser.photoURL || '').slice(0, 1000),
    commentPreview: (params.commentPreview || '').trim().slice(0, 160),
    read: false,
    createdAt: Date.now(),
  }
  if (params.postId) payload.postId = params.postId.slice(0, 128)
  if (params.postTitle) payload.postTitle = params.postTitle.slice(0, 120)

  await addDoc(collection(db, 'users', params.recipientUid, 'notifications'), payload).catch(
    () => {}
  )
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

export function subscribeToMyNotifications(
  uid: string,
  onUpdate: (items: AppNotification[], newlyAdded: AppNotification[]) => void
): Unsubscribe | null {
  if (!db || !uid) return null
  let initialized = false
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(30)
  )
  return onSnapshot(
    q,
    (snap) => {
      const list: AppNotification[] = []
      const added: AppNotification[] = []
      const mapDoc = (docSnap: (typeof snap.docs)[number]): AppNotification => {
        const d = docSnap.data() as Partial<AppNotification>
        return {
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
        }
      }
      snap.forEach((docSnap) => list.push(mapDoc(docSnap)))
      if (initialized) {
        snap.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const item = mapDoc(change.doc)
            if (!item.read) added.push(item)
          }
        })
      }
      initialized = true
      onUpdate(list, added)
    },
    () => {
      // Rules may not be published yet
    }
  )
}
