import { expect, it } from 'vitest'
import { type Entry, withEntry } from '../src/lib/history'

const search = (id: string, query = id, at = 0): Entry => ({ kind: 'search', id, at, query })
const ids = (entries: Entry[]) => entries.map((e) => e.id)

it('on birinci kontrol en eskisini siler', () => {
  let entries: Entry[] = []
  for (let i = 1; i <= 11; i++) entries = withEntry(entries, search(`${i}`))
  expect(ids(entries)).toEqual(['11', '10', '9', '8', '7', '6', '5', '4', '3', '2'])
})

it('aynı kontrol yerinde güncellenir', () => {
  const entries = withEntry([search('a'), search('b', 'bak', 5)], search('b', 'bakla', 9))
  expect(entries).toEqual([search('a'), search('b', 'bakla', 5)])
})

it('aynı arama iki kez durmaz', () => {
  expect(ids(withEntry([search('a', 'süt'), search('b', 'bakla')], search('c', 'bakla')))).toEqual(['c', 'a'])
  expect(ids(withEntry([search('a', 'bak'), search('b', 'bakla')], search('a', 'bakla')))).toEqual(['a'])
})
