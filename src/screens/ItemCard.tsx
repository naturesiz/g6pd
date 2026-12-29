import { useId, useState } from 'react'
import { AskIcon, CheckIcon, InfoIcon, StopIcon } from '../icons'
import type { Match } from '../lib/check'
import type { Brand, Item } from '../lib/list'
import { whyOf } from '../lib/reason'
import { saveFamily, useFamily } from '../lib/store'

const LEVEL = {
  danger: { label: 'Kaçın', icon: StopIcon },
  ask: { label: 'Önce sor', icon: AskIcon },
  info: { label: 'Bilgi', icon: InfoIcon },
  approved: { label: 'Uygun, ailen onayladı', icon: CheckIcon },
}

const DANGER_MESSAGE = 'Kullanma, yeme veya sürme. Ailene ya da doktoruna haber ver.'

interface Props {
  item: Item
  match?: Match
  /** Eşleşen kelimenin fotoğraftaki yeri */
  clip?: string
  /** Aramada eşleşen ad */
  term?: string
  brand?: Brand
}

export function ItemCard({ item, match, clip, term, brand = match?.brand }: Props) {
  const { approved } = useFamily()
  const allowed = item.level === 'ask' && approved.includes(item.id)
  const isApproved = match ? match.approved : allowed && !brand?.mixed && brand?.level !== 'danger'
  // Aramada markanın kendi hükmü, bağlı olduğu maddeden sıkı olabilir.
  const level = isApproved ? 'approved' : (match?.level ?? brand?.level ?? item.level)
  const { label, icon: Icon } = LEVEL[level]
  const title = brand && !match?.similar ? brand.name : item.name
  const otherName = title !== item.name ? item.name : term && term !== item.name ? term : item.nameEn

  // Uyarının nedeni kart açılmadan görünür; uzun açıklama istenince açılır.
  const warns = !!match && !match.approved && match.level !== 'info'
  const about = (
    <>
      {brand && (
        <p>
          <b>{brand.name}</b>
          {brand.ingredients && `, içindeki etkin madde: ${brand.ingredients}`}.
          {brand.leafletForbids && ' Kendi kullanma talimatı G6PD eksikliğinde kullanmayın diyor.'}
          {/^https:/.test(brand.leafletUrl) && (
            <>
              {' '}
              <a href={brand.leafletUrl} target="_blank" rel="noreferrer">
                Kullanma talimatı
              </a>
            </>
          )}
        </p>
      )}
      <p>{level === 'danger' ? DANGER_MESSAGE : item.message}</p>
      {item.note && <p>{item.note}</p>}
      {item.sourcesDisagree && <p>Kaynaklar bu madde için farklı şeyler söylüyor.</p>}
      {item.names.length > 1 && (
        <details className="fine brands">
          <summary>{item.names.length - 1} başka adı ve yazılışı</summary>
          <p>{item.names.slice(1).join(', ')}</p>
        </details>
      )}
      {item.brands.length > 0 && (
        <details className="fine brands">
          <summary>Türkiye’deki {item.brands.length} marka</summary>
          <p>{item.brands.map((b) => b.name).join(', ')}</p>
        </details>
      )}
      {item.sources.length > 0 && (
        <ul className="fine">
          {item.sources.map((s) => (
            <li key={s.url + s.source}>
              {/^https?:/.test(s.url) ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.source}
                </a>
              ) : (
                s.source
              )}
              : {s.position}
            </li>
          ))}
        </ul>
      )}
    </>
  )

  return (
    <details className={`item ${level}`} open={warns}>
      <summary>
        <Icon />
        <span className="names">
          <b>{title}</b>
          <small>{otherName}</small>
        </span>
        <span className="tag">{label}</span>
      </summary>
      <div className="more">
        {match && (
          <dl className="why">
            <div>
              <dt>{match.picked ? 'Seçilen ilaç' : 'Okunan yazı'}</dt>
              <dd>
                {clip && <img src={clip} alt="Kelimenin fotoğraftaki yeri" />}
                {match.quote ? <q>{match.quote}</q> : <mark className={match.level}>{match.found}</mark>}
              </dd>
            </div>
            {!match.quote && title.toLocaleLowerCase('tr') !== match.found.toLocaleLowerCase('tr') && (
              <div>
                <dt>Listedeki karşılığı</dt>
                <dd>{title}</dd>
              </div>
            )}
            {warns && (
              <div>
                <dt>Neden uyarı verdi?</dt>
                <dd>{whyOf(match)}</dd>
              </div>
            )}
          </dl>
        )}
        {match?.quote ? null : warns ? (
          <details className="fine brands">
            <summary>Ayrıntı ve kaynaklar</summary>
            {about}
          </details>
        ) : (
          about
        )}
        {item.level === 'ask' && !brand?.mixed && <Approval item={item} isApproved={allowed} />}
      </div>
    </details>
  )
}

/** Doktorun izin verdiği "sor" maddeleri için ebeveyn onayı */
function Approval({ item, isApproved }: { item: Item; isApproved: boolean }) {
  const family = useFamily()
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const id = useId()

  if (!open) {
    return (
      <button className="quiet" onClick={() => setOpen(true)}>
        {isApproved ? 'Ebeveyn: onayı kaldır' : 'Ebeveyn: doktorumuz izin verdi, onayla'}
      </button>
    )
  }
  return (
    <form
      className="pin"
      onSubmit={(e) => {
        e.preventDefault()
        if (!/^\d{4}$/.test(pin)) return setError('Şifre 4 rakam olmalı.')
        if (family.pin && family.pin !== pin) return setError('Şifre yanlış.')
        saveFamily({
          pin,
          approved: isApproved
            ? family.approved.filter((a) => a !== item.id)
            : [...family.approved, item.id],
        })
        setOpen(false)
        setPin('')
        setError('')
      }}
    >
      <label htmlFor={id}>
        {family.pin ? 'Ebeveyn şifresi' : 'Yeni bir ebeveyn şifresi belirle (4 rakam)'}
      </label>
      <div className="row">
        <input
          id={id}
          type="password"
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
        <button className="solid">{isApproved ? 'Kaldır' : 'Onayla'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
