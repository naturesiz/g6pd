/** Metin okumadan önce fotoğrafı küçültür, griye çevirir ve gölgeleri düzler. */
export async function prepare(
  file: Blob,
  maxSide: number,
  turn: 0 | 90 | 180 | 270 = 0,
  /** Gölge düzleme iri harflerin içini boşaltır; iri yazı okunurken kapatılır. */
  even = true,
) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const longest = Math.max(bitmap.width, bitmap.height)
  // Küçük fotoğraflar da büyütülür; okuma motoru yaklaşık 30 piksellik harf ister.
  const scale = Math.min(maxSide / longest, 2)
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const sideways = turn === 90 || turn === 270

  const canvas = document.createElement('canvas')
  canvas.width = sideways ? h : w
  canvas.height = sideways ? w : h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((turn * Math.PI) / 180)
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h)
  bitmap.close()

  if (even) flatten(ctx, canvas)
  return canvas
}

/** Her noktayı çevresinin ortalama parlaklığına böler; gölge ve parlama azalır. */
function flatten(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas
  const cell = 32
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.ceil(w / cell))
  small.height = Math.max(1, Math.ceil(h / cell))
  const smallCtx = small.getContext('2d')!
  smallCtx.imageSmoothingQuality = 'high'
  smallCtx.drawImage(canvas, 0, 0, small.width, small.height)
  const background = document.createElement('canvas')
  background.width = w
  background.height = h
  const backCtx = background.getContext('2d', { willReadFrequently: true })!
  backCtx.imageSmoothingQuality = 'high'
  backCtx.drawImage(small, 0, 0, w, h)

  const image = ctx.getImageData(0, 0, w, h)
  const back = backCtx.getImageData(0, 0, w, h).data
  const px = image.data
  for (let i = 0; i < px.length; i += 4) {
    const v = px[i]! * 0.3 + px[i + 1]! * 0.59 + px[i + 2]! * 0.11
    const b = back[i]! * 0.3 + back[i + 1]! * 0.59 + back[i + 2]! * 0.11
    const out = Math.min(255, (v / Math.max(b, 24)) * 190)
    px[i] = px[i + 1] = px[i + 2] = out
  }
  ctx.putImageData(image, 0, 0)
}

/** Son kontroller listesinde saklanan küçük resim */
export async function thumbnail(file: Blob, side = 240): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, side / Math.min(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const w = bitmap.width * scale
  const h = bitmap.height * scale
  canvas.getContext('2d')!.drawImage(bitmap, (side - w) / 2, (side - h) / 2, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.7)
}
