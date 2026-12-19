export const PWA_OPEN_INSTALL = 'abu-kharma-pwa-open-install'

export function openPwaInstallPrompt() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(PWA_OPEN_INSTALL))
}
