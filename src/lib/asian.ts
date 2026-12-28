import { init } from 'esearch-ocr'
import * as ort from 'onnxruntime-web/wasm'
import { CJK } from './cjk'
import { prepare } from './image'
import type { Pass, Turn } from './ocr'
import type { Spot, View } from './spot'

type Model = 'cjk' | 'ko'
type Reader = Awaited<ReturnType<typeof init>>

const asset = (name: string) => new URL(`./asya/${name}`, document.baseURI).href
// GitHub Pages çok iş parçacığı için gereken başlıkları göndermez.
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = asset('')

let current: { model: Model; reader: Promise<Reader> } | null = null

function getReader(model: Model): Promise<Reader> {
  if (current?.model === model) return current.reader
  const load = async (name: string) => {
    const res = await fetch(asset(name))
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
    return res
  }
  const next = {
    model,
    reader: Promise.all([
      load('det.onnx').then((r) => r.arrayBuffer()),
      load(`${model}.onnx`).then((r) => r.arrayBuffer()),
      load(`${model}.txt`).then((r) => r.text()),
    ]).then(([det, rec, letters]) =>
      init({ det: { input: det }, rec: { input: rec, decodeDic: letters }, ort }),
    ),
  }
  current = next
  next.reader.catch(() => {
    if (current === next) current = null
  })
  return next.reader
}

/** Dosyaları indirir ve hazırlar; service worker sonra çevrimdışı kullanım için saklar. */
export const prepareAsian = (model: Model) => getReader(model).then(() => {})

async function readOnce(reader: Reader, file: Blob, turn: Turn): Promise<Pass> {
  const view: View = { side: 2000, turn, angle: 0 }
  const canvas = await prepare(file, view.side, turn, false)
  const { src } = await reader.ocr(canvas)
  canvas.width = canvas.height = 0
  const spots: Spot[] = []
  let at = 0
  let good = 0
  let total = 0
  for (const line of src) {
    spots.push(...letterSpots(line, at, view))
    at += line.text.length + 1
    const letters = [...line.text].filter((c) => CJK.test(c)).length
    total += letters / 2
    if (line.mean >= 0.85) good += letters / 2
  }
  return {
    text: src.map((l) => l.text).join('\n'),
    good: Math.round(good),
    total,
    readable: good >= 6 && good / total >= 0.6,
    // Bu okuyucu küçük harfleri sessizce atlayabiliyor ("ぶどう" -> "う"). Eksik olduğunu
    // anlayamadığımız için fotoğraftan "yasaklı madde bulunmadı" sonucu verilmez.
    clear: false,
    sure: [],
    spots,
  }
}

/** Okuyucu yalnız satırın yerini verir; harfler satır boyunca eşit dağılmış sayılır. */
function letterSpots({ text, box }: { text: string; box: number[][] }, at: number, view: View): Spot[] {
  const xs = box.map((p) => p[0]!)
  const ys = box.map((p) => p[1]!)
  const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const upright = bottom - top > 1.5 * (right - left)
  const step = (upright ? bottom - top : right - left) / text.length
  return [...text].map((_, i) => ({
    start: at + i,
    end: at + i + 1,
    view,
    box: upright
      ? [left, top + i * step, right, top + (i + 1) * step]
      : [left + i * step, top, left + (i + 1) * step, bottom],
  }))
}

export async function readAsianPhoto(file: Blob, model: Model): Promise<Pass> {
  const reader = await getReader(model)
  let best = await readOnce(reader, file, 0)
  if (best.readable || best.good >= 15) return best
  for (const turn of [90, 270, 180] as const) {
    const next = await readOnce(reader, file, turn)
    if (next.good > best.good) best = next
    if (best.readable) break
  }
  return best
}
