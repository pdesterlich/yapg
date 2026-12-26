import test from 'node:test';
import assert from 'node:assert/strict';

import {
  generateWordPassword,
  isWordPasswordValid,
  prepareDictionary,
} from '../../js/generator.js';
import { webCryptoSource } from '../helpers.js';

const DICTIONARIES = {
  it: (await import('../../dictionaries/it.js')).default,
  en: (await import('../../dictionaries/en.js')).default,
  fr: (await import('../../dictionaries/fr.js')).default,
  de: (await import('../../dictionaries/de.js')).default,
  es: (await import('../../dictionaries/es.js')).default,
};

const STRUCTURE = /^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$/;
const BLOCK = /^([A-Z])([a-z]{4,})([0-9])$/;
const MIN_LENGTH = 34;
const DEFAULT_WORDS = Object.freeze({ wordCount: 5, digitsPerWord: 1 });

/**
 * Deliberately independent property checker for generated passwords. It uses
 * the supplied rows instead of the generator's own membership structures.
 */
function assertGeneratedPassword(password, dictionary, language, iteration) {
  const label = `${language}, generation ${iteration}`;

  assert.equal(typeof password, 'string', label);
  assert.ok(password.length >= MIN_LENGTH, `${label}: minimum length`);
  assert.ok(password.trim() === password, `${label}: no surrounding whitespace`);
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, `${label}: only allowed characters`);

  const whole = STRUCTURE.exec(password);
  assert.ok(whole !== null && whole[0] === password, `${label}: full structural match`);
  assert.equal((password.match(/-/g) ?? []).length, 4, `${label}: four separators`);
  assert.equal(password.length, password.split('-').reduce((sum, block) => sum + block.length, 0) + 4, `${label}: literal count`);

  const blocks = password.split('-');
  assert.equal(blocks.length, 5, `${label}: five blocks`);

  const words = [];
  const digits = [];
  for (const block of blocks) {
    const parts = BLOCK.exec(block);
    assert.ok(parts !== null && parts[0] === block, `${label}: block format`);
    words.push(parts[1].toLowerCase() + parts[2]);
    digits.push(parts[3]);
    assert.ok(dictionary.has(parts[1].toLowerCase() + parts[2]), `${label}: dictionary membership`);
  }

  assert.equal(new Set(words).size, 5, `${label}: distinct words`);
  assert.equal(new Set(digits).size, 5, `${label}: distinct digits`);
  assert.equal([...new Set(digits)].every((digit) => '0123456789'.includes(digit)), true, `${label}: ASCII digits`);
}

test('the five dictionaries have valid, unique ASCII words in the required range', () => {
  assert.deepEqual(Object.keys(DICTIONARIES), ['it', 'en', 'fr', 'de', 'es']);

  for (const [language, words] of Object.entries(DICTIONARIES)) {
    assert.ok(Array.isArray(words), language);
    assert.ok(words.length >= 2000 && words.length <= 4000, `${language}: ${words.length} words`);
    assert.equal(new Set(words).size, words.length, `${language}: unique after normalisation`);

    for (const word of words) {
      assert.equal(typeof word, 'string', language);
      assert.match(word, /^[a-z]{5,}$/, language);
      assert.equal(word.trim(), word, language);
      assert.equal(/[\r\n\t ]/.test(word), false, language);
      assert.ok(word.length >= 5, language);
    }

    // Canonical data is stable and passes the runtime validator.
    const prepared = prepareDictionary(words);
    assert.equal(prepared.words.length, words.length, language);
    assert.deepEqual(prepared.words, words, language);
  }
});

test('the dictionaries retain long real entries without an artificial maximum', () => {
  // No artificial maximum length: the source lists include long words.
  for (const [language, words] of Object.entries(DICTIONARIES)) {
    assert.ok(words.some((word) => word.length >= 15), `${language}: long words retained`);
  }
});

test('ten thousand generated passwords per language satisfy all structural and data invariants', () => {
  const counts = { it: 10000, en: 10000, fr: 10000, de: 10000, es: 10000 };

  for (const [language, iterations] of Object.entries(counts)) {
    const words = DICTIONARIES[language];
    const wordSet = new Set(words);
    const prepared = prepareDictionary(words);
    const rawRandom = webCryptoSource();
    const digitsSeen = new Set();

    for (let index = 0; index < iterations; index += 1) {
      const password = generateWordPassword(DEFAULT_WORDS, prepared, rawRandom);
      assertGeneratedPassword(password, wordSet, language, index);
      assert.equal(
        isWordPasswordValid(password, DEFAULT_WORDS, prepared),
        true,
        `${language}, generation ${index}`,
      );

      const blocks = password.split('-');
      for (const block of blocks) {
        digitsSeen.add(block.at(-1));
      }
    }

    assert.equal(digitsSeen.size, 10, `${language}: both boundary digits exercised`);
    assert.equal(prepareDictionary(words).words.length, words.length, language);
  }
});
