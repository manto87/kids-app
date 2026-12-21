---
name: verify
description: Come avviare e verificare end-to-end l'app "Impara con Me" (PWA statica) in ambiente headless.
---

# Verifica di Impara con Me

App statica senza build: basta un server statico e un browser.

## Avvio

```bash
npx http-server /path/al/repo -p 8321 -s     # oppure python3 -m http.server
```

## Guida con Playwright (headless)

- Usare il modulo `playwright` globale: `NODE_PATH=/opt/node22/lib/node_modules node script.js`
- Contesto mobile: viewport 393×851, `isMobile: true`, `hasTouch: true`, `locale: 'it-IT'`.
- **Audio**: in headless non ci sono voci TTS; per verificare cosa viene pronunciato,
  intercettare `speechSynthesis.speak` con `page.addInitScript` e accumulare `u.text`
  in `window.__spoken`.

## Flussi da guidare

0. PROFILI: dati in `localStorage.profili` = `{profili:[{id,nome,genere,numScelte,maiuscole,
   adattiva,livelli,recenti,statistiche,progressoGlobale}], attivo}`;
   voce/suoni in `localStorage.dispositivo`. Migrazione automatica dal vecchio
   `impostazioni`/`statistiche` a un profilo. Primo avvio (nessun profilo):
   form `#campo-nome` + `.btn-genere[data-genere=m|f]` (abilita `#btn-inizia`) → home.
   Genere femmina ⇒ i complimenti non devono MAI contenere "bravo/bravissimo"
   maschili (usare `lode()`); il nome compare spesso.
   Area genitori: `.lista-profili` (`[data-scegli]` per attivare, `[data-modifica]`
   per modificare), `#btn-nuovo-bambino` crea un profilo. Le statistiche e la
   difficoltà (numScelte/maiuscole) sono PER BAMBINO; velocità/voce/suoni del dispositivo.
0b. NAVIGAZIONE PER MATERIA: la home ha 4 pulsanti soli — `#vai-scienze` (vedi punto 19), `#vai-matematica`
   (🧮, → `vaiMatematica()`: Numeri, Forme e Figure, Problemi, La Linea dei
   Numeri, Scrivi i Numeri), `#vai-italiano` (📚, → `vaiItaliano()`: Lettere,
   Sillabe, Parole, Scrivi le Lettere), `#vai-inglese` (🇬🇧, resta un modulo
   a sé, invariato). Il pulsante 🏠 da QUALSIASI schermata (anche annidata
   dentro un'attività dentro un menu materia) riporta SEMPRE alla home
   principale (i 4 pulsanti materia), MAI al menu della materia — stesso
   comportamento "un solo livello di risalita" già usato per Parole/Inglese
   (categoria → 🏠 = home, non l'elenco categorie). `vaiScrivi()` non esiste
   più: il dettato si raggiunge con `vaiDettato('numeri'|'lettere')`
   chiamato direttamente dai due menu materia.
1. Home → Matematica → Numeri → carta → dettaglio (glifo, conteggio emoji, audio) → frecce avanti/indietro.
2. Home → Italiano → Lettere → carta A → dettaglio ("A a", "a. A come Ape").
3. Home → Italiano → Parole → categoria → parola → dettaglio.
4. Gioco (`#vai-gioco`, pulsante SOPRA la griglia): il prompt vocale dice il bersaglio
   ("Trova il numero tre"; per le lettere pronuncia il SUONO fonetico, es. "mm" per
   la M, non il nome "emme" — vedi punto 13);
   nelle PAROLE le scelte mostrano solo `.parola-scritta` (le `.figura` sono hidden),
   le carte sbagliate NON si disabilitano (classe `.scossa` temporanea) e dopo
   2 errori le figure diventano visibili;
   risposta sbagliata → carta `.sbagliata` disabilitata, nessuna penalità;
   risposta giusta → compare la mascotte `#mascotte-pop` (sparisce da sola dopo ~1,6 s);
   ogni 10 risposte giuste GLOBALI (qualsiasi attività, non solo questa) → schermata
   `.festa` "Livello superato" (vedi punto 14, ha sostituito le vecchie 5 stelle).
   Il round successivo NON parte con un ritardo fisso: `parlaEPoi()` aspetta la fine
   vera del complimento (evento `onend`/`onerror` dell'utterance) + `PAUSA_DOPO_LODE`
   (700ms) prima di richiamare il round dopo — nei test conviene attendere l'evento
   con `page.waitForFunction` invece di un `waitForTimeout` fisso (vedi punto 12).
4b. Gioco "Completa la parola" (`#vai-gioco-parola`, solo in Lettere): tessere `.tessera`
   con un `.tessera.buco` ("?"); la voce dice la parola; scelta giusta → buco riempito
   (`.tessera.riempita`) + mascotte.
5. Parent gate: tap veloce su `#btn-genitori` NON deve aprire; `mouse.down()` + 2,2 s + `mouse.up()` sì.
6. Impostazioni: cambiare opzione → verificare `localStorage.impostazioni` e l'effetto in UI.
7. Offline: caricare la pagina, attendere ~1 s (installazione service worker),
   `context.setOffline(true)` + reload → la home deve ancora caricarsi.

8. Scrivi/dettato (`#vai-scrivi-numeri` dentro Matematica, `#vai-scrivi-lettere` dentro
   Italiano → `vaiDettato('numeri'|'lettere')`): la voce dice
   SOLO il bersaglio (es. "cinque"); si disegna sul canvas `#lavagna-canvas` con eventi pointer
   (mouse down/move/up funzionano). Scarabocchio + `#btn-fatto` → compare `.guida.visibile`
   (aiuto). Per scrivere "bene" in test: campiona i pixel del glifo da un canvas
   offscreen (font `bold 190px Trebuchet MS`), ordina i punti nearest-neighbor,
   spezza in tratti sui salti >24px e ricalca col mouse. La valutazione normalizza
   posizione/scala, quindi non serve allineamento perfetto. La metrica è a distanze
   (precisione Tp=8px, copertura Tc=14px su glifo 190px, eccesso lunghezza ≤3,8×):
   scarabocchi, riempimenti e glifi dissimili falliscono; nei test sintetici
   tracciare la LINEA CENTRALE (centri delle corse per riga+colonna, dedupe 12px),
   non l'area piena: l'eccesso (≤2,5×) e l'invasione delle zone vuote (≤0,35)
   respingono i tracciati densi.
9. Suono ta-da: spia `AudioContext.prototype.createOscillator` in addInitScript;
   una risposta giusta crea 3 oscillatori.
10. Statistiche: `registra(attivita, itemId, giusto)` scrive in
    `profiloAttivo().statistiche` (per attività e per elemento) → `localStorage.profili`.
    L'area genitori mostra Progressi del bambino attivo (`.riga-stat.totale`) e
    `#btn-azzera` (reset solo del bambino attivo).
11. Difficoltà adattiva (profilo `adattiva`, default ON; costanti in `ADATTIVA`):
    livello 1..3 per attività in `profilo.livelli`, finestra recente in `profilo.recenti`.
    Sale dopo ≥8 risposte con acc ≥0.85, scende dopo ≥6 con acc ≤0.5 (isteresi: la
    finestra si azzera al cambio). Livello→scelte: 1→2, 2→3, 3→3; a L3 distrattori
    "simili" (`SIMILI_NUMERI`/`SIMILI_LETTERE`). Selezione bilanciata: `scegliBersaglio`
    pesa sui punti deboli (padronanza di Laplace). Interruttore `[data-opzione="adattiva"]`;
    quando ON il controllo `[data-opzione="numScelte"]` è nascosto. NB nei test: il round
    successivo si renderizza dopo ~1600ms (`dopo()`), quindi attendere prima di leggere
    le scelte. Test dedicato: `scratchpad/verify-adattiva.js`.
12. Anti-ripetizione: `scegliBersaglio` tiene in `storiaRecente[attivita]` gli ultimi
    `MEMORIA_RECENTI=3` id proposti (numeri/lettere/parole in Trova e Scrivi, e le
    parole in Completa via la chiave `'completa-parola'`) e li esclude dal pool prima
    di scegliere — stesso bersaglio non torna prima di 4 round, sia con difficoltà
    adattiva sia manuale. Se il pool residuo è vuoto il vincolo si rilassa. Verificato
    con `scratchpad/verify-fix3.js`: 14 round consecutivi, 0 violazioni.
13. Lettere: ogni voce di `DATA.lettere.items` ha `say` (nome tradizionale, es. "emme" —
    usato SOLO per `aria-label`, accessibilità) e `suono` (il suono fonetico, es. "mm" —
    usato in tutti i punti dove si INSEGNA la lettera: gioco Trova, dettaglio, dettato).
    Le consonanti prolungabili sono ripetute 2 volte (mm, nn, ff, ll, rr, ss, vv, zz;
    non 3 — la tripla ripetizione è stata provata e scartata, suonava male); le occlusive
    (b,c,d,g,p,q,t) restano una lettera sola (non prolungabili in alcun modo). Tutte le
    pronunce del *suono* (non del nome) usano `RATE_SUONO_LETTERA=0.42` (molto più lento
    della lettura normale) passato esplicitamente a `parla(testo, {rate:...})` nei 3 punti
    di chiamata (`vaiGioco`, `vaiDettaglio`, `vaiDettato`) — la lettura normale invece usa
    `dispositivo.velocita`. H resta "acca" (muta, nessun suono da insegnare). Verificare
    leggendo `DATA.lettere.items` via `page.evaluate`, controllando il flusso reale in
    `vaiDettaglio`/`vaiGioco`/`vaiDettato`, e spiando `rate`/`pitch` delle utterance create
    (`scratchpad/verify-fix3.js`, `scratchpad/verify-voce.js`).
14. Livello di Gino (sostituisce le vecchie "5 stelle"): un traguardo GLOBALE per
    bambino, non per attività — `profilo.progressoGlobale` cresce di 1 a OGNI risposta
    giusta in QUALSIASI gioco (mai azzerato). `SUCCESSI_PER_LIVELLO=10`; `livelloGlobale()`
    e `versoProssimoLivello()` derivano livello e percentuale. Barra `.barra-livello`
    (mini-Gino + `.livello-numero` + `.barra-progresso .riempimento` con `width` in %)
    al posto della vecchia fila di stelle, in cima ai 3 giochi. Ogni 10 giuste →
    `vaiLivelloSuperato(riparti, livello)`: stessa struttura `.festa`/`#btn-ancora`/
    `#btn-fine` di prima, ma `h2` ora è "Livello N!", i coriandoli sono generati da
    `coriandoliFesta()` (14 `.coriandolo-festa` indipendenti, non un unico blocco), e
    se questo livello sblocca un accessorio nuovo (`ACCESSORI_GINO`, 11 in totale, fino
    al livello 12) compare anche `.festa .sbloccato` (con animazione `scintillio`).
    `mascotte(pose, size, accessori, stagioni)` accetta un array di chiavi accessorio
    (le disegna addosso, accumulate per sempre — `accessoriSbloccati(livello)`) e una
    mappa chiave→stagione per gli accessori stagionali. Sistema INDIPENDENTE dalla
    difficoltà adattiva del punto 11. `registra()` ritorna `true` se la risposta ha
    fatto scattare un livello.

    Livelli 2-6 (bandana/occhiali/mantello/corona/bacchetta): accessorio FISSO, sempre
    uguale, come prima. Livelli 7-12 (cappello@7, borsa@8, scarpe@9, oggettozampa@10,
    particelle@11, coronaSuprema@12 — quest'ultima SOSTITUISCE la corona semplice
    invece di sommarsi): accessorio STAGIONALE — alla prima volta che si raggiunge
    quel livello, `fissaStagioneSeServe()` (dentro `registra()`) calcola
    `stagioneCorrente()` dalla data di sistema (dic-feb inverno, mar-mag primavera,
    giu-ago estate, set-nov autunno) e la salva per sempre in
    `profilo.accessoriStagione[chiave]`; da lì in poi quell'accessorio si disegna
    sempre con quella stagione, indipendentemente da che data sia oggi. Per testare
    le 4 varianti senza aspettare il cambio di stagione reale: impostare
    `progressoGlobale` al livello desiderato via `localStorage`, mockare `Date` (o
    scrivere direttamente `accessoriStagione` nel profilo) PRIMA della risposta che fa
    scattare il livello, poi verificare che cambiando la data di sistema DOPO lo
    sblocco l'accessorio non cambi più aspetto.
    Verificare con `scratchpad/verify.js` (10 round → livello 2 + sblocco bandana),
    `scratchpad/verify-livelli.js` (livelli alti fino al 12, tutti gli accessori
    insieme via `progressoGlobale` impostato direttamente in `localStorage` per non
    dover rigiocare decine di round — attenzione: dev'essere un multiplo di 10 MENO 1
    prima dell'ultima risposta giusta, es. 69 per arrivare a livello 8 con quella
    risposta) e `scratchpad/verify-stagioni.js` (fissaggio stagione per livello 7-12).
15. Inglese (`DATA.inglese`, stessa struttura di `DATA.parole`: categorie → items;
    per ora solo la categoria Famiglia, 7 parole: Mum/Dad/Grandma/Grandpa/
    Brother/Sister/Baby). `vaiCategorie(idModulo)`/`vaiCategoria(idModulo, cat)`
    sono generiche (usate sia da Parole sia da Inglese, leggono
    `DATA[idModulo].titolo/emoji/colore`). Tutta la pronuncia delle parole
    inglesi (dettaglio, gioco Trova, Ripeti) passa `{ lingua: 'en' }` a `parla()`,
    che imposta `u.lang='en-GB'` e usa `voceInglese` invece di `voceItaliana`
    (spiare `u.lang`/`u.text` per verificare — i complimenti restano sempre
    in italiano). Il gioco Trova per l'inglese si comporta come per le parole
    italiane (carta sbagliata non si disabilita, figura dopo 2 errori:
    `if (idModulo === 'parole' || idModulo === 'inglese')`).

    Riconoscimento vocale (`🎤 Ripeti la parola`, SOLO Inglese): richiede
    ENTRAMBE `dispositivo.riconoscimentoVocale === true` (interruttore in
    area genitori, spento di default, consenso esplicito perché l'audio va a
    un servizio cloud) E `riconoscimentoDisponibile()` (il browser espone
    `SpeechRecognition`/`webkitSpeechRecognition`) — altrimenti il pulsante
    non esiste nel DOM. In headless non c'è un motore vocale reale: mockare
    `window.SpeechRecognition` con `page.addInitScript` PRIMA di `page.goto`,
    con una classe finta che il test controlla (`start()` non fa nulla di
    reale, il test invoca a piacere `recognitionInstance.onresult({results:
    [[{transcript: '...'}]]})` o `.onerror({error: 'no-speech'})` seguito da
    `.onend()`). `pronunciaRiconosciuta(trascrizione, bersaglio)` accetta
    corrispondenza esatta, parola intera contenuta, o distanza di
    Levenshtein ≤1 (funzione `distanza()`) — tollerante a piccoli errori di
    trascrizione, MAI una penalità vera (si può sempre riprovare). Le
    callback controllano `generazione` (stesso meccanismo di `dopo()`) prima
    di toccare il DOM, e il pulsante 🏠 chiama `recognition.abort()` se si
    naviga via mentre si sta ascoltando. Gestiti anche `onnomatch` (alcuni
    browser lo emettono al posto di `result` quando non trovano nessuna
    corrispondenza sicura — senza gestirlo la parola veniva detta ma non
    succedeva visibilmente nulla, bug segnalato e corretto) e una rete di
    sicurezza (`setTimeout` di 7s): se il motore non emette PROPRIO NESSUN
    evento (capita su alcuni dispositivi/browser), l'interfaccia si sblocca
    comunque da sola invece di restare "in ascolto" per sempre senza
    feedback. Verificare con `scratchpad/verify-inglese.js`.
16. Sillabe (`DATA.sillabe.gruppi`: 5 gruppi per lettera — B/C/F/M/S —
    ciascuno con `sillabe` (5 stringhe) e `vocaboli` (mappa sillaba→POOL di
    2-3 parole possibili, oggetti `{id, resto, completa, emoji}` con
    `sillaba + resto === completa`, es. `vocaboli.ba = [banana, balena]`).
    `vaiSillabeGioco(gruppo)`, a ogni ingresso, pesca CASUALMENTE una parola
    dal pool di ciascuna sillaba (`gruppo.sillabe.map(s => casuale(gruppo.
    vocaboli[s]))`) e la arricchisce con `sillaba: s` — così lo stesso
    gruppo/lettera propone parole diverse ogni volta, non sempre le stesse
    (richiesto esplicitamente dall'utente). Nei test: non assumere quale
    parola sia stata pescata per una data sillaba, leggerlo dal DOM
    (`document.querySelector('.sillaba-riga[data-sillaba="ba"]').dataset.
    parola`) e recuperare l'oggetto da `DATA.sillabe.gruppi[...].vocaboli`.
    `vaiSillabeGruppi()` elenca i gruppi; `vaiSillabeGioco(gruppo)`
    mostra le 5 parole insieme (`.sillaba-riga` con `.sillaba-vuoto` +
    resto + emoji) e le 5 sillabe mescolate nel `.sillaba-vassoio`
    (`.sillaba-tile`). Trascinamento VERO con Pointer Events (non
    tocca-per-posizionare): `pointerdown` sulla tessera avvia il
    trascinamento (la tessera si sposta con `transform`, senza uscire dal layout, con classe
    `.in-trascinamento` e segue il puntatore), `pointerup` usa
    `document.elementFromPoint` (nascondendo temporaneamente la tessera
    con `visibility:hidden` per leggere cosa c'è sotto) per capire su
    quale `.sillaba-riga` è stata rilasciata — l'INTERA riga è zona di
    rilascio valida, non solo il piccolo riquadro vuoto. In Playwright si
    simula con `page.mouse.move` (sopra la tessera) → `page.mouse.down()`
    → alcuni `page.mouse.move` intermedi verso il centro della riga
    bersaglio → `page.mouse.up()` (i Pointer Event da mouse sono quelli
    che Playwright genera in modo affidabile in headless). Sillaba giusta
    → si aggancia nel buco (`.sillaba-vuoto.riempito`), la tessera esce dal
    DOM, `registra('sillabe-' + gruppo.id, parola.id, true)`, si sente la
    parola completa con lode, e se scatta un livello si passa da
    `vaiLivelloSuperato` prima di tornare al gioco (stesso smistamento
    degli altri giochi) — quando TUTTE le 5 parole sono complete si torna
    a `vaiSillabeGruppi()`. Sillaba sbagliata (anche rilasciata fuori da
    ogni riga) → `registra(..., false)`, la tessera torna al vassoio con
    l'animazione `.scossa` (stesso `@keyframes scuoti` di altri giochi) e
    un incoraggiamento vocale, MAI una vera penalità. Ogni ingresso nel
    gioco rigenera tutto da zero (nessuno stato a metà persistito — se un
    livello sale a metà gruppo, tornando indietro il gruppo riparte da
    capo). Verificare con `scratchpad/verify-sillabe.js`.
17. Diagnostica microfono (`🔬 Prova il microfono`, area genitori — pulsante
    `#btn-diagnostica-voce`, visibile solo se `riconoscimentoDisponibile()`):
    `vaiDiagnosticaVoce()` prova SEPARATAMENTE (1) `navigator.mediaDevices.
    getUserMedia({audio:true})` — mostra un errore specifico se il permesso
    è negato, altrimenti una barra di livello (`misuraLivelloMicrofono()`,
    ~1,8s via `AudioContext`/`AnalyserNode`) — e (2) un vero tentativo di
    `SpeechRecognition` (8s di timeout), riportando l'esito grezzo
    (`result`/`nomatch`/`error`/timeout) invece del messaggio semplificato
    del gioco vero. Rileva anche se l'app è "installata" sulla schermata
    Home (`navigator.standalone` su iOS, o `matchMedia('(display-mode:
    standalone)')`) e lo segnala esplicitamente: su iPhone è la causa più
    comune di riconoscimento che non risponde MAI (nessun evento, sempre
    timeout) — Safari spesso non fa funzionare `SpeechRecognition` nelle
    PWA installate, mentre funziona (o almeno risponde con un errore
    chiaro) se il sito è aperto normalmente in Safari. Nei test: mockare
    `navigator.mediaDevices.getUserMedia`, `window.AudioContext` (un
    oggetto finto con `createMediaStreamSource`/`createAnalyser`/`close`
    basta) e `window.SpeechRecognition`/`webkitSpeechRecognition`, ed
    eventualmente `Object.defineProperty(window.navigator, 'standalone',
    {value:true})` per simulare l'installazione. Verificare con
    `scratchpad/verify-diagnostica-voce.js`.
18. Matematica (`vai-matematica` in home → `vaiMatematica()`, menu con
    "🔷 Forme e Figure" e "➕ Problemi"). Prima e unica attività dell'app
    con una vera **tastiera numerica** (`tastieraNumericaHtml()`/
    `collegaTastieraNumerica(onConferma)`, componente condiviso da
    entrambi i giochi): cifre `.tasto-num[data-tasto="0".."9"]`, `⌫`
    (`data-tasto="cancella"`), `✓` (`data-tasto="conferma"`), display
    `#tastiera-display`. Nei test: cliccare le cifre una a una poi
    `conferma` — niente tastiera fisica da simulare.
    - **Forme e Figure** (`DATA.forme`): ogni figura (`figure[].forme`,
      renderizzata da `renderaForma()` come SVG inline — nessuna immagine
      esterna) è fatta solo con le 4 combinazioni tipo+colore della
      `legenda`. I conteggi corretti si CALCOLANO a runtime raggruppando
      `figura.forme` per tipo+colore — mai scritti a mano, quindi non
      possono disallinearsi dal disegno. Per verificare in modo
      deterministico quale sia la risposta attesa (la figura e la domanda
      sono scelte a caso a ogni ingresso, via `scegliBersaglio`), NON
      indovinare: leggere dal DOM il `viewBox` di `.figura-svg` per capire
      quale figura è stata scelta, il testo di `.forme-domanda` per capire
      quale combinazione tipo+colore si sta chiedendo, e ricalcolare il
      conteggio da `DATA.forme.figure[...].forme` — vedi
      `scratchpad/verify-matematica.js`. Risposta sbagliata → nessuna
      penalità, la tastiera si svuota con la classe `.scossa` (stesso
      `@keyframes scuoti`) e si riprova sulla STESSA domanda (lo schermo
      non si ridisegna); risposta giusta → si passa alla domanda
      successiva della stessa figura o, se erano finite, a una nuova
      figura, con lo stesso smistamento verso `vaiLivelloSuperato` degli
      altri giochi.
    - **Problemi** (`DATA.problemi.elenco`): ogni problema ha `op` (`'+'`
      o `'-'`), `a`, `b`, `testo` (con placeholder `{a}`/`{b}`) ed
      `emojiA`/`emojiB`. Il risultato atteso si CALCOLA (`a+b` o `a-b`),
      mai scritto a mano — verificare leggendo `.problema-testo` dal DOM,
      trovando il problema corrispondente in `DATA.problemi.elenco` e
      ricalcolando il risultato, poi digitarlo sulla tastiera.
    - **La Linea dei Numeri** (`DATA.lineaNumeri.elenco`, terza voce del
      menu Matematica, `vaiLineaNumeri()`): ispirata alla linea del 10/20
      del metodo analogico di Camillo Bortolato — NON tastiera numerica,
      si tocca ogni tasto `.tasto-linea[data-numero]` UNO ALLA VOLTA,
      avanti per `+` o indietro per `-`, partendo dal tasto `a` (già
      `.corrente` all'ingresso). `maxServito = Math.max(a, risultato)`:
      se `<= 10` si mostrano 10 tasti (linea del 10), altrimenti 20
      (linea del 20) con `.decina-1` (1-10) e `.decina-2` (11-20) di
      colore diverso, raggruppati in blocchi da 5 (`.linea-gruppo`) come
      i gruppi di dita dello strumento originale. Tap corretto → il tasto
      lasciato diventa `.visitato` (scia del percorso), il nuovo diventa
      `.corrente`; al passo numero `b` si raggiunge il traguardo (stesso
      smistamento verso `vaiLivelloSuperato` degli altri giochi). Tap
      sbagliato → SOLO quel tasto si scuote (`.scossa`), il percorso non
      avanza, nessuna penalità, si può ritoccare il tasto giusto subito.
      ATTENZIONE nei test Playwright: `.tasto-linea.corrente` ha
      `animation: pulsa` continua, quindi Playwright lo considera "mai
      stabile" e un click su di esso va in timeout — non cliccarlo mai
      direttamente nei test (scegliere un tasto "sbagliato" diverso dal
      corrente per testare un tap sbagliato). La domanda è scelta a caso
      a ogni ingresso: leggere dal DOM il testo "Parti da {a}. {Aggiungi/
      Togli} {b}." per sapere quale problema è stato estratto, non
      indovinare. Verificare con `scratchpad/verify-linea-numeri.js`.
19. Scienze (`DATA.scienze`, `vaiScienze()`): `#vai-indovinelli` →
    `vaiIndovinelloCibo()` (trascinare `.scienze-tile[data-cibo]` su
    `#scienze-animale`; la risposta è in `DATA.scienze.indovinelli`, da
    ritrovare col testo di `.problema-testo`) e `[data-tema=dieta|nascita|
    scheletro]` → `vaiDividiAnimali(tema)` (trascinare `#animale-tile` sul
    `[data-gruppo-animali]` giusto, 6 animali per giro, poi si torna al
    menu Scienze). Rilascio fuori da ogni zona = nessun errore; solo tocco =
    lettura vocale; due errori = classe `.aiuto` sulla risposta giusta. Se
    si sale di livello a metà giro, si riprende dall'animale successivo.
    `rendiTrascinabile()` è condivisa con Sillabe: toccandola, riprovare
    entrambe. Gli animali vanno nei gruppi solo se il caso è netto (es. lo
    squalo non compare in "Come nascono").

## Attenzioni

- I timer dei giochi usano `dopo()` (legato alla generazione di schermata):
  navigare altrove annulla avanzamenti e ripetizioni vocali pendenti.
  Nei test comunque meglio attendere ~2 s dopo una risposta giusta prima di navigare.

- Il pulsante 🏠 porta SEMPRE alla home, non alla schermata precedente.
- Dopo aver modificato i file statici, alzare `VERSIONE` in `sw.js` o la cache servirà i vecchi file.
