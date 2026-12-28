import { expect, it } from 'vitest'
import { check } from '../src/lib/data'
import { headline, whyOf } from '../src/lib/reason'
import { clipOf, readRate } from '../src/lib/report'

const find = (text: string) =>
  check(text, { readable: true, complete: false }).matches.filter((m) => m.level !== 'info')

it('okunan kelimeyi, listedeki maddeyi ve nedeni söyler', () => {
  const matches = find('Ingrédients : farine de blé, farine de fève, sel')
  expect(headline(matches)).toBe('Etikette “farine de fève” yazıyor. Bu, listedeki yasaklı madde: Bakla unu.')
  expect(whyOf(matches[0]!)).toBe('Bakla, G6PD eksikliğinde ani ve ağır kansızlığa yol açabilir.')
})

it('markada içindeki maddeyi ya da kullanma talimatını gösterir', () => {
  const [forbidden, inside] = find('BENICAL COLD film kaplı tablet')
  expect(whyOf(forbidden!)).toContain('kullanma talimatı')
  expect(whyOf(inside!)).toContain('BENICAL COLD adlı ilacın içinde Parasetamol var.')
})

it('yalnız benzeyen yazıyı kesin gibi anlatmaz', () => {
  const [m] = find('etkin madde: nitrofurontain')
  expect(m!.similar).toBe(true)
  expect(headline([m!])).toBe('Etikette “nitrofurontain” yazıyor. Bu, listedeki Nitrofurantoin olabilir.')
  expect(whyOf(m!)).toContain('tam tutmuyor')
})

const reading = (text: string, good = 0, total = 0) => ({ text, good, total, readable: true, clear: true, sure: [] })

it('resmi doğru fotoğraftan bulur', () => {
  const texts = ['INGREDIENTS: sugar', 'fava beans, salt']
  const [m] = find(texts.join('\n\n'))
  const clip = (start: number, url: string) => ({ start, items: [m!.item.id], url })
  const photos = [{ reading: reading(texts[0]!) }, { reading: reading(texts[1]!), clips: [clip(9, 'b'), clip(0, 'a')] }]
  expect(clipOf(m!, photos)).toBe('a')
})

it('okunma oranını yukarı yuvarlamaz', () => {
  expect(readRate([{ reading: reading('', 199, 200) }])).toBe(99)
  expect(readRate([{ reading: reading('', 10, 10) }, { reading: reading('', 0, 10) }])).toBe(50)
  expect(readRate([{}])).toBe(0)
})
