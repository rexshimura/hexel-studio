import { useEffect, useMemo, useState } from 'react'
import { Ban, Check, LayoutGrid, LayoutList, RotateCcw, Save } from 'lucide-react'
import {
  AVATAR_BORDERS,
  PROFILE_BACKGROUNDS,
  PROFILE_BANNERS,
  cosmeticItemKey,
  getDiscountedPrice,
  type AvatarBorderDef,
  type BorderConfigData,
  type ItemStoreMeta,
} from '@/utils/profileCosmetics'
import { getBorderConfig, saveBorderConfig } from '@/io/notificationsAndProfiles'

type FilterKind = 'all' | 'border' | 'banner' | 'bg'

interface ManagedItem {
  kind: 'border' | 'banner' | 'bg'
  id: string
  priceKey: string
  name: string
  subtitle: string
  previewSrc: string
  defaultPrice: number
}

function sameMeta(a?: ItemStoreMeta, b?: ItemStoreMeta): boolean {
  return (
    (a?.discountPct ?? 0) === (b?.discountPct ?? 0) &&
    Boolean(a?.notForSale) === Boolean(b?.notForSale) &&
    (a?.reason ?? '') === (b?.reason ?? '')
  )
}

export function AdminAssetManagement() {
  const [config, setConfig] = useState<BorderConfigData>({
    transforms: {},
    customBorders: [],
    hiddenBorderIds: [],
    borderPrices: {},
    itemMeta: {},
  })
  const [savedPrices, setSavedPrices] = useState<Record<string, number>>({})
  const [draftPrices, setDraftPrices] = useState<Record<string, number>>({})
  const [savedMeta, setSavedMeta] = useState<Record<string, ItemStoreMeta>>({})
  const [draftMeta, setDraftMeta] = useState<Record<string, ItemStoreMeta>>({})
  const [filter, setFilter] = useState<FilterKind>('all')
  const [viewMode, setViewMode] = useState<'rows' | 'cards'>('rows')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const remote = await getBorderConfig()
        if (!alive) return
        setConfig(remote)
        setSavedPrices(remote.borderPrices)
        setDraftPrices(remote.borderPrices)
        setSavedMeta(remote.itemMeta)
        setDraftMeta(remote.itemMeta)
      } catch {
        // silent fallback
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const allItems = useMemo<ManagedItem[]>(() => {
    const borders: AvatarBorderDef[] = [...AVATAR_BORDERS, ...config.customBorders]
    const borderItems: ManagedItem[] = borders.map((b) => ({
      kind: 'border',
      id: b.id,
      priceKey: cosmeticItemKey('border', b.id),
      name: b.name,
      subtitle: `Border · ${b.category}`,
      previewSrc: b.src,
      defaultPrice: 0,
    }))
    const bannerItems: ManagedItem[] = PROFILE_BANNERS.map((bn) => ({
      kind: 'banner',
      id: bn.id,
      priceKey: cosmeticItemKey('banner', bn.id),
      name: bn.name,
      subtitle: bn.price === 0 ? 'Banner · Default' : 'Banner',
      previewSrc: bn.src,
      defaultPrice: bn.price,
    }))
    const bgItems: ManagedItem[] = PROFILE_BACKGROUNDS.map((bg) => ({
      kind: 'bg',
      id: bg.id,
      priceKey: cosmeticItemKey('bg', bg.id),
      name: bg.name,
      subtitle: 'Background · Animated',
      previewSrc: bg.previewSrc,
      defaultPrice: bg.price,
    }))
    return [...borderItems, ...bannerItems, ...bgItems]
  }, [config.customBorders])

  const getEffectivePrice = (item: ManagedItem, map: Record<string, number>): number => {
    if (typeof map[item.priceKey] === 'number') return map[item.priceKey]
    if (item.kind === 'border' && typeof map[item.id] === 'number') return map[item.id]
    return item.defaultPrice
  }

  const getMeta = (item: ManagedItem, map: Record<string, ItemStoreMeta>): ItemStoreMeta =>
    map[item.priceKey] ?? {}

  const filteredItems = useMemo(
    () => (filter === 'all' ? allItems : allItems.filter((x) => x.kind === filter)),
    [allItems, filter]
  )

  const dirtyCount = useMemo(
    () =>
      allItems.filter(
        (it) =>
          getEffectivePrice(it, draftPrices) !== getEffectivePrice(it, savedPrices) ||
          !sameMeta(draftMeta[it.priceKey], savedMeta[it.priceKey])
      ).length,
    [allItems, draftPrices, savedPrices, draftMeta, savedMeta]
  )

  const handleSetPrice = (item: ManagedItem, raw: number) => {
    const safe = Math.max(0, Math.min(1_000_000, Math.round(raw || 0)))
    setDraftPrices((prev) => ({ ...prev, [item.priceKey]: safe }))
    setSavedToast(false)
    setError(null)
  }

  const handlePatchMeta = (item: ManagedItem, patch: Partial<ItemStoreMeta>) => {
    setDraftMeta((prev) => {
      const curr = prev[item.priceKey] ?? {}
      const next: ItemStoreMeta = {
        ...curr,
        ...patch,
      }
      if (typeof next.discountPct === 'number') {
        next.discountPct = Math.max(0, Math.min(99, Math.round(next.discountPct)))
        if (next.discountPct <= 0) delete next.discountPct
      }
      if (!next.notForSale) {
        delete next.notForSale
      }
      if (!next.reason?.trim()) {
        delete next.reason
      }
      const copy = { ...prev }
      if (Object.keys(next).length === 0) {
        delete copy[item.priceKey]
      } else {
        copy[item.priceKey] = next
      }
      return copy
    })
    setSavedToast(false)
    setError(null)
  }

  const handleResetOne = (item: ManagedItem) => {
    setDraftPrices((prev) => {
      const next = { ...prev }
      delete next[item.priceKey]
      if (item.kind === 'border') delete next[item.id]
      return next
    })
    setDraftMeta((prev) => {
      const next = { ...prev }
      delete next[item.priceKey]
      return next
    })
    setSavedToast(false)
  }

  const handleResetAll = () => {
    setDraftPrices({})
    setDraftMeta({})
    setSavedToast(false)
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await saveBorderConfig({
        ...config,
        borderPrices: draftPrices,
        itemMeta: draftMeta,
      })
      setConfig(res)
      setSavedPrices(res.borderPrices)
      setDraftPrices(res.borderPrices)
      setSavedMeta(res.itemMeta)
      setDraftMeta(res.itemMeta)
      setSavedToast(true)
      window.setTimeout(() => setSavedToast(false), 2400)
    } catch (err) {
      const code = (err as { code?: string })?.code
      setError(
        code === 'permission-denied'
          ? 'Firestore denied writing config/borders. Publish the updated firestore.rules in Firebase Console.'
          : 'Could not save asset pricing settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-3 text-xs text-[var(--text-primary)]">
          {error}
        </div>
      )}

      {/* Top filter + view toggle + batch save bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] px-4 py-3">
        <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'border', label: 'Borders' },
              { id: 'banner', label: 'Banners' },
              { id: 'bg', label: 'Backgrounds' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                filter === t.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('rows')}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === 'rows'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="Row view"
              aria-label="Row view"
            >
              <LayoutList className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="Card view"
              aria-label="Card view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>

          {dirtyCount > 0 && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-400">
              {dirtyCount} unsaved
            </span>
          )}
          <button
            type="button"
            onClick={handleResetAll}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset defaults</span>
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {savedToast ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving…' : 'Save prices'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pricing list: Rows or grouped Cards */}
      {viewMode === 'rows' ? (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)]">
          <div className="divide-y divide-[var(--border)]">
            {filteredItems.map((item) => {
              const basePrice = getEffectivePrice(item, draftPrices)
              const savedPrice = getEffectivePrice(item, savedPrices)
              const meta = getMeta(item, draftMeta)
              const discountPct = meta.discountPct ?? 0
              const finalPrice = getDiscountedPrice(basePrice, discountPct)
              const notForSale = Boolean(meta.notForSale)
              const dirty =
                basePrice !== savedPrice || !sameMeta(meta, savedMeta[item.priceKey])

              return (
                <div
                  key={item.priceKey}
                  className={`flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)]/40 ${
                    notForSale ? 'bg-[var(--bg-app)]/40' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.kind === 'border' ? (
                        <div className="relative h-10 w-10 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg-app)] p-1">
                          <img
                            src={item.previewSrc}
                            alt={item.name}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <img
                          src={item.previewSrc}
                          alt={item.name}
                          className="h-10 w-20 shrink-0 rounded-lg border border-[var(--border)] object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </span>
                          {dirty && (
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Unsaved" />
                          )}
                          {notForSale && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#ef4444]/35 bg-[#ef4444]/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#ef4444] uppercase">
                              Not selling
                            </span>
                          )}
                          {!notForSale && discountPct > 0 && basePrice > 0 && (
                            <span className="rounded bg-[#16a34a]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#15803d]">
                              -{discountPct}%
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {item.subtitle}
                          {!notForSale && discountPct > 0 && basePrice > 0 && (
                            <span className="ml-2 tabular-nums">
                              · Final:{' '}
                              <strong className="text-[var(--text-primary)]">
                                {finalPrice.toLocaleString()}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!notForSale && finalPrice === 0 && (
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#15803d] uppercase">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#16a34a]" />
                          Free
                        </span>
                      )}

                      {/* Base Price */}
                      <div
                        className={`flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-2 py-1 ${
                          notForSale ? 'opacity-50' : ''
                        }`}
                        title="Base price in Hex Tokens"
                      >
                        <img
                          src="/images/hex-token.png"
                          alt=""
                          className="h-3.5 w-3.5 shrink-0 object-contain"
                        />
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          step="10"
                          value={basePrice}
                          onChange={(e) => handleSetPrice(item, Number(e.target.value))}
                          className="h-5 w-16 bg-transparent text-right text-xs font-semibold tabular-nums text-[var(--text-primary)] outline-none"
                          aria-label={`${item.name} base price in Hex Tokens`}
                        />
                      </div>

                      {/* Discount % */}
                      <div
                        className={`flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1 ${
                          notForSale || basePrice <= 0 ? 'opacity-50' : ''
                        }`}
                        title="Percentage discount (0–99%)"
                      >
                        <input
                          type="number"
                          min="0"
                          max="99"
                          step="5"
                          value={discountPct}
                          onChange={(e) =>
                            handlePatchMeta(item, { discountPct: Number(e.target.value) || 0 })
                          }
                          className="h-5 w-9 bg-transparent text-right text-xs font-semibold tabular-nums text-[var(--text-primary)] outline-none"
                          aria-label={`${item.name} discount percent`}
                        />
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">% off</span>
                      </div>

                      {/* Not selling toggle */}
                      <button
                        type="button"
                        onClick={() => handlePatchMeta(item, { notForSale: !notForSale })}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition-colors ${
                          notForSale
                            ? 'border-[#ef4444]/40 bg-[#ef4444]/10 text-[#ef4444]'
                            : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                        title={notForSale ? 'Resume selling this item' : 'Pause selling this item'}
                      >
                        <Ban className="h-3 w-3" />
                        <span>{notForSale ? 'Not selling' : 'Selling'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleResetOne(item)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        title={`Reset to default (${item.defaultPrice})`}
                        aria-label={`Reset ${item.name}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Custom reason input when Not selling */}
                  {notForSale && (
                    <div className="flex items-center gap-2 pl-0 sm:pl-[52px]">
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Reason:</span>
                      <input
                        type="text"
                        maxLength={80}
                        value={meta.reason ?? ''}
                        onChange={(e) => handlePatchMeta(item, { reason: e.target.value })}
                        placeholder="e.g. Limited Event Only, Seasonal Exclusive, Coming Soon…"
                        className="h-7 flex-1 max-w-md rounded-md border border-[var(--border)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-7 pb-6">
          {(
            [
              {
                kind: 'border' as const,
                title: 'Avatar Borders',
                gridClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
                previewClass: 'h-32',
              },
              {
                kind: 'banner' as const,
                title: 'Profile Banners',
                gridClass: 'grid-cols-1 md:grid-cols-2',
                previewClass: 'h-36',
              },
              {
                kind: 'bg' as const,
                title: 'Profile Backgrounds',
                gridClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
                previewClass: 'h-32',
              },
            ]
          )
            .filter((sec) => filter === 'all' || filter === sec.kind)
            .map((sec) => {
              const items = filteredItems.filter((it) => it.kind === sec.kind)
              if (items.length === 0) return null
              return (
                <section key={sec.kind} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                      {sec.title}
                    </h3>
                    <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                      {items.length}
                    </span>
                    <div className="h-px flex-1 bg-[var(--border)]" />
                  </div>

                  <div className={`grid gap-4 ${sec.gridClass}`}>
                    {items.map((item) => {
                      const basePrice = getEffectivePrice(item, draftPrices)
                      const savedPrice = getEffectivePrice(item, savedPrices)
                      const meta = getMeta(item, draftMeta)
                      const discountPct = meta.discountPct ?? 0
                      const finalPrice = getDiscountedPrice(basePrice, discountPct)
                      const notForSale = Boolean(meta.notForSale)
                      const dirty =
                        basePrice !== savedPrice || !sameMeta(meta, savedMeta[item.priceKey])

                      return (
                        <div
                          key={item.priceKey}
                          className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] transition-colors hover:border-[var(--border-strong)]"
                        >
                          <div
                            className={`relative flex items-center justify-center overflow-hidden border-b border-[var(--border)] bg-[var(--bg-app)] ${sec.previewClass}`}
                          >
                            {item.kind === 'border' ? (
                              <img
                                src={item.previewSrc}
                                alt={item.name}
                                className="h-24 w-24 object-contain"
                              />
                            ) : (
                              <img
                                src={item.previewSrc}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                            {notForSale ? (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded border border-[#ef4444]/40 bg-[var(--bg-panel)]/95 px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[#ef4444] uppercase backdrop-blur-sm">
                                <Ban className="h-2.5 w-2.5" />
                                Not selling
                              </span>
                            ) : discountPct > 0 && basePrice > 0 ? (
                              <span className="absolute top-2 left-2 rounded border border-[#16a34a]/40 bg-[var(--bg-panel)]/95 px-2 py-0.5 text-[9px] font-semibold text-[#15803d] backdrop-blur-sm">
                                -{discountPct}% · {finalPrice}
                              </span>
                            ) : finalPrice === 0 ? (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-panel)]/95 px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[var(--text-primary)] uppercase backdrop-blur-sm">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#16a34a]" />
                                Free
                              </span>
                            ) : null}
                            {dirty && (
                              <span
                                className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-amber-400"
                                title="Unsaved"
                              />
                            )}
                          </div>

                          <div className="space-y-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                  {item.name}
                                </div>
                                <div className="truncate text-[10px] text-[var(--text-muted)]">
                                  {item.subtitle}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleResetOne(item)}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                title={`Reset to default (${item.defaultPrice})`}
                                aria-label={`Reset ${item.name}`}
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            </div>

                            <div className="grid grid-cols-[1fr_auto] gap-1.5">
                              <div
                                className={`flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-2 py-1 ${
                                  notForSale ? 'opacity-50' : ''
                                }`}
                              >
                                <img
                                  src="/images/hex-token.png"
                                  alt=""
                                  className="h-3.5 w-3.5 shrink-0 object-contain"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  max="1000000"
                                  step="10"
                                  value={basePrice}
                                  onChange={(e) => handleSetPrice(item, Number(e.target.value))}
                                  className="h-5 w-full bg-transparent text-right text-xs font-semibold tabular-nums text-[var(--text-primary)] outline-none"
                                  aria-label={`${item.name} base price`}
                                />
                              </div>
                              <div
                                className={`flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-1 ${
                                  notForSale || basePrice <= 0 ? 'opacity-50' : ''
                                }`}
                                title="Discount %"
                              >
                                <input
                                  type="number"
                                  min="0"
                                  max="99"
                                  step="5"
                                  value={discountPct}
                                  onChange={(e) =>
                                    handlePatchMeta(item, {
                                      discountPct: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="h-5 w-8 bg-transparent text-right text-[11px] font-semibold tabular-nums text-[var(--text-primary)] outline-none"
                                  aria-label={`${item.name} discount percent`}
                                />
                                <span className="text-[10px] text-[var(--text-muted)]">%</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handlePatchMeta(item, { notForSale: !notForSale })}
                              className={`flex h-7 w-full items-center justify-center gap-1 rounded-md border text-[10px] font-semibold transition-colors ${
                                notForSale
                                  ? 'border-[#ef4444]/40 bg-[#ef4444]/10 text-[#ef4444]'
                                  : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Ban className="h-3 w-3" />
                              <span>{notForSale ? 'Not selling' : 'Selling'}</span>
                            </button>

                            {notForSale && (
                              <input
                                type="text"
                                maxLength={80}
                                value={meta.reason ?? ''}
                                onChange={(e) => handlePatchMeta(item, { reason: e.target.value })}
                                placeholder="Reason (e.g. Limited Event Only)"
                                className="h-7 w-full rounded-md border border-[var(--border)] bg-[var(--bg-app)] px-2 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
        </div>
      )}
    </div>
  )
}
