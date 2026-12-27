import { init } from 'esearch-ocr'
import * as ort from 'onnxruntime-web/wasm'
import { CJK } from './cjk'
import { prepare } from './image'
import type { Reading, Turn } from './ocr'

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

async function readOnce(reader: Reader, file: Blob, turn: Turn): Promise<Reading> {
  const canvas = await prepare(file, 2000, turn, false)
  const { src } = await reader.ocr(canvas)
  canvas.width = canvas.height = 0
  let good = 0
  let total = 0
  for (const line of src) {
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
  }
}

export async function readAsianPhoto(file: Blob, model: Model): Promise<Reading> {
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
