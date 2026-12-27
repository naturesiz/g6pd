import { type ChangeEvent, type JSX, Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { BeanPod } from '../BeanPod'
import { AskIcon, BlurIcon, CameraIcon, CheckIcon, PhotoIcon, StopIcon } from '../icons'
import type { Match, Product, Report, Verdict } from '../lib/check'
import { check, list } from '../lib/data'
import { type Reading, type Script, prepareScript, readPhoto } from '../lib/ocr'
import { useFamily } from '../lib/store'
import { ItemCard } from './ItemCard'

interface Photo {
  id: number
  url: string
  file: File
  reading?: Reading
  failed?: boolean
}

const SCRIPTS: { id: Script; label: string }[] = [
  { id: 'latin', label: 'Latin harfleri' },
  { id: 'ja', label: 'Japonca 日本語' },
  { id: 'ko', label: 'Korece 한국어' },
  { id: 'zh', label: 'Çince 中文' },
]

let nextId = 1

export function Scan({ onHelp }: { onHelp: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [typed, setTyped] = useState('')
  const [typing, setTyping] = useState(false)
  const [complete, setComplete] = useState(false)
  const [product, setProduct] = useState<Product>()
  const [script, setScript] = useState<Script>('latin')
  const family = useFamily()
  const [loading, setLoading] = useState<'busy' | 'failed'>()
  const queue = useRef(Promise.resolve())
  const scriptRef = useRef<Script>('latin')

  function addPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    setComplete(false)
    const added = files.map((file) => ({ file, id: nextId++, url: URL.createObjectURL(file) }))
    setPhotos((p) => [...p, ...added])
    added.forEach((p) => read(p, script))
  }

  function read({ id, file }: Photo, as: Script) {
    // Fotoğraflar sırayla okunur; telefonun belleği dolmasın.
    queue.current = queue.current.then(async () => {
      const result = await readPhoto(file, as).then(
        (reading) => ({ reading }),
        () => ({ failed: true }),
      )
      // Bu arada dil değiştiyse sonuç eskidir, sıradaki okuma beklenir.
      setPhotos((p) => p.map((x) => (x.id === id && scriptRef.current === as ? { ...x, ...result } : x)))
    })
  }

  function changeScript(next: Script) {
    if (next === script) return
    scriptRef.current = next
    setScript(next)
    setComplete(false)
    setLoading('busy')
    prepareScript(next).then(
      () => scriptRef.current === next && setLoading(undefined),
      () => scriptRef.current === next && setLoading('failed'),
    )
    setPhotos((p) => p.map(({ id, url, file }) => ({ id, url, file })))
    photos.forEach((p) => read(p, next))
  }

  function remove(photo: Photo) {
    URL.revokeObjectURL(photo.url)
    setPhotos((p) => p.filter((x) => x.id !== photo.id))
    setComplete(false)
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.url))
    setPhotos([])
    setTyped('')
    setTyping(false)
    setComplete(false)
    setProduct(undefined)
    scriptRef.current = 'latin'
    setScript('latin')
    setLoading(undefined)
    window.scrollTo(0, 0)
  }

  const busy = photos.some((p) => !p.reading && !p.failed)
  const text = [...photos.map((p) => p.reading?.text ?? ''), typed].filter((t) => t.trim()).join('\n\n')
  // Asya yazılarında eksik okuma fark edilemez; fotoğraf varken sonuç en iyi "kontrol bitmedi" olur.
  const asianPhoto = script !== 'latin' && photos.length > 0
  const readable = photos.every((p) => (asianPhoto ? p.reading?.readable : p.reading?.clear))
  const report = useMemo(
    () =>
      check(text, { readable, complete: complete && !asianPhoto, product, approved: new Set(family.approved) }),
    [text, readable, complete, asianPhoto, product, family.approved],
  )
  const started = photos.length > 0 || typed.trim().length > 2
  // Tehlike bulunduysa diğer fotoğrafların bitmesi beklenmez.
  const showReport = started && (!busy || report.verdict === 'danger')

  const scripts = (
    <fieldset>
      <legend>Etiketin yazısı</legend>
      <div className="chips">
        {SCRIPTS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={s.id === script}
            onClick={() => changeScript(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {script !== 'latin' && (
        <p role="status">
          {loading === 'busy'
            ? 'Bu yazının okuma dosyaları hazırlanıyor. İlk seferde internetten yaklaşık 35 MB iner.'
            : loading === 'failed'
              ? 'Okuma dosyaları inemedi. İnternete bağlanıp yeniden seç.'
              : 'Hazır, internetsiz de çalışır.'}
        </p>
      )}
    </fieldset>
  )

  const pickers = (
    <div className="pickers">
      <label className="solid big">
        <CameraIcon />
        {started ? 'Bir yüzünü daha çek' : 'Etiketin fotoğrafını çek'}
        <input type="file" accept="image/*" capture="environment" onChange={addPhotos} />
      </label>
      <label className="outline big">
        <PhotoIcon />
        Galeriden seç
        <input type="file" accept="image/*" multiple onChange={addPhotos} />
      </label>
    </div>
  )

  if (!started) {
    return (
      <>
        <header className="hero">
          <div className="wrap">
            <div>
              <h1>Yemeden, içmeden önce etiketi çek</h1>
              <p>
                Paketin arkasındaki <b>içindekiler</b> yazısı {list.items.length} maddelik G6PD
                listesiyle karşılaştırılır.
              </p>
            </div>
            <BeanPod />
          </div>
        </header>
        <div className="wrap start">
          {scripts}
          {pickers}
          <ol className="steps">
            <li>Yazıya yaklaş, kadrajı içindekiler bölümü doldursun.</li>
            <li>Işığın yazıda parlamamasına dikkat et.</li>
            <li>İlaçta kutunun etkin madde yazan yüzünü çek.</li>
          </ol>
          {typing ? (
            <TypedText value={typed} onChange={setTyped} />
          ) : (
            <button className="quiet" onClick={() => setTyping(true)}>
              Yazıyı elle gir veya yapıştır
            </button>
          )}
        </div>
      </>
    )
  }

  return (
    <>
      <div aria-live="polite">
        {showReport ? (
          <Banner report={report} onHelp={onHelp} />
        ) : (
          <section className="banner reading">
            <div className="wrap">
              <h1>Etiket okunuyor</h1>
              <p>Yazının uzunluğuna göre yarım dakika sürebilir. Sonuç çıkmadan yeme.</p>
              <progress />
            </div>
          </section>
        )}
      </div>
      <div className="wrap result">
        <div>
          {showReport && report.verdict === 'partial' && (
            <Completeness report={report} asian={asianPhoto} onYes={() => {
                setComplete(true)
                window.scrollTo(0, 0)
              }} />
          )}
          {showReport && report.matches.length > 0 && (
            <section>
              <h2>Etikette bulunanlar</h2>
              {report.matches.map((m) => (
                <ItemCard key={m.item.id} item={m.item} match={m} />
              ))}
            </section>
          )}
          {pickers}
          {showReport && (report.verdict === 'unread' || (asianPhoto && report.verdict === 'partial')) && (
            <section className="question">
              <h2>Yazıyı kopyalayıp yapıştırabilirsin</h2>
              <p>
                Fotoğraflar uygulamasında etiketi aç, yazının üstüne basılı tut ve Kopyala’ya dokun.
                Buraya dönüp yapıştır, sonra çektiğin fotoğrafı buradan sil.
              </p>
              <button className="quiet" onClick={() => setTyping(true)}>
                Yazıyı yapıştır
              </button>
            </section>
          )}
          <button className="quiet" onClick={reset}>
            Yeni ürün kontrol et
          </button>
        </div>
        <div>
          {photos.length > 0 && (
            <ul className="photos">
              {photos.map((p) => (
                <li key={p.id}>
                  <img src={p.url} alt="Çekilen etiket" />
                  <span>
                    {p.failed
                      ? 'Açılamadı, sil ve yeniden çek'
                      : !p.reading
                        ? 'Okunuyor'
                        : p.reading.clear || (script !== 'latin' && p.reading.readable)
                          ? `${p.reading.good} kelime okundu`
                          : p.reading.readable
                            ? 'İçindekilerin bir kısmı net değil, sil ve daha yakından çek'
                            : 'İyi okunamadı, sil ve yeniden çek'}
                  </span>
                  <button className="quiet" onClick={() => remove(p)}>
                    Sil
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photos.length > 0 && scripts}
          {showReport && (
            <>
              <fieldset>
                <legend>Bu ürün ne?</legend>
                {(['food', 'medicine'] as const).map((p) => (
                  <label key={p}>
                    <input
                      type="radio"
                      name="product"
                      checked={report.product === p}
                      onChange={() => setProduct(p)}
                    />
                    {p === 'food' ? 'Yiyecek, içecek' : 'İlaç, vitamin, takviye'}
                  </label>
                ))}
              </fieldset>
              <details className="text">
                <summary>Okunan yazıyı göster</summary>
                <p>
                  <Highlighted text={text} matches={report.matches} />
                </p>
              </details>
            </>
          )}
          {typing && <TypedText value={typed} onChange={setTyped} />}
        </div>
      </div>
    </>
  )
}

const BANNERS: Record<Verdict, { icon: () => JSX.Element; title: string; text: string }> = {
  danger: {
    icon: StopIcon,
    title: 'Tehlikeli, kullanma',
    text: 'Bu üründe G6PD eksikliğinde kaçınılacak bir madde bulundu. Yeme, içme, sürme.',
  },
  ask: {
    icon: AskIcon,
    title: 'Dur, önce ailene sor',
    text: 'Bu üründe sorulması gereken bir madde bulundu. Cevap almadan kullanma.',
  },
  unread: {
    icon: BlurIcon,
    title: 'Yazı okunamadı',
    text: 'Bu ürün kontrol edilmedi. Yazı türü doğru seçili mi bak, sonra daha yakından ve parlamasız bir fotoğraf çek.',
  },
  partial: {
    icon: BlurIcon,
    title: 'Kontrol bitmedi',
    text: 'Okunan yerde riskli madde görülmedi ama içindekiler bölümünün tamamı gerekli.',
  },
  clear: {
    icon: CheckIcon,
    title: 'Listede yasaklı madde bulunmadı',
    text: 'Okunan içindekilerde kaçınılacak bir madde yok. Bu, yüzde yüz güvenli demek değildir. Emin değilsen ailene sor.',
  },
}

function Banner({ report, onHelp }: { report: Report; onHelp: () => void }) {
  const { contactName, contactPhone } = useFamily()
  const { icon: Icon, title, text } = BANNERS[report.verdict]
  const unknownMedicine =
    report.verdict === 'ask' && !report.matches.some((m) => m.level === 'ask' && !m.approved)
  const urgent = report.verdict === 'danger' || report.verdict === 'ask'

  return (
    <section className={`banner ${report.verdict}`}>
      <div className="wrap">
        <Icon />
        <div>
          <h1>{title}</h1>
          <p>
            {unknownMedicine
              ? 'Bu ilaç ya da takviyenin etkin maddesi listede yok. Listede olmaması güvenli olduğunu göstermez.'
              : text}
          </p>
          {urgent && (
            <p className="actions">
              {contactPhone && (
                <a className="outline" href={`tel:${contactPhone.replace(/[^\d+]/g, '')}`}>
                  {contactName || 'Ailemi'} ara
                </a>
              )}
              <button className="outline" onClick={onHelp}>
                Yedim, ne yapmalıyım?
              </button>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

function Completeness({
  report,
  asian,
  onYes,
}: {
  report: Report
  asian: boolean
  onYes: () => void
}) {
  if (asian) {
    return (
      <section className="question">
        <h2>Bu yazıda kesin sonuç verilemiyor</h2>
        <p>
          Japonca, Korece ve Çince fotoğraflarda bazı harfler atlanabiliyor. Riskli madde görülmemesi
          olmadığını göstermez. Satıcıya Yardım sekmesindeki kartı göster ya da ailene sor.
        </p>
      </section>
    )
  }
  if (!report.hasIngredientHeading) {
    return (
      <section className="question">
        <h2>İçindekiler yazısı bulunamadı</h2>
        <p>Paketin arkasında “İçindekiler” veya “Ingredients” ile başlayan bölümü çek.</p>
      </section>
    )
  }
  return (
    <section className="question">
      <h2>İçindekiler bölümünün tamamı fotoğrafta mı?</h2>
      <p>İlk kelimeden son noktaya kadar görünmeli. Kesik ya da kıvrımda kalan yer olmamalı.</p>
      <button className="solid" onClick={onYes}>
        Evet, tamamı görünüyor
      </button>
      <p>Değilse aşağıdan bir fotoğraf daha ekle.</p>
    </section>
  )
}

function TypedText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <form
      className="typed"
      onSubmit={(e) => {
        e.preventDefault()
        onChange(draft)
        window.scrollTo(0, 0)
      }}
    >
      <label htmlFor="typed">İçindekiler yazısı</label>
      <textarea
        id="typed"
        rows={5}
        value={draft}
        placeholder="İçindekiler: ..."
        onChange={(e) => setDraft(e.target.value)}
      />
      <button className="solid">Kontrol et</button>
    </form>
  )
}

function Highlighted({ text, matches }: { text: string; matches: Match[] }) {
  const parts = []
  let at = 0
  for (const m of [...matches].sort((a, b) => a.start - b.start)) {
    if (m.start < at) continue
    parts.push(
      <Fragment key={m.start}>
        {text.slice(at, m.start)}
        <mark className={m.level}>{text.slice(m.start, m.end)}</mark>
      </Fragment>,
    )
    at = m.end
  }
  return (
    <>
      {parts}
      {text.slice(at)}
    </>
  )
}
