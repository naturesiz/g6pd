import { expect, it } from 'vitest'
import { productNumber } from '../src/lib/barcode'
import { check, list } from '../src/lib/data'

const options = { readable: false, complete: false }
const numberOf = (danger: boolean) =>
  [...list.barcodes].find(([, b]) => (b.level === 'danger') === danger && b.level !== 'info')![0]

it('çizgili barkoddan ve karekoddan ürün numarasını çıkarır', () => {
  expect(productNumber('8699570150011')).toBe('8699570150011')
  expect(productNumber('010869957015001121SERI123\u001d17271231\u001d10LOT')).toBe('8699570150011')
  expect(productNumber('\u001d0108699570150011')).toBe('8699570150011')
  expect(productNumber(']d20108699570150011')).toBe('8699570150011')
  expect(productNumber('(01)08699570150011(21)123')).toBe('8699570150011')
  expect(productNumber('https://ornek.com/010869957015001121')).toBeUndefined()
  expect(productNumber('12345')).toBeUndefined()
})

it('kayıtlı ilaç barkodu yazı okunmadan sonuç verir', () => {
  expect(check(`Barkod ${numberOf(true)}`, options).verdict).toBe('danger')
  expect(check(`Barkod ${numberOf(false)}`, options).verdict).toBe('ask')
})

it('kayıtlı olmayan barkod güvenli sayılmaz ve bildirilir', () => {
  const report = check('Barkod 8690000000005', options)
  expect(report.verdict).toBe('unread')
  expect(report.unknownBarcode).toBe('8690000000005')
  expect(check(`Barkod ${numberOf(true)}`, options).unknownBarcode).toBeUndefined()
})
