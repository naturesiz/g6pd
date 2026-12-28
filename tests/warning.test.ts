import { describe, expect, it } from 'vitest'
import { check } from '../src/lib/data'
import { headline } from '../src/lib/reason'
import { findWarning } from '../src/lib/warning'

const level = (text: string) => findWarning(text)?.level

describe('G6PD uyarısı', () => {
  it('kullanmayın diyen cümle yasaktır', () => {
    for (const text of [
      'Glukoz-6-fosfat dehidrogenaz (G6PD) eksikliğiniz varsa bu ilacı kullanmayınız.',
      'G6PD eksikliği olan hastalarda kontrendikedir.',
      'Do not use in patients with glucose-6-phosphate dehydrogenase deficiency.',
      'Ne prenez jamais ce médicament en cas de déficit en glucose-6-phosphate déshydrogénase.',
      'No use este medicamento si tiene deficiencia de glucosa-6-fosfato deshidrogenasa (favismo).',
      'Nicht anwenden bei Glucose-6-Phosphat-Dehydrogenase-Mangel.',
      'Non prenda questo medicinale se soffre di favismo.',
      '葡萄糖-6-磷酸脱氢酶缺乏者禁用。',
      '蚕豆病患者禁用',
    ]) expect(level(text), text).toBe('danger')
  })

  it('bölüm başlığı altındaki maddeyi başlığıyla değerlendirir', () => {
    const forbids = "X'i aşağıdaki durumlarda KULLANMAYINIZ\nEğer;\n• Hamileyseniz\n• G6PD enzim eksikliğiniz varsa\n"
    const care = "• Alerjiniz varsa\nX'i aşağıdaki durumlarda DİKKATLİ KULLANINIZ\nEğer;\n• G6PD enzim eksikliğiniz varsa"
    expect(level(forbids)).toBe('danger')
    expect(level(care)).toBe('ask')
    expect(level(forbids + care)).toBe('danger')
    expect(level("X'i aşağıdaki durumlarda KULLANMAYINIZ\n• Hamileyseniz\n" + care)).toBe('ask')
  })

  it('yalnız söz eden cümleyi ve bozuk okunan adı da bulur', () => {
    for (const text of [
      'G6PD eksikliği olanlarda dikkatli kullanılmalıdır.',
      'Haemolysis in G-6-PD deficient patients was reported.',
      'GLUKOZ 6 FOSFAT DEHİDROGENAZ eksikliği', 'glikoz-6-fosfat dehidrojenaz eksikliği', 'Glukoz"6"fosfat eksikliği', 'glukoz–6–fosfat de hidrogenaz',
      'glukoz-6-\nfosfat dehidrogenaz yetmezliği',
      '66PD eksikliği', 'G6PO eksikliği', 'Favizm hastaları',
    ]) expect(level(text), text).toBe('ask')
  })

  it('cümleyi komşu maddelerle karıştırmaz', () => {
    const text = '* Aşırı duyarlıysanız,\n* G6PD enzim\neksikliğiniz varsa,\n* Böbrek yetmezliğiniz varsa.'
    expect(findWarning(text)!.sentence).toBe('G6PD enzim eksikliğiniz varsa')
  })

  it('ilgisiz yazıda uyarmaz', () => {
    for (const text of ['G6 P20 tablet', 'glukoz şurubu 6 g', 'vitamin B6, PD-1', 'favori ürün', 'baklava 6PDS', 'hemolitik anemi görülebilir'])
      expect(level(text), text).toBeUndefined()
  })

  it('tanınmayan ilacı da durdurur ve cümleyi gösterir', () => {
    const text = 'Kullanma talimatı. Etkin madde: zyxoril 20 mg. G6PD eksikliğiniz varsa bu ilacı kullanmayınız. Saklama: 25 derece.'
    const report = check(text, { readable: true, complete: true })
    expect(report.verdict).toBe('danger')
    expect(report.matches[0]!.quote).toBe('G6PD eksikliğiniz varsa bu ilacı kullanmayınız')
    expect(headline(report.matches)).toContain('kullanılmaması gerektiği yazıyor')
  })

  it('Çince hastalık adını bakla sanmaz', () => {
    expect(check('蚕豆病患者慎用', { readable: true, complete: true }).matches.map((m) => m.item.id)).toEqual(['g6pd-uyarisi'])
  })
})
