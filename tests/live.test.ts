import { describe, expect, it } from 'vitest'
import { frameArea, lookFor } from '../src/lib/live'

describe('otomatik tarama', () => {
  it('yasak maddeyi beklemeden yakalar', () => {
    expect(lookFor('Her tablet 500 mg dapson içerir')).toBe('danger')
  })

  it('etken madde bölümünü yakalar', () => {
    expect(lookFor('Her film kaplı tablet 20 mg pantoprazol içerir')).toBe('found')
    expect(lookFor('İçindekiler: un, su, tuz')).toBe('found')
  })

  it('kutudaki gereksiz yazıda durmaz', () => {
    expect(lookFor('28 tablet\nÇocukların ulaşamayacağı yerlerde saklayınız.\nRuhsat sahibi: Örnek İlaç A.Ş. İstanbul')).toBeUndefined()
    expect(lookFor('')).toBeUndefined()
  })

  it('ekrandaki çerçeveyi görüntüde bulur', () => {
    const area = frameArea({ width: 1080, height: 1920 }, { width: 390, height: 844 }, { x: 0, y: 422, width: 390, height: 422 })
    expect(area.y).toBe(960)
    expect(area.height).toBe(960)
    expect(area.x).toBe(96)
    expect(area.width).toBe(887)
  })
})
