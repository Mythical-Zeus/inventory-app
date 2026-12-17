async function resize(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), 'image/jpeg', quality),
  )
}

/** Shrinks a camera photo (often 4–10 MB on an S24) to ~150 KB plus a tiny list thumbnail. */
export async function processPhoto(file: Blob): Promise<{ full: Blob; thumb: Blob }> {
  const [full, thumb] = await Promise.all([resize(file, 1280, 0.75), resize(file, 200, 0.7)])
  return { full, thumb }
}
