import { check } from './data'
import { hasHeading } from './check'
import { type DrugList, type SizedWord, findDrugs } from './drugs'

/**
 * Kameradan okunan yazıda aranan bir şey var mı?
 * danger: yasak madde kesin yazıyor, beklemeden yakala. found: gerekli bölüm ya da sorulacak bir ad görünüyor.
 */
export function lookFor(text: string, words: SizedWord[] = [], drugs?: DrugList): 'danger' | 'found' | undefined {
  const { verdict } = check(text, { readable: false, complete: false })
  if (verdict === 'danger') return 'danger'
  const named = drugs && findDrugs(drugs, words).some((c) => c.exact)
  return verdict === 'ask' || named || hasHeading(text) ? 'found' : undefined
}

export interface Size {
  width: number
  height: number
}
export interface Area extends Size {
  x: number
  y: number
}

/** Ekrandaki çerçevenin görüntüdeki yeri; görüntü ekranı kaplayacak kadar büyütülüp ortalanır (object-fit: cover). */
export function frameArea(video: Size, screen: Size, frame: Area): Area {
  const scale = Math.max(screen.width / video.width, screen.height / video.height)
  const left = (video.width * scale - screen.width) / 2
  const top = (video.height * scale - screen.height) / 2
  const x = Math.max(0, Math.round((frame.x + left) / scale))
  const y = Math.max(0, Math.round((frame.y + top) / scale))
  return {
    x,
    y,
    width: Math.min(video.width - x, Math.round(frame.width / scale)),
    height: Math.min(video.height - y, Math.round(frame.height / scale)),
  }
}
