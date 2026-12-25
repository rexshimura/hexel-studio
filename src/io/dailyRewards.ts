import { doc, getDoc, onSnapshot, setDoc, updateDoc, type Unsubscribe } from 'firebase/firestore'
import { db } from '@/lib/firebase'

export type Day7GiftKind = 'tokens' | 'border' | 'banner' | 'background'

export interface Day7GiftConfig {
  kind: Day7GiftKind
  itemId?: string
  label?: string
  /** Optional target streak day (1..7). Defaults to 7. */
  day?: number
}

export interface DailyRewardsConfig {
  enabled: boolean
  /** 7 Hex Token rewards corresponding to streak Days 1..7 */
  days: number[]
  /** Optional legacy single special Gift */
  day7Gift?: Day7GiftConfig
  /** Per-day gift rewards corresponding to streak Days 1..7 */
  dayGifts?: Day7GiftConfig[]
  updatedAt: number
}

export const DEFAULT_DAY_GIFTS: Day7GiftConfig[] = Array.from({ length: 7 }, () => ({
  kind: 'tokens' as const,
}))

export const DEFAULT_DAILY_REWARDS: DailyRewardsConfig = {
  enabled: true,
  days: [10, 15, 20, 25, 30, 40, 75],
  day7Gift: { kind: 'tokens', label: '' },
  dayGifts: DEFAULT_DAY_GIFTS,
  updatedAt: 0,
}

export interface UserStreakState {
  lastDailyClaimDay: string
  loginStreak: number
  lastDrawDay: string
  drawStreak: number
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getYesterdayKey(date = new Date()): string {
  const prev = new Date(date.getTime() - 24 * 60 * 60 * 1000)
  return getTodayKey(prev)
}

function sanitizeDays(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== 7) return [...DEFAULT_DAILY_REWARDS.days]
  return raw.map((val, i) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0, Math.min(100_000, Math.round(val)))
      : DEFAULT_DAILY_REWARDS.days[i]
  )
}

function sanitizeDay7Gift(raw: unknown): Day7GiftConfig {
  if (!raw || typeof raw !== 'object') return { kind: 'tokens' }
  const obj = raw as Record<string, unknown>
  const kind =
    obj.kind === 'border' || obj.kind === 'banner' || obj.kind === 'background'
      ? obj.kind
      : 'tokens'
  const out: Day7GiftConfig = { kind }
  if (typeof obj.itemId === 'string' && obj.itemId.trim()) {
    out.itemId = obj.itemId.trim().slice(0, 128)
  }
  if (typeof obj.label === 'string' && obj.label.trim()) {
    out.label = obj.label.trim().slice(0, 80)
  }
  if (typeof obj.day === 'number' && Number.isFinite(obj.day)) {
    out.day = Math.max(1, Math.min(7, Math.round(obj.day)))
  }
  return out
}

function sanitizeDayGifts(raw: unknown, legacy?: Day7GiftConfig): Day7GiftConfig[] {
  if (Array.isArray(raw) && raw.length === 7) {
    return raw.map((item) => sanitizeDay7Gift(item))
  }
  const base = Array.from({ length: 7 }, () => ({ kind: 'tokens' as const }) as Day7GiftConfig)
  if (legacy && legacy.kind !== 'tokens') {
    const idx = Math.max(0, Math.min(6, (legacy.day ?? 7) - 1))
    base[idx] = { ...legacy }
  }
  return base
}

export async function getDailyRewardsConfig(): Promise<DailyRewardsConfig> {
  if (!db) return DEFAULT_DAILY_REWARDS
  const snap = await getDoc(doc(db, 'config', 'dailyRewards')).catch(() => null)
  if (!snap || !snap.exists()) return DEFAULT_DAILY_REWARDS
  const d = snap.data() as Partial<DailyRewardsConfig>
  const legacyGift = sanitizeDay7Gift(d.day7Gift)
  return {
    enabled: d.enabled !== false,
    days: sanitizeDays(d.days),
    day7Gift: legacyGift,
    dayGifts: sanitizeDayGifts(d.dayGifts, legacyGift),
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
  }
}

export function subscribeDailyRewardsConfig(
  onUpdate: (cfg: DailyRewardsConfig) => void
): Unsubscribe | null {
  if (!db) return null
  return onSnapshot(
    doc(db, 'config', 'dailyRewards'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_DAILY_REWARDS)
        return
      }
      const d = snap.data() as Partial<DailyRewardsConfig>
      const legacyGift = sanitizeDay7Gift(d.day7Gift)
      onUpdate({
        enabled: d.enabled !== false,
        days: sanitizeDays(d.days),
        day7Gift: legacyGift,
        dayGifts: sanitizeDayGifts(d.dayGifts, legacyGift),
        updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
      })
    },
    () => onUpdate(DEFAULT_DAILY_REWARDS)
  )
}

export async function saveDailyRewardsConfig(
  cfg: Pick<DailyRewardsConfig, 'enabled' | 'days' | 'day7Gift' | 'dayGifts'>
): Promise<DailyRewardsConfig> {
  if (!db) throw new Error('Database unavailable')
  const cleanDayGifts = sanitizeDayGifts(cfg.dayGifts, cfg.day7Gift)
  const cleanLegacy = cleanDayGifts[6] ?? sanitizeDay7Gift(cfg.day7Gift)
  const next: DailyRewardsConfig = {
    enabled: Boolean(cfg.enabled),
    days: sanitizeDays(cfg.days),
    day7Gift: cleanLegacy,
    dayGifts: cleanDayGifts,
    updatedAt: Date.now(),
  }
  await setDoc(doc(db, 'config', 'dailyRewards'), next)
  return next
}

export function subscribeUserStreakState(
  uid: string,
  onUpdate: (state: UserStreakState) => void
): Unsubscribe | null {
  if (!db || !uid) return null
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return
      const d = snap.data() as Partial<UserStreakState>
      onUpdate({
        lastDailyClaimDay: typeof d.lastDailyClaimDay === 'string' ? d.lastDailyClaimDay : '',
        loginStreak: typeof d.loginStreak === 'number' && Number.isFinite(d.loginStreak) ? d.loginStreak : 0,
        lastDrawDay: typeof d.lastDrawDay === 'string' ? d.lastDrawDay : '',
        drawStreak: typeof d.drawStreak === 'number' && Number.isFinite(d.drawStreak) ? d.drawStreak : 0,
      })
    },
    () => {}
  )
}

export function computeNextLoginStreak(state: UserStreakState): number {
  const today = getTodayKey()
  const yesterday = getYesterdayKey()
  if (state.lastDailyClaimDay === today) return Math.max(1, state.loginStreak)
  if (state.lastDailyClaimDay === yesterday) return state.loginStreak + 1
  return 1
}

export const DUPLICATE_REWARD_HEX: Record<Exclude<Day7GiftKind, 'tokens'>, number> = {
  border: 20,
  banner: 40,
  background: 50,
}

export function getDuplicateRewardHex(gift?: Day7GiftConfig | null): number {
  if (!gift || gift.kind === 'tokens' || !gift.itemId) return 0
  return DUPLICATE_REWARD_HEX[gift.kind] ?? 0
}

export function subscribeUserOwnedItems(
  uid: string,
  onUpdate: (items: string[]) => void
): Unsubscribe | null {
  if (!db || !uid) return null
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return
      const d = snap.data() as { ownedItems?: unknown }
      onUpdate(
        Array.isArray(d.ownedItems)
          ? d.ownedItems.filter((x): x is string => typeof x === 'string')
          : []
      )
    },
    () => {}
  )
}

export function getGiftOwnedItemKey(gift?: Day7GiftConfig | null): string | null {
  if (!gift || gift.kind === 'tokens' || !gift.itemId) return null
  const id = gift.itemId.trim()
  if (!id) return null
  if (gift.kind === 'border') return `border:${id}`
  if (gift.kind === 'banner') return `banner:${id}`
  if (gift.kind === 'background') return `bg:${id}`
  return null
}

export async function claimDailyLoginReward(uid: string): Promise<{
  reward: number
  newStreak: number
  newBalance: number
  unlockedItemKey: string | null
  unlockedItemLabel: string | null
  convertedFromOwned: boolean
  convertedItemLabel: string | null
}> {
  if (!db || !uid) throw new Error('Not signed in')
  const [cfg, userSnap] = await Promise.all([
    getDailyRewardsConfig(),
    getDoc(doc(db, 'users', uid)),
  ])
  if (!cfg.enabled) throw new Error('Daily login rewards are currently paused.')
  if (!userSnap.exists()) throw new Error('Account profile is still loading. Please try again.')

  const d = userSnap.data() as Partial<UserStreakState> & {
    hexTokens?: unknown
    ownedItems?: unknown
  }
  const today = getTodayKey()
  const yesterday = getYesterdayKey()
  const lastClaim = typeof d.lastDailyClaimDay === 'string' ? d.lastDailyClaimDay : ''
  if (lastClaim === today) {
    throw new Error('You already claimed today’s reward. Come back tomorrow!')
  }

  const prevStreak =
    typeof d.loginStreak === 'number' && Number.isFinite(d.loginStreak)
      ? Math.max(0, Math.floor(d.loginStreak))
      : 0
  const newStreak = lastClaim === yesterday ? prevStreak + 1 : 1
  const dayIndex = (newStreak - 1) % 7
  const baseReward = cfg.days[dayIndex] ?? DEFAULT_DAILY_REWARDS.days[dayIndex]

  const dayGift =
    cfg.dayGifts?.[dayIndex] ??
    (cfg.day7Gift && (cfg.day7Gift.day ?? 7) - 1 === dayIndex ? cfg.day7Gift : null)
  const itemKey = getGiftOwnedItemKey(dayGift)
  const currentOwned = Array.isArray(d.ownedItems)
    ? d.ownedItems.filter((x): x is string => typeof x === 'string')
    : []
  const alreadyOwned = Boolean(itemKey && currentOwned.includes(itemKey))
  const shouldUnlock = Boolean(itemKey && !alreadyOwned)
  const dupBonus = alreadyOwned ? getDuplicateRewardHex(dayGift) : 0
  const reward = baseReward + dupBonus

  const currentTokens =
    typeof d.hexTokens === 'number' && Number.isFinite(d.hexTokens)
      ? Math.max(0, Math.floor(d.hexTokens))
      : 0
  const newBalance = Math.min(10_000_000, currentTokens + reward)

  const updatePayload: Record<string, unknown> = {
    hexTokens: newBalance,
    lastDailyClaimDay: today,
    loginStreak: newStreak,
  }
  if (shouldUnlock && itemKey) {
    updatePayload.ownedItems = [...currentOwned, itemKey]
  }

  await updateDoc(doc(db, 'users', uid), updatePayload)

  return {
    reward,
    newStreak,
    newBalance,
    unlockedItemKey: shouldUnlock ? itemKey : null,
    unlockedItemLabel: shouldUnlock ? (dayGift?.label?.trim() || dayGift?.itemId || null) : null,
    convertedFromOwned: alreadyOwned,
    convertedItemLabel: alreadyOwned ? (dayGift?.label?.trim() || dayGift?.itemId || null) : null,
  }
}

const recordedDrawDayCache = new Map<string, string>()

/** Records a drawing streak day on publicProfiles/{uid} at most once per calendar day. */
export async function recordDrawingStreak(uid: string): Promise<void> {
  if (!db || !uid) return
  const today = getTodayKey()
  if (recordedDrawDayCache.get(uid) === today) return
  recordedDrawDayCache.set(uid, today)

  try {
    const pubRef = doc(db, 'publicProfiles', uid)
    const snap = await getDoc(pubRef)
    if (!snap.exists()) return
    const d = snap.data() as { lastDrawDay?: unknown; drawStreak?: unknown }
    const lastDay = typeof d.lastDrawDay === 'string' ? d.lastDrawDay : ''
    if (lastDay === today) return

    const yesterday = getYesterdayKey()
    const prevStreak =
      typeof d.drawStreak === 'number' && Number.isFinite(d.drawStreak)
        ? Math.max(0, Math.floor(d.drawStreak))
        : 0
    const nextStreak = lastDay === yesterday ? prevStreak + 1 : 1

    await updateDoc(pubRef, {
      lastDrawDay: today,
      drawStreak: nextStreak,
      updatedAt: Date.now(),
    })
  } catch {
    recordedDrawDayCache.delete(uid)
  }
}
