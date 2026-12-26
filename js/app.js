import {
  ERROR_CODES,
  createCryptoRandomUint32,
  generatePassword,
  prepareDictionary,
} from './generator.js';
import {
  LANGUAGES,
  formatCharacterCount,
  getLanguage,
  resolveLanguage,
  text,
} from './i18n.js';
import { loadAllDictionaries } from './languages.js';
import { registerPwa } from './pwa.js';

const COPY_CONFIRMATION_MS = 4000;

const state = {
  language: 'en',
  languages: null,
  password: null,
  generation: 0,
  copyAttempt: 0,
  copyTimer: null,
  cryptoAvailable: null,
};

function byId(id) {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing required element: ${id}`);
  }
  return element;
}

const elements = {
  app: byId('app'),
  boot: byId('boot'),
  bootMessage: byId('boot-message'),
  language: byId('language'),
  heading: byId('page-heading'),
  passwordPanel: byId('password-panel'),
  password: byId('password'),
  characterCount: byId('character-count'),
  generate: byId('generate'),
  copy: byId('copy'),
  status: byId('status'),
  description: document.querySelector('meta[name="description"]'),
};

function browserLanguage() {
  let preferred = [];
  let fallback;
  try {
    if (Array.isArray(navigator.languages)) {
      preferred = navigator.languages.slice();
    }
  } catch {
    preferred = [];
  }
  try {
    fallback = navigator.language;
  } catch {
    fallback = undefined;
  }
  return resolveLanguage(preferred, fallback);
}

function clearStatusTimer() {
  if (state.copyTimer !== null) {
    window.clearTimeout(state.copyTimer);
    state.copyTimer = null;
  }
}

function clearStatus() {
  clearStatusTimer();
  elements.status.textContent = '';
  delete elements.status.dataset.kind;
}

function setStatus(message, kind) {
  clearStatusTimer();
  elements.status.textContent = '';
  if (kind === undefined) {
    delete elements.status.dataset.kind;
  } else {
    elements.status.dataset.kind = kind;
  }
  elements.status.textContent = message;
}

function updateControls() {
  const dictionary = state.languages?.get(state.language) ?? null;
  elements.generate.disabled = !(
    dictionary !== null && state.cryptoAvailable === true
  );
  elements.copy.disabled = state.password === null;
}

function clearPassword() {
  state.password = null;
  elements.password.textContent = '';
  elements.characterCount.textContent = '';
  elements.passwordPanel.hidden = true;
}

function applyLanguage(code) {
  const language = getLanguage(code);
  if (language === undefined) {
    return false;
  }

  state.language = code;
  document.documentElement.lang = code;
  document.title = text(code, 'pageTitle');
  if (elements.description !== null) {
    elements.description.setAttribute('content', text(code, 'metaDescription'));
  }
  for (const element of document.querySelectorAll('[data-i18n]')) {
    const key = element.getAttribute('data-i18n');
    element.textContent = text(code, key);
  }
  elements.language.value = code;
  elements.bootMessage.textContent = text(code, 'loading');
  return true;
}

function populateLanguageOptions() {
  for (const language of LANGUAGES) {
    const option = document.createElement('option');
    option.value = language.code;
    option.lang = language.code;
    option.textContent = language.name;
    elements.language.append(option);
  }
}

async function prepareAllDictionaries() {
  let loaded;
  try {
    loaded = await loadAllDictionaries();
  } catch {
    loaded = new Map();
  }

  const prepared = new Map();
  for (const language of LANGUAGES) {
    const result = loaded.get(language.code);
    if (result === undefined || result.ok !== true) {
      prepared.set(language.code, null);
      continue;
    }
    try {
      prepared.set(language.code, prepareDictionary(result.words));
    } catch {
      prepared.set(language.code, null);
    }
  }
  return prepared;
}

/**
 * Replace the current password with a fresh independent draw. Every attempt
 * advances the generation first, immediately invalidating any pending copy
 * result and removing any previous password before randomness is touched.
 */
function attemptGeneration() {
  state.generation += 1;
  clearPassword();
  clearStatus();
  updateControls();

  const language = getLanguage(state.language);
  const dictionary = state.languages?.get(state.language) ?? null;
  if (language === undefined || dictionary === null) {
    setStatus(text(state.language, 'dictionaryUnavailable'), 'error');
    updateControls();
    return false;
  }

  let randomUint32;
  try {
    randomUint32 = createCryptoRandomUint32(globalThis.crypto);
    state.cryptoAvailable = true;
  } catch {
    state.cryptoAvailable = false;
    setStatus(text(state.language, 'cryptoUnavailable'), 'error');
    updateControls();
    return false;
  }

  let password;
  try {
    password = generatePassword(dictionary, randomUint32);
  } catch (error) {
    if (error?.code === ERROR_CODES.INVALID_DICTIONARY) {
      state.languages.set(state.language, null);
      setStatus(text(state.language, 'dictionaryUnavailable'), 'error');
    } else {
      // Random-source and invariant failures both leave no password and offer
      // no unsafe fallback. Generate remains available for an explicit retry.
      setStatus(text(state.language, 'generationFailed'), 'error');
    }
    updateControls();
    return false;
  }

  let countLabel;
  try {
    countLabel = formatCharacterCount(state.language, password.length);
  } catch {
    setStatus(text(state.language, 'generationFailed'), 'error');
    updateControls();
    return false;
  }

  state.password = password;
  elements.password.textContent = password;
  elements.characterCount.textContent = countLabel;
  elements.passwordPanel.hidden = false;
  updateControls();
  return true;
}

async function copyCurrentPassword() {
  if (state.password === null) {
    return;
  }

  const generation = state.generation;
  const attempt = state.copyAttempt + 1;
  state.copyAttempt = attempt;

  // Generations and attempts, rather than a captured string, identify the
  // current password. This avoids retaining an old password in a pending
  // closure after regeneration or a language change.
  const isCurrent = () => (
    state.generation === generation &&
    state.copyAttempt === attempt
  );

  try {
    // Starting a new attempt makes every earlier pending outcome irrelevant.
    clearStatus();

    let clipboard;
    try {
      clipboard = navigator.clipboard;
    } catch {
      clipboard = undefined;
    }

    if (clipboard === undefined || clipboard === null || typeof clipboard.writeText !== 'function') {
      if (isCurrent()) {
        setStatus(text(state.language, 'copyUnavailable'), 'error');
      }
      return;
    }

    let writeResult;
    try {
      // This call is made synchronously inside the click gesture, before any
      // await, and receives exactly the current password: no added whitespace.
      writeResult = clipboard.writeText(state.password);
    } catch {
      if (isCurrent()) {
        setStatus(text(state.language, 'copyDenied'), 'error');
      }
      return;
    }

    try {
      await writeResult;
    } catch {
      if (isCurrent()) {
        setStatus(text(state.language, 'copyDenied'), 'error');
      }
      return;
    }

    if (!isCurrent()) {
      return;
    }

    setStatus(text(state.language, 'copySuccess'), 'success');
    const timerGeneration = generation;
    const timerAttempt = attempt;
    state.copyTimer = window.setTimeout(() => {
      state.copyTimer = null;
      if (
        state.generation === timerGeneration &&
        state.copyAttempt === timerAttempt &&
        elements.status.dataset.kind === 'success'
      ) {
        elements.status.textContent = '';
        delete elements.status.dataset.kind;
      }
    }, COPY_CONFIRMATION_MS);
  } catch {
    // No native/write error text is displayed: it could be unrelated to the
    // interface language. Only a still-current attempt may report a failure.
    if (isCurrent()) {
      setStatus(text(state.language, 'copyDenied'), 'error');
    }
  }
}

function onLanguageChange() {
  const requested = elements.language.value;
  if (requested === state.language || getLanguage(requested) === undefined) {
    elements.language.value = state.language;
    return;
  }
  applyLanguage(requested);
  attemptGeneration();
}

function showInitializationFailure() {
  elements.boot.hidden = true;
  elements.app.hidden = false;
  state.generation += 1;
  clearPassword();
  clearStatus();
  setStatus(text(state.language, 'initializationFailed'), 'error');
  state.cryptoAvailable = false;
  updateControls();
}

async function start() {
  populateLanguageOptions();
  const initialLanguage = browserLanguage();
  applyLanguage(initialLanguage);
  elements.language.value = initialLanguage;

  elements.boot.hidden = false;
  elements.boot.setAttribute('aria-busy', 'true');

  state.languages = await prepareAllDictionaries();

  elements.boot.hidden = true;
  elements.boot.setAttribute('aria-busy', 'false');
  elements.app.hidden = false;

  elements.language.addEventListener('change', onLanguageChange);
  elements.generate.addEventListener('click', () => {
    attemptGeneration();
  });
  elements.copy.addEventListener('click', () => {
    // Expected rejections are handled with generation/attempt guards inside.
    // This final catch prevents an unhandled rejection without a stale status.
    copyCurrentPassword().catch(() => {});
  });

  attemptGeneration();
  // Optional and intentionally unawaited: generation and all existing
  // behaviour must never wait for installation or activation of the worker.
  registerPwa();
}

start().catch(() => {
  try {
    showInitializationFailure();
  } catch {
    // If even localisation is unavailable, the static page remains hidden;
    // it contains no example or stale password.
  }
});
