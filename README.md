# Impara con Me 🌈

App mobile per imparare **numeri**, **lettere** e **prime parole**, progettata
per bambini con deficit cognitivo.

È una **PWA** (Progressive Web App): si apre dal browser, si installa sulla
schermata home del telefono o del tablet come una vera app e funziona anche
**senza connessione**. Non richiede installazioni da store e non raccoglie
dati. Il microfono (solo in Inglese) è spento di default: con «Riascolta» la
voce resta sul telefono, solo con «Riconosci» viene inviata a Google o Apple.

## Cosa contiene

La home è divisa per **materia**, un solo livello di menu in più rispetto a prima (il pulsante 🏠 riporta sempre dritto alla home principale, mai al menu della materia — comportamento identico ovunque nell'app):

- **🧮 Matematica**
  - **🔢 Numeri** — da 1 a 10, con il numero grande, gli oggetti da contare e la voce che li pronuncia.
  - **🔷 Forme e Figure** — un disegno fatto di forme geometriche colorate (cerchio giallo, triangolo blu, rettangolo verde, quadrato rosso), si conta quante ce ne sono di un certo tipo+colore e si scrive il numero con una vera **tastiera numerica** (0-9, ⌫, ✓) — l'unica attività dell'app che la usa, invece della scelta a tocco, per scrivere davvero il numero come su un foglio.
  - **➕ Problemi** — brevi problemi di addizione e sottrazione con oggetti illustrati a icone (es. "3 automobili e 4 motociclette: quanti veicoli in tutto?"), si scrive il risultato con la tastiera numerica.
  - **➖ La Linea dei Numeri** — ispirata alla "linea del 10/20" del metodo analogico di Camillo Bortolato: una fila di tasti numerati, raggruppati in blocchi da 5 (come le dita delle mani) e colorati diversamente per la prima e la seconda decina. Si "cammina" lungo la linea toccando i tasti **uno alla volta** nella direzione giusta (avanti per addizione, indietro per sottrazione), partendo da un numero evidenziato — il modo in cui il metodo Bortolato insegna il calcolo mentale senza contare con le dita, riconoscendo le quantità a colpo d'occhio. Per i calcoli entro il 10 si usa la linea del 10, per quelli che superano il 10 la linea del 20 si attiva da sola.
  - **✍️ Scrivi i Numeri (dettato)** — la voce detta un numero e il bambino lo scrive col dito sulla lavagna. Se non riesce, aiuti progressivi: compare la traccia grigia da ricalcare (poi più scura) e il controllo diventa via via più generoso. Non conta dove e quanto grande si scrive: conta la forma.
- **📚 Italiano**
  - **🔤 Lettere** — l'alfabeto italiano (21 lettere), ognuna con una parola e un'immagine ("A come Ape 🐝"). Nei momenti di insegnamento si sente il **suono** della lettera ("mm", non "emme"), come si insegna oggi a scuola — più naturale da collegare alla lettura, pronunciato molto lentamente per essere ben percepibile. Contiene anche il gioco "🧩 Completa la parola": una parola con una lettera nascosta, si ascolta la parola e si sceglie la lettera mancante.
  - **🧩 Sillabe** — esercizio di lettura sillabica ispirato ai fogli usati a scuola: 5 gruppi di lettere per ora (B, C, F, M, S), ciascuno con le sue 5 sillabe (BA/BE/BI/BO/BU...) da **trascinare** con il dito sullo spazio vuoto della parola giusta, scelta guardando il disegno (es. BA + NANA = banana 🍌). Ogni sillaba ha più parole possibili (es. BA → banana o balena): a ogni ingresso nel gioco se ne pesca una a caso, così lo stesso gruppo non propone sempre le stesse parole. Trascinamento vero, nessuna penalità sul tentativo sbagliato: la sillaba torna semplicemente al suo posto e si può riprovare.
  - **🗣️ Parole** — prime parole divise in categorie semplici: Famiglia, Animali, Cibo, Oggetti.
  - **✍️ Scrivi le Lettere (dettato)** — come sopra, ma per le lettere: la voce pronuncia il suono e il bambino lo scrive col dito.
- **🇬🇧 Inglese** — prime parole semplici in inglese, per ora la categoria Famiglia (Mum, Dad, Grandma, Grandpa, Brother, Sister, Baby), pronunciate con voce e accento inglese. Se il genitore accende il microfono (area genitori) compare anche "🎤 Ripeti la parola", in due modi:
  - **🎙️ Riascolta** — il bambino ripete la parola e riascolta la propria voce. Funziona su ogni telefono con un microfono, anche su iPhone con l'app sulla schermata Home e senza connessione; la registrazione resta in memoria e sparisce cambiando schermata.
  - **🎤 Riconosci** — il telefono controlla la parola, in modo tollerante. Usa un servizio di Google o Apple. Non è proposto su iPhone con l'app sulla schermata Home, dove Safari non risponde; se altrove si guasta, l'app passa da sola a «Riascolta».
- **🏡 Autonomia** — le cose di ogni giorno (in cima al menu c'è la data di oggi, che si può ascoltare):
  - **🕐 L'orologio** — si trova l'orologio che segna l'ora detta dalla voce. Prima solo ore intere, poi le mezze, poi i quarti.
  - **📅 I giorni** — che giorno viene dopo, prima, domani, ieri. Dopo un errore compare tutta la settimana.
  - **💶 I soldi** — si paga il prezzo esatto toccando monete (poi anche banconote); un soldo di troppo si toglie toccandolo.
  - **🪥 Prima e dopo** — si toccano nell'ordine giusto le azioni di ogni giorno (lavarsi le mani, fare la spesa...), tre o quattro passi.
- **🔬 Scienze** — gli animali, con indovinelli da risolvere **trascinando**:
  - **🍽️ Dai da mangiare** — un animale si presenta ("Faccio muu e ti do il latte. Cosa mangio?") e si porta il cibo giusto nel suo piatto.
  - **🥩 Cosa mangiano** — si divide ogni animale tra erbivori, carnivori e onnivori.
  - **🥚 Come nascono** — vivipari e ovipari.
  - **🦴 Vertebrati e Invertebrati** — chi ha la spina dorsale e chi no.

  Un animale alla volta, sei per giro. Toccando una tessera o un gruppo la voce lo legge; dopo due errori la risposta giusta si illumina e viene spiegata.

Nessuna penalità sulla risposta sbagliata in nessuna attività: la scelta/tastiera/tasto si scuote un momento e si riprova subito.

- **☀️ Percorso di oggi** — il pulsante grande in home: sei esercizi brevi di materie diverse, con un tabellone che mostra cosa è fatto e cosa manca, e una fine chiara. Sceglie più spesso ciò che riesce meno, ma comincia e finisce con qualcosa di più facile. Se si esce a metà si riprende nella stessa giornata. Il genitore sceglie le materie.
- **🎮 Gioco "Ascolta e trova" — in Numeri, Lettere, Sillabe/Parole/Inglese, con il pulsante sempre in cima: la voce chiede un elemento e il bambino lo tocca tra 2 (o 3) scelte grandi (per le lettere la voce pronuncia il suono). Nelle Parole le scelte mostrano prima solo la parola scritta: le figure compaiono come aiuto al terzo tentativo. Nessun tempo limite, nessuna penalità. Lo stesso numero/lettera/parola non si ripete mai per 2-3 round di fila, e dopo un complimento c'è una pausa naturale (si aspetta che la voce finisca di parlare) prima della domanda successiva.
- **🦊 Gino, la mascotte, sale di livello** — un traguardo globale per bambino: ogni 10 risposte giuste in QUALSIASI gioco Gino sale di livello (fino a 12), balla con un salto d'entrata ed esce festante con coriandoli sparsi (e un "ta-da" musicale). Nei primi 6 livelli sblocca accessori fissi che restano suoi per sempre — bandana, occhiali da sole, mantello da supereroe, corona, bacchetta magica. Dal livello 7 al 12 sblocca accessori **a tema stagionale** (cappellino, borsa, scarpe, un oggetto speciale, decorazioni fluttuanti e infine una corona suprema): ognuno assume l'aspetto della stagione reale in cui viene sbloccato la prima volta e resta così per sempre — un po' come i personaggi di Duolingo. Una barra di progresso con la miniatura di Gino (già vestito) mostra quanto manca al prossimo livello, al posto delle vecchie stelle.
- **👦👧 Più bambini** — ogni bambino ha il suo profilo (nome, genere, difficoltà) e i **suoi** progressi. Dall'area genitori si sceglie chi gioca, si aggiunge un nuovo bambino o si modifica/elimina un profilo. I profili restano salvati sul dispositivo.
- **👋 Nome e genere** — inseriti al primo avvio; i complimenti sono personalizzati e corretti al maschile/femminile ("Brava Sofia!", "Bravissimo Marco!").
- **📊 Progressi per bambino** — l'app registra risposte giuste e sbagliate per ogni attività, separatamente per ciascun bambino; i genitori li vedono nell'area riservata (con azzeramento — il livello di Gino e i suoi accessori restano invece per sempre, sono un traguardo, non una statistica).
- **📈 Difficoltà adattiva** — attiva di default (spegnibile dal genitore): ogni attività ha un livello 1→3 che sale dove il bambino è costantemente bravo e riscende se fatica. Ai livelli alti aumentano le scelte (2→3) e compaiono distrattori insidiosi (6 vs 9, b vs d). La scelta di cosa proporre è bilanciata: allena più spesso i punti deboli. (È un sistema diverso e indipendente dal livello di Gino: quello misura *quanto* è impegnativo il gioco, questo *quanto* il bambino ha giocato in totale.)

## Progettata per bambini con deficit cognitivo

- **Un solo compito per schermata**, navigazione sempre identica (🏠 in alto a sinistra).
- **Pulsanti molto grandi** e ben distanziati, alto contrasto, poche distrazioni.
- **Audio prima di tutto**: ogni elemento viene pronunciato con voce italiana lenta e chiara (sintesi vocale del dispositivo), con una pausa naturale tra un complimento e la domanda successiva — mai una parola sopra l'altra.
- **Solo rinforzo positivo**: la risposta sbagliata si spegne con dolcezza e si riprova subito; niente timer, punteggi negativi o suoni bruschi.
- **Animazioni delicate**, rispettano `prefers-reduced-motion`.
- **Area genitori** protetta (si apre tenendo premuto ⚙️ per 2 secondi) per adattare l'app al bambino:
  - scelta del bambino attivo, aggiunta/modifica/eliminazione dei profili
  - difficoltà adattiva on/off; in manuale, numero di scelte nel gioco (per bambino)
  - scrittura MAIUSCOLO/minuscolo (per bambino)
  - velocità della voce, voce e suoni di festa (per il dispositivo)
  - microfono per l'Inglese: spento, Riascolta o Riconosci (per il dispositivo, con nota sulla privacy)
  - "🔬 Prova voce e microfono": tre prove separate e un riassunto da copiare per chi deve capire un problema
  - materie da cui prendere il percorso di oggi (per bambino)
  - 💾 copia di sicurezza: i progressi di tutti i bambini in un file da conservare o portare su un altro telefono; il ripristino (anche al primo avvio) non sostituisce mai un bambino che qui è già più avanti
  - progressi per bambino con livello per attività, percorsi completati e azzeramento

## Come provarla

Serve solo un server statico, ad esempio:

```bash
npx serve .        # oppure: python3 -m http.server 8000
```

poi apri `http://localhost:8000` dal browser (meglio se da telefono/tablet sulla stessa rete).

## Come installarla sul telefono

1. Pubblica il repository con **GitHub Pages** (Settings → Pages → branch `main`, cartella `/`), oppure su qualsiasi hosting statico.
2. Apri l'indirizzo con Chrome (Android) o Safari (iPhone/iPad).
3. Scegli **"Aggiungi a schermata Home"** / **"Installa app"**.
4. L'app si apre a schermo intero e funziona anche offline.

> La voce usa la sintesi vocale del dispositivo (`SpeechSynthesis`): su Android
> verifica che sia installata la voce italiana di Google; su iOS è già inclusa.
> Se non si sente nulla: area genitori → «Prova voce e microfono».

Gli aggiornamenti si scaricano da soli e si attivano tornando alla home.

## Struttura del codice

```
index.html            pagina unica dell'app
css/style.css         stile (variabili, pulsanti grandi, animazioni delicate)
js/data.js            contenuti: numeri, lettere, parole, frasi di rinforzo
js/voce.js            voce, registrazione e riconoscimento vocale
js/copia.js           copia di sicurezza: crea, controlla e unisce i dati
js/app.js             navigazione, giochi, percorso, area genitori
manifest.webmanifest  installazione come app
sw.js                 funzionamento offline (cache)
icons/                icona dell'app (SVG + PNG)
test/                 prove automatiche (Playwright), eseguite prima di ogni pubblicazione
```

Nessuna dipendenza, nessun passaggio di build: HTML, CSS e JavaScript puri.
