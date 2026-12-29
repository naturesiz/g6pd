import { describe, expect, it } from 'vitest'
import extra from '../data/ek_terimler.json'
import rawDrugs from '../data/g6pd_ilaclar_tr.json'
import raw from '../data/g6pd_liste.json'
import { createChecker } from '../src/lib/check'
import { type RawDrugs, buildDrugs, findDrugs, searchDrugs } from '../src/lib/drugs'
import { buildList } from '../src/lib/list'
import { reportOf } from '../src/lib/report'

const drugs = buildDrugs(rawDrugs as unknown as RawDrugs)
const list = buildList(raw, extra)
const check = createChecker(list)
const big = (...texts: string[]) => texts.map((text, i) => ({ text, size: i ? 0.03 : 0.1 }))
const brands = (...texts: string[]) => findDrugs(drugs, big(...texts)).map((c) => c.brand)
const reading = (text: string, words = big(...text.split(' '))) => ({
  text, words, good: 1, total: 1, readable: false, clear: false, sure: [],
})
const photo = (text: string, drug?: string) =>
  reportOf({ photos: [{ reading: reading(text) }], typed: '', complete: false, script: 'latin', drug }, [], drugs)

describe('ilaç kayıtları', () => {
  it('her ürün kendi adından bulunur', () => {
    const lost: string[] = []
    for (const [, g] of [...drugs.brands].filter((_, i) => i % 23 === 0)) {
      if (g.words.join('').length < 5 || /^[\d%]/.test(g.words[0]!) || g.words.length > 4) continue
      if (!findDrugs(drugs, g.words.map((text) => ({ text, size: 0.1 }))).some((c) => c.brand === g.name)) lost.push(g.name)
    }
    expect(lost).toEqual([])
  })

  it('kayıttaki uyarı, seçilen ilaçta hiç yumuşamaz', () => {
    for (const d of drugs.drugs) {
      const { verdict } = check('', { readable: false, complete: false, drugs: [d] })
      if (d.level === 'danger') expect(verdict, d.name).toBe('danger')
      else if (d.level === 'ask' || d.level === 'unknown' || d.leaflet !== 'silent') expect(verdict, d.name).toBe('ask')
      else expect(verdict, d.name).toBe('clear')
    }
  })
})

describe('kutudaki addan bulma', () => {
  it('adı uzantılarıyla birlikte gösterir, tek sonuca kendisi karar vermez', () => {
    const found = brands('TYLOL', '500', 'mg')
    expect(found[0]).toBe('TYLOL')
    expect(found).toContain('TYLOL HOT')
    expect(photo('TYLOL').drug).toBeUndefined()
  })

  it('yanlış okunan adda benzerini önerir ama kesin saymaz', () => {
    const [first] = findDrugs(drugs, big('ARVELFS', '25', 'mg'))
    expect(first?.brand).toBe('ARVELES')
    expect(first?.exact).toBe(false)
  })

  it('iri yazı varken küçük yazıdaki kelimeleri marka sanmaz', () => {
    expect(brands('ARVELES', 'balance', 'sanayi')).not.toContain('BALANCE')
  })

  it('ilaç olmayan yazıda ilaç önermez', () => {
    expect(brands('Çocukların', 'ulaşamayacağı', 'yerlerde', 'saklayınız')).toEqual([])
    expect(photo('İçindekiler: un, su, tuz, arveles').choices).toEqual([])
  })
})

describe('seçilen ilaç', () => {
  const pick = (name: string) => drugs.drugs.find((d) => d.name.toLocaleUpperCase('tr').startsWith(name))!
  it('seçilmeden sonuç vermez, seçilince verir', () => {
    const quiet = drugs.drugs.find((d) => d.level === 'none' && d.leaflet === 'silent')!
    expect(photo(quiet.name).verdict).not.toBe('clear')
    expect(photo(quiet.name, quiet.barcodes[0]).verdict).toBe('clear')
  })

  it('yazıda görülen yasak madde, seçilen ilaçtan önce gelir', () => {
    expect(photo('dapson', pick('ARVELES').barcodes[0]).verdict).toBe('danger')
  })

  it('barkod uyarıyı hemen gösterir, "bulunmadı" sonucu için adı onaylatır', () => {
    const danger = drugs.drugs.find((d) => d.level === 'danger')!
    const quiet = drugs.drugs.find((d) => d.level === 'none' && d.leaflet === 'silent')!
    expect(photo(`Barkod ${danger.barcodes[0]}`).verdict).toBe('danger')
    const report = photo(`Barkod ${quiet.barcodes[0]}`)
    expect(report.verdict).toBe('unread')
    expect(report.unknownBarcode).toBeUndefined()
    expect(report.choices.map((c) => c.drugs[0])).toEqual([quiet])
  })
})

it('ilaç aramasında ad, doz ve barkod yazılabilir', () => {
  expect(searchDrugs(drugs, 'arveles 25')[0]?.drugs[0]?.name).toMatch(/25/)
  expect(searchDrugs(drugs, '8699514159155')[0]?.brand).toMatch(/CONTRAMAL/)
  expect(searchDrugs(drugs, 'ar')).toEqual([])
})
