/**
 * yapg's static offline shell.
 *
 * This worker only prepares and serves the closed list below. It does not
 * import application code, read application state or receive messages. Every
 * change to a listed asset or to the list itself must increment
 * SHELL_REVISION: a revision identifies one immutable shell and is never
 * reused.
 */

'use strict';

const CACHE_PREFIX = 'yapg-shell-';
const SHELL_REVISION = '2026-12-26.1';
const PRECACHE_PATHS = Object.freeze([
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/generator.js',
  'js/i18n.js',
  'js/languages.js',
  'js/pwa.js',
  'dictionaries/it.js',
  'dictionaries/en.js',
  'dictionaries/fr.js',
  'dictionaries/de.js',
  'dictionaries/es.js',
  'favicon.svg',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
]);

const SCOPE_URL = new URL(self.registration.scope);
const SCOPE_PATH = SCOPE_URL.pathname;
const APP_SCOPE = `${SCOPE_URL.origin}${SCOPE_PATH}`;
const CACHE_NAMESPACE = `${CACHE_PREFIX}${encodeScopePath(SCOPE_PATH)}-`;
const CACHE_NAME = `${CACHE_NAMESPACE}${SHELL_REVISION}`;
const INDEX_URL = new URL('index.html', APP_SCOPE).href;
const SHELL_URLS = Object.freeze(
  PRECACHE_PATHS.map((relative) => new URL(relative, APP_SCOPE).href),
);
const SHELL_URL_SET = new Set(SHELL_URLS);

function encodeScopePath(pathname) {
  const bytes = new TextEncoder().encode(pathname);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '');
}

/**
 * Return the cache entry to use for a request, or null when the browser must
 * handle the request without this worker. This function never creates cache
 * entries and deliberately accepts no query, fragment, path outside the scope
 * or method other than GET.
 */
function shellEntryFor(request) {
  if (request.method !== 'GET') {
    return null;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }

  if (
    url.origin !== SCOPE_URL.origin ||
    !url.pathname.startsWith(SCOPE_PATH) ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    return null;
  }

  if (request.mode === 'navigate') {
    if (url.href === SCOPE_URL.href || url.href === INDEX_URL) {
      return INDEX_URL;
    }
    return null;
  }

  return SHELL_URL_SET.has(url.href) ? url.href : null;
}

async function fetchShellAsset(url) {
  const request = new Request(url, {
    cache: 'reload',
    credentials: 'same-origin',
    mode: 'same-origin',
    redirect: 'error',
  });
  const response = await fetch(request);
  if (
    !response.ok ||
    response.type !== 'basic' ||
    response.redirected ||
    response.url !== url ||
    response.body === null
  ) {
    throw new Error('A shell asset was not a successful local response.');
  }
  const bytes = await response.clone().arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error('A shell asset was empty.');
  }
  return response;
}

async function prepareShell() {
  // Only a new, never-reused revision uses this name. A leftover can therefore
  // only be an unsuccessful preparation of this same revision.
  await caches.delete(CACHE_NAME);

  try {
    const assets = [];
    for (const url of SHELL_URLS) {
      assets.push([url, await fetchShellAsset(url)]);
    }

    const cache = await caches.open(CACHE_NAME);
    for (const [url, response] of assets) {
      await cache.put(url, response);
    }
  } catch (error) {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // The installation still fails and the preceding shell stays in use.
    }
    throw error;
  }
}

async function removeObsoleteShells() {
  let names;
  try {
    names = await caches.keys();
  } catch {
    return;
  }

  const obsolete = names.filter(
    (name) => name.startsWith(CACHE_NAMESPACE) && name !== CACHE_NAME,
  );
  await Promise.allSettled(obsolete.map((name) => caches.delete(name)));
}

async function serveShell(cacheKey, request) {
  let cached;
  try {
    cached = await caches.match(cacheKey, { cacheName: CACHE_NAME });
  } catch {
    cached = undefined;
  }
  if (cached !== undefined) {
    return cached;
  }

  // A known asset with no cache entry can still use the normal network. The
  // result is returned only to this request and is never stored.
  return fetch(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(prepareShell());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeObsoleteShells());
});

self.addEventListener('fetch', (event) => {
  const cacheKey = shellEntryFor(event.request);
  if (cacheKey === null) {
    return;
  }
  event.respondWith(serveShell(cacheKey, event.request));
});
