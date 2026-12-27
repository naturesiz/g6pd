import { useEffect, useState } from 'react'

/** Dönüşten bu kadar önce haber verilir. */
const WARNING_MS = 15_000
const ACTIVITY = ['pointerdown', 'keydown', 'input', 'scroll', 'focusin'] as const

/**
 * Ekrana `limit` süre dokunulmazsa `onIdle` çağrılır; `limit` yoksa beklenmez.
 * Süre saatten ölçülür, çünkü iPhone arkadaki uygulamanın zamanlayıcılarını durdurur.
 */
export function useIdle(limit: number | undefined, onIdle: () => void) {
  const [warning, setWarning] = useState(false)

  useEffect(() => {
    if (!limit) return
    let last = Date.now()
    let picking = false

    const tick = () => {
      if (picking || document.visibilityState === 'hidden') return
      const left = last + limit - Date.now()
      if (left <= 0) onIdle()
      else setWarning(left <= WARNING_MS)
    }
    const touched = (e: Event) => {
      last = Date.now()
      setWarning(false)
      // Kamera veya galeri açıkken süre işlemez; ikinci fotoğraf aynı ürüne eklenmelidir.
      if (e.type === 'click') picking = e.target instanceof HTMLInputElement && e.target.type === 'file'
      else if (e.type !== 'scroll' && e.type !== 'focusin') picking = false
    }
    const timer = setInterval(tick, 1000)
    const events = [...ACTIVITY, 'click', 'change', 'cancel']
    events.forEach((name) => addEventListener(name, touched, { capture: true, passive: true }))
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      events.forEach((name) => removeEventListener(name, touched, { capture: true }))
      document.removeEventListener('visibilitychange', tick)
      setWarning(false)
    }
  }, [limit, onIdle])

  return warning
}
