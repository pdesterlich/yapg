/**
 * Static local dictionary loaders. Every loader starts during initialisation
 * and all imports resolve relative to this module, so publication below a
 * repository path needs no absolute URLs. Dictionary modules are data only.
 */

const DICTIONARY_LOADERS = Object.freeze({
  it: () => import('../dictionaries/it.js'),
  en: () => import('../dictionaries/en.js'),
  fr: () => import('../dictionaries/fr.js'),
  de: () => import('../dictionaries/de.js'),
  es: () => import('../dictionaries/es.js'),
});

export const DICTIONARY_CODES = Object.freeze(Object.keys(DICTIONARY_LOADERS));

/**
 * Start every import together and settle all of them before the caller may
 * generate. A failure is isolated to its own language.
 */
export async function loadAllDictionaries() {
  const entries = await Promise.allSettled(
    DICTIONARY_CODES.map(async (code) => {
      const module = await DICTIONARY_LOADERS[code]();
      return module.default;
    }),
  );

  const results = new Map();
  entries.forEach((entry, index) => {
    const code = DICTIONARY_CODES[index];
    if (entry.status === 'fulfilled') {
      results.set(code, { ok: true, words: entry.value });
    } else {
      results.set(code, { ok: false });
    }
  });

  return results;
}
