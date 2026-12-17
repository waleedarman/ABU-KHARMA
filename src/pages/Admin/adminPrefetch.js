/**
 * Warm admin lists as soon as an admin session exists,
 * so route pages paint with real data instead of an empty shell.
 */
import { AdminService } from '../../services'
import { adminCacheSet, adminCachePeek } from './adminCache'

let started = false
let corePromise = null

export function getAdminPrefetch(key) {
  return adminCachePeek(key)
}

export function prefetchAdminCore() {
  if (corePromise) return corePromise
  started = true
  corePromise = Promise.allSettled([
    AdminService.listB2COrders({ query: '', status: '' }).then((list) => {
      adminCacheSet('admin:b2c-orders', list)
      return list
    }),
    AdminService.listB2BOrders({ query: '', status: '' }).then((list) => {
      adminCacheSet('admin:b2b-orders', list)
      return list
    }),
    AdminService.getInventory().then((inv) => {
      adminCacheSet('admin:inventory', inv)
      return inv
    }),
    AdminService.getOverview({ from: Date.now() - 30 * 86400000 }).then((overview) => {
      adminCacheSet('admin:overview-30', overview)
      return overview
    }),
  ]).catch((err) => {
    console.warn('[adminPrefetch]', err)
  })
  return corePromise
}

export function hasAdminPrefetchStarted() {
  return started
}
