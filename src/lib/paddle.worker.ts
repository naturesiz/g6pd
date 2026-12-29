import { init } from 'esearch-ocr'
import * as ort from 'onnxruntime-web/wasm'

/** Okuma telefonda saniyeler sürer; kamera görüntüsü donmasın diye ayrı iş parçacığında çalışır. */
export type Request =
  | { id: number; type: 'load'; base: string; detector: string; model: string; letters: string }
  | { id: number; type: 'read'; pixels: ImageData }

export interface RawLine {
  text: string
  /** Satırın okunma güveni, 0-1 */
  mean: number
  /** Sol üst, sağ üst, sağ alt, sol alt */
  box: [number, number][]
}
export type Answer = { id: number; lines?: RawLine[]; error?: string }

let reader: Awaited<ReturnType<typeof init>> | undefined

async function load(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res
}

async function handle(request: Request): Promise<RawLine[] | undefined> {
  if (request.type === 'read') {
    const { src } = await reader!.ocr(request.pixels)
    return src.map(({ text, mean, box }) => ({ text, mean, box }))
  }
  // GitHub Pages çok iş parçacığı için gereken başlıkları göndermez.
  ort.env.logLevel = 'error'
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = request.base
  const [det, rec, letters] = await Promise.all([
    load(request.detector).then((r) => r.arrayBuffer()),
    load(request.model).then((r) => r.arrayBuffer()),
    load(request.letters).then((r) => r.text()),
  ])
  reader = await init({ det: { input: det }, rec: { input: rec, decodeDic: letters }, ort })
  return
}

let last: Promise<unknown> = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Request>) => {
  last = last.then(() =>
    handle(data).then(
      (lines) => self.postMessage({ id: data.id, lines } satisfies Answer),
      (error) => self.postMessage({ id: data.id, error: String(error) } satisfies Answer),
    ),
  )
}
