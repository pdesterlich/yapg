import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import { formatCharacterCount, LANGUAGES, text } from '../../js/i18n.js';
import { startStaticServer } from './server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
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
const STRUCTURE = /^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$/;
const BLOCK = /^([A-Z])([a-z]{4,})([0-9])$/;

let browser;
let baseURL;
let origin;
let closeServer;

before(async () => {
  const server = await startStaticServer(ROOT, '/yapg/');
  baseURL = server.baseURL;
  origin = server.origin;
  closeServer = server.close;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await closeServer?.();
});

// Init scripts are serialized into the browser, so they must be self-contained.

function installCryptoProbe() {
  window.__cryptoCalls = 0;
  window.__failRandom = false;
  const original = Crypto.prototype.getRandomValues;
  Object.defineProperty(Crypto.prototype, 'getRandomValues', {
    configurable: true,
    writable: true,
    value: function patched(array) {
      window.__cryptoCalls += 1;
      if (window.__failRandom) {
        throw new Error('controlled random-source failure');
      }
      return original.call(this, array);
    },
  });
}

function removeWebCrypto() {
  Object.defineProperty(Crypto.prototype, 'getRandomValues', {
    configurable: true,
    writable: true,
    value: undefined,
  });
}

function installClipboardMock() {
  const state = {
    mode: 'resolve',
    writes: [],
    reads: 0,
    pending: [],
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText(value) {
        state.writes.push(value);
        if (state.mode === 'deny') {
          return Promise.reject(new DOMException('denied for the test', 'NotAllowedError'));
        }
        if (state.mode === 'throw') {
          throw new DOMException('threw for the test', 'NotAllowedError');
        }
        if (state.mode === 'defer') {
          return new Promise((resolve, reject) => {
            state.pending.push({ resolve, reject });
          });
        }
        return Promise.resolve();
      },
      readText() {
        state.reads += 1;
        return Promise.resolve('');
      },
    },
  });
  window.__clipboardMock = state;
}

function removeClipboard() {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: undefined,
  });
}

function installLanguagePreferences(argumentsObject) {
  Object.defineProperty(navigator, 'languages', {
    configurable: true,
    get: () => argumentsObject.languages,
  });
  Object.defineProperty(navigator, 'language', {
    configurable: true,
    get: () => argumentsObject.language,
  });
}

async function waitForAppReady(page) {
  await page.locator('#app').waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const app = document.querySelector('#app');
    const password = document.querySelector('#password');
    const status = document.querySelector('#status');
    return app !== null && !app.hidden && (
      (password !== null && password.textContent.length > 0) ||
      (status !== null && status.textContent.length > 0)
    );
  });
}

async function openApp(testContext, options = {}) {
  const {
    contextOptions = {},
    initScripts = [],
    routes = [],
  } = options;
  const context = await browser.newContext({
    baseURL,
    locale: 'en-US',
    ...contextOptions,
  });
  testContext.after(async () => {
    await context.close();
  });
  for (const script of initScripts) {
    if (typeof script === 'function') {
      await context.addInitScript(script);
    } else {
      await context.addInitScript(script.fn, script.arg);
    }
  }
  for (const [glob, handler] of routes) {
    await context.route(glob, handler);
  }
  const page = await context.newPage();
  const pageErrors = [];
  const consoleMessages = [];
  const requests = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await waitForAppReady(page);
  return { context, page, pageErrors, consoleMessages, requests };
}

function parseGeneratedPassword(password, language) {
  assert.equal(typeof password, 'string');
  assert.ok(password.length >= 34, `${language}: minimum length`);
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, `${language}: allowed characters only`);
  const whole = STRUCTURE.exec(password);
  assert.ok(whole !== null && whole[0] === password, `${language}: whole-string structure`);
  const blocks = password.split('-');
  assert.equal(blocks.length, 5, `${language}: five blocks`);
  assert.equal((password.match(/-/g) ?? []).length, 4, `${language}: four hyphens`);

  const words = [];
  const digits = [];
  for (const block of blocks) {
    const parts = BLOCK.exec(block);
    assert.ok(parts !== null && parts[0] === block, `${language}: block shape`);
    words.push(parts[1].toLowerCase() + parts[2]);
    digits.push(parts[3]);
    assert.ok(WORD_SETS[language].has(parts[1].toLowerCase() + parts[2]), `${language}: dictionary membership`);
  }
  assert.equal(new Set(words).size, 5, `${language}: five distinct words`);
  assert.equal(new Set(digits).size, 5, `${language}: five distinct digits`);
  return { length: password.length, words, digits };
}

async function readCurrentPassword(page, language) {
  const password = await page.locator('#password').textContent();
  const parsed = parseGeneratedPassword(password, language);
  assert.equal(
    await page.locator('#character-count').textContent(),
    formatCharacterCount(language, parsed.length),
    `${language}: displayed count`,
  );
  return { password, ...parsed };
}

async function waitForPwaShell(page) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const ready = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.active?.state !== 'activated') {
        return false;
      }
      const names = await caches.keys();
      if (names.length !== 1) {
        return false;
      }
      const cache = await caches.open(names[0]);
      return (await cache.keys()).length === 19;
    });
    if (ready) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail('the PWA shell was not ready');
}

async function localizedChrome(page, language) {
  assert.equal(await page.evaluate(() => document.documentElement.lang), language);
  assert.equal(await page.title(), text(language, 'pageTitle'));
  assert.equal(
    await page.locator('meta[name="description"]').getAttribute('content'),
    text(language, 'metaDescription'),
  );
  assert.equal(await page.locator('h1').textContent(), text(language, 'heading'));
  const rendered = await page.locator('[data-i18n]').evaluateAll((elements) => (
    elements.map((element) => ({ key: element.dataset.i18n, content: element.textContent }))
  ));
  for (const entry of rendered) {
    assert.equal(entry.content, text(language, entry.key), `${language}: ${entry.key}`);
  }
  assert.equal(await page.getByRole('combobox', { name: text(language, 'languageLabel') }).count(), 1);
  assert.equal(await page.getByRole('button', { name: text(language, 'generate'), exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: text(language, 'copy'), exact: true }).count(), 1);
  assert.equal(await page.getByRole('textbox', { name: text(language, 'passwordLabel'), exact: true }).count(), 1);
  assert.equal(await page.locator('#language').inputValue(), language);
}

async function selectedOptionLabels(page) {
  return page.locator('#language option').allTextContents();
}

test('each supported browser locale gets a complete matching interface and a valid first password', async (t) => {
  const regionalLocales = {
    it: 'it-CH',
    en: 'en-GB',
    fr: 'fr-CA',
    de: 'de-AT',
    es: 'es-MX',
  };

  for (const language of LANGUAGES) {
    const { page, pageErrors } = await openApp(t, {
      contextOptions: { locale: regionalLocales[language.code] },
    });

    await localizedChrome(page, language.code);
    const generated = await readCurrentPassword(page, language.code);
    assert.ok(generated.length >= 34);
    assert.equal(await page.locator('#status').textContent(), '');
    assert.equal(await page.locator('#password-panel').isVisible(), true);
    assert.equal(await page.locator('#generate').isEnabled(), true);
    assert.equal(await page.locator('#copy').isEnabled(), true);
    assert.deepEqual(await selectedOptionLabels(page), LANGUAGES.map(({ name }) => name));
    assert.equal(await page.locator('#app .brand-name').textContent(), 'yapg');
    assert.equal(await page.locator('#app .brand-tagline').textContent(), 'Yet Another Password Generator');
    assert.equal(
      await page.locator('#password').evaluate((element) => (
        element.closest('[aria-live], [role="status"], [role="alert"]') === null
      )),
      true,
    );
    assert.equal(await page.locator('#password').getAttribute('aria-readonly'), 'true');
    assert.equal(await page.locator('#password').getAttribute('tabindex'), '0');
    assert.equal(await page.locator('#status').getAttribute('role'), 'status');
    assert.equal(await page.locator('#status').getAttribute('aria-live'), 'polite');
    assert.equal(pageErrors.length, 0);
  }
});

test('browser language preferences are followed in order, with navigator.language and English fallbacks', async (t) => {
  const cases = [
    { languages: ['pt-BR', 'fr-CA', 'de-DE'], language: 'es-ES', expected: 'fr' },
    { languages: ['pt-BR', 'ja-JP'], language: 'it-IT', expected: 'it' },
    { languages: [], language: 'es-MX', expected: 'es' },
    { languages: ['de-AT', 'it-IT'], language: 'en-US', expected: 'de' },
    { languages: ['pt-BR', 'ja-JP'], language: 'pt-BR', expected: 'en' },
  ];

  for (const scenario of cases) {
    const { page, pageErrors } = await openApp(t, {
      initScripts: [{
        fn: installLanguagePreferences,
        arg: { languages: scenario.languages, language: scenario.language },
      }],
    });
    await localizedChrome(page, scenario.expected);
    await readCurrentPassword(page, scenario.expected);
    assert.equal(pageErrors.length, 0);
  }
});

test('a language change localizes all content, regenerates, and does not copy or fetch again', async (t) => {
  const { page, requests, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe, installClipboardMock],
  });
  const before = await readCurrentPassword(page, 'en');
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  const callsBefore = await page.evaluate(() => window.__cryptoCalls);
  requests.length = 0;

  await page.locator('#language').selectOption('fr');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  const after = await readCurrentPassword(page, 'fr');
  await localizedChrome(page, 'fr');

  assert.ok(after.length >= 34);
  assert.equal(await page.evaluate(() => window.__cryptoCalls) > callsBefore, true);
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#password-panel').isVisible(), true);
  assert.equal(await page.locator('#copy').isEnabled(), true);
  assert.equal(await page.locator('#generate').isEnabled(), true);
  assert.deepEqual(await page.evaluate(() => window.__clipboardMock.writes), [before.password]);
  await page.waitForTimeout(100);
  assert.deepEqual(requests, []);
  assert.equal(pageErrors.length, 0);

  // A change event that still carries the already active language is not an
  // effective change: no new draw is allowed in that case.
  const callsAtSameLanguage = await page.evaluate(() => window.__cryptoCalls);
  await page.locator('#language').evaluate((element) => {
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => window.__cryptoCalls), callsAtSameLanguage);
  assert.equal(await page.locator('#password').textContent(), after.password);
});

test('Generate replaces the password and count, clears copy status, and never copies automatically', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe, installClipboardMock],
  });
  const first = await readCurrentPassword(page, 'en');
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.evaluate(() => window.__clipboardMock.writes.length), 1);
  const callsBefore = await page.evaluate(() => window.__cryptoCalls);

  await page.locator('#generate').click();
  assert.equal(await page.evaluate(() => window.__cryptoCalls) > callsBefore, true);
  const second = await readCurrentPassword(page, 'en');
  assert.ok(second.length >= 34);
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  assert.deepEqual(await page.evaluate(() => window.__clipboardMock.writes), [first.password]);
  assert.equal(await page.locator('#copy').isEnabled(), true);
  assert.equal(await page.evaluate(() => window.__clipboardMock.reads), 0);
  assert.equal(pageErrors.length, 0);

  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  const third = await readCurrentPassword(page, 'en');
  assert.deepEqual(
    await page.evaluate(() => window.__clipboardMock.writes),
    [first.password, third.password],
  );
});

test('successful copy writes the exact current password once and a temporary confirmation expires', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installClipboardMock],
  });
  const current = await readCurrentPassword(page, 'en');

  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.locator('#status').textContent(), text('en', 'copySuccess'));
  assert.deepEqual(await page.evaluate(() => window.__clipboardMock.writes), [current.password]);
  assert.equal(await page.evaluate(() => window.__clipboardMock.reads), 0);
  assert.equal(await page.locator('#password').textContent(), current.password);

  await page.waitForFunction(
    () => document.querySelector('#status').textContent === '',
    null,
    { timeout: 6000 },
  );
  assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  assert.equal(pageErrors.length, 0);
});

test('copy uses the real Clipboard API and writes exactly the displayed string', async (t) => {
  const { page } = await openApp(t, {
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  const current = await readCurrentPassword(page, 'en');
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');

  // This read is performed by the test, not by the application.
  const clipboardContent = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(clipboardContent, current.password);
  assert.equal(await page.locator('#status').textContent(), text('en', 'copySuccess'));
});

test('copy reports success only after writeText resolves, and a newer attempt supersedes older outcomes', async (t) => {
  const { page } = await openApp(t, {
    initScripts: [installClipboardMock],
  });
  const current = await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__clipboardMock.mode = 'defer';
  });

  await page.locator('#copy').click();
  await page.waitForFunction(() => window.__clipboardMock.pending.length === 1);
  assert.equal(await page.locator('#status').textContent(), '');
  assert.deepEqual(await page.evaluate(() => window.__clipboardMock.writes), [current.password]);

  await page.evaluate(() => {
    window.__clipboardMock.pending[0].resolve();
  });
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.locator('#status').textContent(), text('en', 'copySuccess'));

  // Start two overlapping attempts. The newest success must not be replaced
  // by the rejection of the older one.
  await page.locator('#copy').click();
  await page.locator('#copy').click();
  await page.waitForFunction(() => window.__clipboardMock.pending.length >= 3);
  await page.evaluate(() => {
    window.__clipboardMock.pending[2].resolve();
  });
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  await page.evaluate(() => {
    window.__clipboardMock.pending[1].reject(new Error('older attempt rejected'));
  });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#status').textContent(), text('en', 'copySuccess'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'), 'success');
});

test('missing clipboard and denied or throwing writes never show a false success', async (t) => {
  const missing = await openApp(t, { initScripts: [removeClipboard] });
  const passwordBefore = await readCurrentPassword(missing.page, 'en');
  await missing.page.locator('#copy').click();
  await missing.page.waitForFunction(() => document.querySelector('#status').textContent !== '');
  assert.equal(await missing.page.locator('#status').textContent(), text('en', 'copyUnavailable'));
  assert.equal(await missing.page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await missing.page.locator('#password').textContent(), passwordBefore.password);
  assert.equal(await missing.page.locator('#copy').isEnabled(), true);
  assert.equal(await missing.page.locator('#password-panel').isVisible(), true);
  assert.equal(
    await missing.page.locator('#password').evaluate((element) => getComputedStyle(element).userSelect),
    'text',
  );

  const mocked = await openApp(t, { initScripts: [installClipboardMock] });
  const before = await readCurrentPassword(mocked.page, 'en');
  await mocked.page.evaluate(() => {
    window.__clipboardMock.mode = 'deny';
  });
  await mocked.page.locator('#copy').click();
  await mocked.page.waitForFunction(() => document.querySelector('#status').textContent !== '');
  assert.equal(await mocked.page.locator('#status').textContent(), text('en', 'copyDenied'));
  assert.equal(await mocked.page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await mocked.page.locator('#password').textContent(), before.password);
  assert.equal(await mocked.page.evaluate(() => window.__clipboardMock.reads), 0);

  await mocked.page.evaluate(() => {
    window.__clipboardMock.mode = 'throw';
  });
  await mocked.page.locator('#copy').click();
  await mocked.page.waitForTimeout(50);
  assert.equal(await mocked.page.locator('#status').textContent(), text('en', 'copyDenied'));
  assert.equal(await mocked.page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await mocked.page.locator('#password').textContent(), before.password);
  assert.equal(await mocked.page.evaluate(() => window.__clipboardMock.writes.length), 2);
  assert.equal(await mocked.page.locator('#copy').isEnabled(), true);
});

test('pending copy outcomes are discarded after regeneration, even if they resolve later', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installClipboardMock],
  });
  const first = await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__clipboardMock.mode = 'defer';
  });

  await page.locator('#copy').click();
  await page.waitForFunction(() => window.__clipboardMock.pending.length === 1);
  await page.locator('#generate').click();
  const regenerated = await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__clipboardMock.pending[0].resolve();
  });
  await page.waitForTimeout(120);

  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  assert.equal(await page.locator('#password').textContent(), regenerated.password);
  assert.equal(await page.locator('#copy').isEnabled(), true);
  assert.notEqual(first.password, undefined);

  // The stale rejection of a copy started before another regeneration must
  // not become an error for the newly displayed password either.
  await page.locator('#copy').click();
  await page.waitForFunction(() => window.__clipboardMock.pending.length === 2);
  await page.locator('#generate').click();
  const secondRegenerated = await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__clipboardMock.pending[1].reject(new Error('stale rejection'));
  });
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  assert.equal(await page.locator('#password').textContent(), secondRegenerated.password);
  assert.equal(pageErrors.length, 0);
});

test('a pending copy outcome is discarded after an effective language change', async (t) => {
  const { page } = await openApp(t, {
    initScripts: [installClipboardMock],
  });
  await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__clipboardMock.mode = 'defer';
  });

  await page.locator('#copy').click();
  await page.waitForFunction(() => window.__clipboardMock.pending.length === 1);
  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  await readCurrentPassword(page, 'it');
  await page.evaluate(() => {
    window.__clipboardMock.pending[0].resolve();
  });
  await page.waitForTimeout(120);

  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  assert.equal(await page.locator('#password-panel').isVisible(), true);
});

test('missing Web Crypto blocks generation, stays localized, and leaves the language selector usable', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    contextOptions: { locale: 'it-IT' },
    initScripts: [removeWebCrypto],
  });

  assert.equal(await page.locator('#status').textContent(), text('it', 'cryptoUnavailable'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await page.locator('#password-panel').isHidden(), true);
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.locator('#language').isEnabled(), true);
  assert.equal(await page.locator('#language').inputValue(), 'it');
  assert.equal(await page.getByRole('textbox').count(), 0);
  assert.equal(pageErrors.length, 0);

  await page.locator('#language').selectOption('fr');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  assert.equal(await page.locator('#status').textContent(), text('fr', 'cryptoUnavailable'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: text('fr', 'generate') }).count(), 1);

  await page.locator('#language').selectOption('en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  assert.equal(await page.locator('#status').textContent(), text('en', 'cryptoUnavailable'));
  assert.equal(await page.getByRole('textbox').count(), 0);
});

test('a random-source failure clears the old password and allows only an explicit retry', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe],
  });
  const first = await readCurrentPassword(page, 'en');
  await page.evaluate(() => {
    window.__failRandom = true;
  });

  await page.locator('#generate').click();
  await page.waitForFunction(() => document.querySelector('#status').textContent !== '');
  assert.equal(await page.locator('#status').textContent(), text('en', 'generationFailed'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await page.locator('#password').textContent(), '');
  assert.equal(await page.locator('#password-panel').isHidden(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.locator('#generate').isEnabled(), true);
  assert.equal(
    await page.evaluate((oldPassword) => document.querySelector('#app').textContent.includes(oldPassword), first.password),
    false,
  );

  await page.evaluate(() => {
    window.__failRandom = false;
  });
  await page.locator('#generate').click();
  const retried = await readCurrentPassword(page, 'en');
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#copy').isEnabled(), true);
  assert.ok(retried.length >= 34);
  assert.equal(pageErrors.length, 0);
});

test('a missing selected dictionary shows a localized error without a stale password, then recovers on a valid language', async (t) => {
  const { page } = await openApp(t, {
    contextOptions: { locale: 'it-IT' },
    routes: [['**/dictionaries/it.js', (route) => route.fulfill({
      status: 404,
      contentType: 'text/plain; charset=utf-8',
      body: 'dictionary deliberately missing for this test',
    })]],
  });

  assert.equal(await page.locator('#status').textContent(), text('it', 'dictionaryUnavailable'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'), 'error');
  assert.equal(await page.locator('#password-panel').isHidden(), true);
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.locator('#language').isEnabled(), true);
  assert.equal(await page.getByRole('textbox').count(), 0);

  await page.locator('#language').selectOption('en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  const english = await readCurrentPassword(page, 'en');
  assert.equal(await page.locator('#status').textContent(), '');

  // Selecting the broken dictionary must remove the current English password.
  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  assert.equal(await page.locator('#status').textContent(), text('it', 'dictionaryUnavailable'));
  assert.equal(await page.locator('#password').textContent(), '');
  assert.equal(await page.locator('#password-panel').isHidden(), true);
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(
    await page.evaluate((oldPassword) => document.querySelector('#app').textContent.includes(oldPassword), english.password),
    false,
  );

  await page.locator('#language').selectOption('fr');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  await readCurrentPassword(page, 'fr');
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#generate').isEnabled(), true);
  assert.equal(await page.locator('#copy').isEnabled(), true);
});

test('a dictionary that fails validation is treated as unavailable, not as usable data', async (t) => {
  const { page } = await openApp(t, {
    contextOptions: { locale: 'de-DE' },
    routes: [['**/dictionaries/de.js', (route) => route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: 'export default ["nur", "drei", "kleine", "woerter"];\n',
    })]],
  });

  assert.equal(await page.locator('#status').textContent(), text('de', 'dictionaryUnavailable'));
  assert.equal(await page.locator('#password').textContent(), '');
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.locator('#language').isEnabled(), true);

  await page.locator('#language').selectOption('fr');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  await readCurrentPassword(page, 'fr');
  assert.equal(await page.locator('#status').textContent(), '');
});

test('with JavaScript disabled the page shows no example password and explains the requirement in all five languages', async (t) => {
  const context = await browser.newContext({
    baseURL,
    locale: 'en-US',
    javaScriptEnabled: false,
  });
  t.after(async () => context.close());
  const page = await context.newPage();
  await page.goto(baseURL, { waitUntil: 'load' });

  assert.equal(await page.locator('.noscript').isVisible(), true);
  assert.equal(await page.locator('#app').isHidden(), true);
  assert.equal(await page.locator('#boot').isHidden(), true);
  assert.equal(await page.locator('.noscript .brand-name').textContent(), 'yapg');
  assert.equal(await page.locator('.noscript p[lang]').count(), 5);
  for (const language of ['it', 'en', 'fr', 'de', 'es']) {
    assert.equal(await page.locator(`.noscript p[lang="${language}"]`).count(), 1);
  }
  assert.equal(await page.locator('#password').textContent(), '');
  assert.equal(
    (await page.locator('body').textContent()).includes('Limone3-Cavallo7-Pianeta2-Tavolo9-Bosco4'),
    false,
  );
});

test('after the PWA shell is ready no action makes a request, no password reaches URLs or logs, and no application data storage exists', async (t) => {
  const { page, pageErrors, consoleMessages, requests } = await openApp(t, {
    initScripts: [installClipboardMock],
  });
  const generated = [];
  await waitForPwaShell(page);

  const initialPaths = requests.map((url) => new URL(url).pathname);
  for (const required of [
    '/yapg/',
    '/yapg/css/style.css',
    '/yapg/js/app.js',
    '/yapg/js/generator.js',
    '/yapg/js/i18n.js',
    '/yapg/js/languages.js',
    '/yapg/js/pwa.js',
    '/yapg/dictionaries/it.js',
    '/yapg/dictionaries/en.js',
    '/yapg/dictionaries/fr.js',
    '/yapg/dictionaries/de.js',
    '/yapg/dictionaries/es.js',
  ]) {
    assert.ok(initialPaths.includes(required), `initial request: ${required}`);
  }
  for (const url of requests) {
    assert.ok(url.startsWith(origin), 'all initial requests are local');
    assert.ok(new URL(url).pathname.startsWith('/yapg/'), 'repository subpath is preserved');
  }

  const first = await readCurrentPassword(page, 'en');
  generated.push(first.password);
  requests.length = 0;

  await page.locator('#generate').click();
  const second = await readCurrentPassword(page, 'en');
  generated.push(second.password);
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  await page.locator('#language').selectOption('es');
  await page.waitForFunction(() => document.documentElement.lang === 'es');
  const third = await readCurrentPassword(page, 'es');
  generated.push(third.password);
  await page.locator('#generate').click();
  const fourth = await readCurrentPassword(page, 'es');
  generated.push(fourth.password);
  await page.waitForTimeout(150);

  assert.deepEqual(requests, []);
  assert.equal(page.url(), baseURL);
  assert.equal(pageErrors.length, 0);
  for (const password of generated) {
    assert.equal(
      consoleMessages.some((message) => message.text.includes(password)),
      false,
      'no generated password in console output',
    );
    assert.equal(
      requests.some((url) => url.includes(password)),
      false,
      'no generated password in a request URL',
    );
  }

  const storage = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    cookie: document.cookie,
    indexedDB: typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0,
    caches: typeof caches === 'object' && typeof caches.keys === 'function' ? (await caches.keys()).length : 0,
    serviceWorkers: 'serviceWorker' in navigator
      ? (await navigator.serviceWorker.getRegistrations()).length
      : 0,
  }));
  assert.deepEqual(storage, {
    local: 0,
    session: 0,
    cookie: '',
    indexedDB: 0,
    caches: 1,
    serviceWorkers: 1,
  });
  assert.equal(await page.evaluate(() => window.__clipboardMock.reads), 0);
});

function parseCssColor(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = [...hex].map((character) => character + character).join('');
    }
    return [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
      1,
    ];
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(trimmed);
  assert.ok(match, `unsupported CSS colour: ${value}`);
  const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}

function relativeLuminance(red, green, blue) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrastRatio(first, second) {
  const a = parseCssColor(first);
  const b = parseCssColor(second);
  const light = Math.max(relativeLuminance(a[0], a[1], a[2]), relativeLuminance(b[0], b[1], b[2]));
  const dark = Math.min(relativeLuminance(a[0], a[1], a[2]), relativeLuminance(b[0], b[1], b[2]));
  return (light + 0.05) / (dark + 0.05);
}

function assertContrast(first, second, minimum, label) {
  assert.ok(
    contrastRatio(first, second) >= minimum,
    `${label}: contrast ${contrastRatio(first, second).toFixed(2)} is below ${minimum}`,
  );
}

async function themeColors(page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const style = (selector) => getComputedStyle(document.querySelector(selector));
    return {
      bodyBg: style('body').backgroundColor,
      bodyText: style('body').color,
      brand: style('.brand-name').color,
      tagline: style('.brand-tagline').color,
      languageLabel: style('#language-label').color,
      cardBg: style('.generator').backgroundColor,
      heading: style('#page-heading').color,
      privacy: style('#privacy').color,
      fieldBg: style('.password-panel').backgroundColor,
      fieldLabel: style('#password-label').color,
      count: style('#character-count').color,
      password: style('#password').color,
      primaryBg: style('#generate').backgroundColor,
      primaryText: style('#generate').color,
      secondaryBg: style('#copy').backgroundColor,
      secondaryText: style('#copy').color,
      secondaryBorder: style('#copy').borderTopColor,
      selectBg: style('#language').backgroundColor,
      selectText: style('#language').color,
      selectBorder: style('#language').borderTopColor,
      focus: root.getPropertyValue('--focus').trim(),
      success: root.getPropertyValue('--success').trim(),
      danger: root.getPropertyValue('--danger').trim(),
    };
  });
}

test('keyboard focus order is natural, focus is visible, and Enter/Space operate the buttons', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe, installClipboardMock],
  });
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
  assert.equal(await page.locator('#generate').isEnabled(), true);
  assert.equal(await page.locator('#copy').isEnabled(), true);

  const expectedOrder = ['language', 'password', 'generate'];
  const focusBackgrounds = {
    language: 'body',
    password: '.password-panel',
    generate: '.generator',
  };

  for (const expectedId of expectedOrder) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate((id) => {
      const element = document.getElementById(id);
      const style = getComputedStyle(element);
      return {
        id: document.activeElement.id,
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
        background: getComputedStyle(document.querySelector(
          id === 'language' ? 'body' : id === 'password' ? '.password-panel' : '.generator',
        )).backgroundColor,
      };
    }, expectedId);
    assert.equal(info.id, expectedId);
    assert.notEqual(info.outlineStyle, 'none');
    assert.ok(info.outlineWidth >= 2, `${expectedId}: visible focus width`);
    assertContrast(info.outlineColor, info.background, 3, `${expectedId} focus indicator`);
    assert.ok(focusBackgrounds[expectedId]);
  }

  const callsBefore = await page.evaluate(() => window.__cryptoCalls);
  await page.keyboard.press('Enter');
  const generatedByKeyboard = await readCurrentPassword(page, 'en');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'generate');
  assert.ok(await page.evaluate(() => window.__cryptoCalls) > callsBefore);
  assert.equal(await page.locator('#status').textContent(), '');

  await page.keyboard.press('Tab');
  const copyFocus = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return {
      id: document.activeElement.id,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
      outlineColor: style.outlineColor,
      background: getComputedStyle(document.querySelector('.generator')).backgroundColor,
    };
  });
  assert.equal(copyFocus.id, 'copy');
  assert.notEqual(copyFocus.outlineStyle, 'none');
  assert.ok(copyFocus.outlineWidth >= 2);
  assertContrast(copyFocus.outlineColor, copyFocus.background, 3, 'copy focus indicator');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.locator('#status').textContent(), text('en', 'copySuccess'));
  assert.deepEqual(
    await page.evaluate(() => window.__clipboardMock.writes),
    [generatedByKeyboard.password],
  );
  assert.equal(await page.evaluate(() => window.__clipboardMock.reads), 0);
  assert.equal(pageErrors.length, 0);
});

test('the layout has no horizontal overflow, stacks actions on mobile and wraps huge words without altering them', async (t) => {
  const viewports = [
    { width: 320, height: 800, stacked: true },
    { width: 390, height: 844, stacked: true },
    { width: 768, height: 1024, stacked: false },
    { width: 1440, height: 900, stacked: false },
  ];
  const longBlocks = [1200, 900, 600, 300, 100].map((count, index) => (
    `A${'a'.repeat(count - 2)}${index}`
  ));
  const longPassword = longBlocks.join('-');

  for (const theme of ['light', 'dark']) {
    for (const viewport of viewports) {
      const { page } = await openApp(t, {
        contextOptions: {
          locale: 'de-DE',
          viewport: { width: viewport.width, height: viewport.height },
          colorScheme: theme,
        },
      });
      await readCurrentPassword(page, 'de');

      const layout = await page.evaluate(() => {
        const buttonRects = [...document.querySelectorAll('.button')].map((button) => {
          const rect = button.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, height: rect.height };
        });
        const card = document.querySelector('.generator').getBoundingClientRect();
        const select = document.querySelector('#language').getBoundingClientRect();
        return {
          clientWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          cardLeft: card.left,
          cardRight: card.right,
          buttonRects,
          selectHeight: select.height,
        };
      });

      assert.ok(layout.scrollWidth <= layout.clientWidth, `${theme}/${viewport.width}: horizontal overflow`);
      assert.ok(layout.cardLeft >= 0 && layout.cardRight <= viewport.width, `${theme}/${viewport.width}: card inside viewport`);
      assert.ok(layout.buttonRects.every((rect) => rect.height >= 44), `${theme}/${viewport.width}: touch height`);
      assert.ok(layout.selectHeight >= 44, `${theme}/${viewport.width}: select touch height`);
      if (viewport.stacked) {
        assert.ok(layout.buttonRects[1].top >= layout.buttonRects[0].bottom - 0.5, `${theme}/${viewport.width}: stacked`);
      } else {
        assert.ok(Math.abs(layout.buttonRects[0].top - layout.buttonRects[1].top) < 1, `${theme}/${viewport.width}: row`);
        assert.ok(layout.buttonRects[0].right <= layout.buttonRects[1].left, `${theme}/${viewport.width}: row order`);
      }

      const colors = await themeColors(page);
      assertContrast(colors.bodyText, colors.bodyBg, 4.5, `${theme}: body text`);
      assertContrast(colors.brand, colors.bodyBg, 4.5, `${theme}: brand`);
      assertContrast(colors.tagline, colors.bodyBg, 4.5, `${theme}: brand tagline`);
      assertContrast(colors.languageLabel, colors.bodyBg, 4.5, `${theme}: language label`);
      assertContrast(colors.heading, colors.cardBg, 4.5, `${theme}: heading`);
      assertContrast(colors.privacy, colors.cardBg, 4.5, `${theme}: privacy`);
      assertContrast(colors.fieldLabel, colors.fieldBg, 4.5, `${theme}: field label`);
      assertContrast(colors.count, colors.fieldBg, 4.5, `${theme}: character count`);
      assertContrast(colors.password, colors.fieldBg, 4.5, `${theme}: password`);
      assertContrast(colors.primaryText, colors.primaryBg, 4.5, `${theme}: primary button`);
      assertContrast(colors.secondaryText, colors.secondaryBg, 4.5, `${theme}: secondary button`);
      assertContrast(colors.selectText, colors.selectBg, 4.5, `${theme}: language select`);
      assertContrast(colors.secondaryBorder, colors.secondaryBg, 3, `${theme}: secondary border`);
      assertContrast(colors.secondaryBorder, colors.cardBg, 3, `${theme}: secondary border outside`);
      assertContrast(colors.selectBorder, colors.selectBg, 3, `${theme}: select border`);
      assertContrast(colors.selectBorder, colors.bodyBg, 3, `${theme}: select border outside`);
      assertContrast(colors.focus, colors.cardBg, 3, `${theme}: focus on card`);
      assertContrast(colors.focus, colors.bodyBg, 3, `${theme}: focus on page`);
      assertContrast(colors.success, colors.cardBg, 4.5, `${theme}: success message`);
      assertContrast(colors.danger, colors.cardBg, 4.5, `${theme}: error message`);

      if (theme === 'light') {
        assert.equal(colors.bodyBg, 'rgb(245, 246, 248)');
        assert.equal(colors.cardBg, 'rgb(255, 255, 255)');
        assert.equal(colors.primaryBg, 'rgb(22, 128, 94)');
      } else {
        assert.equal(colors.bodyBg, 'rgb(19, 23, 29)');
        assert.equal(colors.cardBg, 'rgb(32, 38, 46)');
      }

      await page.locator('#password').evaluate((element, value) => {
        element.textContent = value;
        document.querySelector('#character-count').textContent = String(value.length);
      }, longPassword);

      const wrapped = await page.evaluate(() => {
        const element = document.querySelector('#password');
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
          text: element.textContent,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          height: rect.height,
          lineHeight: Number.parseFloat(style.lineHeight),
          overflowX: style.overflowX,
          overflowY: style.overflowY,
          textOverflow: style.textOverflow,
          whiteSpace: style.whiteSpace,
          hyphens: style.hyphens,
          pageWidth: document.documentElement.scrollWidth,
          pageClientWidth: document.documentElement.clientWidth,
        };
      });

      assert.equal(wrapped.text, longPassword);
      assert.ok(wrapped.scrollWidth <= wrapped.clientWidth + 1, `${theme}/${viewport.width}: no horizontal clipping`);
      assert.ok(wrapped.scrollHeight <= wrapped.clientHeight + 1, `${theme}/${viewport.width}: no vertical clipping`);
      assert.ok(wrapped.height > wrapped.lineHeight * 3, `${theme}/${viewport.width}: wrapped over several lines`);
      assert.notEqual(wrapped.textOverflow, 'ellipsis');
      assert.equal(wrapped.whiteSpace, 'normal');
      assert.equal(wrapped.overflowX, 'visible');
      assert.equal(wrapped.overflowY, 'visible');
      assert.equal(wrapped.hyphens, 'none');
      assert.ok(wrapped.pageWidth <= wrapped.pageClientWidth, `${theme}/${viewport.width}: page overflow after long word`);
    }
  }
});

test('all five localized interfaces fit a 320px viewport without overflow', async (t) => {
  const { page } = await openApp(t, {
    contextOptions: { locale: 'en-US', viewport: { width: 320, height: 800 } },
  });

  for (const language of LANGUAGES) {
    if ((await page.locator('#language').inputValue()) !== language.code) {
      await page.locator('#language').selectOption(language.code);
      await page.waitForFunction((code) => document.documentElement.lang === code, language.code);
    }
    await localizedChrome(page, language.code);
    await readCurrentPassword(page, language.code);
    const overflow = await page.evaluate(() => (
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    ));
    assert.ok(overflow <= 0, `${language.code}: horizontal overflow at 320px`);
  }
});

test('reduced-motion preference disables the only interaction transition', async (t) => {
  const { page } = await openApp(t, {
    contextOptions: { reducedMotion: 'reduce' },
  });
  const durations = await page.locator('#generate').evaluate((element) => (
    getComputedStyle(element).transitionDuration
  ));
  assert.ok(
    durations.split(',').every((value) => value.trim() === '0s'),
    `transition duration is not disabled: ${durations}`,
  );
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
});
