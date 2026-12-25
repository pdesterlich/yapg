import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ERROR_CODES,
  GenerationError,
  createCryptoRandomUint32,
  generatePassword,
  isPasswordValid,
  isPreparedDictionary,
  prepareDictionary,
  randomInt,
} from '../../js/generator.js';
import { makeDictionaryWords, valuesSource, webCryptoSource } from '../helpers.js';

const UINT32_RANGE = 0x1_0000_0000;

function expectGenerationError(action, code) {
  assert.throws(action, (error) => (
    error instanceof GenerationError && error.code === code && error.message === code
  ));
}

test('rejection sampling accepts, rejects, redraws and uses modulo only on accepted values', () => {
  const calls = [];
  const source = valuesSource([
    UINT32_RANGE - 1,
    0,
    2,
  ]);
  const wrapped = () => {
    calls.push('draw');
    return source();
  };

  assert.equal(randomInt(3, wrapped), 0);
  assert.equal(calls.length, 2);
  assert.equal(randomInt(3, wrapped), 2);
  assert.equal(calls.length, 3);
});

test('rejection sampling rejects the whole biased tail for n = 10', () => {
  assert.equal(randomInt(10, valuesSource([4294967289])), 9);
  assert.equal(randomInt(10, valuesSource([4294967290, 0])), 0);
  assert.equal(randomInt(10, valuesSource([4294967290, 4294967295, 0])), 0);
});

test('boundary domains n = 1 and n = 2^32 are valid', () => {
  assert.equal(randomInt(1, valuesSource([UINT32_RANGE - 1])), 0);
  assert.equal(randomInt(UINT32_RANGE, valuesSource([UINT32_RANGE - 1])), UINT32_RANGE - 1);
  assert.equal(randomInt(UINT32_RANGE, valuesSource([0])), 0);
});

test('invalid domains and invalid source values fail explicitly', () => {
  for (const domain of [0, -1, 1.5, Number.NaN, UINT32_RANGE + 1]) {
    assert.throws(() => randomInt(domain, () => 0));
  }
  assert.throws(() => randomInt(2, null), TypeError);
  expectGenerationError(
    () => randomInt(2, () => -1),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
  expectGenerationError(
    () => randomInt(2, () => UINT32_RANGE),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
  expectGenerationError(
    () => randomInt(2, () => 1.25),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
});

test('a source that never leaves the rejection tail fails instead of looping forever', () => {
  let calls = 0;
  expectGenerationError(
    () => randomInt(3, () => {
      calls += 1;
      return UINT32_RANGE - 1;
    }),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
  assert.equal(calls, 1024);
});

test('the crypto adapter calls getRandomValues as a method and returns uint32', () => {
  let receiver;
  let supplied;
  const fakeCrypto = {
    getRandomValues(array) {
      receiver = this;
      supplied = array;
      array[0] = 0xabcd1234;
      return array;
    },
  };
  const draw = createCryptoRandomUint32(fakeCrypto);
  assert.equal(draw(), 0xabcd1234);
  assert.equal(receiver, fakeCrypto);
  assert.ok(supplied instanceof Uint32Array);
  assert.equal(supplied.length, 1);
});

test('missing Web Crypto and a random-source exception have safe errors and no fallback', () => {
  for (const absent of [undefined, null, {}, { getRandomValues: 'nope' }]) {
    expectGenerationError(
      () => createCryptoRandomUint32(absent),
      ERROR_CODES.CRYPTO_UNAVAILABLE,
    );
  }
  const throwingCrypto = {
    getRandomValues() {
      throw new Error('hardware unavailable');
    },
  };
  const draw = createCryptoRandomUint32(throwingCrypto);
  expectGenerationError(draw, ERROR_CODES.RANDOM_SOURCE_FAILED);
});

test('dictionary preparation copies, freezes and rejects malformed lists', () => {
  const raw = makeDictionaryWords();
  const original = raw.slice();
  const prepared = prepareDictionary(raw);

  assert.equal(isPreparedDictionary(prepared), true);
  assert.equal(prepared.words.length, 2000);
  assert.ok(Object.isFrozen(prepared));
  assert.ok(Object.isFrozen(prepared.words));
  assert.deepEqual(raw, original);

  const mutations = [
    () => { 'use strict'; prepared.words[0] = 'cambiata'; },
    () => { prepared.words.push('aggiunta'); },
    () => { prepared.words.pop(); },
  ];
  for (const mutation of mutations) {
    assert.throws(mutation);
  }
});

test('invalid dictionaries are rejected before generation', () => {
  const base = makeDictionaryWords();
  const cases = [
    undefined,
    'not-an-array',
    base.slice(1),
    makeDictionaryWords(4001),
    [...base, base[0]],
    [...base.slice(1), 'Maiuscola'],
    [...base.slice(1), 'cort'],
    [...base.slice(1), 'con-spazio'],
    [...base.slice(1), 'accentoè'],
    [...base.slice(1), 'con_apice'],
    [...base.slice(1), 'parola\n'],
    [...base.slice(1), 'parola\r'],
    [...base.slice(1), 12345],
  ];
  for (const raw of cases) {
    expectGenerationError(() => prepareDictionary(raw), ERROR_CODES.INVALID_DICTIONARY);
  }
});

test('generation is deterministic with a controlled source and applies only the initial uppercase', () => {
  const words = makeDictionaryWords();
  words[0] = 'parolalunga';
  words[1] = 'secondaparola';
  const prepared = prepareDictionary(words);

  // Five accepted zero draws select dictionary entries 0..4. The digit
  // offsets 9 and 8 then select 9 and (after the swap) 0.
  const values = [0, 0, 0, 0, 0, 9, 8, 0, 0, 0];
  const password = generatePassword(prepared, valuesSource(values));

  assert.equal(password.split('-')[0], 'Parolalunga9');
  assert.equal(password.split('-')[1], 'Secondaparola0');
  assert.match(password, /^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$/);
  assert.equal(password.length, password.split('-').reduce((total, block) => total + block.length, 0) + 4);
  assert.equal(isPasswordValid(password, prepared), true);
});

test('generation does not mutate the dictionary and never selects a word or digit twice', () => {
  const raw = makeDictionaryWords(2500);
  const before = raw.slice();
  const prepared = prepareDictionary(raw);
  const generated = [];

  // The fixture source is deterministic, not a simulated secure RNG.
  let counter = 7;
  const controlled = () => {
    counter = (counter * 1664525 + 1013904223) % UINT32_RANGE;
    return counter;
  };

  for (let index = 0; index < 2000; index += 1) {
    const password = generatePassword(prepared, controlled);
    const blocks = password.split('-');
    const words = blocks.map((block) => block.slice(0, -1).toLowerCase());
    const digits = blocks.map((block) => block.at(-1));
    assert.equal(new Set(words).size, 5);
    assert.equal(new Set(digits).size, 5);
    assert.equal(isPasswordValid(password, prepared), true);
    generated.push(password);
  }

  assert.deepEqual(raw, before);
  assert.ok(generated.every((password) => typeof password === 'string'));
});

test('a long dictionary word is preserved without truncation', () => {
  const words = makeDictionaryWords();
  const longWord = 'a'.repeat(600);
  words[0] = longWord;
  const prepared = prepareDictionary(words);
  const password = generatePassword(prepared, valuesSource([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  const firstBlock = password.split('-')[0];

  assert.equal(firstBlock.length, 601);
  assert.equal(firstBlock, `A${longWord.slice(1)}0`);
  assert.equal(isPasswordValid(password, prepared), true);
});

test('full-string validation rejects a trailing newline and all other residue', () => {
  const prepared = prepareDictionary(makeDictionaryWords());
  const password = generatePassword(prepared, webCryptoSource());

  assert.equal(isPasswordValid(password, prepared), true);
  for (const residue of ['\n', '\r', '\r\n', ' ', '\t', 'x']) {
    assert.equal(isPasswordValid(password + residue, prepared), false);
    assert.equal(isPasswordValid(residue + password, prepared), false);
  }
  assert.equal(isPasswordValid(password.replace('-', '_'), prepared), false);
  assert.equal(isPasswordValid(password.toLowerCase(), prepared), false);
  assert.equal(isPasswordValid(`${password}-`, prepared), false);
});

test('validation checks word membership, word uniqueness, digit uniqueness and lowercase form', () => {
  const words = makeDictionaryWords();
  const prepared = prepareDictionary(words);
  const blocks = [0, 1, 2, 3, 4].map((index) => (
    words[index].charAt(0).toUpperCase() + words[index].slice(1)
  ));

  assert.equal(isPasswordValid(blocks.map((word, i) => `${word}${i}`).join('-'), prepared), true);
  assert.equal(isPasswordValid(blocks.map((word) => `${word}0`).join('-'), prepared), false);
  assert.equal(isPasswordValid([blocks[0], blocks[0], blocks[2], blocks[3], blocks[4]].map((word, i) => `${word}${i}`).join('-'), prepared), false);
  assert.equal(isPasswordValid(blocks.map((word, i) => `${word}${i}`).join('-').replace(blocks[0], 'Parolafinta'), prepared), false);
  assert.equal(isPasswordValid(blocks.map((word, i) => `${word}${i}`).join('-').replace(/^P/, 'p'), prepared), false);
  assert.equal(isPasswordValid(blocks.map((word, i) => `${word}${i}`).join('-') + '\n', prepared), false);
});

test('generation rejects a source failure and unprepared dictionaries without a fallback', () => {
  const prepared = prepareDictionary(makeDictionaryWords());
  expectGenerationError(() => prepareDictionary(makeDictionaryWords(10)), ERROR_CODES.INVALID_DICTIONARY);
  expectGenerationError(() => generatePassword(prepared, () => { throw new Error('source failed'); }), ERROR_CODES.RANDOM_SOURCE_FAILED);
  expectGenerationError(() => generatePassword(prepared.words, webCryptoSource()), ERROR_CODES.INVALID_DICTIONARY);
});

test('the validation API refuses non-strings and unprepared values', () => {
  const prepared = prepareDictionary(makeDictionaryWords());
  assert.equal(isPasswordValid(null, prepared), false);
  assert.equal(isPasswordValid(42, prepared), false);
  assert.equal(isPasswordValid('Aa...', prepared.words), false);
  assert.equal(isPreparedDictionary({ words: prepared.words }), false);
});
