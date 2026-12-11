export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
}

export function isValidPhone(value) {
  const cleaned = String(value || '').replace(/[\s()-]/g, '')
  return /^\+?[0-9]{8,15}$/.test(cleaned)
}

export function isValidPostalCode(value, country = 'DE') {
  if (country === 'DE') return /^[0-9]{5}$/.test(String(value || '').trim())
  return String(value || '').trim().length >= 3
}

export function getPasswordStrength(password) {
  const value = String(password || '')
  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/[0-9]/.test(value)) score += 1
  if (/[^A-Za-z0-9]/.test(value)) score += 1

  if (!value) return { score: 0, key: 'none' }
  if (score <= 2) return { score, key: 'weak' }
  if (score === 3) return { score, key: 'medium' }
  if (score === 4) return { score, key: 'strong' }
  return { score, key: 'veryStrong' }
}

export function passwordsMatch(a, b) {
  return String(a || '') === String(b || '') && String(a || '').length > 0
}
