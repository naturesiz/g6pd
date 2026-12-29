import { useEffect, useRef, useState } from 'react'
import { CameraIcon } from '../icons'
import { barcodeLines, findCodes } from '../lib/barcode'
import { list } from '../lib/data'
import { currentDrugs } from '../lib/drug-data'
import { type Area, frameArea, lookFor } from '../lib/live'
import { type Pass, bigWords, inOrder, readLive } from '../lib/ocr'

const HINTS = {
  start: 'İlacın büyük yazılı adını ya da barkodunu çerçeveye getir.',
  near: 'Bölüm göründü. Sabit tut.',
  code: 'Barkod okundu ama kayıtlı değil. Bu, güvenli demek değildir. İlacın büyük yazılı adını göster.',
  slow: 'Bulunamadı. Yazı düz dursun, bir karış uzaktan ve parlamadan tut. Ya da Şimdi çek’e dokun.',
}

const SLOW_MS = 20_000
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** iPhone'daki kamera ayarları TypeScript'in tanımlarında yoktur. */
type Extras = { torch?: boolean; zoom?: { min: number; max: number } }

interface Props {
  /** `live`, yakalanan karenin kamera açıkken okunan yazısıdır */
  onCapture: (file: File, live?: Pass) => void
  onClose: () => void
}

/** Kamera açıkken barkodu ve gerekli bölümü arar, bulunca kareyi kendisi yakalar. */
export function Live({ onCapture, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<MediaStreamTrack>(undefined)
  const done = useRef(false)
  const [hint, setHint] = useState<keyof typeof HINTS>('start')
  const [problem, setProblem] = useState<'denied' | 'missing'>()
  const [extras, setExtras] = useState<Extras>({})
  const [torch, setTorch] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const handlers = useRef({ onCapture, onClose })
  handlers.current = { onCapture, onClose }

  function finish(file: File, live?: Pass) {
    if (done.current) return
    done.current = true
    handlers.current.onCapture(file, live)
  }

  /** Görüntünün o anki karesi; `area` verilmezse tamamı */
  function grab(area?: Area): HTMLCanvasElement | undefined {
    const v = video.current
    if (!v?.videoWidth || v.paused) return
    const { x, y, width, height } = area ?? { x: 0, y: 0, width: v.videoWidth, height: v.videoHeight }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, x, y, width, height, 0, 0, width, height)
    return canvas
  }

  function framed(): Area | undefined {
    const v = video.current
    if (!v?.videoWidth || !frame.current) return
    const screen = v.getBoundingClientRect()
    const box = frame.current.getBoundingClientRect()
    return frameArea({ width: v.videoWidth, height: v.videoHeight }, screen, {
      x: box.x - screen.x,
      y: box.y - screen.y,
      width: box.width,
      height: box.height,
    })
  }

  useEffect(() => {
    done.current = false
    let stopped = false
    const active = () => !stopped && !done.current
    const el = dialog.current!
    if (!el.open) el.showModal()

    async function watchCodes() {
      while (active()) {
        const canvas = grab()
        if (canvas) {
          const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
          const codes = await findCodes(pixels).catch(() => [])
          if (!active()) return
          if (codes.some((c) => list.barcodes.has(c.number) || currentDrugs()?.barcodes.has(c.number))) {
            const view = { side: Math.max(canvas.width, canvas.height), turn: 0, angle: 0 } as const
            const lines = barcodeLines(codes, view)
            return finish(await toFile(canvas), { ...lines, good: 0, total: 0, readable: false, clear: false, sure: [] })
          }
          if (codes.length) setHint('code')
          canvas.width = canvas.height = 0
        }
        await wait(250)
      }
    }

    async function watchText() {
      let seen = 0
      while (active()) {
        const canvas = grab(framed())
        if (!canvas) {
          await wait(200)
          continue
        }
        const file = await toFile(canvas)
        canvas.width = canvas.height = 0
        const pass = await inOrder(async () => (active() ? readLive(file) : undefined)).catch(() => undefined)
        if (!active()) return
        const sight = pass && lookFor(pass.text, bigWords(pass), currentDrugs())
        if (sight === 'danger') return finish(file, pass)
        seen = sight ? seen + 1 : 0
        if (sight) {
          // Net okunmayan kare yakalanmaz, ama üst üste görülüyorsa daha iyisi beklenmez.
          if (pass!.readable || seen >= 2) return finish(file, pass)
          setHint('near')
        }
        await wait(pass ? 100 : 1000)
      }
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setProblem('missing')
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      } catch (error) {
        if (active()) setProblem((error as Error).name === 'NotAllowedError' ? 'denied' : 'missing')
        return
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop())
      track.current = stream.getVideoTracks()[0]
      setExtras((track.current?.getCapabilities?.() ?? {}) as Extras)
      video.current!.srcObject = stream
      await video.current!.play().catch(() => {})
      void watchCodes()
      void watchText()
    }
    void start()

    const slow = setTimeout(() => active() && setHint((h) => (h === 'code' ? h : 'slow')), SLOW_MS)
    // iPhone arkaya alınan uygulamanın kamerasını durdurur; donmuş görüntü bırakılmaz.
    const hidden = () => document.visibilityState === 'hidden' && track.current && handlers.current.onClose()
    document.addEventListener('visibilitychange', hidden)
    return () => {
      stopped = true
      clearTimeout(slow)
      document.removeEventListener('visibilitychange', hidden)
      track.current?.stop()
      track.current = undefined
      el.close()
    }
  }, [])

  const adjust = (settings: object) =>
    track.current?.applyConstraints({ advanced: [settings] }).then(
      () => true,
      () => false,
    )

  async function shoot() {
    const canvas = grab()
    if (canvas) finish(await toFile(canvas))
  }

  return (
    <dialog
      ref={dialog}
      className="live"
      aria-label="Otomatik tarama"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {problem ? (
        <div className="problem">
          <h2>{problem === 'denied' ? 'Kameraya izin verilmedi' : 'Kamera açılamadı'}</h2>
          <p>
            {problem === 'denied'
              ? 'Uygulamayı kapatıp yeniden aç, sorulunca İzin Ver’e dokun. İzin vermeden de fotoğraf çekebilirsin.'
              : 'Kamerayı başka bir uygulama kullanıyor olabilir. Fotoğraf çekerek devam edebilirsin.'}
          </p>
          <label className="solid big">
            <CameraIcon />
            Fotoğraf çek
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => e.target.files?.[0] && finish(e.target.files[0])}
            />
          </label>
        </div>
      ) : (
        <>
          <video ref={video} playsInline muted autoPlay />
          <div ref={frame} className="frame" />
          <p role="status">{HINTS[hint]}</p>
        </>
      )}
      <div className="controls">
        <button className="outline big" onClick={onClose}>
          Vazgeç
        </button>
        {!problem && (
          <button className="solid big" onClick={shoot}>
            Şimdi çek
          </button>
        )}
      </div>
      {!problem && (
        <div className="extras">
          {extras.torch && (
            <button
              aria-pressed={torch}
              onClick={async () => (await adjust({ torch: !torch })) && setTorch(!torch)}
            >
              Işık
            </button>
          )}
          {extras.zoom && extras.zoom.min <= 1 && extras.zoom.max >= 2 && (
            <button
              aria-pressed={zoomed}
              onClick={async () => (await adjust({ zoom: zoomed ? 1 : 2 })) && setZoomed(!zoomed)}
            >
              Yakınlaştır
            </button>
          )}
        </div>
      )}
    </dialog>
  )
}

const toFile = (canvas: HTMLCanvasElement) =>
  new Promise<File>((done, fail) =>
    canvas.toBlob(
      (blob) => (blob ? done(new File([blob], 'kare.jpg', { type: blob.type })) : fail(new Error('kare'))),
      'image/jpeg',
      0.95,
    ),
  )
