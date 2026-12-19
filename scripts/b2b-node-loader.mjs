import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Load public Vite env for Node scripts without exposing secrets into source.
function loadDotEnv() {
  const envPath = path.join(root, '.env')
  if (!fs.existsSync(envPath)) return
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] == null) process.env[key] = value
  }
}

loadDotEnv()

// Local journey/unit scripts default to offline demo unless explicitly opted in.
process.env.AK_TEST_MODE = process.env.AK_TEST_MODE || '1'
if (process.env.AK_TEST_USE_REMOTE !== '1') {
  delete process.env.VITE_SUPABASE_URL
  delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  delete process.env.VITE_SUPABASE_ANON_KEY
}

const aliases = {
  '@ak-account': path.join(root, 'src/assets/shared/account'),
  '@ak-login': path.join(root, 'src/assets/auth'),
  '@ak-game': path.join(root, 'src/assets/game'),
  '@ak-shop': path.join(root, 'src/assets/products/catalog'),
  '@ak-shop-products': path.join(root, 'src/assets/products/shop'),
  '@ak-home': path.join(root, 'src/assets/home'),
  '@ak-welcome': path.join(root, 'src/assets/referrals'),
  '@ak-ai': path.join(root, 'src/assets/shared/ai-chat'),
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

  const result = await nextLoad(url, context)
  const isAppModule =
    url.includes('/src/') &&
    (url.endsWith('.js') || url.endsWith('.jsx') || url.endsWith('.mjs'))
  if (!isAppModule || result.format !== 'module') return result

  let source = result.source
  if (source == null) return result
  if (typeof source !== 'string') {
    source = Buffer.from(source).toString('utf8')
  }
  if (!source.includes('import.meta.env')) return result

  // Vite-style env access → Node process.env for offline scripts.
  source = source.replaceAll('import.meta.env', 'process.env')
  return { format: 'module', shortCircuit: true, source }
}
