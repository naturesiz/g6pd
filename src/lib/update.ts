import { useSyncExternalStore } from 'react'

/**
 * ready: yeni sürüm indi, sayfa yenilenince açılır
 * current: denetlendi, en yeni sürüm açık
 */
export type UpdateState = 'idle' | 'checking' | 'downloading' | 'ready' | 'current' | 'failed'

let state: UpdateState = 'idle'
let registration: ServiceWorkerRegistration | undefined
const listeners = new Set<() => void>()

function set(next: UpdateState) {
  // Hazır olan güncelleme, sonraki bir denetlemeyle gizlenmez.
  if (state === 'ready') return
  state = next
  listeners.forEach((l) => l())
}

export const useUpdate = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )

/** Yeni sürüm arkada iner; sayfa, yapılan kontrol yarıda kalmasın diye kendiliğinden yenilenmez. */
export async function startUpdates() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // İlk kurulumda da denetleyici değişir ama bu bir güncelleme değildir.
  let installed = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (installed) set('ready')
    installed = true
  })
  // iPhone ve iPad uygulamayı arkada açık tutar; geri dönüldüğünde de denetlenir.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration?.update().catch(() => {})
  })
  registration = await navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined)
}

export async function checkForUpdate() {
  set('checking')
  try {
    if (!registration) throw new Error('kayıt yok')
    await registration.update()
    const incoming = registration.installing ?? registration.waiting
    if (!incoming) return set('current')
    set('downloading')
    incoming.addEventListener('statechange', () => {
      if (incoming.state === 'redundant') set('failed')
    })
  } catch {
    set('failed')
  }
}
