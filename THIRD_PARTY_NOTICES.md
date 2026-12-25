# Provenienza e avvisi di terze parti — yapg

Le cinque liste in `dictionaries/` sono **dati derivati** distribuiti con licenza
[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
Il testo integrale della licenza è in [licenses/CC-BY-SA-4.0.txt](licenses/CC-BY-SA-4.0.txt).

Questa licenza riguarda i dati. Il codice dell’applicazione è distribuito
separatamente con licenza MIT; il relativo testo è in
[LICENSE](LICENSE), mentre ogni riferimento ai dati in questo documento resta
soggetto a CC BY-SA 4.0.

## Dati di frequenza — FrequencyWords

- Opera: elenchi di frequenza di parole in italiano, inglese, francese,
  tedesco e spagnolo, compilati da **Hermit Dave e dai contribuenti di
  FrequencyWords** a partire dal corpus **OpenSubtitles 2018**.
- Fonte: <https://github.com/hermitdave/FrequencyWords>, commit
  `525f9b560de45753a5ea01069454e72e9aa541c6` (7 febbraio 2022).
- File usati: `content/2018/{it,en,fr,de,es}/{it,en,fr,de,es}_50k.txt`.
- Licenza dei contenuti dichiarata dalla fonte:
  [CC BY-SA 4.0](https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/README.md).
  Il codice del repository è distribuito con licenza MIT, ma non è stato
  incorporato in yapg e non è quindi oggetto di questa attribuzione.
- Attribuzione richiesta: **Hermit Dave / contribuenti FrequencyWords** e
  **OpenSubtitles** per il corpus di partenza.

## Evidenza lessicale — Wiktionary e Kaikki.org

- Opera: dizionario inglese Wiktionary, dump del 1º ottobre 2026; estrazione
  machine-readable prodotta il 30 ottobre 2026 da **Wiktextract** (Kaikki.org,
  Tatu Ylonen) con i commit `19f9a30` (Wiktextract) e `6f96ddf`
  (Wikitextprocessor).
- Fonti: <https://en.wiktionary.org/> e
  <https://kaikki.org/dictionary/rawdata.html>.
- File usati: le estrazioni per lingua `kaikki.org-dictionary-{Italian,English,French,German,Spanish}.jsonl.gz`.
- Licenza: i contenuti di Wiktionary sono disponibili con licenza
  **CC BY-SA 4.0** (e GFDL); l’estrazione è ridistribuita con le stesse
  licenze. yapg usa l’opzione CC BY-SA 4.0.
- Attribuzione: **contribuenti di Wiktionary** e **Kaikki.org / Tatu Ylonen
  (Wiktextract)**. Vedere anche
  <https://en.wiktionary.org/wiki/Wiktionary:Copyrights>.

## Modifiche apportate da yapg

Le liste originali non sono ridistribuite qui. A partire dagli snapshot sopra
indicati, lo script in `tools/dictionary/build_dictionaries.py`:

1. normalizza i token in ASCII minuscolo (rimozione dei diacritici e mappe
   esplicite per legature e lettere non decomponibili);
2. scarta punteggiatura, spazi, apostrofi, trattini, numeri, forme flesse,
   voci puramente dialettali/arcaiche, nomi propri identificabili dalla
   maiuscolizzazione della fonte, abbreviazioni e termini etichettati come
   volgari, offensivi o denigratori;
3. verifica la parte del discorso e la presenza di un senso lessicale utile nei
   dati Wiktionary, esclude descrizioni di forme flesse che non fossero già
   marcate come tali, applica deduplicazione dopo la normalizzazione e
   un’ulteriore revisione lessicale registrata in `tools/dictionary/exclusions/`;
4. ordina per frequenza, seleziona 3.000 parole per lingua e le ordina
   alfabeticamente nei file pubblicati.

Le liste risultanti contengono 3.000 parole ciascuna. I conteggi, i filtri e
gli hash degli snapshot sono documentati in
`tools/dictionary/sources.json` e `tools/dictionary/build-report.json`.

## Nessun avallo

Queste attribuzioni non implicano che FrequencyWords, OpenSubtitles,
Wikimedia o Kaikki.org approvino yapg o le liste derivate. I dati sono forniti
così come sono, senza garanzie, secondo le rispettive licenze.

## Strumenti di sviluppo

Playwright è una dipendenza esclusivamente di sviluppo per i test browser e
non viene distribuita con il sito. Non è necessaria per eseguire yapg.
