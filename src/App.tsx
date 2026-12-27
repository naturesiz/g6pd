import { useEffect, useState } from 'react'
import { BeanIcon, CameraIcon, HelpIcon, SearchIcon } from './icons'
import { warmUp } from './lib/ocr'
import { useUpdate } from './lib/update'
import { Beans } from './screens/Beans'
import { Help } from './screens/Help'
import { Scan } from './screens/Scan'
import { SearchScreen } from './screens/SearchScreen'

const tabs = [
  { id: 'scan', label: 'Fotoğraf', icon: CameraIcon },
  { id: 'search', label: 'Ara', icon: SearchIcon },
  { id: 'beans', label: 'Bakla', icon: BeanIcon },
  { id: 'help', label: 'Yardım', icon: HelpIcon },
] as const

type Tab = (typeof tabs)[number]['id']

export function App() {
  const [tab, setTab] = useState<Tab>('scan')
  const update = useUpdate()
  useEffect(warmUp, [])
  const go = (next: Tab) => {
    setTab(next)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <main className={update === 'ready' ? 'with-update' : undefined}>
        {/* Sekme değişince çekilen fotoğraflar kaybolmasın diye ekran kapatılmaz, gizlenir. */}
        <div hidden={tab !== 'scan'}>
          <Scan onHelp={() => go('help')} />
        </div>
        <div hidden={tab !== 'search'}>
          <SearchScreen />
        </div>
        {tab === 'beans' && <Beans />}
        {tab === 'help' && <Help />}
      </main>
      {update === 'ready' && (
        <div className="update" role="status">
          <span>Yeni sürüm hazır</span>
          <button className="solid" onClick={() => location.reload()}>
            Güncelle
          </button>
        </div>
      )}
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
