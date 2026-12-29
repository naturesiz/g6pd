import { type Drug, type DrugChoice, formOf } from '../lib/drugs'

const LEAFLET = {
  forbids: 'Kullanma talimatı G6PD eksikliğinde kullanmayın diyor.',
  mentions: 'Kullanma talimatı G6PD eksikliğinden söz ediyor.',
  silent: 'Kullanma talimatında G6PD geçmiyor.',
  unread: 'Kullanma talimatı kontrol edilemedi.',
}

interface Props {
  choices: DrugChoice[]
  onPick: (drug: Drug) => void
  onSearch: () => void
}

/** Kutudaki ada uyan ilaçlar. Yanlış ilacın sonucu gösterilmesin diye seçimi her zaman kullanıcı yapar. */
export function DrugPicker({ choices, onPick, onSearch }: Props) {
  return (
    <section className="drugs">
      <h2>{choices.length > 1 ? 'Hangisi senin ilacın?' : 'İlacın bu mu?'}</h2>
      <p>Kutudaki adı ve dozu harf harf karşılaştır. Aynısı yoksa seçme.</p>
      <ul>
        {choices.map((c) => (
          <li key={c.drugs[0]!.barcodes[0]}>
            <button onClick={() => onPick(c.drugs[0]!)}>
              <b>{c.brand}</b>
              <small>{formsOf(c)}</small>
            </button>
          </li>
        ))}
      </ul>
      <button className="outline big" onClick={onSearch}>
        Burada yok, adını yazıp ara
      </button>
    </section>
  )
}

const SHOWN = 2

export function formsOf(choice: DrugChoice): string {
  if (choice.drugs.length === 1 && choice.drugs[0]!.name === choice.brand) return ''
  const forms = [...new Set(choice.drugs.map((d) => formOf(choice, d)))]
  const rest = forms.length - SHOWN
  return forms.slice(0, SHOWN).join('; ') + (rest > 0 ? ` ve ${rest} biçim daha` : '')
}

/** Seçilen ilacın kaydı */
export function DrugRecord({ drug, onChange }: { drug: Drug; onChange?: () => void }) {
  return (
    <section className="question record">
      <h2>{drug.name}</h2>
      <p>
        {drug.ingredients.length
          ? `Etkin maddesi: ${drug.ingredients.join(', ')}.`
          : 'Etkin maddesi kayıtta yazmıyor.'}{' '}
        {LEAFLET[drug.leaflet]}
      </p>
      {drug.url && (
        <p>
          <a href={drug.url} target="_blank" rel="noreferrer">
            Kullanma talimatını aç
          </a>
        </p>
      )}
      {onChange && (
        <button className="quiet" onClick={onChange}>
          Bu değil, başka ilaç seç
        </button>
      )}
    </section>
  )
}
