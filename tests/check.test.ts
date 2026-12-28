import { describe, expect, it } from 'vitest'
import extra from '../data/ek_terimler.json'
import raw from '../data/g6pd_liste.json'
import { type CheckOptions, createChecker, detectProduct, hasHeading } from '../src/lib/check'
import { plain } from '../src/lib/normalize'
import { buildList, search } from '../src/lib/list'

const list = buildList(raw, extra)
const check = createChecker(list)
const full: CheckOptions = { readable: true, complete: true }
const verdict = (text: string, o: Partial<CheckOptions> = {}) => check(text, { ...full, ...o }).verdict
const names = (text: string) => check(text, full).matches.map((m) => m.item.nameEn)
const idOf = (en: string) => list.items.find((i) => i.nameEn.startsWith(en))!.id

describe('liste', () => {
  it('fotoğrafta aranan her ad bulunur ve düzeyi hiç yumuşamaz', () => {
    for (const t of list.terms) {
      if (t.mode === 'search_only') continue
      for (const text of [t.term, t.term.toUpperCase()]) {
        const v = verdict(`Xxxx, ${text}, zzzz`, {
          product: t.brand || /^[A-Z]{2,4}$/.test(t.term) ? 'medicine' : 'unknown',
        })
        if (t.item.level === 'danger') expect(v, text).toBe('danger')
        if (t.item.level === 'ask') expect(['ask', 'danger'], text).toContain(v)
      }
    }
  })

  it('tanınmayan hüküm "bilgi" sayılmaz', () => {
    const items = [{ ...raw.items[0]!, verdict: 'YENİ' }]
    expect(buildList({ ...raw, items, terms: [], brands_tr: [] }).items[0]!.level).toBe('ask')
  })

  it('çalışma notları ekrana çıkmaz', () => {
    expect(list.items.filter((i) => /GPT/.test(i.note))).toEqual([])
  })
})

describe('kontrol', () => {
  it('bakla ve ekli hallerini yakalar', () => {
    for (const t of ['BAKLA', 'Baklalı enginar', 'zeytinyağlı baklanın', 'iç baklalar', 'Vicia faba L.', 'fèves', 'habas', 'Fababohnenprotein'])
      expect(verdict(`İçindekiler: su, ${t}, tuz`), t).toBe('danger')
  })

  it('okuma hatalarına dayanır', () => {
    expect(verdict('İçindekiler: BAK1A, tuz')).toBe('danger')
    expect(verdict('Ingredients: broad\nbeans, salt')).toBe('danger')
    expect(verdict('METHYLENE BL UE')).toBe('danger')
    expect(verdict('nitrofuran-\ntoin 100 mg')).toBe('danger')
    expect(verdict('Ingredients: rasburlcose')).toBe('ask')
  })

  it('ilgisiz benzer kelimelerde alarm vermez', () => {
    expect(verdict('İçindekiler: baklava yufkası, fıstık, şeker, bakır, glikoz şurubu')).toBe('clear')
    expect(verdict('Ingrédients : fèves de cacao, sucre')).toBe('clear')
    expect(verdict('Ingredientes: habas de soja, sal')).toBe('clear')
    for (const t of ['peppers', 'vaniline', 'vitamin D3', 'NE PAS CONGELER', 'fava de baunilha', 'orange 2%'])
      expect(verdict(`Ingredients: water, ${t}, salt. Energy 40 kcal`), t).toBe('clear')
    expect(verdict('Ingrédients : fèves de cacao, fèves, sel')).toBe('danger')
  })

  it('C vitamini gıdada bilgi, takviyede uyarı olur; tür bilinmiyorsa sıkı olan geçerlidir', () => {
    expect(verdict('Ingredients: water, sugar, ascorbic acid. Energy 40 kcal')).toBe('clear')
    expect(verdict('Dietary supplement. Ingredients: ascorbic acid')).toBe('danger')
    expect(verdict('ascorbic acid')).toBe('danger')
  })

  it('eksik ya da okunamayan metin temiz sayılmaz', () => {
    const text = 'Ingredients: water, sugar, salt'
    expect(verdict(text)).toBe('clear')
    expect(verdict(text, { complete: false })).toBe('partial')
    expect(verdict('Lezzetli kurabiye. Enerji 40 kcal')).toBe('partial')
    expect(verdict(text, { readable: false })).toBe('unread')
  })

  it('okuma kötü olsa bile bulunan tehlike gösterilir', () => {
    expect(verdict('xx bakla yy', { readable: false, complete: false })).toBe('danger')
  })

  it('listede olmayan ilaç için sor der', () => {
    expect(verdict('Film kaplı tablet. Etkin madde: bilinmeyensin 20 mg')).toBe('ask')
  })

  it('aile onayı yalnız "sor" düzeyini açar, kaçınılacak maddeyi asla', () => {
    const approved = new Set([idOf('Paracetamol'), idOf('Dapsone')])
    expect(verdict('Etkin madde: parasetamol 500 mg tablet')).toBe('ask')
    expect(verdict('Etkin madde: parasetamol 500 mg tablet', { approved })).toBe('clear')
    expect(verdict('Etkin madde: parasetamol, difenhidramin tablet', { approved })).toBe('ask')
    expect(verdict('Etkin madde: dapson tablet', { approved })).toBe('danger')
  })
})

describe('Japonca, Korece, Çince', () => {
  it('Korece ve ilaç adlarını bulur, istisnaları atlar', () => {
    expect(verdict('원재료명: 밀가루, 누에 콩, 설탕')).toBe('danger')
    expect(verdict('유효성분: 니트로푸란토인')).toBe('danger')
    expect(verdict('有効成分：スルフアメトキサゾ一ル')).toBe('danger')
    for (const t of ['五香豆腐', '乙酰磺胺酸钾', '大豆分离蛋白', '维生素D3', 'しょうゆ'])
      expect(verdict(`配料：${t}，盐。营养成分 能量`), t).toBe('clear')
  })
  it('araya boşluk ve satır sonu girse de bulur', () => {
    for (const t of ['原材料名: 小麦粉、そ ら 豆、食塩', '原材料名：ソラ\nマメ、塩', '配料：小麦粉，蚕 豆，盐', '配料：蠶豆、鹽'])
      expect(verdict(t), t).toBe('danger')
  })
  it('başlığı tanır, başlıksız metni temiz saymaz', () => {
    expect(verdict('原 材 料 名: 小麦粉、砂糖、食塩')).toBe('clear')
    expect(verdict('小麦粉、砂糖、食塩')).toBe('partial')
  })
  it('listede olmayan ilaç için sor der', () => {
    expect(verdict('第2類医薬品 錠剤 有効成分 ロキソニン')).toBe('ask')
  })
})

describe('Türkiye markaları', () => {
  const box = (name: string) => `${name} 500 mg 20 tablet`
  it('her barkod ürünü bulur ve hükmü yumuşamaz', () => {
    for (const [code, brand] of list.barcodes) {
      const v = verdict(`8 kutu ${code}`)
      expect(v, brand.name).toBe(brand.level === 'danger' ? 'danger' : 'ask')
      expect(search(list, list.items, code)[0]?.brand?.name).toBe(brand.name)
    }
  })
  it('her marka aramada ilk sonuçta en sıkı hükmüyle çıkar', () => {
    for (const b of new Set(list.barcodes.values())) {
      const hits = search(list, list.items, b.name)
      const letters = (n = '') => plain(n).replace(/[^a-z0-9]/g, '')
      const hit = hits.find((h) => letters(h.brand?.name) === letters(b.name))
      expect(hit?.brand?.level, b.name).toBe(b.level)
    }
  })
  it('marka gıda etiketinde aranmaz', () => {
    const brand = list.terms.find((t) => t.brand && t.mode === 'word' && t.words === 1)!.term
    expect(verdict(box(brand))).not.toBe('clear')
    expect(verdict(`İçindekiler: su, ${brand}, tuz. Enerji 40 kcal`)).toBe('clear')
  })
  it('parasetamol onayı karışık ilacı onaylamaz', () => {
    const approved = new Set([idOf('Paracetamol')])
    expect(verdict('Etkin madde: parasetamol 500 mg tablet', { approved })).toBe('clear')
    expect(verdict('A-FERİN kapsül Etkin madde: parasetamol, klorfeniramin', { approved })).toBe('ask')
    expect(verdict('PAROL 500 mg tablet Etkin madde: parasetamol', { approved })).toBe('clear')
  })
  it('kendi talimatı yasaklayan ürün kaçın olur', () => {
    for (const n of ['BENICAL COLD', 'COLDASON']) expect(verdict(box(n)), n).toBe('danger')
  })
})

describe('arama', () => {
  const found = (q: string) => search(list, list.items, q).map((h) => h.item.nameEn).join('|')
  it('ilk üç harfle, aksansız da bulur', () => {
    expect(found('ba')).toBe('')
    expect(found('bak')).toMatch(/Fava bean/)
    expect(found('dap')).toMatch(/^Dapsone/)
    expect(found('sul')).toBe(found('SÜL'))
    expect(names('dapson')).toEqual(['Dapsone'])
  })
  it('kelimenin ortasını ve kısaltmayı bulur', () => {
    expect(found('furantoin')).toMatch(/Nitrofurantoin/)
    expect(found('ASA')).toMatch(/^Acetylsalicylic/)
    expect(found('蚕豆')).toMatch(/Fava/)
  })
})

describe('ilaç kutusu başlıkları', () => {
  it('etkin madde ve yardımcı madde bölümlerini tanır', () => {
    for (const text of [
      'Her tablet 500 mg içerir', 'Her bir film kaplı tablet; 20 mg', 'Her 5 ml içerir', 'Her 5 ml süspansiyon',
      'Her ölçek (5 ml) 250 mg', 'Yardımcı maddeler: laktoz', 'Each tablet contains', 'Each film-coated tablet contains',
      'Each 5 ml contains', 'Excipients: lactose', 'Inactive ingredients: starch', 'Chaque comprimé contient', 'Cada comprimido contiene',
    ]) {
      expect(hasHeading(text), text).toBe(true)
      expect(detectProduct(text), text).toBe('medicine')
    }
  })

  it('gıdadaki benzer yazıları ilaç sanmaz', () => {
    for (const text of ['Her porsiyon 25 g içerir', 'İçindekiler: su. İşlem yardımcı maddesi: enzim', 'Each serving contains 20 g sugar', 'Her 100 ml içerir: enerji', 'Each 100 g contains', 'Her gün taze'])
      expect(detectProduct(text), text).not.toBe('medicine')
  })
})

describe('menü', () => {
  const menu = (text: string) => check(text, { ...full, product: 'menu' })

  it('her riskli yemeği ayrı gösterir', () => {
    const report = menu('Zeytinyağlı bakla 180 TL\nMercimek çorbası 90 TL\nFava 150 TL\nBaklalı enginar 200 TL')
    expect(report.verdict).toBe('danger')
    expect(report.matches.map((m) => m.found)).toEqual(['Zeytinyağlı bakla', 'Fava', 'Baklalı enginar'])
  })

  it('birkaç kez okunan aynı yemeği bir kez gösterir', () => {
    expect(menu('Bakla çorbası 90 TL\nBakla salatası 80 TL\n\nBakla çorbası\nBakla salatası\n90 TL').matches).toHaveLength(2)
  })

  it('riskli yemek yoksa da "yasaklı madde bulunmadı" demez', () => {
    expect(menu('İçindekiler\nTavuk şiş 300 TL').verdict).toBe('partial')
  })

  it('alt alta fiyatlardan menü olduğunu anlar', () => {
    expect(detectProduct('Çorba 90 TL\nPilav 80 TL\nTavuk 250 TL\nAyran 40 TL')).toBe('menu')
    expect(detectProduct('Soup £6\nPie £12\nTart £7\nTea £3')).toBe('menu')
    expect(detectProduct('Makarna 35 TL')).toBe('unknown')
    expect(detectProduct('İçindekiler: un. 10 TL 20 TL 30 TL 40 TL')).toBe('food')
  })
})
