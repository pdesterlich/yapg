# yapg — Analisi funzionale e tecnica

**Yet Another Password Generator**  
Versione 1.0 — 25 dicembre 2026  
Stato: requisiti consolidati; sviluppo non ancora avviato.

## 1. Obiettivo e perimetro

yapg è una pagina web pubblica da utilizzare senza autenticazione, destinata alla generazione locale di password strutturate in cinque blocchi leggibili. L'utente può scegliere la lingua, generare una password e copiarla negli appunti. L'applicazione ha un'interfaccia minimalista, è utilizzabile anche da smartphone ed è pubblicabile come sito statico (ad esempio su GitHub Pages).

Non sono previsti account, backend, API applicative, database, storico, verifica di password, passphrase alternative, generazione multipla, personalizzazione della struttura, pubblicità, telemetria o tracciamento.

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
| RNF-02 | Tutte le risorse (codice, dizionari, traduzioni, icone e favicon) sono locali alla pubblicazione e caricate all'avvio; nessuna richiesta di rete avviata dall'app a caricamento completato, anche al cambio lingua. |
| RNF-03 | Nessuna trasmissione della password, nemmeno in URL, query string, log, errori, telemetria o servizi esterni. |
| RNF-04 | Nessuna persistenza applicativa: no cookie, localStorage, sessionStorage, IndexedDB, Cache API o service worker per dati e preferenze. Nessuno storico. |
| RNF-05 | Nessuna libreria remota, CDN, font remoto, analytics, tracker, risorsa incorporata esterna o API remota. |
| RNF-06 | Hosting statico HTTPS, compatibile con GitHub Pages anche sotto /nome-repository/; usare percorsi relativi. |
| RNF-07 | Utilizzare HTML/DOM sicuro (output testuale, non esecuzione di codice o inserimento HTML non affidabile). |
| RNF-08 | Struttura modulare, leggibile e documentata; nuove lingue integrabili senza modificare la logica di generazione. |
| RNF-09 | Interfaccia responsive, accessibilità e localizzazione completa. |
| RNF-10 | Supporto ai browser moderni desktop/mobile; gestione esplicita quando API necessarie non sono disponibili o consentite. |
| RNF-11 | Licenze dei dizionari e del codice documentate; evitare codice e risorse non autorizzati alla redistribuzione. |

**Perimetro privacy:** il server di hosting riceve le normali richieste dei file statici e può registrare metadati di accesso secondo le proprie politiche. L'applicazione non trasmette né salva le password, ma non può controllare la cronologia degli appunti del sistema operativo, le estensioni del browser, software sul dispositivo o il caching ordinario delle risorse statiche da parte del browser. Il testo pubblico deve riferirsi espressamente alla password, senza promettere che nessun dato di alcun tipo raggiunga l'hosting.

### 7.1 Organizzazione indicativa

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
  LICENSE
  THIRD_PARTY_NOTICES.md
```

L'organizzazione dei file è una proposta implementativa; è possibile un assetto equivalente se rispetta i requisiti. Non è necessario un processo di build per la pubblicazione. Eventuali strumenti di preparazione dei dizionari e test sono separati dall'applicazione pubblicata e documentati.

## 8. Piano di verifica e criteri di accettazione finale

| Ambito | Verifica |
|---|---|
| Dizionari | Per ciascuna delle cinque lingue: 2.000–4.000 parole valide e uniche, ciascuna conforme a lettere ASCII minuscole e lunghezza minima 5; provenienza e licenza verificabili. |
| Generazione | Almeno 10.000 generazioni per ciascuna lingua: esattamente 5 blocchi, 4 trattini, 5 parole distinte appartenenti al dizionario e 5 cifre distinte. Ogni password ha lunghezza ≥34 e il suo conteggio è corretto. |
| Randomizzazione | Ispezione dell'algoritmo; test deterministici con sorgente casuale controllata sui limiti del rejection sampling, estrazioni senza reinserimento e valori limite; assenza di fallback insicuri. |
| Casi limite | Dizionario non valido, parole lunghe, cifra 0 e 9, Web Crypto assente/errore, Clipboard API assente/permesso negato, lingua non supportata. |
| Localizzazione | Avvio in tutte le lingue, preferenze regionali, fallback inglese, cambio lingua, testi e attributi accessibili completamente tradotti. |
| Copia | Contenuto identico alla password corrente; nessun falso successo; copia manuale in caso di errore. |
| Privacy | Ispezione del codice e pannello rete del browser dopo caricamento: nessuna richiesta avviata dall'app durante generazione, cambio lingua o copia; nessuna persistenza applicativa o segreto nei log. |
| Interfaccia | Verifica desktop e mobile, temi chiaro/scuro automatici, tastiera e screen reader; nessun testo troncato o scroll orizzontale provocato dalla password. |
| Hosting | Avvio in ambiente locale e su HTTPS statico, percorsi relativi anche sotto sottocartella, nessuna build obbligatoria. |
| Documentazione | README con funzionamento, avvio locale, pubblicazione GitHub Pages, test, dati e relative licenze, modello di privacy e limiti. |

I test ripetuti controllano le invarianti di formato e unicità; non dimostrano di per sé la casualità o la sicurezza crittografica. Non dichiarare WCAG, sicurezza o compatibilità integralmente verificate in assenza delle prove corrispondenti.

## 9. Riferimenti tecnici

- MDN Web Crypto, getRandomValues: https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues
- MDN Clipboard, writeText: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText
- GitHub Pages, hosting statico: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

## 10. Decisioni implementative e punti da verificare in sviluppo

Le specifiche funzionali, la palette, il nome, le lingue e l'intervallo dei dizionari sono confermati. Sono precisazioni progettuali consigliate: ordine delle preferenze linguistiche del browser, mappatura dei caratteri speciali, rejection sampling e modalità di estrazione senza reinserimento, gestione degli errori e organizzazione dei file. La scelta e la verifica concreta delle fonti lessicali, delle relative licenze e delle 2.000–4.000 voci per lingua spettano alla fase di sviluppo. La licenza del codice non è stata ancora scelta dal committente e non va inventata; documentare la decisione da ottenere.

Resta il limite funzionale accettato: alcuni siti potrebbero imporre lunghezze massime incompatibili con alcune o tutte le password generate da yapg. L'app non introduce un limite massimo, né modifica automaticamente le password per soddisfare politiche esterne.
