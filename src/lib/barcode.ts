import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { prepare } from './image'
import type { Spot, View } from './spot'

/** Okunan yazıya eklenen barkod satırı; aynı satır listede olmayan barkodu bildirmek için de aranır. */
export const BARCODE_LINE = 'Barkod'

/**
 * Ürün numarasını verir. Çizgili barkodda numaranın kendisi, ilaç kutularındaki karekodda
 * ise "01" alanı ürün numarasıdır; ardından seri numarası ve son kullanma tarihi gelir.
 */
export function productNumber(code: string): string | undefined {
  const digits = /^\d{12,13}$/.exec(code)?.[0] ?? /^(?:\][a-zA-Z]\d|\u001d)?\(?01\)?(\d{14})/.exec(code)?.[1]
  return digits?.replace(/^0+/, '')
}

const VIEW: View = { side: 2400, turn: 0, angle: 0 }

/** Fotoğraftaki barkod ve karekodları bulur; okuyucu ilk kullanımda yüklenir. */
export async function readBarcodeLines(file: Blob): Promise<{ text: string; spots: Spot[] }> {
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader')
  prepareZXingModule({ overrides: { locateFile: () => wasmUrl } })
  const canvas = await prepare(file, VIEW.side, VIEW.turn, false)
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  canvas.width = canvas.height = 0
  const codes = await readBarcodes(pixels, {
    formats: ['EAN13', 'UPCA', 'DataMatrix', 'Code128', 'QRCode'],
    tryHarder: true,
    maxNumberOfSymbols: 6,
    textMode: 'Plain',
  })

  let text = ''
  const spots: Spot[] = []
  for (const { text: code, position } of codes) {
    const number = productNumber(code)
    if (!number || text.includes(number)) continue
    const corners = [position.topLeft, position.topRight, position.bottomRight, position.bottomLeft]
    const xs = corners.map((p) => p.x)
    const ys = corners.map((p) => p.y)
    if (text) text += '\n'
    text += `${BARCODE_LINE} `
    spots.push({
      start: text.length,
      end: text.length + number.length,
      view: VIEW,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    })
    text += number
  }
  return { text, spots }
}
