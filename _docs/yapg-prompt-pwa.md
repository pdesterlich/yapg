# Prompt operativo — PWA installabile e offline per yapg

Agisci come sviluppatore web senior con esperienza in sicurezza applicativa, accessibilità, PWA e test browser. Devi **implementare in yapg l'estensione PWA descritta nell'analisi funzionale versione 1.1**, non limitarti a proporre un piano o a produrre frammenti. Il risultato deve essere un'applicazione installabile sui browser e sui dispositivi che lo consentono e utilizzabile offline dopo una prima visita riuscita, senza cambiare la generazione delle password né aggiungere controlli all'interfaccia.

## 1. Fonti e priorità

Prima di modificare file, leggi:

- `_docs/yapg-analisi-funzionale.md`, segnatamente i requisiti RF-18–RF-22, RNF-12–RNF-14 e il paragrafo 7.1. È la fonte normativa dell'intervento.
- `AGENTS.md`, il `README.md`, `index.html`, `js/app.js`, i test unitari e browser e il server usato dai test.
- `_docs/yapg-prompt-sviluppo.md` è il prompt storico della versione 1.0: non va modificato.

`AGENTS.md` descrive ancora i divieti assoluti della versione 1.0 su service worker e cache. Per questa estensione prevale l'eccezione circoscritta della specifica 1.1; aggiorna la memoria operativa quando l'implementazione sarà effettivamente presente, senza eliminare le garanzie che restano valide. Se trovi un altro conflitto sostanziale, non allargare il perimetro e non inventare una soluzione: segnalalo.

La versione dell'applicazione resta **1.0.0** finché il lavoro non è implementato e verificato. La versione dell'analisi è già **1.1**, datata 26 dicembre 2026. Non modificare i requisiti dell'analisi per far passare l'implementazione.

## 2. Perimetro vincolante

Realizza una PWA come miglioramento progressivo. Devono restare immutati:

- formato e generazione della password, Web Crypto, rejection sampling, estrazione senza reinserimento e verifiche di integrità;
- le cinque lingue, i dizionari, i testi, il titolo, il layout, i temi e l'accessibilità;
- la determinazione della lingua dal browser a ogni avvio, senza memorizzarne la scelta;
- la copia solo su azione esplicita, con la stessa gestione degli esiti e degli errori;
- il funzionamento online della pagina se la PWA non è disponibile o non è installabile.

Non aggiungere un pulsante, un banner, un suggerimento o un dialogo «Installa». Non usare `beforeinstallprompt`, l'elemento `<install>` né un controllo personalizzato di aggiornamento. L'installazione e gli aggiornamenti restano azioni del browser o del sistema operativo. Non aggiungere notifiche, push, sincronizzazione in background, scorciatoie, gestori di file o protocolli, screenshot, richieste di permessi o orientamento bloccato.

Non aggiungere backend, servizi remoti, analytics, dipendenze runtime, framework o una build obbligatoria. Non usare `eval`, HTML costruito da dati o script inline. Non modificare il generatore, i dizionari o il comportamento della Clipboard API. Gli asset grafici possono essere prodotti con uno strumento locale, ma i file finali devono essere versionati e l'applicazione pubblicata non deve aver bisogno di quello strumento.

## 3. Manifest, icone e collegamenti

Crea un manifest statico locale, ad esempio `manifest.webmanifest`, collegato dalla pagina. Usa URL relativi alla posizione del manifest, così che identità, avvio, ambito e icone funzionino sia dalla radice sia sotto `/nome-repository/`.

Il manifest deve avere:

- `id`, `start_url` e `scope` coerenti e relativi, senza query string; l'avvio deve aprire yapg e l'ambito deve restare la cartella dell'app;
- nome «yapg — Yet Another Password Generator» e nome breve «yapg», senza variare la grafia;
- `display: "standalone"` e nessun blocco dell'orientamento;
- `background_color` e `theme_color` coerenti con la palette confermata (`#F5F6F8` e `#16805E`);
- icone PNG locali e realmente decodificabili da 192×192 e 512×512 per uso ordinario («any») e altrettante per uso «maskable», dichiarate con dimensioni e tipo corretti;
- nessuna dipendenza da risorse esterne, nessuna funzione accessoria e nessun campo che introduca un nuovo comportamento non richiesto.

Le icone devono derivare dal marchio grafico già presente in `favicon.svg`, senza introdurre un nuovo marchio. Un'icona maskable deve avere sfondo pieno e contenuto importante dentro l'area sicura, senza angoli già arrotondati; l'icona per Apple deve essere un PNG locale di 180×180 con sfondo pieno e senza trasparenza. Aggiungi i collegamenti necessari, compreso `rel="apple-touch-icon"`. I file immagine non devono essere SVG rinominati o PNG vuoti.

Mantieni il favicon esistente. Modifica la CSP in `index.html` solo per consentire il manifest e il worker locali con `manifest-src 'self'` e `worker-src 'self'`. Conserva `default-src 'none'`, `connect-src 'none'`, `script-src 'self'`, `img-src 'self'`, `base-uri 'none'` e le altre restrizioni già presenti. Non indebolire la CSP per far funzionare il service worker.

## 4. Service worker, registrazione e cache

Il service worker è un file JavaScript statico locale, ad esempio `sw.js`, alla radice dell'app. Non contiene la generazione della password e non accede al DOM, alla Clipboard API, allo stato applicativo o a messaggi contenenti segreti. La registrazione va isolata in un piccolo modulo dedicato, ad esempio `js/pwa.js`, senza spostare in esso logica di generazione o stato dell'interfaccia.

La registrazione deve essere un effetto collaterale non bloccante dell'avvio: non attendere il service worker prima di generare la password e non mostrare errori o falsi stati «offline disponibile» in pagina. Usa la disponibilità dell'API e un contesto sicuro, registra il worker con URL relativi all'app (non `/sw.js`), lascia che lo scope corrisponda alla cartella pubblicata e gestisci il rifiuto o l'errore senza danneggiare il funzionamento ordinario. Non usare `skipWaiting`, `clients.claim` o una ricarica su `controllerchange`: una pagina già aperta continua con la versione con cui è stata caricata.

La cache ha confini tassativi:

- Usa un nome versionato con un prefisso proprio di yapg, ad esempio `yapg-shell-<versione>`, e una versione esplicita aggiornata a ogni modifica di un asset in elenco. Non usare un nome generico condivisibile con altri progetti.
- Prepara un elenco chiuso e scritto esplicitamente di URL locali: pagina, CSS, tutti i moduli JavaScript di runtime, tutti e cinque i dizionari, favicon, manifest e icone. Né il worker né l'elenco devono introdurre richieste a servizi remoti. Non limitarti ai dizionari della lingua corrente.
- Non inserire nell'elenco il file del service worker stesso: gli aggiornamenti del worker devono poter essere recuperati dal browser. Non memorizzare test, strumenti, documentazione o file non pubblicati.
- Non usare una cache dinamica. Non memorizzare richieste diverse da GET, URL con query string o parametri, risorse di altri siti, risposte opache, risposte generate o qualsiasi richiesta non presente nell'elenco. Non trasformare il gestore `fetch` in un proxy di rete generico.
- Non registrare, analizzare o conservare il contenuto delle richieste. La password non deve entrare nella cache: non passa per richieste HTTP e il worker non deve riceverla tramite messaggi.
- La Cache Storage è condivisa da tutta l'origine: in fase di attivazione elimina solo le versioni obsolete con il prefisso yapg, mai cache di altri siti. Non toccare cache estranee.

La preparazione offline deve essere completa prima di considerare utilizzabile una versione. In installazione apri la cache della nuova versione e aggiungi l'intero elenco; se una voce fallisce, non attivare una versione parziale e non eliminare la cache precedente. In attivazione rimuovi le sole cache yapg obsolete. Non forzare il passaggio alla nuova versione mentre una pagina è aperta.

Nel servizio usa la cache per le risorse dell'elenco e per una navigazione diretta alla pagina dell'app, così che una riapertura offline funzioni anche quando il percorso termina con `/` o con `/index.html`. Le richieste non riconosciute vanno lasciate al comportamento normale del browser. Non intercettare né memorizzare il file del service worker. Un errore di rete o una cache mancante non deve portare a memorizzare una risposta di ripiego arbitraria. Il service worker non deve effettuare richieste di rete arbitrarie mentre serve l'app.

La preparazione e l'aggiornamento possono richiedere i soli asset locali in elenco. Non devono invece nascere richieste da Genera, dal cambio lingua o da Copia. Il browser può controllare autonomamente manifest, worker e aggiornamenti e può scegliere di rimuovere la cache: questo non autorizza l'app ad aggiungere controlli, telemetria o richieste proprie. L'offline va garantito dopo una preparazione riuscita, non promesso in ogni circostanza.

## 5. Casi di errore e garanzie da non perdere

- Se il browser non installa web app, se il service worker non è disponibile o la sua registrazione è rifiutata, se il manifest non è installabile o la cache è assente/rimossa, la pagina con rete deve continuare a funzionare con tutte le funzioni esistenti. Non mostrare un nuovo messaggio di errore per la PWA se non è necessario per comprendere l'operazione richiesta dall'utente.
- Se la preparazione offline fallisce, la vecchia versione eventualmente presente deve restare utilizzabile. Non presentare la nuova versione come pronta.
- Senza rete e senza cache l'apertura può fallire come per un normale sito non disponibile: non simulare una password o una pagina offline ingannevole.
- Un errore di Web Crypto, dizionario, generazione o copia continua a comportarsi esattamente come nella versione 1.0, anche quando l'app è installata o offline.
- Nessuna password, password precedente, conferma di copia, lingua o preferenza può comparire in manifest, cache, URL, nomi di cache, messaggi del worker, log o nuovi testi. Il service worker non legge DOM, stato o appunti.

Se una scelta concreta mette in conflitto queste garanzie con un requisito della specifica, fermati su quella scelta e segnala il conflitto; non allargare l'eccezione a Cache API o service worker.

## 6. Test e verifiche

Aggiorna i controlli esistenti senza allentare quelli che restano validi. In particolare, i test di invarianti sul sorgente vietano oggi in modo indiscriminato `serviceWorker` e `caches.`: sostituisci quel divieto con un'eccezione stretta ai soli file e usi PWA, continuando a rifiutare cookie, Web Storage, IndexedDB, richieste remote, cache arbitrarie e accesso della PWA a segreti. I test browser che pretendono zero service worker e zero cache vanno aggiornati per distinguere lo stato PWA atteso dalla persistenza vietata.

Aggiungi verifiche automatiche significative per:

- manifest collegato e valido, campi e URL relativi, avvio e ambito corretti, MIME adatto nel server dei test, icone presenti, PNG reali delle dimensioni dichiarate, uso «any» e «maskable» e icona Apple;
- registrazione del worker nello scope dell'app e preparazione completa, compresi tutti i dizionari; percorso corretto anche simulando la pubblicazione in una sottocartella;
- riapertura con rete disattivata dopo la preparazione, generazione, cambio di lingua e tentativo di copia secondo le autorizzazioni del browser; il comportamento senza rete non deve cambiare invarianti o messaggi;
- assenza di richieste dovute a Genera, cambio lingua e Copia, con distinzione chiara dalle richieste gestite dal browser per aggiornamento o installazione;
- elenco effettivo della cache, assenza di richieste estranie o con query, assenza di password, appunti o preferenze nella cache e sua invariabilità durante le operazioni;
- aggiornamento con un insieme completo, mancata attivazione se la preparazione fallisce, eliminazione delle sole versioni yapg obsolete, conservazione di una cache estranea creata sulla stessa origine e nessuna ricarica forzata della pagina aperta;
- degrado con service worker bloccato o non disponibile, senza rompere avvio online, generazione, lingua o copia.

Non basta simulare tutto con la sola ispezione del sorgente: usa il browser e il service worker reali. Non aggiungere dipendenze o servizi di analisi per farlo. Non dichiarare verificata l'installazione reale perché il manifest è valido: l'installazione e la riapertura in finestra autonoma vanno controllate separatamente su dispositivi o browser reali, almeno Chrome Android, Safari iOS/iPadOS e Chromium/Safari desktop supportati, dove l'ambiente lo consente. Se una prova non è eseguibile, elencala come non eseguita. Firefox e i browser senza installazione restano siti ordinari e non devono essere descritti come guasti.

Infine esegui le suite pertinenti, compresa l'intera suite documentata dal progetto, e riporta comandi ed esiti effettivi. Non copiare risultati precedenti e non dichiarare superati test che non hai eseguito.

## 7. Documentazione, versione e consegna

A implementazione conclusa e verificata:

1. aggiorna `README.md` con file e architettura PWA, installazione dai controlli del browser (compreso il percorso su iOS, se descritto), uso offline, comportamento degli aggiornamenti, limiti dell'installabilità e della cache, privacy e istruzioni di verifica. Aggiorna i risultati solo con prove realmente eseguite;
2. porta a **1.1.0** la versione applicativa in `README.md` e `package.json`; il README riporterà la data reale a cui si riferiscono le verifiche;
3. aggiorna `AGENTS.md` per descrivere i nuovi file e sostituire i divieti assoluti con il perimetro PWA effettivamente implementato, mantenendo le altre garanzie;
4. non modificare i requisiti della specifica 1.1 salvo refusi, non cambiare `_docs/yapg-prompt-sviluppo.md` e non aggiungere avvisi di licenza per risorse che non ne richiedono;
5. ripassa il diff, verifica che non siano entrati dati, password reali, URL remoti o funzioni fuori perimetro e riferisci modifiche, test eseguiti, esiti e verifiche manuali mancanti.

Non fare commit, push, deploy o pubblicazione online: non sono richiesti. Il lavoro è completo quando la PWA è implementata e verificata dove possibile, la pagina resta pienamente utilizzabile senza PWA, e la documentazione distingue ciò che è stato provato da ciò che resta una verifica da fare su dispositivo reale.
