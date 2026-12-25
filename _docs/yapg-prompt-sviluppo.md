# Prompt di sviluppo — yapg (Yet Another Password Generator)

Agisci come sviluppatore web senior con competenze in sicurezza applicativa, accessibilità, localizzazione e test. Realizza il progetto **yapg**, acronimo di **Yet Another Password Generator**, sulla base dei requisiti completi qui sotto. Il nome è scritto esattamente in minuscolo: yapg.

Questa è una consegna di sviluppo: crea i file sorgente e i dizionari effettivi, verifica il funzionamento con test e documenta come pubblicare il progetto. Non limitarti a proporre un piano, un mockup, pseudocodice o frammenti di esempio. Non dichiarare eseguiti controlli che non hai realmente eseguito.

## 1. Obiettivo e vincoli fondamentali

Realizza un'unica pagina web pubblica, accessibile senza registrazione o autenticazione, per generare una password strutturata visualizzabile e copiabile negli appunti.

- Utilizza HTML5, CSS3 e JavaScript nativo (Vanilla JS).
- Non utilizzare framework runtime, backend, database, servizi remoti, API di rete, CDN, tracker, analytics, pubblicità o font esterni.
- Il progetto deve essere pubblicabile direttamente come sito statico HTTPS (ad esempio GitHub Pages), anche sotto un percorso /nome-repository/, senza build obbligatoria. Utilizza percorsi relativi.
- Tutti i dizionari, le traduzioni e gli asset devono appartenere al progetto e essere caricati inizialmente. Una volta completato il caricamento, generazione, cambi di lingua e copia non devono avviare richieste di rete.
- Nessun cookie, localStorage, sessionStorage, IndexedDB, Cache API, service worker o altro sistema di persistenza applicativa. Non mantenere uno storico delle password o delle preferenze.
- Nessuna password deve uscire dal browser o finire in URL, log, errori, telemetria, query string o servizi esterni. Mantieni soltanto la password corrente nello stato volatile necessario.
- L'applicazione non deve diventare un gestore di credenziali o offrire funzioni estranee alla generazione. Non aggiungere configuratori di lunghezza/caratteri, verifica di password, modalità alternative o generazione multipla.

Utilizza font e risorse locali. Usa inserimento testuale sicuro nel DOM; evita HTML non affidabile ed esecuzione dinamica di codice. Il testo di privacy deve descrivere ciò che l'app controlla: non promettere che il sito non effettui il caricamento iniziale di risorse o che l'hosting non registri metadati di accesso. Il sistema operativo può conservare lo storico degli appunti; yapg non lo controlla.

## 2. Formato esatto della password (obbligatorio)

Genera una singola password di cinque blocchi separati esclusivamente da quattro trattini ASCII (-).

Ogni blocco è composto da una parola con iniziale maiuscola, resto in lettere minuscole ASCII, seguita immediatamente da una sola cifra ASCII da 0 a 9. Ogni parola contiene almeno cinque lettere; non imporre alcuna lunghezza massima. Tutte le parole e tutte le cifre devono essere differenti all'interno della singola password.

Esempio illustrativo: `Limone3-Cavallo7-Pianeta2-Tavolo9-Bosco4` (40 caratteri). Non usare l'esempio come password predefinita o come risultato fisso.

Requisiti:

- 5 blocchi; 4 trattini; 5 cifre distinte.
- 5 parole canoniche distinte, appartenenti al dizionario della lingua selezionata.
- Lettere ASCII A–Z, a–z; nessun accento, spazio, apostrofo, simbolo o altro carattere al di fuori dei trattini e delle cifre previsti.
- Lunghezza minima complessiva di 34 caratteri: 5 × (5 + 1) + 4.
- Nessuna lunghezza massima artificiale, nessun troncamento, nessun filtro aggiuntivo sulla lunghezza.
- La seguente espressione regolare rappresenta la struttura attesa:

```regex
^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$
```

Non considerare la sola corrispondenza della regex sufficiente: verifica anche unicità di parole (confronto in minuscolo), unicità di cifre, appartenenza al dizionario e corrispondenza all'intera stringa senza residui, compresi fine riga. L'unicità è interna alla password; non memorizzare password precedenti né implementare un vincolo di non ripetizione fra generazioni.

## 3. Dizionari obbligatori

Prepara cinque liste indipendenti:

| Lingua | Codice | Obiettivo parole valide |
|---|---|---:|
| Italiano | it | 3.000 |
| Inglese | en | 3.000 |
| Francese | fr | 3.000 |
| Tedesco | de | 3.000 |
| Spagnolo | es | 3.000 |

Per ciascuna lista, l'intervallo obbligatorio è 2.000–4.000 **parole effettivamente valide, uniche dopo la normalizzazione**. L'obiettivo è 3.000 per lingua, non un limite rigido.

Requisiti di qualità:

1. Usa parole reali della lingua, preferibilmente comuni, facilmente riconoscibili e leggibili.
2. Escludi abbreviazioni, nomi propri, termini offensivi o volgari, numeri, spazi, apostrofi, trattini e punteggiatura. Scarta le voci composte non ammissibili, non ricostruirle concatenando le parti.
3. Normalizza i dati durante la loro preparazione: elimina i segni diacritici e mappa esplicitamente lettere non decomponibili e legature (ß → ss, œ → oe, æ → ae), quindi converti in minuscolo. Esempi: Qualità → qualita, Étoile → etoile, Bücher → bucher, Straße → strasse, Montaña → montana, Cœur → coeur.
4. Dopo la normalizzazione, conserva esclusivamente stringhe composte da almeno cinque lettere ASCII minuscole (a–z). Nessuna lunghezza massima.
5. Deduplica dopo la normalizzazione. Non gonfiare il conteggio con dati fittizi, voci inventate, duplicati o varianti artificiali.
6. Verifica qualità semantica e lessicale, anche con revisione ragionata; non presumere che una regex escluda termini impropri.
7. Usa fonti autentiche con licenze compatibili con la redistribuzione pubblica. Conserva fonte, URL, versione/data, licenza e attribuzioni/avvisi obbligatori. Metti a disposizione un documento di provenienza e licenze e, se utile, uno script riproducibile di preparazione offline.
8. Tutti i dizionari devono essere inclusi nel repository e caricati nell'inizializzazione. Non scaricarli da Internet durante l'utilizzo dell'app.

Se non riesci ad accedere a fonti adeguate o a verificarne le licenze, dichiara il blocco esplicitamente e non spacciare un dizionario incompleto, fittizio o non verificato per definitivo. Chiedi all'utente la fonte/licenza necessaria ove indispensabile. Non sostituire il requisito con una lista di poche decine di parole. Non scegliere una licenza del codice come se l'utente l'avesse approvata: segnalala come decisione da confermare; le licenze dei dati si rispettano comunque.

## 4. Algoritmo e casualità

Usa esclusivamente Web Crypto API, mediante `crypto.getRandomValues()`, come sorgente di casualità in produzione. Vietato `Math.random()` e ogni fallback non crittograficamente sicuro.

Implementa una funzione testabile di estrazione di un intero uniforme nell'intervallo [0, n). Una tecnica raccomandata è il rejection sampling con uint32: sia M = 2^32 e L = floor(M/n) × n; estrai x nell'intervallo 0..M−1 e scarta x >= L, poi restituisci x modulo n. Evita bias da modulo semplice. Gestisci e valida il dominio di n.

Effettua per ogni generazione:

1. Validazione della lista selezionata (puoi validarla una volta all'inizializzazione e mantenere il risultato in memoria).
2. Estrazione uniforme senza reinserimento di cinque parole distinte dalla lista. Un Fisher–Yates parziale su una copia degli elementi o selezione equivalente è adeguato; non mutare i dizionari originali.
3. Estrazione uniforme senza reinserimento di cinque cifre dall'insieme 0–9, indipendente dall'estrazione delle parole.
4. Associazione in ordine di una cifra a ogni parola, trasformando in maiuscola soltanto l'iniziale.
5. Unione dei blocchi con il trattino ASCII. Controllo delle invarianti e restituzione dell'unica password.
6. In UI, sostituisci la password precedente e mostra il conteggio di tutti i caratteri effettivi, inclusi cifre e trattini.

Se Web Crypto o la generazione non sono disponibili, interrompi e mostra un errore; non generare una password tramite sorgenti meno sicure. Non aggiungere entropia alle stime per gli elementi prevedibili. La robustezza teorica è circa 69,7–74,7 bit per dizionari ammissibili, ipotizzando estrazioni indipendenti e uniformi senza reinserimento; documentabile nel README con P(N,5) × P(10,5), ma non mostrare alcuna barra di robustezza o promessa di inviolabilità in UI.

## 5. Localizzazione

Supporta italiano, inglese, francese, tedesco e spagnolo. La lingua dell'interfaccia e quella del dizionario devono sempre coincidere.

- All'apertura, usa le preferenze linguistiche del browser in ordine (navigator.languages, navigator.language come ripiego). Riduci le varianti regionali al codice primario supportato (es. it-CH → it); se nessuna è supportata, usa inglese.
- Offri un selettore sempre accessibile, con Italiano, English, Français, Deutsch, Español.
- Il cambio effettivo di lingua aggiorna tutti i testi, document.documentElement.lang, il titolo della pagina, le etichette accessibili, i messaggi di stato/errore e il dizionario. Genera automaticamente una nuova password.
- Non persistere la preferenza linguistica.
- Mantieni il marchio yapg e l'espansione Yet Another Password Generator invariati. Traduci tutti i testi funzionali, inclusi controlli, pluralizzazione/numero di caratteri, errori e privacy. Non usare servizi di traduzione a runtime.
- Progetta il modulo dati/traduzioni affinché una nuova lingua sia aggiungibile senza modificare l'algoritmo di generazione.

## 6. Interfaccia e design

Progetta una pagina singola, minimalista, moderna e sobria, con spazio bianco e chiara gerarchia. Il nome esatto è yapg.

Elementi visibili necessari:
- selettore lingua in alto a destra;
- identità yapg, con eventuale espansione discreta del nome;
- password corrente, leggibile e selezionabile, con font monospaziato;
- conteggio dei caratteri della password;
- pulsante Genera (azione primaria);
- pulsante Copia (azione secondaria);
- breve informazione sulla privacy, ad esempio «La password è generata sul tuo dispositivo e non viene trasmessa né salvata dall'applicazione»;
- messaggi di stato/errore solo quando necessari.

Palette di riferimento confermata:

| Ruolo | HEX |
|---|---|
| Sfondo chiaro | #F5F6F8 |
| Superficie chiara | #FFFFFF |
| Accento | #16805E |
| Superficie scura | #20262E |
| Sfondo scuro | #13171D |

Imposta i temi chiaro/scuro automaticamente secondo prefers-color-scheme, con contrasti adeguati. Usa le tonalità di testo, bordi, focus e stati interattivi necessarie al contrasto, e una variante più chiara dell'accento nel tema scuro se serve. Font di sistema, icone semplici locali, nessuna animazione superflua. Non aggiungere un selettore del tema, menu, contenuti di riempimento o funzioni non richieste.

Il layout principale è centrato, con larghezza massima ragionevole. Su mobile deve occupare quasi tutta la larghezza mantenendo margini interni e target touch sufficienti. I pulsanti sono affiancati quando c'è spazio, impilati quando serve. La password può andare a capo senza modificare la stringa reale; prevedi anche il wrapping di parole eccezionalmente lunghe. Mai nasconderla, troncarla, aggiungere ellissi o produrre scroll orizzontale per una password lunga.

Obiettivo di accessibilità WCAG 2.2 AA: HTML semantico, contrasto, focus evidente, controlli ed etichette accessibili, tastiera, screen reader, target touch adeguati, preferenza di movimento ridotto. Non inserire la password stessa in un'area live che la annunci automaticamente; rendila accessibile a richiesta. I messaggi di stato possono utilizzare un'area live adeguata.

## 7. Comportamenti e gestione degli errori

- All'inizializzazione, carica tutte le risorse necessarie, determina la lingua e genera automaticamente la prima password valida. Non mostrare una password illustrativa come reale.
- Genera: esegui una nuova estrazione indipendente, sostituisci la password, aggiorna lunghezza e azzera la conferma della copia precedente. Non copiare automaticamente.
- Cambio lingua: localizza tutto, invalidando lo stato di copia precedente, e genera nel nuovo dizionario.
- Copia: solo quando l'utente agisce esplicitamente, scrivi la stringa esatta negli appunti con `navigator.clipboard.writeText()`; nessuno spazio o ritorno a capo aggiuntivo. Non leggere gli appunti. Usa HTTPS/contesto sicuro e mostra conferma visiva temporanea soltanto al completamento riuscito della scrittura.
- Se la Clipboard API è assente o la scrittura viene negata, informa l'utente nella lingua corrente e lascia la password selezionabile per copia manuale. Non mostrare un falso successo.
- Se cambia la password mentre una copia asincrona è in corso, l'esito precedente non deve essere visualizzato come conferma della nuova password.
- Dizionario mancante/non valido o estrazione fallita: errore localizzato, nessuna password vecchia spacciata per corrente; disabilita la copia, permetti di scegliere una lingua valida se disponibile.
- Web Crypto assente: errore e generazione bloccata, senza fallback insicuro.
- JavaScript disabilitato: mostra un avviso noscript comprensibile.

## 8. Struttura del progetto

Organizzazione consigliata (puoi adattarla se motivato, preservando la modularità e la distribuzione statica):

```text
yapg/
  index.html
  css/style.css
  js/app.js
  js/generator.js
  js/i18n.js
  dictionaries/it.js
  dictionaries/en.js
  dictionaries/fr.js
  dictionaries/de.js
  dictionaries/es.js
  tests/
  favicon.svg
  README.md
  THIRD_PARTY_NOTICES.md
```

Se necessari, aggiungi script offline per preparazione/validazione dei dizionari e strumenti di test separati dall'app. Evita dipendenze superflue. Nessuna procedura di build deve essere obbligatoria per pubblicare il sito. Il README deve includere anche lo stato della scelta di licenza del codice; non dichiarare una licenza non concordata.

## 9. Test e criteri di accettazione

Esegui i test disponibili e fornisci risultati reali e riproducibili (es. comando, esito, numero di test). Predisponi test automatici per l'algoritmo e i dizionari, oltre a verifiche UI/browser.

| Verifica | Criterio |
|---|---|
| Dizionari | 2.000–4.000 parole canoniche uniche per lingua; 5 lingue effettive; tutte ASCII minuscole e ≥5 lettere; fonti e licenze documentate. |
| Test massivo | Almeno 10.000 generazioni per lingua, senza violazioni di formato, appartenenza al dizionario, lunghezza minima, unicità di parole/cifre e separatori. |
| Estrazione uniforme | Verifica della logica e test deterministici del rejection sampling su limiti, accettazione e rifiuto; estrazione senza reinserimento; nessun Math.random in produzione. Puoi iniettare una fonte controllata esclusivamente nei test. |
| Casi limite | Cifra 0 e 9, parola lunga, dizionario non valido, Web Crypto mancante/errore, clipboard negata/assente, lingua non supportata. |
| Localizzazione | Cinque interfacce complete, preferenze regionali, ordine delle preferenze browser, fallback inglese, cambio lingua sincronizzato e nessuna persistenza. |
| Password in UI | Conteggio esatto; nessun troncamento; azione Genera senza copia involontaria. |
| Clipboard | Test dell'esatto contenuto scritto, conferma solo in caso di successo, copia manuale, nessuna lettura, esiti asincroni non obsoleti. |
| Privacy | Nessuna richiesta di rete avviata dall'app dopo l'inizializzazione durante generazione, copia e cambio lingua; assenza di storage applicativo e password nei log; tutte le risorse locali. |
| Layout | Desktop e mobile, entrambi i temi automatici, wrapping di parole lunghe senza alterare la password, tastiera e focus, leggibilità/contrasto. |
| Pubblicazione | Funziona servito staticamente anche sotto una sottocartella di repository, senza configurazioni backend o build obbligatoria. |

Una prova di molte password conformi non dimostra di per sé la sicurezza della sorgente casuale; non usare test statistici come unica prova di sicurezza. Distingui test automatici, controlli manuali effettivamente eseguiti e verifiche da effettuare. Non dichiarare conformità WCAG completa, audit di sicurezza o compatibilità con tutti i servizi senza evidenza.

## 10. Deliverable e modalità di lavoro

1. Crea il repository/progetto con tutti i file effettivi, non soltanto bozze.
2. Realizza o importa i cinque dizionari reali con licenze compatibili e documenta la provenienza. Se questo è bloccato, segnala esattamente cosa manca; non fingere il rispetto del requisito.
3. Implementa e prova algoritmo, localizzazione, UI, stati di errore, contatori, temi e copia.
4. Esegui i test e correggi i problemi identificati.
5. Scrivi un README con descrizione del progetto, struttura e meccanismo di generazione, avvio locale, istruzioni di pubblicazione su GitHub Pages (HTTPS), aggiunta di una lingua, test ed esiti, privacy e limiti (incluse eventuali lunghezze massime imposte da servizi esterni).
6. Includi file di provenienza/licenze con attribuzioni richieste e indica la licenza del codice come da confermare se non è stata fornita.
7. Al termine consegna sintesi delle funzionalità, elenco dei file, istruzioni di avvio/pubblicazione, test eseguiti e eventuali limiti o decisioni ancora aperte. Non pubblicare online senza una richiesta separata.

Riferimenti utili per l'implementazione:
- https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues
- https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

Inizia ora lo sviluppo, preservando i requisiti approvati e senza aggiungere funzionalità estranee.
