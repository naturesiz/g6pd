import { type Worker, createWorker, OEM } from 'tesseract.js'
import { prepare } from './image'
import { type Line, ingredientsAreClear } from './quality'

export interface Reading {
  text: string
  /** Güvenle okunan kelime sayısı */
  good: number
  /** Üç ve daha çok harfli bütün kelimeler */
  total: number
  /** Fotoğrafın geneli okundu */
  readable: boolean
  /** İçindekiler bölümünde bulanık satır da yok */
  clear: boolean
}

let worker: Promise<Worker> | null = null
const asset = (name: string) => new URL(`./ocr/${name}`, document.baseURI).href

function getWorker() {
  worker ??= createWorker(['tur', 'eng', 'fra', 'spa'], OEM.LSTM_ONLY, {
    workerPath: asset('worker.min.js'),
    corePath: asset('tesseract-core-simd-lstm.wasm.js'),
    langPath: new URL('./ocr', document.baseURI).href,
    workerBlobURL: false,
    // Dosyaları service worker saklar; ikinci bir kopya tutulmaz.
    cacheMethod: 'none',
  }).catch((error) => {
    worker = null
    throw error
  })
  return worker
}

/** Uygulama açılınca arkada hazırlar; ilk fotoğraf beklemez. */
export const warmUp = () => void getWorker().catch(() => {})

async function readOnce(file: Blob, side: number, turn: 0 | 90 | 180 | 270): Promise<Reading> {
  const w = await getWorker()
  const canvas = await prepare(file, side, turn)
  const { data } = await w.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true })
  canvas.width = canvas.height = 0

  let good = 0
  let total = 0
  const lines: Line[] = []
  for (const block of data.blocks ?? [])
    for (const paragraph of block.paragraphs)
      for (const line of paragraph.lines) {
        let letters = 0
        let sum = 0
        for (const word of line.words) {
          letters += word.text.length
          sum += word.text.length * word.confidence
          if ((word.text.match(/\p{L}/gu) ?? []).length < 3) continue
          total++
          if (word.confidence >= 70) good++
        }
        lines.push({ text: line.text.trim(), confidence: letters ? sum / letters : 0 })
      }
  const readable = good >= 8 && good / total >= 0.6
  return { text: data.text, good, total, readable, clear: readable && ingredientsAreClear(lines) }
}

/** Fotoğrafı okur; okunmuyorsa yan ve ters çevirerek yeniden dener. */
export async function readPhoto(file: Blob): Promise<Reading> {
  const upright = await readOnce(file, 2400, 0)
  // Çok kelime okunduysa yön doğrudur; çevirmek bir şey kazandırmaz.
  if (upright.readable || upright.good >= 30) return upright
  let best: { turn: 90 | 180 | 270; good: number } | null = null
  for (const turn of [90, 270, 180] as const) {
    const probe = await readOnce(file, 1300, turn)
    if (!best || probe.good > best.good) best = { turn, good: probe.good }
  }
  if (!best || best.good <= upright.good) return upright
  const turned = await readOnce(file, 2400, best.turn)
  return turned.good > upright.good ? turned : upright
}
