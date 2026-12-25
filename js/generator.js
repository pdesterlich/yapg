/**
 * Pure password-generation primitives for yapg.
 *
 * Production randomness must come from a Web Crypto adapter created by
 * createCryptoRandomUint32(). randomInt() and generatePassword() accept a
 * source function only so that tests can supply controlled uint32 values.
 */

const UINT32_RANGE = 0x1_0000_0000;
const MIN_WORD_LENGTH = 5;
const WORD_PATTERN = /^[a-z]{5,}$/;
const PASSWORD_PATTERN = /^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$/;
const BLOCK_PATTERN = /^([A-Z])([a-z]{4,})([0-9])$/;
const WORDS_PER_PASSWORD = 5;
const MAX_UNIFORM_ATTEMPTS = 1024;

/** Error codes safe to expose to the interface; they never contain a password. */
export const ERROR_CODES = Object.freeze({
  INVALID_DICTIONARY: 'INVALID_DICTIONARY',
  CRYPTO_UNAVAILABLE: 'CRYPTO_UNAVAILABLE',
  RANDOM_SOURCE_FAILED: 'RANDOM_SOURCE_FAILED',
  GENERATION_FAILED: 'GENERATION_FAILED',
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
 * Generate one password from a previously validated dictionary.
 * The five word draws and the five digit draws are separate, ordered draws
 * without replacement. Only the initial letter of each canonical word is
 * uppercased. No generated password is retained by this module.
 */
export function generatePassword(prepared, randomUint32) {
  if (!isPreparedDictionary(prepared)) {
    fail(ERROR_CODES.INVALID_DICTIONARY);
  }
  if (typeof randomUint32 !== 'function') {
    fail(ERROR_CODES.RANDOM_SOURCE_FAILED);
  }

  const words = pickDistinct(prepared.words, WORDS_PER_PASSWORD, randomUint32);
  const digits = pickDistinct([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], WORDS_PER_PASSWORD, randomUint32);

  const blocks = words.map((word, index) => (
    word.charAt(0).toUpperCase() + word.slice(1) + String(digits[index])
  ));
  const password = blocks.join('-');

  if (!isPasswordValid(password, prepared)) {
    fail(ERROR_CODES.GENERATION_FAILED);
  }

  return password;
}

/**
 * Full invariant check. Checking only PASSWORD_PATTERN would not reject a
 * trailing newline because JavaScript's $ also matches before a final line
 * terminator, so the match itself must cover the complete input as well.
 */
export function isPasswordValid(password, prepared) {
  if (typeof password !== 'string' || !isPreparedDictionary(prepared)) {
    return false;
  }

  const whole = PASSWORD_PATTERN.exec(password);
  if (whole === null || whole[0] !== password) {
    return false;
  }
  if (password.length < 34) {
    return false;
  }

  const blocks = password.split('-');
  if (blocks.length !== WORDS_PER_PASSWORD) {
    return false;
  }

  const lookup = preparedLookups.get(prepared);
  const words = new Set();
  const digits = new Set();

  for (const block of blocks) {
    const parts = BLOCK_PATTERN.exec(block);
    if (parts === null || parts[0] !== block) {
      return false;
    }
    words.add(parts[1].toLowerCase() + parts[2]);
    digits.add(parts[3]);
  }

  if (words.size !== WORDS_PER_PASSWORD || digits.size !== WORDS_PER_PASSWORD) {
    return false;
  }
  for (const word of words) {
    if (!lookup.has(word)) {
      return false;
    }
  }

  // Rebuilding and comparing catches any residue not represented by the parts.
  const rebuilt = blocks.map((block) => {
    const parts = BLOCK_PATTERN.exec(block);
    return parts[1] + parts[2] + parts[3];
  }).join('-');
  return rebuilt === password;
}
