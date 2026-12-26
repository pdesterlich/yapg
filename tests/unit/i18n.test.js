import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  MESSAGE_KEYS,
  SUPPORTED_LANGUAGE_CODES,
  formatCharacterCount,
  formatText,
  getLanguage,
  primaryLanguageCode,
  resolveLanguage,
  text,
} from '../../js/i18n.js';

test('the five supported languages and their autonyms are present', () => {
  assert.deepEqual(SUPPORTED_LANGUAGE_CODES, ['it', 'en', 'fr', 'de', 'es']);
  assert.deepEqual(LANGUAGES.map(({ name }) => name), ['Italiano', 'English', 'Français', 'Deutsch', 'Español']);
  assert.equal(DEFAULT_LANGUAGE, 'en');
});

test('each language supplies the same complete, non-empty message keys', () => {
  const reference = [...MESSAGE_KEYS].sort();
  for (const language of LANGUAGES) {
    assert.deepEqual(Object.keys(language.messages).filter((key) => key !== 'characterCount').sort(), reference);
    for (const key of reference) {
      assert.equal(typeof language.messages[key], 'string', `${language.code}.${key}`);
      assert.ok(language.messages[key].trim().length > 0, `${language.code}.${key}`);
    }
    assert.equal(typeof language.messages.characterCount.one, 'string');
    assert.equal(typeof language.messages.characterCount.other, 'string');
    assert.ok(language.messages.characterCount.one.includes('{count}'));
    assert.ok(language.messages.characterCount.other.includes('{count}'));
    assert.equal(text(language.code, 'generate').length > 0, true);
  }
});

test('page titles are localized and keep the exact lowercase yapg brand', () => {
  for (const language of LANGUAGES) {
    assert.match(language.messages.pageTitle, /^yapg — /);
    assert.equal(language.messages.pageTitle.includes('YAPG'), false);
    assert.equal(language.messages.pageTitle.includes('Yapg'), false);
  }
});

test('the interface no longer promises readable or five-word passwords', () => {
  for (const language of LANGUAGES) {
    const copy = [
      language.messages.pageTitle,
      language.messages.metaDescription,
      language.messages.heading,
    ].join(' ');
    assert.doesNotMatch(copy, /\breadable\b|\bfive (words|digits)\b/i, language.code);
  }
  assert.ok(MESSAGE_KEYS.includes('modeWords'));
  assert.ok(MESSAGE_KEYS.includes('modeRandom'));
  for (const key of [
    'settingsHeading',
    'wordCountLabel',
    'digitsPerWordLabel',
    'lengthLabel',
    'includeSymbolsLabel',
    'missingValue',
    'notInteger',
    'outOfRange',
    'tooManyNumbers',
    'configurationInvalid',
  ]) {
    assert.ok(MESSAGE_KEYS.includes(key), key);
  }
});

test('all languages use the same named placeholders and fill only controlled values', () => {
  const placeholders = (message) => [...message.matchAll(/\{([a-z]+)\}/g)]
    .map((match) => match[1])
    .sort();
  for (const key of MESSAGE_KEYS) {
    const reference = placeholders(text('en', key));
    for (const language of LANGUAGES) {
      assert.deepEqual(placeholders(language.messages[key]), reference, `${language.code}.${key}`);
    }
  }

  assert.equal(
    formatText('en', 'outOfRange', { field: 'Number of words', min: 1, max: 20 }),
    '“Number of words” must be between 1 and 20.',
  );
  assert.equal(
    formatText('it', 'tooManyNumbers', { available: 10 }),
    'Con il numero di cifre per parola selezionato sono disponibili 10 numeri distinti: riduci il numero di parole oppure aumenta le cifre per parola.',
  );
  assert.throws(() => formatText('it', 'generate', { field: {} }), TypeError);
  assert.throws(() => formatText('it', 'missingKey', {}), RangeError);
});

test('regional tags reduce to a supported primary code', () => {
  assert.equal(primaryLanguageCode('it-CH'), 'it');
  assert.equal(primaryLanguageCode('IT_it'), 'it');
  assert.equal(primaryLanguageCode('fr-CA'), 'fr');
  assert.equal(primaryLanguageCode('de-AT'), 'de');
  assert.equal(primaryLanguageCode('es-MX'), 'es');
  assert.equal(primaryLanguageCode('en-US'), 'en');
  assert.equal(primaryLanguageCode('EN'), 'en');
  assert.equal(primaryLanguageCode('pt-BR'), null);
  assert.equal(primaryLanguageCode(''), null);
  assert.equal(primaryLanguageCode(null), null);
  assert.equal(primaryLanguageCode(42), null);
});

test('browser language order is respected and English is the last-resort fallback', () => {
  assert.equal(resolveLanguage(['pt-BR', 'fr-CA', 'it'], 'de-DE'), 'fr');
  assert.equal(resolveLanguage(['pt-BR', 'ja'], 'es-ES'), 'es');
  assert.equal(resolveLanguage(['pt-BR', 'ja'], 'en-GB'), 'en');
  assert.equal(resolveLanguage(['pt-BR', 'ja'], 'de-DE'), 'de');
  assert.equal(resolveLanguage([], 'fr-FR'), 'fr');
  assert.equal(resolveLanguage(undefined, 'it-IT'), 'it');
  assert.equal(resolveLanguage([], undefined), 'en');
  assert.equal(resolveLanguage(['zz-ZZ'], 'zz-ZZ'), 'en');
  assert.equal(resolveLanguage(null, null), 'en');
});

test('language selection does not mutate the supplied preference array', () => {
  const preferences = ['pt-BR', 'it-CH', 'en'];
  const snapshot = preferences.slice();
  assert.equal(resolveLanguage(preferences, 'de'), 'it');
  assert.deepEqual(preferences, snapshot);
});

test('the count is localized and pluralized from the actual number', () => {
  assert.equal(formatCharacterCount('it', 1), '1 carattere');
  assert.equal(formatCharacterCount('it', 34), '34 caratteri');
  assert.equal(formatCharacterCount('en', 1), '1 character');
  assert.equal(formatCharacterCount('en', 34), '34 characters');
  assert.equal(formatCharacterCount('fr', 1), '1 caractère');
  assert.equal(formatCharacterCount('fr', 34), '34 caractères');
  assert.equal(formatCharacterCount('de', 1), '1 Zeichen');
  assert.equal(formatCharacterCount('de', 34), '34 Zeichen');
  assert.equal(formatCharacterCount('es', 1), '1 carácter');
  assert.equal(formatCharacterCount('es', 34), '34 caracteres');
  assert.equal(formatCharacterCount('it', 1200), '1200 caratteri');
});

test('unknown languages, message keys and invalid counts fail instead of showing another language', () => {
  assert.equal(getLanguage('pt'), undefined);
  assert.throws(() => text('pt', 'generate'), RangeError);
  assert.throws(() => text('it', 'missingKey'), RangeError);
  assert.throws(() => formatCharacterCount('pt', 1), RangeError);
  assert.throws(() => formatCharacterCount('it', -1), RangeError);
  assert.throws(() => formatCharacterCount('it', 1.5), RangeError);
});
