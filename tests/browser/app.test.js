import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import {
  DIGITS_PER_WORD,
  RANDOM_ALPHABET_WITHOUT_SYMBOLS,
  RANDOM_ALPHABET_WITH_SYMBOLS,
  RANDOM_LENGTH,
  RANDOM_SYMBOLS,
  WORD_COUNT,
} from '../../js/generator.js';
import { formatCharacterCount, formatText, LANGUAGES, text } from '../../js/i18n.js';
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

function parseWordWithConfiguration(password, configuration, language) {
  const { wordCount, digitsPerWord } = configuration;
  const label = `${language}: W=${wordCount}, k=${digitsPerWord}`;
  assert.equal(typeof password, 'string', label);
  assert.equal(password.trim(), password, `${label}: no surrounding whitespace`);
  assert.equal((password.match(/-/g) ?? []).length, wordCount - 1, `${label}: hyphens`);
  const blockPattern = new RegExp(`^[A-Z][a-z]{4,}[0-9]{${digitsPerWord}}$`);
  const wholePattern = new RegExp(
    `^[A-Z][a-z]{4,}[0-9]{${digitsPerWord}}(?:-[A-Z][a-z]{4,}[0-9]{${digitsPerWord}}){${wordCount - 1}}$`,
  );
  const whole = wholePattern.exec(password);
  assert.ok(whole !== null && whole[0] === password, `${label}: full structure`);
  const blocks = password.split('-');
  assert.equal(blocks.length, wordCount, `${label}: blocks`);
  const words = [];
  const numbers = [];
  for (const block of blocks) {
    assert.match(block, blockPattern, `${label}: block shape`);
    const number = block.slice(-digitsPerWord);
    const shownWord = block.slice(0, -digitsPerWord);
    const word = shownWord.charAt(0).toLowerCase() + shownWord.slice(1);
    assert.ok(WORD_SETS[language].has(word), `${label}: dictionary membership`);
    words.push(word);
    numbers.push(number);
  }
  assert.equal(new Set(words).size, wordCount, `${label}: distinct words`);
  assert.equal(new Set(numbers).size, wordCount, `${label}: distinct fixed-width numbers`);
  assert.equal(
    password.length,
    blocks.reduce((total, block) => total + block.length, 0) + wordCount - 1,
    `${label}: literal count`,
  );
  return { password, length: password.length };
}

function parseRandomWithConfiguration(password, configuration) {
  const { length, includeSymbols } = configuration;
  const label = `L=${length}, symbols=${includeSymbols}`;
  const alphabet = includeSymbols
    ? RANDOM_ALPHABET_WITH_SYMBOLS
    : RANDOM_ALPHABET_WITHOUT_SYMBOLS;
  assert.equal(typeof password, 'string', label);
  assert.equal(password.length, length, `${label}: exact length`);
  for (const character of password) {
    assert.ok(alphabet.includes(character), `${label}: exact alphabet`);
  }
  assert.match(password, /[A-Z]/, `${label}: uppercase`);
  assert.match(password, /[a-z]/, `${label}: lowercase`);
  assert.match(password, /[0-9]/, `${label}: digit`);
  if (includeSymbols) {
    assert.ok([...password].some((character) => RANDOM_SYMBOLS.includes(character)), `${label}: symbol`);
  }
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, `${label}: no whitespace or controls`);
  return { password, length: password.length };
}

async function readConfiguredPassword(page, language, mode, configuration) {
  const password = await page.locator('#password').textContent();
  const parsed = mode === 'words'
    ? parseWordWithConfiguration(password, configuration, language)
    : parseRandomWithConfiguration(password, configuration);
  assert.equal(
    await page.locator('#character-count').textContent(),
    formatCharacterCount(language, parsed.length),
    `${language}: displayed count`,
  );
  return parsed;
}

async function configurationState(page) {
  return page.evaluate(() => {
    const control = (id) => document.getElementById(id);
    return {
      password: control('password').textContent,
      passwordPanelHidden: control('password-panel').hidden,
      count: control('character-count').textContent,
      status: control('status').textContent,
      settingsError: control('settings-error').textContent,
      settingsErrorHidden: control('settings-error').hidden,
      generateDisabled: control('generate').disabled,
      copyDisabled: control('copy').disabled,
      wordCount: control('word-count').value,
      digitsPerWord: control('digits-per-word').value,
      length: control('random-length').value,
      includeSymbols: control('include-symbols').checked,
      wordsHidden: control('words-settings').hidden,
      randomHidden: control('random-settings').hidden,
      wordCountInvalid: control('word-count').getAttribute('aria-invalid'),
      digitsPerWordInvalid: control('digits-per-word').getAttribute('aria-invalid'),
      lengthInvalid: control('random-length').getAttribute('aria-invalid'),
      wordsDescribedBy: control('word-count').getAttribute('aria-describedby'),
      digitsDescribedBy: control('digits-per-word').getAttribute('aria-describedby'),
      lengthDescribedBy: control('random-length').getAttribute('aria-describedby'),
      modeWordsDisabled: control('mode-words').disabled,
      modeRandomDisabled: control('mode-random').disabled,
      languageDisabled: control('language').disabled,
      focusedId: document.activeElement.id,
    };
  });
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

async function localizedSettings(page, language) {
  assert.equal(
    await page.getByRole('group', { name: text(language, 'modeLegend'), exact: true }).count(),
    1,
  );
  assert.equal(await page.getByRole('radio', { name: text(language, 'modeWords'), exact: true }).count(), 1);
  assert.equal(await page.getByRole('radio', { name: text(language, 'modeRandom'), exact: true }).count(), 1);
  assert.equal(await page.locator('#word-count-help').textContent(), formatText(language, 'wordCountHint', {
    min: WORD_COUNT.min,
    max: WORD_COUNT.max,
  }));
  assert.equal(
    await page.locator('#digits-per-word-help').textContent(),
    formatText(language, 'digitsPerWordHint', {
      min: DIGITS_PER_WORD.min,
      max: DIGITS_PER_WORD.max,
    }),
  );
  assert.equal(await page.getByRole('spinbutton', { name: text(language, 'wordCountLabel') }).count(), 1);
  assert.equal(await page.getByRole('spinbutton', { name: text(language, 'digitsPerWordLabel') }).count(), 1);

  await page.locator('#mode-random').check();
  assert.equal(
    await page.locator('#random-length-help').textContent(),
    formatText(language, 'lengthHint', { min: RANDOM_LENGTH.min, max: RANDOM_LENGTH.max }),
  );
  assert.equal(await page.locator('#include-symbols-help').textContent(), formatText(language, 'includeSymbolsHint', {
    count: RANDOM_SYMBOLS.length,
  }));
  assert.equal(await page.getByRole('spinbutton', { name: text(language, 'lengthLabel') }).count(), 1);
  assert.equal(await page.getByRole('checkbox', { name: text(language, 'includeSymbolsLabel') }).count(), 1);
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
    await localizedSettings(page, language.code);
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

  await page.locator('#mode-random').check();
  assert.equal(await page.locator('#mode-random').isChecked(), true);
  assert.equal(await page.locator('#random-settings').isVisible(), true);
  assert.equal(await page.locator('#random-length').isEnabled(), true);
  assert.equal(await page.locator('#include-symbols').isEnabled(), true);
  assert.equal(await page.locator('#status').textContent(), text('en', 'cryptoUnavailable'));
  assert.equal(await page.locator('#generate').isDisabled(), true);
  assert.equal(await page.locator('#password-panel').isHidden(), true);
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

  // The broken dictionary must not block the settings, the language or the
  // random mode, which never consults dictionaries.
  assert.equal(await page.locator('#mode-random').isEnabled(), true);
  assert.equal(await page.locator('#word-count').isEnabled(), true);
  await page.locator('#mode-random').check();
  const random = await readConfiguredPassword(page, 'it', 'random', {
    length: 20,
    includeSymbols: true,
  });
  assert.ok(random.length === 20);
  assert.equal(await page.locator('#status').textContent(), '');
  assert.equal(await page.locator('#generate').isEnabled(), true);
  assert.equal(await page.locator('#copy').isEnabled(), true);
  await page.locator('#language').selectOption('fr');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  await readConfiguredPassword(page, 'fr', 'random', {
    length: 20,
    includeSymbols: true,
  });
  await page.locator('#mode-words').check();
  await readConfiguredPassword(page, 'fr', 'words', { wordCount: 5, digitsPerWord: 1 });
  assert.equal(await page.locator('#status').textContent(), '');

  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  assert.equal(await page.locator('#status').textContent(), text('it', 'dictionaryUnavailable'));
  assert.equal(await page.locator('#password-panel').isHidden(), true);
  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'it', 'random', {
    length: 20,
    includeSymbols: true,
  });

  await page.locator('#language').selectOption('en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await readConfiguredPassword(page, 'en', 'random', {
    length: 20,
    includeSymbols: true,
  });
  await page.locator('#mode-words').check();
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
      settingsBg: style('.settings').backgroundColor,
      settingsHeading: style('.settings-heading').color,
      settingsLabel: style('.field > label').color,
      settingsHelp: style('.field-help').color,
      settingsError: style('#settings-error').color,
      modeText: style('.mode-option span').color,
      modeBg: style('.mode-option').backgroundColor,
      modeBorder: getComputedStyle(
        document.getElementById('mode-random').closest('.mode-option'),
      ).borderTopColor,
      inputBg: style('#word-count').backgroundColor,
      inputText: style('#word-count').color,
      inputBorder: style('#word-count').borderTopColor,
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

  const expectedOrder = [
    { id: 'language', background: 'body' },
    { id: 'mode-words', background: '.settings' },
    { id: 'word-count', background: '.settings' },
    { id: 'digits-per-word', background: '.settings' },
    { id: 'password', background: '.password-panel' },
    { id: 'generate', background: '.generator' },
  ];

  for (const expected of expectedOrder) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(({ id, background }) => {
      const element = document.getElementById(id);
      const style = getComputedStyle(element);
      return {
        id: document.activeElement.id,
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
        background: getComputedStyle(document.querySelector(background)).backgroundColor,
      };
    }, expected);
    assert.equal(info.id, expected.id);
    assert.notEqual(info.outlineStyle, 'none');
    assert.ok(info.outlineWidth >= 2, `${expected.id}: visible focus width`);
    assertContrast(info.outlineColor, info.background, 3, `${expected.id} focus indicator`);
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
      assertContrast(colors.settingsHeading, colors.settingsBg, 4.5, `${theme}: settings heading`);
      assertContrast(colors.settingsLabel, colors.settingsBg, 4.5, `${theme}: settings label`);
      assertContrast(colors.settingsHelp, colors.settingsBg, 4.5, `${theme}: settings help`);
      assertContrast(colors.settingsError, colors.settingsBg, 4.5, `${theme}: settings error`);
      assertContrast(colors.modeText, colors.modeBg, 4.5, `${theme}: mode text`);
      assertContrast(colors.modeBorder, colors.settingsBg, 3, `${theme}: mode option border`);
      assertContrast(colors.inputText, colors.inputBg, 4.5, `${theme}: numeric input text`);
      assertContrast(colors.inputBorder, colors.settingsBg, 3, `${theme}: numeric input border`);
      assertContrast(colors.inputBorder, colors.inputBg, 3, `${theme}: numeric input border inside`);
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

test('the word mode starts with its documented defaults and exposes all controls as native labelled inputs', async (t) => {
  const { page, pageErrors } = await openApp(t);
  const state = await configurationState(page);

  assert.equal(await page.locator('#mode-words').isChecked(), true);
  assert.equal(await page.locator('#mode-random').isChecked(), false);
  assert.equal(state.wordsHidden, false);
  assert.equal(state.randomHidden, true);
  assert.equal(state.wordCount, String(WORD_COUNT.defaultValue));
  assert.equal(state.digitsPerWord, String(DIGITS_PER_WORD.defaultValue));
  assert.equal(state.length, String(RANDOM_LENGTH.defaultValue));
  assert.equal(state.includeSymbols, true);
  assert.equal(state.generateDisabled, false);
  assert.equal(state.copyDisabled, false);
  assert.equal(state.settingsErrorHidden, true);
  assert.equal(await page.locator('#word-count').getAttribute('min'), String(WORD_COUNT.min));
  assert.equal(await page.locator('#word-count').getAttribute('max'), String(WORD_COUNT.max));
  assert.equal(await page.locator('#word-count').getAttribute('step'), String(WORD_COUNT.step));
  assert.equal(await page.locator('#digits-per-word').getAttribute('min'), String(DIGITS_PER_WORD.min));
  assert.equal(await page.locator('#digits-per-word').getAttribute('max'), String(DIGITS_PER_WORD.max));
  assert.equal(await page.locator('#random-length').getAttribute('min'), String(RANDOM_LENGTH.min));
  assert.equal(await page.locator('#random-length').getAttribute('max'), String(RANDOM_LENGTH.max));
  assert.equal(await page.locator('#settings-error').getAttribute('role'), 'status');
  assert.equal(await page.locator('#settings-error').getAttribute('aria-live'), 'polite');
  await readCurrentPassword(page, 'en');

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'en', 'random', { length: 20, includeSymbols: true });
  assert.equal(await page.locator('#mode-random').isChecked(), true);
  assert.equal(await page.locator('#words-settings').isHidden(), true);
  assert.equal(await page.locator('#random-settings').isVisible(), true);
  assert.equal(pageErrors.length, 0);
});

test('mode and parameter values stay separate in memory and a reload restores every default', async (t) => {
  const { page, pageErrors } = await openApp(t);

  await page.locator('#word-count').fill('2');
  await page.locator('#word-count').press('Enter');
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 2, digitsPerWord: 1 });
  await page.locator('#digits-per-word').fill('2');
  await page.locator('#digits-per-word').press('Enter');
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 2, digitsPerWord: 2 });

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'en', 'random', { length: 20, includeSymbols: true });
  await page.locator('#random-length').fill('8');
  await page.locator('#random-length').press('Enter');
  await readConfiguredPassword(page, 'en', 'random', { length: 8, includeSymbols: true });
  await page.locator('#include-symbols').uncheck();
  await readConfiguredPassword(page, 'en', 'random', { length: 8, includeSymbols: false });

  await page.locator('#mode-words').check();
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 2, digitsPerWord: 2 });
  assert.equal(await page.locator('#word-count').inputValue(), '2');
  assert.equal(await page.locator('#digits-per-word').inputValue(), '2');

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'en', 'random', { length: 8, includeSymbols: false });
  assert.equal(await page.locator('#random-length').inputValue(), '8');
  assert.equal(await page.locator('#include-symbols').isChecked(), false);
  assert.deepEqual(await page.evaluate(() => ({
    local: localStorage.length,
    session: sessionStorage.length,
    cookie: document.cookie,
    href: location.href,
  })), { local: 0, session: 0, cookie: '', href: baseURL });

  await page.reload({ waitUntil: 'networkidle' });
  await waitForAppReady(page);
  const state = await configurationState(page);
  assert.equal(await page.locator('#mode-words').isChecked(), true);
  assert.equal(state.wordCount, String(WORD_COUNT.defaultValue));
  assert.equal(state.digitsPerWord, String(DIGITS_PER_WORD.defaultValue));
  assert.equal(state.length, String(RANDOM_LENGTH.defaultValue));
  assert.equal(state.includeSymbols, true);
  await readCurrentPassword(page, 'en');
  assert.equal(pageErrors.length, 0);
});

test('typing does not generate; Enter, leaving the field and a numeric step apply exactly once', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe],
  });
  const initial = await readCurrentPassword(page, 'en');
  const callsAtStart = await page.evaluate(() => window.__cryptoCalls);

  await page.locator('#word-count').fill('4');
  assert.equal(await page.evaluate(() => window.__cryptoCalls), callsAtStart);
  assert.equal(await page.locator('#password').textContent(), initial.password);

  await page.locator('#word-count').press('Enter');
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 4, digitsPerWord: 1 });
  assert.equal((await configurationState(page)).focusedId, 'word-count');
  const callsAfterEnter = await page.evaluate(() => window.__cryptoCalls);
  assert.ok(callsAfterEnter > callsAtStart);

  // The browser may also emit change and blur after Enter. They are the same
  // committed value and must not cause a second generation.
  await page.keyboard.press('Tab');
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => window.__cryptoCalls), callsAfterEnter);
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 4, digitsPerWord: 1 });

  // A native number step commits immediately without leaving the field.
  await page.locator('#word-count').focus();
  await page.keyboard.press('ArrowUp');
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 5, digitsPerWord: 1 });
  const callsAfterStep = await page.evaluate(() => window.__cryptoCalls);
  assert.ok(callsAfterStep > callsAfterEnter);

  await page.locator('#digits-per-word').fill('2');
  assert.equal(await page.evaluate(() => window.__cryptoCalls), callsAfterStep);
  await page.locator('#digits-per-word').press('Enter');
  await readConfiguredPassword(page, 'en', 'words', { wordCount: 5, digitsPerWord: 2 });
  assert.equal(pageErrors.length, 0);
});

test('mode and symbol controls work from the keyboard and changing them keeps focus on the control', async (t) => {
  const { page, pageErrors } = await openApp(t);
  await page.locator('#mode-words').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#mode-random').isChecked(), true);
  assert.equal(await page.locator('#random-settings').isVisible(), true);
  await readConfiguredPassword(page, 'en', 'random', { length: 20, includeSymbols: true });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mode-random');

  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'random-length');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'include-symbols');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#include-symbols').isChecked(), false);
  await readConfiguredPassword(page, 'en', 'random', { length: 20, includeSymbols: false });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'include-symbols');
  assert.equal(await page.evaluate(() => document.querySelector('#password').closest('[aria-live], [role="status"], [role="alert"]')), null);
  assert.equal(pageErrors.length, 0);
});

test('an invalid committed configuration removes the password, links localized errors and recovers without clamping', async (t) => {
  const { page, pageErrors } = await openApp(t);
  await readCurrentPassword(page, 'en');

  await page.locator('#word-count').fill('11');
  await page.locator('#word-count').press('Enter');
  let state = await configurationState(page);
  assert.equal(state.password, '');
  assert.equal(state.passwordPanelHidden, true);
  assert.equal(state.count, '');
  assert.equal(state.generateDisabled, true);
  assert.equal(state.copyDisabled, true);
  assert.equal(state.settingsErrorHidden, false);
  assert.equal(state.settingsError, formatText('en', 'tooManyNumbers', { available: 10 }));
  assert.equal(state.status, '');
  assert.equal(state.wordCountInvalid, 'true');
  assert.equal(state.digitsPerWordInvalid, 'true');
  assert.equal(state.wordsDescribedBy, 'word-count-help settings-error');
  assert.equal(state.digitsDescribedBy, 'digits-per-word-help settings-error');
  assert.equal(state.focusedId, 'word-count');
  assert.equal(state.modeWordsDisabled, false);
  assert.equal(state.modeRandomDisabled, false);
  assert.equal(state.languageDisabled, false);
  assert.equal(await page.locator('#word-count').isEnabled(), true);
  assert.equal(await page.locator('#digits-per-word').isEnabled(), true);

  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  state = await configurationState(page);
  assert.equal(state.password, '');
  assert.equal(state.settingsError, formatText('it', 'tooManyNumbers', { available: 10 }));
  assert.equal(state.generateDisabled, true);

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'it', 'random', { length: 20, includeSymbols: true });
  state = await configurationState(page);
  assert.equal(state.settingsErrorHidden, true);
  assert.equal(state.wordCountInvalid, null);
  assert.equal(state.digitsPerWordInvalid, null);
  assert.equal(state.status, '');
  assert.equal(state.generateDisabled, false);

  // Returning to the invalid word configuration restores its values and
  // error instead of showing a password produced for the other mode.
  await page.locator('#mode-words').check();
  state = await configurationState(page);
  assert.equal(state.password, '');
  assert.equal(state.wordCount, '11');
  assert.equal(state.settingsError, formatText('it', 'tooManyNumbers', { available: 10 }));
  assert.equal(state.generateDisabled, true);

  await page.locator('#word-count').fill('10');
  await page.locator('#word-count').press('Enter');
  await readConfiguredPassword(page, 'it', 'words', { wordCount: 10, digitsPerWord: 1 });
  state = await configurationState(page);
  assert.equal(state.settingsErrorHidden, true);
  assert.equal(state.wordCountInvalid, null);
  assert.equal(state.digitsPerWordInvalid, null);
  assert.equal(state.generateDisabled, false);
  assert.equal(state.copyDisabled, false);

  await page.locator('#word-count').fill('0');
  await page.locator('#word-count').press('Enter');
  state = await configurationState(page);
  assert.equal(state.wordCount, '0');
  assert.equal(state.passwordPanelHidden, true);
  assert.equal(state.settingsError, formatText('it', 'outOfRange', {
    field: text('it', 'wordCountLabel'),
    min: WORD_COUNT.min,
    max: WORD_COUNT.max,
  }));
  assert.equal(state.wordCountInvalid, 'true');
  assert.equal(state.digitsPerWordInvalid, null);
  assert.equal(state.focusedId, 'word-count');

  await page.locator('#word-count').fill('2.5');
  await page.locator('#word-count').press('Enter');
  state = await configurationState(page);
  assert.equal(state.wordCount, '2.5');
  assert.equal(state.settingsError, formatText('it', 'notInteger', {
    field: text('it', 'wordCountLabel'),
  }));

  await page.locator('#word-count').fill('');
  await page.locator('#word-count').press('Enter');
  state = await configurationState(page);
  assert.equal(state.wordCount, '');
  assert.equal(state.settingsError, formatText('it', 'missingValue', {
    field: text('it', 'wordCountLabel'),
  }));
  assert.equal(state.generateDisabled, true);
  assert.equal(state.copyDisabled, true);

  await page.locator('#word-count').fill('5');
  await page.locator('#word-count').press('Enter');
  await readConfiguredPassword(page, 'it', 'words', { wordCount: 5, digitsPerWord: 1 });
  assert.equal((await configurationState(page)).settingsErrorHidden, true);

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'it', 'random', { length: 20, includeSymbols: true });
  await page.locator('#random-length').fill('7');
  await page.locator('#random-length').press('Enter');
  state = await configurationState(page);
  assert.equal(state.length, '7');
  assert.equal(state.passwordPanelHidden, true);
  assert.equal(state.generateDisabled, true);
  assert.equal(state.copyDisabled, true);
  assert.equal(state.lengthInvalid, 'true');
  assert.equal(state.wordCountInvalid, null);
  assert.equal(state.lengthDescribedBy, 'random-length-help settings-error');
  assert.equal(state.settingsError, formatText('it', 'outOfRange', {
    field: text('it', 'lengthLabel'),
    min: RANDOM_LENGTH.min,
    max: RANDOM_LENGTH.max,
  }));
  assert.equal(state.focusedId, 'random-length');

  // A rejected random configuration remains in its mode but does not prevent
  // moving to the valid configuration of the other mode.
  await page.locator('#mode-words').check();
  await readConfiguredPassword(page, 'it', 'words', { wordCount: 5, digitsPerWord: 1 });
  await page.locator('#mode-random').check();
  state = await configurationState(page);
  assert.equal(state.passwordPanelHidden, true);
  assert.equal(state.length, '7');
  assert.equal(state.lengthInvalid, 'true');
  assert.equal(state.settingsErrorHidden, false);
  await page.locator('#random-length').fill('8');
  await page.locator('#random-length').press('Enter');
  await readConfiguredPassword(page, 'it', 'random', { length: 8, includeSymbols: true });
  assert.equal((await configurationState(page)).settingsErrorHidden, true);
  assert.equal(pageErrors.length, 0);
});

test('copy uses the exact current string in both modes and parameter or mode changes supersede pending outcomes', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installClipboardMock],
  });

  await page.locator('#mode-random').check();
  const random = await readConfiguredPassword(page, 'en', 'random', {
    length: 20,
    includeSymbols: true,
  });
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.evaluate(() => window.__clipboardMock.writes.at(-1)), random.password);

  async function startPendingCopy() {
    await page.evaluate(() => {
      window.__clipboardMock.mode = 'defer';
    });
    const before = await page.evaluate(() => window.__clipboardMock.pending.length);
    await page.locator('#copy').click();
    await page.waitForFunction((count) => window.__clipboardMock.pending.length === count, before + 1);
    return before;
  }

  async function resolveStale(index) {
    await page.evaluate((position) => {
      window.__clipboardMock.pending[position].resolve();
    }, index);
    await page.waitForTimeout(80);
    const state = await configurationState(page);
    assert.equal(state.status, '');
    assert.equal(await page.locator('#status').getAttribute('data-kind'), null);
  }

  const parameterCopy = await startPendingCopy();
  await page.locator('#random-length').fill('8');
  await page.locator('#random-length').press('Enter');
  await readConfiguredPassword(page, 'en', 'random', { length: 8, includeSymbols: true });
  await resolveStale(parameterCopy);

  const modeCopy = await startPendingCopy();
  await page.locator('#mode-words').check();
  const word = await readConfiguredPassword(page, 'en', 'words', {
    wordCount: 5,
    digitsPerWord: 1,
  });
  await resolveStale(modeCopy);

  const languageCopy = await startPendingCopy();
  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  await readConfiguredPassword(page, 'it', 'words', { wordCount: 5, digitsPerWord: 1 });
  await resolveStale(languageCopy);

  await page.locator('#mode-random').check();
  await readConfiguredPassword(page, 'it', 'random', { length: 8, includeSymbols: true });
  const symbolsCopy = await startPendingCopy();
  await page.locator('#include-symbols').uncheck();
  await readConfiguredPassword(page, 'it', 'random', { length: 8, includeSymbols: false });
  await resolveStale(symbolsCopy);

  await page.locator('#mode-words').check();
  await readConfiguredPassword(page, 'it', 'words', { wordCount: 5, digitsPerWord: 1 });
  await page.evaluate(() => {
    window.__clipboardMock.mode = 'resolve';
  });
  const current = await readConfiguredPassword(page, 'it', 'words', {
    wordCount: 5,
    digitsPerWord: 1,
  });
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('#status').dataset.kind === 'success');
  assert.equal(await page.evaluate(() => window.__clipboardMock.writes.at(-1)), current.password);
  assert.equal(typeof word.password, 'string');
  assert.equal(await page.evaluate(() => window.__clipboardMock.reads), 0);
  assert.equal(pageErrors.length, 0);
});

test('an effective language change generates in random mode and keeps its parameters and labels', async (t) => {
  const { page, pageErrors } = await openApp(t, {
    initScripts: [installCryptoProbe],
  });

  await page.locator('#mode-random').check();
  await page.locator('#random-length').fill('8');
  await page.locator('#random-length').press('Enter');
  await page.locator('#include-symbols').uncheck();
  await readConfiguredPassword(page, 'en', 'random', { length: 8, includeSymbols: false });
  const callsBefore = await page.evaluate(() => window.__cryptoCalls);

  await page.locator('#language').selectOption('it');
  await page.waitForFunction(() => document.documentElement.lang === 'it');
  await readConfiguredPassword(page, 'it', 'random', { length: 8, includeSymbols: false });
  assert.ok(await page.evaluate(() => window.__cryptoCalls) > callsBefore);
  assert.equal(await page.locator('#mode-random').isChecked(), true);
  assert.equal(await page.locator('#random-length').inputValue(), '8');
  assert.equal(await page.locator('#include-symbols').isChecked(), false);
  assert.equal(await page.getByRole('spinbutton', { name: text('it', 'lengthLabel') }).count(), 1);
  assert.equal(await page.getByRole('checkbox', { name: text('it', 'includeSymbolsLabel') }).count(), 1);

  await page.locator('#language').selectOption('de');
  await page.waitForFunction(() => document.documentElement.lang === 'de');
  await readConfiguredPassword(page, 'de', 'random', { length: 8, includeSymbols: false });
  assert.equal(await page.locator('#include-symbols').isChecked(), false);
  assert.equal(pageErrors.length, 0);
});

test('the impossible combination error is translated and associated with both fields in every language', async (t) => {
  const { page, pageErrors } = await openApp(t);
  await readCurrentPassword(page, 'en');
  await page.locator('#word-count').fill('11');
  await page.locator('#word-count').press('Enter');

  for (const language of LANGUAGES) {
    if ((await page.locator('#language').inputValue()) !== language.code) {
      await page.locator('#language').selectOption(language.code);
      await page.waitForFunction((code) => document.documentElement.lang === code, language.code);
    }
    const state = await configurationState(page);
    assert.equal(state.password, '', language.code);
    assert.equal(state.passwordPanelHidden, true, language.code);
    assert.equal(state.generateDisabled, true, language.code);
    assert.equal(state.copyDisabled, true, language.code);
    assert.equal(state.wordCountInvalid, 'true', language.code);
    assert.equal(state.digitsPerWordInvalid, 'true', language.code);
    assert.equal(
      state.settingsError,
      formatText(language.code, 'tooManyNumbers', { available: 10 }),
      language.code,
    );
    assert.equal(await page.locator('#word-count').isEnabled(), true, language.code);
    assert.equal(await page.locator('#digits-per-word').isEnabled(), true, language.code);
    assert.equal(await page.locator('#mode-random').isEnabled(), true, language.code);
    assert.equal(
      await page.getByRole('spinbutton', { name: text(language.code, 'wordCountLabel') }).count(),
      1,
      language.code,
    );
  }
  assert.equal(pageErrors.length, 0);
});

test('maximum random and word passwords wrap in full at narrow and wide viewports without overflowing settings', async (t) => {
  async function assertWrapped(page, expected, label) {
    const layout = await page.evaluate(() => {
      const password = document.querySelector('#password');
      const style = getComputedStyle(password);
      const rect = password.getBoundingClientRect();
      const visible = (element) => element.getClientRects().length > 0;
      const settings = document.querySelector('.settings');
      return {
        text: password.textContent,
        count: document.querySelector('#character-count').textContent,
        clientWidth: rect.width,
        clientHeight: rect.height,
        scrollWidth: password.scrollWidth,
        scrollHeight: password.scrollHeight,
        lineHeight: Number.parseFloat(style.lineHeight),
        textOverflow: style.textOverflow,
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        whiteSpace: style.whiteSpace,
        hyphens: style.hyphens,
        pageWidth: document.documentElement.clientWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        settingsClipped: settings.scrollWidth > settings.clientWidth + 1,
        clippedLabels: [...settings.querySelectorAll('label, legend, .field-help')]
          .filter(visible)
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => element.id || element.textContent.trim()),
        shortTargets: [...settings.querySelectorAll(
          '.mode-option, .checkbox-label, input[type="number"]',
        )]
          .filter(visible)
          .map((element) => ({ text: element.textContent.trim(), height: element.getBoundingClientRect().height }))
          .filter(({ height }) => height < 44),
      };
    });

    assert.equal(layout.text, expected, `${label}: text is not altered`);
    assert.equal(layout.count, formatCharacterCount('en', expected.length), `${label}: count`);
    assert.ok(layout.scrollWidth <= layout.clientWidth + 1, `${label}: no horizontal text clipping`);
    assert.ok(layout.scrollHeight <= layout.clientHeight + 1, `${label}: no vertical text clipping`);
    assert.ok(layout.clientHeight > layout.lineHeight * 1.5, `${label}: wraps onto several lines`);
    assert.notEqual(layout.textOverflow, 'ellipsis', `${label}: no ellipsis`);
    assert.equal(layout.overflowX, 'visible', `${label}: horizontal overflow stays visible`);
    assert.equal(layout.overflowY, 'visible', `${label}: vertical overflow stays visible`);
    assert.equal(layout.whiteSpace, 'normal', `${label}: wrapping is visual only`);
    assert.equal(layout.hyphens, 'none', `${label}: no inserted hyphens`);
    assert.ok(layout.pageScrollWidth <= layout.pageWidth, `${label}: no page horizontal overflow`);
    assert.equal(layout.settingsClipped, false, `${label}: settings do not clip their content`);
    assert.deepEqual(layout.clippedLabels, [], `${label}: no truncated labels or help`);
    assert.deepEqual(layout.shortTargets, [], `${label}: touch targets at least 44px`);
  }

  for (const theme of ['light', 'dark']) {
    for (const viewport of [{ width: 320, height: 800 }, { width: 1440, height: 900 }]) {
      const { page, pageErrors } = await openApp(t, {
        contextOptions: { locale: 'en-US', colorScheme: theme, viewport },
      });
      const label = `${theme}/${viewport.width}`;

      await page.locator('#mode-random').check();
      await page.locator('#random-length').fill('128');
      await page.locator('#random-length').press('Enter');
      const random = await readConfiguredPassword(page, 'en', 'random', {
        length: 128,
        includeSymbols: true,
      });
      await assertWrapped(page, random.password, `${label} random 128`);

      await page.locator('#mode-words').check();
      await page.locator('#digits-per-word').fill('5');
      await page.locator('#digits-per-word').press('Enter');
      await page.locator('#word-count').fill('20');
      await page.locator('#word-count').press('Enter');
      const words = await readConfiguredPassword(page, 'en', 'words', {
        wordCount: 20,
        digitsPerWord: 5,
      });
      await assertWrapped(page, words.password, `${label} words 20x5`);
      assert.equal(await page.locator('#generate').isEnabled(), true);
      assert.equal(await page.locator('#copy').isEnabled(), true);
      assert.equal(pageErrors.length, 0);
    }
  }
});
