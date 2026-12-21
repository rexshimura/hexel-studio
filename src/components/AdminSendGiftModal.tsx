import { useState } from 'react'
import { CheckCircle2, Gift, Loader2, X } from 'lucide-react'
import type { AdminUserRecord } from '@/io/adminAndFeedback'
import { sendGiftNotification, type GiftKind } from '@/io/notificationsAndProfiles'
import {
  PROFILE_BACKGROUNDS,
  PROFILE_BANNERS,
  getBorderOverlayStyle,
  useBorderConfig,
} from '@/utils/profileCosmetics'

interface AdminSendGiftModalProps {
  recipient: AdminUserRecord
  onClose: () => void
}

export function AdminSendGiftModal({ recipient, onClose }: AdminSendGiftModalProps) {
  const { borders, transforms } = useBorderConfig()

  const [kind, setKind] = useState<GiftKind>('tokens')
  const [amount, setAmount] = useState('100')
  const [selectedBorderId, setSelectedBorderId] = useState(borders[0]?.id || 'santa-hat')
  const [selectedBannerId, setSelectedBannerId] = useState(PROFILE_BANNERS[1]?.id || 'curse')
  const [selectedBgId, setSelectedBgId] = useState(PROFILE_BACKGROUNDS[0]?.id || 'particle-rays')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentLabel, setSentLabel] = useState('')

  const handleSend = async () => {
    setError(null)
    let giftName = ''
    let giftItemId = ''
    let giftItemKey = ''
    let giftAmount = 0

    if (kind === 'tokens') {
      const num = Math.round(Number(amount))
      if (!Number.isFinite(num) || num <= 0 || num > 1000000) {
        setError('Enter a valid token amount between 1 and 1,000,000.')
        return
      }
      giftAmount = num
      giftName = `${num.toLocaleString()} Hex Tokens`
    } else if (kind === 'border') {
      const def = borders.find((b) => b.id === selectedBorderId)
      if (!def) {
        setError('Please select an avatar border.')
        return
      }
      giftItemId = def.id
      giftItemKey = `border:${def.id}`
      giftName = `${def.name} Border`
    } else if (kind === 'banner') {
      const def = PROFILE_BANNERS.find((b) => b.id === selectedBannerId)
      if (!def) {
        setError('Please select a banner.')
        return
      }
      giftItemId = def.id
      giftItemKey = `banner:${def.id}`
      giftName = `${def.name} Banner`
    } else {
      const def = PROFILE_BACKGROUNDS.find((b) => b.id === selectedBgId)
      if (!def) {
        setError('Please select a background.')
        return
      }
      giftItemId = def.id
      giftItemKey = `bg:${def.id}`
      giftName = `${def.name} Background`
    }

    setSending(true)
    try {
      await sendGiftNotification({
        recipientUid: recipient.uid,
        giftKind: kind,
        giftName,
        giftItemId,
        giftItemKey,
        giftAmount,
        message,
      })
      setSentLabel(giftName)
      setSent(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send gift. Make sure updated firestore.rules are published.'
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="animate-modal-backdrop-in fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className="animate-modal-pop-in relative w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Send Gift from Hexel
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close gift modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#22c55e]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              Gift sent!
            </h3>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{sentLabel}</span> has been
              delivered to <span className="font-semibold text-[var(--text-primary)]">{recipient.name}</span>&apos;s
              System notifications.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 h-9 rounded-lg bg-[var(--accent)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            {/* Recipient */}
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
              {recipient.photoURL ? (
                <img
                  src={recipient.photoURL}
                  alt={recipient.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-white">
                  {recipient.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {recipient.name}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {recipient.email || recipient.uid}
                </div>
              </div>
            </div>

            {/* Gift type selector */}
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-1">
              {(
                [
                  { id: 'tokens', label: 'Hex Tokens' },
                  { id: 'border', label: 'Border' },
                  { id: 'banner', label: 'Banner' },
                  { id: 'background', label: 'Background' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setKind(opt.id)
                    setError(null)
                  }}
                  className={`h-8 rounded-md text-[11px] font-semibold transition-colors ${
                    kind === opt.id
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Gift item picker */}
            {kind === 'tokens' && (
              <div className="space-y-2">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  Token Amount
                </label>
                <div className="relative flex items-center">
                  <img
                    src="/images/hex-token.png"
                    alt=""
                    className="pointer-events-none absolute left-3 h-4 w-4 object-contain"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm font-semibold tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[50, 100, 300, 599, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(String(preset))}
                      className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                    >
                      +{preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {kind === 'border' && (
              <div className="grid max-h-52 grid-cols-4 gap-2 overflow-y-auto pr-1">
                {borders.map((b) => {
                  const active = selectedBorderId === b.id
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBorderId(b.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="relative h-10 w-10">
                        <div className="h-full w-full rounded-full bg-[var(--bg-active)]" />
                        <img
                          src={b.src}
                          alt={b.name}
                          draggable={false}
                          style={getBorderOverlayStyle(b, transforms)}
                          className="pointer-events-none absolute max-w-none select-none"
                        />
                      </div>
                      <span className="line-clamp-1 text-[10px] font-medium text-[var(--text-primary)]">
                        {b.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {kind === 'banner' && (
              <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto pr-1">
                {PROFILE_BANNERS.map((b) => {
                  const active = selectedBannerId === b.id
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBannerId(b.id)}
                      className={`overflow-hidden rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img src={b.src} alt={b.name} className="h-16 w-full object-cover" />
                      <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                        {b.name}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {kind === 'background' && (
              <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto pr-1">
                {PROFILE_BACKGROUNDS.map((bg) => {
                  const active = selectedBgId === bg.id
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setSelectedBgId(bg.id)}
                      className={`overflow-hidden rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img src={bg.previewSrc} alt={bg.name} className="h-16 w-full object-cover" />
                      <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                        {bg.name}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Optional message */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <label className="font-medium">Note (optional)</label>
                <span className="tabular-nums text-[var(--text-muted)]">{message.length}/160</span>
              </div>
              <input
                type="text"
                maxLength={160}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Thanks for creating with Hexel!"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11px] text-[#ef4444]">
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[var(--border)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend()}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Sending…</span>
                  </>
                ) : (
                  <>
                    <Gift className="h-3.5 w-3.5" />
                    <span>Send Gift</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
