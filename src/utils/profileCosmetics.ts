import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'

export interface BorderTransform {
  /** Scale factor relative to the circular avatar size (e.g. 1.76 = 176%) */
  scale: number
  /** Horizontal offset in % of the circular avatar width */
  offsetX: number
  /** Vertical offset in % of the circular avatar height */
  offsetY: number
}

export type BorderTransformsMap = Record<string, BorderTransform>

export interface AvatarBorderDef {
  id: string
  name: string
  category: string
  src: string
  requiredBadge?: 'developer' | 'alpha'
  /** True for borders uploaded by admin from /admin */
  isCustom?: boolean
  /** Default scale factor relative to the circular avatar size */
  scale: number
  /** Default horizontal offset in % of the avatar width */
  offsetX?: number
  /** Default vertical offset in % of the avatar height */
  offsetY?: number
}

export interface ItemStoreMeta {
  /** Percentage discount 0..99 */
  discountPct?: number
  /** If true, item cannot be purchased right now */
  notForSale?: boolean
  /** Custom reason shown to users (e.g. "Limited Event Only") */
  reason?: string
}

export interface BorderConfigData {
  transforms: BorderTransformsMap
  customBorders: AvatarBorderDef[]
  hiddenBorderIds: string[]
  borderPrices: Record<string, number>
  itemMeta: Record<string, ItemStoreMeta>
}

export interface ProfileBannerDef {
  id: string
  name: string
  src: string
  /** Cost in Hex Tokens (0 = free) */
  price: number
  /** Marks the banner as a Limited Time seasonal item */
  limitedTime?: boolean
}

export interface ProfileBackgroundDef {
  id: string
  name: string
  description: string
  /** Preview screenshot image shown in the Customize modal card */
  previewSrc: string
  /** Cost in Hex Tokens (0 = free) */
  price: number
  /** Optional default % discount before any admin override (0..99) */
  defaultDiscountPct?: number
}

export type BackgroundColorVariant = 'default' | 'purple' | 'red' | 'gold' | 'blue' | 'bw'

export const BACKGROUND_COLOR_VARIANTS: {
  id: BackgroundColorVariant
  label: string
  swatch: string
}[] = [
  { id: 'default', label: 'Default', swatch: 'linear-gradient(135deg, #64748b, #cbd5e1)' },
  { id: 'purple', label: 'Purple Hue', swatch: '#a855f7' },
  { id: 'red', label: 'Red Hue', swatch: '#ef4444' },
  { id: 'gold', label: 'Gold Hue', swatch: '#f59e0b' },
  { id: 'blue', label: 'Blue Hue', swatch: '#3b82f6' },
  { id: 'bw', label: 'Black & White', swatch: 'linear-gradient(135deg, #18181b 50%, #f4f4f5 50%)' },
]

const VALID_BG_VARIANTS = new Set<BackgroundColorVariant>([
  'default',
  'purple',
  'red',
  'gold',
  'blue',
  'bw',
])

export function parseBackgroundValue(raw: string): {
  id: string
  variant: BackgroundColorVariant
} {
  if (!raw) return { id: '', variant: 'default' }
  const idx = raw.indexOf(':')
  if (idx === -1) return { id: raw, variant: 'default' }
  const id = raw.slice(0, idx)
  const v = raw.slice(idx + 1) as BackgroundColorVariant
  return {
    id,
    variant: VALID_BG_VARIANTS.has(v) ? v : 'default',
  }
}

export function formatBackgroundValue(id: string, variant: BackgroundColorVariant): string {
  if (!id) return ''
  return variant === 'default' ? id : `${id}:${variant}`
}

export const AVATAR_BORDERS: AvatarBorderDef[] = [
  { id: 'santa-hat', name: 'Santa Hat', category: 'Christmas', src: '/borders/santa-hat.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'reindeer', name: 'Reindeer', category: 'Christmas', src: '/borders/reindeer.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'elf', name: 'Elf', category: 'Christmas', src: '/borders/elf.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'festive-berries', name: 'Festive Berries', category: 'Christmas', src: '/borders/festive-berries.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'snowflake', name: 'Snowflake', category: 'Christmas', src: '/borders/snowflake.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'festive-candy', name: 'Festive Candy', category: 'Christmas', src: '/borders/festive-candy.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'fairy-lights', name: 'Fairy Lights', category: 'Christmas', src: '/borders/fairy-lights.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'pumpkin', name: 'Halloween Pumpkin', category: 'Halloween', src: '/borders/pumpkin.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'spooky', name: 'Spooky', category: 'Halloween', src: '/borders/spooky.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'developer', name: 'Developer', category: 'Exclusive', src: '/borders/developer.png', requiredBadge: 'developer', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'alpha', name: 'Alpha User', category: 'Exclusive', src: '/borders/alpha.png', requiredBadge: 'alpha', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'neon-gamer', name: 'Neon Gamer', category: 'Theme', src: '/borders/neon-gamer.png', scale: 1.76, offsetX: 0, offsetY: 0 },
  { id: 'golden-flora', name: 'Golden Flora', category: 'Theme', src: '/borders/golden-flora.png', scale: 1.76, offsetX: 0, offsetY: 0 },
]

export const DEFAULT_PROFILE_BANNER: ProfileBannerDef = {
  id: 'hexel-default',
  name: 'Hexel Default',
  src: '/banners/hexel-default.png',
  price: 0,
}

export const PROFILE_BANNERS: ProfileBannerDef[] = [
  DEFAULT_PROFILE_BANNER,
  { id: 'hexel', name: 'Hexel', src: '/banners/hexel.png', price: 0 },
  { id: 'festive-green', name: 'Festive Green', src: '/banners/festive-green.png', price: 300, limitedTime: true },
  { id: 'festive-red', name: 'Festive Red', src: '/banners/festive-red.png', price: 300, limitedTime: true },
  { id: 'curse', name: 'Curse', src: '/banners/curse.png', price: 300 },
  { id: 'gothic', name: 'Gothic', src: '/banners/gothic.png', price: 300 },
  { id: 'sharpness', name: 'Sharpness', src: '/banners/sharpness.png', price: 300 },
  { id: 'viel', name: 'Viel', src: '/banners/viel.png', price: 300 },
  { id: 'all-at-once', name: 'All At Once', src: '/banners/all-at-once.png', price: 300 },
  { id: 'botany', name: 'Botany', src: '/banners/botany.png', price: 300 },
  { id: 'brut-blue', name: 'Brut Blue', src: '/banners/brut-blue.png', price: 300 },
  { id: 'brut-green', name: 'Brut Green', src: '/banners/brut-green.png', price: 300 },
  { id: 'equal', name: 'Equal', src: '/banners/equal.png', price: 300 },
  { id: 'fading-winter', name: 'Fading Winter', src: '/banners/fading-winter.png', price: 300 },
  { id: 'hashed', name: 'Hashed', src: '/banners/hashed.png', price: 300 },
  { id: 'jolly', name: 'Jolly', src: '/banners/jolly.png', price: 300 },
  { id: 'old-note', name: 'Old Note', src: '/banners/old-note.png', price: 300 },
  { id: 'punk-hazard', name: 'Punk Hazard', src: '/banners/punk-hazard.png', price: 300 },
  { id: 'retro-neko', name: 'Retro Neko', src: '/banners/retro-neko.png', price: 300 },
  { id: 'retro-neo', name: 'Retro Neo', src: '/banners/retro-neo.png', price: 300 },
  { id: 'snow-meimei', name: 'Snow Meimei', src: '/banners/snow-meimei.png', price: 300 },
  { id: 'spring', name: 'Spring', src: '/banners/spring.png', price: 300 },
  { id: 'strategy', name: 'Strategy', src: '/banners/strategy.png', price: 300 },
  { id: 'tranquil', name: 'Tranquil', src: '/banners/tranquil.png', price: 300 },
  { id: 'up-above', name: 'Up Above', src: '/banners/up-above.png', price: 300 },
  { id: 'white-lily', name: 'White Lily', src: '/banners/white-lily.png', price: 300 },
]

export const PROFILE_BACKGROUNDS: ProfileBackgroundDef[] = [
  {
    id: 'particle-rays',
    name: 'Particle Rays',
    description: 'Crimson volumetric rays & sparks',
    previewSrc: '/backgrounds/particle-rays.jpg',
    price: 599,
  },
  {
    id: 'heatwave',
    name: 'Heatwave',
    description: 'Shimmering concentric aurora waves',
    previewSrc: '/backgrounds/heatwave.jpg',
    price: 599,
  },
  {
    id: 'ghost-fibers',
    name: 'Ghost Fibers',
    description: 'Flowing violet ethereal strands',
    previewSrc: '/backgrounds/ghost-fibers.jpg',
    price: 599,
  },
  {
    id: 'holo-mosaic',
    name: 'Holo Mosaic',
    description: 'Silver liquid glass mosaic tiles',
    previewSrc: '/backgrounds/holo-mosaic.jpg',
    price: 599,
  },
  {
    id: 'lightfall',
    name: 'Lightfall',
    description: 'Falling starlight streaks in motion',
    previewSrc: '/backgrounds/lightfall.jpg',
    price: 599,
  },
  {
    id: 'magic-rings',
    name: 'Magic Rings',
    description: 'Pulsing luminous concentric rings',
    previewSrc: '/backgrounds/magic-rings.jpg',
    price: 599,
  },
  {
    id: 'grid-scan',
    name: 'Grid Scan',
    description: 'Perspective cyber grid & scan beam',
    previewSrc: '/backgrounds/grid-scan.jpg',
    price: 599,
  },
  {
    id: 'beams',
    name: 'Beams',
    description: 'Sleek undulating volumetric beams',
    previewSrc: '/backgrounds/beams.jpg',
    price: 599,
  },
  {
    id: 'prismatic-burst',
    name: 'Prismatic Burst',
    description: 'Radiant rotating prism light rays',
    previewSrc: '/backgrounds/prismatic-burst.jpg',
    price: 599,
  },
  {
    id: 'pixel-snow',
    name: 'Pixel Snow',
    description: 'Falling retro pixel snowflakes',
    previewSrc: '/backgrounds/pixel-snow.png',
    price: 599,
    defaultDiscountPct: 90,
  },
]

export const AVATAR_BORDER_MAP = new Map(AVATAR_BORDERS.map((b) => [b.id, b]))
export const PROFILE_BANNER_MAP = new Map(PROFILE_BANNERS.map((b) => [b.id, b]))
export const PROFILE_BACKGROUND_MAP = new Map(PROFILE_BACKGROUNDS.map((b) => [b.id, b]))

const STORAGE_KEY = 'hexel:borderConfig:v2'

export function clampBorderTransform(
  t: Partial<BorderTransform>,
  fallback?: Pick<AvatarBorderDef, 'scale' | 'offsetX' | 'offsetY'>
): BorderTransform {
  const scale =
    typeof t.scale === 'number' && Number.isFinite(t.scale)
      ? t.scale
      : (fallback?.scale ?? 1.5)
  const offsetX =
    typeof t.offsetX === 'number' && Number.isFinite(t.offsetX)
      ? t.offsetX
      : (fallback?.offsetX ?? 0)
  const offsetY =
    typeof t.offsetY === 'number' && Number.isFinite(t.offsetY)
      ? t.offsetY
      : (fallback?.offsetY ?? 0)
  return {
    scale: Math.round(Math.min(3.0, Math.max(0.8, scale)) * 1000) / 1000,
    offsetX: Math.round(Math.min(50, Math.max(-50, offsetX)) * 100) / 100,
    offsetY: Math.round(Math.min(50, Math.max(-50, offsetY)) * 100) / 100,
  }
}

export function sanitizeCustomBorders(raw: unknown): AvatarBorderDef[] {
  if (!Array.isArray(raw)) return []
  const builtInIds = new Set(AVATAR_BORDERS.map((b) => b.id))
  const seen = new Set<string>()
  const out: AvatarBorderDef[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<AvatarBorderDef>
    const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 64) : ''
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 60) : ''
    const category = typeof rec.category === 'string' ? rec.category.trim().slice(0, 40) : 'Custom'
    const src = typeof rec.src === 'string' ? rec.src.trim() : ''
    if (!id || !name || !src || builtInIds.has(id) || seen.has(id)) continue
    if (!src.startsWith('data:image/') && !src.startsWith('/') && !src.startsWith('https://')) continue
    seen.add(id)
    const t = clampBorderTransform({
      scale: rec.scale,
      offsetX: rec.offsetX,
      offsetY: rec.offsetY,
    })
    const def: AvatarBorderDef = {
      id,
      name,
      category: category || 'Custom',
      src,
      isCustom: true,
      scale: t.scale,
      offsetX: t.offsetX,
      offsetY: t.offsetY,
    }
    if (rec.requiredBadge === 'developer' || rec.requiredBadge === 'alpha') {
      def.requiredBadge = rec.requiredBadge
    }
    out.push(def)
    if (out.length >= 32) break
  }
  return out
}

export function sanitizeBorderTransforms(
  raw: unknown,
  allBorders: AvatarBorderDef[] = AVATAR_BORDERS
): BorderTransformsMap {
  const out: BorderTransformsMap = {}
  if (!raw || typeof raw !== 'object') return out
  const rec = raw as Record<string, unknown>
  for (const border of allBorders) {
    const entry = rec[border.id]
    if (entry && typeof entry === 'object') {
      out[border.id] = clampBorderTransform(entry as Partial<BorderTransform>, border)
    }
  }
  return out
}

export function cosmeticItemKey(kind: 'border' | 'banner' | 'bg', id: string): string {
  return `${kind}:${id}`
}

export function sanitizeBorderPrices(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!raw || typeof raw !== 'object') return out
  const rec = raw as Record<string, unknown>
  let count = 0
  for (const [k, v] of Object.entries(rec)) {
    const cleanKey = k.trim().slice(0, 64)
    if (!cleanKey) continue
    const num = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1_000_000, Math.round(v))) : 0
    out[cleanKey] = num
    count += 1
    if (count >= 64) break
  }
  return out
}

export function sanitizeItemMeta(raw: unknown): Record<string, ItemStoreMeta> {
  const out: Record<string, ItemStoreMeta> = {}
  if (!raw || typeof raw !== 'object') return out
  const rec = raw as Record<string, unknown>
  let count = 0
  for (const [k, v] of Object.entries(rec)) {
    const cleanKey = k.trim().slice(0, 64)
    if (!cleanKey || !v || typeof v !== 'object') continue
    const m = v as Partial<ItemStoreMeta>
    const discountPct =
      typeof m.discountPct === 'number' && Number.isFinite(m.discountPct)
        ? Math.max(0, Math.min(99, Math.round(m.discountPct)))
        : 0
    const notForSale = Boolean(m.notForSale)
    const reason = typeof m.reason === 'string' ? m.reason.trim().slice(0, 80) : ''
    if (discountPct > 0 || notForSale || reason) {
      out[cleanKey] = {
        ...(discountPct > 0 ? { discountPct } : {}),
        ...(notForSale ? { notForSale: true } : {}),
        ...(reason ? { reason } : {}),
      }
      count += 1
      if (count >= 64) break
    }
  }
  return out
}

export function getDiscountedPrice(basePrice: number, discountPct = 0): number {
  const safeBase = Math.max(0, Math.round(basePrice))
  const safePct = Math.max(0, Math.min(99, Math.round(discountPct)))
  if (safeBase <= 0 || safePct <= 0) return safeBase
  return Math.max(0, Math.round(safeBase * (1 - safePct / 100)))
}

export function sanitizeHiddenBorderIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const clean = item.trim().slice(0, 64)
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= 64) break
  }
  return out
}

export function readCachedBorderConfig(): BorderConfigData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { transforms: {}, customBorders: [], hiddenBorderIds: [], borderPrices: {}, itemMeta: {} }
    }
    const parsed = JSON.parse(raw) as Partial<BorderConfigData>
    const customBorders = sanitizeCustomBorders(parsed.customBorders)
    const transforms = sanitizeBorderTransforms(parsed.transforms, [
      ...AVATAR_BORDERS,
      ...customBorders,
    ])
    const hiddenBorderIds = sanitizeHiddenBorderIds(parsed.hiddenBorderIds)
    const borderPrices = sanitizeBorderPrices(parsed.borderPrices)
    const itemMeta = sanitizeItemMeta(parsed.itemMeta)
    return { transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta }
  } catch {
    return { transforms: {}, customBorders: [], hiddenBorderIds: [], borderPrices: {}, itemMeta: {} }
  }
}

export function writeCachedBorderConfig(cfg: BorderConfigData): void {
  try {
    const customBorders = sanitizeCustomBorders(cfg.customBorders)
    const transforms = sanitizeBorderTransforms(cfg.transforms, [
      ...AVATAR_BORDERS,
      ...customBorders,
    ])
    const hiddenBorderIds = sanitizeHiddenBorderIds(cfg.hiddenBorderIds)
    const borderPrices = sanitizeBorderPrices(cfg.borderPrices)
    const itemMeta = sanitizeItemMeta(cfg.itemMeta)
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta })
    )
  } catch {
    // ignore storage quota errors
  }
}

export function getBorderTransform(
  border: AvatarBorderDef,
  overrides?: BorderTransformsMap | null
): BorderTransform {
  const ov = overrides?.[border.id]
  if (ov) return clampBorderTransform(ov, border)
  return {
    scale: border.scale,
    offsetX: border.offsetX ?? 0,
    offsetY: border.offsetY ?? 0,
  }
}

/**
 * Shared CSS positioning for any avatar border overlay.
 * Offsets are expressed as % of the avatar container so resizing never shifts the center.
 */
export function getBorderOverlayStyle(
  border: AvatarBorderDef,
  overrides?: BorderTransformsMap | null
): CSSProperties {
  const t = getBorderTransform(border, overrides)
  return {
    left: `calc(50% + ${t.offsetX}%)`,
    top: `calc(50% + ${t.offsetY}%)`,
    width: `${t.scale * 100}%`,
    height: `${t.scale * 100}%`,
    transform: 'translate(-50%, -50%)',
  }
}

/**
 * Live-subscribes to global border transforms AND admin-uploaded custom borders
 * from Firestore `config/borders`. Falls back immediately to localStorage cache.
 */
export function useBorderConfig() {
  const [config, setConfig] = useState<BorderConfigData>(() =>
    typeof window !== 'undefined'
      ? readCachedBorderConfig()
      : { transforms: {}, customBorders: [], hiddenBorderIds: [], borderPrices: {}, itemMeta: {} }
  )

  useEffect(() => {
    if (!db) return
    const unsub = onSnapshot(
      doc(db, 'config', 'borders'),
      (snap) => {
        if (!snap.exists()) return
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
        const next = { transforms, customBorders, hiddenBorderIds, borderPrices, itemMeta }
        setConfig(next)
        writeCachedBorderConfig(next)
      },
      () => {
        // Ignore read errors (e.g. before updated firestore.rules are published)
      }
    )
    return () => unsub()
  }, [])

  const borders = useMemo(
    () => [...AVATAR_BORDERS, ...config.customBorders],
    [config.customBorders]
  )
  const hiddenSet = useMemo(
    () => new Set(config.hiddenBorderIds),
    [config.hiddenBorderIds]
  )
  const visibleBorders = useMemo(
    () => borders.filter((b) => !hiddenSet.has(b.id)),
    [borders, hiddenSet]
  )
  const borderMap = useMemo(
    () => new Map(borders.map((b) => [b.id, b])),
    [borders]
  )

  return {
    borders,
    visibleBorders,
    borderMap,
    transforms: config.transforms,
    customBorders: config.customBorders,
    hiddenBorderIds: config.hiddenBorderIds,
    borderPrices: config.borderPrices,
    itemMeta: config.itemMeta,
    hiddenSet,
  }
}

export function useBorderTransforms(): BorderTransformsMap {
  return useBorderConfig().transforms
}
