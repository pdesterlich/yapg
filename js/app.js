import {
  CONFIGURATION_ISSUES,
  DEFAULTS,
  DIGITS_PER_WORD,
  ERROR_CODES,
  PASSWORD_MODES,
  RANDOM_LENGTH,
  RANDOM_SYMBOLS,
  WORD_COUNT,
  createCryptoRandomUint32,
  generateRandomPassword,
  generateWordPassword,
  prepareDictionary,
  validateRandomConfiguration,
  validateWordConfiguration,
} from './generator.js';
import {
  LANGUAGES,
  formatCharacterCount,
  formatText,
  getLanguage,
  resolveLanguage,
  text,
} from './i18n.js';
import { loadAllDictionaries } from './languages.js';
import { registerPwa } from './pwa.js';

const COPY_CONFIRMATION_MS = 4000;

function initialNumericSetting(value) {
  return { value, text: String(value) };
}

const state = {
  language: 'en',
  languages: null,
  mode: DEFAULTS.mode,
  settings: {
    words: {
      wordCount: initialNumericSetting(DEFAULTS.wordCount),
      digitsPerWord: initialNumericSetting(DEFAULTS.digitsPerWord),
    },
    random: {
      length: initialNumericSetting(DEFAULTS.length),
      includeSymbols: DEFAULTS.includeSymbols,
    },
  },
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
  modeWords: byId('mode-words'),
  modeRandom: byId('mode-random'),
  wordsSettings: byId('words-settings'),
  randomSettings: byId('random-settings'),
  wordCount: byId('word-count'),
  wordCountHelp: byId('word-count-help'),
  digitsPerWord: byId('digits-per-word'),
  digitsPerWordHelp: byId('digits-per-word-help'),
  randomLength: byId('random-length'),
  randomLengthHelp: byId('random-length-help'),
  includeSymbols: byId('include-symbols'),
  includeSymbolsHelp: byId('include-symbols-help'),
  settingsError: byId('settings-error'),
  passwordPanel: byId('password-panel'),
  password: byId('password'),
  characterCount: byId('character-count'),
  generate: byId('generate'),
  copy: byId('copy'),
  status: byId('status'),
  description: document.querySelector('meta[name="description"]'),
};

const SETTINGS_FIELDS = Object.freeze({
  wordCount: Object.freeze({
    control: elements.wordCount,
    helpId: 'word-count-help',
    helpElement: elements.wordCountHelp,
    labelKey: 'wordCountLabel',
    limits: WORD_COUNT,
  }),
  digitsPerWord: Object.freeze({
    control: elements.digitsPerWord,
    helpId: 'digits-per-word-help',
    helpElement: elements.digitsPerWordHelp,
    labelKey: 'digitsPerWordLabel',
    limits: DIGITS_PER_WORD,
  }),
  length: Object.freeze({
    control: elements.randomLength,
    helpId: 'random-length-help',
    helpElement: elements.randomLengthHelp,
    labelKey: 'lengthLabel',
    limits: RANDOM_LENGTH,
  }),
  includeSymbols: Object.freeze({
    control: elements.includeSymbols,
    helpId: 'include-symbols-help',
    helpElement: elements.includeSymbolsHelp,
    labelKey: 'includeSymbolsLabel',
  }),
});

const NUMERIC_FIELDS = Object.freeze([
  Object.freeze({ field: 'wordCount', mode: PASSWORD_MODES.WORDS, control: elements.wordCount }),
  Object.freeze({ field: 'digitsPerWord', mode: PASSWORD_MODES.WORDS, control: elements.digitsPerWord }),
  Object.freeze({ field: 'length', mode: PASSWORD_MODES.RANDOM, control: elements.randomLength }),
]);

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

function wordConfiguration() {
  return {
    wordCount: state.settings.words.wordCount.value,
    digitsPerWord: state.settings.words.digitsPerWord.value,
  };
}

function randomConfiguration() {
  return {
    length: state.settings.random.length.value,
    includeSymbols: state.settings.random.includeSymbols,
  };
}

function configurationForMode(mode) {
  return mode === PASSWORD_MODES.WORDS ? wordConfiguration() : randomConfiguration();
}

function configurationIssues() {
  return state.mode === PASSWORD_MODES.WORDS
    ? validateWordConfiguration(wordConfiguration())
    : validateRandomConfiguration(randomConfiguration());
}

function dictionaryForActiveLanguage() {
  return state.languages?.get(state.language) ?? null;
}

function updateControls() {
  const configurationValid = configurationIssues().length === 0;
  const dictionaryReady = state.mode !== PASSWORD_MODES.WORDS || dictionaryForActiveLanguage() !== null;
  const cryptoReady = state.cryptoAvailable !== false;

  elements.generate.disabled = !(configurationValid && dictionaryReady && cryptoReady);
  elements.copy.disabled = state.password === null;
}

function clearPassword() {
  state.password = null;
  elements.password.textContent = '';
  elements.characterCount.textContent = '';
  elements.passwordPanel.hidden = true;
}

function initializeSettingsControls() {
  elements.modeWords.value = PASSWORD_MODES.WORDS;
  elements.modeRandom.value = PASSWORD_MODES.RANDOM;

  for (const field of Object.values(SETTINGS_FIELDS)) {
    if (field.limits === undefined) {
      continue;
    }
    field.control.setAttribute('min', String(field.limits.min));
    field.control.setAttribute('max', String(field.limits.max));
    field.control.setAttribute('step', String(field.limits.step));
  }

  restoreCommittedSettingsToControls();
  updateModeVisibility();
}

/** Show committed values, discarding text that was never confirmed. */
function restoreCommittedSettingsToControls() {
  elements.wordCount.value = state.settings.words.wordCount.text;
  elements.digitsPerWord.value = state.settings.words.digitsPerWord.text;
  elements.randomLength.value = state.settings.random.length.text;
  elements.includeSymbols.checked = state.settings.random.includeSymbols;
}

function updateModeVisibility() {
  const showingWords = state.mode === PASSWORD_MODES.WORDS;
  elements.wordsSettings.hidden = !showingWords;
  elements.randomSettings.hidden = showingWords;
  elements.modeWords.checked = showingWords;
  elements.modeRandom.checked = !showingWords;
}

function renderHints() {
  const language = state.language;
  elements.wordCountHelp.textContent = formatText(language, 'wordCountHint', {
    min: WORD_COUNT.min,
    max: WORD_COUNT.max,
  });
  elements.digitsPerWordHelp.textContent = formatText(language, 'digitsPerWordHint', {
    min: DIGITS_PER_WORD.min,
    max: DIGITS_PER_WORD.max,
  });
  elements.randomLengthHelp.textContent = formatText(language, 'lengthHint', {
    min: RANDOM_LENGTH.min,
    max: RANDOM_LENGTH.max,
  });
  elements.includeSymbolsHelp.textContent = formatText(language, 'includeSymbolsHint', {
    count: RANDOM_SYMBOLS.length,
  });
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
  renderHints();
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

function resetSettingsAssociation() {
  for (const field of Object.values(SETTINGS_FIELDS)) {
    field.control.removeAttribute('aria-invalid');
    field.control.setAttribute('aria-describedby', field.helpId);
  }
}

function issueMessage(issue) {
  const language = state.language;
  if (issue.code === CONFIGURATION_ISSUES.TOO_MANY_NUMBERS) {
    const digits = state.settings.words.digitsPerWord.value;
    return formatText(language, 'tooManyNumbers', {
      digits,
      available: 10 ** digits,
    });
  }

  const field = SETTINGS_FIELDS[issue.field];
  if (field === undefined) {
    return text(language, 'configurationInvalid');
  }
  const fieldLabel = text(language, field.labelKey);

  switch (issue.code) {
    case CONFIGURATION_ISSUES.MISSING:
      return formatText(language, 'missingValue', { field: fieldLabel });
    case CONFIGURATION_ISSUES.NOT_INTEGER:
      return formatText(language, 'notInteger', { field: fieldLabel });
    case CONFIGURATION_ISSUES.OUT_OF_RANGE:
      return formatText(language, 'outOfRange', {
        field: fieldLabel,
        min: field.limits.min,
        max: field.limits.max,
      });
    default:
      return text(language, 'configurationInvalid');
  }
}

/**
 * Render errors for the active mode. Every invalid control references the
 * same visible, persistent error region, which is also the only live region
 * used for settings errors. No password ever enters this element.
 */
function renderConfigurationErrors(issues) {
  resetSettingsAssociation();

  if (issues.length === 0) {
    elements.settingsError.replaceChildren();
    elements.settingsError.hidden = true;
    return;
  }

  const invalidFields = new Set();
  const messages = [];
  const renderedGroups = new Set();

  for (const issue of issues) {
    invalidFields.add(issue.field);

    // The impossible combination is reported by two issues (one per field)
    // but must produce one understandable message.
    const group = issue.code === CONFIGURATION_ISSUES.TOO_MANY_NUMBERS ||
      issue.code === CONFIGURATION_ISSUES.NOT_BOOLEAN
      ? issue.code
      : `${issue.code}:${issue.field}`;
    if (renderedGroups.has(group)) {
      continue;
    }
    renderedGroups.add(group);
    messages.push(issueMessage(issue));
  }

  const list = document.createElement('ul');
  list.className = 'settings-error-list';
  for (const message of messages) {
    const item = document.createElement('li');
    item.textContent = message;
    list.append(item);
  }
  elements.settingsError.hidden = false;
  // Unhide before inserting the message so assistive technology observes a
  // live-region update rather than content added to a hidden element.
  elements.settingsError.replaceChildren(list);

  for (const fieldName of invalidFields) {
    const field = SETTINGS_FIELDS[fieldName];
    if (field === undefined) {
      continue;
    }
    field.control.setAttribute('aria-invalid', 'true');
    field.control.setAttribute('aria-describedby', `${field.helpId} settings-error`);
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
 * Replace the current password or invalidate it before any validation. Every
 * effective change advances the generation first, so a pending clipboard
 * outcome cannot be shown as the result of the new state.
 */
function replacePassword() {
  state.generation += 1;
  clearPassword();
  clearStatus();

  const issues = configurationIssues();
  renderConfigurationErrors(issues);
  if (issues.length !== 0) {
    updateControls();
    return false;
  }

  const activeMode = state.mode;
  let dictionary = null;
  if (activeMode === PASSWORD_MODES.WORDS) {
    dictionary = dictionaryForActiveLanguage();
    if (dictionary === null) {
      setStatus(text(state.language, 'dictionaryUnavailable'), 'error');
      updateControls();
      return false;
    }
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
    password = activeMode === PASSWORD_MODES.WORDS
      ? generateWordPassword(wordConfiguration(), dictionary, randomUint32)
      : generateRandomPassword(randomConfiguration(), randomUint32);
  } catch (error) {
    if (error?.code === ERROR_CODES.INVALID_DICTIONARY && activeMode === PASSWORD_MODES.WORDS) {
      state.languages.set(state.language, null);
      setStatus(text(state.language, 'dictionaryUnavailable'), 'error');
    } else if (error?.code === ERROR_CODES.CRYPTO_UNAVAILABLE) {
      state.cryptoAvailable = false;
      setStatus(text(state.language, 'cryptoUnavailable'), 'error');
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

function readNumericSetting(control) {
  const textValue = control.value;
  return {
    value: textValue === '' ? null : control.valueAsNumber,
    text: textValue,
  };
}

function commitNumericSetting(fieldName, control) {
  const next = readNumericSetting(control);
  const words = state.settings.words;
  const random = state.settings.random;
  const current = fieldName === 'wordCount' || fieldName === 'digitsPerWord'
    ? words[fieldName]
    : random[fieldName];

  if (Object.is(current.value, next.value)) {
    // A different spelling of the same numeric value is not a new parameter.
    // Keep the confirmed text in state without producing another password.
    current.text = next.text;
    return;
  }

  current.value = next.value;
  current.text = next.text;
  replacePassword();
}

function onNumericKeyDown(event, fieldName, control) {
  if (event.key !== 'Enter') {
    return;
  }
  event.preventDefault();
  commitNumericSetting(fieldName, control);
}

function onModeChange() {
  const selected = elements.modeRandom.checked
    ? PASSWORD_MODES.RANDOM
    : PASSWORD_MODES.WORDS;
  if (selected === state.mode) {
    return;
  }

  state.mode = selected;
  restoreCommittedSettingsToControls();
  updateModeVisibility();
  replacePassword();
}

function onSymbolsChange() {
  const includeSymbols = elements.includeSymbols.checked;
  if (includeSymbols === state.settings.random.includeSymbols) {
    return;
  }

  state.settings.random.includeSymbols = includeSymbols;
  replacePassword();
}

function onLanguageChange() {
  const requested = elements.language.value;
  if (requested === state.language || getLanguage(requested) === undefined) {
    elements.language.value = state.language;
    return;
  }
  applyLanguage(requested);
  replacePassword();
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

function showInitializationFailure() {
  elements.boot.hidden = true;
  elements.app.hidden = false;
  state.generation += 1;
  clearPassword();
  clearStatus();
  renderConfigurationErrors([]);
  setStatus(text(state.language, 'initializationFailed'), 'error');
  state.cryptoAvailable = false;
  updateControls();
}

async function start() {
  populateLanguageOptions();
  initializeSettingsControls();
  const initialLanguage = browserLanguage();
  applyLanguage(initialLanguage);
  elements.language.value = initialLanguage;

  elements.boot.hidden = false;
  elements.boot.setAttribute('aria-busy', 'true');

  state.languages = await prepareAllDictionaries();

  elements.boot.hidden = true;
  elements.boot.setAttribute('aria-busy', 'false');
  elements.app.hidden = false;

  for (const entry of NUMERIC_FIELDS) {
    entry.control.addEventListener('change', () => {
      commitNumericSetting(entry.field, entry.control);
    });
    entry.control.addEventListener('blur', () => {
      commitNumericSetting(entry.field, entry.control);
    });
    entry.control.addEventListener('keydown', (event) => {
      onNumericKeyDown(event, entry.field, entry.control);
    });
  }
  elements.modeWords.addEventListener('change', onModeChange);
  elements.modeRandom.addEventListener('change', onModeChange);
  elements.includeSymbols.addEventListener('change', onSymbolsChange);
  elements.language.addEventListener('change', onLanguageChange);
  elements.generate.addEventListener('click', () => {
    replacePassword();
  });
  elements.copy.addEventListener('click', () => {
    // Expected rejections are handled with generation/attempt guards inside.
    // This final catch prevents an unhandled rejection without a stale status.
    copyCurrentPassword().catch(() => {});
  });

  replacePassword();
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
