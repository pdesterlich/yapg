/**
 * Progressive registration of the offline shell.
 *
 * This module is intentionally limited to asking the browser to register the
 * worker beside the application. Unsupported browsers, insecure contexts and
 * every registration rejection are silent: the ordinary page must not depend
 * on the worker. No worker state is exposed to the interface.
 */

export function registerPwa() {
  let serviceWorker;
  try {
    if (globalThis.isSecureContext !== true) {
      return;
    }
    serviceWorker = globalThis.navigator?.serviceWorker;
    if (
      serviceWorker === null ||
      serviceWorker === undefined ||
      typeof serviceWorker.register !== 'function'
    ) {
      return;
    }
  } catch {
    return;
  }

  let workerUrl;
  try {
    workerUrl = new URL('../sw.js', import.meta.url);
  } catch {
    return;
  }

  try {
    const registration = serviceWorker.register(workerUrl.href);
    if (registration !== null && registration !== undefined) {
      registration.catch(() => {});
    }
  } catch {
    // Registration is an optional enhancement and never changes the page.
  }
}
