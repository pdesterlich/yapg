# yapg — Analisi funzionale e tecnica

**Yet Another Password Generator**  
Versione 1.1 — 26 dicembre 2026  
Stato: base 1.0 implementata; estensione PWA specificata e non ancora implementata.

## 1. Obiettivo e perimetro

yapg è una pagina web pubblica da utilizzare senza autenticazione, destinata alla generazione locale di password strutturate in cinque blocchi leggibili. L'utente può scegliere la lingua, generare una password e copiarla negli appunti. L'applicazione ha un'interfaccia minimalista, è utilizzabile anche da smartphone ed è pubblicabile come sito statico (ad esempio su GitHub Pages).

Non sono previsti account, backend, API applicative, database, storico, verifica di password, passphrase alternative, generazione multipla, personalizzazione della struttura, pubblicità, telemetria o tracciamento.

Dalla versione 1.1, yapg è anche una PWA installabile sui browser e sui dispositivi che offrono questa possibilità. Dopo una prima visita riuscita e il completamento della preparazione offline, può essere aperta e usata senza rete. L'installazione avviene esclusivamente tramite i controlli del browser o del sistema operativo: la pagina non aggiunge pulsanti, banner o inviti all'installazione e non promette che l'installazione sia disponibile ovunque. La PWA è un miglioramento progressivo e non modifica il formato, la generazione o il funzionamento online dell'applicazione.

## 2. Requisiti funzionali

| ID | Requisito | Criterio di accettazione |
|---|---|---|
| RF-01 | Una password è composta da esattamente cinque blocchi. | Ogni generazione produce cinque blocchi. |
| RF-02 | I blocchi sono separati da un trattino ASCII (-). | Sono presenti quattro trattini e nessun altro separatore. |
| RF-03 | Ogni blocco contiene una parola con iniziale maiuscola, lettere successive minuscole e una sola cifra finale. | Corrispondenza all'espressione regolare indicata sotto. |
| RF-04 | I vocaboli normalizzati contengono almeno cinque lettere ASCII. Non si impone una lunghezza massima. | Nessuna parola inferiore a cinque lettere; nessun troncamento. |
| RF-05 | Le cifre ammesse sono 0–9. | Ogni blocco termina con una cifra ASCII nell'intervallo. |
| RF-06 | Le cinque parole sono distinte. | L'insieme dei vocaboli canonici estratti contiene cinque elementi. |
| RF-07 | Le cinque cifre sono distinte. | L'insieme delle cifre estratte contiene cinque elementi. |
| RF-08 | La password usa esclusivamente parole della lingua selezionata. | Ogni parola è presente nel relativo dizionario validato. |
| RF-09 | Sono disponibili IT, EN, FR, DE ed ES. | Interfaccia e dizionario sono disponibili in tutte e cinque le lingue. |
| RF-10 | Generazione automatica all'inizializzazione valida. | La prima password appare senza interazione. |
| RF-11 | Generazione automatica al cambio effettivo di lingua. | L'interfaccia cambia lingua e la nuova password utilizza il relativo dizionario. |
| RF-12 | Il pulsante Genera produce una nuova estrazione e sostituisce la password visualizzata. | I vincoli rimangono rispettati; nessuno storico. |
| RF-13 | Il pulsante Copia trasferisce esclusivamente la password corrente negli appunti. | Contenuto identico al testo della password, senza spazi o fine riga aggiuntivi. |
| RF-14 | Viene mostrata la lunghezza effettiva della password. | Il conteggio comprende lettere, cifre e trattini e si aggiorna ad ogni generazione. |
| RF-15 | La conferma di copia è temporanea e viene mostrata solo dopo il successo. | Errore tradotto se la copia non riesce; copia manuale possibile. |
| RF-16 | La preferenza linguistica non è memorizzata. | Ricaricando la pagina, la lingua viene determinata nuovamente dal browser. |
| RF-17 | Non è presente un indicatore dinamico di robustezza. | Nessun misuratore o stima fuorviante nella schermata. |
| RF-18 | yapg dispone di un manifest locale dell'app con identità, avvio, ambito e presentazione in finestra autonoma. | Il manifest è collegato alla pagina, valido, usa percorsi relativi e descrive il nome yapg, l'avvio, l'ambito e icone locali adatte all'installazione. |
| RF-19 | Nei browser e sistemi che consentono l'installazione di web app, yapg può essere installata e aperta come app. | I controlli del browser o del sistema operativo possono installarla e aprirla fuori da una scheda; la pagina non offre un proprio pulsante o invito e l'interfaccia ordinaria non cambia. |
| RF-20 | Dopo una prima visita riuscita e il completamento della preparazione offline, yapg è utilizzabile senza rete. | Con la rete disattivata si può riaprire l'app e generare, cambiare lingua e tentare la copia con gli stessi requisiti, messaggi ed esiti dipendenti dalle autorizzazioni del browser. |
| RF-21 | Gli aggiornamenti non interrompono l'uso in corso. | Una nuova versione completa diventa operativa a un successivo avvio; una pagina già aperta non viene ricaricata o modificata a forza e non riceve avvisi aggiuntivi. |
| RF-22 | Installazione, service worker o offline non disponibili non impediscono l'uso ordinario online. | Se l'installazione o la preparazione offline falliscono, la pagina resta utilizzabile con rete e con tutte le funzioni della versione 1.0; non viene dichiarata una disponibilità offline inesistente. |

### 2.1 Formato

Schema: `ParolaNumero-ParolaNumero-ParolaNumero-ParolaNumero-ParolaNumero`

Esempio esclusivamente illustrativo (non utilizzare come password reale): `Limone3-Cavallo7-Pianeta2-Tavolo9-Bosco4`

L'esempio contiene 40 caratteri. La lunghezza minima teorica è 34, calcolata come 5 × (5 lettere + 1 cifra) + 4 trattini. Il massimo effettivo dipende dalle cinque parole ammissibili più lunghe di ciascun dizionario; non è imposto un limite artificiale.

Espressione regolare strutturale, con ancoraggi all'intera stringa:

```regex
^[A-Z][a-z]{4,}[0-9](?:-[A-Z][a-z]{4,}[0-9]){4}$
```

Oltre alla corrispondenza strutturale, il validatore deve controllare unicità delle parole e delle cifre, appartenenza al dizionario e assenza di qualsiasi carattere residuo, compresi spazi e fine riga. Le parole sono confrontate nella forma canonica minuscola normalizzata.

La non ripetizione è richiesta **all'interno della medesima password**, non fra generazioni diverse: non si memorizza uno storico e una coincidenza casuale fra due generazioni è possibile.

## 3. Dizionari e localizzazione

| Lingua | Codice | Nome nel selettore | Obiettivo parole valide |
|---|---|---|---:|
| Italiano | it | Italiano | 3.000 |
| Inglese | en | English | 3.000 |
| Francese | fr | Français | 3.000 |
| Tedesco | de | Deutsch | 3.000 |
| Spagnolo | es | Español | 3.000 |

L'obiettivo è 3.000 parole per lingua. Ogni dizionario deve contenerne da 2.000 a 4.000, dopo normalizzazione, deduplicazione e filtraggio. Totale obiettivo: 15.000 (intervallo 10.000–20.000). Le liste sono indipendenti, pubbliche, versionabili e incorporate come risorse statiche del progetto; tutte sono caricate all'inizializzazione.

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

All'avvio si considerano le preferenze del browser in ordine (navigator.languages, con navigator.language come ripiego), ricondotte ai codici primari supportati; ad esempio it-CH → it. Si usa la prima lingua supportata, oppure en se nessuna lo è. Il selettore mostra sempre le cinque lingue tramite i rispettivi autonimi. Il cambio manuale aggiorna simultaneamente testi, attributo HTML lang, titolo della pagina, messaggi accessibili e dizionario. L'acronimo yapg e l'espansione inglese del nome sono un'identità invariabile.

Non memorizzare la selezione fra sessioni e non usare servizi di traduzione al runtime.

## 4. Generazione casuale e integrità

**Fonte di casualità:** Web Crypto API (`crypto.getRandomValues()`). Vietato `Math.random()` per la generazione, anche come fallback.

Procedimento:

1. Validare il dizionario selezionato.
2. Estrarre in modo uniforme e senza reinserimento cinque parole.
3. Estrarre in modo uniforme e senza reinserimento cinque cifre distinte da 0 a 9, indipendentemente dalle parole.
4. Associare in ordine una cifra a ciascuna parola, applicare l'iniziale maiuscola e concatenare con quattro trattini.
5. Controllare le invarianti, visualizzare la password e il conteggio letterale dei caratteri.
6. Conservare esclusivamente la password corrente nello stato volatile necessario al funzionamento.

Per la selezione di indici interi uniformi si propone il rejection sampling: con un intero casuale uint32, per un intervallo di ampiezza n, scartare valori pari o superiori a floor(2^32 / n) × n e usare il resto modulo n soltanto per i valori accettati. L'obiettivo è evitare il bias introdotto dal semplice modulo. Per l'estrazione senza reinserimento si può utilizzare un Fisher–Yates parziale o un algoritmo equivalente, evitando la mutazione dei dizionari originali. Se la sorgente casuale non è disponibile o la generazione fallisce, non produrre password alternative con metodi insicuri.

### 4.1 Entropia teorica (documentazione, non UI)

Per N parole canoniche distinte, tutte equiprobabili, e 5 cifre distinte estratte uniformemente e indipendentemente:

- Combinazioni: P(N,5) × P(10,5), dove P(n,k) = n!/(n−k)!.
- P(10,5) = 30.240.
- Entropia ideale in bit: log2 del numero di combinazioni.

| Parole per dizionario | Entropia teorica approssimata |
|---:|---:|
| 2.000 | 69,7 bit |
| 3.000 | 72,6 bit |
| 4.000 | 74,7 bit |

Le iniziali maiuscole e i trattini fissi non aggiungono entropia. Questi valori sono teorici, non una garanzia di sicurezza rispetto a ogni minaccia; presuppongono l'algoritmo uniforme e l'integrità dei dati. I dizionari sono pubblici e non devono essere considerati segreti.

## 5. Esperienza utente e identità

### 5.1 Layout essenziale

- Identità: **yapg** (Yet Another Password Generator), senza variazioni della grafia.
- Selettore della lingua, in alto a destra.
- Contenitore centrale: titolo del prodotto, zona della password, conteggio dei caratteri, azioni Genera e Copia.
- Una breve informazione sulla generazione locale e sulla mancata trasmissione della password.
- Messaggi temporanei di stato e di errore quando necessari. Nessuna navigazione, registrazione, impostazione avanzata, pubblicità o contenuto ornamentale superfluo.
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

Layout centrato con larghezza massima ragionevole; su mobile usa quasi tutta la larghezza disponibile, con spazio interno e pulsanti facilmente azionabili. Genera e Copia affiancati quando lo spazio lo consente, altrimenti impilati. Password sempre selezionabile, mai troncata né alterata visivamente con ellissi; deve poter andare a capo, anche nel caso di parole eccezionalmente lunghe. Gli a capo CSS non modificano il testo copiato.

Obiettivo WCAG 2.2 AA: HTML semantico, testo leggibile e contrastato, navigazione da tastiera, focus visibile, etichette accessibili, messaggi di stato non intrusivi, corretta lingua del documento e controlli touch adeguati. Evitare annunci automatici della password nei messaggi live: rendere la password accessibile a richiesta.

## 6. Flusso e stati

| Evento | Comportamento |
|---|---|
| Primo caricamento | Carica le risorse locali, determina la lingua, valida il relativo dizionario, genera e abilita Copia. |
| Preparazione offline | Dopo l'avvio dell'app, il service worker prepara la cache dell'insieme completo degli asset pubblici. Un errore o un rifiuto non interrompe né dichiara offline la pagina, che resta utilizzabile online. |
| Installazione | È avviata solo dai controlli del browser o del sistema operativo. yapg non mostra un proprio invito e non usa un evento di installazione per sottrarre o simulare una scelta del browser. |
| Avvio offline | Dopo una preparazione riuscita e senza rete, apre yapg e permette di usare generazione, cambio lingua e tentativo di copia. La lingua resta determinata dal browser e il contenuto degli appunti continua a dipendere dalle autorizzazioni e dal sistema. |
| Nuova versione | Una versione completa sostituisce la precedente senza cambiare a forza la pagina aperta. La nuova versione è usata al successivo avvio dopo la sostituzione; eventuali cache yapg obsolete vengono eliminate solo quando non servono più. |
| PWA non disponibile | Manifest non installabile, registrazione del service worker rifiutata o non riuscita, cache assente o rimossa: la pagina online continua a funzionare normalmente. Senza rete e senza cache l'apertura non può riuscire, come per un normale sito non presente sul dispositivo. |
| Cambio effettivo di lingua | Aggiorna traduzioni e dizionario, invalida esito di copia precedente, sostituisce la password con una nuova estrazione. |
| Genera | Nuova estrazione indipendente; aggiorna password e lunghezza, azzera lo stato di copia. Non copia automaticamente. |
| Copia | Solo su azione esplicita, tenta la scrittura della stringa corrente tramite Clipboard API; mostra conferma soltanto dopo il completamento. |
| Errore copia | Messaggio nella lingua corrente; password invariata e selezionabile per copia manuale. |
| Dizionario assente/non valido o errore di generazione | Messaggio localizzato, nessuna password obsoleta presentata come corrente e Copia disabilitato. Selezione lingua disponibile per scegliere un dizionario valido. |
| Web Crypto non disponibile | Generazione bloccata, errore localizzato, nessun fallback insicuro. |
| JavaScript assente | Avviso comprensibile tramite noscript; non viene visualizzata una password di esempio come se fosse generata. |

Per la copia è importante gestire anche il cambio lingua o la rigenerazione durante una scrittura asincrona: un esito precedente non deve apparire come conferma della nuova password.

## 7. Requisiti non funzionali e architettura

| ID | Requisito |
|---|---|
| RNF-01 | Sito statico, HTML5, CSS3 e JavaScript nativo. Nessun backend, server applicativo o framework runtime. |
| RNF-02 | Tutte le risorse di runtime (codice, dizionari, traduzioni, icone e favicon) sono locali alla pubblicazione e caricate all'avvio; generazione, cambio lingua e copia non avviano richieste. Sono ammesse solo le richieste di sola lettura necessarie alla preparazione e all'aggiornamento della cache PWA, verso asset statici locali in elenco chiuso, oltre a quelle gestite autonomamente dal browser per installazione, manifest e aggiornamento. |
| RNF-03 | Nessuna trasmissione della password, nemmeno in URL, query string, log, errori, telemetria o servizi esterni. |
| RNF-04 | Nessun cookie, localStorage, sessionStorage, IndexedDB o altro archivio per password, lingua, preferenze, storico o statistiche. È ammessa esclusivamente la cache PWA descritta in 7.1, gestita dal service worker e contenente solo asset statici pubblici dell'app. |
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

La possibilità di installare yapg e di usarla offline non elimina il divieto di conservare dati dell'utente. La Cache API è tuttavia una forma di archiviazione persistente: la garanzia corretta è quindi che yapg non conserva password, appunti, preferenze linguistiche, statistiche o altri dati dell'utente, non che il browser non conservi alcun dato.

La cache PWA contiene esclusivamente l'insieme chiuso degli asset statici pubblici necessari all'app: pagina, CSS, moduli JavaScript dell'app compreso quello di registrazione, cinque dizionari, manifest, icone e favicon. Il file del service worker non è un asset di questa cache. Tutti i dizionari restano parte dell'insieme preparato offline e vengono caricati all'inizializzazione anche senza rete. Non si memorizzano risposte generate, richieste con query string o parametri, risorse di altri siti, contenuti di terze parti o URL non presenti nell'elenco. Il service worker non deve essere un proxy di rete generico né una cache dinamica per richieste future.

Il service worker non è un secondo livello applicativo: non contiene l'algoritmo di generazione, non accede alla password mostrata, non legge o scrive gli appunti e non comunica con l'app per scambiare segreti. Il testo della password non passa mai per una richiesta HTTP e quindi non può entrare nella cache. L'app continua a usare `textContent` e la Clipboard API esattamente come nella versione 1.0.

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
| Generazione | Almeno 10.000 generazioni per ciascuna lingua: esattamente 5 blocchi, 4 trattini, 5 parole distinte appartenenti al dizionario e 5 cifre distinte. Ogni password ha lunghezza ≥34 e il suo conteggio è corretto. |
| Randomizzazione | Ispezione dell'algoritmo; test deterministici con sorgente casuale controllata sui limiti del rejection sampling, estrazioni senza reinserimento e valori limite; assenza di fallback insicuri. |
| Casi limite | Dizionario non valido, parole lunghe, cifra 0 e 9, Web Crypto assente/errore, Clipboard API assente/permesso negato, lingua non supportata. |
| Localizzazione | Avvio in tutte le lingue, preferenze regionali, fallback inglese, cambio lingua, testi e attributi accessibili completamente tradotti. |
| Copia | Contenuto identico alla password corrente; nessun falso successo; copia manuale in caso di errore. |
| Privacy | Ispezione del codice e pannello rete: nessuna richiesta avviata dall'app durante generazione, cambio lingua o copia; preparazione e aggiornamento PWA limitati agli asset locali in elenco; nessuna password in cache, URL, log o altri archivi e nessun dato utente persistente. |
| Interfaccia | Verifica desktop e mobile, temi chiaro/scuro automatici, tastiera e screen reader; nessun testo troncato o scroll orizzontale provocato dalla password. |
| Manifest e icone | Manifest valido e raggiungibile, nome e avvio corretti, icone PNG locali effettivamente decodificabili alle dimensioni dichiarate, versioni «any» e «maskable» distinte per ruolo, icona Apple locale, collegamenti presenti; nessun nuovo controllo nella pagina. |
| Installazione | Verifica dell'installazione e dell'avvio in finestra autonoma sui browser e dispositivi che la offrono; il controllo resta del browser o del sistema operativo. I criteri di installabilità possono cambiare nel tempo. |
| Service worker e offline | Registrazione con ambito corretto, insieme completo preparato prima dell'attivazione, riapertura senza rete e uso di generazione, cambio lingua e tentativo di copia; controllo che nessun dizionario o modulo manchi dalla cache. |
| Aggiornamento e isolamento | Sostituzione con un insieme completo, nuova versione al successivo avvio senza ricaricare a forza la pagina aperta, eliminazione delle sole cache yapg obsolete e conservazione di cache estranee eventualmente presenti sulla stessa origine. |
| Degradazione PWA | Service worker non disponibile, registrazione negata o fallita, manifest non installabile e cache assente o rimossa: la pagina con rete resta utilizzabile e non mostra una falsa disponibilità offline. |
| Hosting | Avvio in ambiente locale e su HTTPS statico, percorsi relativi anche sotto sottocartella, manifest, avvio, ambito, service worker, icone e cache coerenti con quel percorso; nessuna build obbligatoria. |
| Dispositivi reali | Installazione e riapertura offline da verificare almeno su Chrome Android, Safari iOS/iPadOS e browser Chromium/Safari desktop supportati. Separare queste prove dai test automatici e dichiarare i dispositivi non provati; Firefox e browser senza installazione restano siti web ordinari. |
| Documentazione | README con funzionamento, avvio locale, pubblicazione GitHub Pages, installazione e uso offline, aggiornamenti, test, dati e relative licenze, modello di privacy e limiti, comprese disponibilità non uniforme e possibile rimozione della cache. |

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

Le specifiche funzionali, la palette, il nome, le lingue e l'intervallo dei dizionari sono confermati. La versione 1.0 ha adottato Web Crypto con rejection sampling e due estrazioni senza reinserimento, gestione esplicita degli errori, organizzazione modulare e licenza MIT per il codice; i dizionari derivati sono documentati con le rispettive licenze CC BY-SA 4.0 e attribuzioni. Queste scelte sono descritte nel README e nei file di licenza e non vanno cambiate con l'aggiunta della PWA.

Per la versione 1.1 sono confermati l'uso offline dopo la preparazione, l'installazione solo tramite i controlli del browser o del sistema, l'assenza di nuovi controlli nella pagina e l'obiettivo di verifica su Android, iOS/iPadOS e desktop supportati. Restano da precisare in sviluppo, nel rispetto dei confini del paragrafo 7.1, la composizione grafica delle icone, i nomi dei file e delle cache, la strategia concreta di aggiornamento e i casi di test. Tali dettagli non possono indebolire la CSP, allargare l'elenco degli asset memorizzati o introdurre una dipendenza di runtime.

Resta il limite funzionale accettato: alcuni siti potrebbero imporre lunghezze massime incompatibili con alcune o tutte le password generate da yapg. L'app non introduce un limite massimo, né modifica automaticamente le password per soddisfare politiche esterne.
