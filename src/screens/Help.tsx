import { useState } from 'react'
import { list } from '../lib/data'
import { type UpdateState, checkForUpdate, useUpdate } from '../lib/update'
import { saveFamily, useFamily } from '../lib/store'

const CARDS = [
  { lang: 'tr', label: 'Türkçe', text: 'G6PD eksikliğim var. Bakla, bakla unu ve bakla proteini beni ağır hasta eder. Bu yemekte bakla var mı?' },
  { lang: 'en', label: 'English', text: 'I have G6PD deficiency. Fava beans (broad beans), their flour and their protein can make me seriously ill. Does this food contain fava beans?' },
  { lang: 'fr', label: 'Français', text: 'J’ai un déficit en G6PD. Les fèves, la farine de fèves et les protéines de fèves peuvent me rendre gravement malade. Ce plat contient-il des fèves ?' },
  { lang: 'es', label: 'Español', text: 'Tengo déficit de G6PD. Las habas, la harina de habas y la proteína de habas pueden enfermarme gravemente. ¿Este plato contiene habas?' },
  { lang: 'de', label: 'Deutsch', text: 'Ich habe einen G6PD-Mangel. Ackerbohnen (dicke Bohnen, Favabohnen), ihr Mehl und ihr Protein können mich schwer krank machen. Enthält dieses Gericht Ackerbohnen?' },
  { lang: 'it', label: 'Italiano', text: 'Ho un deficit di G6PD (favismo). Le fave, la farina di fave e le proteine di fave possono farmi stare molto male. Questo piatto contiene fave?' },
  { lang: 'ja', label: '日本語 Japonca', text: '私はG6PD欠損症です。そら豆（ソラマメ）、そら豆の粉、そら豆のたんぱく質を食べると、重い症状が出ることがあります。この料理にそら豆は入っていますか？' },
  { lang: 'ko', label: '한국어 Korece', text: '저는 G6PD 결핍증이 있습니다. 누에콩(잠두), 누에콩 가루, 누에콩 단백질을 먹으면 심하게 아플 수 있습니다. 이 음식에 누에콩이 들어 있나요?' },
  { lang: 'zh-Hans', label: '中文 Çince', text: '我患有G6PD缺乏症（蚕豆病）。吃蚕豆、蚕豆粉或蚕豆蛋白会让我病得很严重。这道菜里有蚕豆吗？' },
  { lang: 'zh-Hant', label: '繁體中文 Tayvan, Hong Kong', text: '我患有G6PD缺乏症（蠶豆症）。吃蠶豆、蠶豆粉或蠶豆蛋白會讓我病得很嚴重。這道菜裡有蠶豆嗎？' },
]

const UPDATE_TEXT: Record<UpdateState, string> = {
  idle: '',
  checking: 'Denetleniyor.',
  downloading: 'Yeni sürüm iniyor. Bitince “Güncelle” düğmesi çıkacak.',
  ready: 'Yeni sürüm hazır.',
  current: 'En yeni sürümü kullanıyorsun.',
  failed: 'Denetlenemedi. İnternet bağlantını kontrol edip yeniden dene.',
}

/** 2026-12-27c -> 27.12.2026 (c) */
const readable = (version: string) =>
  version.replace(/^(\d{4})-(\d{2})-(\d{2})(\w*)$/, (_, y, m, d, rev) => `${d}.${m}.${y}${rev && ` (${rev})`}`)

export const CARD_ID = 'garson-karti'

export function Help({ lang = 'tr' }: { lang?: string }) {
  const update = useUpdate()
  const family = useFamily()
  const [card, setCard] = useState(() => Math.max(0, CARDS.findIndex((c) => c.lang.startsWith(lang))))
  const [name, setName] = useState(family.contactName)
  const [phone, setPhone] = useState(family.contactPhone)
  const [saved, setSaved] = useState(false)
  const shown = CARDS[card]!

  return (
    <div className="wrap page help">
      <section className="urgent">
        <h1>Yasak bir şey yedin mi?</h1>
        <ol>
          <li>Yemeyi bırak, paketi veya ilaç kutusunu sakla.</li>
          <li>İyi hissetsen bile hemen ailene söyle.</li>
          <li>Belirtiler saatler, bazen günler sonra başlayabilir.</li>
        </ol>
        <p>
          <b>Koyu çay renginde idrar, sararan göz veya cilt, solukluk, aşırı halsizlik, hızlı kalp
          atışı ya da nefes darlığı</b> varsa acile gidin veya 112’yi arayın. “G6PD eksikliğim var”
          de.
        </p>
        <p className="actions">
          {family.contactPhone && (
            <a className="outline" href={`tel:${family.contactPhone.replace(/[^\d+]/g, '')}`}>
              {family.contactName || 'Ailemi'} ara
            </a>
          )}
          <a className="outline" href="tel:112">
            112’yi ara
          </a>
        </p>
      </section>

      <section id={CARD_ID}>
        <h2>Garsona veya satıcıya göster</h2>
        <div className="chips" role="group" aria-label="Dil">
          {CARDS.map((c, i) => (
            <button key={c.lang} aria-pressed={i === card} onClick={() => setCard(i)}>
              {c.label}
            </button>
          ))}
        </div>
        <p className="show" lang={shown.lang}>
          {shown.text}
        </p>
        {shown.lang !== 'tr' && (
          <p className="fine">
            <br />
            Türkçesi: {CARDS[0]!.text}
          </p>
        )}
      </section>

      <section>
        <h2>Aranacak kişi</h2>
        <form
          className="contact"
          onSubmit={(e) => {
            e.preventDefault()
            saveFamily({ contactName: name.trim(), contactPhone: phone.trim() })
            setSaved(true)
          }}
        >
          <label htmlFor="contact-name">Adı</label>
          <input id="contact-name" value={name} placeholder="Annem" onChange={(e) => setName(e.target.value)} />
          <label htmlFor="contact-phone">Telefonu</label>
          <input
            id="contact-phone"
            type="tel"
            value={phone}
            placeholder="+90 5xx xxx xx xx"
            onChange={(e) => setPhone(e.target.value)}
          />
          <button className="solid">Kaydet</button>
          {saved && <p role="status">Kaydedildi. Yalnız bu cihazda durur.</p>}
        </form>
      </section>

      <section>
        <h2>Güncelleme</h2>
        <p>
          Liste sürümü: <b>{readable(list.version)}</b>
        </p>
        {update === 'ready' ? (
          <button className="solid" onClick={() => location.reload()}>
            Güncelle
          </button>
        ) : (
          <button
            className="outline"
            disabled={update === 'checking' || update === 'downloading'}
            onClick={checkForUpdate}
          >
            Güncellemeyi denetle
          </button>
        )}
        <p role="status" className="status">
          {UPDATE_TEXT[update]}
        </p>
      </section>

      <section className="fine">
        <h2>Bu uygulama hakkında</h2>
        <p>
          Liste {list.items.length} madde ve Türkiye’de satılan {list.brandCount} ilaç markası içerir. Yayımlanmış kaynaklardan
          derlendi, <b>henüz bir doktor tarafından gözden geçirilmedi</b>. Doktorunun söylediği her
          zaman önce gelir.
        </p>
        <p>Fotoğraflar bu cihazda okunur, hiçbir yere gönderilmez.</p>
      </section>
    </div>
  )
}
