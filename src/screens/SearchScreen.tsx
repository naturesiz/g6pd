import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AskIcon, InfoIcon, StopIcon } from '../icons'
import { list } from '../lib/data'
import { useDrugs } from '../lib/drug-data'
import { levelOf, searchDrugs } from '../lib/drugs'
import { remember } from '../lib/history'
import { search } from '../lib/list'
import { DrugRecord, formsOf } from './DrugPicker'
import { ItemCard } from './ItemCard'

const GROUPS = [
  { label: 'Hepsi', categories: null },
  { label: 'Yiyecek', categories: ['yiyecek', 'yemek', 'bileşen', 'içecek', 'katkı maddesi'] },
  { label: 'İlaç', categories: ['ilaç'] },
  { label: 'Takviye ve bitki', categories: ['takviye', 'bitki'] },
  { label: 'Temas', categories: ['temas/kimyasal'] },
]

const byRisk = { danger: 0, ask: 1, info: 2 }
const sorted = [...list.items].sort(
  (a, b) => byRisk[a.level] - byRisk[b.level] || a.name.localeCompare(b.name, 'tr'),
)

const RESULTS = {
  danger: { label: 'Kaçın', icon: StopIcon },
  ask: { label: 'Önce sor', icon: AskIcon },
  info: { label: 'Yasaklı madde bulunmadı', icon: InfoIcon },
}

/** Yazma bu kadar durunca arama, son kontrollere eklenir. */
const SETTLE_MS = 1200

export function SearchScreen({ initial = '' }: { initial?: string }) {
  const [query, setQuery] = useState(initial)
  const pending = useRef<() => void>(undefined)
  const saved = useRef({ id: '', query: initial })
  const [group, setGroup] = useState(0)
  const deferred = useDeferredValue(query.trim())
  const categories = GROUPS[group]!.categories
  const inGroup = useMemo(
    () => sorted.filter((i) => !categories || categories.includes(i.category)),
    [categories],
  )
  const hits = useMemo(() => search(list, inGroup, deferred), [inGroup, deferred])

  const drugs = useDrugs()
  const showsDrugs = !categories || categories.includes('ilaç')
  const products = useMemo(
    () => (drugs && showsDrugs ? searchDrugs(drugs, deferred) : []),
    [drugs, showsDrugs, deferred],
  )

  useEffect(() => {
    const text = deferred.toLocaleLowerCase('tr')
    if (text.length < 3 && !hits.length) return
    const save = () => {
      pending.current = undefined
      const last = saved.current
      if (text === last.query.toLocaleLowerCase('tr')) return
      // "bak" yazıp "bakla" diye sürdürmek tek aramadır.
      const continued = last.id && last.query && (text.startsWith(last.query) || last.query.startsWith(text))
      const id = continued ? last.id : `${Date.now()}-${Math.random()}`
      saved.current = { id, query: text }
      remember({ kind: 'search', id, at: Date.now(), query: text })
    }
    pending.current = save
    const timer = setTimeout(save, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [deferred, hits])
  // Beklemeden çıkılırsa son arama yine kaydedilir.
  useEffect(() => () => pending.current?.(), [])

  return (
    <div className="wrap page">
      <h1>Ne arıyorsun?</h1>
      <p>Madde, ilaç markası veya yiyecek adı yaz.</p>
      <input
        id="search"
        type="search"
        aria-label="Arama"
        placeholder="İlk 3 harf yeter: bak, sül, par"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="chips" role="group" aria-label="Tür">
        {GROUPS.map((g, i) => (
          <button key={g.label} aria-pressed={i === group} onClick={() => setGroup(i)}>
            {g.label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {deferred && hits.length === 0 && products.length === 0 && (
          <p className="empty">
            {deferred.length < 3 ? (
              'Aramak için en az 3 harf yaz.'
            ) : (
              <>
                <b>“{deferred}” bu listede yok.</b> Bu, güvenli olduğu anlamına gelmez. Yazımını
                kontrol et, bulamazsan ailene sor.
              </>
            )}
          </p>
        )}
      </div>
      <div className="items">
        {deferred
          ? hits.map((h) => <ItemCard key={h.item.id} item={h.item} term={h.term} brand={h.brand} />)
          : inGroup.map((i) => <ItemCard key={i.id} item={i} />)}
      </div>
      {products.length > 0 && (
        <section className="products">
          <h2>Türkiye’deki ilaçlar</h2>
          <p>Kutudaki adı ve dozu harf harf karşılaştır.</p>
          <div className="items">
            {products.map((c) => {
              const drug = c.drugs[0]!
              const tone = levelOf(drug)
              const { label, icon: Icon } = RESULTS[tone]
              return (
                <details key={drug.barcodes[0]} className={`item ${tone}`}>
                  <summary>
                    <Icon />
                    <span className="names">
                      <b>{c.brand}</b>
                      <small>{formsOf(c)}</small>
                    </span>
                    <span className="tag">{label}</span>
                  </summary>
                  <div className="more">
                    <DrugRecord drug={drug} />
                  </div>
                </details>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
