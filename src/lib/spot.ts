import { check } from './data'
import { prepare } from './image'
import type { Turn } from './ocr'

/** Okuma motoruna verilen görüntünün boyu, yönü ve motorun yaptığı eğim düzeltmesi */
export interface View {
  side: number
  turn: Turn
  angle: number
}

/** Okunan bir kelimenin yazıdaki ve fotoğraftaki yeri */
export interface Spot {
  start: number
  end: number
  view: View
  /** Sol, üst, sağ, alt */
  box: [number, number, number, number]
  /** Okunma güveni, 0-1; her okuyucu vermez */
  mean?: number
}

/** Uyarıya yol açan kelimenin fotoğraftan kesilmiş, işaretli resmi */
export interface Clip {
  /** Okunan yazıdaki başlangıcı */
  start: number
  /** Bu kelimeyle eşleşen madde kimlikleri */
  items: string[]
  url: string
}

const MAX_CLIPS = 8
const MAX_WIDTH = 640

/** Riskli kelimeleri fotoğraftan keser. Fotoğrafın kendisi saklanmadığı için okuma biter bitmez yapılır. */
export async function clipMatches(file: Blob, text: string, spots: Spot[]): Promise<Clip[]> {
  const places = new Map<number, { end: number; items: string[] }>()
  // Ürün türü sonradan değiştirilebilir; türe göre çıkan eşleşmelerin hepsi hazır olmalı.
  for (const product of ['unknown', 'medicine', 'food', 'menu'] as const) {
    for (const m of check(text, { readable: true, complete: false, product }).matches) {
      if (m.level === 'info') continue
      const place = places.get(m.start) ?? { end: m.end, items: [] }
      places.set(m.start, {
        end: Math.max(place.end, m.end),
        items: [...new Set([...place.items, m.item.id])],
      })
    }
  }

  const clips: Clip[] = []
  let shown: { view: View; canvas: HTMLCanvasElement } | undefined
  for (const [start, { end, items }] of places) {
    if (clips.length === MAX_CLIPS) break
    const words = spots.filter((s) => s.start < end && s.end > start)
    const view = words[0]?.view
    if (!view) continue
    if (shown?.view !== view) {
      if (shown) shown.canvas.width = 0
      shown = { view, canvas: await prepare(file, view.side, view.turn, false) }
    }
    clips.push({ start, items, url: cut(shown.canvas, view.angle, joined(words)) })
  }
  if (shown) shown.canvas.width = 0
  return clips
}

/** Aynı satırdaki komşu parçaları tek kutuda toplar. */
function joined(words: Spot[]): Spot['box'][] {
  const boxes: Spot['box'][] = []
  for (const { box } of words) {
    const last = boxes.at(-1)
    const sameLine = last && box[1] < last[3] && box[3] > last[1]
    if (sameLine) {
      boxes[boxes.length - 1] = [
        Math.min(last[0], box[0]),
        Math.min(last[1], box[1]),
        Math.max(last[2], box[2]),
        Math.max(last[3], box[3]),
      ]
    } else boxes.push(box)
  }
  return boxes
}

function cut(source: HTMLCanvasElement, angle: number, boxes: Spot['box'][]): string {
  const left = Math.min(...boxes.map((b) => b[0]))
  const top = Math.min(...boxes.map((b) => b[1]))
  const right = Math.max(...boxes.map((b) => b[2]))
  const bottom = Math.max(...boxes.map((b) => b[3]))
  const line = Math.max(12, Math.min(...boxes.map((b) => b[3] - b[1])))
  // Kelimenin paketteki yeri bulunabilsin diye çevresi de görünür.
  const w = Math.min(source.width, Math.max(right - left + 6 * line, 16 * line))
  const h = Math.min(source.height, bottom - top + 4 * line)
  const x = Math.max(0, Math.min(source.width - w, (left + right - w) / 2))
  const y = Math.max(0, Math.min(source.height - h, (top + bottom - h) / 2))

  const scale = Math.min(MAX_WIDTH / w, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.scale(scale, scale)
  ctx.translate(-x, -y)
  ctx.save()
  ctx.translate(source.width / 2, source.height / 2)
  ctx.rotate(angle)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  ctx.restore()

  const pad = line * 0.15
  for (const [x0, y0, x1, y1] of boxes) {
    const area = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad] as const
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = '#ffe14d'
    ctx.fillRect(...area)
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = '#b3121d'
    ctx.lineWidth = 3 / scale
    ctx.strokeRect(...area)
  }
  return canvas.toDataURL('image/jpeg', 0.75)
}
