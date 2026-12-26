# yapg — Yet Another Password Generator

**yapg** è una pagina web statica che genera una password leggibile composta da
cinque parole della lingua selezionata, ciascuna seguita da una cifra distinta.
Funziona interamente nel browser, senza account, backend, dipendenze runtime,
font remoti o analytics. Può essere installata come PWA e, dopo una prima visita
riuscita, riaprire offline una copia completa dell’app.

Il nome e l’espansione inglese sono invariabili: **yapg**, **Yet Another
Password Generator**.

Versione 1.1.0 — 26 dicembre 2026. Stato: implementato e verificato in locale,
con service worker reali; l’installazione in finestra autonoma non è stata
provata su un dispositivo reale. Non pubblicato online. Il codice è distribuito
con licenza MIT; i dizionari con licenza CC BY-SA 4.0.

## Cosa fa

- Genera una password come `Parola3-Altra7-...`, più precisamente cinque blocchi
  `ParolaNumero` separati da quattro trattini ASCII.
- Sceglie cinque parole canoniche distinte dal dizionario della lingua attiva e
  cinque cifre distinte da 0 a 9, in due estrazioni separate.
- Mostra il conteggio letterale di tutti i caratteri, compresi cifre e trattini.
- Offre un pulsante primario **Genera**, un secondario **Copia** e un selettore
  per Italiano, English, Français, Deutsch ed Español.
- Genera automaticamente la prima password e ne genera una nuova al cambio
  effettivo di lingua e a ogni pressione di Genera.
- Non offre cronologia, verifica di password, configuratori di lunghezza,
  selettore di tema, modalità alternative o generazione multipla.
- Non copia automaticamente: la scrittura negli appunti avviene solo dopo un
  clic o un’attivazione da tastiera di Copia.
- Non usa `Math.random()` né fallback insicuri. Se Web Crypto non è disponibile
  o la generazione fallisce, non viene mostrata una password.
- Offre manifest e icone installabili e, dopo una preparazione offline riuscita,
  può essere riaperta senza rete. Installazione e aggiornamenti dipendono dai
  controlli del browser o del sistema: yapg non aggiunge pulsanti o avvisi.

## Formato, generazione e casualità

Ogni blocco è una parola con iniziale maiuscola, resto in lettere minuscole
ASCII e una sola cifra ASCII. Le parole hanno almeno cinque lettere e non si
applica alcun limite massimo.

Regex strutturale:

```regex
^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$
```

La regex non è l’unico controllo. `js/generator.js` verifica anche che la
corrispondenza copra l’intera stringa senza ritorni a capo o residui, che le
cinque parole in forma minuscola siano distinte e presenti nel dizionario, che
le cinque cifre siano distinte, che i separatori siano esattamente quattro e
che la lunghezza sia almeno 34. La lunghezza mostrata è `password.length`.

Procedura:

1. i cinque dizionari vengono importati e ciascuno viene validato una volta;
   la validazione controlla tipo, numero (2.000–4.000), unicità, ASCII
   minuscolo e lunghezza minima di cinque lettere;
2. cinque parole distinte vengono estratte senza reinserimento con un
   Fisher–Yates parziale su una copia, senza mutare il dizionario;
3. cinque cifre distinte vengono estratte separatamente da una copia di 0–9;
4. si applica la maiuscola solo alla prima lettera e si uniscono i blocchi con
   il trattino ASCII;
5. l’intera password viene ricontrollata e restituita. Il modulo non conserva
   password.

L’estrazione di un intero uniforme in `[0, n)` è in `randomInt()`: usa un
`Uint32Array(1)` riempito da Web Crypto, calcola
`L = floor(2³² / n) × n`, scarta i valori maggiori o uguali a `L` e applica il
modulo soltanto ai valori accettati. `n` deve essere un intero in `1..2³²`. Il
ciclo di rifiuto ha un tetto di 1.024 tentativi per evitare di restare bloccati
davanti a una sorgente guasta; superato il tetto la generazione fallisce. Il
modulo di test accetta una sorgente uint32 iniettata esclusivamente dai test;
in produzione l’unico adattatore è `createCryptoRandomUint32(crypto)`, che
chiama `crypto.getRandomValues()` come metodo.

Se `crypto.getRandomValues` manca, la generazione viene bloccata. Se lancia
un’eccezione, non si usa alcun fallback: la password precedente viene rimossa e
la copia disabilitata. Genera può essere ritentato esplicitamente.

### Entropia teorica

Per `N` parole equiprobabili e cinque cifre distinte:

`P(N,5) × P(10,5)`, con `P(10,5) = 30.240`.

| Parole per dizionario | Entropia ideale |
|---:|---:|
| 2.000 | 69,71 bit |
| 3.000 | 72,63 bit |
| 4.000 | 74,71 bit |

Le maiuscole iniziali e i trattini sono fissi e non aggiungono entropia. Il
valore presuppone estrazioni uniformi, indipendenti e senza reinserimento,
Web Crypto integro e dati integri. Non è una garanzia contro ogni minaccia e
non viene mostrato in interfaccia. I dizionari sono pubblici.

## Privacy e sicurezza

- Le richieste fatte dall’app riguardano il caricamento iniziale di HTML, CSS,
  moduli JavaScript, cinque dizionari, favicon, manifest e icone e la
  preparazione o l’aggiornamento della shell da parte del worker, sempre verso
  URL locali esplicitamente elencati. Il browser può autonomamente controllare
  manifest, worker e aggiornamenti e, se lo prevede, contattare propri servizi.
  Non vengono usati CDN, font remoti, analytics, tracker, API o beacon.
- Generare, cambiare lingua e tentare la copia non avviano fetch, XHR o altre
  richieste, anche dopo il caricamento iniziale. Una CSP dichiarata in
  `index.html` consente solo risorse proprie, `manifest-src 'self'` e
  `worker-src 'self'`, e imposta `connect-src 'none'`.
- Nessun cookie, `localStorage`, `sessionStorage`, IndexedDB, cronologia o
  preferenza linguistica viene usato dall’app. L’unica eccezione è la Cache
  Storage del service worker, che contiene soltanto l’elenco chiuso di asset
  pubblici dell’app: pagina, CSS, moduli, tutti i dizionari, favicon, manifest e
  icone. Il suo nome `yapg-shell-…` include lo scope e una revisione esplicita.
  La cache non contiene il worker, risposte generate, URL con query, risorse
  esterne, password, appunti, lingua scelta, statistiche o altri dati dell’utente.
  Al ricaricamento la lingua viene ancora decisa dal browser.
- Il service worker non importa il generatore, non accede al DOM, allo stato
  dell’app o agli appunti e non ascolta messaggi. Serve solo le voci in elenco e
  le due forme di apertura della pagina; una voce mancante può usare la normale
  rete per quella richiesta, senza essere riscritta in cache. Non è un proxy né
  una cache dinamica. La password non passa per richieste HTTP e non può entrare
  nella cache.
- Non ci sono URL, form, query string, navigazioni o log applicativi che
  contengano la password. Lo stato volatile dell’app contiene la password
  corrente, la lingua, i dizionari validati e contatori per gestire gli esiti
  asincroni della copia. Un’operazione di scrittura già affidata al browser può
  trattenerne il testo fino al completamento, come richiesto dall’API.
- La password viene inserita nel DOM con `textContent`, mai con HTML costruito da
  dati. Non sono usati `eval`, `innerHTML` o codice remoto. Al caricamento sono
  già presenti tutti i dizionari; un cambio lingua non ne richiede altri, anche
  offline.
- La scrittura negli appunti avviene soltanto su azione esplicita, con
  `navigator.clipboard.writeText(stringaEsatta)`, senza aggiungere spazi o fine
  riga e senza leggere gli appunti. Gli esiti di scritture precedenti non
  possono diventare conferme o errori della password corrente.
- Se la Clipboard API è assente, la scrittura viene negata o lancia un errore,
  l’utente vede un messaggio localizzato e può selezionare la password per la
  copia manuale. Non esiste un fallback a `execCommand`.
- Se un dizionario è mancante o non valido, non viene mostrata una vecchia
  password e Copia viene disabilitato; il selettore resta utilizzabile per
  scegliere una lingua valida.

La privacy riguarda la password e l’app. Il server di hosting riceve le normali
richieste dei file statici e può registrare metadati di accesso. Il browser
memorizza intenzionalmente la shell PWA e può scegliere di rimuoverla; il sistema
operativo gestisce gli appunti e può conservarne la cronologia. yapg non
controlla hosting, estensioni, software sul dispositivo, cronologia degli appunti
o dati che il browser può ricevere per installazione e aggiornamenti.

### Errori e stati

- **Web Crypto assente:** errore localizzato, nessuna password, Genera e Copia
  disabilitati; il selettore lingua resta attivo.
- **Errore della sorgente casuale o dell’invariante:** la password e il
  conteggio vengono rimossi, Copia viene disabilitato, l’errore è localizzato;
  un nuovo tentativo esplicito di Genera è ancora possibile se il dizionario è
  valido.
- **Dizionario mancante/non valido:** errore localizzato, nessuna password,
  Genera e Copia disabilitati; scegliendo una lingua con un dizionario valido la
  generazione riparte.
- **Clipboard assente, negata o eccezione:** errore localizzato, password
  invariata e selezionabile, nessuna conferma.
- **JavaScript disabilitato:** un avviso in tutte e cinque le lingue spiega che
  yapg richiede JavaScript e che non viene mostrata una password di esempio.
- **PWA non disponibile:** API assente, contesto non sicuro, registrazione
  rifiutata o worker bloccato non cambiano la pagina online e non producono
  messaggi. Una preparazione offline fallita lascia la versione precedente al
  proprio posto e non ne presenta una nuova come pronta.

## Interfaccia e accessibilità

La palette confermata è usata come base: sfondo chiaro `#F5F6F8`, superficie
chiara `#FFFFFF`, accento `#16805E`, superficie scura `#20262E`, sfondo scuro
`#13171D`. Testo, bordi, focus, errori, successo e la variante d’accento del
tema scuro sono tonalità derivate e verificate per contrasto. Il tema segue
`prefers-color-scheme`; non c’è un selettore del tema. I font sono pile di font
di sistema, le icone sono SVG inline e non esistono animazioni superflue.

Il layout è centrato, con larghezza massima ragionevole. Su schermi stretti
occupa quasi tutta la larghezza con margini interni, controlli alti almeno
44 px e pulsanti impilati; quando c’è spazio i pulsanti sono affiancati. La
password usa un font monospaziato, può andare a capo con `overflow-wrap:
anywhere`, non ha ellissi, altezze massime o scroll orizzontale e non viene
alterata nel testo. Anche una parola di 1.200 lettere viene mostrata per intero.

L’area della password è un testo selezionabile e raggiungibile da tastiera con
un’etichetta collegata. Non è un’area live e non viene annunciata
automaticamente. La regione live `role="status"` contiene soltanto conferme ed
errori; la copia riuscita sparisce dopo quattro secondi. I messaggi di errore
restano finché un’azione pertinente non li sostituisce.

Sono obiettivi di progetto WCAG 2.2 AA: struttura semantica, etichette
accessibili, ordine di tabulazione naturale, focus visibile, contrasti, target
touch, lingua del documento e preferenza di movimento ridotto. I test
automatici coprono nomi accessibili, ordine di tabulazione, focus visibile,
contrasti misurati, wrapping, lingua e stati; non costituiscono un audit WCAG
completo né una prova con uno screen reader reale.

## Struttura del progetto

```text
AGENTS.md                           memoria operativa e vincoli per chi modifica il progetto
index.html                         pagina unica; contenuto iniziale nascosto finché pronto
manifest.webmanifest               nome, avvio, ambito, colori e icone PWA relativi
css/style.css                      tema chiaro/scuro, layout e stati
js/app.js                          stato volatile, eventi, language switch, copia, errori
js/generator.js                    validazione, campionamento, generazione e invarianti
js/i18n.js                         cinque cataloghi di messaggi, scelta lingua, plurali
js/languages.js                    caricamento locale dei dizionari
js/pwa.js                          registrazione silenziosa e non bloccante del worker
sw.js                              preparazione e servizio della shell statica in elenco
dictionaries/{it,en,fr,de,es}.js  3.000 parole normalizzate per lingua
favicon.svg                        icona locale
icons/                             icone PNG any, maskable e Apple derivate dal marchio
tests/unit/                        test Node dell’algoritmo, dati e sorgenti
tests/browser/                     test Playwright e server statico di test
tests/dictionary/                  test Python dello strumento dizionari
tools/dictionary/                  build offline, manifest, esclusioni e report
tools/icons/                       generatore offline delle icone, non usato a runtime
licenses/CC-BY-SA-4.0.txt          testo integrale della licenza dei dati
LICENSE                            testo della licenza MIT del codice
THIRD_PARTY_NOTICES.md             attribuzioni e modifiche ai dati
_docs/                             specifica e prompt di riferimento, invariati
package.json, pnpm-lock.yaml       dipendenze solo di sviluppo per i test browser
```

Non esiste una procedura di build per pubblicare il sito. `node_modules/`,
`.pnpm-store/` e gli output dei test non fanno parte del sito e sono ignorati.

## Avvio locale

Servire la cartella con un server statico; non aprire `index.html` con
`file://` perché i moduli ES e la CSP richiedono HTTP/HTTPS.

```sh
python3 -m http.server 8000
# aprire http://localhost:8000/
```

In locale `http://localhost` è considerato un contesto sicuro per la Clipboard
API. Su un indirizzo LAN in HTTP semplice la scrittura negli appunti può essere
rifiutata: yapg lo segnala e lascia copiare manualmente. In produzione serve
HTTPS.

## PWA, installazione e uso offline

Il manifest locale collega nome, icone, avvio e ambito relativi alla cartella
pubblicata. L’installazione resta un’azione del browser o del sistema: si può
usare, per esempio, il controllo di installazione della barra degli indirizzi o
del menu di Chrome/Chromium, il comando corrispondente di Chrome su Android o
**Condividi → Aggiungi alla schermata Home** in Safari su iOS/iPadOS. Nomi e
percorsi dipendono da versione e piattaforma. yapg non offre pulsanti, banner o
finestre di installazione e non usa `beforeinstallprompt`; Firefox e i browser
senza installazione restano siti ordinari.

L’avvio e la prima password non attendono il worker. Dopo la generazione iniziale
la registrazione parte in secondo piano, senza messaggi, e prepara la pagina, il
CSS, tutti i moduli, tutti e cinque i dizionari, manifest, favicon e icone. Solo
un insieme completo rende disponibile una versione. La pagina già aperta non
viene presa in controllo con la forza: dopo la preparazione, chiusa e riaperta,
la radice della pubblicazione e `index.html` possono essere serviti dalla cache
anche senza rete. Lì funzionano generazione, cambio lingua e copia con gli stessi
requisiti, messaggi e autorizzazioni del browser. Se la preparazione non è mai
riuscita o la cache è stata rimossa, senza rete l’apertura fallisce come per un
normale sito; non c’è una pagina o una password offline simulata.

Il worker prepara una nuova shell completa prima di renderla disponibile. Una
pagina già aperta continua con la versione con cui è stata caricata; non riceve
ricariche, avvisi o inviti, e la nuova versione si usa a un’apertura successiva
quando il browser la attiva. Un aggiornamento incompleto non sostituisce quello
precedente. I controlli periodici sono del browser. In attivazione vengono
rimosse solo le revisioni yapg precedenti dello stesso scope; cache di altri
progetti sulla stessa origine non vengono toccate. Lo spazio può comunque essere
liberato dal browser e una versione preparata non promette disponibilità offline
in ogni circostanza.

La preparazione e l’aggiornamento usano soltanto i file pubblici locali
elencati in `sw.js`. Il manifest dell’app è anch’esso incluso nell’elenco.
L’installazione, i controlli di aggiornamento e alcune richieste del browser o
del sistema possono dipendere dai loro servizi e dalle loro informative, come
descritto in **Privacy e sicurezza**.

## Dizionari: provenienza, preparazione e licenze

Dettagli completi, attribuzioni e modifiche sono in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Gli URL, le date, i commit, gli
hash SHA-256 degli snapshot e le licenze sono in
[tools/dictionary/sources.json](tools/dictionary/sources.json); i conteggi della
build sono in
[tools/dictionary/build-report.json](tools/dictionary/build-report.json).

Fonti usate:

| Fonte | Uso | Licenza |
|---|---|---|
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords), liste 2018 | forme e frequenza, in inglese/italiano/francese/tedesco/spagnolo | contenuti CC BY-SA 4.0 |
| [English Wiktionary](https://en.wiktionary.org/) tramite estrazioni Kaikki/Wiktextract | lingua, parte del discorso, sensi, etichette d’uso | CC BY-SA 4.0 (e GFDL; yapg usa CC BY-SA 4.0) |

Sono stati fissati il commit FrequencyWords
`525f9b560de45753a5ea01069454e72e9aa541c6`, il dump Wiktionary del 1º ottobre
2026 e l’estrazione Kaikki del 30 ottobre 2026. Le cinque liste di frequenza
contengono 50.000 forme ciascuna; le estrazioni Wiktionary non sono necessarie a
runtime.

La pipeline offline, senza dipendenze Python esterne, si trova in
`tools/dictionary/build_dictionaries.py`:

1. scarta prima della normalizzazione spazi, apostrofi, trattini, numeri e
   punteggiatura; una voce composta non viene ricostruita;
2. normalizza con decomposizione Unicode, rimozione dei diacritici, mappe
   esplicite per `ß/ẞ → ss`, `œ/Œ → oe`, `æ/Æ → ae` e altre lettere non
   decomponibili, poi minuscolizza; conserva solo `^[a-z]{5,}$`, senza limite
   massimo;
3. deduplica **dopo** la normalizzazione, sommando le frequenze delle grafie
   confluite nella stessa stringa;
4. tiene solo lemmi della lingua con parte del discorso lessicale (nome, verbo,
   aggettivo, avverbio) e un senso utilizzabile; scarta forme flesse, voci
   puramente arcaiche/dialettali, nomi propri riconoscibili dalla
   maiuscolizzazione della fonte, abbreviazioni e sensi etichettati come
   volgari, offensivi o denigratori;
5. ordina per frequenza e seleziona 3.000 candidati per lingua, poi li ordina
   alfabeticamente nei moduli pubblicati;
6. applica una revisione lessicale documentata in
   `tools/dictionary/exclusions/{it,en,fr,de,es}.txt`. Sono state escluse ulteriori
   voci (per esempio insulti, slang sessuale, ripetizioni plurali volgari e
   clipping adulti) che le etichette automatiche non catturavano.

Conteggio finale: **3.000 parole per lingua**, 15.000 in totale. Ogni file è
ASCII minuscolo, senza duplicati, con parole di almeno cinque lettere; non c’è
un massimo. Le esclusioni editoriali sono 10 (it), 14 (en), 14 (fr), 12 (de) e
8 (es). La revisione lessicale combina etichette e glossari della fonte con
un esame ragionato dei candidati segnalati; non è una certificazione linguistica
indipendente né una revisione di madrelingua. Le liste finali contengono anche
parole comuni dal significato negativo, anatomico o sensibile che non sono state
classificate come insulti, profanità o termini volgari; la revisione non
garantisce che ogni parola risulti gradita in ogni contesto.

I cinque file `dictionaries/*.js` sono **dati derivati CC BY-SA 4.0**; il testo
della licenza è in `licenses/CC-BY-SA-4.0.txt`. Il codice dell’applicazione è
distribuito separatamente con licenza MIT, il cui testo è in `LICENSE`. Le due
licenze si applicano a file diversi e vanno entrambe rispettate quando si
ridistribuisce il progetto.

### Riprodurre la preparazione

Gli snapshot non sono inclusi nel repository. Lo script può scaricarli e
verificarne gli hash (circa 870 MB compressi) in una directory di lavoro
esterna al sito:

```sh
python3 tools/dictionary/build_dictionaries.py \
  --sources-dir /tmp/yapg-sources --download
```

`--download` usa solo la rete durante questa preparazione offline; senza quel
flag lo script legge i file locali e verifica gli hash. Il risultato sono i
cinque moduli in `dictionaries/` e il report di build. Il download degli
snapshot non fa parte dell’applicazione.

## Aggiungere una lingua

La generazione è indipendente dalla lingua e non va modificata. Per aggiungere
un codice, per esempio `pt`:

1. creare `dictionaries/pt.js` con un export predefinito di un array di almeno
   2.000 parole canoniche normalizzate (minuscole ASCII, almeno cinque lettere,
   uniche dopo la normalizzazione, senza massimo); idealmente derivarle con la
   stessa pipeline e la stessa documentazione di licenza;
2. aggiungere in `js/i18n.js` una voce di `LANGUAGES` con codice, autonimo e
   tutti i messaggi, comprese le forme `characterCount.one/other`;
3. aggiungere in `js/languages.js` il relativo import dinamico locale;
4. aggiungere eventuali parole alla revisione dei dizionari e adattare i test
   specifici per lingua. Le opzioni del selettore sono create automaticamente
   da `LANGUAGES`; non occorre toccare `js/app.js` o `js/generator.js`.

La lingua e il dizionario sono selezionati dallo stesso codice; non esiste un
fallback da un dizionario mancante a un’altra lingua.

## Test

Prerequisiti: Node.js 20 o successivo, Python 3.10 o successivo e, solo per i
test browser, Playwright/Chromium. Playwright è l’unica dipendenza, di
sviluppo; non è usata dal sito.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium

# Tutti i test Node (unità e browser)
pnpm test

# Solo unità
pnpm test:unit

# Solo browser (avvia un server statico di test sotto /yapg/)
pnpm test:browser

# Test dello strumento dizionari
python3 -m unittest discover -s tests/dictionary -p 'test_*.py'
```

Le icone versionate possono essere rigenerate, dopo l’installazione delle
dipendenze di sviluppo, con `node tools/icons/generate-icons.mjs`; il comando usa
Playwright e non fa parte dell’avvio né della pubblicazione del sito.

### Esiti effettivamente eseguiti — 26 dicembre 2026

Ambiente: Node.js 24.22.3, Python 3.15.2, Playwright 1.66.1, Chromium headless
161.0.8219.4 su macOS. Comando principale: `pnpm test`.

- **69/69 test Node superati**, in circa 28 s: 36 test unitari e 33 test browser.
  I test unitari includono 10.000 generazioni per ciascuna delle cinque lingue,
  cioè 50.000 password validate con Web Crypto reale e un controllo
  indipendente; nessuna password è stata stampata nei log dei test. Verificano
  anche manifest, collegamenti relativi, PNG decodificati e proprietà delle
  icone, elenco chiuso della cache, revisione e confini dei moduli PWA.
- **I 20 test browser preesistenti sono superati**. Continuano a coprire tutte e
  cinque le interfacce, preferenze regionali e ordine browser, cambio lingua,
  Genera, conteggio, wrapping di parole enormi, layout a 320/390/768/1440 px,
  temi chiaro/scuro, contrasti misurati, tastiera e focus, copia esatta e reale,
  clipboard assente/negata, esiti asincroni obsoleti, Web Crypto mancante/errore,
  dizionari mancanti/non validi, JavaScript disabilitato, richieste durante le
  azioni, storage vietato e CSP/risorse relative sotto `/yapg/`. Ora distinguono
  le richieste e la cache della shell PWA dalla persistenza di dati dell’utente.
- **I 13 esiti della suite PWA browser sono superati**, con service worker e
  Cache Storage reali. Coprono manifest servito con il MIME corretto, due
  prefissi di pubblicazione sulla stessa origine, preparazione completa dei
  cinque dizionari, riapertura offline della radice e di `index.html`, tutte le
  lingue, generazione e copia offline con permesso concesso e negato, assenza di
  richieste durante le azioni, cache invariata e priva di password, URL con
  query, sconosciuti o di altra origine non intercettati, cache rimossa,
  aggiornamento completo, preparazione fallita e nuovo tentativo, pulizia delle
  sole cache yapg dello scope corrente e degrado silenzioso con API assente,
  registrazione rifiutata, contesto non sicuro o worker bloccato.
- **12/12 test Python superati**, per normalizzazione, scarto di composti e
  punteggiatura, deduplicazione delle frequenze, classificazione delle forme
  flesse, sensi offensivi, uso raro, esclusioni e ordinamento deterministico.
- La copia reale è stata verificata in Chromium con i permessi clipboard; il
  contenuto letto dal test coincide con la password mostrata, anche offline. Il
  test è l’unico punto in cui viene chiamato `readText`, non l’app.

Non sono stati eseguiti in questa consegna, e quindi non vengono dichiarati:
l’installazione e la riapertura in finestra autonoma su Chrome Android, Safari
iOS/iPadOS o Chromium/Safari desktop supportati; un test su un dispositivo
fisico; l’ispezione visiva manuale, che era stata svolta sulla versione 1.0.0 e
non è stata ripetuta perché CSS e struttura visibile non sono cambiati; un audit
WCAG completo; una prova manuale con VoiceOver/NVDA; test su Firefox o
WebKit/Safari; un audit di sicurezza indipendente; una verifica dal vivo su
GitHub Pages. I test ripetuti verificano invarianti e flussi, non dimostrano da
soli la sicurezza crittografica e un manifest valido non prova l’installazione
nel pannello reale del browser. Non sono stati usati test statistici come
sostituto dell’ispezione dell’algoritmo.

## Pubblicazione su GitHub Pages

Il sito non richiede compilazione. I percorsi sono relativi e sono stati
provati serviti sotto i prefissi `/yapg/` e `/altro/`; la PWA richiede HTTPS,
tranne che su `localhost` per lo sviluppo. File mancanti, MIME inadatti, cache
del browser o un host che non serve il worker non bloccano la pagina online.

1. Mettere il contenuto del progetto in un repository pubblico, con
   `index.html` nella radice del branch di pubblicazione.
2. Nel repository: **Settings → Pages → Build and deployment**. Scegliere
   **Deploy from a branch**, branch `main` e directory `/(root)`, poi **Save**.
3. Attendere la pubblicazione e aprire
   `https://<account>.github.io/<nome-repository>/` (oppure
   `https://<account>.github.io/` per un repository `<account>.github.io`).
4. In **Settings → Pages** abilitare **Enforce HTTPS** se non è già attivo.
   GitHub Pages serve il sito in HTTPS, il contesto necessario alla Clipboard
   API.

Non è stato pubblicato nulla online durante questa consegna. La verifica in
sottocartella è stata fatta con un server statico locale; una pubblicazione
GitHub Pages reale resta da controllare dopo il primo deploy.

Se si vuole che il sito pubblico contenga soltanto i file di runtime, pubblicare
una copia con `index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`,
`dictionaries/`, `icons/` e `favicon.svg`. Distribuire la radice dell’intero
progetto rende raggiungibili anche test, strumenti e questa documentazione, ma
non introduce pagine o funzioni dell’interfaccia. Il worker deve restare alla
radice pubblicata, accanto a `index.html`.

## Licenze e decisioni aperte

- **Codice:** licenza MIT, scelta dal committente il 26 dicembre 2026 e
  riportata nel file `LICENSE` (Copyright © 2026 yapg contributors). Vale per
  il codice applicativo e la documentazione originale del progetto.
- **Dizionari:** i dati derivati in `dictionaries/` restano sotto licenza
  CC BY-SA 4.0, con le attribuzioni e gli obblighi di condivisione indicati in
  `THIRD_PARTY_NOTICES.md`. Non sono coperti dalla licenza MIT del codice.
- Non è stata eseguita una revisione legale indipendente né una certificazione
  linguistica da madrelingua.
- Non è stata pubblicata online alcuna versione del sito.

## Limiti noti

- Alcuni servizi impongono lunghezze massime o regole sui caratteri incompatibili
  con alcune o con tutte le password generate. yapg non introduce un limite
  massimo e non modifica automaticamente la password per soddisfare policy
  esterne.
- Il modello di privacy non può controllare log dell’hosting, cache del browser,
  estensioni, software del dispositivo o cronologia degli appunti. La cache PWA
  è volutamente persistente e può essere rimossa dal browser.
- Installabilità, controlli di aggiornamento e disponibilità offline dipendono da
  browser, sistema operativo, HTTPS e spazio concesso. Non tutti i browser
  installano web app; yapg non aggiunge un proprio invito e non può segnalare in
  pagina se la preparazione o l’attivazione siano avvenute. Senza una cache
  completa la riapertura offline fallisce come un sito non disponibile.
- La sicurezza dipende dall’implementazione Web Crypto del browser e
  dall’integrità dei file statici serviti. Se Web Crypto manca o fallisce non
  esiste un’alternativa.
- Il sito è progettato per browser moderni con moduli ES, `crypto.getRandomValues`
  e `navigator.clipboard`. La Clipboard API può mancare o essere negata; in tal
  caso resta la copia manuale.
- La revisione lessicale non elimina ogni parola che possa risultare spiacevole
  o fraintendibile in contesti particolari; le fonti lessicali possono contenere
  errori propri.

## Riferimenti tecnici

- MDN, Web Crypto `getRandomValues`:
  <https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues>
- MDN, Clipboard `writeText`:
  <https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText>
- GitHub Docs, GitHub Pages:
  <https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages>
