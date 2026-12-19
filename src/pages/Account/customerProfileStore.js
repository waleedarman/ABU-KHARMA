import { isB2CLoggedIn, updateCustomerProfile as updateProfileRemote } from '../../auth/mockAuth'

/** B2C account profile — persists to public.profiles when Supabase is live. */
export async function updateCustomerProfile({ firstName, lastName, phone }) {
  if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
  return updateProfileRemote({ firstName, lastName, phone })
}
