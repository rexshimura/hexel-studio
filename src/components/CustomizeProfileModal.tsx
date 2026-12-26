import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Lock, Palette, X } from 'lucide-react'
import { ConfettiBurst } from '@/components/ConfettiBurst'
import { ProfileBackground } from '@/components/ProfileBackground'
import {
  purchaseCosmeticItems,
  subscribeUserWallet,
  type UserWallet,
} from '@/io/notificationsAndProfiles'
import {
  BACKGROUND_COLOR_VARIANTS,
  DEFAULT_PROFILE_BANNER,
  PROFILE_BACKGROUNDS,
  PROFILE_BACKGROUND_MAP,
  PROFILE_BANNERS,
  PROFILE_BANNER_MAP,
  cosmeticItemKey,
  formatBackgroundValue,
  getBorderOverlayStyle,
  getDiscountedPrice,
  parseBackgroundValue,
  useBorderConfig,
} from '@/utils/profileCosmetics'

interface CustomizeProfileModalProps {
  open: boolean
  userUid?: string
  displayName: string
  photoURL: string
  badges: string[]
  currentBorder: string
  currentBanner: string
  currentBannerColor: string
  currentBackground: string
  onClose: () => void
  onSave: (next: {
    border: string
    banner: string
    bannerColor: string
    background: string
  }) => Promise<void>
}

const BANNER_COLOR_PRESETS = [
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0891b2',
  '#2563eb',
  '#7c3aed',
  '#db2777',
]

export function CustomizeProfileModal({
  open,
  userUid,
  displayName,
  photoURL,
  badges,
  currentBorder,
  currentBanner,
  currentBannerColor,
  currentBackground,
  onClose,
  onSave,
}: CustomizeProfileModalProps) {
  const [tab, setTab] = useState<'borders' | 'banners' | 'backgrounds'>('borders')
  const [border, setBorder] = useState(currentBorder)
  const [banner, setBanner] = useState(currentBanner)
  const [bannerColor, setBannerColor] = useState(currentBannerColor)
  const [background, setBackground] = useState(currentBackground)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wallet, setWallet] = useState<UserWallet>({ hexTokens: 0, ownedItems: [] })
  const [celebration, setCelebration] = useState<{
    items: string[]
    spent: number
    newBalance: number
  } | null>(null)

  useEffect(() => {
    if (!open || !userUid) return
    return subscribeUserWallet(userUid, setWallet)
  }, [open, userUid])

  useEffect(() => {
    if (open) setCelebration(null)
  }, [open])

  useEffect(() => {
    if (open) {
      setBorder(currentBorder)
      setBanner(currentBanner)
      setBannerColor(currentBannerColor)
      setBackground(currentBackground)
      setError(null)
    }
  }, [open, currentBorder, currentBanner, currentBannerColor, currentBackground])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const {
    visibleBorders: allBorders,
    borderMap,
    transforms: borderTransforms,
    borderPrices,
    itemMeta,
  } = useBorderConfig()

  const ownedSet = useMemo(() => new Set(wallet.ownedItems), [wallet.ownedItems])

  const getItemStoreInfo = (kind: 'border' | 'banner' | 'bg', id: string) => {
    const key = cosmeticItemKey(kind, id)
    const basePrice =
      typeof borderPrices[key] === 'number'
        ? borderPrices[key]
        : kind === 'border'
          ? (typeof borderPrices[id] === 'number' ? borderPrices[id] : 0)
          : kind === 'banner'
            ? (PROFILE_BANNER_MAP.get(id)?.price ?? 0)
            : (PROFILE_BACKGROUND_MAP.get(id)?.price ?? 0)
    const meta = itemMeta[key]
    const discountPct =
      meta?.discountPct !== undefined
        ? meta.discountPct
        : kind === 'bg'
          ? (PROFILE_BACKGROUND_MAP.get(id)?.defaultDiscountPct ?? 0)
          : 0
    const finalPrice = getDiscountedPrice(basePrice, discountPct)
    const notForSale = Boolean(meta?.notForSale)
    const reason = meta?.reason?.trim() || 'Not currently available'
    return { key, basePrice, discountPct, finalPrice, notForSale, reason }
  }

  // Compute pending purchase cost & any blocked "not for sale" unowned selections
  const { pendingPurchases, blockedItems } = useMemo(() => {
    const items: { key: string; label: string; price: number }[] = []
    const blocked: { label: string; reason: string }[] = []

    const check = (
      kind: 'border' | 'banner' | 'bg',
      id: string,
      currentId: string,
      label: string
    ) => {
      if (!id || id === currentId) return
      const info = getItemStoreInfo(kind, id)
      // Badge-exclusive borders (Alpha / Developer) are automatically eligible if user holds that badge
      if (kind === 'border') {
        const bDef = borderMap.get(id)
        if (bDef?.requiredBadge && badges.includes(bDef.requiredBadge)) {
          return
        }
      }
      if (ownedSet.has(info.key)) return
      if (info.notForSale) {
        blocked.push({ label, reason: info.reason })
      } else if (info.finalPrice > 0) {
        items.push({ key: info.key, label, price: info.finalPrice })
      }
    }

    const bgParsed = parseBackgroundValue(background)
    const curBgParsed = parseBackgroundValue(currentBackground)
    check('border', border, currentBorder, borderMap.get(border)?.name || 'Border')
    check('banner', banner, currentBanner, PROFILE_BANNER_MAP.get(banner)?.name || 'Banner')
    check('bg', bgParsed.id, curBgParsed.id, PROFILE_BACKGROUND_MAP.get(bgParsed.id)?.name || 'Background')
    return { pendingPurchases: items, blockedItems: blocked }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    border,
    currentBorder,
    banner,
    currentBanner,
    background,
    currentBackground,
    borderPrices,
    itemMeta,
    borderMap,
    ownedSet,
  ])

  const totalCost = useMemo(
    () => pendingPurchases.reduce((sum, x) => sum + x.price, 0),
    [pendingPurchases]
  )
  const canAfford = wallet.hexTokens >= totalCost
  const hasBlocked = blockedItems.length > 0

  if (!open) return null

  const activeBorderDef = borderMap.get(border)
  const activeBannerDef = PROFILE_BANNER_MAP.get(banner) ?? DEFAULT_PROFILE_BANNER
  const activeBgParsed = parseBackgroundValue(background)
  const currentBgParsed = parseBackgroundValue(currentBackground)
  const activeBackgroundDef = PROFILE_BACKGROUND_MAP.get(activeBgParsed.id)

  const handleSave = async () => {
    if (hasBlocked) {
      setError(`${blockedItems[0].label}: ${blockedItems[0].reason}`)
      return
    }
    if (totalCost > 0 && !canAfford) {
      setError(`You need ${totalCost.toLocaleString()} Hex Tokens (balance: ${wallet.hexTokens.toLocaleString()}).`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (totalCost > 0 && userUid) {
        const boughtLabels = pendingPurchases.map((x) => x.label)
        const boughtCost = totalCost
        const updated = await purchaseCosmeticItems({
          uid: userUid,
          cost: boughtCost,
          itemKeys: pendingPurchases.map((x) => x.key),
        })
        setWallet(updated)
        setCelebration({
          items: boughtLabels,
          spent: boughtCost,
          newBalance: updated.hexTokens,
        })
        return
      }
      await onSave({
        border,
        banner,
        bannerColor: banner ? bannerColor : '',
        background,
      })
      onClose()
    } catch (err) {
      const msg = (err as Error)?.message
      setError(
        msg === 'Not enough Hex Tokens.'
          ? msg
          : 'Could not save profile style. Make sure updated firestore.rules are published.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleUseNow = async () => {
    setSaving(true)
    setError(null)
    try {
      await onSave({
        border,
        banner,
        bannerColor: banner ? bannerColor : '',
        background,
      })
      setCelebration(null)
      onClose()
    } catch {
      setError('Could not equip your new style right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="animate-modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
      {celebration && <ConfettiBurst active={true} />}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customize profile"
        className={`animate-modal-pop-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl ${
          celebration ? 'max-w-lg' : 'h-[min(86vh,700px)] max-w-5xl'
        }`}
      >
        {celebration ? (
          <>
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#16a34a]/15 text-[#16a34a]">
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Unlocked!
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCelebration(null)
                  onClose()
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close success modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center p-6 text-center">
              <div className="animate-success-pop relative flex h-12 w-12 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#16a34a]">
                <span className="animate-success-ring pointer-events-none absolute inset-0 rounded-full border-2 border-[#22c55e]" />
                <Check className="h-6 w-6 stroke-[2.5]" />
              </div>

              <h3 className="mt-3 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Added to your collection!
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                You unlocked{' '}
                <strong className="font-semibold text-[var(--text-primary)]">
                  {celebration.items.join(', ')}
                </strong>{' '}
                for{' '}
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[var(--text-primary)]">
                  <img
                    src="/images/hex-token.png"
                    alt=""
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                  />
                  {celebration.spent.toLocaleString()}
                </span>
                .
              </p>

              {/* Unlocked Style Live Preview */}
              <div className="relative mt-5 w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-app)] p-4 shadow-lg">
                {activeBackgroundDef && (
                  <ProfileBackground
                    backgroundId={background}
                    scrimOpacity={0.3}
                    className="absolute inset-0 z-0"
                  />
                )}
                <div className="relative z-10 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]/92 text-left shadow-md backdrop-blur-md">
                  <div className="relative h-28 w-full overflow-hidden">
                    {activeBannerDef && (
                      <>
                        <img
                          src={activeBannerDef.src}
                          alt={activeBannerDef.name}
                          className="h-full w-full object-cover"
                        />
                        {bannerColor && (
                          <>
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                backgroundColor: bannerColor,
                                mixBlendMode: 'color',
                                opacity: 0.85,
                              }}
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                backgroundColor: bannerColor,
                                mixBlendMode: 'multiply',
                                opacity: 0.35,
                              }}
                            />
                          </>
                        )}
                      </>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/35 to-transparent" />
                  </div>
                  <div className="relative px-4 pb-3.5 pt-2">
                    <div className="relative -mt-10 mb-2 h-16 w-16 shrink-0">
                      {photoURL ? (
                        <img
                          src={photoURL}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full rounded-full bg-[var(--bg-app)] object-cover ring-2 ring-[var(--bg-app)]"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold text-white ring-2 ring-[var(--bg-app)]">
                          {displayName.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      {activeBorderDef && (
                        <img
                          src={activeBorderDef.src}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute max-w-none select-none object-contain"
                          style={getBorderOverlayStyle(activeBorderDef, borderTransforms)}
                        />
                      )}
                    </div>
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {activeBorderDef ? activeBorderDef.name : 'No border'} ·{' '}
                      {activeBannerDef ? activeBannerDef.name : 'No banner'}
                      {activeBackgroundDef ? ` · ${activeBackgroundDef.name}` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span>Remaining balance:</span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[var(--text-primary)]">
                  <img
                    src="/images/hex-token.png"
                    alt=""
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                  />
                  {celebration.newBalance.toLocaleString()}
                </span>
              </div>

              {error && (
                <p className="mt-3 w-full rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
                  {error}
                </p>
              )}

              <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setCelebration(null)}
                  className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  Keep browsing
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleUseNow()}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Use now</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              Customize Profile
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {userUid && (
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                title="Your Hex Token balance"
              >
                <img src="/images/hex-token.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                <span>{wallet.hexTokens.toLocaleString()}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Close customize modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2-Column Body: Left Preview | Right Selection */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          {/* LEFT: Live Preview (background sits OUTSIDE the floating card) */}
          <aside
            className={`relative flex shrink-0 flex-col gap-3 overflow-hidden border-b border-[var(--border)] bg-[var(--bg-app)] transition-all duration-200 md:w-[340px] md:gap-4 md:border-r md:border-b-0 md:p-5 lg:w-[370px] ${
              tab === 'backgrounds' ? 'px-5 py-4' : 'p-3'
            }`}
          >
            {activeBackgroundDef && (
              <ProfileBackground
                backgroundId={background}
                scrimOpacity={0.32}
                className="absolute inset-0 z-0"
              />
            )}
            <div className="relative z-10 hidden text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase md:block">
              Live Preview
            </div>

            <div
              className={`relative z-10 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]/92 shadow-xl backdrop-blur-md transition-all duration-200 ${
                tab === 'backgrounds' ? 'mx-auto w-[82%] md:w-full' : 'w-full'
              }`}
            >
              <div
                className={`relative w-full overflow-hidden transition-all duration-200 md:h-36 ${
                  tab === 'backgrounds' ? 'h-16' : 'h-20'
                }`}
              >
                {activeBannerDef ? (
                  <>
                    <img
                      src={activeBannerDef.src}
                      alt={activeBannerDef.name}
                      className="h-full w-full object-cover"
                    />
                    {bannerColor && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundColor: bannerColor, mixBlendMode: 'color', opacity: 0.85 }}
                      />
                    )}
                    {bannerColor && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundColor: bannerColor, mixBlendMode: 'multiply', opacity: 0.35 }}
                      />
                    )}
                  </>
                ) : (
                  <div className="h-full w-full bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-panel)] to-[var(--bg-surface)]" />
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/35 to-transparent" />
              </div>

              <div className="relative z-10 flex items-end gap-2.5 px-3 pb-2.5 pt-1.5 md:block md:px-4 md:pb-4 md:pt-2.5">
                <div className="relative -mt-6 h-12 w-12 shrink-0 md:-mt-12 md:mb-3 md:h-20 md:w-20">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full bg-[var(--bg-app)] object-cover ring-2 ring-[var(--bg-app)]"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-lg font-bold text-white ring-2 ring-[var(--bg-app)] md:text-2xl">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  {activeBorderDef && (
                    <img
                      src={activeBorderDef.src}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute max-w-none select-none object-contain"
                      style={getBorderOverlayStyle(activeBorderDef, borderTransforms)}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1 pb-0.5 md:pb-0">
                  <div className="truncate text-sm font-semibold text-[var(--text-primary)] md:text-base">
                    {displayName}
                  </div>
                  {/* Mobile: show active tab selection name + price & discount */}
                  {(() => {
                    const activeInfo =
                      tab === 'borders' && activeBorderDef
                        ? getItemStoreInfo('border', activeBorderDef.id)
                        : tab === 'banners' && activeBannerDef
                          ? getItemStoreInfo('banner', activeBannerDef.id)
                          : tab === 'backgrounds' && activeBackgroundDef
                            ? getItemStoreInfo('bg', activeBackgroundDef.id)
                            : null
                    const activeName =
                      tab === 'borders'
                        ? activeBorderDef?.name || 'No border'
                        : tab === 'banners'
                          ? activeBannerDef?.name || 'No banner'
                          : activeBackgroundDef?.name || 'No background'
                    const activeOwned =
                      activeInfo &&
                      (ownedSet.has(activeInfo.key) ||
                        (tab === 'borders' && activeBorderDef?.id === currentBorder) ||
                        (tab === 'banners' && activeBannerDef?.id === currentBanner) ||
                        (tab === 'backgrounds' && activeBgParsed.id === currentBgParsed.id))
                    return (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 md:hidden">
                        <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                          {activeName}
                        </span>
                        {activeInfo && !activeOwned && !activeInfo.notForSale && activeInfo.finalPrice > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-[var(--text-primary)] leading-none">
                            <img src="/images/hex-token.png" alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />
                            {activeInfo.discountPct > 0 && (
                              <span className="font-normal text-[var(--text-muted)] line-through">
                                {activeInfo.basePrice}
                              </span>
                            )}
                            <span>{activeInfo.finalPrice.toLocaleString()}</span>
                            {activeInfo.discountPct > 0 && (
                              <span className="font-bold text-[#16a34a]">-{activeInfo.discountPct}%</span>
                            )}
                          </span>
                        )}
                        {activeOwned && (
                          <span className="rounded bg-[#16a34a]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#16a34a] leading-none">
                            Owned
                          </span>
                        )}
                      </div>
                    )
                  })()}
                  <div className="hidden truncate text-[10px] text-[var(--text-muted)] md:mt-0.5 md:block md:whitespace-normal md:text-xs">
                    {activeBorderDef ? activeBorderDef.name : 'No border'} ·{' '}
                    {activeBannerDef ? activeBannerDef.name : 'No banner'}
                    {activeBannerDef && bannerColor ? ` (${bannerColor})` : ''}
                    {activeBackgroundDef ? ` · ${activeBackgroundDef.name}` : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact size preview */}
            <div className="relative z-10 hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]/92 p-3.5 backdrop-blur-md md:block">
              <div className="mb-3 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Avatar Sizes
              </div>
              <div className="flex items-end justify-around">
                {[
                  { size: 52, label: 'Profile' },
                  { size: 36, label: 'Comment' },
                  { size: 28, label: 'Header' },
                ].map(({ size, label }) => (
                  <div key={label} className="flex flex-col items-center gap-2">
                    <div className="relative shrink-0" style={{ width: size, height: size }}>
                      {photoURL ? (
                        <img
                          src={photoURL}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full rounded-full object-cover ring-1 ring-[var(--bg-app)]"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">
                          {displayName.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      {activeBorderDef && (
                        <img
                          src={activeBorderDef.src}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute max-w-none select-none object-contain"
                          style={getBorderOverlayStyle(activeBorderDef, borderTransforms)}
                        />
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)]">{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 mt-auto hidden rounded-lg border border-[var(--border)] bg-[var(--bg-panel)]/85 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)] backdrop-blur-md md:block">
              Your border, banner, and background appear publicly on your Hexel profile page.
            </div>
          </aside>

          {/* RIGHT: Tabs + Selection Grid */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Tabs */}
            <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-[var(--border)] px-3 py-2 md:flex md:items-center md:px-5 md:py-2.5">
              <button
                type="button"
                onClick={() => setTab('borders')}
                className={`h-8 rounded-lg px-2 text-xs font-semibold transition-colors md:px-3.5 ${
                  tab === 'borders'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="md:hidden">Borders</span>
                <span className="hidden md:inline">Avatar Borders</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('banners')}
                className={`h-8 rounded-lg px-2 text-xs font-semibold transition-colors md:px-3.5 ${
                  tab === 'banners'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Banners
              </button>
              <button
                type="button"
                onClick={() => setTab('backgrounds')}
                className={`h-8 rounded-lg px-2 text-xs font-semibold transition-colors md:px-3.5 ${
                  tab === 'backgrounds'
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="md:hidden">BG</span>
                <span className="hidden md:inline">Backgrounds</span>
              </button>
            </div>

            {/* Pinned seamless control bar right under tabs (zero gap, never scrolls away) */}
            {tab === 'banners' && banner && (
              <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)] px-3 py-2 md:px-5 md:py-2.5">
                <div className="flex items-center justify-between gap-2 md:gap-3">
                  <span className="hidden text-[11px] font-semibold text-[var(--text-primary)] md:inline">
                    Banner tint
                  </span>

                  <div className="flex min-w-0 flex-1 items-center gap-1.5 md:flex-none">
                    <input
                      id="banner-color-wheel"
                      type="color"
                      value={bannerColor || '#3b82f6'}
                      onChange={(e) => setBannerColor(e.target.value)}
                      className="h-6 w-8 shrink-0 cursor-pointer rounded-md border border-[var(--border-strong)] bg-transparent p-0.5"
                      title="Pick custom banner tint color"
                      aria-label="Pick custom banner tint color"
                    />
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-1 md:flex-none md:justify-start md:gap-1.5">
                      {BANNER_COLOR_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setBannerColor(hex)}
                          className={`h-5 w-5 shrink-0 rounded-md border transition-transform hover:scale-110 md:h-6 md:w-6 ${
                            bannerColor.toLowerCase() === hex
                              ? 'scale-105 border-white ring-2 ring-[var(--accent)]'
                              : 'border-black/20'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Tint banner ${hex}`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!bannerColor}
                      onClick={() => setBannerColor('')}
                      className="inline-flex h-6 shrink-0 items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'backgrounds' && activeBackgroundDef && (
              <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-panel)] px-3 py-2 md:px-5 md:py-2.5">
                <div className="flex items-center justify-between gap-2 md:gap-3">
                  <span className="truncate text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase md:text-[11px] md:normal-case md:tracking-normal md:text-[var(--text-primary)]">
                    Color hue<span className="hidden md:inline"> — {activeBackgroundDef.name}</span>
                  </span>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {BACKGROUND_COLOR_VARIANTS.map((v) => {
                      const selected = activeBgParsed.variant === v.id
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setBackground(formatBackgroundValue(activeBgParsed.id, v.id))}
                          title={v.label}
                          aria-label={v.label}
                          aria-pressed={selected}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-transform hover:scale-110 ${
                            selected
                              ? 'scale-105 border-white ring-2 ring-[var(--accent)]'
                              : 'border-black/20'
                          }`}
                          style={{ background: v.swatch }}
                        />
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Selection grid */}
            <div className="flex-1 overflow-y-auto p-3 md:p-5">
              {tab === 'borders' ? (
                <div className="grid grid-cols-3 gap-2 md:grid-cols-3 md:gap-3 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => setBorder('')}
                className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border p-2 transition-colors md:aspect-auto md:gap-2 md:p-3 ${
                  border === ''
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-[var(--border-strong)] text-[9px] text-[var(--text-muted)] md:h-16 md:w-16 md:text-[10px]">
                  None
                </div>
                <span className="text-[10px] font-medium text-[var(--text-primary)] md:text-[11px]">None</span>
              </button>

              {[...allBorders]
                .sort((a, b) => {
                  const rank = (x: typeof a) => {
                    const locked = Boolean(x.requiredBadge && !badges.includes(x.requiredBadge))
                    const badgeEligible = Boolean(x.requiredBadge && badges.includes(x.requiredBadge))
                    const info = getItemStoreInfo('border', x.id)
                    const owned = badgeEligible || x.id === currentBorder || ownedSet.has(info.key)
                    const unavailable = !owned && info.notForSale
                    if (locked || unavailable) return 2
                    if (!owned && info.discountPct > 0 && info.finalPrice > 0) return 0
                    return 1
                  }
                  return rank(a) - rank(b)
                })
                .map((b) => {
                const locked = Boolean(b.requiredBadge && !badges.includes(b.requiredBadge))
                const badgeEligible = Boolean(b.requiredBadge && badges.includes(b.requiredBadge))
                const active = border === b.id
                const info = getItemStoreInfo('border', b.id)
                const owned = badgeEligible || b.id === currentBorder || ownedSet.has(info.key)
                const unavailable = !locked && !owned && info.notForSale
                const showPrice = !locked && !owned && !unavailable && info.finalPrice > 0
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={locked}
                    onClick={() => setBorder(b.id)}
                    className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border p-2 transition-colors md:aspect-auto md:gap-1.5 md:p-3 ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                        : locked
                          ? 'cursor-not-allowed border-[var(--border)] bg-[var(--bg-surface)]/50 opacity-55'
                          : unavailable
                            ? 'border-[var(--border)] bg-[var(--bg-surface)]/70 opacity-80 hover:border-[var(--border-strong)]'
                            : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {/* Top-right: checkmark, lock, OR % discount badge (discount badge desktop only) */}
                    {active ? (
                      <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-white md:top-2 md:right-2">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    ) : locked ? (
                      <span
                        className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--text-muted)] md:top-2 md:right-2"
                        title={`Requires ${b.requiredBadge} badge`}
                      >
                        <Lock className="h-2.5 w-2.5" />
                      </span>
                    ) : showPrice && info.discountPct > 0 ? (
                      <span className="absolute top-2 right-2 hidden rounded bg-[#16a34a]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#15803d] leading-none md:inline-flex">
                        -{info.discountPct}%
                      </span>
                    ) : null}

                    {/* Top-left: Unavailable OR price (desktop only — mobile displays price below artwork cleanly) */}
                    {!locked && unavailable && (
                      <span
                        className="absolute top-2 left-2 hidden rounded border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 px-1.5 py-0.5 text-[8px] font-semibold tracking-wide text-[var(--text-muted)] uppercase leading-none md:inline-flex"
                        title={info.reason}
                      >
                        Unavailable
                      </span>
                    )}
                    {showPrice && (
                      <span className="absolute top-2 left-2 hidden items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-panel)]/90 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-[var(--text-primary)] leading-none backdrop-blur-sm md:inline-flex">
                        <img src="/images/hex-token.png" alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />
                        {info.discountPct > 0 && (
                          <span className="font-normal text-[var(--text-muted)] line-through">
                            {info.basePrice}
                          </span>
                        )}
                        <span>{info.finalPrice.toLocaleString()}</span>
                      </span>
                    )}
                    <img src={b.src} alt={b.name} className="h-16 w-16 object-contain md:h-[72px] md:w-[72px]" />

                    {/* Mobile: crisp single-line price / status below artwork */}
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-primary)] leading-none md:hidden">
                      {showPrice ? (
                        <>
                          <img src="/images/hex-token.png" alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />
                          <span>{info.finalPrice.toLocaleString()}</span>
                        </>
                      ) : owned ? (
                        <span className="text-[9px] font-medium text-[#16a34a]">Owned</span>
                      ) : locked ? (
                        <span className="text-[9px] font-medium text-[var(--text-muted)]">Locked</span>
                      ) : unavailable ? (
                        <span className="text-[9px] font-medium text-[var(--text-muted)]">Limited Only</span>
                      ) : (
                        <span className="text-[9px] font-medium text-[var(--text-muted)]">Free</span>
                      )}
                    </span>

                    {/* Desktop: full name + category */}
                    <span className="hidden text-[11px] font-medium text-[var(--text-primary)] md:inline">
                      {b.name}
                    </span>
                    <span className="hidden text-[9px] text-[var(--text-muted)] md:inline">
                      {locked
                        ? `Needs ${b.requiredBadge} badge`
                        : badgeEligible
                          ? `${b.requiredBadge === 'alpha' ? 'Alpha' : 'Developer'} Exclusive`
                          : unavailable
                            ? info.reason
                            : b.category}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : tab === 'banners' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setBanner('')
                    setBannerColor('')
                  }}
                  className={`flex h-20 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed transition-colors sm:h-28 sm:gap-1 ${
                    banner === ''
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50'
                  }`}
                >
                  <span className="text-[11px] font-medium text-[var(--text-primary)] sm:text-xs">No banner</span>
                  <span className="text-[9px] text-[var(--text-muted)] sm:text-[10px]">Default clean header</span>
                </button>

                {[...PROFILE_BANNERS]
                  .sort((a, b) => {
                    const rank = (x: typeof a) => {
                      const info = getItemStoreInfo('banner', x.id)
                      const owned = x.id === currentBanner || ownedSet.has(info.key)
                      if (!owned && info.notForSale) return 2
                      if (!owned && info.discountPct > 0 && info.finalPrice > 0) return 0
                      return 1
                    }
                    return rank(a) - rank(b)
                  })
                  .map((bn) => {
                  const active = banner === bn.id
                  return (
                    <button
                      key={bn.id}
                      type="button"
                      onClick={() => setBanner(bn.id)}
                      className={`group relative h-20 overflow-hidden rounded-xl border-2 transition-colors sm:h-28 ${
                        active
                          ? 'border-[var(--accent)]'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img
                        src={bn.src}
                        alt={bn.name}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      {bn.limitedTime && (
                        <span className="pointer-events-none absolute top-2 left-2 rounded-md border border-white/20 bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[#fbbf24] uppercase backdrop-blur-sm">
                          Limited Time
                        </span>
                      )}
                      {active && bannerColor && (
                        <>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{ backgroundColor: bannerColor, mixBlendMode: 'color', opacity: 0.85 }}
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{ backgroundColor: bannerColor, mixBlendMode: 'multiply', opacity: 0.35 }}
                          />
                        </>
                      )}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pt-6 pb-2">
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-white">
                            {bn.name}
                          </span>
                          {(() => {
                            const info = getItemStoreInfo('banner', bn.id)
                            const owned = bn.id === currentBanner || ownedSet.has(info.key)
                            if (!owned && info.notForSale) {
                              return (
                                <span className="block truncate text-[9px] text-white/75">
                                  {info.reason}
                                </span>
                              )
                            }
                            return null
                          })()}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {(() => {
                            const info = getItemStoreInfo('banner', bn.id)
                            const owned = bn.id === currentBanner || ownedSet.has(info.key)
                            if (owned) return null
                            if (info.notForSale) {
                              return (
                                <span className="inline-flex items-center gap-1 rounded border border-white/25 bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white/85 uppercase leading-none backdrop-blur-sm">
                                  <Lock className="h-2.5 w-2.5" />
                                  Off sale
                                </span>
                              )
                            }
                            if (info.finalPrice <= 0) return null
                            return (
                              <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/65 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white leading-none backdrop-blur-sm">
                                <img src="/images/hex-token.png" alt="" className="h-3 w-3 shrink-0 object-contain" />
                                {info.discountPct > 0 && (
                                  <span className="font-normal text-white/55 line-through">
                                    {info.basePrice}
                                  </span>
                                )}
                                <span>{info.finalPrice.toLocaleString()}</span>
                                {info.discountPct > 0 && (
                                  <span className="text-emerald-400">-{info.discountPct}%</span>
                                )}
                              </span>
                            )
                          })()}
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setBackground('')}
                  className={`group relative flex h-24 flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left transition-colors sm:h-28 sm:p-3.5 ${
                    background === ''
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                      : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">None</span>
                    {background === '' && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Default clean solid background
                  </span>
                </button>

                {[...PROFILE_BACKGROUNDS]
                  .sort((a, b) => {
                    const rank = (x: typeof a) => {
                      const info = getItemStoreInfo('bg', x.id)
                      const owned = x.id === currentBgParsed.id || ownedSet.has(info.key)
                      if (!owned && info.notForSale) return 2
                      if (!owned && info.discountPct > 0 && info.finalPrice > 0) return 0
                      return 1
                    }
                    return rank(a) - rank(b)
                  })
                  .map((bg) => {
                  const active = activeBgParsed.id === bg.id
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBackground(formatBackgroundValue(bg.id, activeBgParsed.variant))}
                      className={`group relative flex h-24 flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left transition-colors sm:h-28 sm:p-3.5 ${
                        active
                          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img
                        src={bg.previewSrc}
                        alt={bg.name}
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/25"
                      />
                      <div className="relative z-10 flex w-full items-center justify-end gap-1.5">
                        {(() => {
                          const info = getItemStoreInfo('bg', bg.id)
                          const owned = bg.id === currentBgParsed.id || ownedSet.has(info.key)
                          if (owned) return null
                          if (info.notForSale) {
                            return (
                              <span className="inline-flex items-center gap-1 rounded border border-white/25 bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white/85 uppercase leading-none backdrop-blur-sm">
                                <Lock className="h-2.5 w-2.5" />
                                Off sale
                              </span>
                            )
                          }
                          if (info.finalPrice <= 0) return null
                          return (
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-white leading-none backdrop-blur-sm sm:px-2 sm:text-[10px]">
                              <img src="/images/hex-token.png" alt="" className="h-2.5 w-2.5 shrink-0 object-contain sm:h-3 sm:w-3" />
                              {info.discountPct > 0 && (
                                <span className="font-normal text-white/55 line-through">
                                  {info.basePrice}
                                </span>
                              )}
                              <span>{info.finalPrice.toLocaleString()}</span>
                              {info.discountPct > 0 && (
                                <span className="text-emerald-400">-{info.discountPct}%</span>
                              )}
                            </span>
                          )
                        })()}
                        {active && (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>

                      <div className="relative z-10 w-full min-w-0">
                        <div className="truncate text-xs font-semibold leading-tight text-white">
                          {bg.name}
                        </div>
                        {(() => {
                          const info = getItemStoreInfo('bg', bg.id)
                          const owned = bg.id === currentBgParsed.id || ownedSet.has(info.key)
                          const desc = !owned && info.notForSale ? info.reason : bg.description
                          const isLong = desc.length > 22
                          if (!isLong) {
                            return (
                              <div className="mt-0.5 truncate text-[10px] leading-tight text-white/80 sm:text-[11px]">
                                {desc}
                              </div>
                            )
                          }
                          return (
                            <div
                              className="mt-0.5 overflow-hidden whitespace-nowrap text-[10px] leading-tight text-white/80 sm:text-[11px]"
                              style={{
                                maskImage:
                                  'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
                                WebkitMaskImage:
                                  'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
                              }}
                            >
                              <div
                                className="animate-daily-marquee whitespace-nowrap"
                                style={{ animationDuration: `${Math.max(8, desc.length * 0.28)}s` }}
                              >
                                <span className="pr-8">{desc}</span>
                                <span className="pr-8" aria-hidden="true">
                                  {desc}
                                </span>
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {error && (
            <p className="mt-3 rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#ef4444]">
              {error}
            </p>
          )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-5 py-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            {hasBlocked ? (
              <span className="text-[#ef4444]">
                {blockedItems[0].label}: {blockedItems[0].reason}
              </span>
            ) : totalCost > 0 ? (
              canAfford ? (
                <span>
                  Unlocking {pendingPurchases.map((x) => x.label).join(', ')} for{' '}
                  <strong className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                    <img src="/images/hex-token.png" alt="" className="h-3 w-3 shrink-0 object-contain" />
                    {totalCost.toLocaleString()} Hex
                  </strong>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#ef4444]">
                  Need
                  <img src="/images/hex-token.png" alt="" className="h-3 w-3 shrink-0 object-contain" />
                  {(totalCost - wallet.hexTokens).toLocaleString()} more Hex Tokens to unlock
                </span>
              )
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-[var(--border)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || hasBlocked || (totalCost > 0 && !canAfford)}
              onClick={() => void handleSave()}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? (
                <span>Saving…</span>
              ) : hasBlocked ? (
                <span>Unavailable</span>
              ) : totalCost > 0 ? (
                canAfford ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Unlock &amp; save ·</span>
                    <img src="/images/hex-token.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                    <span>{totalCost.toLocaleString()}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Need</span>
                    <img src="/images/hex-token.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                    <span>{totalCost.toLocaleString()} Hex</span>
                  </span>
                )
              ) : (
                <span>Save style</span>
              )}
            </button>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  )
}
