import { useDeferredValue, useMemo, useState } from 'react'
import { list } from '../lib/data'
import { search } from '../lib/list'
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

export function SearchScreen() {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState(0)
  const deferred = useDeferredValue(query.trim())
  const categories = GROUPS[group]!.categories
  const inGroup = useMemo(
    () => sorted.filter((i) => !categories || categories.includes(i.category)),
    [categories],
  )
  const hits = useMemo(() => search(list, inGroup, deferred), [inGroup, deferred])

  return (
    <div className="wrap page">
      <h1>Madde, ilaç markası veya yiyecek ara</h1>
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
        {deferred && hits.length === 0 && (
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
    </div>
  )
}
