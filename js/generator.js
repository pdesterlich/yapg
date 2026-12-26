/**
 * Pure password-generation definitions and primitives for yapg.
 *
 * Production randomness must come from a Web Crypto adapter created by
 * createCryptoRandomUint32(). Functions that draw values accept a source only
 * so tests can supply controlled uint32 values. This module owns the shared
 * limits, defaults, alphabets and validation rules used by the interface; it
 * has no DOM, language or application-state dependency.
 */

const UINT32_RANGE = 0x1_0000_0000;
const MIN_WORD_LENGTH = 5;
const WORD_PATTERN = /^[a-z]{5,}$/;
const SHOWN_WORD_PATTERN = /^[A-Z][a-z]{4,}$/;
const DIGITS_PATTERN = /^[0-9]+$/;
const MAX_UNIFORM_ATTEMPTS = 1024;
const MAX_SEQUENCE_ATTEMPTS = 1024;

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';

/** The only two generation modes. They are also the values of the radios. */
export const PASSWORD_MODES = Object.freeze({
  WORDS: 'words',
  RANDOM: 'random',
});

/** Shared numeric controls. Defaults, attributes and hints derive from these. */
export const WORD_COUNT = Object.freeze({
  min: 1,
  max: 20,
  step: 1,
  defaultValue: 5,
});

export const DIGITS_PER_WORD = Object.freeze({
  min: 1,
  max: 5,
  step: 1,
  defaultValue: 1,
});

export const RANDOM_LENGTH = Object.freeze({
  min: 8,
  max: 128,
  step: 1,
  defaultValue: 20,
});

export const DEFAULT_INCLUDE_SYMBOLS = true;

export const DEFAULTS = Object.freeze({
  mode: PASSWORD_MODES.WORDS,
  wordCount: WORD_COUNT.defaultValue,
  digitsPerWord: DIGITS_PER_WORD.defaultValue,
  length: RANDOM_LENGTH.defaultValue,
  includeSymbols: DEFAULT_INCLUDE_SYMBOLS,
});

/** Exactly these 24 ASCII characters are added when symbols are enabled. */
export const RANDOM_SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
export const RANDOM_ALPHABET_WITHOUT_SYMBOLS = UPPERCASE + LOWERCASE + DIGITS;
export const RANDOM_ALPHABET_WITH_SYMBOLS = RANDOM_ALPHABET_WITHOUT_SYMBOLS + RANDOM_SYMBOLS;

/** Error codes safe to expose to the interface; they never contain a password. */
export const ERROR_CODES = Object.freeze({
  INVALID_CONFIGURATION: 'INVALID_CONFIGURATION',
  INVALID_DICTIONARY: 'INVALID_DICTIONARY',
  CRYPTO_UNAVAILABLE: 'CRYPTO_UNAVAILABLE',
  RANDOM_SOURCE_FAILED: 'RANDOM_SOURCE_FAILED',
  GENERATION_FAILED: 'GENERATION_FAILED',
});

/** Rejection reasons for a numeric control; the interface supplies the text. */
export const CONFIGURATION_ISSUES = Object.freeze({
  MISSING: 'MISSING',
  NOT_INTEGER: 'NOT_INTEGER',
  OUT_OF_RANGE: 'OUT_OF_RANGE',
  TOO_MANY_NUMBERS: 'TOO_MANY_NUMBERS',
  NOT_BOOLEAN: 'NOT_BOOLEAN',
});

export class GenerationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'GenerationError';
    this.code = code;
  }
}

// The lookup set stays private so callers cannot mutate the validated data.
const preparedLookups = new WeakMap();

function fail(code) {
  throw new GenerationError(code);
}

function configurationIssue(field, code) {
  return Object.freeze({ field, code });
}

function integerIssue(value, limits) {
  if (value === null || value === undefined) {
    return CONFIGURATION_ISSUES.MISSING;
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return CONFIGURATION_ISSUES.NOT_INTEGER;
  }
  if (value < limits.min || value > limits.max) {
    return CONFIGURATION_ISSUES.OUT_OF_RANGE;
  }
  return null;
}

/**
 * Validate without coercing, clamping or substituting any value. An impossible
 * word configuration marks both fields because either one can resolve it.
 */
export function validateWordConfiguration(configuration) {
  const source = configuration !== null && typeof configuration === 'object'
    ? configuration
    : {};
  const issues = [];
  const wordCountIssue = integerIssue(source.wordCount, WORD_COUNT);
  const digitsIssue = integerIssue(source.digitsPerWord, DIGITS_PER_WORD);

  if (wordCountIssue !== null) {
    issues.push(configurationIssue('wordCount', wordCountIssue));
  }
  if (digitsIssue !== null) {
    issues.push(configurationIssue('digitsPerWord', digitsIssue));
  }
  if (wordCountIssue === null && digitsIssue === null) {
    const availableNumbers = 10 ** source.digitsPerWord;
    if (source.wordCount > availableNumbers) {
      issues.push(configurationIssue('wordCount', CONFIGURATION_ISSUES.TOO_MANY_NUMBERS));
      issues.push(configurationIssue('digitsPerWord', CONFIGURATION_ISSUES.TOO_MANY_NUMBERS));
    }
  }

  return Object.freeze(issues);
}

export function validateRandomConfiguration(configuration) {
  const source = configuration !== null && typeof configuration === 'object'
    ? configuration
    : {};
  const issues = [];
  const lengthIssue = integerIssue(source.length, RANDOM_LENGTH);

  if (lengthIssue !== null) {
    issues.push(configurationIssue('length', lengthIssue));
  }
  if (typeof source.includeSymbols !== 'boolean') {
    issues.push(configurationIssue('includeSymbols', CONFIGURATION_ISSUES.NOT_BOOLEAN));
  }

  return Object.freeze(issues);
}

/**
 * Validate and copy a dictionary once. The original array is never modified.
 * Invalid input throws an error whose code is safe for the interface.
 */
export function prepareDictionary(rawWords) {
  if (!Array.isArray(rawWords) || rawWords.length < 2000 || rawWords.length > 4000) {
    fail(ERROR_CODES.INVALID_DICTIONARY);
  }

  const words = [];
  const lookup = new Set();

  for (let index = 0; index < rawWords.length; index += 1) {
    const word = rawWords[index];
    const whole = typeof word === 'string' ? WORD_PATTERN.exec(word) : null;
    if (
      typeof word !== 'string' ||
      word.length < MIN_WORD_LENGTH ||
      whole === null ||
      whole[0] !== word ||
      lookup.has(word)
    ) {
      fail(ERROR_CODES.INVALID_DICTIONARY);
    }
    lookup.add(word);
    words.push(word);
  }

  const frozenWords = Object.freeze(words);
  const prepared = Object.freeze({ words: frozenWords });
  preparedLookups.set(prepared, lookup);
  return prepared;
}

export function isPreparedDictionary(value) {
  return typeof value === 'object' && value !== null && preparedLookups.has(value);
}

/**
 * Convert a Crypto-like object into a source that yields one uint32 at a time.
 * getRandomValues is called as a method, as required by the Web Crypto API.
 * There is deliberately no fallback to another randomness source.
 */
export function createCryptoRandomUint32(cryptoImpl) {
  if (
    typeof cryptoImpl !== 'object' ||
    cryptoImpl === null ||
    typeof cryptoImpl.getRandomValues !== 'function'
  ) {
    fail(ERROR_CODES.CRYPTO_UNAVAILABLE);
  }

  // Capture the method's required receiver without ever unserialising secrets.
  const getRandomValues = cryptoImpl.getRandomValues;

  return function cryptoRandomUint32() {
    const values = new Uint32Array(1);
    try {
      // Web Crypto requires the Crypto object as receiver in real browsers.
      getRandomValues.call(cryptoImpl, values);
    } catch {
      fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
    }
    return values[0];
  };
}

/**
 * Uniform integer in [0, n), using rejection sampling over a uint32 draw.
 * Invalid domains throw TypeError/RangeError; random failures use error codes.
 */
export function randomInt(n, randomUint32) {
  if (typeof n !== 'number' || !Number.isInteger(n)) {
    throw new TypeError('n must be an integer');
  }
  if (n < 1 || n > UINT32_RANGE) {
    throw new RangeError('n must be in the range 1..2^32');
  }
  if (typeof randomUint32 !== 'function') {
    throw new TypeError('randomUint32 must be a function');
  }

  const limit = Math.floor(UINT32_RANGE / n) * n;

  for (let attempt = 0; attempt < MAX_UNIFORM_ATTEMPTS; attempt += 1) {
    let value;
    try {
      value = randomUint32();
    } catch {
      fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
    }
    if (!Number.isInteger(value) || value < 0 || value >= UINT32_RANGE) {
      fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
    }
    if (value < limit) {
      return value % n;
    }
  }

  fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
}

function pickDistinct(items, count, randomUint32) {
  const pool = items.slice();

  for (let position = 0; position < count; position += 1) {
    const offset = randomInt(pool.length - position, randomUint32);
    const chosen = position + offset;
    const held = pool[position];
    pool[position] = pool[chosen];
    pool[chosen] = held;
  }

  return pool.slice(0, count);
}

/**
 * Draw a uniformly indexed sequence from the supplied alphabet. This lower
 * level primitive contains no class handling; the mode-specific generator
 * either accepts the entire sequence or discards it and starts again.
 */
export function drawUniformSequence(length, alphabet, randomUint32) {
  if (typeof length !== 'number' || !Number.isInteger(length) || length < 1) {
    throw new TypeError('length must be a positive integer');
  }
  if (
    typeof alphabet !== 'string' ||
    alphabet.length === 0 ||
    new Set(alphabet).size !== alphabet.length
  ) {
    throw new TypeError('alphabet must be a non-empty string of unique characters');
  }
  if (typeof randomUint32 !== 'function') {
    throw new TypeError('randomUint32 must be a function');
  }

  let sequence = '';
  for (let position = 0; position < length; position += 1) {
    sequence += alphabet.charAt(randomInt(alphabet.length, randomUint32));
  }
  return sequence;
}

/**
 * Check classes, not the presence of individual symbols. Repetitions inside a
 * sequence do not change the answer.
 */
export function hasRequiredCharacterClasses(sequence, includeSymbols) {
  if (typeof sequence !== 'string' || typeof includeSymbols !== 'boolean') {
    return false;
  }

  let hasUppercase = false;
  let hasLowercase = false;
  let hasDigit = false;
  let hasSymbol = false;

  for (const character of sequence) {
    if (UPPERCASE.includes(character)) {
      hasUppercase = true;
    } else if (LOWERCASE.includes(character)) {
      hasLowercase = true;
    } else if (DIGITS.includes(character)) {
      hasDigit = true;
    } else if (RANDOM_SYMBOLS.includes(character)) {
      hasSymbol = true;
    }
  }

  return hasUppercase && hasLowercase && hasDigit && (!includeSymbols || hasSymbol);
}

/**
 * Generate one word-mode password from a previously validated dictionary.
 * Word and number draws are separate, ordered draws without replacement.
 * Only the initial letter of each canonical word is uppercased.
 */
export function generateWordPassword(configuration, prepared, randomUint32) {
  if (validateWordConfiguration(configuration).length !== 0) {
    fail(ERROR_CODES.INVALID_CONFIGURATION);
  }
  if (!isPreparedDictionary(prepared)) {
    fail(ERROR_CODES.INVALID_DICTIONARY);
  }
  if (typeof randomUint32 !== 'function') {
    fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
  }

  const { wordCount, digitsPerWord } = configuration;
  if (wordCount > prepared.words.length) {
    fail(ERROR_CODES.INVALID_DICTIONARY);
  }

  const words = pickDistinct(prepared.words, wordCount, randomUint32);
  const availableNumbers = 10 ** digitsPerWord;
  const numberPool = Array.from({ length: availableNumbers }, (_, value) => value);
  const numbers = pickDistinct(numberPool, wordCount, randomUint32);

  const blocks = words.map((word, index) => (
    word.charAt(0).toUpperCase() +
    word.slice(1) +
    String(numbers[index]).padStart(digitsPerWord, '0')
  ));
  const password = blocks.join('-');

  if (!isWordPasswordValid(password, configuration, prepared)) {
    fail(ERROR_CODES.GENERATION_FAILED);
  }

  return password;
}

/**
 * Validate a complete word-mode password. The structural expression is only
 * one check: the whole string, dictionary membership, fixed-width numbers and
 * both kinds of uniqueness are checked separately, then the string is rebuilt
 * from its recognized parts to reject any residue.
 */
export function isWordPasswordValid(password, configuration, prepared) {
  if (typeof password !== 'string' || !isPreparedDictionary(prepared)) {
    return false;
  }
  if (validateWordConfiguration(configuration).length !== 0) {
    return false;
  }

  const { wordCount, digitsPerWord } = configuration;
  const blockExpression = `[A-Z][a-z]{4,}[0-9]{${digitsPerWord}}`;
  const wholePattern = new RegExp(
    `^${blockExpression}(?:-${blockExpression}){${wordCount - 1}}$`,
  );
  const whole = wholePattern.exec(password);
  if (whole === null || whole[0] !== password) {
    return false;
  }

  const blocks = password.split('-');
  if (blocks.length !== wordCount) {
    return false;
  }
  const hyphenCount = password.length - password.replaceAll('-', '').length;
  if (hyphenCount !== wordCount - 1) {
    return false;
  }

  const lookup = preparedLookups.get(prepared);
  const words = new Set();
  const numbers = new Set();
  let expectedLength = wordCount - 1;

  for (const block of blocks) {
    const number = block.slice(-digitsPerWord);
    const shownWord = block.slice(0, -digitsPerWord);
    if (
      !SHOWN_WORD_PATTERN.test(shownWord) ||
      shownWord.length < MIN_WORD_LENGTH ||
      !DIGITS_PATTERN.test(number) ||
      number.length !== digitsPerWord
    ) {
      return false;
    }

    const canonicalWord = shownWord.charAt(0).toLowerCase() + shownWord.slice(1);
    if (!lookup.has(canonicalWord)) {
      return false;
    }
    words.add(canonicalWord);
    numbers.add(number);
    expectedLength += shownWord.length + number.length;
  }

  if (words.size !== wordCount || numbers.size !== wordCount) {
    return false;
  }
  if (password.length !== expectedLength) {
    return false;
  }

  const rebuilt = blocks.map((block) => {
    const number = block.slice(-digitsPerWord);
    const shownWord = block.slice(0, -digitsPerWord);
    return shownWord.charAt(0) + shownWord.slice(1) + number;
  }).join('-');
  return rebuilt === password;
}

/**
 * Generate one random-character password. Each attempt samples the complete
 * sequence uniformly. A sequence missing a required class is discarded whole;
 * individual characters are never added, removed, exchanged or substituted.
 */
export function generateRandomPassword(configuration, randomUint32) {
  if (validateRandomConfiguration(configuration).length !== 0) {
    fail(ERROR_CODES.INVALID_CONFIGURATION);
  }
  if (typeof randomUint32 !== 'function') {
    fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
  }

  const { length, includeSymbols } = configuration;
  const alphabet = includeSymbols
    ? RANDOM_ALPHABET_WITH_SYMBOLS
    : RANDOM_ALPHABET_WITHOUT_SYMBOLS;

  for (let attempt = 0; attempt < MAX_SEQUENCE_ATTEMPTS; attempt += 1) {
    const candidate = drawUniformSequence(length, alphabet, randomUint32);
    if (!hasRequiredCharacterClasses(candidate, includeSymbols)) {
      continue;
    }
    if (!isRandomPasswordValid(candidate, configuration)) {
      fail(ERROR_CODES.GENERATION_FAILED);
    }
    return candidate;
  }

  // The source never yielded a complete valid sequence. Returning anything
  // partial or repairing the last candidate would violate both integrity and
  // the uniform distribution over the accepted space.
  fail(ERROR_CODES.GENERATION_FAILED);
}

/**
 * Full invariant check for the random mode. The enabled alphabet is exact:
 * symbols are the fixed set above and no whitespace or other character is
 * accepted, even when all mandatory classes are present.
 */
export function isRandomPasswordValid(password, configuration) {
  if (typeof password !== 'string') {
    return false;
  }
  if (validateRandomConfiguration(configuration).length !== 0) {
    return false;
  }

  const { length, includeSymbols } = configuration;
  if (password.length !== length) {
    return false;
  }
  const alphabet = includeSymbols
    ? RANDOM_ALPHABET_WITH_SYMBOLS
    : RANDOM_ALPHABET_WITHOUT_SYMBOLS;
  for (const character of password) {
    if (!alphabet.includes(character)) {
      return false;
    }
  }
  return hasRequiredCharacterClasses(password, includeSymbols);
}
