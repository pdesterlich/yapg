# Prompt operativo — parole configurabili e password casuale per yapg

Agisci come sviluppatore web senior con esperienza in sicurezza applicativa, accessibilità e test browser. Devi **implementare in yapg l'estensione descritta nell'analisi funzionale versione 1.2**, non limitarti a proporre un piano o a produrre frammenti. Alla fine devono funzionare una modalità parole configurabile, predefinita, e una modalità casuale alternativa, senza cambiare il resto dell'esperienza né introdurre dati persistenti, richieste di rete o dipendenze runtime.

## 1. Fonti e priorità

Prima di modificare file, leggi:

- `_docs/yapg-analisi-funzionale.md`, in particolare RF-01–RF-29, i paragrafi 2.1, 4, 5.3, 6, 7 e 8. È la fonte normativa dell'intervento.
- `AGENTS.md`, `README.md`, `index.html`, `css/style.css`, tutti i moduli in `js/`, i dizionari e i test unitari e browser.
- `_docs/yapg-prompt-sviluppo.md` e `_docs/yapg-prompt-pwa.md` sono prompt storici: non vanno modificati e non prevalgono sulla specifica 1.2.

`AGENTS.md` descrive ancora la versione precedente: considerala memoria dello stato attuale, non un divieto a realizzare le funzioni che la specifica 1.2 richiede esplicitamente. Dopo l'implementazione aggiornala, senza eliminare le garanzie che restano valide. Se trovi un altro conflitto sostanziale tra fonti o requisiti, non allargare il perimetro e non inventare una soluzione: segnalalo. Non modificare i requisiti della specifica per far passare l'implementazione.

La specifica è già alla versione **1.2, 26 dicembre 2026**. Non cambiare i requisiti; potrai aggiornare soltanto la riga di stato quando l'estensione sarà effettivamente implementata e verificata. L'applicazione e il pacchetto partono dalla versione **1.1.0** e vanno portati a **1.2.0** solo a lavoro verificato. Non fare commit, push, deploy o pubblicazione.

## 2. Contratto funzionale da rispettare

Le decisioni seguenti sono già prese e non richiedono domande all'utente.

- Modalità **Parole**, predefinita: da 1 a 20 parole, predefinite 5; da 1 a 5 cifre per parola, predefinite 1. Le parole sono distinte, provengono dal dizionario della lingua attiva e mantengono le regole attuali di normalizzazione, iniziale maiuscola, almeno cinque lettere ASCII e assenza di troncamento.
- Ogni parola è seguita senza separatori da un numero di esattamente k cifre, con k uguale per tutte le parole della password. Sono ammesse cifre da 0 a 9 in ogni posizione, compresi gli zeri iniziali. I numeri devono essere distinti come intere sequenze di k cifre; le singole cifre possono ripetersi sia dentro un numero sia fra numeri diversi. Per esempio, `Pizza21` e `Pasta21` non possono stare insieme, `Pizza21` e `Pasta12` sì, `Pizza22` sì se il numero 22 non compare altrove.
- I blocchi sono separati esclusivamente da trattini ASCII: W−1 trattini, nessuno con W=1. La password mostra sempre parole distinte e numeri interi distinti; la lunghezza visualizzata è il conteggio letterale di tutti i caratteri.
- Con M=10^k numeri disponibili, la configurazione parole è valida solo se W≤M. Entro gli intervalli concessi l'unico caso impossibile è più di 10 parole con una sola cifra. Non correggere o ridurre automaticamente i valori, non riutilizzare numeri e non abbandonare l'unicità.
- Modalità **Caratteri casuali**: da 8 a 128 caratteri, predefiniti 20; simboli inclusi per impostazione predefinita. Senza simboli l'alfabeto è composto da 26 maiuscole ASCII, 26 minuscole ASCII e 10 cifre. Con simboli aggiunge esattamente questi 24 caratteri ASCII: ``!@#$%^&*()-_=+[]{};:,.?/``. Non sono ammessi spazi, altri caratteri o filtri di caratteri ambigui.
- Ogni password casuale contiene almeno una maiuscola, una minuscola e una cifra e, con i simboli attivi, almeno un simbolo. Le ripetizioni sono ammesse e non è richiesta la presenza di ogni singolo simbolo. Tutte le sequenze valide devono essere equiprobabili.
- La modalità casuale non usa né richiede i dizionari. Un dizionario mancante o non valido blocca soltanto la generazione in modalità parole; devono restare disponibili la lingua, i campi della modalità parole e il passaggio alla modalità casuale.
- Un caricamento nuovo parte sempre da modalità parole, W=5, k=1, L=20 e simboli attivi. Durante la sessione i valori delle due modalità sono conservati separatamente nello stato volatile, ma non fra ricaricamenti. Non salvare lingua, modalità o parametri in cookie, storage, URL, cache o altro.
- Ogni cambio effettivo di modalità o parametro valido produce **immediatamente** una nuova password, senza un altro pulsante di conferma. Per i campi numerici si applica il valore confermato dall'utente (cambio del campo, uscita, Invio o passo dei controlli numerici), non ogni tasto intermedio. Selezioni e caselle si applicano al cambiamento. Genera continua a produrre una nuova estrazione indipendente.
- Valori mancanti, non interi, fuori intervallo o combinazioni impossibili non vengono arrotondati o sostituiti. Alla conferma di una configurazione non valida si mostra un errore localizzato, si rimuove la password precedente e si disabilitano Genera e Copia; modalità, lingua e campi restano utilizzabili per correggere. Appena la configurazione torna valida si genera una nuova password.
- Un cambio effettivo di lingua conserva modalità e parametri e genera una nuova password nella modalità attiva, come oggi. In modalità casuale la rigenera anche se il risultato non dipende dal dizionario. Con configurazione non valida resta lo stato di errore descritto sopra.
- La password è sempre un risultato corrente e integro. Una generazione fallita, un dizionario non valido in modalità parole o una configurazione non valida non devono lasciare visibile come corrente una password precedente. Web Crypto assente o in errore blocca la generazione, senza fallback.
- L'operatività resta quella attuale: Genera sostituisce la password senza copiarla; Copia, solo su azione esplicita, scrive la stringa esatta con `navigator.clipboard.writeText` e conferma solo dopo il successo. Nessuno storico, nessuna copia automatica, nessuna modifica manuale della password da parte dell'app.

## 3. Perimetro dell'interfaccia

Le impostazioni sono un piccolo gruppo fra il titolo e la password. Devono permettere soltanto: scelta fra Parole e Caratteri casuali; numero di parole; cifre per parola; numero di caratteri; inclusione dei simboli. Mostra i parametri pertinenti alla modalità attiva e conserva in memoria quelli dell'altra. Non aggiungere altri tipi di password, preset, elenchi di caratteri personalizzati, indicatori di robustezza, consigli di sicurezza, cronologia, azioni multiple o preferenze persistite.

Usa controlli nativi ed etichettati: un gruppo di radio button con legenda per la modalità, campi numerici con minimo, massimo, passo e indicazione dell'intervallo, una casella per i simboli. Mantieni titolo, struttura, gerarchia visiva, palette, temi, azioni e tono dell'interfaccia attuale. Su desktop il gruppo deve essere compatto; su mobile i campi si impilano senza scorrimento orizzontale, senza etichette troncate e con aree di tocco adeguate. Una password lunga, comprese quella di 20 parole e quella di 128 caratteri, deve poter andare a capo senza troncamenti, ellissi o alterazioni del testo copiato.

Titolo, descrizione e testi che oggi promettono una password sempre leggibile o fatta di parole non sono più veritieri per entrambe le modalità: aggiornali in tutte e cinque le lingue. Traduci completamente anche nomi della modalità, etichette, intervalli, leggende, aiuti ed errori. Gli errori devono essere associati ai controlli interessati e comprensibili senza affidarsi al solo colore. Un cambiamento non deve spostare il focus; la password non deve entrare nelle regioni live e deve restare accessibile su richiesta. Non introdurre annunci automatici della password o nuove violazioni delle garanzie WCAG già perseguite.

## 4. Generazione e validazione

Mantieni la generazione in `js/generator.js` come codice puro, senza DOM, lingua o stato dell'interfaccia, e non spostare l'orchestrazione in quel modulo. `js/app.js` resta responsabile di modalità, valori, evento corrente, generazioni, copie, errori, conferme e protezione dagli esiti obsoleti. I valori predefiniti, gli intervalli, i simboli e le regole di validità devono avere un'unica fonte coerente, non copie divergenti fra interfaccia, generatore e messaggi.

Per la modalità parole:

1. valida configurazione e dizionario e rifiuta W>10^k;
2. estrai W parole uniformemente e senza reinserimento;
3. estrai indipendentemente W numeri interi uniformi e senza reinserimento da 0 a 10^k−1, poi rappresentali con esattamente k cifre e zeri iniziali;
4. associa parola e numero per posizione, applica l'iniziale maiuscola, concatena senza separatore e unisci i blocchi con trattini;
5. verifica struttura, appartenenza, unicità di parole e numeri interi, assenza di residui e lunghezza, prima di restituire la password.

Per la modalità casuale:

1. valida L e la scelta dei simboli e costruisci l'alfabeto esatto;
2. estrai l'intera sequenza di L caratteri uniformemente dall'alfabeto;
3. se manca una qualsiasi classe obbligatoria, scarta **tutta** la sequenza e ripeti l'estrazione dall'inizio;
4. verifica lunghezza, alfabeto e classi prima di restituire la password.

Il rifiuto dell'intera sequenza casuale è necessario per rendere equiprobabili le sequenze valide. Non sostituirlo con la selezione anticipata delle classi e un mescolamento, che può introdurre una distribuzione disomogenea. Per gli indici interi usa campionamento con rifiuto e niente semplice modulo su valori non accettati; per le estrazioni senza reinserimento puoi usare un Fisher–Yates parziale o un algoritmo equivalente, senza mutare i dizionari originali. Ogni casualità di produzione viene solo da Web Crypto, `crypto.getRandomValues()`. Non usare `Math.random()` né fallback, anche se la sorgente manca o fallisce. Non generare password parziali o corrette a mano per uscire da un errore.

## 5. Stato, errori e copia

Mantieni un solo coordinamento degli eventi, così ogni cambiamento che sostituisce la password incrementa la generazione corrente e rende ininfluente ogni scrittura asincrona precedente. Una conferma o un errore di copia vecchi non devono comparire come esito della password nuova, anche se la scrittura vecchia termina dopo. Non modificare la Clipboard API, il testo copiato o la gestione della copia manuale in caso di permesso negato.

Non mostrare password vecchie come correnti dopo valori non validi, dizionari mancanti o errori di generazione. Il passaggio alla modalità casuale deve funzionare anche quando il dizionario attivo non è valido e non deve dipendere dalla riuscita della sua validazione. Se la generazione iniziale in modalità parole fallisce per il dizionario, i controlli devono comunque permettere di scegliere la modalità casuale; non bloccare l'inizio dell'app in modo che questa via diventi irraggiungibile. Tutti i dizionari restano risorse locali caricate all'inizializzazione e preparate offline, anche se una password casuale non li consulta.

Nessun parametro, valore temporaneo, password, esito di copia o messaggio applicativo entra in storage, URL, richieste, cache, log o errori. I test e la documentazione non devono contenere password generate o reali: gli esempi devono essere esplicitamente illustrativi.

## 6. Architettura, sicurezza e PWA

Mantieni sito statico senza build obbligatoria, HTML/CSS/JavaScript nativo, moduli e percorsi relativi. Non aggiungere framework, dipendenze runtime, backend, servizi, font o librerie remote. Continua a usare solo output testuali sicuri, senza `innerHTML`, HTML costruito da valori o script inline. Non allentare la CSP: devono restare le restrizioni attuali, compresi `default-src 'none'`, `connect-src 'none'` e gli ambiti locali già ammessi per script, stile, immagini, manifest e worker.

Tutte le risorse di runtime restano locali e caricate all'avvio. Generazione, cambio modalità o parametri, cambio lingua e copia non avviano richieste. Il service worker continua a servire soltanto l'elenco chiuso degli asset pubblici, non conosce impostazioni o password e non usa cache dinamiche, messaggi o richieste arbitrarie. Se introduci o rinomini un modulo di runtime, includilo nell'elenco; per qualunque asset dell'elenco modificato incrementa la revisione esplicita della cache e conserva le garanzie su installazione completa, attivazione, aggiornamento senza ricaricare la pagina e pulizia delle sole cache obsolete yapg.

Tutte le funzioni nuove devono funzionare anche offline dopo una preparazione riuscita. Non aggiungere controlli, inviti o messaggi di installazione o aggiornamento.

## 7. Verifiche richieste

Aggiorna i test esistenti e aggiungine di mirati senza indebolire quelli di sicurezza, localizzazione, PWA e accessibilità. Servono almeno verifiche per:

- configurazioni parole ai limiti 1–20 parole e 1–5 cifre, predefinita, W=1, k>1, zeri iniziali, cifre ripetute dentro un numero e collisioni di numeri interi, con almeno 10.000 generazioni per lingua nelle configurazioni predefinite; parole distinte, appartenenza, lunghezza e conteggio sempre verificati;
- modalità casuale a L=8 e L=128 con e senza simboli, alfabeto esatto, classi obbligatorie, ripetizioni consentite, assenza di caratteri estranei e comportamento uniforme dello spazio valido; nessun test deve confondere la garanzia delle classi con la presenza di ogni simbolo;
- rifiuto deterministico delle configurazioni impossibili e dei valori non interi o fuori intervallo, senza correzione silenziosa e senza riutilizzo di numeri;
- sorgente casuale controllata per i limiti del rejection sampling, assenza di fallback, Web Crypto assente o in errore, assenza di mutazioni dei dizionari;
- controlli predefiniti e loro visibilità, cambio di modalità, applicazione immediata di valori confermati, stato di errore, rimozione della password precedente, Genera e Copia, lingua, dizionario non valido e modalità casuale ancora utilizzabile;
- cambio effettivo di lingua in entrambe le modalità, persistenza solo in memoria delle due configurazioni, ritorno ai predefiniti al ricaricamento e assenza di dati in storage, URL o cache;
- copia esatta in entrambe le modalità, permesso negato, conferma solo dopo successo e ogni gara fra una copia vecchia e una nuova generazione, modalità, parametro o lingua;
- etichette e annunci accessibili nelle cinque lingue, tastiera, focus, errori associati, assenza della password dalle regioni live, layout desktop e mobile, assenza di troncamenti e overflow con le password più lunghe;
- uso offline di entrambe le modalità, presenza degli asset in una revisione nuova e continuità delle garanzie PWA esistenti.

Esegui i test pertinenti e poi l'intera suite secondo i comandi documentati nel repository. Se cambi comportamento condiviso, esegui l'intera suite. Non dichiarare superato un controllo non eseguito e non riportare risultati di test che non siano stati realmente eseguiti.

## 8. Documentazione e chiusura

Dopo che implementazione e verifiche sono complete:

- aggiorna `README.md` con le due modalità, i parametri, i valori predefiniti, gli errori, il funzionamento di copia e privacy, l'uso offline, l'architettura e i risultati realmente osservati; elimina le descrizioni della sola password a cinque parole dove non sono più vere;
- aggiorna `AGENTS.md` affinché descriva l'architettura e gli invarianti effettivi della 1.2, compresa l'unicità dei numeri interi, le due modalità, i parametri volatili e i confini che non cambiano;
- porta la versione applicativa e del pacchetto a 1.2.0 e aggiorna la riga di stato dell'analisi soltanto se il lavoro è effettivamente verificato, senza modificare i requisiti né i prompt storici;
- verifica che CSP, service worker, licenze e riferimenti ai dizionari restino coerenti.

Nel rapporto finale elenca i file modificati, i comandi e i test realmente eseguiti con il loro esito e le verifiche manuali o su dispositivi non svolte. Distingui i test automatici dalle prove manuali e non dichiarare conformità WCAG, sicurezza o compatibilità integralmente dimostrate senza le prove corrispondenti.
