// Fotoğraf okuma dosyalarını npm paketlerinden public/ocr altına kopyalar.
// Böylece uygulama hiçbir dış sunucuya bağlanmadan, çevrimdışı çalışır.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const modules = join(root, 'node_modules')
const out = join(root, 'public', 'ocr')
mkdirSync(out, { recursive: true })

copyFileSync(join(modules, 'tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'))
copyFileSync(
  join(modules, 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),
  join(out, 'tesseract-core-simd-lstm.wasm.js'),
)
for (const lang of ['eng', 'tur', 'fra', 'spa']) {
  copyFileSync(
    join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
    join(out, `${lang}.traineddata.gz`),
  )
}
