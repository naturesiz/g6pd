import { useId, useState } from 'react'
import { AskIcon, CheckIcon, InfoIcon, StopIcon } from '../icons'
import type { Match } from '../lib/check'
import type { Item } from '../lib/list'
import { saveFamily, useFamily } from '../lib/store'

const LEVEL = {
  danger: { label: 'Kaçın', icon: StopIcon },
  ask: { label: 'Önce sor', icon: AskIcon },
  info: { label: 'Bilgi', icon: InfoIcon },
  approved: { label: 'Uygun, ailen onayladı', icon: CheckIcon },
}

interface Props {
  item: Item
  match?: Match
  /** Aramada eşleşen ad */
  term?: string
}

export function ItemCard({ item, match, term }: Props) {
  const { approved } = useFamily()
  const isApproved = item.level === 'ask' && approved.includes(item.id) && !match?.similar
  const level = isApproved ? 'approved' : (match?.level ?? item.level)
  const { label, icon: Icon } = LEVEL[level]
  const otherName = term && term !== item.name ? term : item.nameEn

  return (
    <details className={`item ${level}`}>
      <summary>
        <Icon />
        <span className="names">
          <b>{item.name}</b>
          <small>{otherName}</small>
        </span>
        <span className="tag">{label}</span>
      </summary>
      <div className="more">
        {match && (
          <p>
            Etikette okunan: <q>{match.found}</q>
            {match.similar && '. Harfler tam tutmuyor, yazıyı üründen kontrol et.'}
          </p>
        )}
        <p>{item.message}</p>
        {item.note && <p>{item.note}</p>}
        {item.sourcesDisagree && <p>Kaynaklar bu madde için farklı şeyler söylüyor.</p>}
        <p className="fine">
          <b>Diğer adları:</b> {item.names.slice(1).join(', ')}
        </p>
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
        {item.level === 'ask' && <Approval item={item} isApproved={isApproved} />}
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
