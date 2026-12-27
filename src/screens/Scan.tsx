import { type ChangeEvent, type JSX, Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { BeanPod } from '../BeanPod'
import { AskIcon, BlurIcon, CameraIcon, CheckIcon, PhotoIcon, StopIcon } from '../icons'
import type { Match, Product, Report, Verdict } from '../lib/check'
import { check, list } from '../lib/data'
import { type Reading, readPhoto } from '../lib/ocr'
import { useFamily } from '../lib/store'
import { ItemCard } from './ItemCard'

interface Photo {
  id: number
  url: string
  reading?: Reading
  failed?: boolean
}

let nextId = 1

export function Scan({ onHelp }: { onHelp: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [typed, setTyped] = useState('')
  const [typing, setTyping] = useState(false)
  const [complete, setComplete] = useState(false)
  const [product, setProduct] = useState<Product>()
  const family = useFamily()
  const queue = useRef(Promise.resolve())

  function addPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    setComplete(false)
    const added = files.map((file) => ({ file, id: nextId++, url: URL.createObjectURL(file) }))
    setPhotos((p) => [...p, ...added.map(({ id, url }) => ({ id, url }))])
    for (const { file, id } of added) {
      const finish = (result: Partial<Photo>) =>
        setPhotos((p) => p.map((x) => (x.id === id ? { ...x, ...result } : x)))
      // Fotoğraflar sırayla okunur; telefonun belleği dolmasın.
      queue.current = queue.current.then(() =>
        readPhoto(file).then(
          (reading) => finish({ reading }),
          () => finish({ failed: true }),
        ),
      )
    }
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
    window.scrollTo(0, 0)
  }

  const busy = photos.some((p) => !p.reading && !p.failed)
  const text = [...photos.map((p) => p.reading?.text ?? ''), typed].filter((t) => t.trim()).join('\n\n')
  const readable = photos.every((p) => p.reading?.clear)
  const report = useMemo(
    () =>
      check(text, { readable, complete, product, approved: new Set(family.approved) }),
    [text, readable, complete, product, family.approved],
  )
  const started = photos.length > 0 || typed.trim().length > 2
  // Tehlike bulunduysa diğer fotoğrafların bitmesi beklenmez.
  const showReport = started && (!busy || report.verdict === 'danger')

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
            <Completeness report={report} onYes={() => {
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
          {showReport && report.verdict === 'unread' && (
            <section className="question">
              <h2>Olmuyorsa yazıyı kopyala</h2>
              <p>
                Fotoğraflar uygulamasında etiketi aç, yazının üstüne basılı tut ve Kopyala’ya dokun.
                Buraya dönüp yapıştır, okunamayan fotoğrafı sil.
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
                        : p.reading.clear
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
    text: 'Bu ürün kontrol edilmedi. Daha yakından ve parlamasız bir fotoğraf çek.',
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

function Completeness({ report, onYes }: { report: Report; onYes: () => void }) {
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
