import extra from '../../data/ek_terimler.json'
import raw from '../../data/g6pd_liste.json'
import { createChecker } from './check'
import { buildList } from './list'

export const list = buildList(raw, extra)
export const check = createChecker(list)
