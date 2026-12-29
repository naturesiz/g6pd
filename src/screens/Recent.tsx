import { SearchIcon, TextIcon } from '../icons'
import type { Report } from '../lib/check'
import { list } from '../lib/data'
import { useDrugs } from '../lib/drug-data'
import { type DrugList, levelOf, searchDrugs } from '../lib/drugs'
import { type CheckEntry, type Entry, type SearchEntry, useHistory } from '../lib/history'
import { search } from '../lib/list'
import { reportOf } from '../lib/report'
import { useFamily } from '../lib/store'

type Tone = 'danger' | 'ask' | 'info' | 'approved' | 'unread'

const VERDICTS: Record<Report['verdict'], { tone: Tone; label: string }> = {
  danger: { tone: 'danger', label: 'Tehlikeli' },
  ask: { tone: 'ask', label: 'Önce sor' },
  unread: { tone: 'unread', label: 'Okunamadı' },
  partial: { tone: 'unread', label: 'Bitmedi' },
  clear: { tone: 'info', label: 'Yasaklı madde bulunmadı' },
}

const LEVELS = {
  danger: 'Kaçın',
  ask: 'Önce sor',
  info: 'Bilgi',
  approved: 'Ailen onayladı',
}

function when(at: number) {
  const date = new Date(at)
  const time = date.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' })
  const midnight = new Date().setHours(0, 0, 0, 0)
  if (at >= midnight) return `Bugün ${time}`
  if (at >= midnight - 86_400_000) return `Dün ${time}`
  return date.toLocaleDateString('tr', { day: 'numeric', month: 'long' })
}

interface Row {
  title: string
  detail: string
  tone: Tone
  label: string
}

// Sonuç kaydedilmez, her açılışta o anki listeyle yeniden bulunur.
const rows = new Map<string, Row>()

function rowOf(entry: Entry, approved: string[], drugs?: DrugList): Row {
  const { at: _, ...content } = entry
  const key = JSON.stringify([content, approved, !!drugs])
  let row = rows.get(key)
  if (!row) {
    row = entry.kind === 'check' ? checkRow(entry, approved, drugs) : searchRow(entry, approved, drugs)
    rows.set(key, row)
  }
  return row
}

function checkRow(entry: CheckEntry, approved: string[], drugs?: DrugList): Row {
  const report = reportOf(entry, approved, drugs)
  const isMenu = report.product === 'menu'
  const { tone, label } = VERDICTS[report.verdict]
  const names = report.matches
    .filter((m) => m.level !== 'info' && !m.approved)
    .map((m) => (m.brand && !m.similar ? m.brand.name : m.item.name))
  return {
    title: report.drug?.name || [...new Set(names)].slice(0, 2).join(', ') || (isMenu ? 'Menü' : entry.photos.length ? 'Etiket fotoğrafı' : 'Yazılan içindekiler'),
    detail: report.drug ? 'İlaç' : names.length ? (isMenu ? 'Menü' : 'Etiket') : '',
    tone,
    label: isMenu && report.verdict === 'partial' ? 'Garsona sor' : report.choices.length && tone === 'unread' ? 'İlaç seçilmedi' : label,
  }
}

function searchRow({ query }: SearchEntry, approved: string[], drugs?: DrugList): Row {
  const [hit] = search(list, list.items, query)
  const [product] = !hit && drugs ? searchDrugs(drugs, query, 1) : []
  if (product) {
    const tone = levelOf(product.drugs[0]!)
    return { title: product.brand, detail: `“${query}”`, tone, label: tone === 'info' ? VERDICTS.clear.label : LEVELS[tone] }
  }
  if (!hit) return { title: query, detail: '', tone: 'unread', label: 'Listede yok' }
  const { item, brand } = hit
  const allowed = item.level === 'ask' && approved.includes(item.id) && !brand?.mixed && brand?.level !== 'danger'
  const level = allowed ? 'approved' : (brand?.level ?? item.level)
  const title = brand?.name ?? item.name
  const same = title.toLocaleLowerCase('tr') === query
  return { title, detail: same ? '' : `“${query}”`, tone: level, label: LEVELS[level] }
}

export function Recent({ onOpen }: { onOpen: (entry: Entry) => void }) {
  const entries = useHistory()
  const { approved } = useFamily()
  const drugs = useDrugs()
  return (
    <section className="recent">
      <h2>Son kontrollerin</h2>
      {entries.length === 0 && (
        <p className="empty">Çektiğin fotoğraflar ve aramaların burada durur. Son 10 tanesi saklanır.</p>
      )}
      <ul>
        {entries.map((entry) => {
          const row = rowOf(entry, approved, drugs)
          const thumb = entry.kind === 'check' && entry.photos[0]?.thumb
          return (
            <li key={entry.id}>
              <button className={row.tone} onClick={() => onOpen(entry)}>
                {thumb ? (
                  <img src={thumb} alt="" />
                ) : (
                  <span className="thumb">{entry.kind === 'search' ? <SearchIcon /> : <TextIcon />}</span>
                )}
                <span className="names">
                  <b>{row.title}</b>
                  <small>
                    {row.detail && `${row.detail}, `}
                    {when(entry.at)}
                  </small>
                </span>
                <span className="tag">{row.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
