// Fotoğraf okuma dosyalarını hazırlar; uygulama çalışırken hiçbir dış sunucuya bağlanmaz.
// public/ocr: Latin harfleri (npm paketlerinden). public/asya: Japonca, Çince, Korece (PaddleOCR, Apache-2.0).
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const modules = join(root, 'node_modules')
const latin = join(root, 'public', 'ocr')
const asian = join(root, 'public', 'asya')
mkdirSync(latin, { recursive: true })
mkdirSync(asian, { recursive: true })

copyFileSync(join(modules, 'tesseract.js/dist/worker.min.js'), join(latin, 'worker.min.js'))
copyFileSync(
  join(modules, 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),
  join(latin, 'tesseract-core-simd-lstm.wasm.js'),
)
for (const lang of ['eng', 'tur', 'fra', 'spa']) {
  copyFileSync(
    join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
    join(latin, `${lang}.traineddata.gz`),
  )
}

for (const file of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  copyFileSync(join(modules, 'onnxruntime-web/dist', file), join(asian, file))
}

/** Sürümü ve özeti sabit modeller; içerik değişirse derleme durur. */
const MODELS = [
  {
    name: 'det',
    repo: 'PP-OCRv5_mobile_det_onnx',
    revision: 'e6f4fa85f00e168c862bc462aebca69eef9b3d3d',
    sha256: 'a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d',
  },
  {
    name: 'cjk',
    repo: 'PP-OCRv5_mobile_rec_onnx',
    revision: 'ed152b8b495f84de93cda5709d768548a9127622',
    sha256: 'da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092',
    letters: true,
  },
  {
    name: 'ko',
    repo: 'korean_PP-OCRv5_mobile_rec_onnx',
    revision: '5c6f574b8e2230adf4287b33e736d71b9fabd28e',
    sha256: '92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08',
    letters: true,
  },
]

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return Buffer.from(await res.arrayBuffer())
    } catch (error) {
      if (attempt === 4) throw new Error(`İndirilemedi: ${url}`, { cause: error })
      await new Promise((r) => setTimeout(r, attempt * 2000))
    }
  }
}

for (const m of MODELS) {
  const base = `https://huggingface.co/PaddlePaddle/${m.repo}/resolve/${m.revision}`
  const file = join(asian, `${m.name}.onnx`)
  if (!existsSync(file) || sha256(readFileSync(file)) !== m.sha256) {
    const data = await download(`${base}/inference.onnx`)
    if (sha256(data) !== m.sha256) throw new Error(`${m.repo}: dosya özeti tutmuyor`)
    writeFileSync(file, data)
  }
  const letters = join(asian, `${m.name}.txt`)
  if (m.letters && !existsSync(letters)) {
    const config = parse((await download(`${base}/inference.yml`)).toString('utf8'))
    writeFileSync(letters, config.PostProcess.character_dict.join('\n'))
  }
}
