export interface ToneSettings {
  exposure: number // -100..100 (default 0)
  brightness: number // 0..200 (default 100)
  contrast: number // 0..200 (default 100)
  saturation: number // 0..200 (default 100)
  vibrance: number // -100..100 (default 0)
}

export const DEFAULT_TONE: ToneSettings = {
  exposure: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  vibrance: 0,
}

export function isToneDefault(t: ToneSettings): boolean {
  return (
    t.exposure === 0 &&
    t.brightness === 100 &&
    t.contrast === 100 &&
    t.saturation === 100 &&
    t.vibrance === 0
  )
}

export function applyToneToImageData(base: ImageData, tone: ToneSettings): ImageData {
  const out = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height)
  if (isToneDefault(tone)) return out

  const data = out.data
  const expMul = Math.pow(2, tone.exposure / 100)
  const briMul = tone.brightness / 100
  const conMul = tone.contrast / 100
  const satMul = tone.saturation / 100
  const vibAmt = tone.vibrance / 100

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    let r = data[i]
    let g = data[i + 1]
    let b = data[i + 2]

    // Exposure & brightness
    const gain = expMul * briMul
    r *= gain
    g *= gain
    b *= gain

    // Contrast around mid-gray (128)
    r = (r - 128) * conMul + 128
    g = (g - 128) * conMul + 128
    b = (b - 128) * conMul + 128

    // Saturation around perceived luminance
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    r = lum + (r - lum) * satMul
    g = lum + (g - lum) * satMul
    b = lum + (b - lum) * satMul

    // Vibrance (smart saturation: stronger on less-saturated pixels)
    if (vibAmt !== 0) {
      const maxC = Math.max(r, g, b)
      const avgC = (r + g + b) / 3
      const amt = ((Math.abs(maxC - avgC) * 2) / 255) * -vibAmt
      const boost = amt * 1.2
      r += (maxC - r) * boost
      g += (maxC - g) * boost
      b += (maxC - b) * boost
    }

    data[i] = Math.max(0, Math.min(255, Math.round(r)))
    data[i + 1] = Math.max(0, Math.min(255, Math.round(g)))
    data[i + 2] = Math.max(0, Math.min(255, Math.round(b)))
  }

  return out
}

export function applyToneToCanvas(
  source: HTMLCanvasElement,
  tone: ToneSettings
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = source.width
  out.height = source.height
  const oCtx = out.getContext('2d')!
  oCtx.drawImage(source, 0, 0)
  if (isToneDefault(tone)) return out
  const img = oCtx.getImageData(0, 0, out.width, out.height)
  oCtx.putImageData(applyToneToImageData(img, tone), 0, 0)
  return out
}
