import { type Worker, createWorker, OEM, PSM } from 'tesseract.js'
import { readBarcodeLines } from './barcode'
import { detectProduct } from './check'
import { check } from './data'
import type { SizedWord } from './drugs'
import { currentDrugs, loadDrugs } from './drug-data'
import { prepare } from './image'
import { preparePaddle, readAsianPhoto, readBestTurn, readLatin } from './paddle'
import { type Line, ingredientsAreClear, missedWords } from './quality'
import type { Spot, View } from './spot'

export interface Reading {
  text: string
  /** Güvenle okunan kelime sayısı */
  good: number
  /** Fark edilen, üç ve daha çok harfli bütün kelimeler */
  total: number
  /** Fotoğrafın geneli okundu */
  readable: boolean
  /** İçindekiler bölümünde bulanık ya da atlanmış yer de yok */
  clear: boolean
  /** Çok güvenle okunan uzun kelimeler */
  sure: string[]
  /** Fotoğraftaki iri yazılar; ilacın adı bunların arasındadır */
  words?: SizedWord[]
}

/** Bir okuma ve kelimelerin fotoğraftaki yerleri */
export interface Pass extends Reading {
  spots: Spot[]
}

/** Etiketin yazı türü */
export type Script = 'latin' | 'ja' | 'ko' | 'zh'

const asset = (name: string) => new URL(`./ocr/${name}`, document.baseURI).href

let current: Promise<Worker> | null = null

function getWorker(): Promise<Worker> {
  current ??= createWorker(['tur', 'eng', 'fra', 'spa'], OEM.LSTM_ONLY, {
    workerPath: asset('worker.min.js'),
    corePath: asset('tesseract-core-simd-lstm.wasm.js'),
    langPath: new URL('./ocr', document.baseURI).href,
    workerBlobURL: false,
    // Dosyaları service worker saklar; ikinci bir kopya tutulmaz.
    cacheMethod: 'none',
  }).catch((error) => {
    current = null
    throw error
  })
  return current
}

/** Asya yazılarının okuyucusu yalnız seçilince indirilir. */
const modelOf = (script: Script) => (script === 'latin' || script === 'ko' ? script : 'cjk')
export const prepareScript = (script: Script) => preparePaddle(modelOf(script))

/** Uygulama açılınca arkada hazırlar; ilk fotoğraf beklemez. */
export const warmUp = () => void prepareScript('latin').catch(() => {})

async function readOnce(
  worker: Worker,
  file: Blob,
  side: number,
  turn: Turn,
  { even = true, layout = PSM.AUTO } = {},
): Promise<Pass> {
  await worker.setParameters({ tessedit_pageseg_mode: layout })
  const canvas = await prepare(file, side, turn, even)
  const { data } = await worker.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true })
  canvas.width = canvas.height = 0

  const view: View = { side, turn, angle: data.rotateRadians ?? 0 }
  const spots: Spot[] = []
  let at = 0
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
          const start = data.text.indexOf(word.text, at)
          if (start >= 0) {
            at = start + word.text.length
            const { x0, y0, x1, y1 } = word.bbox
            spots.push({ start, end: at, view, box: [x0, y0, x1, y1] })
          }
          if ((word.text.match(/\p{L}/gu) ?? []).length < 3) continue
          total++
          if (word.confidence >= 70) good++
          if (word.confidence >= 85) sure.push(word.text)
        }
        lines.push({ text: line.text.trim(), confidence: letters ? sum / letters : 0 })
      }
  const readable = good >= 8 && good / total >= 0.6
  return { text: data.text, good, total, readable, clear: readable && ingredientsAreClear(lines), sure, spots }
}

// Okuyucu tektir ve telefonun belleği sınırlıdır; bütün okumalar sıraya girer.
let queue: Promise<unknown> = Promise.resolve()

export function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

/** İri yazı küçültülmüş fotoğrafta hızlı okunur, küçük yazı için ayrıntı gerekir. */
const QUICK_SIDE = 960
const FULL_SIDE = 2000

/** Kamera açıkken bir kareyi tek seferde okur. Tek okuma yanılabildiği için hiçbir zaman "tamamı net" sayılmaz. */
export async function readLive(file: Blob): Promise<Pass> {
  return { ...(await readLatin(file, QUICK_SIDE, 0)), clear: false }
}

const checkText = (text: string) => check(text, { readable: false, complete: false })
const isDanger = (text: string) => checkText(text).verdict === 'danger'

interface PhotoOptions {
  /** Otomatik taramada kamera açıkken o karede okunan yazı */
  live?: Pass
  /** Ayrıntılı okuma sürerken ilk okumayı bildirir; kutudaki ad çoğu zaman bununla bulunur. */
  onEarly?: (pass: Pass) => void
}

/**
 * Fotoğraftaki barkodu, sonra yazıyı okur. Barkod kayıtlı bir ilaçsa ya da ilk okuma
 * yasak bir maddeyi gösteriyorsa ayrıntılı okuma beklenmez.
 */
export async function readPhoto(file: Blob, script: Script = 'latin', { live, onEarly }: PhotoOptions = {}): Promise<Pass> {
  if (live && (isDanger(live.text) || knownBarcode(live.text))) return live
  if (live) onEarly?.(live)
  const lines = await readBarcodeLines(file).catch(() => ({ text: '', spots: [] }))
  const codes: Pass = { ...lines, good: 0, total: 0, readable: false, clear: false, sure: [] }
  if (codes.text) {
    await loadDrugs().catch(() => {})
    if (isDanger(codes.text) || knownBarcode(codes.text)) return codes
  }
  if (script !== 'latin') {
    const pass = await readAsianPhoto(file, modelOf(script))
    return { ...pass, ...joinTexts([codes, pass]) }
  }

  let quick: { pass: Pass; turn: Turn }
  try {
    quick = await readBestTurn(file, QUICK_SIDE)
  } catch {
    // Yeni okuyucu bu cihazda açılamadıysa eskisiyle devam edilir.
    const pass = await readTesseract(file)
    return { ...pass, ...joinTexts([codes, pass]) }
  }
  const early: Pass = { ...quick.pass, clear: false, ...joinTexts([codes, quick.pass]) }
  if (isDanger(early.text)) return early
  onEarly?.(early)

  const full = await readLatin(file, FULL_SIDE, quick.turn)
  const passes = [codes, ...(live ? [live] : []), quick.pass, full]
  const { text, spots } = joinTexts(passes)
  let missed = missedWords(quick.pass.sure, full.text)
  // İçindekiler görüldü ama riskli madde çıkmadı: ikinci okuyucu atlanan ya da yanlış okunan kelime arar.
  const found = checkText(text)
  if (found.hasIngredientHeading && found.verdict === 'unread') {
    const second = await readSecond(file, quick.turn).catch(() => undefined)
    if (!second) return { ...full, text, spots, clear: false }
    missed += missedWords(second.sure, text)
    return { ...full, total: full.total + missed, clear: full.clear && missed < 3, ...joinTexts([...passes, second]) }
  }
  const main = full.good >= quick.pass.good ? full : quick.pass
  return { ...main, total: main.total + missed, clear: full.clear && missed < 3, text, spots }
}

const knownBarcode = (text: string) =>
  [...text.matchAll(/^Barkod (\d+)$/gm)].some((m) => currentDrugs()?.barcodes.has(m[1]!))

/** İkinci okuyucu yalnız gerekince açılır ve hemen kapatılır; telefonun belleği sınırlıdır. */
async function readSecond(file: Blob, turn: Turn): Promise<Pass> {
  const worker = await getWorker()
  try {
    return await readOnce(worker, file, SIDE, turn)
  } finally {
    current = null
    await worker.terminate()
  }
}

const MAX_WORDS = 40

/** İri yazılmış kelimeler, okunma sırasıyla. Boy, fotoğrafın boyuna oranlanır ki ayrı okumalar karşılaştırılabilsin. */
export function bigWords({ text, spots }: Pick<Pass, 'text' | 'spots'>): SizedWord[] {
  const words = spots.filter((s) => (s.mean ?? 1) >= 0.7).map(({ start, end, box, view }) => ({
    text: text.slice(start, end),
    size: Math.min(box[3] - box[1], box[2] - box[0]) / view.side,
    code: text.slice(0, start).endsWith('Barkod '),
  })).filter((w) => !w.code)
  const least = words.map((w) => w.size).sort((a, b) => b - a)[MAX_WORDS] ?? 0
  return words.filter((w) => w.size > least).map(({ text, size }) => ({ text, size }))
}

function joinTexts(parts: Pick<Pass, 'text' | 'spots'>[]): Pick<Pass, 'text' | 'spots'> {
  let text = ''
  const spots: Spot[] = []
  for (const part of parts) {
    if (text) text += '\n\n'
    const shift = text.length
    for (const s of part.spots) spots.push({ ...s, start: s.start + shift, end: s.end + shift })
    text += part.text
  }
  return { text, spots }
}

/**
 * Yedek okuyucu. Fotoğrafı iki ayrı sayfa düzeniyle okur ve bulunan yazıyı birleştirir.
 * Otomatik düzen eğik etikette satır başlarını, tek blok düzeni iri marka adını atlayabiliyor.
 * İkinci okuma ilkinde olmayan kelimeler bulursa yazının tamamı okunmuş sayılmaz.
 */
async function readTesseract(file: Blob): Promise<Pass> {
  const worker = await getWorker()
  const { reading, turn } = await readTurned(worker, file)
  const block = await readOnce(worker, file, SIDE, turn, { layout: PSM.SINGLE_BLOCK })
  const passes = [reading, block]
  // İlaç kutusundaki iri marka adı ancak küçültülmüş fotoğrafta okunuyor.
  if (reading.good < 40 || detectProduct(`${reading.text} ${block.text}`) === 'medicine') {
    passes.push(await readOnce(worker, file, 800, turn, { even: false }))
  }
  const [main, other] = reading.good >= block.good ? [reading, block] : [block, reading]
  const missed = missedWords(other.sure, main.text)
  // Atlanan kelimeler de okunamayanlardan sayılır.
  return { ...main, total: main.total + missed, clear: main.clear && missed < 3, ...joinTexts(passes) }
}

const SIDE = 2400

export type Turn = 0 | 90 | 180 | 270

/** Fotoğraf okunmuyorsa yan ve ters çevirerek yeniden dener. */
async function readTurned(worker: Worker, file: Blob): Promise<{ reading: Pass; turn: Turn }> {
  const upright = await readOnce(worker, file, SIDE, 0)
  // Çok kelime okunduysa yön doğrudur; çevirmek bir şey kazandırmaz.
  if (upright.readable || upright.good >= 30) return { reading: upright, turn: 0 }
  let best: { turn: 90 | 180 | 270; good: number } | null = null
  for (const turn of [90, 270, 180] as const) {
    const probe = await readOnce(worker, file, 1300, turn)
    if (!best || probe.good > best.good) best = { turn, good: probe.good }
  }
  if (!best || best.good <= upright.good) return { reading: upright, turn: 0 }
  const turned = await readOnce(worker, file, SIDE, best.turn)
  return turned.good > upright.good
    ? { reading: turned, turn: best.turn }
    : { reading: upright, turn: 0 }
}
