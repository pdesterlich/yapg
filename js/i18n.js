/**
 * User-interface messages and language selection for yapg.
 * This module is deliberately independent from password generation.
 */

export const DEFAULT_LANGUAGE = 'en';

const IT_MESSAGES = Object.freeze({
  pageTitle: 'yapg — Genera una password',
  metaDescription: 'Genera una password da parole e numeri oppure da caratteri casuali, interamente sul tuo dispositivo.',
  languageLabel: 'Lingua',
  heading: 'Genera una password.',
  passwordLabel: 'Password generata',
  settingsHeading: 'Impostazioni',
  modeLegend: 'Modalità',
  modeWords: 'Parole',
  modeRandom: 'Caratteri casuali',
  wordCountLabel: 'Numero di parole',
  wordCountHint: 'Da {min} a {max} parole.',
  digitsPerWordLabel: 'Cifre per parola',
  digitsPerWordHint: 'Da {min} a {max} cifre dopo ogni parola.',
  lengthLabel: 'Numero di caratteri',
  lengthHint: 'Da {min} a {max} caratteri.',
  includeSymbolsLabel: 'Includi simboli',
  includeSymbolsHint: 'Aggiunge {count} simboli ASCII.',
  missingValue: 'Inserisci un valore per «{field}».',
  notInteger: '«{field}» deve essere un numero intero.',
  outOfRange: '«{field}» deve essere compreso tra {min} e {max}.',
  tooManyNumbers: 'Con il numero di cifre per parola selezionato sono disponibili {available} numeri distinti: riduci il numero di parole oppure aumenta le cifre per parola.',
  configurationInvalid: 'La configurazione non è valida. Controlla i valori inseriti.',
  generate: 'Genera',
  copy: 'Copia',
  copySuccess: 'Password copiata negli appunti.',
  copyUnavailable: 'Questo browser non permette di scrivere negli appunti. Seleziona la password e copiala manualmente.',
  copyDenied: 'Copia non riuscita. Seleziona la password e copiala manualmente.',
  cryptoUnavailable: 'Impossibile generare una password in modo sicuro: Web Crypto non è disponibile in questo browser.',
  dictionaryUnavailable: 'Il dizionario di questa lingua non è disponibile o non è valido. Passa a Caratteri casuali oppure scegli un’altra lingua.',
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
  pageTitle: 'yapg — Generate a password',
  metaDescription: 'Generate a password from words and numbers or from random characters, entirely on your device.',
  languageLabel: 'Language',
  heading: 'Generate a password.',
  passwordLabel: 'Generated password',
  settingsHeading: 'Settings',
  modeLegend: 'Mode',
  modeWords: 'Words',
  modeRandom: 'Random characters',
  wordCountLabel: 'Number of words',
  wordCountHint: 'From {min} to {max} words.',
  digitsPerWordLabel: 'Digits per word',
  digitsPerWordHint: 'From {min} to {max} digits after each word.',
  lengthLabel: 'Number of characters',
  lengthHint: 'From {min} to {max} characters.',
  includeSymbolsLabel: 'Include symbols',
  includeSymbolsHint: 'Adds {count} ASCII symbols.',
  missingValue: 'Enter a value for “{field}”.',
  notInteger: '“{field}” must be a whole number.',
  outOfRange: '“{field}” must be between {min} and {max}.',
  tooManyNumbers: 'For the selected digits per word, {available} distinct numbers are available: reduce the number of words or increase the digits per word.',
  configurationInvalid: 'The settings are not valid. Check the values you entered.',
  generate: 'Generate',
  copy: 'Copy',
  copySuccess: 'Password copied to the clipboard.',
  copyUnavailable: 'This browser does not allow writing to the clipboard. Select the password and copy it manually.',
  copyDenied: 'Copy failed. Select the password and copy it manually.',
  cryptoUnavailable: 'A password cannot be generated securely: Web Crypto is not available in this browser.',
  dictionaryUnavailable: 'This language’s dictionary is unavailable or invalid. Switch to Random characters or choose another language.',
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
  pageTitle: 'yapg — Générer un mot de passe',
  metaDescription: 'Générez un mot de passe à partir de mots et de chiffres ou de caractères aléatoires, entièrement sur votre appareil.',
  languageLabel: 'Langue',
  heading: 'Générez un mot de passe.',
  passwordLabel: 'Mot de passe généré',
  settingsHeading: 'Paramètres',
  modeLegend: 'Mode',
  modeWords: 'Mots',
  modeRandom: 'Caractères aléatoires',
  wordCountLabel: 'Nombre de mots',
  wordCountHint: 'De {min} à {max} mots.',
  digitsPerWordLabel: 'Chiffres par mot',
  digitsPerWordHint: 'De {min} à {max} chiffres après chaque mot.',
  lengthLabel: 'Nombre de caractères',
  lengthHint: 'De {min} à {max} caractères.',
  includeSymbolsLabel: 'Inclure les symboles',
  includeSymbolsHint: 'Ajoute {count} symboles ASCII.',
  missingValue: 'Saisissez une valeur pour « {field} ».',
  notInteger: '« {field} » doit être un nombre entier.',
  outOfRange: '« {field} » doit être compris entre {min} et {max}.',
  tooManyNumbers: 'Avec le nombre de chiffres par mot choisi, {available} nombres distincts sont disponibles : réduisez le nombre de mots ou augmentez les chiffres par mot.',
  configurationInvalid: 'La configuration n’est pas valide. Vérifiez les valeurs saisies.',
  generate: 'Générer',
  copy: 'Copier',
  copySuccess: 'Mot de passe copié dans le presse-papiers.',
  copyUnavailable: 'Ce navigateur ne permet pas d’écrire dans le presse-papiers. Sélectionnez le mot de passe et copiez-le manuellement.',
  copyDenied: 'La copie a échoué. Sélectionnez le mot de passe et copiez-le manuellement.',
  cryptoUnavailable: 'Impossible de générer un mot de passe en toute sécurité : Web Crypto n’est pas disponible dans ce navigateur.',
  dictionaryUnavailable: 'Le dictionnaire de cette langue est indisponible ou non valide. Passez aux caractères aléatoires ou choisissez une autre langue.',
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
  pageTitle: 'yapg — Ein Passwort erzeugen',
  metaDescription: 'Erzeuge ein Passwort aus Wörtern und Zahlen oder aus zufälligen Zeichen – vollständig auf deinem Gerät.',
  languageLabel: 'Sprache',
  heading: 'Erzeuge ein Passwort.',
  passwordLabel: 'Erzeugtes Passwort',
  settingsHeading: 'Einstellungen',
  modeLegend: 'Modus',
  modeWords: 'Wörter',
  modeRandom: 'Zufällige Zeichen',
  wordCountLabel: 'Anzahl der Wörter',
  wordCountHint: 'Von {min} bis {max} Wörter.',
  digitsPerWordLabel: 'Ziffern pro Wort',
  digitsPerWordHint: 'Von {min} bis {max} Ziffern nach jedem Wort.',
  lengthLabel: 'Anzahl der Zeichen',
  lengthHint: 'Von {min} bis {max} Zeichen.',
  includeSymbolsLabel: 'Symbole einschließen',
  includeSymbolsHint: 'Fügt {count} ASCII-Symbole hinzu.',
  missingValue: 'Gib einen Wert für „{field}“ ein.',
  notInteger: '„{field}“ muss eine ganze Zahl sein.',
  outOfRange: '„{field}“ muss zwischen {min} und {max} liegen.',
  tooManyNumbers: 'Bei der gewählten Anzahl an Ziffern pro Wort stehen {available} verschiedene Zahlen zur Verfügung: Verringere die Anzahl der Wörter oder erhöhe die Ziffern pro Wort.',
  configurationInvalid: 'Die Einstellungen sind ungültig. Prüfe die eingegebenen Werte.',
  generate: 'Erzeugen',
  copy: 'Kopieren',
  copySuccess: 'Passwort in die Zwischenablage kopiert.',
  copyUnavailable: 'Dieser Browser erlaubt das Schreiben in die Zwischenablage nicht. Markiere das Passwort und kopiere es manuell.',
  copyDenied: 'Kopieren fehlgeschlagen. Markiere das Passwort und kopiere es manuell.',
  cryptoUnavailable: 'Ein Passwort kann nicht sicher erzeugt werden: Web Crypto ist in diesem Browser nicht verfügbar.',
  dictionaryUnavailable: 'Das Wörterbuch dieser Sprache ist nicht verfügbar oder ungültig. Wechsle zu zufälligen Zeichen oder wähle eine andere Sprache.',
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
  pageTitle: 'yapg — Generar una contraseña',
  metaDescription: 'Genera una contraseña a partir de palabras y números o de caracteres aleatorios, íntegramente en tu dispositivo.',
  languageLabel: 'Idioma',
  heading: 'Genera una contraseña.',
  passwordLabel: 'Contraseña generada',
  settingsHeading: 'Ajustes',
  modeLegend: 'Modo',
  modeWords: 'Palabras',
  modeRandom: 'Caracteres aleatorios',
  wordCountLabel: 'Número de palabras',
  wordCountHint: 'De {min} a {max} palabras.',
  digitsPerWordLabel: 'Cifras por palabra',
  digitsPerWordHint: 'De {min} a {max} cifras después de cada palabra.',
  lengthLabel: 'Número de caracteres',
  lengthHint: 'De {min} a {max} caracteres.',
  includeSymbolsLabel: 'Incluir símbolos',
  includeSymbolsHint: 'Añade {count} símbolos ASCII.',
  missingValue: 'Introduce un valor para «{field}».',
  notInteger: '«{field}» debe ser un número entero.',
  outOfRange: '«{field}» debe estar entre {min} y {max}.',
  tooManyNumbers: 'Con la cantidad de cifras por palabra seleccionada hay {available} números distintos disponibles: reduce el número de palabras o aumenta las cifras por palabra.',
  configurationInvalid: 'La configuración no es válida. Revisa los valores introducidos.',
  generate: 'Generar',
  copy: 'Copiar',
  copySuccess: 'Contraseña copiada al portapapeles.',
  copyUnavailable: 'Este navegador no permite escribir en el portapapeles. Selecciona la contraseña y cópiala manualmente.',
  copyDenied: 'No se pudo copiar. Selecciona la contraseña y cópiala manualmente.',
  cryptoUnavailable: 'No se puede generar una contraseña de forma segura: Web Crypto no está disponible en este navegador.',
  dictionaryUnavailable: 'El diccionario de este idioma no está disponible o no es válido. Cambia a caracteres aleatorios o elige otro idioma.',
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

function fillTemplate(template, values) {
  let message = template;
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== 'string' && typeof value !== 'number') {
      throw new TypeError('Template values must be strings or numbers');
    }
    message = message.replaceAll(`{${name}}`, String(value));
  }
  return message;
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

/** Fill a static localized template with already controlled text/numbers. */
export function formatText(language, key, values = {}) {
  return fillTemplate(text(language, key), values);
}
