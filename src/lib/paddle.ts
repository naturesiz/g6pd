import { CJK } from './cjk'
import { prepare } from './image'
import { inReadingOrder } from './layout'
import type { Pass, Turn } from './ocr'
import type { Answer, RawLine, Request } from './paddle.worker'
import { type Line, ingredientsAreClear } from './quality'
import type { Spot, View } from './spot'

export type Model = 'latin' | 'cjk' | 'ko'

const asset = (path: string) => new URL(`./${path}`, document.baseURI).href

interface Reader {
  model: Model
  ready: Promise<void>
  read: (pixels: ImageData) => Promise<RawLine[]>
  stop: () => void
}
let current: Reader | null = null

function start(model: Model): Reader {
  const worker = new Worker(new URL('./paddle.worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { done: (lines: RawLine[]) => void; fail: (e: Error) => void }>()
  let lastId = 0
  const ask = (request: Omit<Extract<Request, { type: 'load' }>, 'id'> | Omit<Extract<Request, { type: 'read' }>, 'id'>) =>
    new Promise<RawLine[]>((done, fail) => {
      waiting.set(++lastId, { done, fail })
      worker.postMessage({ ...request, id: lastId })
    })
  worker.onmessage = ({ data: { id, lines = [], error } }: MessageEvent<Answer>) => {
    const call = waiting.get(id)
    waiting.delete(id)
    if (error) call?.fail(new Error(error))
    else call?.done(lines)
  }
  const stop = () => {
    worker.terminate()
    waiting.forEach(({ fail }) => fail(new Error('Okuyucu kapandı')))
    waiting.clear()
    if (current === reader) current = null
  }
  worker.onerror = stop
  const folder = model === 'latin' ? 'oku' : 'asya'
  const reader: Reader = {
    model,
    ready: ask({
      type: 'load',
      base: asset('oku/'),
      detector: asset('oku/det.onnx'),
      model: asset(`${folder}/${model}.onnx`),
      letters: asset(`${folder}/${model}.txt`),
    }).then(() => {}),
    read: (pixels) => ask({ type: 'read', pixels }),
    stop,
  }
  reader.ready.catch(stop)
  return reader
}

/** Aynı anda tek okuyucu açık kalır; telefonun belleği sınırlıdır. */
async function getReader(model: Model): Promise<Reader> {
  if (current?.model !== model) {
    current?.stop()
    current = start(model)
  }
  const reader = current!
  await reader.ready
  return reader
}

/** Dosyaları indirir ve hazırlar; service worker sonra çevrimdışı kullanım için saklar. */
export const preparePaddle = (model: Model) => getReader(model).then(() => {})

async function readLines(file: Blob, model: Model, side: number, turn: Turn) {
  const reader = await getReader(model)
  const canvas = await prepare(file, side, turn, false)
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  canvas.width = canvas.height = 0
  return reader.read(pixels)
}

/** Bu güvenin altındaki satır net okunmuş sayılmaz. */
const SURE = 0.85

/** Satırın harf sayısına göre ağırlıklı güveni. Tek bir kelimesi bile belirsizse satır net değildir. */
function confidenceOf(row: RawLine[]): number {
  const lettersIn = (p: RawLine) => (p.text.match(/\p{L}/gu) ?? []).length
  if (row.some((p) => lettersIn(p) >= 3 && p.mean < 0.75)) return 0
  const letters = row.reduce((n, p) => n + lettersIn(p), 0)
  return letters ? (100 * row.reduce((n, p) => n + p.mean * lettersIn(p), 0)) / letters : 0
}

/** Latin harfli fotoğrafı bir kez okur. */
export async function readLatin(file: Blob, side: number, turn: Turn): Promise<Pass> {
  const rows = inReadingOrder(await readLines(file, 'latin', side, turn))
  const view: View = { side, turn, angle: 0 }
  const spots: Spot[] = []
  const lines: Line[] = []
  const sure: string[] = []
  let text = ''
  let good = 0
  let total = 0
  for (const row of rows) {
    if (text) text += '\n'
    row.forEach((piece, i) => {
      if (i) text += ' '
      const letters = letterSpots(piece, text.length, view)
      for (const m of piece.text.matchAll(/\S+/g)) {
        const [first, last] = [letters[m.index]!, letters[m.index + m[0].length - 1]!]
        const box: Spot['box'] = [
          Math.min(first.box[0], last.box[0]), Math.min(first.box[1], last.box[1]),
          Math.max(first.box[2], last.box[2]), Math.max(first.box[3], last.box[3]),
        ]
        spots.push({ start: first.start, end: last.end, view, box, mean: piece.mean })
        if ((m[0].match(/\p{L}/gu) ?? []).length < 3) continue
        total++
        if (piece.mean < SURE) continue
        good++
        sure.push(m[0])
      }
      text += piece.text
    })
    lines.push({
      text: row.map((p) => p.text).join(' '),
      confidence: confidenceOf(row),
    })
  }
  const readable = good >= 8 && good / total >= 0.6
  return { text, good, total, readable, clear: readable && ingredientsAreClear(lines), sure, spots }
}

/** Yazı yan ya da ters duruyorsa doğru yönü bulur. */
export async function readBestTurn(file: Blob, side: number): Promise<{ pass: Pass; turn: Turn }> {
  let best: { pass: Pass; turn: Turn } = { pass: await readLatin(file, side, 0), turn: 0 }
  const enough = (p: Pass) => p.good >= 4 && p.good / p.total >= 0.7
  for (const turn of [90, 270, 180] as const) {
    if (enough(best.pass)) break
    const pass = await readLatin(file, side, turn)
    if (pass.good > best.pass.good) best = { pass, turn }
  }
  return best
}

async function readAsianOnce(file: Blob, model: Model, turn: Turn): Promise<Pass> {
  const view: View = { side: 2000, turn, angle: 0 }
  const src = await readLines(file, model, view.side, turn)
  const spots: Spot[] = []
  let at = 0
  let good = 0
  let total = 0
  for (const line of src) {
    spots.push(...letterSpots(line, at, view))
    at += line.text.length + 1
    const letters = [...line.text].filter((c) => CJK.test(c)).length
    total += letters / 2
    if (line.mean >= SURE) good += letters / 2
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
function letterSpots({ text, box }: RawLine, at: number, view: View): Spot[] {
  const xs = box.map((p) => p[0])
  const ys = box.map((p) => p[1])
  const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const upright = bottom - top > 1.5 * (right - left)
  const step = (upright ? bottom - top : right - left) / text.length
  // Konumlar metindeki sıraya göre tutulur; bazı Çince harfler iki birimdir.
  return Array.from({ length: text.length }, (_, i) => ({
    start: at + i,
    end: at + i + 1,
    view,
    box: upright
      ? [left, top + i * step, right, top + (i + 1) * step]
      : [left + i * step, top, left + (i + 1) * step, bottom],
  }))
}

export async function readAsianPhoto(file: Blob, model: Model): Promise<Pass> {
  let best = await readAsianOnce(file, model, 0)
  if (best.readable || best.good >= 15) return best
  for (const turn of [90, 270, 180] as const) {
    const next = await readAsianOnce(file, model, turn)
    if (next.good > best.good) best = next
    if (best.readable) break
  }
  return best
}
