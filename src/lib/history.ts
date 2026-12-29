import { useSyncExternalStore } from 'react'
import type { Product } from './check'
import type { Reading, Script } from './ocr'
import type { Clip } from './spot'

/** Son kontroller yalnız bu cihazda saklanır. Sonuç değil okunan yazı tutulur; liste güncellenince sonuç da güncellenir. */
export interface CheckEntry {
  kind: 'check'
  id: string
  at: number
  photos: { thumb: string; reading?: Reading; clips?: Clip[] }[]
  typed: string
  complete: boolean
  product?: Product
  script: Script
  /** Seçilen ilacın barkodu */
  drug?: string
}

export interface SearchEntry {
  kind: 'search'
  id: string
  at: number
  query: string
}

export type Entry = CheckEntry | SearchEntry

export const HISTORY_LIMIT = 10
const KEY = 'g6pd-son-kontroller'

/** Aynı kontrol yerinde güncellenir, yenisi başa eklenir, on birinci en eskisini siler. */
export function withEntry(entries: Entry[], entry: Entry): Entry[] {
  const others = entries.filter(
    (e) => e.id === entry.id || !(e.kind === 'search' && entry.kind === 'search' && e.query === entry.query),
  )
  if (others.some((e) => e.id === entry.id)) {
    return others.map((e) => (e.id === entry.id ? { ...entry, at: e.at } : e))
  }
  return [entry, ...others].slice(0, HISTORY_LIMIT)
}

function load(): Entry[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

let state = load()
const listeners = new Set<() => void>()

export function remember(entry: Entry) {
  state = withEntry(state, entry)
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Cihazda yer kalmadıysa liste uygulama kapanana kadar yine durur.
  }
  listeners.forEach((l) => l())
}

export const useHistory = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
