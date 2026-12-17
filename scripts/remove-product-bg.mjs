import { removeBackground } from '@imgly/background-removal-node'
import sharp from 'sharp'
import fs from 'fs'
import path from 'path'

const src = path.resolve('public/images/collection-redesign/_original-bg/black-seed-oil.webp')
const outDir = path.resolve('public/images/collection-redesign/_cutouts')
const outAbs = path.join(outDir, 'black-seed-oil.webp')
fs.mkdirSync(outDir, { recursive: true })

console.log('Removing background (keep seeds):', src)

const { data: srcData, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const { width, height } = info

// AI mask
const png = await sharp(src).png().toBuffer()
const blob = await removeBackground(new Blob([png], { type: 'image/png' }), {
  output: { format: 'image/png', quality: 1 },
})
const maskBuf = Buffer.from(await blob.arrayBuffer())
const { data: maskData } = await sharp(maskBuf)
  .resize(width, height, { fit: 'fill' })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })

const out = Buffer.alloc(width * height * 4)
const isBgSample = (i) => {
  const r = srcData[i]
  const g = srcData[i + 1]
  const b = srcData[i + 2]
  // near-white / cream studio backdrop (not black seeds, not amber glass)
  return r > 210 && g > 205 && b > 195 && Math.abs(r - g) < 25 && Math.abs(g - b) < 25
}

// Flood-fill near-white from borders → true background
const visited = new Uint8Array(width * height)
const queue = []
const push = (x, y) => {
  if (x < 0 || y < 0 || x >= width || y >= height) return
  const idx = y * width + x
  if (visited[idx]) return
  const i = idx * 4
  if (!isBgSample(i)) return
  visited[idx] = 1
  queue.push(idx)
}

for (let x = 0; x < width; x++) {
  push(x, 0)
  push(x, height - 1)
}
for (let y = 0; y < height; y++) {
  push(0, y)
  push(width - 1, y)
}

while (queue.length) {
  const idx = queue.pop()
  const x = idx % width
  const y = (idx / width) | 0
  push(x + 1, y)
  push(x - 1, y)
  push(x, y + 1)
  push(x, y - 1)
}

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const idx = y * width + x
    const i = idx * 4
    let a = maskData[i + 3]

    // Keep flood-filled studio white fully transparent
    if (visited[idx]) a = 0
    // Keep dark seeds / bottle even if model was soft
    else if (srcData[i] < 60 && srcData[i + 1] < 60 && srcData[i + 2] < 60) a = 255
    else if (a < 28) a = 0
    else if (a > 200) a = 255

    if (a > 0 && a < 250) {
      const af = a / 255
      const inv = 1 - af
      out[i] = Math.min(255, Math.max(0, Math.round((srcData[i] - 245 * inv) / af)))
      out[i + 1] = Math.min(255, Math.max(0, Math.round((srcData[i + 1] - 242 * inv) / af)))
      out[i + 2] = Math.min(255, Math.max(0, Math.round((srcData[i + 2] - 235 * inv) / af)))
    } else {
      out[i] = srcData[i]
      out[i + 1] = srcData[i + 1]
      out[i + 2] = srcData[i + 2]
    }
    out[i + 3] = a
  }
}

await sharp(out, { raw: { width, height, channels: 4 } })
  .trim({ threshold: 4 })
  .webp({ quality: 95, alphaQuality: 100, effort: 6 })
  .toFile(outAbs)

const meta = await sharp(outAbs).metadata()
console.log(`Saved ${meta.width}x${meta.height} alpha=${meta.hasAlpha}`)

await sharp(outAbs).flatten({ background: { r: 246, g: 230, b: 208 } }).png().toFile(path.join(outDir, 'oil-on-cream.png'))
console.log('Done — copy cutout to live path via shell if needed:', outAbs)
