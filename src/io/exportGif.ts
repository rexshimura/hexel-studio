import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { spriteEngine } from '@/engine/spriteEngine'
import type { FrameMeta } from '@/types'

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
]

function applyAlphaDither(imageData: ImageData): void {
  const { data, width, height } = imageData
  for (let y = 0; y < height; y++) {
    const row = (y & 3) * 4
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const a = data[idx + 3]
      if (a === 0) continue
      if (a >= 250) {
        data[idx + 3] = 255
        continue
      }
      const threshold = (BAYER_4X4[row + (x & 3)] + 0.5) / 16
      data[idx + 3] = a / 255 > threshold ? 255 : 0
    }
  }
}

export interface ExportGifOptions {
  frames: FrameMeta[]
  fps: number
  scale: number
  loop: boolean
  backgroundColor?: string | null // null = transparent
  smoothSteps?: number // 0 = off, 1..4 = blended in-between frames per pair
}

export function exportFramesToGifBlob({
  frames,
  fps,
  scale,
  loop,
  backgroundColor = null,
  smoothSteps = 0,
}: ExportGifOptions): Blob {
  const gif = GIFEncoder()
  const width = spriteEngine.width * scale
  const height = spriteEngine.height * scale

  // Render all source frames once
  const renderedFrames = frames.map((frame) => spriteEngine.renderFrameToCanvas(frame, scale))

  // Build output frame list (with optional crossfade in-between frames)
  const steps = Math.max(0, Math.min(4, Math.round(smoothSteps)))
  const delay = Math.max(
    20,
    Math.round(1000 / Math.max(1, fps) / (steps > 0 ? steps + 1 : 1))
  )

  const stage = document.createElement('canvas')
  stage.width = width
  stage.height = height
  const ctx = stage.getContext('2d', { willReadFrequently: true })!

  const writeStageFrame = (ditherAlpha = false) => {
    const imgData = ctx.getImageData(0, 0, width, height)
    const transparent = !backgroundColor

    if (transparent && ditherAlpha) {
      applyAlphaDither(imgData)
    }

    const { data } = imgData

    const palette = quantize(data, 256, {
      format: transparent ? 'rgba4444' : 'rgb565',
      oneBitAlpha: transparent,
      clearAlpha: transparent,
    })

    const index = applyPalette(data, palette, transparent ? 'rgba4444' : 'rgb565')
    const transparentIndex = transparent
      ? palette.findIndex((p) => (p[3] ?? 255) === 0)
      : -1

    gif.writeFrame(index, width, height, {
      palette,
      delay,
      repeat: loop ? 0 : -1,
      transparent: transparent && transparentIndex !== -1,
      transparentIndex: transparentIndex !== -1 ? transparentIndex : 0,
      dispose: transparent ? 2 : 1,
    })
  }

  for (let i = 0; i < renderedFrames.length; i++) {
    const curr = renderedFrames[i]
    const nextIdx = i + 1 < renderedFrames.length ? i + 1 : loop && renderedFrames.length > 1 ? 0 : -1
    const next = nextIdx >= 0 ? renderedFrames[nextIdx] : null

    // Write keyframe
    ctx.clearRect(0, 0, width, height)
    if (backgroundColor) {
      ctx.fillStyle = backgroundColor
      ctx.fillRect(0, 0, width, height)
    }
    ctx.globalAlpha = 1
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(curr, 0, 0)
    writeStageFrame(false)

    // Write blended in-between frames if smooth transition is enabled
    if (steps > 0 && next) {
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1)
        ctx.clearRect(0, 0, width, height)
        if (backgroundColor) {
          ctx.fillStyle = backgroundColor
          ctx.fillRect(0, 0, width, height)
        }
        ctx.imageSmoothingEnabled = false
        ctx.globalAlpha = 1 - t
        ctx.drawImage(curr, 0, 0)
        ctx.globalAlpha = t
        ctx.drawImage(next, 0, 0)
        ctx.globalAlpha = 1
        writeStageFrame(true)
      }
    }
  }

  gif.finish()
  const raw = gif.bytes()
  const copy = new Uint8Array(raw.byteLength)
  copy.set(raw)
  return new Blob([copy], { type: 'image/gif' })
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportFrameToPng(frame: FrameMeta, scale: number, filename: string): void {
  const canvas = spriteEngine.renderFrameToCanvas(frame, scale)
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, filename)
  }, 'image/png')
}

export interface ExportWiggleFrameGifOptions {
  frame: FrameMeta
  scale: number
  backgroundColor?: string | null
  fps?: number
  loop?: boolean
}

export function exportWiggleFrameToGifBlob({
  frame,
  scale,
  backgroundColor = null,
  fps = 7,
  loop = true,
}: ExportWiggleFrameGifOptions): Blob {
  const gif = GIFEncoder()
  const width = spriteEngine.width * scale
  const height = spriteEngine.height * scale
  const delay = Math.max(20, Math.round(1000 / Math.max(1, fps)))

  const stage = document.createElement('canvas')
  stage.width = width
  stage.height = height
  const ctx = stage.getContext('2d', { willReadFrequently: true })!
  const transparent = !backgroundColor

  for (let boil = 0; boil < 3; boil++) {
    ctx.clearRect(0, 0, width, height)
    if (backgroundColor) {
      ctx.fillStyle = backgroundColor
      ctx.fillRect(0, 0, width, height)
    }
    ctx.save()
    ctx.scale(scale, scale)
    spriteEngine.compositeLayers(ctx, frame.layers, (layer, layerCtx, pass) => {
      spriteEngine.drawLayerWiggles(layerCtx, layer.id, layer.opacity, boil, pass)
    })
    ctx.restore()

    const imgData = ctx.getImageData(0, 0, width, height)
    const { data } = imgData
    const palette = quantize(data, 256, {
      format: transparent ? 'rgba4444' : 'rgb565',
      oneBitAlpha: transparent,
      clearAlpha: transparent,
    })
    const index = applyPalette(data, palette, transparent ? 'rgba4444' : 'rgb565')
    const transparentIndex = transparent
      ? palette.findIndex((p) => (p[3] ?? 255) === 0)
      : -1

    gif.writeFrame(index, width, height, {
      palette,
      delay,
      repeat: loop ? 0 : -1,
      transparent: transparent && transparentIndex !== -1,
      transparentIndex: transparentIndex !== -1 ? transparentIndex : 0,
      dispose: transparent ? 2 : 1,
    })
  }

  gif.finish()
  const raw = gif.bytes()
  const copy = new Uint8Array(raw.byteLength)
  copy.set(raw)
  return new Blob([copy], { type: 'image/gif' })
}

export function exportSpriteSheetPng(frames: FrameMeta[], scale: number, filename: string): void {
  if (frames.length === 0) return
  const frameW = spriteEngine.width * scale
  const frameH = spriteEngine.height * scale
  const sheet = document.createElement('canvas')
  sheet.width = frameW * frames.length
  sheet.height = frameH
  const ctx = sheet.getContext('2d')!
  ctx.imageSmoothingEnabled = false

  frames.forEach((frame, idx) => {
    const rendered = spriteEngine.renderFrameToCanvas(frame, scale)
    ctx.drawImage(rendered, idx * frameW, 0)
  })

  sheet.toBlob((blob) => {
    if (blob) downloadBlob(blob, filename)
  }, 'image/png')
}
