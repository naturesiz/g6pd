import { useSyncExternalStore } from 'react'

/** Yalnız bu cihazda saklanan aile ayarları */
export interface Family {
  contactName: string
  contactPhone: string
  pin: string
  /** Ailenin onayladığı madde kimlikleri */
  approved: string[]
}

const KEY = 'g6pd-aile'
const empty: Family = { contactName: '', contactPhone: '', pin: '', approved: [] }

function load(): Family {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return empty
  }
}

let state = load()
const listeners = new Set<() => void>()

export function saveFamily(change: Partial<Family>) {
  state = { ...state, ...change }
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

export const useFamily = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
