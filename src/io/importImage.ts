import { spriteEngine } from '@/engine/spriteEngine'
import { useEditorStore } from '@/store/useEditorStore'

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Could not load image: ${file.name}`))
    }
    img.src = url
  })
}

export async function importImageToNewLayer(
  file: File,
  options?: { matchCanvasIfBlank?: boolean }
): Promise<void> {
  const img = await loadImageFromFile(file)
  const store = useEditorStore.getState()

  if (options?.matchCanvasIfBlank) {
    const maxW = Math.min(512, img.width)
    const maxH = Math.min(512, img.height)
    if (img.width > store.width || img.height > store.height) {
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1)
      const nextW = Math.max(8, Math.round(img.width * ratio))
      const nextH = Math.max(8, Math.round(img.height * ratio))
      store.resizeDocument(nextW, nextH, false)
    }
  }

  const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || 'Image'
  const layerId = store.addLayer(baseName)
  const before = spriteEngine.snapshotLayer(layerId)
  spriteEngine.drawImageToLayer(layerId, img, 'contain')
  spriteEngine.pushHistory(layerId, before)
  store.syncHistoryFlags()
  store.bumpRender()
}

export async function importPastedImageAsLayer(file: File): Promise<void> {
  const img = await loadImageFromFile(file)
  const store = useEditorStore.getState()
  const layerId = store.addLayer('Pasted Image')
  const before = spriteEngine.snapshotLayer(layerId)
  const ctx = spriteEngine.getContext(layerId)
  ctx.clearRect(0, 0, store.width, store.height)

  const scale = Math.min(store.width / img.width, store.height / img.height, 1)
  const dw = Math.max(1, Math.round(img.width * scale))
  const dh = Math.max(1, Math.round(img.height * scale))
  const dx = Math.floor((store.width - dw) / 2)
  const dy = Math.floor((store.height - dh) / 2)

  if (store.studioMode === 'pixel') {
    // Downsample crisply into pixel form with sharp alpha edges
    const temp = document.createElement('canvas')
    temp.width = dw
    temp.height = dh
    const tCtx = temp.getContext('2d', { willReadFrequently: true })!
    tCtx.imageSmoothingEnabled = true
    tCtx.drawImage(img, 0, 0, dw, dh)

    const imgData = tCtx.getImageData(0, 0, dw, dh)
    const d = imgData.data
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = d[i + 3] >= 128 ? 255 : 0
    }
    tCtx.putImageData(imgData, 0, 0)

    ctx.imageSmoothingEnabled = false
    ctx.drawImage(temp, dx, dy, dw, dh)
  } else {
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(img, dx, dy, dw, dh)
  }

  spriteEngine.pushHistory(layerId, before)
  store.syncHistoryFlags()
  store.bumpRender()
}
