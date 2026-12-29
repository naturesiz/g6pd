import { type ChangeEvent, type JSX, Fragment, useEffect, useMemo, useRef, useState } from 'react'
import bean from '../assets/bakla.webp'
import { AskIcon, BlurIcon, CameraIcon, CheckIcon, HomeIcon, MenuIcon, PhotoIcon, ScanIcon, SearchIcon, StopIcon } from '../icons'
import type { Match, Product, Report, Verdict } from '../lib/check'
import { useDrugs } from '../lib/drug-data'
import type { Drug } from '../lib/drugs'
import { type CheckEntry, type Entry, remember } from '../lib/history'
import { thumbnail } from '../lib/image'
import { type Pass, type Reading, type Script, bigWords, inOrder, prepareScript, readPhoto } from '../lib/ocr'
import { headline } from '../lib/reason'
import { clipOf, isAsianPhoto, readRate, reportOf, textOf } from '../lib/report'
import { type Clip, clipMatches } from '../lib/spot'
import { useFamily } from '../lib/store'
import { type Mood, Mascot } from '../Mascot'
import { DrugPicker, DrugRecord } from './DrugPicker'
import { ItemCard } from './ItemCard'
import { Live } from './Live'
import { Recent } from './Recent'

interface Photo {
  id: number
  url: string
  /** Son kontrollerden açılan fotoğrafın kendisi saklanmadığı için yoktur */
  file?: File
  thumb?: string
  /** Otomatik taramada kamera açıkken okunan yazı */
  live?: Pass
  clips?: Clip[]
  reading?: Reading
  /** İlk okuma göründü, ayrıntılı okuma sürüyor */
  early?: boolean
  failed?: boolean
}

const SCRIPTS: { id: Script; label: string }[] = [
  { id: 'latin', label: 'Latin harfleri' },
  { id: 'ja', label: 'Japonca 日本語' },
  { id: 'ko', label: 'Korece 한국어' },
  { id: 'zh', label: 'Çince 中文' },
]

const PRODUCTS = { food: 'Yiyecek, içecek', medicine: 'İlaç, vitamin, takviye', menu: 'Restoran menüsü' }

let nextId = 1

/** home: boş ana ekran, busy: okunuyor, urgent: riskli madde bulundu */
export type ScanStatus = 'home' | 'busy' | 'result' | 'urgent'

interface Props {
  /** Son kontrollerden açılan kayıt */
  saved?: CheckEntry
  onStatus: (status: ScanStatus) => void
  onHome: () => void
  onHelp: () => void
  /** Garson kartını, etiketin yazısına uygun dilde açar */
  onCard: (script: Script) => void
  onSearch: () => void
  onOpen: (entry: Entry) => void
}

export function Scan({ saved, onStatus, onHome, onHelp, onCard, onSearch, onOpen }: Props) {
  const [entryId] = useState(() => saved?.id ?? `${Date.now()}-${Math.random()}`)
  const [photos, setPhotos] = useState<Photo[]>(
    () => saved?.photos.map((p) => ({ ...p, id: nextId++, url: p.thumb, failed: !p.reading })) ?? [],
  )
  const [typed, setTyped] = useState(saved?.typed ?? '')
  const [typing, setTyping] = useState(!!saved?.typed)
  const [complete, setComplete] = useState(saved?.complete ?? false)
  const [product, setProduct] = useState<Product | undefined>(saved?.product)
  const [script, setScript] = useState<Script>(saved?.script ?? 'latin')
  const [drug, setDrug] = useState(saved?.drug)
  const drugs = useDrugs()
  const family = useFamily()
  const [scanning, setScanning] = useState(false)
  const [loading, setLoading] = useState<'busy' | 'failed'>()
  const scriptRef = useRef<Script>(script)

  function addPhotos(e: ChangeEvent<HTMLInputElement>, kind?: Product) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    if (kind) setProduct(kind)
    add(files)
  }

  function add(files: File[], live?: Pass) {
    setComplete(false)
    setDrug(undefined)
    const added = files.map((file) => ({ file, live, id: nextId++, url: URL.createObjectURL(file) }))
    setPhotos((p) => [...p, ...added])
    added.forEach((p) => read(p, script))
  }

  function read({ id, file, live }: Photo, as: Script) {
    if (!file) return
    void inOrder(async () => {
      const thumb = await thumbnail(file).catch(() => '')
      // Bu arada dil değiştiyse sonuç eskidir, sıradaki okuma beklenir.
      const show = (result: Partial<Photo>) =>
        setPhotos((p) => p.map((x) => (x.id === id && scriptRef.current === as ? { ...x, ...result } : x)))
      const readingOf = ({ spots, ...reading }: Pass): Reading => ({
        ...reading,
        words: bigWords({ text: reading.text, spots }),
      })
      try {
        const pass = await readPhoto(file, as, {
          live,
          onEarly: (first) => show({ reading: readingOf(first), early: true, thumb }),
        })
        const clips = await clipMatches(file, pass.text, pass.spots).catch(() => [])
        show({ reading: readingOf(pass), early: false, thumb, clips })
      } catch {
        show({ failed: true, reading: undefined, early: false, thumb })
      }
    })
  }

  function changeScript(next: Script) {
    if (next === script) return
    scriptRef.current = next
    setDrug(undefined)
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

  const busy = photos.some((p) => (!p.reading || p.early) && !p.failed)
  const text = textOf({ photos, typed })
  const asianPhoto = isAsianPhoto({ photos, script })
  const report = useMemo(
    () => reportOf({ photos, typed, complete, product, script, drug }, family.approved, drugs),
    [photos, typed, complete, product, script, drug, family.approved, drugs],
  )
  const started = photos.length > 0 || typed.trim().length > 2
  const choosing = report.choices.length > 0
  // Tehlike bulunduysa, kutudaki ad okunduysa ya da ilaç seçildiyse okumanın bitmesi beklenmez.
  const showReport = started && (!busy || report.verdict === 'danger' || choosing || !!report.drug)

  const status = scanning ? 'busy' : !started ? 'home' : !showReport ? 'busy'
    : report.verdict === 'danger' || report.verdict === 'ask' ? 'urgent' : 'result'
  useEffect(() => onStatus(status), [status, onStatus])

  useEffect(() => {
    if (!started || busy) return
    remember({
      kind: 'check',
      id: entryId,
      at: Date.now(),
      photos: photos.map(({ thumb = '', reading, clips }) => ({ thumb, reading, clips })),
      typed,
      complete,
      product,
      script,
      drug,
    })
  }, [started, busy, entryId, photos, typed, complete, product, script, drug])

  const scanner = scanning && (
    <Live
      onClose={() => setScanning(false)}
      onCapture={(file, live) => {
        setScanning(false)
        add([file], live)
        window.scrollTo(0, 0)
      }}
    />
  )

  const scripts = (
    <div className="script">
      <label htmlFor="script">Etiketin yazısı</label>
      <select id="script" value={script} onChange={(e) => changeScript(e.target.value as Script)}>
        {SCRIPTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      {script !== 'latin' && (
        <p role="status">
          {loading === 'busy'
            ? 'Bu yazının okuma dosyaları hazırlanıyor. İlk seferde internetten yaklaşık 15 MB iner.'
            : loading === 'failed'
              ? 'Okuma dosyaları inemedi. İnternete bağlanıp yeniden seç.'
              : 'Hazır, internetsiz de çalışır.'}
        </p>
      )}
    </div>
  )

  // Kontrol bitmediyse sıradaki iş yeni fotoğraf, bittiyse ana ekrandır.
  const needsPhoto = report.verdict === 'unread' || report.verdict === 'partial'
  const pickers = (
    <div className="pickers">
      {script === 'latin' && report.product !== 'menu' && (
        <button className="outline big" onClick={() => setScanning(true)}>
          <ScanIcon />
          Otomatik tara
        </button>
      )}
      <label className={needsPhoto ? 'solid big' : 'outline big'}>
        <CameraIcon />
        {report.product === 'menu' ? 'Bir sayfa daha çek' : 'Bir yüzünü daha çek'}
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
      <div className="wrap home">
        {scanner}
        <header>
          <img src={bean} alt="" width="560" height="541" />
          <div>
            <h1>Merhaba, neye bakalım?</h1>
            <p>Yemeden, içmeden, kullanmadan önce bana göster.</p>
          </div>
        </header>
        <div className="tiles">
          <label className="tile main">
            <CameraIcon />
            <span>
              <b>Etiketi çek</b>
              <small>İlacın adı ya da içindekiler yazısı</small>
            </span>
            <input type="file" accept="image/*" capture="environment" onChange={addPhotos} />
          </label>
          {script === 'latin' && (
            <button className="tile auto" onClick={() => setScanning(true)}>
              <ScanIcon />
              <span>
                <b>Otomatik tara</b>
                <small>Kamerayı ilacın adına ya da barkoduna tut, kendisi yakalar</small>
              </span>
            </button>
          )}
          <button className="tile" onClick={onSearch}>
            <SearchIcon />
            <b>Ara</b>
          </button>
          <label className="tile">
            <PhotoIcon />
            <b>Galeri</b>
            <input type="file" accept="image/*" multiple onChange={addPhotos} />
          </label>
          <label className="tile">
            <MenuIcon />
            <b>Menü</b>
            <input type="file" accept="image/*" capture="environment" onChange={(e) => addPhotos(e, 'menu')} />
          </label>
        </div>
        {scripts}
        <div className="below">
          <Recent onOpen={onOpen} />
          <section>
            <details className="tips">
              <summary>Fotoğraf nasıl çekilmeli?</summary>
              <ol>
                <li>Yazıya yaklaş, kadrajı içindekiler bölümü doldursun.</li>
                <li>Işığın yazıda parlamamasına dikkat et.</li>
                <li>İlaçta kutunun önündeki büyük adı ya da barkodu çek.</li>
              </ol>
            </details>
            {typing ? (
              <TypedText value={typed} onChange={setTyped} />
            ) : (
              <button className="quiet" onClick={() => setTyping(true)}>
                Yazıyı elle gir veya yapıştır
              </button>
            )}
          </section>
        </div>
      </div>
    )
  }

  return (
    <>
      {scanner}
      <div aria-live="polite">
        {showReport ? (
          <Banner
            report={report} choosing={choosing} rate={photos.length ? readRate(photos) : undefined} onHelp={onHelp} />
        ) : (
          <section className="banner reading">
            <div className="wrap">
              <Mascot mood="look" />
              <h1>Etiket okunuyor</h1>
              <p>Yazının uzunluğuna göre yarım dakika sürebilir. Sonuç çıkmadan yeme.</p>
              <progress />
            </div>
          </section>
        )}
      </div>
      <div className="wrap result">
        <div>
          {showReport && report.drug && (
            <DrugRecord drug={report.drug} onChange={drug ? () => setDrug(undefined) : undefined} />
          )}
          {showReport && choosing && (
            <DrugPicker
              choices={report.choices}
              onPick={(d) => {
                setDrug(d.barcodes[0]!.replace(/^0+/, ''))
                window.scrollTo(0, 0)
              }}
              onSearch={onSearch}
            />
          )}
          {showReport && busy && report.verdict !== 'danger' && !report.drug && (
            <p className="still" role="status">
              Fotoğraftaki küçük yazılar da okunuyor.
              <progress />
            </p>
          )}
          {showReport && !busy && !choosing && needsPhoto && report.product !== 'food' && report.product !== 'menu' && (
            <section className="question">
              <h2>İlaç mı? Adını yazıp da bulabilirsin</h2>
              <p>Türkiye’deki ruhsatlı ilaçların adı uygulamada kayıtlı. Kutudaki büyük adı yaz ya da barkodu çek.</p>
              <button className="solid" onClick={onSearch}>
                İlacın adını yaz
              </button>
            </section>
          )}
          {showReport && !busy && !choosing && report.verdict === 'partial' && (
            <Completeness report={report} asian={asianPhoto} onCard={() => onCard(script)} onYes={() => {
                setComplete(true)
                window.scrollTo(0, 0)
              }} />
          )}
          {showReport && report.matches.length > 0 && (
            <section>
              <h2>{report.product === 'menu' ? 'Menüde bulunanlar' : 'Etikette bulunanlar'}</h2>
              {report.matches.map((m) => (
                <ItemCard key={`${m.item.id}-${m.start}`} item={m.item} match={m} clip={clipOf(m, photos)} />
              ))}
            </section>
          )}
          {showReport && report.product === 'menu' && report.verdict !== 'partial' && (
            <button className="outline big wide" onClick={() => onCard(script)}>
              Garson kartını aç
            </button>
          )}
          {showReport && !report.drug && report.unknownBarcode && report.verdict !== 'clear' && report.verdict !== 'danger' && (
            <section className="question">
              <h2>Barkod okundu, ama kayıtlı değil</h2>
              <p>
                {report.unknownBarcode} numaralı ürün, kayıtlı ilaçlar arasında yok. Bu, güvenli olduğu
                anlamına gelmez. İçindekiler ya da etkin madde yazan yüzünü çek.
              </p>
            </section>
          )}
          {pickers}
          {showReport && !busy && !choosing && (report.verdict === 'unread' || (asianPhoto && report.verdict === 'partial')) && (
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
          {showReport && (
            <button className={needsPhoto ? 'outline big wide' : 'solid big wide'} onClick={onHome}>
              <HomeIcon />
              Bitti, ana ekrana dön
            </button>
          )}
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
                        // Yasak ilaç barkoddan anlaşıldıysa yazı okunmaz.
                        : readRate([p]) === undefined
                          ? 'Barkod okundu'
                          : p.early
                            ? 'Küçük yazılar okunuyor'
                        : p.reading.clear || (script !== 'latin' && p.reading.readable)
                          ? `Net okunan: %${readRate([p])}`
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
          {photos.length > 0 && photos.every((p) => p.file) && scripts}
          {showReport && (
            <>
              <fieldset>
                <legend>Bu ürün ne?</legend>
                {(['food', 'medicine', 'menu'] as const).map((p) => (
                  <label key={p}>
                    <input
                      type="radio"
                      name="product"
                      checked={report.product === p}
                      onChange={() => setProduct(p)}
                    />
                    {PRODUCTS[p]}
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

const CHOOSING = { icon: AskIcon, mood: 'look', title: 'İlacını seç', text: 'Kutudaki yazıya uyan ilaçlar aşağıda.' } as const

/** Sonuç yazıdan değil ilacın kaydından geldiğinde, neye dayandığını söyler. */
function drugBanner(drug: Drug, verdict: Verdict): { text: string } | undefined {
  const inside = drug.ingredients.join(', ')
  if (verdict === 'clear') {
    return {
      text: `${drug.name}. İçindeki ${inside} listede yasaklı değil${drug.leaflet === 'silent' ? ', kullanma talimatında da G6PD geçmiyor' : ''}. Bu, yüzde yüz güvenli demek değildir. Emin değilsen ailene sor.`,
    }
  }
  if (verdict !== 'ask' || drug.level === 'ask') return
  return {
    text:
      drug.level === 'unknown'
        ? `${drug.name} kayıtlarda var ama içeriği bilinmiyor. Cevap almadan kullanma.`
        : `${drug.name}. İçindeki ${inside} listede yok, ama kullanma talimatı kontrol edilemedi. Cevap almadan kullanma.`,
  }
}

const BANNERS: Record<Verdict, { icon: () => JSX.Element; mood: Mood; title: string; text: string }> = {
  danger: {
    icon: StopIcon,
    mood: 'stop',
    title: 'Tehlikeli, kullanma',
    text: 'Yeme, içme, sürme.',
  },
  ask: {
    icon: AskIcon,
    mood: 'ask',
    title: 'Dur, önce ailene sor',
    text: 'Cevap almadan kullanma.',
  },
  unread: {
    icon: BlurIcon,
    mood: 'squint',
    title: 'Yazı okunamadı',
    text: 'Bu ürün kontrol edilmedi. Yazı türü doğru seçili mi bak, sonra daha yakından ve parlamasız bir fotoğraf çek.',
  },
  partial: {
    icon: BlurIcon,
    mood: 'squint',
    title: 'Kontrol bitmedi',
    text: 'Okunan yerde riskli madde görülmedi ama içindekiler bölümünün tamamı gerekli.',
  },
  clear: {
    icon: CheckIcon,
    mood: 'calm',
    title: 'Listede yasaklı madde bulunmadı',
    text: 'Okunan içindekilerde kaçınılacak bir madde yok. Bu, yüzde yüz güvenli demek değildir. Emin değilsen ailene sor.',
  },
}

/** Menüde söz konusu olan tek ürün değil, içinden seçilecek yemeklerdir. */
const MENU_BANNERS: Partial<Record<Verdict, { icon?: () => JSX.Element; title: string; text: string }>> = {
  danger: { title: 'Menüde riskli yemek var', text: 'Aşağıdakileri seçme. Seçeceğin yemeği garsona da sor.' },
  ask: { title: 'Menüde sorulacak yemek var', text: 'Aşağıdakileri sormadan seçme. Seçeceğin yemeği garsona da sor.' },
  partial: {
    icon: AskIcon,
    title: 'Garsona sor',
    text: 'Okunan yemek adlarında riskli madde görülmedi. Ama menü, yemeğin içinde ne olduğunu yazmaz.',
  },
}

interface BannerProps {
  report: Report
  /** Kullanıcının ilacını seçmesi bekleniyor */
  choosing: boolean
  /** Fotoğraf varsa, fark edilen yazının net okunan yüzdesi */
  rate?: number
  onHelp: () => void
}

function Banner({ report, choosing, rate, onHelp }: BannerProps) {
  const { contactName, contactPhone } = useFamily()
  const isMenu = report.product === 'menu'
  const { icon: Icon, mood, title, text } = {
    ...BANNERS[report.verdict],
    ...(isMenu ? MENU_BANNERS[report.verdict] : undefined),
    ...(choosing && report.verdict !== 'ask' ? CHOOSING : undefined),
    ...(report.drug && drugBanner(report.drug, report.verdict)),
  }
  const unknownMedicine =
    report.verdict === 'ask' && !report.matches.some((m) => m.level === 'ask' && !m.approved)
  const reason = headline(
    report.matches.filter((m) => m.level === report.verdict && !m.approved),
    isMenu ? 'Menüde' : undefined,
  )
  const urgent = report.verdict === 'danger' || report.verdict === 'ask'

  return (
    <section className={`banner ${report.verdict}`}>
      <div className="wrap">
        <Mascot mood={mood} />
        <div>
          <h1>
            <Icon />
            {title}
          </h1>
          {reason && <p className="reason">{reason}</p>}
          <p>
            {unknownMedicine && !report.drug
              ? 'Bu ilaç ya da takviyenin etkin maddesi listede yok. Listede olmaması güvenli olduğunu göstermez.'
              : text}
          </p>
          {rate !== undefined && !choosing && !report.drug && (
            <div className="rate">
              <span id="rate">Fotoğrafta net okunan yazı: %{rate}</span>
              <progress aria-labelledby="rate" max={100} value={rate} />
              <small>Hiç fark edilmeyen yazı bu orana girmez.</small>
            </div>
          )}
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
  onCard,
}: {
  report: Report
  asian: boolean
  onYes: () => void
  onCard: () => void
}) {
  if (report.product === 'menu') {
    return (
      <section className="question">
        <h2>Garsona bu kartı göster</h2>
        <p>Kartta bakla yiyemediğin ve yemekte bakla olup olmadığı yazıyor. Dilini seçebilirsin.</p>
        <button className="solid" onClick={onCard}>
          Garson kartını aç
        </button>
      </section>
    )
  }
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
  if (!report.hasIngredientHeading && report.product === 'medicine') {
    return (
      <section className="question">
        <h2>Etken madde yazısı bulunamadı</h2>
        <p>
          Kutunun “Etkin madde”, “Bileşimi” veya “Her tablet içerir” yazan yüzünü çek. Kutuda yoksa
          prospektüsün ilk sayfasını çek.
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
      <h2>
        {report.product === 'medicine' ? 'Etkin madde yazısının' : 'İçindekiler bölümünün'} tamamı fotoğrafta mı?
      </h2>
      <p>Yalnız fotoğraftaki yazı kontrol edildi. İlk kelimeden son noktaya kadar görünmeli. Kesik ya da kıvrımda kalan yer olmamalı.</p>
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
