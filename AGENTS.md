# AGENTS.md — memoria operativa di yapg

Questo file vale per l’intero repository. Serve a chi modifica yapg in futuro:
descrive vincoli, confini e verifiche che non devono andare persi. Non sostituisce
i requisiti.

## Autorità e fonti

- I requisiti funzionali e tecnici sono in
  [`_docs/yapg-analisi-funzionale.md`](_docs/yapg-analisi-funzionale.md).
- Il [README](README.md) descrive uso, architettura, preparazione dei dati,
  pubblicazione e risultati delle verifiche.
- Le licenze e le attribuzioni sono in [LICENSE](LICENSE),
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) e
  [`licenses/`](licenses).
- In caso di conflitto tra questi file e una richiesta, non scegliere in
  autonomia: segnala l’incongruenza e non modificare i requisiti. Una richiesta
  esplicita dell’utente può cambiare il perimetro del progetto; in tal caso
  aggiorna anche la documentazione pertinente.
- Non modificare `_docs/` se non viene richiesto.

## Identità e perimetro

- yapg sta per **Yet Another Password Generator**. Il nome `yapg` è sempre
  minuscolo; l’espansione inglese è invariabile.
- È una singola pagina statica HTML5, CSS3 e JavaScript nativo, pubblicabile
  senza build anche sotto un percorso `/repository/` e installabile come PWA
  progressiva. Non introdurre framework, backend, build obbligatoria, database,
  account o servizi remoti.
- Le lingue supportate sono Italiano, English, Français, Deutsch ed Español. Ogni
  interfaccia deve avere il dizionario della stessa lingua.
- Le modalità sono due. **Parole**, predefinita: 1–20 parole (5 di default) e 1–5
  cifre per parola (1 di default); `W` blocchi `ParolaNumero` separati da `W−1`
  trattini, con parole distinte, numeri di `k` cifre distinti come intere
  sequenze, zeri iniziali e cifre ripetute ammessi; vale `W≤10^k`. Le parole sono
  ASCII minuscole di almeno cinque lettere, senza massimo, e solo l’iniziale è
  maiuscola. **Caratteri casuali**: 8–128 caratteri (20 di default), simboli
  inclusi di default; alfabeto ASCII esatto di 62 caratteri o 86 con i 24 simboli
  fissati; almeno una maiuscola, una minuscola, una cifra e, se abilitato, un
  simbolo; ripetizioni ammesse.
- Non aggiungere funzioni fuori perimetro o altri parametri: cronologia, verifica
  di password, elenchi o insiemi personalizzati, ulteriori modalità, generazione
  multipla, selettore del tema, barre di robustezza, contenuti di riempimento o
  tracciamento. Una nuova funzione richiede una richiesta esplicita e, se incide
  sui requisiti, un aggiornamento concordato della specifica.

## Invarianti non negoziabili

- La casualità di produzione viene solo da Web Crypto:
  `crypto.getRandomValues()`. Non usare `Math.random()` né fallback. Se Web
  Crypto manca o fallisce, non produrre password insicure.
- Il campionamento usa rejection sampling non distorto. In modalità Parole le
  estrazioni di `W` parole e di `W` numeri sono separate, uniformi e senza
  reinserimento; non mutare i dizionari originali. L’unicità dei numeri riguarda
  l’intera sequenza di `k` cifre, non le singole cifre. In modalità Caratteri
  casuali si campiona l’intera sequenza e, se manca una classe, si scarta tutta e
  si ricomincia: non correggere, sostituire o spostare caratteri. Non usare una
  costruzione preventiva delle classi come sostituto.
- Oltre alla regex parametrica, verifica sempre interezza della stringa, assenza
  di residui, appartenenza al dizionario, numero esatto di cifre e unicità di
  parole e numeri interi; nella casuale verifica lunghezza, alfabeto e classi. Il
  conteggio mostrato è la lunghezza letterale, compresi cifre, simboli e trattini;
  l’interfaccia non deve troncare, usare ellissi o alterare il testo.
- Non inserire la password in aree live. Deve essere selezionabile e accessibile
  su richiesta; le regioni live contengono solo stati ed errori.
- Lo stato volatile contiene solo quanto serve: password corrente, lingua,
  modalità, valori confermati separati delle due modalità, dizionari validati e
  contatori. Non persistere cookie, `localStorage`, `sessionStorage`, IndexedDB,
  cronologia, lingua, modalità o parametri. Un caricamento nuovo parte da Parole,
  `W=5`, `k=1`, `L=20` e simboli attivi. La sola Cache Storage ammessa è quella
  descritta sotto, gestita dal service worker e contenente esclusivamente asset
  pubblici in elenco. Nessuna password, password precedente, appunto, lingua,
  modalità, parametro, esito, preferenza o messaggio applicativo entra nella
  cache, in URL, log, errori, telemetria o query string. Il worker non legge DOM,
  stato o appunti e non ascolta messaggi.
- Tutte le risorse di runtime sono locali e vengono caricate all’inizializzazione,
  compresi i cinque dizionari. Oltre a quelle autonome del browser, sono ammesse
  solo le richieste di sola lettura necessarie al worker per preparare o
  aggiornare gli asset locali in elenco. Dopo il caricamento non devono partire
  richieste per generare, cambiare lingua, modalità o parametri, o copiare. Non
  introdurre CDN, font remoti, tracker, API o risorse esterne. Mantieni i percorsi
  relativi e la CSP.
- Generare sostituisce la password senza copiarla. Un cambio effettivo di
  modalità, parametro valido o lingua rende invalide conferme e tentativi pendenti e
  produce subito una nuova password; selezionare lingua o modalità già attiva non
  è un cambio effettivo. I campi numerici si applicano solo al valore confermato
  (cambio, uscita, Invio, passo numerico), non a ogni tasto. La lingua genera una
  nuova password anche in modalità Caratteri casuali. I valori non validi non
  vengono arrotondati né corretti: rimuovono la password, disabilitano Genera e
  Copia e lasciano lingua, modalità e campi utilizzabili; appena tornano validi si
  genera. Un dizionario invalido blocca solo la modalità Parole.
- La copia avviene solo per azione esplicita e usa
  `navigator.clipboard.writeText(stringaEsatta)`, senza spazi o fine riga aggiunti
  e senza leggere gli appunti. Mostra la conferma solo dopo la scrittura riuscita.
  Una generazione, un cambio effettivo o un tentativo più recente deve rendere
  ininfluente ogni esito asincrono precedente, anche se la scrittura vecchia
  termina dopo.
- In caso di clipboard assente/negata la password resta selezionabile e copiabile a
  mano; nessun falso successo. In caso di dizionario non valido o generazione
  fallita non mostrare una password vecchia come corrente e disabilita la copia.
  In caso di Web Crypto assente blocca la generazione; lingua, modalità e campi
  restano utilizzabili. Il passaggio alla casuale non deve dipendere dalla
  validità o dalla riuscita generazione nel dizionario.

## Architettura e confini

- [`js/generator.js`](js/generator.js): unica fonte di limiti, predefiniti,
  modalità, alfabeti e simboli, con validazione della configurazione, i due
  generatori puri, rejection sampling e invarianti; non dipende da DOM, lingua o
  stato dell’interfaccia. L’app importa questi dati invece di ripeterli.
- [`js/i18n.js`](js/i18n.js): cataloghi completi delle cinque lingue, scelta della
  lingua dalle preferenze del browser, pluralizzazione del conteggio e
  sostituzione di segnaposto controllati. Etichette, aiuti ed errori di entrambe
  le modalità devono essere completi e tradotti.
- [`js/languages.js`](js/languages.js): import dinamici locali di tutti i dizionari
  durante l’inizializzazione. I dizionari sono moduli dati, non risorse da
  scaricare al cambio lingua.
- [`js/app.js`](js/app.js): unico orchestratore di stato volatile, modalità e
  parametri, conferma dei campi numerici, eventi, errori, conferme, timer e
  protezione dagli esiti asincroni obsoleti. Non spostare qui l’algoritmo di
  generazione.
- [`js/pwa.js`](js/pwa.js): soltanto la registrazione best-effort del worker,
  chiamata senza attenderla dopo la prima generazione. Non deve contenere stato,
  generazione, DOM o gestione degli errori visibili. API assente, contesto non
  sicuro e rifiuto della registrazione sono silenziosi.
- [`sw.js`](sw.js): worker autonomo per la preparazione e il servizio della sola
  shell pubblica elencata esplicitamente. Non importa codice applicativo e non
  usa DOM, Clipboard, storage, messaggi o generatore. Installa una revisione
  solo dopo aver ottenuto tutti gli asset in una cache nuova; se fallisce,
  elimina solo quella nuova e lascia intatta la precedente. In attivazione pulisce
  solo le proprie cache obsolete dello stesso scope. Non usare `skipWaiting`,
  `clients.claim`, ricariche o controlli di aggiornamento propri. Per ogni
  modifica a un asset in elenco occorre incrementare la revisione esplicita.
- [`manifest.webmanifest`](manifest.webmanifest), `icons/` e i collegamenti in
  `index.html`: identità, avvio, ambito e icone sono relativi all’app e devono
  funzionare anche in una sottocartella. Le icone PNG derivano dal marchio del
  favicon; il generatore locale in `tools/icons/` non è un requisito di runtime
  né di pubblicazione. La CSP consente soltanto manifest e worker propri.
- [`index.html`](index.html) e [`css/style.css`](css/style.css): struttura e
  presentazione. Usa `textContent`, non HTML costruito da dati, e non ricorrere a
  `eval`, `innerHTML` o script inline. Mantieni tema automatico, focus visibile,
  target touch, contrasti, wrapping senza overflow, `prefers-reduced-motion`,
  avviso `noscript` e lingua del documento. Il gruppo delle modalità è un
  fieldset con legenda e radio native; i campi numerici hanno intervalli e
  indicazioni associati. Gli errori di configurazione sono collegati ai controlli
  con `aria-describedby` e `aria-invalid` (entrambi i campi per `W>10^k`) e live
  senza duplicazioni; la password non entra mai nelle regioni live. Un cambio non
  sposta il focus.
- Le icone dell’interfaccia sono SVG locali; quelle PWA sono PNG locali derivati
  dal marchio. I font sono pile di sistema. L’obiettivo è WCAG 2.2 AA, ma non
  dichiarare conformità piena senza prove; distingui test automatici, controlli
  manuali e verifiche non eseguite.
- Playwright è una dipendenza solo di sviluppo. Non aggiungere dipendenze runtime o
  un build obbligatorio senza necessità e approvazione. Nessun controllo o invito
  all’installazione o all’aggiornamento deve comparire nell’interfaccia.

## Dizionari, lingue e licenze

- I dizionari pubblicati stanno in `dictionaries/{it,en,fr,de,es}.js`: 2.000–4.000
  parole valide e uniche dopo la normalizzazione, idealmente 3.000 per lingua, con
  fonti e licenze verificabili. Non gonfiare i conteggi.
- Non modificare a mano le liste generate. Usa lo strumento offline
  [`tools/dictionary/build_dictionaries.py`](tools/dictionary/build_dictionaries.py),
  gli snapshot fissati in [`tools/dictionary/sources.json`](tools/dictionary/sources.json)
  e le esclusioni editoriali in `tools/dictionary/exclusions/`. Le fonti grezze
  scaricate non vanno nel repository e `tools/dictionary/sources/` è ignorata.
- La normalizzazione rimuove i diacritici, applica le mappe esplicite delle
  legature e delle lettere non decomponibili, converte in ASCII minuscolo e
  deduplica dopo la trasformazione. Scarta spazi, punteggiatura e composti non
  ammissibili senza ricostruirli. Non inventare parole o varianti.
- Le fonti lessicali sono FrequencyWords e Wiktionary tramite Kaikki/Wiktextract.
  Prima di cambiare fonte verifica licenza, attribuzione e riproducibilità; non
  usare contenuti di licenza incerta. Aggiorna manifest, report, avvisi e README
  quando cambiano dati, conteggi o trasformazioni.
- Aggiungere una lingua significa aggiungere un dizionario valido, i messaggi in
  `i18n.js`, il relativo loader in `languages.js` e i test necessari. Le opzioni
  del selettore derivano da `LANGUAGES`; l’algoritmo di generazione non va
  modificato per una nuova lingua. Ogni testo nuovo o modificato va verificato in
  tutte le lingue, comprese etichette accessibili ed errori.
- Il codice è sotto licenza MIT (vedi `LICENSE`); i dizionari derivati sono dati
  CC BY-SA 4.0 e mantengono attribuzioni e obblighi di condivisione. Non
  relicenziare i dati né cambiarne le note senza una decisione esplicita.

## Comandi di verifica

Eseguire dalla radice del repository. Dopo un checkout pulito servono le
dipendenze di sviluppo e Chromium per i test browser; il sito non ne ha bisogno.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium

pnpm test:unit
pnpm test:browser
pnpm test

python3 -m unittest discover -s tests/dictionary -p 'test_*.py'

python3 tools/dictionary/build_dictionaries.py \
  --sources-dir /tmp/yapg-sources --download
```

`pnpm test` include unitari e browser e può essere lento; i comandi Python
riguardano lo strumento dizionari. La preparazione con `--download` richiede
rete e snapshot grandi: non farla a runtime e non aggiungerli a Git. Il README
riporta lo stato e i risultati datati delle verifiche; non copiare quei numeri
qui, perché invecchiano. Non dichiarare superato un controllo che non hai
eseguito. Se aggiungi o cambi test significativi, aggiorna i risultati solo dopo
un’esecuzione reale.

## Prima e dopo una modifica

1. Leggi il requisito pertinente e i test che lo riguardano; controlla lo stato
   Git e preserva le modifiche altrui. Non fare riformattazioni o refactor fuori
   dall’obiettivo.
2. Mantieni i confini tra moduli e i percorsi relativi; non allentare CSP,
   controlli di sicurezza, accessibilità o validazioni per far passare un test.
3. Esegui i test pertinenti; se cambia comportamento condiviso, esegui l’intera
   suite. Controlla anche i casi limite e le lingue coinvolte, non solo il percorso
   felice. Non inserire password generate nei log o nei documenti.
4. Non fare commit, push, deploy o pubblicazione online senza richiesta esplicita.
5. Aggiorna la documentazione per ciò che è cambiato e riporta con onestà comandi
   eseguiti, esiti e verifiche rimaste da fare.

## Manutenzione di questa memoria

Aggiorna `AGENTS.md` nello stesso intervento che modifica architettura, comandi,
fonti, licenze o vincoli fondamentali. Tienilo breve e normativo: i dettagli
appartengono alla specifica e al README. Usa percorsi relativi, non inserire
percorsi assoluti della macchina, segreti, password reali o elenchi espliciti di
termini offensivi. Se questo file contraddice le fonti canoniche, prevalgono le
fonti canoniche: segnala la contraddizione e correggi la memoria.
