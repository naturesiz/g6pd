import { type Worker, createWorker, OEM, PSM } from 'tesseract.js'
import { detectProduct } from './check'
import { prepare } from './image'
import { type Line, ingredientsAreClear, missedWords } from './quality'

export interface Reading {
  text: string
  /** Güvenle okunan kelime sayısı */
  good: number
  /** Üç ve daha çok harfli bütün kelimeler */
  total: number
  /** Fotoğrafın geneli okundu */
  readable: boolean
  /** İçindekiler bölümünde bulanık ya da atlanmış yer de yok */
  clear: boolean
  /** Çok güvenle okunan uzun kelimeler */
  sure: string[]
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

async function readOnce(
  file: Blob,
  side: number,
  turn: Turn,
  { even = true, layout = PSM.AUTO } = {},
): Promise<Reading> {
  const w = await getWorker()
  await w.setParameters({ tessedit_pageseg_mode: layout })
  const canvas = await prepare(file, side, turn, even)
  const { data } = await w.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true })
  canvas.width = canvas.height = 0

  let good = 0
  let total = 0
  const lines: Line[] = []
  const sure: string[] = []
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
          if (word.confidence >= 85) sure.push(word.text)
        }
        lines.push({ text: line.text.trim(), confidence: letters ? sum / letters : 0 })
      }
  const readable = good >= 8 && good / total >= 0.6
  return { text: data.text, good, total, readable, clear: readable && ingredientsAreClear(lines), sure }
}

/**
 * Fotoğrafı iki ayrı sayfa düzeniyle okur ve bulunan yazıyı birleştirir.
 * Otomatik düzen eğik etikette satır başlarını, tek blok düzeni iri marka adını atlayabiliyor.
 * İkinci okuma ilkinde olmayan kelimeler bulursa yazının tamamı okunmuş sayılmaz.
 */
export async function readPhoto(file: Blob): Promise<Reading> {
  const { reading, turn } = await readBestTurn(file)
  const block = await readOnce(file, SIDE, turn, { layout: PSM.SINGLE_BLOCK })
  const texts = [reading.text, block.text]
  // İlaç kutusundaki iri marka adı ancak küçültülmüş fotoğrafta okunuyor.
  if (reading.good < 40 || detectProduct(texts.join(' ')) === 'medicine') {
    texts.push((await readOnce(file, 800, turn, { even: false })).text)
  }
  const [main, other] = reading.good >= block.good ? [reading, block] : [block, reading]
  return {
    ...main,
    clear: main.clear && missedWords(other.sure, main.text) < 3,
    text: texts.join('\n\n'),
  }
}

const SIDE = 2400

type Turn = 0 | 90 | 180 | 270

/** Fotoğraf okunmuyorsa yan ve ters çevirerek yeniden dener. */
async function readBestTurn(file: Blob): Promise<{ reading: Reading; turn: Turn }> {
  const upright = await readOnce(file, SIDE, 0)
  // Çok kelime okunduysa yön doğrudur; çevirmek bir şey kazandırmaz.
  if (upright.readable || upright.good >= 30) return { reading: upright, turn: 0 }
  let best: { turn: 90 | 180 | 270; good: number } | null = null
  for (const turn of [90, 270, 180] as const) {
    const probe = await readOnce(file, 1300, turn)
    if (!best || probe.good > best.good) best = { turn, good: probe.good }
  }
  if (!best || best.good <= upright.good) return { reading: upright, turn: 0 }
  const turned = await readOnce(file, SIDE, best.turn)
  return turned.good > upright.good
    ? { reading: turned, turn: best.turn }
    : { reading: upright, turn: 0 }
}
