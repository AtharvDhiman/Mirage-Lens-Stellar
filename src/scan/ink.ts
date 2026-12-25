// Flatten uneven local illumination in a separate OCR buffer. Preserve original pixels for review.
export function boostInk(rgba: Uint8ClampedArray, width: number, height: number) {
  if (
    width * height > 4_000_000 ||
    width <= 0 ||
    height <= 0 ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    rgba.length !== width * height * 4
  )
    throw Error('Image size outside cleanup limits')
  const stride = width + 1
  const sum = new Uint32Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let line = 0
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      const v = (77 * rgba[i] + 150 * rgba[i + 1] + 29 * rgba[i + 2]) >>> 8
      rgba[i] = v
      line += v
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + line
    }
  }
  const r = Math.max(12, Math.min(48, Math.round(width / 36)))
  for (let y = 0; y < height; y++) {
    const top = Math.max(y - r, 0),
      bottom = Math.min(y + r + 1, height)
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - r),
        right = Math.min(width, x + r + 1)
      const avg =
        (sum[bottom * stride + right] +
          sum[top * stride + left] -
          sum[top * stride + right] -
          sum[bottom * stride + left]) /
        ((right - left) * (bottom - top))
      const i = 4 * (y * width + x)
      const dark = avg - rgba[i]
      const v = 255 - 5.5 * (dark - 9)
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v
    }
  }
}
