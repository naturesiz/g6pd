import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { BeanIcon, HelpIcon, HomeIcon, SearchIcon } from './icons'
import type { CheckEntry, Entry } from './lib/history'
import { loadDrugs } from './lib/drug-data'
import { useIdle } from './lib/idle'
import { warmUp } from './lib/ocr'
import { useUpdate } from './lib/update'
import { Beans } from './screens/Beans'
import { CARD_ID, Help } from './screens/Help'
import { Scan, type ScanStatus } from './screens/Scan'
import { SearchScreen } from './screens/SearchScreen'

const tabs = [
  { id: 'scan', label: 'Ana ekran', icon: HomeIcon },
  { id: 'search', label: 'Ara', icon: SearchIcon },
  { id: 'beans', label: 'Bakla', icon: BeanIcon },
  { id: 'help', label: 'Yardım', icon: HelpIcon },
] as const

type Tab = (typeof tabs)[number]['id']

const MINUTE = 60_000

/** Dokunulmazsa ana ekrana dönme süresi. Uyarılar ve yardım okunurken daha uzun beklenir. */
function idleLimit(tab: Tab, status: ScanStatus): number | undefined {
  if (status === 'busy') return undefined
  if (tab === 'scan' && status === 'home') return undefined
  if (tab === 'help' || (tab === 'scan' && status === 'urgent')) return 5 * MINUTE
  return 2 * MINUTE
}

interface Visit {
  /** Değişince fotoğraf ve arama ekranları baştan açılır */
  id: number
  tab: Tab
  check?: CheckEntry
  query?: string
  /** Garson kartının açılacağı dil */
  card?: string
}

export function App() {
  const [visit, setVisit] = useState<Visit>({ id: 0, tab: 'scan' })
  const [status, setStatus] = useState<ScanStatus>('home')
  const update = useUpdate()
  const { tab } = visit
  useEffect(() => {
    warmUp()
    loadDrugs().catch(() => {})
  }, [])
  useEffect(() => {
    if (visit.card) document.getElementById(CARD_ID)?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [visit])

  const home = useCallback(() => setVisit((v) => ({ id: v.id + 1, tab: 'scan' })), [])
  const leaving = useIdle(idleLimit(tab, status), home)

  function go(next: Tab) {
    // Okuma sürerken başka sekmeden dönülürse okuma ekranı korunur.
    if (next === 'scan' && !(tab !== 'scan' && status === 'busy')) home()
    else setVisit((v) => ({ ...v, tab: next, card: undefined }))
  }

  function startSearch() {
    // iPhone klavyeyi yalnız dokunuşun içinde odaklanınca açar.
    flushSync(() => go('search'))
    document.getElementById('search')?.focus()
  }

  function open(entry: Entry) {
    setVisit((v) =>
      entry.kind === 'check'
        ? { id: v.id + 1, tab: 'scan', check: entry }
        : { id: v.id + 1, tab: 'search', query: entry.query },
    )
  }

  return (
    <>
      <main className={update === 'ready' ? 'with-update' : undefined}>
        {/* Sekme değişince okuma yarıda kalmasın diye ekran kapatılmaz, gizlenir. */}
        <div hidden={tab !== 'scan'}>
          <Scan
            key={visit.id}
            saved={visit.check}
            onStatus={setStatus}
            onHome={home}
            onHelp={() => go('help')}
            onCard={(script) =>
              setVisit((v) => ({ ...v, tab: 'help', card: script === 'latin' ? 'tr' : script }))
            }
            onSearch={startSearch}
            onOpen={open}
          />
        </div>
        <div hidden={tab !== 'search'}>
          <SearchScreen key={visit.id} initial={visit.query} />
        </div>
        {tab === 'beans' && <Beans />}
        {tab === 'help' && <Help key={visit.card} lang={visit.card} />}
      </main>
      <div className="notices" role="status">
        {leaving && <div className="notice">Birazdan ana ekrana dönülecek. Kalmak için ekrana dokun.</div>}
        {update === 'ready' && (
          <div className="notice update">
            <span>Yeni sürüm hazır</span>
            <button className="solid" onClick={() => location.reload()}>
              Güncelle
            </button>
          </div>
        )}
      </div>
      <nav aria-label="Ana menü">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </>
  )
}
