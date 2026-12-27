import { expect, it } from 'vitest'
import { ingredientsAreClear, missedWords } from '../src/lib/quality'

const line = (text: string, confidence: number) => ({ text, confidence })

it('içindekilerdeki tek bulanık satır yeter', () => {
  const heading = line('INGRÉDIENTS Croissant', 80)
  expect(ingredientsAreClear([heading, line('farine de blé, eau, sucre', 90)])).toBe(true)
  expect(ingredientsAreClear([heading, line('fine de ves - farine 4 e ro po', 62)])).toBe(false)
})

it('bölümün dışındaki bulanıklık sayılmaz', () => {
  expect(
    ingredientsAreClear([
      line('xx yy bulanık logo yazısı', 30),
      line('İçindekiler: su, şeker', 90),
      line('Enerji 40 kcal', 85),
      line('karışık bulanık satırlar', 20),
    ]),
  ).toBe(true)
})

it('diğer okumada atlanmış kelimeler sayılır', () => {
  expect(missedWords(['Farine', 'levure', 'sel'], 'farine de blé, levure, eau')).toBe(0)
  expect(missedWords(['colorant', 'levure', 'poivre'], 'fit - farine de blé - beurre')).toBe(3)
})
