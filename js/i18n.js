/**
 * User-interface messages and language selection for yapg.
 * This module is deliberately independent from password generation.
 */

export const DEFAULT_LANGUAGE = 'en';

const IT_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Genera una password leggibile',
  metaDescription: 'Genera una password leggibile di cinque parole e cinque cifre, interamente sul tuo dispositivo.',
  languageLabel: 'Lingua',
  heading: 'Genera una password leggibile.',
  passwordLabel: 'Password generata',
  generate: 'Genera',
  copy: 'Copia',
  copySuccess: 'Password copiata negli appunti.',
  copyUnavailable: 'Questo browser non permette di scrivere negli appunti. Seleziona la password e copiala manualmente.',
  copyDenied: 'Copia non riuscita. Seleziona la password e copiala manualmente.',
  cryptoUnavailable: 'Impossibile generare una password in modo sicuro: Web Crypto non è disponibile in questo browser.',
  dictionaryUnavailable: 'Il dizionario di questa lingua non è disponibile o non è valido. Scegli un’altra lingua.',
  generationFailed: 'Impossibile generare una password. Riprova.',
  initializationFailed: 'Impossibile avviare yapg. Ricarica la pagina.',
  loading: 'Caricamento…',
  privacy: 'La password viene generata sul tuo dispositivo e non viene trasmessa né salvata da yapg. Il servizio di hosting può registrare i normali metadati di accesso; gli appunti sono gestiti dal sistema operativo.',
  characterCount: Object.freeze({
    one: '{count} carattere',
    other: '{count} caratteri',
  }),
});

const EN_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Generate a readable password',
  metaDescription: 'Generate a readable password made of five words and five digits, entirely on your device.',
  languageLabel: 'Language',
  heading: 'Generate a readable password.',
  passwordLabel: 'Generated password',
  generate: 'Generate',
  copy: 'Copy',
  copySuccess: 'Password copied to the clipboard.',
  copyUnavailable: 'This browser does not allow writing to the clipboard. Select the password and copy it manually.',
  copyDenied: 'Copy failed. Select the password and copy it manually.',
  cryptoUnavailable: 'A password cannot be generated securely: Web Crypto is not available in this browser.',
  dictionaryUnavailable: 'This language’s dictionary is unavailable or invalid. Choose another language.',
  generationFailed: 'The password could not be generated. Try again.',
  initializationFailed: 'yapg could not start. Reload the page.',
  loading: 'Loading…',
  privacy: 'The password is generated on your device and is not transmitted or saved by yapg. The hosting service may log standard access metadata; the clipboard is managed by the operating system.',
  characterCount: Object.freeze({
    one: '{count} character',
    other: '{count} characters',
  }),
});

const FR_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Générer un mot de passe lisible',
  metaDescription: 'Générez un mot de passe lisible de cinq mots et cinq chiffres, entièrement sur votre appareil.',
  languageLabel: 'Langue',
  heading: 'Générez un mot de passe lisible.',
  passwordLabel: 'Mot de passe généré',
  generate: 'Générer',
  copy: 'Copier',
  copySuccess: 'Mot de passe copié dans le presse-papiers.',
  copyUnavailable: 'Ce navigateur ne permet pas d’écrire dans le presse-papiers. Sélectionnez le mot de passe et copiez-le manuellement.',
  copyDenied: 'La copie a échoué. Sélectionnez le mot de passe et copiez-le manuellement.',
  cryptoUnavailable: 'Impossible de générer un mot de passe en toute sécurité : Web Crypto n’est pas disponible dans ce navigateur.',
  dictionaryUnavailable: 'Le dictionnaire de cette langue est indisponible ou non valide. Choisissez une autre langue.',
  generationFailed: 'Impossible de générer le mot de passe. Réessayez.',
  initializationFailed: 'Impossible de démarrer yapg. Rechargez la page.',
  loading: 'Chargement…',
  privacy: 'Le mot de passe est généré sur votre appareil et n’est ni transmis ni enregistré par yapg. Le service d’hébergement peut consigner les métadonnées d’accès habituelles ; le presse-papiers est géré par le système d’exploitation.',
  characterCount: Object.freeze({
    one: '{count} caractère',
    other: '{count} caractères',
  }),
});

const DE_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Ein lesbares Passwort erzeugen',
  metaDescription: 'Erzeuge ein lesbares Passwort aus fünf Wörtern und fünf Ziffern – vollständig auf deinem Gerät.',
  languageLabel: 'Sprache',
  heading: 'Erzeuge ein lesbares Passwort.',
  passwordLabel: 'Erzeugtes Passwort',
  generate: 'Erzeugen',
  copy: 'Kopieren',
  copySuccess: 'Passwort in die Zwischenablage kopiert.',
  copyUnavailable: 'Dieser Browser erlaubt das Schreiben in die Zwischenablage nicht. Markiere das Passwort und kopiere es manuell.',
  copyDenied: 'Kopieren fehlgeschlagen. Markiere das Passwort und kopiere es manuell.',
  cryptoUnavailable: 'Ein Passwort kann nicht sicher erzeugt werden: Web Crypto ist in diesem Browser nicht verfügbar.',
  dictionaryUnavailable: 'Das Wörterbuch dieser Sprache ist nicht verfügbar oder ungültig. Wähle eine andere Sprache.',
  generationFailed: 'Das Passwort konnte nicht erzeugt werden. Versuche es erneut.',
  initializationFailed: 'yapg konnte nicht gestartet werden. Lade die Seite neu.',
  loading: 'Wird geladen…',
  privacy: 'Das Passwort wird auf deinem Gerät erzeugt und von yapg weder übertragen noch gespeichert. Der Hosting-Dienst kann übliche Zugriffsmetadaten protokollieren; die Zwischenablage wird vom Betriebssystem verwaltet.',
  characterCount: Object.freeze({
    one: '{count} Zeichen',
    other: '{count} Zeichen',
  }),
});

const ES_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Generar una contraseña legible',
  metaDescription: 'Genera una contraseña legible de cinco palabras y cinco cifras, íntegramente en tu dispositivo.',
  languageLabel: 'Idioma',
  heading: 'Genera una contraseña legible.',
  passwordLabel: 'Contraseña generada',
  generate: 'Generar',
  copy: 'Copiar',
  copySuccess: 'Contraseña copiada al portapapeles.',
  copyUnavailable: 'Este navegador no permite escribir en el portapapeles. Selecciona la contraseña y cópiala manualmente.',
  copyDenied: 'No se pudo copiar. Selecciona la contraseña y cópiala manualmente.',
  cryptoUnavailable: 'No se puede generar una contraseña de forma segura: Web Crypto no está disponible en este navegador.',
  dictionaryUnavailable: 'El diccionario de este idioma no está disponible o no es válido. Elige otro idioma.',
  generationFailed: 'No se pudo generar la contraseña. Inténtalo de nuevo.',
  initializationFailed: 'No se pudo iniciar yapg. Recarga la página.',
  loading: 'Cargando…',
  privacy: 'La contraseña se genera en tu dispositivo y yapg no la transmite ni la guarda. El servicio de alojamiento puede registrar metadatos de acceso habituales; el portapapeles lo gestiona el sistema operativo.',
  characterCount: Object.freeze({
    one: '{count} carácter',
    other: '{count} caracteres',
  }),
});

export const LANGUAGES = Object.freeze([
  Object.freeze({ code: 'it', name: 'Italiano', messages: IT_MESSAGES }),
  Object.freeze({ code: 'en', name: 'English', messages: EN_MESSAGES }),
  Object.freeze({ code: 'fr', name: 'Français', messages: FR_MESSAGES }),
  Object.freeze({ code: 'de', name: 'Deutsch', messages: DE_MESSAGES }),
  Object.freeze({ code: 'es', name: 'Español', messages: ES_MESSAGES }),
]);

export const SUPPORTED_LANGUAGE_CODES = Object.freeze(LANGUAGES.map(({ code }) => code));

export const MESSAGE_KEYS = Object.freeze(Object.keys(EN_MESSAGES).filter((key) => key !== 'characterCount'));

export function getLanguage(code) {
  return LANGUAGES.find((language) => language.code === code);
}

/**
 * Reduce a regional tag such as it-CH or IT_it to its supported primary
 * language code. Malformed or unsupported tags return null.
 */
export function primaryLanguageCode(tag) {
  if (typeof tag !== 'string') {
    return null;
  }
  const primary = tag.trim().replace(/_/g, '-').split('-')[0].toLowerCase();
  return SUPPORTED_LANGUAGE_CODES.includes(primary) ? primary : null;
}

/**
 * Follow browser preferences in order. navigator.language is supplied as a
 * fallback when the ordered list has no supported language.
 */
export function resolveLanguage(preferredLanguages, fallbackLanguage) {
  const candidates = Array.isArray(preferredLanguages) ? preferredLanguages.slice() : [];
  if (fallbackLanguage !== undefined && fallbackLanguage !== null) {
    candidates.push(fallbackLanguage);
  }
  for (const tag of candidates) {
    const code = primaryLanguageCode(tag);
    if (code !== null) {
      return code;
    }
  }
  return DEFAULT_LANGUAGE;
}

function pluralCategory(language, count) {
  try {
    return new Intl.PluralRules(language).select(count);
  } catch {
    return count === 1 ? 'one' : 'other';
  }
}

/** Produce the localized, already pluralized character count. */
export function formatCharacterCount(language, count) {
  const languageInfo = getLanguage(language);
  if (languageInfo === undefined || !Number.isInteger(count) || count < 0) {
    throw new RangeError('Unknown language or invalid count');
  }
  const forms = languageInfo.messages.characterCount;
  const category = pluralCategory(language, count);
  const template = forms[category] ?? forms.other;
  return template.replace('{count}', String(count));
}

/** Translate one non-plural message key, failing loudly on incomplete catalogs. */
export function text(language, key) {
  const languageInfo = getLanguage(language);
  if (languageInfo === undefined || typeof languageInfo.messages[key] !== 'string') {
    throw new RangeError('Unknown language or message key');
  }
  return languageInfo.messages[key];
}
