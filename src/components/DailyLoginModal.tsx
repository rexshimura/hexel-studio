import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarCheck2, Check, Flame, Loader2, Snowflake, X } from 'lucide-react'

function SolidGiftIcon({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {/* Ribbon loops */}
      <path d="M12 7.2c-.8-2.6-2.8-4.2-4.4-4.2-1.2 0-2.1.8-2.1 1.9 0 1.4 1.6 2.3 4.3 2.3H12zm0 0c.8-2.6 2.8-4.2 4.4-4.2 1.2 0 2.1.8 2.1 1.9 0 1.4-1.6 2.3-4.3 2.3H12z" />
      {/* Solid lid */}
      <rect x="2.5" y="7.2" width="8.5" height="3.6" rx="1" />
      <rect x="13" y="7.2" width="8.5" height="3.6" rx="1" />
      {/* Solid box body split by crisp ribbon gap */}
      <path d="M4 12.2h7v8.3a1.5 1.5 0 0 1-1.5-1.5v-.1A1.5 1.5 0 0 1 4 19.4V12.2z" />
      <path d="M4 12.2h7v8.5H5.8A1.8 1.8 0 0 1 4 18.9v-6.7z" />
      <path d="M13 12.2h7v6.7a1.8 1.8 0 0 1-1.8 1.8H13v-8.5z" />
    </svg>
  )
}
import { ConfettiBurst } from '@/components/ConfettiBurst'
import { ProfileBackground } from '@/components/ProfileBackground'
import {
  DEFAULT_DAILY_REWARDS,
  claimDailyLoginReward,
  computeNextLoginStreak,
  getDuplicateRewardHex,
  getGiftOwnedItemKey,
  getTodayKey,
  getYesterdayKey,
  subscribeDailyRewardsConfig,
  subscribeUserOwnedItems,
  subscribeUserStreakState,
  type DailyRewardsConfig,
  type UserStreakState,
} from '@/io/dailyRewards'
import {
  subscribeToPublicProfile,
  type PublicProfile,
} from '@/io/notificationsAndProfiles'
import {
  PROFILE_BACKGROUNDS,
  PROFILE_BANNERS,
  getBorderOverlayStyle,
  useBorderConfig,
} from '@/utils/profileCosmetics'

interface DailyLoginButtonProps {
  uid: string
}

export function DailyLoginButton({ uid }: DailyLoginButtonProps) {
  const { borders, transforms: borderTransforms } = useBorderConfig()
  const [open, setOpen] = useState(false)
  const [cfg, setCfg] = useState<DailyRewardsConfig>(DEFAULT_DAILY_REWARDS)
  const [state, setState] = useState<UserStreakState>({
    lastDailyClaimDay: '',
    loginStreak: 0,
    lastDrawDay: '',
    drawStreak: 0,
  })
  const [claiming, setClaiming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justClaimed, setJustClaimed] = useState<{
    reward: number
    newStreak: number
    unlockedItemLabel?: string | null
    convertedFromOwned?: boolean
    convertedItemLabel?: string | null
    kind: string
    itemId?: string
  } | null>(null)
  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [ownedItems, setOwnedItems] = useState<string[]>([])
  const [lostStreakCount, setLostStreakCount] = useState<number | null>(null)

  useEffect(() => {
    const u1 = subscribeDailyRewardsConfig(setCfg)
    const u2 = subscribeUserStreakState(uid, setState)
    const u3 = subscribeUserOwnedItems(uid, setOwnedItems)
    return () => {
      u1?.()
      u2?.()
      u3?.()
    }
  }, [uid])

  useEffect(() => {
    const onExternalOpen = () => setOpen(true)
    window.addEventListener('hexel:open-daily-login', onExternalOpen)
    return () => window.removeEventListener('hexel:open-daily-login', onExternalOpen)
  }, [])

  useEffect(() => {
    if (!open || !uid) return
    const unsub = subscribeToPublicProfile(uid, setProfile)
    return () => unsub?.()
  }, [open, uid])

  const today = getTodayKey()
  const yesterday = getYesterdayKey()
  const lastKnownKey = `hexel:last-known-streak:${uid}`

  useEffect(() => {
    if (!uid || state.loginStreak <= 0) return
    try {
      window.localStorage.setItem(lastKnownKey, String(state.loginStreak))
    } catch {
      // ignore storage errors
    }
  }, [uid, lastKnownKey, state.loginStreak])

  const getLastKnownStreak = (): number => {
    if (!uid) return 0
    try {
      const raw = Number(window.localStorage.getItem(lastKnownKey))
      return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0
    } catch {
      return 0
    }
  }

  const isMissedDayStreakLost = Boolean(
    state.loginStreak > 0 &&
      state.lastDailyClaimDay &&
      state.lastDailyClaimDay !== today &&
      state.lastDailyClaimDay !== yesterday
  )
  const storedLastStreak = state.loginStreak === 0 && !state.lastDailyClaimDay ? getLastKnownStreak() : 0
  const isResetStreakLost = storedLastStreak > 0
  const isStreakLost = isMissedDayStreakLost || isResetStreakLost
  const lostStreakDisplayCount = isMissedDayStreakLost ? state.loginStreak : storedLastStreak
  const lostStreakKey = isMissedDayStreakLost
    ? `hexel:lost-streak-dismissed:${uid}:${state.lastDailyClaimDay}`
    : ''

  const isStreakLostDismissed = () => {
    if (isResetStreakLost) return false
    if (!lostStreakKey) return true
    try {
      return window.localStorage.getItem(lostStreakKey) === '1'
    } catch {
      return false
    }
  }

  const dismissLostStreakModal = (openDailyAfter = false) => {
    try {
      if (isMissedDayStreakLost && lostStreakKey) {
        window.localStorage.setItem(lostStreakKey, '1')
      }
      if (isResetStreakLost) {
        window.localStorage.removeItem(lastKnownKey)
      }
    } catch {
      // ignore storage errors
    }
    setLostStreakCount(null)
    if (openDailyAfter) {
      setError(null)
      setJustClaimed(null)
      setOpen(true)
    }
  }

  const claimedToday = state.lastDailyClaimDay === today
  const canClaim = cfg.enabled && !claimedToday
  const nextStreak = computeNextLoginStreak(state)
  const activeDayIndex = (nextStreak - 1) % 7
  const todayReward = cfg.days[activeDayIndex] ?? DEFAULT_DAILY_REWARDS.days[activeDayIndex]
  const day7Amount = cfg.days[6] ?? DEFAULT_DAILY_REWARDS.days[6]
  const resolveGiftForDay = (idx: number) => {
    const entry = cfg.dayGifts?.[idx]
    if (entry) return entry
    if (cfg.day7Gift && (cfg.day7Gift.day ?? 7) - 1 === idx) return cfg.day7Gift
    return { kind: 'tokens' as const }
  }
  const getGiftLabel = (gift: { kind: string; itemId?: string; label?: string }, amt: number) => {
    if (gift.label?.trim()) return gift.label.trim()
    if (gift.kind === 'border') {
      return borders.find((b) => b.id === gift.itemId)?.name || 'Exclusive Avatar Border'
    }
    if (gift.kind === 'banner') {
      return PROFILE_BANNERS.find((b) => b.id === gift.itemId)?.name || 'Exclusive Banner'
    }
    if (gift.kind === 'background') {
      return PROFILE_BACKGROUNDS.find((b) => b.id === gift.itemId)?.name || 'Exclusive Background'
    }
    return `${amt.toLocaleString()} Hex Tokens`
  }

  const getGiftImage = (gift: { kind: string; itemId?: string }) => {
    if (gift.kind === 'border') return borders.find((b) => b.id === gift.itemId)?.src || null
    if (gift.kind === 'banner') return PROFILE_BANNERS.find((b) => b.id === gift.itemId)?.src || null
    if (gift.kind === 'background') return PROFILE_BACKGROUNDS.find((b) => b.id === gift.itemId)?.previewSrc || null
    return null
  }

  const getGiftKindShort = (kind: string) => {
    if (kind === 'border') return 'Border'
    if (kind === 'banner') return 'Banner'
    if (kind === 'background') return 'Background'
    return 'Hex'
  }

  const ownedSet = new Set(ownedItems)
  const isGiftOwned = (gift: { kind: string; itemId?: string }) => {
    const key = getGiftOwnedItemKey(gift as { kind: 'tokens' | 'border' | 'banner' | 'background'; itemId?: string })
    return Boolean(key && ownedSet.has(key))
  }

  const todayGift = resolveGiftForDay(activeDayIndex)
  const isTodayCosmetic = Boolean(todayGift.kind !== 'tokens' && todayGift.itemId)
  const isTodayOwned = isTodayCosmetic && isGiftOwned(todayGift)
  const todayDupHex = isTodayOwned
    ? getDuplicateRewardHex(todayGift as { kind: 'tokens' | 'border' | 'banner' | 'background'; itemId?: string })
    : 0
  const todayTotalHex = todayReward + todayDupHex
  const todayGiftName = getGiftLabel(todayGift, todayReward)

  const day7Gift = resolveGiftForDay(6)
  const isDay7Cosmetic = Boolean(day7Gift.kind !== 'tokens' && day7Gift.itemId)
  const isDay7Owned = isDay7Cosmetic && isGiftOwned(day7Gift)
  const day7DupHex = isDay7Owned
    ? getDuplicateRewardHex(day7Gift as { kind: 'tokens' | 'border' | 'banner' | 'background'; itemId?: string })
    : 0
  const isDay7Background = Boolean(day7Gift.kind === 'background' && day7Gift.itemId)
  const resolvedGiftName = getGiftLabel(day7Gift, day7Amount)
  const day7Image = getGiftImage(day7Gift)
  const equippedBorderDef = profile?.border
    ? borders.find((b) => b.id === profile.border) ?? null
    : null
  const displayName = profile?.name || 'You'

  const day7KindLabel =
    day7Gift?.kind === 'border'
      ? 'Avatar Border'
      : day7Gift?.kind === 'banner'
        ? 'Banner'
        : day7Gift?.kind === 'background'
          ? 'Background'
          : 'Bonus Reward'

  const day7Claimed = claimedToday ? activeDayIndex === 6 : false
  const day7IsToday = activeDayIndex === 6 && !claimedToday

  const handleClaim = async () => {
    if (!canClaim || claiming) return
    setClaiming(true)
    setError(null)
    try {
      const res = await claimDailyLoginReward(uid)
      const claimedDayIdx = (res.newStreak - 1) % 7
      const claimedGiftDef = resolveGiftForDay(claimedDayIdx)
      setJustClaimed({
        reward: res.reward,
        newStreak: res.newStreak,
        unlockedItemLabel: res.unlockedItemLabel,
        convertedFromOwned: res.convertedFromOwned,
        convertedItemLabel: res.convertedItemLabel,
        kind: claimedGiftDef.kind,
        itemId: claimedGiftDef.itemId,
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not claim daily reward. Make sure updated firestore.rules are published.'
      )
    } finally {
      setClaiming(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null)
          setJustClaimed(null)
          if (isStreakLost && !isStreakLostDismissed()) {
            setLostStreakCount(lostStreakDisplayCount)
            return
          }
          setOpen(true)
        }}
        className="relative hidden h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
        title={canClaim ? `Claim daily reward (+${todayReward} Hex)` : 'Daily Login Rewards'}
        aria-label="Daily Login Rewards"
      >
        <CalendarCheck2 className="h-4 w-4" />
        <span className="hidden sm:inline">Daily</span>
        {canClaim && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#ef4444] ring-2 ring-[var(--bg-panel)]"
          />
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="animate-modal-backdrop-in fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
            {justClaimed && <ConfettiBurst active />}
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Daily Login Rewards"
              className={`animate-modal-pop-in relative max-h-[90dvh] w-full overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl ${
                justClaimed ? 'max-w-sm p-5 sm:p-6 text-center' : 'max-w-xl p-4 sm:p-5'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {justClaimed ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setJustClaimed(null)
                      setOpen(false)
                    }}
                    className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    aria-label="Close reward modal"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <h2 className="mb-4 text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    Day {((justClaimed.newStreak - 1) % 7) + 1} Reward Claimed
                  </h2>

                  {justClaimed.convertedFromOwned ? (
                    <div className="flex flex-col items-center py-2">
                      <img
                        src="/images/hex-token.png"
                        alt="Hex Tokens"
                        className="h-16 w-16 object-contain"
                      />
                      <p className="mt-3 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                        +{justClaimed.reward.toLocaleString()} Hex Tokens
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {justClaimed.convertedItemLabel
                          ? `${justClaimed.convertedItemLabel} already owned — converted to Hex`
                          : 'Already owned — converted to Hex'}
                      </p>
                    </div>
                  ) : justClaimed.kind === 'border' && justClaimed.itemId ? (() => {
                    const bDef = borders.find((b) => b.id === justClaimed.itemId) ?? null
                    return (
                      <div className="flex flex-col items-center">
                        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[var(--bg-surface)]">
                          {profile?.photoURL ? (
                            <img
                              src={profile.photoURL}
                              alt={displayName}
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            <span className="h-full w-full rounded-full bg-[var(--border-strong)]" />
                          )}
                          {bDef && (
                            <img
                              src={bDef.src}
                              alt={justClaimed.unlockedItemLabel || bDef.name}
                              aria-hidden="true"
                              draggable={false}
                              style={getBorderOverlayStyle(bDef, borderTransforms)}
                              className="pointer-events-none absolute max-w-none select-none"
                            />
                          )}
                        </div>
                        <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                          {justClaimed.unlockedItemLabel || bDef?.name || 'Avatar Border'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Avatar Border unlocked
                        </p>
                      </div>
                    )
                  })() : justClaimed.kind === 'banner' && justClaimed.itemId ? (() => {
                    const bnDef = PROFILE_BANNERS.find((b) => b.id === justClaimed.itemId) ?? null
                    return (
                      <div className="flex flex-col items-center">
                        <div className="h-24 w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                          {bnDef?.src && (
                            <img
                              src={bnDef.src}
                              alt={justClaimed.unlockedItemLabel || bnDef.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                          {justClaimed.unlockedItemLabel || bnDef?.name || 'Profile Banner'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Profile Banner unlocked
                        </p>
                      </div>
                    )
                  })() : justClaimed.kind === 'background' && justClaimed.itemId ? (() => {
                    const bgDef = PROFILE_BACKGROUNDS.find((b) => b.id === justClaimed.itemId) ?? null
                    return (
                      <div className="flex flex-col items-center">
                        <div className="relative h-28 w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[#09090b]">
                          <ProfileBackground
                            backgroundId={justClaimed.itemId}
                            forceDark
                            scrimOpacity={0.22}
                            className="pointer-events-none absolute inset-0"
                          />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                          {justClaimed.unlockedItemLabel || bgDef?.name || 'Profile Background'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Profile Background unlocked
                        </p>
                      </div>
                    )
                  })() : (
                    <div className="flex flex-col items-center py-2">
                      <img
                        src="/images/hex-token.png"
                        alt="Hex Tokens"
                        className="h-16 w-16 object-contain"
                      />
                      <p className="mt-3 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                        +{justClaimed.reward.toLocaleString()} Hex Tokens
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        Added to your balance
                      </p>
                    </div>
                  )}

                  {!justClaimed.convertedFromOwned && justClaimed.kind !== 'tokens' && justClaimed.reward > 0 && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                      <img src="/images/hex-token.png" alt="" className="h-3.5 w-3.5 object-contain" />
                      <span>+{justClaimed.reward.toLocaleString()} Hex bonus</span>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-amber-500">
                    <Flame className="h-3.5 w-3.5" />
                    <span>{justClaimed.newStreak}-day login streak</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setJustClaimed(null)
                      setOpen(false)
                    }}
                    className="mt-5 flex h-10 w-full items-center justify-center rounded-xl bg-[var(--text-primary)] text-xs font-semibold text-[var(--bg-panel)] transition-opacity hover:opacity-90"
                  >
                    Awesome!
                  </button>
                </div>
              ) : (
                <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <h2 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--text-primary)]">
                      Daily Login
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#ef4444]/35 bg-[#ef4444]/12 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#f87171]">
                      <Snowflake className="h-3 w-3" />
                      <span>Christmas</span>
                      <span className="hidden sm:inline"> Event</span>
                    </span>
                    <span
                      className="inline-flex items-center gap-0.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-400 sm:hidden"
                      title={`${state.loginStreak}-day login streak`}
                    >
                      <Flame className="h-3 w-3 text-amber-500" />
                      <span>{state.loginStreak}</span>
                    </span>
                  </div>
                  {/* Phone: single-line scrolling marquee */}
                  <div className="mt-1 overflow-hidden whitespace-nowrap sm:hidden">
                    <div className="animate-daily-marquee text-[11px] text-[var(--text-muted)]">
                      <span className="pr-8">
                        Check in daily to unlock Hex Tokens and limited-time holiday rewards.
                      </span>
                      <span className="pr-8" aria-hidden="true">
                        Check in daily to unlock Hex Tokens and limited-time holiday rewards.
                      </span>
                    </div>
                  </div>
                  {/* Desktop: static subtitle */}
                  <p className="mt-1 hidden text-xs text-[var(--text-muted)] sm:block">
                    Check in daily to unlock Hex Tokens and limited-time holiday rewards.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setJustClaimed(null)
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  aria-label="Close daily rewards modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Current login streak bar (desktop/tablet only) */}
              <div className="mt-4 hidden items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5 sm:flex">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Flame className="h-4 w-4 text-amber-500" />
                  <span>
                    {isStreakLost
                      ? 'Streak reset — start Day 1!'
                      : state.loginStreak > 0
                        ? `${state.loginStreak}-day login streak`
                        : 'Start your login streak!'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="hidden items-center gap-1 sm:flex" aria-hidden="true">
                    {Array.from({ length: 7 }).map((_, idx) => {
                      const done = claimedToday ? idx <= activeDayIndex : idx < activeDayIndex
                      const curr = idx === activeDayIndex && !claimedToday
                      return (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full transition-all ${
                            done
                              ? 'w-3 bg-[#22c55e]'
                              : curr
                                ? 'w-3.5 bg-[var(--accent)]'
                                : 'w-1.5 bg-[var(--border-strong)]'
                          }`}
                        />
                      )
                    })}
                  </div>
                  <span className="text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
                    Day {activeDayIndex + 1} / 7
                  </span>
                </div>
              </div>

              {/* 3x2 Days 1–6 + Tall Day 7 Grand Prize Column */}
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:mt-4 sm:grid-cols-12 sm:gap-2.5">
                <div className="grid grid-cols-3 gap-1.5 sm:col-span-8 sm:gap-2">
                  {cfg.days.slice(0, 6).map((amt, i) => {
                    const isClaimed = claimedToday ? i <= activeDayIndex : i < activeDayIndex
                    const isToday = i === activeDayIndex && !claimedToday
                    const slotGift = resolveGiftForDay(i)
                    const isGiftSlot = Boolean(slotGift.kind !== 'tokens' && slotGift.itemId)
                    const slotOwned = isGiftSlot && isGiftOwned(slotGift)
                    const slotDupHex = slotOwned
                      ? getDuplicateRewardHex(slotGift as { kind: 'tokens' | 'border' | 'banner' | 'background'; itemId?: string })
                      : 0
                    const slotImage = isGiftSlot ? getGiftImage(slotGift) : null
                    const slotLabel = isGiftSlot ? getGiftLabel(slotGift, amt) : amt.toLocaleString()
                    const slotSub = isGiftSlot ? getGiftKindShort(slotGift.kind) : 'Hex'
                    return (
                      <div
                        key={i}
                        className={`relative flex flex-col items-center justify-between rounded-xl border px-2 py-2.5 text-center transition-colors ${
                          isToday
                            ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]'
                            : isClaimed
                              ? 'border-[#22c55e]/30 bg-[var(--bg-surface)] opacity-75'
                              : 'border-[var(--border)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between px-0.5">
                          <span className="text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                            Day {i + 1}
                          </span>
                          {isToday && (
                            <span className="rounded bg-[var(--accent)] px-1 py-0.5 text-[8px] font-bold tracking-wide text-white uppercase leading-none">
                              Today
                            </span>
                          )}
                          {!isToday && !isClaimed && slotOwned && (
                            <span className="rounded border border-[#22c55e]/35 bg-[#22c55e]/12 px-1 py-0.5 text-[8px] font-semibold text-[#22c55e] uppercase leading-none">
                              Owned
                            </span>
                          )}
                          {isClaimed && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#22c55e]/20 text-[#22c55e]">
                              <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                            </span>
                          )}
                        </div>

                        <div className="my-2 flex h-10 w-full items-center justify-center">
                          {isGiftSlot && slotImage ? (
                            slotGift.kind === 'border' ? (() => {
                              const slotBorderDef = borders.find((b) => b.id === slotGift.itemId) ?? null
                              return (
                                <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-panel)]">
                                  {profile?.photoURL ? (
                                    <img
                                      src={profile.photoURL}
                                      alt=""
                                      className="h-full w-full rounded-full object-cover"
                                    />
                                  ) : (
                                    <span className="h-full w-full rounded-full bg-[var(--border-strong)]" />
                                  )}
                                  {slotBorderDef && (
                                    <img
                                      src={slotBorderDef.src}
                                      alt={slotLabel}
                                      aria-hidden="true"
                                      draggable={false}
                                      style={getBorderOverlayStyle(slotBorderDef, borderTransforms)}
                                      className="pointer-events-none absolute max-w-none select-none"
                                    />
                                  )}
                                </div>
                              )
                            })() : (
                              <div className="h-9 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-panel)]">
                                <img
                                  src={slotImage}
                                  alt={slotLabel}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )
                          ) : isGiftSlot ? (
                            <SolidGiftIcon className="h-7 w-7 text-[var(--text-primary)]" />
                          ) : (
                            <img
                              src="/images/hex-token.png"
                              alt=""
                              className="h-7 w-7 object-contain"
                            />
                          )}
                        </div>

                        <div className="w-full">
                          <span className="block truncate text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
                            {slotLabel}
                          </span>
                          <span className="block text-[9px] font-medium text-[var(--text-muted)]">
                            {slotOwned
                              ? `Owned · +${(amt + slotDupHex).toLocaleString()} Hex`
                              : isGiftSlot && amt > 0
                                ? `${slotSub} +${amt}`
                                : slotSub}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Tall Day 7 Grand Prize Gift Card */}
                <div
                  className={`grand-prize-sheen relative flex flex-col items-center justify-between overflow-hidden rounded-xl border px-3 py-3 text-center sm:col-span-4 ${
                    day7IsToday
                      ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                      : day7Claimed
                        ? 'border-[#22c55e]/45'
                        : 'border-[var(--border-strong)]'
                  } ${isDay7Background ? 'bg-[#09090b]' : day7Claimed ? 'bg-[#22c55e]/8' : 'bg-[var(--bg-surface)]'}`}
                >
                  {isDay7Background && day7Gift.itemId && (
                    <ProfileBackground
                      backgroundId={day7Gift.itemId}
                      forceDark
                      scrimOpacity={0.25}
                      className="pointer-events-none absolute inset-0 z-0"
                    />
                  )}

                  <div className="relative z-10 flex w-full items-center justify-between">
                    <span
                      className={`text-[10px] font-bold tracking-wider uppercase ${
                        isDay7Background ? 'text-white' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      Day 7
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[8px] font-semibold tracking-wide uppercase ring-1 ${
                        isDay7Background
                          ? 'bg-black/60 text-white/90 ring-white/20 backdrop-blur-sm'
                          : 'bg-[var(--bg-panel)]/90 text-[var(--text-secondary)] ring-[var(--border)]'
                      }`}
                    >
                      Grand Prize
                    </span>
                  </div>

                  <div className="relative z-10 my-3 flex w-full flex-1 items-center justify-center">
                    {day7Claimed ? (
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#22c55e]/20 text-[#22c55e]">
                        <Check className="h-6 w-6 stroke-[2.5]" />
                      </span>
                    ) : isDay7Background ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-black/45 px-4 py-3 backdrop-blur-md">
                        <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
                          {profile?.photoURL ? (
                            <img
                              src={profile.photoURL}
                              alt={displayName}
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            <span className="text-sm font-bold text-white/80">
                              {displayName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          {equippedBorderDef && (
                            <img
                              src={equippedBorderDef.src}
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              style={getBorderOverlayStyle(equippedBorderDef, borderTransforms)}
                              className="pointer-events-none absolute max-w-none select-none"
                            />
                          )}
                        </div>
                        <span className="max-w-[116px] truncate text-[11px] font-semibold text-white">
                          {displayName}
                        </span>
                      </div>
                    ) : isDay7Cosmetic && day7Image ? (
                      day7Gift.kind === 'border' ? (() => {
                        const day7BorderDef = borders.find((b) => b.id === day7Gift.itemId) ?? null
                        return (
                          <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-panel)]">
                            {profile?.photoURL ? (
                              <img
                                src={profile.photoURL}
                                alt={displayName}
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="h-full w-full rounded-full bg-[var(--border-strong)]" />
                            )}
                            {day7BorderDef && (
                              <img
                                src={day7BorderDef.src}
                                alt={resolvedGiftName}
                                aria-hidden="true"
                                draggable={false}
                                style={getBorderOverlayStyle(day7BorderDef, borderTransforms)}
                                className="pointer-events-none absolute max-w-none select-none"
                              />
                            )}
                          </div>
                        )
                      })() : (
                        <div className="h-24 w-full overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-lg">
                          <img
                            src={day7Image}
                            alt={resolvedGiftName}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )
                    ) : (
                      <SolidGiftIcon className="h-14 w-14 text-[var(--text-primary)] drop-shadow-[0_4px_12px_rgba(255,255,255,0.12)]" />
                    )}
                  </div>

                  <div className="relative z-10 w-full">
                    <p
                      className={`truncate text-xs font-bold ${
                        isDay7Background ? 'text-white drop-shadow' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {resolvedGiftName}
                    </p>
                    <p
                      className={`mt-0.5 text-[10px] font-medium ${
                        isDay7Background ? 'text-white/75 drop-shadow' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isDay7Owned
                        ? `Owned · +${(day7Amount + day7DupHex).toLocaleString()} Hex`
                        : isDay7Cosmetic
                          ? day7Amount > 0
                            ? `${day7KindLabel} + ${day7Amount.toLocaleString()} Hex`
                            : day7KindLabel
                          : 'Grand Prize'}
                    </p>
                  </div>
                </div>
              </div>

              {error && (
                <p className="mt-3 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11px] text-[#ef4444]">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={!canClaim || claiming}
                onClick={() => void handleClaim()}
                className="mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-default disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-muted)] sm:mt-4 sm:h-10"
              >
                {claiming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Claiming…</span>
                  </>
                ) : !cfg.enabled ? (
                  <span>Daily rewards paused</span>
                ) : claimedToday ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Claimed for today</span>
                  </>
                ) : isTodayOwned ? (
                  <span>Claim +{todayTotalHex.toLocaleString()} Hex (Owned)</span>
                ) : day7IsToday ? (
                  <span>Claim Day 7 Gift!</span>
                ) : isTodayCosmetic ? (
                  <span>
                    Claim {todayGiftName}
                    {todayReward > 0 ? ` + ${todayReward.toLocaleString()} Hex` : ''}
                  </span>
                ) : (
                  <span>Claim +{todayReward.toLocaleString()} Hex Tokens</span>
                )}
              </button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}

      {lostStreakCount !== null &&
        !open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="animate-modal-backdrop-in fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Login streak lost"
              className="animate-modal-pop-in relative w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => dismissLostStreakModal(false)}
                className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close lost streak modal"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <Flame className="h-7 w-7 opacity-60" />
              </div>

              <h2 className="mt-4 text-base font-semibold tracking-tight text-[var(--text-primary)]">
                You lost your {lostStreakCount}-day streak
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                You missed a day, so your daily login streak has reset to Day 1. Check in today to start a new streak!
              </p>

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => dismissLostStreakModal(true)}
                  className="flex h-10 w-full items-center justify-center rounded-xl bg-[var(--accent)] text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Start Fresh (Day 1)
                </button>
                <button
                  type="button"
                  onClick={() => dismissLostStreakModal(false)}
                  className="flex h-9 w-full items-center justify-center rounded-xl border border-[var(--border)] bg-transparent text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
