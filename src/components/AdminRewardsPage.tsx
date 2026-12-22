import { useEffect, useState } from 'react'
import { Check, Gift, Loader2 } from 'lucide-react'
import { GlideSelect } from '@/components/GlideSelect'
import {
  DEFAULT_DAILY_REWARDS,
  DEFAULT_DAY_GIFTS,
  getDailyRewardsConfig,
  saveDailyRewardsConfig,
  type Day7GiftConfig,
  type Day7GiftKind,
} from '@/io/dailyRewards'
import {
  PROFILE_BACKGROUNDS,
  PROFILE_BANNERS,
  useBorderConfig,
} from '@/utils/profileCosmetics'

export function AdminRewardsPage() {
  const { borders } = useBorderConfig()
  const [enabled, setEnabled] = useState(DEFAULT_DAILY_REWARDS.enabled)
  const [days, setDays] = useState<string[]>(DEFAULT_DAILY_REWARDS.days.map(String))
  const [dayGifts, setDayGifts] = useState<Day7GiftConfig[]>(
    DEFAULT_DAY_GIFTS.map((g) => ({ ...g }))
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getDailyRewardsConfig()
      .then((cfg) => {
        setEnabled(cfg.enabled)
        setDays(cfg.days.map(String))
        if (cfg.dayGifts && cfg.dayGifts.length === 7) {
          setDayGifts(cfg.dayGifts.map((g) => ({ ...g })))
        }
      })
      .finally(() => setLoading(false))
  }, [])

  const getItemOptions = (kind: Day7GiftKind) => {
    if (kind === 'border') return borders.map((b) => ({ id: b.id, name: b.name, image: b.src }))
    if (kind === 'banner')
      return PROFILE_BANNERS.filter((b) => b.id !== 'none').map((b) => ({
        id: b.id,
        name: b.name,
        image: b.src,
      }))
    if (kind === 'background')
      return PROFILE_BACKGROUNDS.map((b) => ({ id: b.id, name: b.name, image: b.previewSrc }))
    return []
  }

  const updateDayGift = (idx: number, patch: Partial<Day7GiftConfig>) => {
    setDayGifts((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)))
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const numericDays = days.map((v, i) => {
        const n = Math.round(Number(v))
        return Number.isFinite(n) && n >= 0 ? Math.min(100_000, n) : DEFAULT_DAILY_REWARDS.days[i]
      })
      const cleanedGifts: Day7GiftConfig[] = dayGifts.map((g, i) => {
        if (g.kind === 'tokens') {
          return {
            kind: 'tokens',
            day: i + 1,
            ...(g.label?.trim() ? { label: g.label.trim().slice(0, 80) } : {}),
          }
        }
        const opts = getItemOptions(g.kind)
        const itemId = g.itemId || opts[0]?.id || ''
        const autoName = opts.find((o) => o.id === itemId)?.name || ''
        return {
          kind: g.kind,
          day: i + 1,
          ...(itemId ? { itemId } : {}),
          ...(g.label?.trim() || autoName
            ? { label: (g.label?.trim() || autoName).slice(0, 80) }
            : {}),
        }
      })

      const next = await saveDailyRewardsConfig({
        enabled,
        days: numericDays,
        dayGifts: cleanedGifts,
        day7Gift: cleanedGifts[6],
      })
      setEnabled(next.enabled)
      setDays(next.days.map(String))
      if (next.dayGifts) setDayGifts(next.dayGifts.map((g) => ({ ...g })))
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2200)
    } catch (err) {
      console.error('[AdminRewardsPage] saveDailyRewardsConfig failed:', err)
      const detail =
        err && typeof err === 'object'
          ? [
              'code' in err && typeof err.code === 'string' ? err.code : '',
              'message' in err && typeof err.message === 'string' ? err.message : '',
            ]
              .filter(Boolean)
              .join(': ')
          : ''
      setError(
        detail
          ? `Could not save rewards (${detail}).`
          : 'Could not save rewards. Make sure updated firestore.rules are published.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              7-Day Login Rewards
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                enabled
                  ? 'bg-[#22c55e]/15 text-[#22c55e]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
              }`}
            >
              {enabled ? 'Enabled' : 'Paused'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Configure the reward type, Hex Token bonus, and item preview for each day individually.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => setEnabled((v) => !v)}
            className={`h-8 rounded-lg border px-3 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
              enabled
                ? 'border-[#ef4444]/35 bg-[#ef4444]/10 text-[#ef4444] hover:bg-[#ef4444]/20'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {enabled ? 'Pause' : 'Enable'}
          </button>
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => void handleSave()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saved ? (
              <Check className="h-3.5 w-3.5" />
            ) : null}
            <span>{saving ? 'Saving…' : saved ? 'Saved' : 'Save all rewards'}</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-xs text-[#ef4444]">
          {error}
        </p>
      )}

      {/* Per-day reward editor cards */}
      <div className="grid gap-3">
        {days.map((val, i) => {
          const gift = dayGifts[i] ?? { kind: 'tokens' as const }
          const opts = getItemOptions(gift.kind)
          const activeItemId = gift.kind === 'tokens' ? '' : gift.itemId || opts[0]?.id || ''
          const activeItem = opts.find((o) => o.id === activeItemId) ?? null
          const isDay7 = i === 6
          const numVal = Math.max(0, Math.round(Number(val)) || 0)

          return (
            <div
              key={i}
              className={`rounded-xl border p-4 transition-colors ${
                isDay7
                  ? 'border-[var(--accent)]/50 bg-[var(--bg-panel)]'
                  : 'border-[var(--border)] bg-[var(--bg-panel)]'
              }`}
            >
              <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
                {/* Preview + Day label */}
                <div className="flex items-center gap-3 lg:col-span-3">
                  {gift.kind === 'tokens' ? (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                      <img src="/images/hex-token.png" alt="Hex Tokens" className="h-7 w-7 object-contain" />
                    </div>
                  ) : gift.kind === 'border' ? (
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)]">
                      <span className="h-8 w-8 rounded-full bg-[var(--border-strong)]" />
                      {activeItem?.image && (
                        <img
                          src={activeItem.image}
                          alt={activeItem.name}
                          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-contain"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-surface)]">
                      {activeItem?.image && (
                        <img
                          src={activeItem.image}
                          alt={activeItem.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold tracking-wide text-[var(--text-primary)] uppercase">
                        Day {i + 1}
                      </span>
                      {isDay7 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)] uppercase">
                          <Gift className="h-2.5 w-2.5" />
                          Grand
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {gift.label?.trim() ||
                        (gift.kind === 'tokens'
                          ? `${numVal.toLocaleString()} Hex Tokens`
                          : activeItem?.name || 'Select item')}
                    </p>
                  </div>
                </div>

                {/* Gift Type */}
                <div className="lg:col-span-2">
                  <span className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                    Type
                  </span>
                  <GlideSelect<Day7GiftKind>
                    value={gift.kind}
                    disabled={loading || saving}
                    ariaLabel={`Day ${i + 1} reward type`}
                    options={[
                      { value: 'tokens', label: 'Hex Tokens' },
                      { value: 'border', label: 'Avatar Border' },
                      { value: 'banner', label: 'Banner' },
                      { value: 'background', label: 'Background' },
                    ]}
                    onChange={(nextKind) => {
                      const nextOpts = getItemOptions(nextKind)
                      updateDayGift(i, {
                        kind: nextKind,
                        itemId: nextOpts[0]?.id ?? '',
                        label: '',
                      })
                    }}
                  />
                </div>

                {/* Item selector */}
                <div className="lg:col-span-3">
                  <span className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                    {gift.kind === 'tokens' ? 'Custom label (optional)' : 'Item'}
                  </span>
                  {gift.kind === 'tokens' ? (
                    <input
                      type="text"
                      maxLength={80}
                      disabled={loading || saving}
                      value={gift.label ?? ''}
                      onChange={(e) => updateDayGift(i, { label: e.target.value })}
                      placeholder="e.g. Starter Bonus"
                      className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)]"
                    />
                  ) : (
                    <GlideSelect
                      value={activeItemId}
                      disabled={loading || saving}
                      ariaLabel={`Day ${i + 1} reward item`}
                      menuClassName="w-60"
                      options={opts.map((item) => ({
                        value: item.id,
                        label: item.name,
                        avatar: item.image,
                      }))}
                      onChange={(nextId) => updateDayGift(i, { itemId: nextId })}
                    />
                  )}
                </div>

                {/* Display Label (for cosmetic gifts) */}
                <div className="lg:col-span-2">
                  <span className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                    Label
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    disabled={loading || saving || gift.kind === 'tokens'}
                    value={gift.kind === 'tokens' ? '' : gift.label ?? ''}
                    onChange={(e) => updateDayGift(i, { label: e.target.value })}
                    placeholder={gift.kind === 'tokens' ? '—' : activeItem?.name || 'Optional'}
                    className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] disabled:opacity-45"
                  />
                </div>

                {/* Hex Tokens amount */}
                <div className="lg:col-span-2">
                  <span className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                    {gift.kind === 'tokens' ? 'Hex Tokens' : 'Bonus Hex'}
                  </span>
                  <div className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5">
                    <img src="/images/hex-token.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      disabled={loading || saving}
                      value={val}
                      onChange={(e) => {
                        const next = days.slice()
                        next[i] = e.target.value
                        setDays(next)
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-semibold tabular-nums text-[var(--text-primary)] outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
