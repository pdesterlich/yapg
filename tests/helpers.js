/** Deterministic fixtures for generation tests; never used by the app. */

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export function makeDictionaryWords(count = 2000, prefix = 'prova') {
  const words = [];
  for (let index = 0; index < count; index += 1) {
    let value = index;
    let suffix = '';
    for (let position = 0; position < 5; position += 1) {
      suffix = LETTERS[value % LETTERS.length] + suffix;
      value = Math.floor(value / LETTERS.length);
    }
    words.push(prefix + suffix);
  }
  return words;
}

/** Return a source that yields the supplied uint32 values, one per call. */
export function valuesSource(values) {
  let position = 0;
  return () => {
    if (position >= values.length) {
      throw new Error('test randomness source exhausted');
    }
    const value = values[position];
    position += 1;
    return value;
  };
}

/** Use the actual Web Crypto adapter available in modern Node.js. */
export function webCryptoSource() {
  const crypto = globalThis.crypto;
  if (crypto === undefined || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Web Crypto is required to run this test');
  }
  const values = new Uint32Array(1);
  return () => {
    crypto.getRandomValues(values);
    return values[0];
  };
}
