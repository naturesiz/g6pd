import { useSyncExternalStore } from 'react'
import url from '../../data/g6pd_ilaclar_tr.json?url'
import { type DrugList, buildDrugs } from './drugs'

let list: DrugList | undefined
let loading: Promise<DrugList> | undefined
const listeners = new Set<() => void>()

/** Ruhsatlı ilaçlar listesi büyüktür (3,5 MB); uygulama açıldıktan sonra arkada yüklenir. */
export function loadDrugs(): Promise<DrugList> {
  loading ??= fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`İlaç listesi: HTTP ${res.status}`)
      return res.json()
    })
    .then((raw) => {
      list = buildDrugs(raw)
      listeners.forEach((l) => l())
      return list
    })
  loading.catch(() => (loading = undefined))
  return loading
}

export const currentDrugs = () => list

export const useDrugs = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => list,
  )
