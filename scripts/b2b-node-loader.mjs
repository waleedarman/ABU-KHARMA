import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const aliases = {
  '@ak-account': path.join(root, 'src/assets/account'),
  '@ak-login': path.join(root, 'src/assets/auth'),
  '@ak-game': path.join(root, 'src/assets/welcome-game'),
  '@ak-shop': path.join(root, 'src/assets/shop-catalog'),
  '@ak-shop-products': path.join(root, 'src/assets/shop-products'),
  '@ak-home': path.join(root, 'src/assets/home'),
  '@ak-welcome': path.join(root, 'src/assets/welcome-promo'),
  '@ak-ai': path.join(root, 'src/assets/ai-chat'),
  '@ak-loyalty': path.join(root, 'src/assets/loyalty'),
  '@ak-site': path.join(root, 'src/assets'),
}

function existing(filePath) {
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath
  for (const ext of ['.js', '.jsx', '.json']) {
    if (fs.existsSync(filePath + ext)) return filePath + ext
  }
  return null
}

export async function resolve(specifier, context, nextResolve) {
  for (const [alias, dir] of Object.entries(aliases)) {
    if (specifier === alias || specifier.startsWith(`${alias}/`)) {
      const target = existing(path.join(dir, specifier.slice(alias.length).replace(/^\//, '')))
      if (target) return { url: pathToFileURL(target).href, shortCircuit: true }
    }
  }
  if (specifier.startsWith('.') && context.parentURL) {
    const parent = path.dirname(fileURLToPath(context.parentURL))
    const target = existing(path.resolve(parent, specifier))
    if (target) return { url: pathToFileURL(target).href, shortCircuit: true }
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (/\.(png|jpe?g|webp|svg|gif)$/i.test(url)) {
    return { format: 'module', shortCircuit: true, source: 'export default ""' }
  }
  return nextLoad(url, context)
}
