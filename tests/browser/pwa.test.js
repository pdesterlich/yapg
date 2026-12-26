import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import {
  RANDOM_ALPHABET_WITHOUT_SYMBOLS,
  RANDOM_ALPHABET_WITH_SYMBOLS,
  RANDOM_SYMBOLS,
} from '../../js/generator.js';
import { formatCharacterCount, text } from '../../js/i18n.js';
import { startStaticServer } from './server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP_PREFIX = '/yapg/';
const OTHER_PREFIX = '/altro/';
const CACHE_PREFIX = 'yapg-shell-';
const STRUCTURE = /^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$/;
const BLOCK = /^([A-Z])([a-z]{4,})([0-9])$/;
const SHELL_PATHS = [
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
];
const DICTIONARIES = {
  it: (await import('../../dictionaries/it.js')).default,
  en: (await import('../../dictionaries/en.js')).default,
  fr: (await import('../../dictionaries/fr.js')).default,
  de: (await import('../../dictionaries/de.js')).default,
  es: (await import('../../dictionaries/es.js')).default,
};
const WORD_SETS = Object.fromEntries(
  Object.entries(DICTIONARIES).map(([code, words]) => [code, new Set(words)]),
);

const CURRENT_SHELL_REVISION = (await readFile(path.join(ROOT, 'sw.js'), 'utf8'))
  .match(/const SHELL_REVISION = '([^']+)'/)?.[1];
assert.ok(CURRENT_SHELL_REVISION, 'current worker revision');

let browser;
let server;
let otherServer;
let baseURL;
let otherBaseURL;
let origin;

before(async () => {
  server = await startStaticServer(ROOT, [APP_PREFIX, OTHER_PREFIX]);
  otherServer = await startStaticServer(ROOT, '/esterno/');
  baseURL = server.baseURL;
  origin = server.origin;
  otherBaseURL = otherServer.baseURL;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  await otherServer?.close();
});

beforeEach(() => {
  server.setRoot(ROOT);
  server.requests.length = 0;
});

function cacheName(prefix, revision = CURRENT_SHELL_REVISION) {
  return `${CACHE_PREFIX}${Buffer.from(prefix, 'utf8').toString('base64url')}-${revision}`;
}

function urlsFor(prefix) {
  const base = new URL(prefix, origin);
  return SHELL_PATHS.map((relative) => new URL(relative, base).href);
}

async function makeVariant(t, { revision, marker, omit = [] }) {
  const directory = await mkdtemp(path.join(tmpdir(), 'yapg-pwa-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));

  for (const relative of [...SHELL_PATHS, 'sw.js']) {
    if (omit.includes(relative)) {
      continue;
    }
    let content = await readFile(path.join(ROOT, relative));
    if (relative === 'index.html' && marker !== undefined) {
      content = content.toString('utf8').replace(
        '</head>',
        `<meta name="x-yapg-test-revision" content="${marker}">\n</head>`,
      );
    } else if (relative === 'sw.js') {
      content = content.toString('utf8').replace(
        /const SHELL_REVISION = '[^']+'/,
        `const SHELL_REVISION = '${revision}'`,
      );
    }
    const destination = path.join(directory, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, content);
  }
  return directory;
}

async function newContext(t, options = {}) {
  const context = await browser.newContext({ locale: 'en-US', ...options });
  t.after(() => context.close());
  return context;
}

async function waitForAppReady(page) {
  await page.locator('#app').waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const password = document.querySelector('#password');
    const status = document.querySelector('#status');
    return (
      (password !== null && password.textContent.length > 0) ||
      (status !== null && status.textContent.length > 0)
    );
  });
}

async function openAppPage(context, url) {
  const page = await context.newPage();
  const pageErrors = [];
  const consoleMessages = [];
  const navigations = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      navigations.push(frame.url());
    }
  });
  await page.goto(url, { waitUntil: 'load' });
  await waitForAppReady(page);
  return { page, pageErrors, consoleMessages, navigations };
}

function validatePassword(password, language) {
  assert.equal(typeof password, 'string');
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, `${language}: characters`);
  const whole = STRUCTURE.exec(password);
  assert.ok(whole !== null && whole[0] === password, `${language}: whole structure`);
  const blocks = password.split('-');
  assert.equal(blocks.length, 5, `${language}: five blocks`);
  const words = [];
  const digits = [];
  for (const block of blocks) {
    const parts = BLOCK.exec(block);
    assert.ok(parts !== null && parts[0] === block, `${language}: block shape`);
    const word = parts[1].toLowerCase() + parts[2];
    assert.ok(WORD_SETS[language].has(word), `${language}: dictionary membership`);
    words.push(word);
    digits.push(parts[3]);
  }
  assert.equal(new Set(words).size, 5, `${language}: distinct words`);
  assert.equal(new Set(digits).size, 5, `${language}: distinct digits`);
  return password;
}

async function readCurrentPassword(page, language) {
  const password = await page.locator('#password').textContent();
  validatePassword(password, language);
  assert.equal(
    await page.locator('#character-count').textContent(),
    formatCharacterCount(language, password.length),
    `${language}: displayed count`,
  );
  return password;
}

function validateRandomPassword(password, language, length, includeSymbols) {
  assert.equal(typeof password, 'string', `${language}: random password`);
  assert.equal(password.length, length, `${language}: exact random length`);
  const alphabet = includeSymbols
    ? RANDOM_ALPHABET_WITH_SYMBOLS
    : RANDOM_ALPHABET_WITHOUT_SYMBOLS;
  for (const character of password) {
    assert.ok(alphabet.includes(character), `${language}: exact random alphabet`);
  }
  assert.match(password, /[A-Z]/, `${language}: uppercase`);
  assert.match(password, /[a-z]/, `${language}: lowercase`);
  assert.match(password, /[0-9]/, `${language}: digit`);
  if (includeSymbols) {
    assert.ok([...password].some((character) => RANDOM_SYMBOLS.includes(character)), `${language}: symbol`);
  }
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, `${language}: characters`);
  return password;
}

async function readRandomPassword(page, language, length, includeSymbols) {
  const password = await page.locator('#password').textContent();
  validateRandomPassword(password, language, length, includeSymbols);
  assert.equal(
    await page.locator('#character-count').textContent(),
    formatCharacterCount(language, password.length),
    `${language}: displayed random count`,
  );
  return password;
}

async function waitFor(check, description, timeout = 15000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await check()) {
        return;
      }
      lastError = undefined;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${description}${lastError ? `: ${lastError.message}` : ''}`);
}

async function waitForCompleteShell(page, name, urls) {
  await waitFor(
    () => page.evaluate(async ({ cacheName: expectedName, expectedUrls }) => {
      try {
        if (!(await caches.keys()).includes(expectedName)) {
          return false;
        }
        const cache = await caches.open(expectedName);
        const entries = await cache.keys();
        const actual = new Set(entries.map((entry) => entry.url));
        return actual.size === expectedUrls.length && expectedUrls.every((url) => actual.has(url));
      } catch {
        return false;
      }
    }, { cacheName: name, expectedUrls: urls }),
    `complete shell ${name}`,
  );
}

async function waitForActivatedShell(page, scope) {
  await waitFor(
    () => page.evaluate(async (expectedScope) => {
      const registration = await navigator.serviceWorker.getRegistration(expectedScope);
      return registration?.active?.state === 'activated';
    }, scope),
    `activated shell in ${scope}`,
  );
}

async function waitForController(page, scope) {
  await waitFor(
    () => page.evaluate(async (expectedScope) => {
      const registration = await navigator.serviceWorker.getRegistration(expectedScope);
      const expectedScript = new URL(`${expectedScope}sw.js`).href;
      return (
        registration?.active?.state === 'activated' &&
        navigator.serviceWorker.controller?.scriptURL === expectedScript
      );
    }, scope),
    `controlled page in ${scope}`,
  );
}

async function waitForWaitingShell(page, scope) {
  await waitFor(
    () => page.evaluate(async (expectedScope) => {
      const registration = await navigator.serviceWorker.getRegistration(expectedScope);
      return (
        registration?.waiting?.state === 'installed' &&
        registration.active?.state === 'activated'
      );
    }, scope),
    `installed waiting shell in ${scope}`,
  );
}

async function waitForActivationToSettle(page, scope) {
  await waitFor(
    () => page.evaluate(async (expectedScope) => {
      const registration = await navigator.serviceWorker.getRegistration(expectedScope);
      return (
        registration !== null &&
        registration.active?.state === 'activated' &&
        registration.waiting === null &&
        registration.installing === null
      );
    }, scope),
    `worker activation to settle in ${scope}`,
  );
}

async function registrationsFor(page) {
  return page.evaluate(async () => (
    (await navigator.serviceWorker.getRegistrations()).map((registration) => ({
      scope: registration.scope,
      active: registration.active !== null,
      waiting: registration.waiting !== null,
      installing: registration.installing !== null,
    }))
  ));
}

async function cacheSnapshot(page) {
  return page.evaluate(async () => {
    const names = (await caches.keys()).sort();
    const byName = {};
    for (const name of names) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      requests.sort((left, right) => left.url.localeCompare(right.url));
      const entries = [];
      for (const request of requests) {
        const response = await cache.match(request);
        const bytes = await response.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        entries.push({
          url: request.url,
          bytes: bytes.byteLength,
          digest: [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
        });
      }
      byName[name] = entries;
    }
    return { names, byName };
  });
}

async function cacheContains(page, needle) {
  return page.evaluate(async (secret) => {
    const wanted = new TextEncoder().encode(secret);
    const matches = [];
    for (const name of await caches.keys()) {
      if (name.includes(secret)) {
        matches.push(`${name}:name`);
      }
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (request.url.includes(secret)) {
          matches.push(`${name}:url`);
        }
        const response = await cache.match(request);
        const bytes = new Uint8Array(await response.arrayBuffer());
        let found = false;
        for (let start = 0; start <= bytes.length - wanted.length && !found; start += 1) {
          found = wanted.every((value, index) => bytes[start + index] === value);
        }
        if (found) {
          matches.push(`${name}:${request.url}`);
        }
      }
    }
    return matches;
  }, needle);
}

async function waitForServerPath(pathname, { timeout = 15000 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (server.requests.some((request) => request.pathname === pathname)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`server did not receive ${pathname}`);
}

async function waitForNetworkQuiet({ quietMs = 600, timeout = 10000 } = {}) {
  const deadline = Date.now() + timeout;
  let lastCount = server.requests.length;
  let stableSince = Date.now();
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (server.requests.length !== lastCount) {
      lastCount = server.requests.length;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= quietMs) {
      return;
    }
  }
  assert.fail('the test server did not become quiet');
}

async function makeControlled(t, {
  url = baseURL,
  prefix = APP_PREFIX,
  revision = CURRENT_SHELL_REVISION,
  contextOptions = {},
} = {}) {
  const context = await newContext(t, contextOptions);
  const first = await openAppPage(context, url);
  const shellURLs = urlsFor(prefix);
  const name = cacheName(prefix, revision);
  await waitForCompleteShell(first.page, name, shellURLs);
  await waitForActivatedShell(first.page, new URL(prefix, origin).href);
  await first.page.close();
  const controlled = await openAppPage(context, url);
  await waitForController(controlled.page, new URL(prefix, origin).href);
  await waitForNetworkQuiet();
  return { ...controlled, context, shellURLs, name };
}

test('relative manifest, worker scope and complete caches work for two app paths on one origin', async (t) => {
  const context = await newContext(t);
  const first = await openAppPage(context, baseURL);
  await waitForCompleteShell(first.page, cacheName(APP_PREFIX), urlsFor(APP_PREFIX));
  await waitForActivatedShell(first.page, new URL(APP_PREFIX, origin).href);

  const second = await openAppPage(context, new URL(OTHER_PREFIX, origin).href);
  await waitForCompleteShell(second.page, cacheName(OTHER_PREFIX), urlsFor(OTHER_PREFIX));
  await waitForActivatedShell(second.page, new URL(OTHER_PREFIX, origin).href);

  const registrations = await registrationsFor(first.page);
  assert.deepEqual(
    registrations.map(({ scope }) => scope).sort(),
    [new URL(APP_PREFIX, origin).href, new URL(OTHER_PREFIX, origin).href].sort(),
  );
  assert.ok(registrations.every(({ active }) => active));

  const names = await first.page.evaluate(() => caches.keys());
  assert.deepEqual(
    [...names].sort(),
    [cacheName(APP_PREFIX), cacheName(OTHER_PREFIX)].sort(),
  );
  for (const name of names) {
    const requests = await first.page.evaluate(async (cache) => (
      (await (await caches.open(cache)).keys()).map((request) => request.url)
    ), name);
    assert.ok(requests.every((url) => !url.endsWith('/sw.js')), 'worker is not precached');
    assert.ok(requests.every((url) => !url.includes('?')), 'no query in a cache key');
  }

  const manifestResponse = await context.request.get(new URL('manifest.webmanifest', baseURL).href);
  assert.equal(manifestResponse.status(), 200);
  assert.match(manifestResponse.headers()['content-type'], /^application\/manifest\+json/);
  const manifest = await manifestResponse.json();
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  const iconResponse = await context.request.get(new URL('icons/icon-512.png', baseURL).href);
  assert.equal(iconResponse.status(), 200);
  assert.equal(iconResponse.headers()['content-type'], 'image/png');

  for (const request of server.requests) {
    assert.equal(request.method, 'GET');
    assert.equal(request.search, '');
    assert.ok(request.pathname.startsWith(APP_PREFIX) || request.pathname.startsWith(OTHER_PREFIX));
  }
  assert.ok(server.requests.some((request) => request.pathname === `${APP_PREFIX}sw.js`));
  assert.ok(server.requests.some((request) => request.pathname === `${OTHER_PREFIX}sw.js`));

  await first.page.close();
  await second.page.close();
  await context.setOffline(true);
  const offline = await openAppPage(context, new URL(OTHER_PREFIX, origin).href);
  await readCurrentPassword(offline.page, 'en');
  assert.deepEqual(offline.pageErrors, []);
  await context.setOffline(false);
});

test('offline reopening, all languages, generation and clipboard leave the prepared shell untouched', async (t) => {
  const context = await newContext(t, {
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const first = await openAppPage(context, baseURL);
  await waitForCompleteShell(first.page, cacheName(APP_PREFIX), urlsFor(APP_PREFIX));
  await waitForActivatedShell(first.page, new URL(APP_PREFIX, origin).href);
  await first.page.close();

  const serverRequestsBefore = server.requests.length;
  await context.setOffline(true);
  const offline = await openAppPage(context, baseURL);
  const generated = [await readCurrentPassword(offline.page, 'en')];
  const before = await cacheSnapshot(offline.page);
  server.requests.length = 0;

  await offline.page.locator('#generate').click();
  generated.push(await readCurrentPassword(offline.page, 'en'));

  for (const language of ['it', 'fr', 'de', 'es', 'en']) {
    await offline.page.locator('#language').selectOption(language);
    await offline.page.waitForFunction((code) => document.documentElement.lang === code, language);
    generated.push(await readCurrentPassword(offline.page, language));
  }

  await offline.page.locator('#copy').click();
  await offline.page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await offline.page.locator('#status').textContent(), text('en', 'copySuccess'));
  const copied = await offline.page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, generated.at(-1));
  assert.equal(await offline.page.locator('#password').textContent(), copied);

  await context.clearPermissions();
  await offline.page.locator('#copy').click();
  await offline.page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'error');
  assert.equal(await offline.page.locator('#status').textContent(), text('en', 'copyDenied'));
  assert.equal(await offline.page.locator('#password').textContent(), copied);

  await offline.page.locator('#mode-random').check();
  generated.push(await readRandomPassword(offline.page, 'en', 20, true));
  await offline.page.locator('#random-length').fill('128');
  await offline.page.locator('#random-length').press('Enter');
  generated.push(await readRandomPassword(offline.page, 'en', 128, true));
  await offline.page.locator('#include-symbols').uncheck();
  generated.push(await readRandomPassword(offline.page, 'en', 128, false));
  await offline.page.locator('#language').selectOption('fr');
  await offline.page.waitForFunction(() => document.documentElement.lang === 'fr');
  generated.push(await readRandomPassword(offline.page, 'fr', 128, false));
  await offline.page.locator('#mode-words').check();
  generated.push(await readCurrentPassword(offline.page, 'fr'));
  assert.equal(await offline.page.locator('#status').textContent(), '');

  assert.deepEqual(server.requests, [], 'no network request was made while offline');
  assert.equal(server.requests.length, 0);
  assert.ok(serverRequestsBefore > 0);
  assert.deepEqual(await cacheSnapshot(offline.page), before, 'cache is invariant during app actions');
  for (const password of generated) {
    assert.deepEqual(await cacheContains(offline.page, password), [], 'no generated password in cache');
  }
  assert.deepEqual(offline.pageErrors, []);
  assert.equal(
    offline.consoleMessages.some(({ text: message }) => generated.some((password) => message.includes(password))),
    false,
  );

  await offline.page.goto(new URL('index.html', baseURL).href, { waitUntil: 'load' });
  await waitForAppReady(offline.page);
  await readCurrentPassword(offline.page, 'en');
  assert.deepEqual(await cacheSnapshot(offline.page), before);
  await context.setOffline(false);
});

test('online actions make no requests and do not alter a complete shell once installation has settled', async (t) => {
  const {
    page, context, name, shellURLs, pageErrors,
  } = await makeControlled(t, {
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  await waitForCompleteShell(page, name, shellURLs);
  const before = await cacheSnapshot(page);
  const passwords = [await readCurrentPassword(page, 'en')];
  server.requests.length = 0;

  await page.locator('#generate').click();
  passwords.push(await readCurrentPassword(page, 'en'));
  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  passwords.push(await readCurrentPassword(page, 'it'));
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.locator('#status').textContent(), text('it', 'copySuccess'));

  await page.locator('#mode-random').check();
  passwords.push(await readRandomPassword(page, 'it', 20, true));
  await page.locator('#random-length').fill('8');
  await page.locator('#random-length').press('Enter');
  passwords.push(await readRandomPassword(page, 'it', 8, true));
  await page.locator('#include-symbols').uncheck();
  passwords.push(await readRandomPassword(page, 'it', 8, false));
  await page.locator('#language').selectOption('de');
  await page.waitForFunction(() => document.documentElement.lang === 'de');
  passwords.push(await readRandomPassword(page, 'de', 8, false));
  await page.locator('#mode-words').check();
  passwords.push(await readCurrentPassword(page, 'de'));

  assert.deepEqual(server.requests, []);
  assert.deepEqual(await cacheSnapshot(page), before);
  for (const password of passwords) {
    assert.deepEqual(await cacheContains(page, password), []);
  }
  assert.deepEqual(pageErrors, []);
  await context.setOffline(false);
});

test('an incomplete new shell never activates, preserves the old version and can be retried', async (t) => {
  const revisionA = '2099-01-01.1';
  const revisionB = '2099-01-02.1';
  const directoryA = await makeVariant(t, { revision: revisionA, marker: 'A' });
  const directoryB = await makeVariant(t, { revision: revisionB, marker: 'B' });
  server.setRoot(directoryA);

  const context = await newContext(t);
  const initial = await openAppPage(context, baseURL);
  await waitForCompleteShell(initial.page, cacheName(APP_PREFIX, revisionA), urlsFor(APP_PREFIX));
  await waitForActivatedShell(initial.page, new URL(APP_PREFIX, origin).href);
  await initial.page.close();

  const old = await openAppPage(context, baseURL);
  await waitForController(old.page, new URL(APP_PREFIX, origin).href);
  assert.equal(await old.page.locator('meta[name="x-yapg-test-revision"]').getAttribute('content'), 'A');
  await old.page.evaluate(() => {
    window.__updateSentinel = 'still-old-page';
    window.__controllerChanges = 0;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.__controllerChanges += 1;
    });
  });

  server.setRoot(directoryB);
  server.requests.length = 0;
  await old.page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    await registration.update();
  }, new URL(APP_PREFIX, origin).href);
  await waitForCompleteShell(old.page, cacheName(APP_PREFIX, revisionB), urlsFor(APP_PREFIX));
  await waitForWaitingShell(old.page, new URL(APP_PREFIX, origin).href);

  assert.equal(await old.page.evaluate(() => window.__updateSentinel), 'still-old-page');
  assert.equal(await old.page.evaluate(() => window.__controllerChanges), 0);
  assert.equal(await old.page.locator('meta[name="x-yapg-test-revision"]').getAttribute('content'), 'A');
  assert.equal(old.page.url(), baseURL);
  assert.deepEqual(
    await old.page.evaluate(() => caches.keys()).then((values) => values.sort()),
    [cacheName(APP_PREFIX, revisionA), cacheName(APP_PREFIX, revisionB)].sort(),
  );
  assert.deepEqual(old.navigations, [baseURL]);

  // A new registration's cache is not used by the page controlled by A.
  await old.page.close();
  server.setRoot(directoryB);
  const probe = await context.newPage();
  await probe.goto(`${origin}/__scope-probe`, { waitUntil: 'load' });
  await waitForActivationToSettle(probe, new URL(APP_PREFIX, origin).href);
  await probe.close();

  server.requests.length = 0;
  const updated = await openAppPage(context, baseURL);
  assert.equal(await updated.page.locator('meta[name="x-yapg-test-revision"]').getAttribute('content'), 'B');
  await waitForController(updated.page, new URL(APP_PREFIX, origin).href);
  const afterUpdate = await cacheSnapshot(updated.page);
  assert.ok(afterUpdate.names.includes(cacheName(APP_PREFIX, revisionB)));
  assert.equal(afterUpdate.names.includes(cacheName(APP_PREFIX, revisionA)), false);
  await readCurrentPassword(updated.page, 'en');
  assert.deepEqual(updated.pageErrors, []);
  await context.setOffline(false);
});

test('a failed preparation leaves the active version and its cache intact, then a complete retry can activate', async (t) => {
  const revisionA = '2099-02-01.1';
  const revisionB = '2099-02-02.1';
  const directoryA = await makeVariant(t, { revision: revisionA, marker: 'A' });
  const failedDirectory = await makeVariant(t, {
    revision: revisionB,
    marker: 'B-failed',
    omit: ['js/i18n.js'],
  });
  const directoryB = await makeVariant(t, { revision: revisionB, marker: 'B' });
  server.setRoot(directoryA);

  const context = await newContext(t);
  const initial = await openAppPage(context, baseURL);
  await waitForCompleteShell(initial.page, cacheName(APP_PREFIX, revisionA), urlsFor(APP_PREFIX));
  await waitForActivatedShell(initial.page, new URL(APP_PREFIX, origin).href);
  await initial.page.close();

  const old = await openAppPage(context, baseURL);
  await waitForController(old.page, new URL(APP_PREFIX, origin).href);
  const oldCache = await cacheSnapshot(old.page);
  await old.page.evaluate(() => {
    window.__sentinel = 'old-remains';
  });

  server.setRoot(failedDirectory);
  server.requests.length = 0;
  await old.page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    await registration.update();
  }, new URL(APP_PREFIX, origin).href);
  await waitForServerPath(`${APP_PREFIX}js/i18n.js`);
  await waitForActivationToSettle(old.page, new URL(APP_PREFIX, origin).href);

  assert.equal(await old.page.evaluate(() => window.__sentinel), 'old-remains');
  assert.equal(await old.page.locator('meta[name="x-yapg-test-revision"]').getAttribute('content'), 'A');
  assert.equal(await old.page.evaluate((name) => caches.has(name), cacheName(APP_PREFIX, revisionB)), false);
  assert.deepEqual(await cacheSnapshot(old.page), oldCache);
  await readCurrentPassword(old.page, 'en');

  server.setRoot(directoryB);
  await old.page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    await registration.update();
  }, new URL(APP_PREFIX, origin).href);
  await waitForCompleteShell(old.page, cacheName(APP_PREFIX, revisionB), urlsFor(APP_PREFIX));
  await waitForWaitingShell(old.page, new URL(APP_PREFIX, origin).href);
  await old.page.close();

  const probe = await context.newPage();
  await probe.goto(`${origin}/__scope-probe`, { waitUntil: 'load' });
  await waitForActivationToSettle(probe, new URL(APP_PREFIX, origin).href);
  await probe.close();

  server.requests.length = 0;
  const updated = await openAppPage(context, baseURL);
  assert.equal(await updated.page.locator('meta[name="x-yapg-test-revision"]').getAttribute('content'), 'B');
  await waitForController(updated.page, new URL(APP_PREFIX, origin).href);
  const after = await cacheSnapshot(updated.page);
  assert.equal(after.names.includes(cacheName(APP_PREFIX, revisionA)), false);
  assert.deepEqual(updated.pageErrors, []);
});

test('activation removes only obsolete caches from this yapg scope', async (t) => {
  const revisionA = '2099-03-01.1';
  const revisionB = '2099-03-02.1';
  const directoryA = await makeVariant(t, { revision: revisionA, marker: 'A' });
  const directoryB = await makeVariant(t, { revision: revisionB, marker: 'B' });
  server.setRoot(directoryA);

  const context = await newContext(t);
  const initial = await openAppPage(context, baseURL);
  await waitForCompleteShell(initial.page, cacheName(APP_PREFIX, revisionA), urlsFor(APP_PREFIX));
  await waitForActivatedShell(initial.page, new URL(APP_PREFIX, origin).href);
  await initial.page.close();
  const old = await openAppPage(context, baseURL);
  await waitForController(old.page, new URL(APP_PREFIX, origin).href);

  const foreign = 'another-project-shell';
  const otherYapgScope = cacheName(OTHER_PREFIX, '2099-03-01.1');
  await old.page.evaluate(async ({ foreignName, otherScopeName }) => {
    for (const name of [foreignName, otherScopeName]) {
      const cache = await caches.open(name);
      await cache.put(`${location.origin}/synthetic-${encodeURIComponent(name)}`, new Response(name));
    }
  }, { foreignName: foreign, otherScopeName: otherYapgScope });

  server.setRoot(directoryB);
  await old.page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    await registration.update();
  }, new URL(APP_PREFIX, origin).href);
  await waitForCompleteShell(old.page, cacheName(APP_PREFIX, revisionB), urlsFor(APP_PREFIX));
  await old.page.close();
  const probe = await context.newPage();
  await probe.goto(`${origin}/__scope-probe`, { waitUntil: 'load' });
  await waitForActivationToSettle(probe, new URL(APP_PREFIX, origin).href);
  await probe.close();

  const names = await (await openAppPage(context, baseURL)).page.evaluate(() => caches.keys());
  assert.deepEqual(
    [...names].sort(),
    [cacheName(APP_PREFIX, revisionB), foreign, otherYapgScope].sort(),
  );
  assert.equal(names.includes(cacheName(APP_PREFIX, revisionA)), false);
});

test('an unlisted path, a query and another origin are left to the browser and never cached', async (t) => {
  const {
    page, context, name, shellURLs, pageErrors,
  } = await makeControlled(t, {
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  await waitForCompleteShell(page, name, shellURLs);
  const before = await cacheSnapshot(page);

  server.requests.length = 0;
  const unlistedURL = new URL('not-listed.txt', baseURL).href;
  const unlisted = await context.newPage();
  const notFound = await unlisted.goto(unlistedURL, { waitUntil: 'load' });
  assert.equal(notFound.status(), 404);
  assert.ok(server.requests.some((request) => request.pathname === `${APP_PREFIX}not-listed.txt`));
  assert.deepEqual(await cacheSnapshot(page), before);
  await unlisted.close();

  server.requests.length = 0;
  const queryURL = `${baseURL}?probe=1`;
  const queried = await openAppPage(context, queryURL);
  await readCurrentPassword(queried.page, 'en');
  assert.ok(server.requests.some((request) => request.search === '?probe=1'));
  assert.deepEqual(await cacheSnapshot(page), before, 'a query is not a shell cache key');
  await queried.page.close();

  otherServer.requests.length = 0;
  const external = await context.newPage();
  await external.goto(otherBaseURL, { waitUntil: 'load' });
  await waitForAppReady(external);
  assert.ok(otherServer.requests.length > 0, 'the other origin handled its own request');
  assert.deepEqual(await cacheSnapshot(page), before, 'cross-origin traffic did not alter the shell');
  await external.close();

  await context.setOffline(true);
  const offlineQuery = await context.newPage();
  await assert.rejects(offlineQuery.goto(queryURL, { waitUntil: 'load', timeout: 10000 }));
  await assert.rejects(offlineQuery.goto(unlistedURL, { waitUntil: 'load', timeout: 10000 }));
  assert.deepEqual(await cacheSnapshot(page), before);
  await offlineQuery.close();
  await context.setOffline(false);
  assert.deepEqual(pageErrors, []);
});

test('a removed cache is not recreated, gives no fake offline shell, and does not block online use', async (t) => {
  const {
    page, context, name, pageErrors,
  } = await makeControlled(t, {
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  assert.equal(await page.evaluate((cacheNameToRemove) => caches.delete(cacheNameToRemove), name), true);
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);

  await context.setOffline(true);
  const offline = await context.newPage();
  await assert.rejects(offline.goto(baseURL, { waitUntil: 'load', timeout: 10000 }));
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  await offline.close();

  await context.setOffline(false);
  server.requests.length = 0;
  const online = await openAppPage(context, baseURL);
  const generated = [await readCurrentPassword(online.page, 'en')];
  assert.deepEqual(await online.page.evaluate(() => caches.keys()), []);
  await waitForNetworkQuiet();
  server.requests.length = 0;
  await online.page.locator('#generate').click();
  generated.push(await readCurrentPassword(online.page, 'en'));
  await online.page.locator('#language').selectOption('es');
  await online.page.waitForFunction(() => document.documentElement.lang === 'es');
  generated.push(await readCurrentPassword(online.page, 'es'));
  await online.page.locator('#copy').click();
  await online.page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await online.page.locator('#status').textContent(), text('es', 'copySuccess'));
  assert.equal(await online.page.evaluate(() => navigator.clipboard.readText()), generated.at(-1));
  assert.deepEqual(server.requests, [], 'fallback does not start application requests');
  assert.deepEqual(await online.page.evaluate(() => caches.keys()), [], 'fallback does not repopulate');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(online.pageErrors, []);
});

test('the ordinary online app remains complete when PWA registration is absent, refused or blocked', async (t) => {
  const scenarios = [
    {
      name: 'serviceWorker API unavailable',
      install: () => {
        Object.defineProperty(navigator, 'serviceWorker', {
          configurable: true,
          get() {
            return undefined;
          },
        });
      },
    },
    {
      name: 'registration rejects',
      install: () => {
        Object.defineProperty(ServiceWorkerContainer.prototype, 'register', {
          configurable: true,
          value() {
            return Promise.reject(new DOMException('registration refused for the test', 'SecurityError'));
          },
        });
      },
    },
    {
      name: 'insecure context',
      install: () => {
        Object.defineProperty(window, 'isSecureContext', {
          configurable: true,
          get() {
            return false;
          },
        });
      },
    },
    {
      name: 'browser blocks service workers',
      contextOptions: { serviceWorkers: 'block' },
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async (t) => {
      const context = await newContext(t, {
        permissions: ['clipboard-read', 'clipboard-write'],
        ...(scenario.contextOptions ?? {}),
      });
      if (scenario.install !== undefined) {
        await context.addInitScript(scenario.install);
      }
      const opened = await openAppPage(context, baseURL);
      const { page } = opened;
      assert.equal(await page.locator('#status').textContent(), '');
      assert.equal(await page.getByRole('button').count(), 2);

      const passwords = [await readCurrentPassword(page, 'en')];
      await page.locator('#generate').click();
      passwords.push(await readCurrentPassword(page, 'en'));
      await page.locator('#language').selectOption('fr');
      await page.waitForFunction(() => document.documentElement.lang === 'fr');
      passwords.push(await readCurrentPassword(page, 'fr'));
      await page.locator('#copy').click();
      await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
      assert.equal(await page.locator('#status').textContent(), text('fr', 'copySuccess'));
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), passwords.at(-1));

      const pwaState = await page.evaluate(async () => ({
        registrations: navigator.serviceWorker
          ? (await navigator.serviceWorker.getRegistrations()).length
          : 0,
        caches: await caches.keys(),
      }));
      assert.deepEqual(pwaState, { registrations: 0, caches: [] });
      assert.equal(
        server.requests.some((request) => request.pathname === `${APP_PREFIX}sw.js`),
        false,
      );
      assert.deepEqual(opened.pageErrors, []);
      assert.equal(
        opened.consoleMessages.some(({ text: message }) => (
          passwords.some((password) => message.includes(password))
        )),
        false,
      );
    });
  }
});
