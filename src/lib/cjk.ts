/** Japonca, Korece ve Çince yazı: kelimeler boşlukla ayrılmaz, okuma motoru da araya boşluk koyar. */
export const CJK = /[\u3040-\u30ff\uff66-\uff9f\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/

/** Okuyucunun karıştırdığı, birbirinin aynısı görünen kana ve kanji harfleri */
const TWINS: Record<string, string> = {
  力: 'か', 工: 'え', 才: 'お', 二: 'に', 口: 'ろ', 八: 'は', 夕: 'た', 卜: 'と', 千: 'ち', 一: '',
}

export interface CjkText {
  key: string
  /** key içindeki her harfin asıl metindeki yeri */
  at: number[]
}

/**
 * Boşlukları atar, tam ve yarım genişlikli harfleri birleştirir. Katakana hiraganaya çevrilir;
 * sık karışan ses işaretleri, küçük harfler, ikiz harfler (カ/力) ve uzatma çizgisi yok sayılır (パ/バ/ハ, ッ/ツ, ー).
 */
export function foldCjk(text: string): CjkText {
  let key = ''
  const at: number[] = []
  let i = 0
  for (const char of text) {
    const folded = char
      .normalize('NFKC')
      .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .normalize('NFC')
      .replace(/[ぁぃぅぇぉっゃゅょゎ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1))
      .replace(/[\sー\u2010-\u2015\-・･゛゜ﾞﾟ]/g, '')
      .replace(/[力工才二口八夕卜千一]/g, (c) => TWINS[c]!)
      .toLowerCase()
    for (const c of folded) {
      key += c
      for (let n = 0; n < c.length; n++) at.push(i)
    }
    i += char.length
  }
  return { key, at }
}

const HEADING = /原材料|原料|配料|成分|成份|材料|원재료|원료|성분|재료/
const MEDICINE =
  /医薬品|医药|藥品|药品|药片|錠|片剂|片劑|胶囊|膠囊|カプセル|颗粒剂|有効成分|有效成分|主要成分|用法|適応|效能|効能|功效|适应症|適應症|国药准字|健康補助食品|栄養補助食品|サプリメント|保健食品|의약품|유효성분|주성분|효능|효과|용법|건강기능식품|캡슐|정제/
const FOOD = /栄養成分|营养成分|營養標示|营养标签|熱量|热量|能量|영양정보|영양성분|열량|食品添加|名称|품목보고|식품유형/
const AFTER =
  /内容量|内容量|賞味期限|消費期限|保存方法|製造者|販売者|贮存|貯存|保存条件|保质期|有效期限|生产日期|净含量|淨重|过敏|소비기한|유통기한|보관방법|내용량|제조원|영양정보|栄養成分|营养成分表|營養標示/

const squeeze = (text: string) => text.normalize('NFKC').replace(/\s/g, '')
export const hasCjkHeading = (text: string) => HEADING.test(squeeze(text))
export const isCjkMedicine = (text: string) => MEDICINE.test(squeeze(text))
export const isCjkFood = (text: string) => FOOD.test(squeeze(text))
export const endsCjkIngredients = (text: string) => AFTER.test(squeeze(text))
