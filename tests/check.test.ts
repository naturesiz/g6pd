import { describe, expect, it } from 'vitest'
import extra from '../data/ek_terimler.json'
import raw from '../data/g6pd_liste.json'
import { type CheckOptions, createChecker } from '../src/lib/check'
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
          product: /^[A-Z]{2,4}$/.test(t.term) ? 'medicine' : 'unknown',
        })
        if (t.item.level === 'danger') expect(v, text).toBe('danger')
        if (t.item.level === 'ask') expect(['ask', 'danger'], text).toContain(v)
      }
    }
  })

  it('tanınmayan hüküm "bilgi" sayılmaz', () => {
    const items = [{ ...raw.items[0]!, verdict: 'YENİ' }]
    expect(buildList({ ...raw, items, terms: [] }).items[0]!.level).toBe('ask')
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

describe('arama', () => {
  const found = (q: string) => search(list.items, q).map((h) => h.item.nameEn).join('|')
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
