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
import {
  AVATAR_BORDERS,
  sanitizeBorderPrices,
  sanitizeBorderTransforms,
  sanitizeCustomBorders,
  sanitizeHiddenBorderIds,
  sanitizeItemMeta,
  writeCachedBorderConfig,
  type AvatarBorderDef,
  type BorderConfigData,
  type BorderTransformsMap,
  type ItemStoreMeta,
} from '@/utils/profileCosmetics'

export interface PublicProfile {
  uid: string
  name: string
  photoURL: string
  bio: string
  badges: string[]
  border: string
  banner: string
  bannerColor: string
  background: string
  updatedAt: number
  lastSeenAt?: number
  drawStreak?: number
  lastDrawDay?: string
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
  | 'gift'

export type GiftKind = 'tokens' | 'border' | 'banner' | 'background'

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
  giftKind?: GiftKind
  giftItemId?: string
  giftItemKey?: string
  giftAmount?: number
  giftName?: string
  giftClaimed?: boolean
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

export async function getBorderConfig(): Promise<BorderConfigData> {
  if (!db) {
    return { transforms: {}, customBorders: [], hiddenBorderIds: [], borderPrices: {}, itemMeta: {} }
  }
  const snap = await getDoc(doc(db, 'config', 'borders')).catch(() => null)
  if (!snap || !snap.exists()) {
    return { transforms: {}, customBorders: [], hiddenBorderIds: [], borderPrices: {}, itemMeta: {} }
  }
  const data = snap.data() as {
    transforms?: unknown
    customBorders?: unknown
    hiddenBorderIds?: unknown
    borderPrices?: unknown
    itemMeta?: unknown
  }
  const customBorders = sanitizeCustomBorders(data.customBorders)
  const transforms = sanitizeBorderTransforms(data.transforms, [
    ...AVATAR_BORDERS,
    ...customBorders,
  ])
  const hiddenBorderIds = sanitizeHiddenBorderIds(data.hiddenBorderIds)
  const borderPrices = sanitizeBorderPrices(data.borderPrices)
  const itemMeta = sanitizeItemMeta(data.itemMeta)
  const clean = { transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta }
  writeCachedBorderConfig(clean)
  return clean
}

export async function saveBorderConfig(cfg: BorderConfigData): Promise<BorderConfigData> {
  const customBorders = sanitizeCustomBorders(cfg.customBorders)
  const transforms = sanitizeBorderTransforms(cfg.transforms, [
    ...AVATAR_BORDERS,
    ...customBorders,
  ])
  const hiddenBorderIds = sanitizeHiddenBorderIds(cfg.hiddenBorderIds)
  const borderPrices = sanitizeBorderPrices(cfg.borderPrices)
  const itemMeta = sanitizeItemMeta(cfg.itemMeta)
  const clean = { transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta }
  writeCachedBorderConfig(clean)
  if (!db) return clean
  await setDoc(doc(db, 'config', 'borders'), {
    transforms,
    customBorders,
    hiddenBorderIds,
    borderPrices,
    itemMeta,
    updatedAt: Date.now(),
  })
  return clean
}

export interface UserWallet {
  hexTokens: number
  ownedItems: string[]
}

export function subscribeUserWallet(
  uid: string,
  onChange: (wallet: UserWallet) => void
): Unsubscribe {
  if (!db || !uid) return () => {}
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange({ hexTokens: 0, ownedItems: [] })
        return
      }
      const d = snap.data() as { hexTokens?: unknown; ownedItems?: unknown }
      onChange({
        hexTokens: typeof d.hexTokens === 'number' && Number.isFinite(d.hexTokens) ? Math.max(0, Math.floor(d.hexTokens)) : 0,
        ownedItems: Array.isArray(d.ownedItems)
          ? d.ownedItems.filter((x): x is string => typeof x === 'string')
          : [],
      })
    },
    () => {
      onChange({ hexTokens: 0, ownedItems: [] })
    }
  )
}

export async function purchaseCosmeticItems(params: {
  uid: string
  cost: number
  itemKeys: string[]
}): Promise<UserWallet> {
  if (!db || !params.uid) throw new Error('Not signed in')
  const ref = doc(db, 'users', params.uid)
  const snap = await getDoc(ref)
  const d = (snap.exists() ? snap.data() : {}) as { hexTokens?: unknown; ownedItems?: unknown }
  const currentTokens =
    typeof d.hexTokens === 'number' && Number.isFinite(d.hexTokens)
      ? Math.max(0, Math.floor(d.hexTokens))
      : 0
  const currentOwned = Array.isArray(d.ownedItems)
    ? d.ownedItems.filter((x): x is string => typeof x === 'string')
    : []
  if (params.cost > currentTokens) {
    throw new Error('Not enough Hex Tokens.')
  }
  const nextOwned = Array.from(new Set([...currentOwned, ...params.itemKeys])).slice(0, 200)
  const nextTokens = Math.max(0, currentTokens - Math.max(0, Math.round(params.cost)))
  await updateDoc(ref, {
    hexTokens: nextTokens,
    ownedItems: nextOwned,
  })
  return { hexTokens: nextTokens, ownedItems: nextOwned }
}

export async function getBorderTransforms(): Promise<BorderTransformsMap> {
  return (await getBorderConfig()).transforms
}

export async function saveBorderTransforms(
  transforms: BorderTransformsMap,
  customBorders: AvatarBorderDef[] = [],
  hiddenBorderIds: string[] = [],
  borderPrices: Record<string, number> = {},
  itemMeta: Record<string, ItemStoreMeta> = {}
): Promise<BorderTransformsMap> {
  return (
    await saveBorderConfig({ transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta })
  ).transforms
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

export async function updatePublicProfileCosmetics(params: {
  uid: string
  name: string
  photoURL?: string | null
  border: string
  banner: string
  bannerColor: string
  background: string
}): Promise<void> {
  if (!db || !params.uid) return
  await setDoc(
    doc(db, 'publicProfiles', params.uid),
    {
      uid: params.uid,
      name: (params.name.trim() || 'Creator').slice(0, 120),
      photoURL: (params.photoURL || '').slice(0, 1000),
      border: params.border.slice(0, 64),
      banner: params.banner.slice(0, 64),
      bannerColor: params.bannerColor.slice(0, 16),
      background: params.background.slice(0, 64),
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
    border: typeof d.border === 'string' ? d.border : '',
    banner: typeof d.banner === 'string' ? d.banner : '',
    bannerColor: typeof d.bannerColor === 'string' ? d.bannerColor : '',
    background: typeof d.background === 'string' ? d.background : '',
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
    ...(typeof d.lastSeenAt === 'number' ? { lastSeenAt: d.lastSeenAt } : {}),
    ...(typeof d.drawStreak === 'number' ? { drawStreak: d.drawStreak } : {}),
    ...(typeof d.lastDrawDay === 'string' ? { lastDrawDay: d.lastDrawDay } : {}),
  }
}

export async function touchPublicPresence(uid: string): Promise<void> {
  if (!db || !uid) return
  const now = Date.now()
  await updateDoc(doc(db, 'publicProfiles', uid), {
    lastSeenAt: now,
    updatedAt: now,
  }).catch(() => {})
}

export function subscribeToPublicProfile(
  uid: string,
  onUpdate: (profile: PublicProfile | null) => void
): Unsubscribe | null {
  if (!db || !uid) return null
  return onSnapshot(
    doc(db, 'publicProfiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null)
        return
      }
      const d = snap.data() as Partial<PublicProfile>
      onUpdate({
        uid: d.uid || uid,
        name: d.name || 'Creator',
        photoURL: d.photoURL || '',
        bio: typeof d.bio === 'string' ? d.bio : '',
        badges: Array.isArray(d.badges) ? d.badges.filter((b): b is string => typeof b === 'string') : [],
        border: typeof d.border === 'string' ? d.border : '',
        banner: typeof d.banner === 'string' ? d.banner : '',
        bannerColor: typeof d.bannerColor === 'string' ? d.bannerColor : '',
        background: typeof d.background === 'string' ? d.background : '',
        updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
        ...(typeof d.lastSeenAt === 'number' ? { lastSeenAt: d.lastSeenAt } : {}),
        ...(typeof d.drawStreak === 'number' ? { drawStreak: d.drawStreak } : {}),
        ...(typeof d.lastDrawDay === 'string' ? { lastDrawDay: d.lastDrawDay } : {}),
      })
    },
    () => {}
  )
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

function mapNotificationDoc(id: string, d: Partial<AppNotification>): AppNotification {
  return {
    id,
    type: d.type || 'post_like',
    actorUid: d.actorUid || '',
    actorName: d.actorName || 'Someone',
    actorPhotoURL: d.actorPhotoURL || '',
    postId: d.postId || '',
    postTitle: d.postTitle || 'Untitled',
    commentPreview: d.commentPreview || '',
    read: Boolean(d.read),
    createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    ...(d.type === 'gift'
      ? {
          giftKind: d.giftKind,
          giftItemId: d.giftItemId || '',
          giftItemKey: d.giftItemKey || '',
          giftAmount: typeof d.giftAmount === 'number' ? d.giftAmount : 0,
          giftName: d.giftName || '',
          giftClaimed: Boolean(d.giftClaimed),
        }
      : {}),
  }
}

export async function sendGiftNotification(params: {
  recipientUid: string
  giftKind: GiftKind
  giftName: string
  giftItemId?: string
  giftItemKey?: string
  giftAmount?: number
  message?: string
}): Promise<void> {
  if (!db || !params.recipientUid) throw new Error('Missing recipient')
  const payload: Record<string, unknown> = {
    type: 'gift',
    actorUid: 'system',
    actorName: 'Hexel',
    actorPhotoURL: '',
    commentPreview: (params.message || '').trim().slice(0, 160),
    read: false,
    createdAt: Date.now(),
    giftKind: params.giftKind,
    giftName: params.giftName.trim().slice(0, 120),
    giftClaimed: false,
  }
  if (params.giftKind === 'tokens') {
    const amount = Math.max(1, Math.min(1000000, Math.round(params.giftAmount ?? 0)))
    payload.giftAmount = amount
    payload.giftItemId = ''
    payload.giftItemKey = ''
  } else {
    payload.giftAmount = 0
    payload.giftItemId = (params.giftItemId || '').slice(0, 64)
    payload.giftItemKey = (params.giftItemKey || '').slice(0, 80)
  }
  await addDoc(collection(db, 'users', params.recipientUid, 'notifications'), payload)
}

export async function claimGiftNotification(notif: AppNotification): Promise<{
  alreadyOwned?: boolean
  hexTokens?: number
  ownedItems?: string[]
}> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser || notif.type !== 'gift' || notif.giftClaimed) {
    return {}
  }
  const notifRef = doc(db, 'users', fbUser.uid, 'notifications', notif.id)
  const userRef = doc(db, 'users', fbUser.uid)
  const userSnap = await getDoc(userRef)
  if (!userSnap.exists()) {
    throw new Error('Account profile not ready yet. Please refresh and try again.')
  }
  const d = userSnap.data() as { hexTokens?: unknown; ownedItems?: unknown }
  const currentTokens =
    typeof d.hexTokens === 'number' && Number.isFinite(d.hexTokens)
      ? Math.max(0, Math.floor(d.hexTokens))
      : 0
  const currentOwned = Array.isArray(d.ownedItems)
    ? d.ownedItems.filter((x): x is string => typeof x === 'string')
    : []

  const batch = writeBatch(db)
  batch.update(notifRef, { giftClaimed: true, read: true })

  if (notif.giftKind === 'tokens') {
    const grant = Math.max(0, Math.min(1000000, Math.round(notif.giftAmount ?? 0)))
    const nextTokens = Math.min(10000000, currentTokens + grant)
    batch.update(userRef, {
      hexTokens: nextTokens,
      lastClaimedGiftId: notif.id,
    })
    await batch.commit()
    return { hexTokens: nextTokens, ownedItems: currentOwned }
  }

  const key = (notif.giftItemKey || '').trim()
  const alreadyOwned = Boolean(key && currentOwned.includes(key))
  const nextOwned = alreadyOwned || !key ? currentOwned : [...currentOwned, key].slice(0, 200)
  batch.update(userRef, {
    ownedItems: nextOwned,
    lastClaimedGiftId: notif.id,
  })
  await batch.commit()
  return { alreadyOwned, hexTokens: currentTokens, ownedItems: nextOwned }
}

export async function listMyNotifications(): Promise<AppNotification[]> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return []
  const q = query(
    collection(db, 'users', fbUser.uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(40)
  )
  const snap = await getDocs(q)
  const list: AppNotification[] = []
  snap.forEach((docSnap) => {
    list.push(mapNotificationDoc(docSnap.id, docSnap.data() as Partial<AppNotification>))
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
      const mapDoc = (docSnap: (typeof snap.docs)[number]): AppNotification =>
        mapNotificationDoc(docSnap.id, docSnap.data() as Partial<AppNotification>)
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
