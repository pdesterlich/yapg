# yapg — Analisi funzionale e tecnica

**Yet Another Password Generator**

Versione 1.2 — 26 dicembre 2026

Stato: versione 1.1 implementata; estensione 1.2 specificata e non ancora implementata.

## 1. Obiettivo e perimetro

yapg è una pagina web pubblica da utilizzare senza autenticazione, destinata alla generazione locale di password in due modalità. Nella modalità predefinita una password è composta da parole della lingua attiva, ciascuna seguita da un numero; nella modalità alternativa è una sequenza casuale di caratteri. L'utente può scegliere la lingua, la modalità, i relativi parametri, generare una password e copiarla negli appunti. L'applicazione ha un'interfaccia minimalista, è utilizzabile anche da smartphone ed è pubblicabile come sito statico (ad esempio su GitHub Pages).

Non sono previsti account, backend, API applicative, database, storico, verifica di password, altre modalità oltre a quelle descritte, generazione multipla, personalizzazione dei singoli caratteri o dei simboli, pubblicità, telemetria o tracciamento.

Dalla versione 1.1, yapg è anche una PWA installabile sui browser e sui dispositivi che offrono questa possibilità. Dopo una prima visita riuscita e il completamento della preparazione offline, può essere aperta e usata senza rete. L'installazione avviene esclusivamente tramite i controlli del browser o del sistema operativo: la pagina non aggiunge pulsanti, banner o inviti all'installazione e non promette che l'installazione sia disponibile ovunque. La PWA è un miglioramento progressivo e non modifica il formato, la generazione o il funzionamento online dell'applicazione.

La versione 1.2 estende la modalità a parole con numero di parole e cifre per parola configurabili e introduce la modalità casuale con lunghezza e simboli configurabili. Le modalità restano due: non sono previsti altri tipi di password, elenchi di parole o insiemi di simboli scelti dall'utente.

## 2. Requisiti funzionali

| ID | Requisito | Criterio di accettazione |
|---|---|---|
| RF-01 | In modalità parole una password è composta esattamente da W blocchi, con W scelto secondo RF-24. | Ogni generazione produce il numero di blocchi richiesto. |
| RF-02 | I blocchi sono separati da un trattino ASCII (-). | Sono presenti W−1 trattini e nessun altro separatore; con W=1 non sono presenti trattini. |
| RF-03 | Ogni blocco contiene una parola con iniziale maiuscola, lettere successive minuscole, seguita senza separatore da un numero di esattamente k cifre. | Corrispondenza all'espressione regolare parametrica indicata sotto. |
| RF-04 | I vocaboli normalizzati contengono almeno cinque lettere ASCII. Non si impone una lunghezza massima. | Nessuna parola inferiore a cinque lettere; nessun troncamento. |
| RF-05 | Le cifre ammesse sono 0–9 in ogni posizione, compresa la prima. | Ogni numero è una sequenza ASCII di k cifre; sono ammessi zeri iniziali e cifre ripetute. |
| RF-06 | Le W parole sono distinte. | L'insieme dei vocaboli canonici estratti contiene W elementi. |
| RF-07 | I W numeri sono distinti come intere sequenze di k cifre. | Nessun numero è ripetuto nella password; cifre uguali possono invece comparire in numeri diversi o nello stesso numero. |
| RF-08 | La password usa esclusivamente parole della lingua selezionata. | Ogni parola è presente nel relativo dizionario validato. |
| RF-09 | Sono disponibili IT, EN, FR, DE ed ES. | Interfaccia e dizionario sono disponibili in tutte e cinque le lingue. |
| RF-10 | Generazione automatica all'inizializzazione valida. | La prima password appare senza interazione. |
| RF-11 | Generazione automatica al cambio effettivo di lingua. | L'interfaccia cambia lingua e viene generata una nuova password nella modalità attiva con gli stessi parametri; in modalità parole usa il relativo dizionario. |
| RF-12 | Il pulsante Genera produce una nuova estrazione e sostituisce la password visualizzata. | I vincoli rimangono rispettati; nessuno storico. |
| RF-13 | Il pulsante Copia trasferisce esclusivamente la password corrente negli appunti. | Contenuto identico al testo della password, senza spazi o fine riga aggiuntivi. |
| RF-14 | Viene mostrata la lunghezza effettiva della password. | Il conteggio comprende tutti i caratteri, compresi zeri iniziali, simboli e trattini, e si aggiorna a ogni generazione. |
| RF-15 | La conferma di copia è temporanea e viene mostrata solo dopo il successo. | Errore tradotto se la copia non riesce; copia manuale possibile. |
| RF-16 | Lingua, modalità e parametri non sono memorizzati. | Ricaricando la pagina, la lingua viene determinata nuovamente dal browser e la modalità e i parametri tornano ai valori predefiniti. |
| RF-17 | Non è presente un indicatore dinamico di robustezza. | Nessun misuratore o stima fuorviante nella schermata. |
| RF-18 | yapg dispone di un manifest locale dell'app con identità, avvio, ambito e presentazione in finestra autonoma. | Il manifest è collegato alla pagina, valido, usa percorsi relativi e descrive il nome yapg, l'avvio, l'ambito e icone locali adatte all'installazione. |
| RF-19 | Nei browser e sistemi che consentono l'installazione di web app, yapg può essere installata e aperta come app. | I controlli del browser o del sistema operativo possono installarla e aprirla fuori da una scheda; la pagina non offre un proprio pulsante o invito e l'interfaccia ordinaria non cambia. |
| RF-20 | Dopo una prima visita riuscita e il completamento della preparazione offline, yapg è utilizzabile senza rete. | Con la rete disattivata si può riaprire l'app e generare, cambiare lingua e tentare la copia con gli stessi requisiti, messaggi ed esiti dipendenti dalle autorizzazioni del browser. |
| RF-21 | Gli aggiornamenti non interrompono l'uso in corso. | Una nuova versione completa diventa operativa a un successivo avvio; una pagina già aperta non viene ricaricata o modificata a forza e non riceve avvisi aggiuntivi. |
| RF-22 | Installazione, service worker o offline non disponibili non impediscono l'uso ordinario online. | Se l'installazione o la preparazione offline falliscono, la pagina resta utilizzabile con rete e con tutte le funzioni online, comprese entrambe le modalità; non viene dichiarata una disponibilità offline inesistente. |
| RF-23 | Sono disponibili due modalità: Parole, predefinita, e Caratteri casuali. | Un controllo consente di scegliere la modalità; all'avvio è selezionata Parole e la modalità attiva determina formato e regole della password. |
| RF-24 | In modalità parole si possono scegliere W da 1 a 20 e k da 1 a 5. | I valori predefiniti sono W=5 e k=1; il numero di parole e quello di cifre per parola sono controlli distinti e interi. |
| RF-25 | In modalità casuale si possono scegliere da 8 a 128 caratteri e includere o omettere i simboli. | La lunghezza predefinita è 20 e i simboli sono inclusi per impostazione predefinita; restano 5 parole e 1 cifra per parola come predefiniti della modalità parole. |
| RF-26 | La password casuale usa solo l'alfabeto ASCII abilitato e contiene almeno un carattere di ogni classe abilitata. | Con simboli attivi: almeno una maiuscola, una minuscola, una cifra e un simbolo; senza simboli: almeno una maiuscola, una minuscola e una cifra. Le sequenze valide sono equiprobabili. |
| RF-27 | Modalità e parametri validi si applicano subito. | Il cambio effettivo di modalità o di un valore valido produce immediatamente una nuova password; Genera resta disponibile per una nuova estrazione con gli stessi valori. |
| RF-28 | Una configurazione non valida non produce password né viene corretta automaticamente. | Messaggio localizzato, password precedente non più mostrata come corrente e azioni Genera e Copia disabilitate; modalità, lingua e controlli restano utilizzabili per correggere. |
| RF-29 | Un dizionario non valido non blocca le funzioni che non lo richiedono. | La modalità parole mostra l'errore e non genera; la modalità casuale, il selettore della lingua e il passaggio all'altra modalità restano utilizzabili. |

### 2.1 Formato

In modalità parole, con W parole e k cifre per parola, lo schema è costituito da W blocchi `ParolaNumero` separati da un trattino ASCII. `Numero` è sempre una sequenza di esattamente k cifre, compresi eventuali zeri iniziali.

Esempio esclusivamente illustrativo del caso predefinito W=5, k=1 (non utilizzare come password reale): `Limone3-Cavallo7-Pianeta2-Tavolo9-Bosco4`

Esempio illustrativo con W=3, k=2: `Limone21-Cavallo07-Pianeta42`. `21`, `07` e `42` sono tre numeri distinti; lo zero iniziale di `07` fa parte della password. `Limone22-Cavallo22-Pianeta31` non è valido perché ripete il numero `22`, mentre `Limone22-Cavallo21-Pianeta12` è valido purché le parole siano distinte e appartengano al dizionario. Le cifre possono quindi ripetersi, ma le intere sequenze che formano i numeri no.

Per W parole, la lunghezza è la somma delle lunghezze delle parole, più W×k cifre, più W−1 trattini. Con W=5 e k=1 la lunghezza minima teorica è 34: 5 × (5 lettere + 1 cifra) + 4 trattini. Il massimo dipende dalle parole ammissibili e dai valori scelti; la singola parola non ha un limite artificiale di lunghezza.

Espressione regolare strutturale parametrica, con ancoraggi all'intera stringa e W e k sostituiti dai valori validi scelti:

```regex
^[A-Z][a-z]{4,}[0-9]{k}(?:-[A-Z][a-z]{4,}[0-9]{k}){W-1}$
```

Oltre alla corrispondenza strutturale, il validatore deve controllare W blocchi, W−1 trattini, unicità delle parole, unicità dei numeri come intere sequenze di k cifre, appartenenza delle parole al dizionario e assenza di qualsiasi carattere residuo, compresi spazi e fine riga. Le parole sono confrontate nella forma canonica minuscola normalizzata. Deve inoltre rifiutare una configurazione con W>10^k, perché non esistono abbastanza numeri distinti: l'unico caso impossibile ammesso dagli intervalli è W>10 con k=1.

In modalità casuale la password è un'unica sequenza di esattamente L caratteri, senza separatori, scelta dall'alfabeto ASCII abilitato secondo RF-25 e RF-26. La lunghezza mostrata è sempre il numero letterale di caratteri, compresi eventuali simboli; non viene troncata, riformattata o cambiata per andare a capo.

La non ripetizione è richiesta **all'interno della medesima password**, non fra generazioni diverse: non si memorizza uno storico e una coincidenza casuale fra due generazioni è possibile.

## 3. Dizionari e localizzazione

| Lingua | Codice | Nome nel selettore | Obiettivo parole valide |
|---|---|---|---:|
| Italiano | it | Italiano | 3.000 |
| Inglese | en | English | 3.000 |
| Francese | fr | Français | 3.000 |
| Tedesco | de | Deutsch | 3.000 |
| Spagnolo | es | Español | 3.000 |

L'obiettivo è 3.000 parole per lingua. Ogni dizionario deve contenerne da 2.000 a 4.000, dopo normalizzazione, deduplicazione e filtraggio. Totale obiettivo: 15.000 (intervallo 10.000–20.000). Le liste sono indipendenti, pubbliche, versionabili e incorporate come risorse statiche del progetto; tutte sono caricate all'inizializzazione. Sono impiegate solo dalla modalità parole; la modalità casuale non consulta i dizionari.

### 3.1 Requisiti lessicali

- Termini reali nella lingua indicata, di uso comune, riconoscibili e preferibilmente facili da leggere.
- Escludere abbreviazioni, nomi propri, espressioni offensive o volgari, numeri, spazi, apostrofi, trattini e altra punteggiatura. La revisione lessicale è necessaria; il filtro automatico da solo non garantisce la qualità semantica.
- Normalizzare le parole in minuscolo ASCII (`a-z`) prima del controllo finale.
- Accettare solamente forme canoniche composte da almeno cinque lettere; non imporre lunghezza massima.
- Eliminare duplicati anche quando derivano da parole originarie differenti che diventano identiche dopo la normalizzazione.
- Non creare parole fittizie, varianti artificiali o duplicati per raggiungere la soglia numerica.
- Utilizzare fonti reali con licenze compatibili con la redistribuzione pubblica. Documentare nome, versione/data, URL, licenza e trasformazioni; includere attribuzioni e avvisi richiesti. La licenza del codice non sostituisce quelle dei dati.

### 3.2 Normalizzazione

La normalizzazione si esegue nella preparazione dei dati, non modificando le parole in maniera imprevedibile durante la generazione. Si propone una trasformazione deterministica: rimozione dei segni diacritici Unicode, conversione esplicita di legature e lettere non decomponibili come ß → ss, œ → oe e æ → ae, minuscolizzazione e validazione ASCII. Le voci con spazi o punteggiatura sono scartate, non concatenate.

Esempi: Qualità → qualita, Étoile → etoile, Bücher → bucher, Straße → strasse, Montaña → montana. Cœur → coeur (cinque lettere). La maiuscola iniziale viene applicata soltanto all'estrazione.

### 3.3 Comportamento multilingua

All'avvio si considerano le preferenze del browser in ordine (navigator.languages, con navigator.language come ripiego), ricondotte ai codici primari supportati; ad esempio it-CH → it. Si usa la prima lingua supportata, oppure en se nessuna lo è. Il selettore mostra sempre le cinque lingue tramite i rispettivi autonimi. Il cambio manuale aggiorna simultaneamente testi, attributo HTML lang, titolo della pagina, messaggi accessibili e, quando serve, il dizionario. Nella modalità parole genera quindi una nuova password con il dizionario della lingua attiva; nella modalità casuale genera comunque una nuova password, anche se il suo alfabeto non dipende dalla lingua. L'acronimo yapg e l'espansione inglese del nome sono un'identità invariabile.

Non memorizzare lingua, modalità o parametri fra sessioni e non usare servizi di traduzione al runtime.

## 4. Generazione casuale e integrità

**Fonte di casualità:** Web Crypto API (`crypto.getRandomValues()`). Vietato `Math.random()` per la generazione, anche come fallback.

Per la selezione di indici interi uniformi si usa il rejection sampling: con un intero casuale uint32, per un intervallo di ampiezza n, si scartano i valori pari o superiori a floor(2^32 / n) × n e si usa il resto modulo n soltanto per i valori accettati. L'obiettivo è evitare il bias introdotto dal semplice modulo. Per l'estrazione senza reinserimento si può utilizzare un Fisher–Yates parziale o un algoritmo equivalente, evitando la mutazione dei dizionari originali. Se la sorgente casuale non è disponibile o la generazione fallisce, non si producono password alternative con metodi insicuri.

### 4.1 Procedimento in modalità parole

1. Validare W, k, il dizionario selezionato e la condizione W≤10^k.
2. Estrarre in modo uniforme e senza reinserimento W parole, indipendentemente dal passaggio successivo.
3. Indicare con M=10^k il numero di possibili numeri di k cifre. Estrarre in modo uniforme e senza reinserimento W interi da 0 a M−1, poi rappresentare ciascuno con esattamente k cifre decimali, aggiungendo gli zeri iniziali necessari. Le cifre possono ripetersi dentro un numero e fra numeri diversi; ciò che non può ripetersi è l'intero numero.
4. Associare per posizione una parola e un numero, applicare a ciascuna parola l'iniziale maiuscola e concatenare parola e numero senza separatore. Unire i W blocchi con W−1 trattini.
5. Controllare struttura, appartenenza al dizionario, unicità di parole e numeri interi, assenza di residui e lunghezza letterale; visualizzare la password e il conteggio.
6. Conservare la password corrente nello stato volatile necessario al funzionamento.

### 4.2 Procedimento in modalità casuale

1. Validare la lunghezza L e la scelta relativa ai simboli.
2. Costruire l'alfabeto: 26 maiuscole ASCII, 26 minuscole ASCII e 10 cifre; se i simboli sono attivi, aggiungere i 24 simboli `!@#$%^&*()-_=+[]{};:,.?/`. L'alfabeto comprende quindi 62 caratteri senza simboli o 86 con simboli.
3. Estrarre L caratteri indipendentemente e uniformemente dall'alfabeto abilitato. Se nella sequenza manca una qualsiasi delle classi richieste (maiuscole, minuscole, cifre e, con simboli attivi, simboli), scartare l'intera sequenza e ripetere l'estrazione. Non aggiustare, spostare o sostituire singoli caratteri della sequenza rifiutata.
4. Controllare che la password abbia esattamente L caratteri, usi solo l'alfabeto abilitato e contenga tutte le classi richieste; visualizzare la password e il conteggio letterale.
5. Conservare la password corrente nello stato volatile necessario al funzionamento.

Il rifiuto dell'intera sequenza rende equiprobabili tutte le sequenze valide; costruire prima le classi obbligatorie e poi mescolarle può invece introdurre una distribuzione non uniforme e non è accettato come sostituto. La modalità casuale non richiede né consulta dizionari. Una sequenza può contenere caratteri ripetuti e non deve contenere ogni simbolo disponibile.

### 4.3 Entropia teorica (documentazione, non UI)

In modalità parole, con N parole canoniche equiprobabili, W parole distinte, k cifre per parola e M=10^k numeri distinti:

- combinazioni: P(N,W) × P(M,W), dove P(n,r) = n!/(n−r)!;
- entropia ideale in bit: log2 del numero di combinazioni;
- la condizione di validità è W≤N e W≤M.

Con W=5 e k=1, P(10,5) = 30.240 e i valori restano quelli già documentati:

| Parole per dizionario | Entropia teorica approssimata |
|---:|---:|
| 2.000 | 69,7 bit |
| 3.000 | 72,6 bit |
| 4.000 | 74,7 bit |

In modalità casuale, dette L la lunghezza e A la dimensione dell'alfabeto abilitato, non tutte le sequenze di A^L sono ammesse: devono contenere ogni classe richiesta. Il numero di sequenze valide si ottiene per inclusione-esclusione sulle classi obbligatorie, sottraendo cioè le sequenze prive di almeno una classe e ripristinando quelle prive di più classi. Con simboli attivi le classi hanno dimensioni 26, 26, 10 e 24, con A=86; senza simboli hanno dimensioni 26, 26 e 10, con A=62. L'entropia teorica è il logaritmo in base 2 del numero di sequenze valide.

Le iniziali maiuscole, i trattini fissi e la formattazione decimale dei numeri non aggiungono entropia oltre a quella delle scelte descritte. Parametri piccoli possono ridurre l'entropia: l'interfaccia non mostra stime né barre di robustezza e non impedisce configurazioni valide solo perché producono password deboli. Questi valori sono teorici, non una garanzia di sicurezza rispetto a ogni minaccia; presuppongono l'algoritmo uniforme e l'integrità dei dati. I dizionari sono pubblici e non devono essere considerati segreti.

## 5. Esperienza utente e identità

### 5.1 Layout essenziale

- Identità: **yapg** (Yet Another Password Generator), senza variazioni della grafia.
- Selettore della lingua, in alto a destra.
- Contenitore centrale: titolo del prodotto, impostazioni della generazione, zona della password, conteggio dei caratteri, azioni Genera e Copia. Il titolo e la descrizione non devono promettere che la password sia sempre leggibile o fatta di parole.
- Impostazioni: selettore fra le modalità Parole e Caratteri casuali; nella prima, un campo per il numero di parole e uno per le cifre per parola; nella seconda, un campo per il numero di caratteri e una casella per includere i simboli. Sono controlli nativi etichettati, con i valori predefiniti e gli intervalli indicati in RF-24 e RF-25. Si mostrano solo i parametri pertinenti alla modalità attiva, senza perdere in memoria i valori dell'altra.
- Una breve informazione sulla generazione locale e sulla mancata trasmissione della password.
- Messaggi temporanei di stato e di errore quando necessari. Nessuna navigazione, registrazione, impostazione aggiuntiva rispetto a quelle descritte, pubblicità o contenuto ornamentale superfluo.
- Nessun controllo o messaggio relativo all'installazione o all'aggiornamento della PWA. Quando è aperta come app, yapg conserva la stessa struttura; l'icona installata riprende il marchio locale esistente.

### 5.2 Identità grafica confermata

| Ruolo | Colore |
|---|---|
| Sfondo chiaro | #F5F6F8 |
| Superficie chiara | #FFFFFF |
| Accento | #16805E |
| Superficie scura | #20262E |
| Sfondo scuro | #13171D |

Tema chiaro/scuro secondo la preferenza del sistema (prefers-color-scheme); non serve un selettore del tema. Si possono adattare testo, contorni, stati interattivi e colore d'accento nel tema scuro quando necessario per il contrasto. Font di sistema; password in carattere monospaziato. Icone semplici locali (non caricate da CDN); animazioni assenti o minime, rispettando la preferenza di movimento ridotto.

### 5.3 Responsive e accessibilità

Layout centrato con larghezza massima ragionevole; su mobile usa quasi tutta la larghezza disponibile, con spazio interno e pulsanti facilmente azionabili. Il gruppo delle impostazioni si adatta senza generare scorrimento orizzontale: su schermi stretti i campi si impilano e conservano etichette leggibili e aree di tocco adeguate. Genera e Copia restano affiancati quando lo spazio lo consente, altrimenti impilati. Password sempre selezionabile, mai troncata né alterata visivamente con ellissi; deve poter andare a capo, anche nel caso di parole eccezionalmente lunghe o della lunghezza massima casuale. Gli a capo CSS non modificano il testo copiato.

Obiettivo WCAG 2.2 AA: HTML semantico, testo leggibile e contrastato, navigazione da tastiera, focus visibile, etichette accessibili, messaggi di stato non intrusivi, corretta lingua del documento e controlli touch adeguati. Le due modalità sono un gruppo di radio button con una legenda; i parametri hanno etichette e indicazioni di intervallo associate, gli errori sono collegati al controllo interessato e il campo non valido è segnalato anche senza affidarsi al solo colore. Un cambio di modalità o parametri non sposta il focus e non annuncia la password: gli aggiornamenti della password restano accessibili a richiesta. Evitare annunci automatici della password nei messaggi live.

## 6. Flusso e stati

| Evento | Comportamento |
|---|---|
| Primo caricamento | Carica le risorse locali, determina la lingua, imposta la modalità parole con W=5 e k=1 e i valori predefiniti della modalità casuale, valida il relativo dizionario, genera e abilita Copia se la generazione riesce. |
| Preparazione offline | Dopo l'avvio dell'app, il service worker prepara la cache dell'insieme completo degli asset pubblici. Un errore o un rifiuto non interrompe né dichiara offline la pagina, che resta utilizzabile online. |
| Installazione | È avviata solo dai controlli del browser o del sistema operativo. yapg non mostra un proprio invito e non usa un evento di installazione per sottrarre o simulare una scelta del browser. |
| Avvio offline | Dopo una preparazione riuscita e senza rete, apre yapg e permette di usare entrambe le modalità con i relativi parametri, cambio lingua e tentativo di copia. La lingua resta determinata dal browser e il contenuto degli appunti continua a dipendere dalle autorizzazioni e dal sistema. |
| Nuova versione | Una versione completa sostituisce la precedente senza cambiare a forza la pagina aperta. La nuova versione è usata al successivo avvio dopo la sostituzione; eventuali cache yapg obsolete vengono eliminate solo quando non servono più. |
| PWA non disponibile | Manifest non installabile, registrazione del service worker rifiutata o non riuscita, cache assente o rimossa: la pagina online continua a funzionare normalmente. Senza rete e senza cache l'apertura non può riuscire, come per un normale sito non presente sul dispositivo. |
| Cambio effettivo di lingua | Aggiorna traduzioni e, per la modalità parole, dizionario; conserva modalità e parametri, invalida l'esito di copia precedente e, se la configurazione è valida, sostituisce la password con una nuova estrazione nella modalità attiva. In modalità casuale la nuova password non dipende dal dizionario. |
| Cambio di modalità | Se la configurazione della modalità scelta è valida, sostituisce subito la password con una nuova estrazione. I valori della modalità lasciata restano nello stato volatile e vengono riutilizzati al ritorno; non vengono salvati fra sessioni. |
| Modifica valida dei parametri | Sostituisce subito la password con una nuova estrazione secondo i nuovi valori. Per i campi numerici si applica il valore confermato, non ogni tasto intermedio. Non serve un altro pulsante di conferma; Genera resta un'azione distinta per una nuova estrazione. |
| Configurazione non valida | Campo fuori intervallo, valore mancante o non intero, oppure W>10^k: messaggio localizzato collegato al controllo, password precedente rimossa, Genera e Copia disabilitati. I controlli restano modificabili; appena la configurazione torna valida si genera una nuova password. |
| Genera | Nuova estrazione indipendente; aggiorna password e lunghezza, azzera lo stato di copia. Non copia automaticamente. |
| Copia | Solo su azione esplicita, tenta la scrittura della stringa corrente tramite Clipboard API; mostra conferma soltanto dopo il completamento. |
| Errore copia | Messaggio nella lingua corrente; password invariata e selezionabile per copia manuale. |
| Dizionario assente/non valido in modalità parole | Messaggio localizzato, nessuna password obsoleta presentata come corrente e Copia disabilitato. Lingua, correzione dei parametri e passaggio alla modalità casuale restano disponibili; la modalità casuale non dipende dai dizionari. |
| Errore di generazione | Messaggio localizzato, nessuna password obsoleta presentata come corrente e Copia disabilitato. Modalità, parametri e lingua restano modificabili. |
| Web Crypto non disponibile | Generazione bloccata, errore localizzato, nessun fallback insicuro. |
| JavaScript assente | Avviso comprensibile tramite noscript; non viene visualizzata una password di esempio come se fosse generata. |

Per la copia è importante gestire anche il cambio di lingua, modalità o parametri e la rigenerazione durante una scrittura asincrona: un esito precedente non deve apparire come conferma della nuova password. Qualunque cambiamento che rende corrente una nuova password invalida anche le conferme e gli esiti ancora in sospeso della precedente.

## 7. Requisiti non funzionali e architettura

| ID | Requisito |
|---|---|
| RNF-01 | Sito statico, HTML5, CSS3 e JavaScript nativo. Nessun backend, server applicativo o framework runtime. |
| RNF-02 | Tutte le risorse di runtime (codice, dizionari, traduzioni, icone e favicon) sono locali alla pubblicazione e caricate all'avvio; generazione, cambio di modalità o parametri, cambio lingua e copia non avviano richieste. Sono ammesse solo le richieste di sola lettura necessarie alla preparazione e all'aggiornamento della cache PWA, verso asset statici locali in elenco chiuso, oltre a quelle gestite autonomamente dal browser per installazione, manifest e aggiornamento. |
| RNF-03 | Nessuna trasmissione della password, nemmeno in URL, query string, log, errori, telemetria o servizi esterni. |
| RNF-04 | Nessun cookie, localStorage, sessionStorage, IndexedDB o altro archivio per password, lingua, modalità, parametri, preferenze, storico o statistiche. È ammessa esclusivamente la cache PWA descritta in 7.1, gestita dal service worker e contenente solo asset statici pubblici dell'app. |
| RNF-05 | Nessuna libreria remota, CDN, font remoto, analytics, tracker, risorsa incorporata esterna o API remota. |
| RNF-06 | Hosting statico HTTPS, compatibile con GitHub Pages anche sotto /nome-repository/; usare percorsi relativi. |
| RNF-07 | Utilizzare HTML/DOM sicuro (output testuale, non esecuzione di codice o inserimento HTML non affidabile). |
| RNF-08 | Struttura modulare, leggibile e documentata; nuove lingue integrabili senza modificare la logica di generazione. |
| RNF-09 | Interfaccia responsive, accessibilità e localizzazione completa. |
| RNF-10 | Supporto ai browser moderni desktop/mobile; gestione esplicita quando API necessarie non sono disponibili o consentite. |
| RNF-11 | Licenze dei dizionari e del codice documentate; evitare codice e risorse non autorizzati alla redistribuzione. |
| RNF-12 | PWA come miglioramento progressivo: manifest, service worker, preparazione offline e installazione non devono essere necessari alla generazione o alla copia online. Nessun nuovo controllo o invito all'installazione o all'aggiornamento nella pagina. |
| RNF-13 | Service worker e Cache API hanno un perimetro chiuso: servono solo gli asset pubblici elencati dell'app e gestiscono l'avvio offline. Non leggono il DOM o gli appunti, non registrano richieste e non memorizzano password, testo copiato, scelte dell'utente o dati applicativi. |
| RNF-14 | Le cache yapg sono versionate e sostituite solo con un insieme completo; la pulizia interessa esclusivamente le cache obsolete proprie. Non si eliminano cache di altri siti e non si forza la sostituzione di una pagina già aperta. |

**Perimetro privacy:** il server di hosting riceve le normali richieste dei file statici e può registrare metadati di accesso secondo le proprie politiche. L'applicazione non trasmette né salva le password; gestisce soltanto la cache PWA di asset pubblici descritta in 7.1. Non può controllare la cronologia degli appunti del sistema operativo, le estensioni del browser, software sul dispositivo o le altre forme di caching e aggiornamento gestite dal browser. Il testo pubblico deve riferirsi espressamente alla password, senza promettere che nessun dato di alcun tipo raggiunga l'hosting.

### 7.1 PWA, cache e confini della deroga

La possibilità di installare yapg e di usarla offline non elimina il divieto di conservare dati dell'utente. La Cache API è tuttavia una forma di archiviazione persistente: la garanzia corretta è quindi che yapg non conserva password, appunti, preferenze linguistiche, modalità, parametri, statistiche o altri dati dell'utente, non che il browser non conservi alcun dato.

La cache PWA contiene esclusivamente l'insieme chiuso degli asset statici pubblici necessari all'app: pagina, CSS, moduli JavaScript dell'app compreso quello di registrazione, cinque dizionari, manifest, icone e favicon. Il file del service worker non è un asset di questa cache. Tutti i dizionari restano parte dell'insieme preparato offline e vengono caricati all'inizializzazione anche senza rete. Non si memorizzano risposte generate, richieste con query string o parametri, risorse di altri siti, contenuti di terze parti o URL non presenti nell'elenco. Il service worker non deve essere un proxy di rete generico né una cache dinamica per richieste future.

Il service worker non è un secondo livello applicativo: non contiene l'algoritmo di generazione, non accede alla password mostrata o alle impostazioni, non legge o scrive gli appunti e non comunica con l'app per scambiare segreti. Il testo della password non passa mai per una richiesta HTTP e quindi non può entrare nella cache. L'app continua a usare `textContent` e la Clipboard API con le garanzie delle versioni precedenti.

Il manifest usa identità, URL di avvio, ambito e risorse relativi alla propria posizione, così da funzionare anche quando yapg è pubblicata sotto `/nome-repository/`. L'ambito del service worker e i controlli sulle richieste restano entro quel percorso. La Cache Storage è invece condivisa da tutta l'origine: con GitHub Pages possono esistere altri progetti sulla stessa origine. Per questo i nomi delle cache yapg devono avere un prefisso proprio e la pulizia deve rimuovere solo cache obsolete con quel prefisso.

La preparazione offline è riuscita solo quando tutti gli asset dell'elenco sono disponibili e la nuova versione può servire un'app completa. Non si attiva una versione nuova con un insieme parziale. Il browser può controllare e scaricare aggiornamenti e gestire l'installazione contattando anche propri servizi: sono comportamenti del browser o del sistema operativo, estranei all'app e soggetti alle relative informative. yapg non aggiunge controlli di aggiornamento, notifiche, sincronizzazione in background, push o altre API.

La CSP della pagina deve consentire il manifest e il service worker locali con `manifest-src 'self'` e `worker-src 'self'`, mantenendo `default-src 'none'`, `connect-src 'none'` e le altre restrizioni. Il service worker prepara e aggiorna la propria cache con i soli asset elencati e non usa richieste di rete arbitrarie durante il servizio. Le icone, il manifest e il service worker sono file locali e versionati: non si introducono CDN, font, script remoti o una build obbligatoria.

### 7.2 Organizzazione indicativa

```text
yapg/
  index.html
  manifest.webmanifest
  sw.js
  css/style.css
  js/app.js
  js/generator.js
  js/i18n.js
  js/languages.js
  js/pwa.js
  icons/
    icon-192.png
    icon-512.png
    icon-maskable-192.png
    icon-maskable-512.png
    apple-touch-icon.png
  dictionaries/it.js
  dictionaries/en.js
  dictionaries/fr.js
  dictionaries/de.js
  dictionaries/es.js
  tests/
  favicon.svg
  README.md
  LICENSE
  THIRD_PARTY_NOTICES.md
```

L'organizzazione dei file è una proposta implementativa; è possibile un assetto equivalente se rispetta i requisiti. Non è necessario un processo di build per la pubblicazione. Eventuali strumenti di preparazione dei dizionari, degli asset grafici e dei test sono separati dall'applicazione pubblicata e documentati.

## 8. Piano di verifica e criteri di accettazione finale

| Ambito | Verifica |
|---|---|
| Dizionari | Per ciascuna delle cinque lingue: 2.000–4.000 parole valide e uniche, ciascuna conforme a lettere ASCII minuscole e lunghezza minima 5; provenienza e licenza verificabili. |
| Generazione in modalità parole | Almeno 10.000 generazioni per ciascuna lingua nelle configurazioni predefinite, più generazioni ripetute ai limiti degli intervalli: W blocchi, W−1 trattini, W parole distinte del dizionario, W numeri interi di k cifre distinti, cifre ripetibili. Verificare zeri iniziali, conteggio letterale e configurazioni con una sola parola e con k maggiore di uno. |
| Generazione in modalità casuale | Generazioni ripetute per L=8 e L=128, con e senza simboli: esattamente L caratteri, solo alfabeto abilitato, tutte le classi richieste, ripetizioni ammesse, conteggio corretto. Verificare l'uniformità dello spazio valido e non una costruzione distorta delle classi. |
| Randomizzazione | Ispezione dell'algoritmo; test deterministici con sorgente casuale controllata sui limiti del rejection sampling, sulle estrazioni senza reinserimento di parole e numeri, sul rifiuto dell'intera sequenza casuale e sui valori limite; assenza di fallback insicuri. |
| Casi limite | Dizionario non valido, parole lunghe, cifre 0 e 9, zeri iniziali, cifre ripetute dentro un numero, collisione fra numeri, W=1, W>10^k, lunghezze casuali minime e massime, simboli disattivati, classi mancanti, Web Crypto assente/errore, Clipboard API assente/permesso negato, lingua non supportata. |
| Localizzazione | Avvio in tutte le lingue, preferenze regionali, fallback inglese, cambio lingua, testi e attributi accessibili completamente tradotti. |
| Copia | Contenuto identico alla password corrente; nessun falso successo; copia manuale in caso di errore. |
| Privacy | Ispezione del codice e pannello rete: nessuna richiesta avviata dall'app durante generazione, cambio modalità o parametri, cambio lingua o copia; preparazione e aggiornamento PWA limitati agli asset locali in elenco; nessuna password in cache, URL, log o altri archivi e nessun dato utente persistente, compresi modalità e parametri. |
| Interfaccia | Verifica desktop e mobile, temi chiaro/scuro automatici, tastiera e screen reader; controlli, istruzioni, errori e stati completamente accessibili; nessun testo troncato, perdita di focus o scroll orizzontale provocato da impostazioni o password. |
| Manifest e icone | Manifest valido e raggiungibile, nome e avvio corretti, icone PNG locali effettivamente decodificabili alle dimensioni dichiarate, versioni «any» e «maskable» distinte per ruolo, icona Apple locale, collegamenti presenti; nessun nuovo controllo nella pagina. |
| Installazione | Verifica dell'installazione e dell'avvio in finestra autonoma sui browser e dispositivi che la offrono; il controllo resta del browser o del sistema operativo. I criteri di installabilità possono cambiare nel tempo. |
| Service worker e offline | Registrazione con ambito corretto, insieme completo preparato prima dell'attivazione, riapertura senza rete e uso di entrambe le modalità e dei parametri, cambio lingua e tentativo di copia; controllo che nessun dizionario o modulo manchi dalla cache e che gli asset modificati siano in una revisione nuova. |
| Aggiornamento e isolamento | Sostituzione con un insieme completo, nuova versione al successivo avvio senza ricaricare a forza la pagina aperta, eliminazione delle sole cache yapg obsolete e conservazione di cache estranee eventualmente presenti sulla stessa origine. |
| Degradazione PWA | Service worker non disponibile, registrazione negata o fallita, manifest non installabile e cache assente o rimossa: la pagina con rete resta utilizzabile e non mostra una falsa disponibilità offline. |
| Hosting | Avvio in ambiente locale e su HTTPS statico, percorsi relativi anche sotto sottocartella, manifest, avvio, ambito, service worker, icone e cache coerenti con quel percorso; nessuna build obbligatoria. |
| Dispositivi reali | Installazione e riapertura offline da verificare almeno su Chrome Android, Safari iOS/iPadOS e browser Chromium/Safari desktop supportati. Separare queste prove dai test automatici e dichiarare i dispositivi non provati; Firefox e browser senza installazione restano siti web ordinari. |
| Documentazione | README con le due modalità, i parametri e i loro limiti, avvio locale, pubblicazione GitHub Pages, installazione e uso offline, aggiornamenti, test, dati e relative licenze, modello di privacy, limiti comprese disponibilità non uniforme e possibile rimozione della cache. |

I test ripetuti controllano le invarianti di formato e unicità; non dimostrano di per sé la casualità o la sicurezza crittografica. Non dichiarare WCAG, sicurezza o compatibilità integralmente verificate in assenza delle prove corrispondenti.

## 9. Riferimenti tecnici

- MDN Web Crypto, getRandomValues: https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues
- MDN Clipboard, writeText: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText
- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Web app manifest: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest
- MDN, Service Worker API: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
- MDN, Cache API: https://developer.mozilla.org/en-US/docs/Web/API/Cache
- GitHub Pages, hosting statico: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

## 10. Decisioni implementative e punti da verificare in sviluppo

Le specifiche funzionali, la palette, il nome, le lingue e l'intervallo dei dizionari sono confermati. La versione 1.0 ha adottato Web Crypto con rejection sampling, estrazioni senza reinserimento per parole e cifre, gestione esplicita degli errori, organizzazione modulare e licenza MIT per il codice; i dizionari derivati sono documentati con le rispettive licenze CC BY-SA 4.0 e attribuzioni. Queste scelte sono descritte nel README e nei file di licenza e non vanno cambiate con l'aggiunta della PWA.

Per la versione 1.1 sono confermati l'uso offline dopo la preparazione, l'installazione solo tramite i controlli del browser o del sistema, l'assenza di nuovi controlli nella pagina e l'obiettivo di verifica su Android, iOS/iPadOS e desktop supportati. Restano da precisare in sviluppo, nel rispetto dei confini del paragrafo 7.1, la composizione grafica delle icone, i nomi dei file e delle cache, la strategia concreta di aggiornamento e i casi di test. Tali dettagli non possono indebolire la CSP, allargare l'elenco degli asset memorizzati o introdurre una dipendenza di runtime.

Per la versione 1.2 sono confermati due modalità, gli intervalli e i valori predefiniti di RF-24 e RF-25, l'unicità dei numeri come intere sequenze di k cifre con cifre ripetibili, le classi obbligatorie e i 24 simboli ASCII della modalità casuale, l'applicazione immediata delle configurazioni valide, l'assenza di persistenza e l'indipendenza della modalità casuale dai dizionari. Restano da precisare in sviluppo, senza modificare questi requisiti, la struttura dei controlli, la scomposizione in moduli e i casi di test. Tali dettagli non possono introdurre valori corretti automaticamente, riutilizzare numeri, imporre classi mancanti, avviare richieste o salvare scelte.

Resta il limite funzionale accettato: alcuni siti potrebbero imporre lunghezze massime incompatibili con alcune o tutte le password generate da yapg, soprattutto con i valori più alti della modalità parole. La versione 1.2 limita il numero di parole, quello di cifre per parola e la lunghezza della password casuale; non impone invece un limite artificiale alla singola parola. L'app non modifica automaticamente le password per soddisfare politiche esterne.
