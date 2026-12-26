import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONFIGURATION_ISSUES,
  DEFAULTS,
  DIGITS_PER_WORD,
  ERROR_CODES,
  GenerationError,
  PASSWORD_MODES,
  RANDOM_ALPHABET_WITHOUT_SYMBOLS,
  RANDOM_ALPHABET_WITH_SYMBOLS,
  RANDOM_LENGTH,
  RANDOM_SYMBOLS,
  WORD_COUNT,
  createCryptoRandomUint32,
  drawUniformSequence,
  generateRandomPassword,
  generateWordPassword,
  hasRequiredCharacterClasses,
  isPreparedDictionary,
  isRandomPasswordValid,
  isWordPasswordValid,
  prepareDictionary,
  randomInt,
  validateRandomConfiguration,
  validateWordConfiguration,
} from '../../js/generator.js';
import { makeDictionaryWords, valuesSource, webCryptoSource } from '../helpers.js';

const UINT32_RANGE = 0x1_0000_0000;
const DEFAULT_WORDS = Object.freeze({ wordCount: DEFAULTS.wordCount, digitsPerWord: DEFAULTS.digitsPerWord });

function expectGenerationError(action, code) {
  assert.throws(action, (error) => (
    error instanceof GenerationError && error.code === code && error.message === code
  ));
}

/** Independent format/data checks; never calls the module's validator. */
function assertWordPassword(password, configuration, dictionary) {
  const { wordCount, digitsPerWord } = configuration;
  const label = `W=${wordCount}, k=${digitsPerWord}`;
  assert.equal(typeof password, 'string', label);
  assert.equal(password.trim(), password, label);
  assert.equal((password.match(/-/g) ?? []).length, wordCount - 1, label);
  assert.equal(password.includes('\n'), false, label);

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
    assert.match(block, blockPattern, label);
    const number = block.slice(-digitsPerWord);
    const shownWord = block.slice(0, -digitsPerWord);
    const word = shownWord.charAt(0).toLowerCase() + shownWord.slice(1);
    assert.ok(dictionary.has(word), `${label}: dictionary membership`);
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
}

/** Independent character, class and length checks for the random mode. */
function assertRandomPassword(password, configuration) {
  const { length, includeSymbols } = configuration;
  const label = `L=${length}, symbols=${includeSymbols}`;
  const alphabet = includeSymbols
    ? RANDOM_ALPHABET_WITH_SYMBOLS
    : RANDOM_ALPHABET_WITHOUT_SYMBOLS;
  assert.equal(typeof password, 'string', label);
  assert.equal(password.length, length, label);
  for (const character of password) {
    assert.ok(alphabet.includes(character), `${label}: allowed character`);
  }
  assert.match(password, /[A-Z]/, `${label}: uppercase`);
  assert.match(password, /[a-z]/, `${label}: lowercase`);
  assert.match(password, /[0-9]/, `${label}: digit`);
  if (includeSymbols) {
    assert.ok([...password].some((character) => RANDOM_SYMBOLS.includes(character)), `${label}: symbol`);
  }
  assert.equal(/[\s\u0000-\u001f\u007f]/.test(password), false, label);
}

test('shared defaults, ranges, symbols and alphabet agree with the contract', () => {
  assert.deepEqual(PASSWORD_MODES, { WORDS: 'words', RANDOM: 'random' });
  assert.deepEqual(DEFAULTS, {
    mode: 'words',
    wordCount: 5,
    digitsPerWord: 1,
    length: 20,
    includeSymbols: true,
  });
  assert.equal(WORD_COUNT.min, 1);
  assert.equal(WORD_COUNT.max, 20);
  assert.equal(WORD_COUNT.step, 1);
  assert.equal(DIGITS_PER_WORD.min, 1);
  assert.equal(DIGITS_PER_WORD.max, 5);
  assert.equal(DIGITS_PER_WORD.step, 1);
  assert.equal(RANDOM_LENGTH.min, 8);
  assert.equal(RANDOM_LENGTH.max, 128);
  assert.equal(RANDOM_LENGTH.step, 1);
  assert.equal(RANDOM_SYMBOLS, '!@#$%^&*()-_=+[]{};:,.?/');
  assert.equal(RANDOM_SYMBOLS.length, 24);
  assert.equal(RANDOM_ALPHABET_WITHOUT_SYMBOLS.length, 62);
  assert.equal(RANDOM_ALPHABET_WITH_SYMBOLS.length, 86);
  assert.equal(new Set(RANDOM_ALPHABET_WITH_SYMBOLS).size, 86);
});

test('configuration validation rejects without rounding, clamping or coercion', () => {
  assert.deepEqual(validateWordConfiguration(DEFAULT_WORDS), []);
  assert.deepEqual(validateWordConfiguration({ wordCount: 1, digitsPerWord: 1 }), []);
  assert.deepEqual(validateWordConfiguration({ wordCount: 20, digitsPerWord: 5 }), []);
  assert.deepEqual(validateWordConfiguration({ wordCount: 10, digitsPerWord: 1 }), []);
  assert.deepEqual(validateWordConfiguration({ wordCount: 20, digitsPerWord: 2 }), []);

  for (const invalid of [0, 21, 1.5, '5', null, undefined, Number.NaN]) {
    const issues = validateWordConfiguration({ wordCount: invalid, digitsPerWord: 1 });
    assert.ok(issues.length >= 1, `wordCount ${String(invalid)}`);
    assert.ok(issues.some(({ field }) => field === 'wordCount'));
  }
  for (const invalid of [0, 6, 1.5, '1', null, undefined, Number.NaN]) {
    const issues = validateWordConfiguration({ wordCount: 5, digitsPerWord: invalid });
    assert.ok(issues.some(({ field }) => field === 'digitsPerWord'));
  }
  assert.deepEqual(validateWordConfiguration({ wordCount: 11, digitsPerWord: 1 }), [
    { field: 'wordCount', code: CONFIGURATION_ISSUES.TOO_MANY_NUMBERS },
    { field: 'digitsPerWord', code: CONFIGURATION_ISSUES.TOO_MANY_NUMBERS },
  ]);
  assert.deepEqual(validateWordConfiguration({ wordCount: 11, digitsPerWord: 2 }), []);

  const supplied = { wordCount: 11, digitsPerWord: 1 };
  const snapshot = { ...supplied };
  validateWordConfiguration(supplied);
  assert.deepEqual(supplied, snapshot);

  assert.deepEqual(validateRandomConfiguration({ length: 8, includeSymbols: false }), []);
  assert.deepEqual(validateRandomConfiguration({ length: 128, includeSymbols: true }), []);
  for (const invalid of [7, 129, 1.5, '20', null, undefined, Number.NaN]) {
    assert.ok(validateRandomConfiguration({ length: invalid, includeSymbols: true })
      .some(({ field }) => field === 'length'));
  }
  assert.deepEqual(validateRandomConfiguration({ length: 20, includeSymbols: 'yes' }), [
    { field: 'includeSymbols', code: CONFIGURATION_ISSUES.NOT_BOOLEAN },
  ]);
});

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

test('invalid dictionaries are rejected before word generation', () => {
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

test('word generation is deterministic with a controlled source, pads numbers and keeps the initial uppercase', () => {
  const raw = makeDictionaryWords();
  const prepared = prepareDictionary(raw);

  const one = generateWordPassword({ wordCount: 1, digitsPerWord: 1 }, prepared, valuesSource([0, 9]));
  assert.equal(one, `${raw[0].charAt(0).toUpperCase()}${raw[0].slice(1)}9`);
  assert.equal(one.includes('-'), false);
  assert.equal(isWordPasswordValid(one, { wordCount: 1, digitsPerWord: 1 }, prepared), true);
  assertWordPassword(one, { wordCount: 1, digitsPerWord: 1 }, new Set(raw));

  const two = generateWordPassword({ wordCount: 2, digitsPerWord: 2 }, prepared, valuesSource([0, 0, 42, 0]));
  assert.equal(two.split('-')[0].endsWith('42'), true);
  assert.equal(two.split('-')[1].endsWith('01'), true);
  assert.equal(isWordPasswordValid(two, { wordCount: 2, digitsPerWord: 2 }, prepared), true);
  assertWordPassword(two, { wordCount: 2, digitsPerWord: 2 }, new Set(raw));

  const zeros = generateWordPassword({ wordCount: 1, digitsPerWord: 2 }, prepared, valuesSource([0, 0]));
  assert.equal(zeros.endsWith('00'), true);
  assert.equal(isWordPasswordValid(zeros, { wordCount: 1, digitsPerWord: 2 }, prepared), true);

  assert.equal(isWordPasswordValid('Aa000', { wordCount: 1, digitsPerWord: 5 }, prepared), false);
});

test('repeated digits are allowed while repeated complete numbers are rejected', () => {
  const raw = makeDictionaryWords();
  const prepared = prepareDictionary(raw);
  const blocks = [0, 1, 2].map((index) => (
    raw[index].charAt(0).toUpperCase() + raw[index].slice(1)
  ));

  // Independent, illustrative blocks: the digits repeat inside a number and
  // across different numbers, but the complete two-digit sequences differ.
  const valid = [`${blocks[0]}22`, `${blocks[1]}21`, `${blocks[2]}12`].join('-');
  assert.equal(isWordPasswordValid(valid, { wordCount: 3, digitsPerWord: 2 }, prepared), true);
  assertWordPassword(valid, { wordCount: 3, digitsPerWord: 2 }, new Set(raw));

  const collision = [`${blocks[0]}21`, `${blocks[1]}21`, `${blocks[2]}12`].join('-');
  assert.equal(isWordPasswordValid(collision, { wordCount: 3, digitsPerWord: 2 }, prepared), false);
});

test('the range boundaries produce valid passwords and the only impossible allowed combination is rejected', () => {
  const raw = makeDictionaryWords();
  const prepared = prepareDictionary(raw);
  const set = new Set(raw);
  const configurations = [
    { wordCount: 1, digitsPerWord: 1 },
    { wordCount: 1, digitsPerWord: 5 },
    { wordCount: 10, digitsPerWord: 1 },
    { wordCount: 20, digitsPerWord: 2 },
    { wordCount: 20, digitsPerWord: 5 },
  ];

  for (const configuration of configurations) {
    for (let iteration = 0; iteration < 20; iteration += 1) {
      const password = generateWordPassword(configuration, prepared, webCryptoSource());
      assertWordPassword(password, configuration, set);
      assert.equal(isWordPasswordValid(password, configuration, prepared), true);
      assert.equal(password.split('-').length, configuration.wordCount);
    }
  }

  let calls = 0;
  expectGenerationError(() => generateWordPassword(
    { wordCount: 20, digitsPerWord: 1 },
    prepared,
    () => {
      calls += 1;
      return 0;
    },
  ), ERROR_CODES.INVALID_CONFIGURATION);
  assert.equal(calls, 0);
});

test('generation does not mutate the dictionary and never selects a word or number twice', () => {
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
    const password = generateWordPassword(DEFAULT_WORDS, prepared, controlled);
    assertWordPassword(password, DEFAULT_WORDS, new Set(raw));
    assert.equal(isWordPasswordValid(password, DEFAULT_WORDS, prepared), true);
    generated.push(password);
  }

  assert.deepEqual(raw, before);
  assert.equal(prepared.words.length, raw.length);
  assert.ok(generated.every((password) => typeof password === 'string'));
});

test('a long dictionary word is preserved without truncation', () => {
  const words = makeDictionaryWords();
  const longWord = 'a'.repeat(600);
  words[0] = longWord;
  const prepared = prepareDictionary(words);
  const password = generateWordPassword(
    { wordCount: 1, digitsPerWord: 1 },
    prepared,
    valuesSource([0, 0]),
  );

  assert.equal(password.length, 601);
  assert.equal(password, `A${longWord.slice(1)}0`);
  assert.equal(isWordPasswordValid(password, { wordCount: 1, digitsPerWord: 1 }, prepared), true);
});

test('full-string validation rejects trailing newlines, residue and structurally different values', () => {
  const prepared = prepareDictionary(makeDictionaryWords());
  const configuration = { wordCount: 2, digitsPerWord: 2 };
  const password = generateWordPassword(configuration, prepared, webCryptoSource());

  assert.equal(isWordPasswordValid(password, configuration, prepared), true);
  for (const residue of ['\n', '\r', '\r\n', ' ', '\t', 'x']) {
    assert.equal(isWordPasswordValid(password + residue, configuration, prepared), false);
    assert.equal(isWordPasswordValid(residue + password, configuration, prepared), false);
  }
  assert.equal(isWordPasswordValid(password.replace('-', '_'), configuration, prepared), false);
  assert.equal(isWordPasswordValid(password.toLowerCase(), configuration, prepared), false);
  assert.equal(isWordPasswordValid(`${password}-`, configuration, prepared), false);
  assert.equal(isWordPasswordValid(password, { wordCount: 2, digitsPerWord: 1 }, prepared), false);
  assert.equal(isWordPasswordValid(password, { wordCount: 1, digitsPerWord: 2 }, prepared), false);
});

test('validation checks membership, both uniqueness constraints and number width independently', () => {
  const raw = makeDictionaryWords();
  const prepared = prepareDictionary(raw);
  const configuration = { wordCount: 3, digitsPerWord: 2 };
  const blocks = [0, 1, 2].map((index) => (
    raw[index].charAt(0).toUpperCase() + raw[index].slice(1)
  ));
  const valid = blocks.map((word, index) => `${word}0${index + 1}`).join('-');

  assert.equal(isWordPasswordValid(valid, configuration, prepared), true);
  assert.equal(isWordPasswordValid(blocks.map((word) => `${word}21`).join('-'), configuration, prepared), false);
  assert.equal(isWordPasswordValid([blocks[0], blocks[0], blocks[2]].map((word, index) => `${word}0${index + 3}`).join('-'), configuration, prepared), false);
  assert.equal(isWordPasswordValid(valid.replace(blocks[0], 'Parolafinta'), configuration, prepared), false);
  assert.equal(isWordPasswordValid(valid.replace(/^P/, 'p'), configuration, prepared), false);
  assert.equal(isWordPasswordValid(blocks.map((word, index) => `${word}${index + 1}`).join('-'), configuration, prepared), false);
});

test('random mode generates exact alphabets and required classes at both length limits', () => {
  for (const length of [RANDOM_LENGTH.min, RANDOM_LENGTH.max]) {
    for (const includeSymbols of [false, true]) {
      const configuration = { length, includeSymbols };
      for (let iteration = 0; iteration < 300; iteration += 1) {
        const password = generateRandomPassword(configuration, webCryptoSource());
        assertRandomPassword(password, configuration);
        assert.equal(isRandomPasswordValid(password, configuration), true);
      }
    }
  }
});

test('classes, not every available symbol, are required and repetitions are allowed', () => {
  assert.equal(hasRequiredCharacterClasses('Aa0', false), true);
  assert.equal(hasRequiredCharacterClasses('Aa0', true), false);
  assert.equal(hasRequiredCharacterClasses('Aa0!', true), true);
  assert.equal(hasRequiredCharacterClasses('Aa0!!!!', false), true);
  assert.equal(hasRequiredCharacterClasses('Aa0!!!!', true), true);
  assert.equal(hasRequiredCharacterClasses('Aa0 ', false), true);
  assert.equal(hasRequiredCharacterClasses('Aa0 ' , true), false);

  const repeated = 'A'.repeat(40) + 'a'.repeat(40) + '0'.repeat(20) + '!'.repeat(28);
  assert.equal(repeated.length, 128);
  assert.equal(isRandomPasswordValid(repeated, { length: 128, includeSymbols: true }), true);
  assert.equal([...new Set(repeated)].some((character) => RANDOM_SYMBOLS.includes(character) && character !== '!'), false);

  assert.equal(isRandomPasswordValid('Aa0!Aa0!', { length: 8, includeSymbols: true }), true);
  assert.equal(isRandomPasswordValid('Aa0!Aa0!', { length: 8, includeSymbols: false }), false);
  assert.equal(isRandomPasswordValid('Aa0Aa0AA', { length: 8, includeSymbols: false }), true);
  assert.equal(isRandomPasswordValid('Aa0Aa0AA', { length: 8, includeSymbols: true }), false);
  assert.equal(isRandomPasswordValid('Aa0 Aa0A', { length: 8, includeSymbols: false }), false);
  assert.equal(isRandomPasswordValid('A0A0A0A0', { length: 8, includeSymbols: false }), false);
});

test('a random sequence missing a class is discarded whole and redrawn from the start', () => {
  const calls = [];
  const source = valuesSource([
    // No lowercase, no digit: rejected although it contains uppercase.
    0, 0, 0, 0, 0, 0, 0, 0,
    // A, a, 0, !, A, a, 0, A: complete sequence for the mode with symbols.
    0, 26, 52, 62, 0, 26, 52, 0,
  ]);
  const wrapped = () => {
    const value = source();
    calls.push(value);
    return value;
  };

  const password = generateRandomPassword({ length: 8, includeSymbols: true }, wrapped);
  assert.equal(password, 'Aa0!Aa0A');
  assert.equal(calls.length, 16);

  const noSymbolCalls = [];
  const noSymbolSource = valuesSource([
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 26, 52, 0, 26, 52, 0, 0,
  ]);
  const noSymbolPassword = generateRandomPassword({ length: 8, includeSymbols: false }, () => {
    const value = noSymbolSource();
    noSymbolCalls.push(value);
    return value;
  });
  assert.equal(noSymbolPassword, 'Aa0Aa0AA');
  assert.equal(noSymbolCalls.length, 16);
});

test('a source that only yields incomplete random sequences fails without returning a repaired candidate', () => {
  let calls = 0;
  expectGenerationError(() => generateRandomPassword({ length: 8, includeSymbols: true }, () => {
    calls += 1;
    return 0;
  }), ERROR_CODES.GENERATION_FAILED);
  assert.equal(calls, 8 * 1024);
});

test('all equally probable index tuples map to complete valid sequences exactly once', () => {
  function enumerate(length, alphabet, includeSymbols, visit) {
    const positions = Array(length).fill(0);
    function walk(position) {
      if (position === length) {
        visit([...positions]);
        return;
      }
      for (let index = 0; index < alphabet.length; index += 1) {
        positions[position] = index;
        walk(position + 1);
      }
    }
    walk(0);
  }

  for (const sample of [
    { alphabet: 'Aa0', includeSymbols: false, expected: 36 },
    { alphabet: 'Aa0!', includeSymbols: true, expected: 24 },
  ]) {
    const counts = new Map();
    enumerate(4, sample.alphabet, sample.includeSymbols, (indices) => {
      const calls = [];
      const sequence = drawUniformSequence(4, sample.alphabet, () => {
        const index = indices[calls.length];
        calls.push(index);
        return index;
      });
      assert.equal(calls.length, 4);
      if (hasRequiredCharacterClasses(sequence, sample.includeSymbols)) {
        counts.set(sequence, (counts.get(sequence) ?? 0) + 1);
      }
    });

    assert.equal(counts.size, sample.expected);
    assert.ok([...counts.values()].every((count) => count === 1));
  }
});

test('drawUniformSequence and random validation refuse invalid domains and inputs', () => {
  assert.throws(() => drawUniformSequence(0, 'abc', () => 0), TypeError);
  assert.throws(() => drawUniformSequence(2, '', () => 0), TypeError);
  assert.throws(() => drawUniformSequence(2, 'aa', () => 0), TypeError);
  assert.throws(() => drawUniformSequence(2, 'ab', null), TypeError);
  assert.equal(isRandomPasswordValid(null, { length: 8, includeSymbols: false }), false);
  assert.equal(isRandomPasswordValid('Aa0Aa0AA', { length: 8, includeSymbols: 'no' }), false);
  assert.equal(hasRequiredCharacterClasses(null, false), false);
});

test('generation rejects invalid configuration, source failures and unprepared dictionaries without a fallback', () => {
  const prepared = prepareDictionary(makeDictionaryWords());

  expectGenerationError(
    () => prepareDictionary(makeDictionaryWords(10)),
    ERROR_CODES.INVALID_DICTIONARY,
  );
  expectGenerationError(
    () => generateWordPassword(DEFAULT_WORDS, prepared, () => { throw new Error('source failed'); }),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
  expectGenerationError(
    () => generateWordPassword(DEFAULT_WORDS, prepared.words, webCryptoSource()),
    ERROR_CODES.INVALID_DICTIONARY,
  );
  expectGenerationError(
    () => generateWordPassword({ wordCount: 11, digitsPerWord: 1 }, prepared, webCryptoSource()),
    ERROR_CODES.INVALID_CONFIGURATION,
  );
  expectGenerationError(
    () => generateRandomPassword({ length: 7, includeSymbols: false }, () => { throw new Error('must not run'); }),
    ERROR_CODES.INVALID_CONFIGURATION,
  );
  expectGenerationError(
    () => generateRandomPassword({ length: 8, includeSymbols: false }, () => { throw new Error('source failed'); }),
    ERROR_CODES.RANDOM_SOURCE_FAILED,
  );
});

test('the validation API refuses non-strings and unprepared values', () => {
  const prepared = prepareDictionary(makeDictionaryWords());
  assert.equal(isWordPasswordValid(null, DEFAULT_WORDS, prepared), false);
  assert.equal(isWordPasswordValid(42, DEFAULT_WORDS, prepared), false);
  assert.equal(isWordPasswordValid('Aa...', DEFAULT_WORDS, prepared.words), false);
  assert.equal(isPreparedDictionary({ words: prepared.words }), false);
});
