import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { setAccountType } from '../../auth/mockAuth'

const STORAGE_KEY = 'abu-kharma-auth-mock'

const DEMO = {
  email: 'business@abukharma.demo',
  password: 'Business123!',
  companyName: 'Nordlicht Naturprodukte GmbH',
  contactName: 'Anna Weber',
}

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeStore(next) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

/** One-click demo business session for local review. */
function DemoB2BLogin() {
  const navigate = useNavigate()

  useEffect(() => {
    const store = readStore()
    store.users = store.users || {}
    const key = DEMO.email.toLowerCase()
    store.users[key] = {
      accountType: 'b2b',
      email: DEMO.email,
      password: DEMO.password,
      companyName: DEMO.companyName,
      businessType: 'food',
      contactName: DEMO.contactName,
      phone: '+49 30 1234567',
      address: 'Hafenstraße 12',
      city: 'Hamburg',
      postalCode: '20457',
      country: 'DE',
      vatId: 'DE298765432',
      website: '',
      createdAt: Date.now(),
    }
    store.session = {
      email: DEMO.email,
      accountType: 'b2b',
      remember: true,
      signedInAt: Date.now(),
    }
    writeStore(store)
    setAccountType('b2b')
    navigate('/unternehmen/dashboard', { replace: true })
  }, [navigate])

  return (
    <main style={{ padding: 48, fontFamily: 'Georgia, serif' }}>
      <p>Geschäftskonto wird vorbereitet…</p>
    </main>
  )
}

export default DemoB2BLogin
