import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'

export interface AdminUserRecord {
  uid: string
  name: string
  email: string
  photoURL?: string
  projectCount: number
  lastSeenAt: number
  createdAt: number
  hexTokens?: number
  ownedItems?: string[]
  loginStreak?: number
  lastDailyClaimDay?: string
}

export type FeedbackCategory = 'general' | 'bug' | 'feature'
export type FeedbackStatus = 'open' | 'resolved'

export interface FeedbackRecord {
  id: string
  uid: string
  userName: string
  userEmail: string
  category: FeedbackCategory
  message: string
  status: FeedbackStatus
  createdAt: number
}

export async function upsertUserProfile(params: {
  uid: string
  name: string
  email: string
  photoURL?: string | null
  projectCount?: number
}): Promise<void> {
  if (!db) return
  const ref = doc(db, 'users', params.uid)
  const now = Date.now()
  const existing = await getDoc(ref).catch(() => null)

  if (existing?.exists()) {
    const prev = existing.data() as Partial<AdminUserRecord>
    await updateDoc(ref, {
      name: (params.name.trim() || 'Creator').slice(0, 120),
      email: (params.email || '').slice(0, 200),
      photoURL: (params.photoURL || '').slice(0, 1000),
      projectCount:
        typeof params.projectCount === 'number'
          ? Math.max(0, Math.min(10000, Math.round(params.projectCount)))
          : typeof prev.projectCount === 'number'
            ? prev.projectCount
            : 0,
      lastSeenAt: now,
    }).catch(() => {})
    return
  }

  await setDoc(ref, {
    uid: params.uid,
    name: (params.name.trim() || 'Creator').slice(0, 120),
    email: (params.email || '').slice(0, 200),
    photoURL: (params.photoURL || '').slice(0, 1000),
    projectCount:
      typeof params.projectCount === 'number'
        ? Math.max(0, Math.min(10000, Math.round(params.projectCount)))
        : 0,
    lastSeenAt: now,
    createdAt: now,
  }).catch(() => {})
}

export async function syncUserProjectCount(projectCount: number): Promise<void> {
  const fbUser = auth?.currentUser
  if (!db || !fbUser) return
  await upsertUserProfile({
    uid: fbUser.uid,
    name: fbUser.displayName || fbUser.email || 'Creator',
    email: fbUser.email || '',
    photoURL: fbUser.photoURL,
    projectCount,
  })
}

export async function submitFeedback(params: {
  userName: string
  userEmail?: string
  category: FeedbackCategory
  message: string
}): Promise<void> {
  if (!db) {
    throw new Error('Feedback service is not configured.')
  }
  const trimmedMsg = params.message.trim()
  if (trimmedMsg.length < 5) {
    throw new Error('Please write at least 5 characters.')
  }

  const fbUser = auth?.currentUser
  const payload = {
    uid: fbUser?.uid ?? '',
    userName: (params.userName.trim() || fbUser?.displayName || 'Guest').slice(0, 120),
    userEmail: (params.userEmail?.trim() || fbUser?.email || '').slice(0, 200),
    category: params.category,
    message: trimmedMsg.slice(0, 2000),
    status: 'open' as const,
    createdAt: Date.now(),
  }

  await addDoc(collection(db, 'feedback'), payload)
}

export async function listAllUsersForAdmin(): Promise<AdminUserRecord[]> {
  if (!db) return []
  const snap = await getDocs(collection(db, 'users'))
  const users: AdminUserRecord[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<AdminUserRecord>
    users.push({
      uid: d.uid || docSnap.id,
      name: d.name || 'Creator',
      email: d.email || '',
      photoURL: d.photoURL || '',
      projectCount: typeof d.projectCount === 'number' ? d.projectCount : 0,
      lastSeenAt: typeof d.lastSeenAt === 'number' ? d.lastSeenAt : 0,
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
      hexTokens: typeof d.hexTokens === 'number' && Number.isFinite(d.hexTokens) ? Math.max(0, Math.floor(d.hexTokens)) : 0,
      ownedItems: Array.isArray(d.ownedItems)
        ? d.ownedItems.filter((x): x is string => typeof x === 'string')
        : [],
      loginStreak:
        typeof d.loginStreak === 'number' && Number.isFinite(d.loginStreak)
          ? Math.max(0, Math.floor(d.loginStreak))
          : 0,
      lastDailyClaimDay: typeof d.lastDailyClaimDay === 'string' ? d.lastDailyClaimDay : '',
    })
  })
  return users.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
}

export async function listAllFeedbackForAdmin(): Promise<FeedbackRecord[]> {
  if (!db) return []
  const q = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'))
  const snap = await getDocs(q)
  const items: FeedbackRecord[] = []
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Partial<FeedbackRecord>
    items.push({
      id: docSnap.id,
      uid: d.uid || '',
      userName: d.userName || 'Guest',
      userEmail: d.userEmail || '',
      category:
        d.category === 'bug' || d.category === 'feature' || d.category === 'general'
          ? d.category
          : 'general',
      message: d.message || '',
      status: d.status === 'resolved' ? 'resolved' : 'open',
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    })
  })
  return items
}

export async function updateFeedbackStatus(
  id: string,
  status: FeedbackStatus
): Promise<void> {
  if (!db) return
  await updateDoc(doc(db, 'feedback', id), { status })
}

export async function deleteFeedback(id: string): Promise<void> {
  if (!db) return
  await deleteDoc(doc(db, 'feedback', id))
}

export async function adminSetUserHexTokens(uid: string, hexTokens: number): Promise<number> {
  if (!db || !uid) throw new Error('Database unavailable')
  const safe = Math.max(0, Math.min(10_000_000, Math.round(hexTokens)))
  await updateDoc(doc(db, 'users', uid), { hexTokens: safe })
  return safe
}

export async function adminResetUserStreak(uid: string): Promise<void> {
  if (!db || !uid) throw new Error('Database unavailable')
  await updateDoc(doc(db, 'users', uid), {
    loginStreak: 0,
    lastDailyClaimDay: '',
  })
}

export async function adminSetUserDeveloperRole(
  uid: string,
  isDeveloper: boolean
): Promise<string[]> {
  if (!db || !uid) throw new Error('Database unavailable')
  const ref = doc(db, 'publicProfiles', uid)
  const snap = await getDoc(ref)
  const currentBadges: string[] =
    snap.exists() && Array.isArray((snap.data() as { badges?: unknown }).badges)
      ? ((snap.data() as { badges: unknown[] }).badges).filter(
          (b): b is string => typeof b === 'string'
        )
      : []
  const withoutDev = currentBadges.filter((b) => b !== 'developer')
  const nextBadges = isDeveloper ? [...withoutDev, 'developer'] : withoutDev
  await updateDoc(ref, { badges: nextBadges })
  return nextBadges
}
