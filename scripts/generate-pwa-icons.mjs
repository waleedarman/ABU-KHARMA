/**
 * Regenerates PWA icons from the official brand mark.
 * Run: node scripts/generate-pwa-icons.mjs
 */
import sharp from 'sharp'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src/assets/brand/logo-mark.png')
const outDir = path.join(root, 'public/pwa')
fs.mkdirSync(outDir, { recursive: true })

const BG = { r: 250, g: 243, b: 232, alpha: 1 }

async function makeSquare(size, { maskable = false, padRatio = 0.12 } = {}) {
  const pad = Math.round(size * (maskable ? 0.2 : padRatio))
  const inner = size - pad * 2
  const logo = await sharp(src)
    .resize(inner, inner, { fit: 'contain', background: BG })
    .png()
    .toBuffer()
  return sharp({
    create: { width: size, height: size, channels: 4, background: BG },
  })
    .composite([{ input: logo, left: pad, top: pad }])
    .png()
    .toBuffer()
}

const jobs = [
  ['icon-192.png', await makeSquare(192)],
  ['icon-512.png', await makeSquare(512)],
  ['icon-maskable-512.png', await makeSquare(512, { maskable: true })],
  ['apple-touch-icon.png', await makeSquare(180, { padRatio: 0.1 })],
]

for (const [name, buf] of jobs) {
  await fs.promises.writeFile(path.join(outDir, name), buf)
  console.log('wrote', name)
}
