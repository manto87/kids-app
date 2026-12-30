/* ============================================================
   Impara con Me — logica dell'app.
   Navigazione a schermate semplici: una sola azione per volta,
   pulsante "casa" sempre nella stessa posizione.
   ============================================================ */

(function () {
  'use strict';

  const app = document.getElementById('app');

  /* ---------- profili dei bambini e impostazioni del dispositivo ----------
     Ogni bambino ha il suo profilo (nome, genere, difficoltà) con le SUE
     statistiche. Sul dispositivo restano le impostazioni comuni (voce).
     I profili sono ricordati e si può passare da un bambino all'altro o
     crearne di nuovi dall'area genitori. */

  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const profiloNuovo = (nome, genere) => ({
    id: uid(),
    nome: nome || '',
    genere: genere || null,
    numScelte: 2,        // scelte nel gioco (usato solo se adattiva è spenta)
    maiuscole: true,     // lettere/parole in MAIUSCOLO
    adattiva: true,      // difficoltà che sale/scende da sola
    livelli: {},         // livello (1..3) per attività, usato dalla difficoltà adattiva
    recenti: {},         // finestra recente di esiti (1/0) per attività
    statistiche: {},     // giusti/sbagliati per attività e per elemento
    progressoGlobale: 0, // risposte giuste totali, in QUALSIASI attività: fa
                          // salire di livello Gino (mai azzerato, è un traguardo)
    accessoriStagione: {}, // chiave accessorio → stagione fissata al momento
                            // dello sblocco (solo per gli accessori stagionali)
    percorso: null,      // percorso di oggi: { data, tappe, indice, giri }
    percorsiFatti: [],   // giorni (AAAA-MM-GG) con il percorso completato
  });

  // aggiunge i campi mancanti a profili vecchi (migrazione morbida)
  const completaProfilo = (p) => ({
    numScelte: 2, maiuscole: true, adattiva: true,
    livelli: {}, recenti: {}, statistiche: {}, progressoGlobale: 0,
    accessoriStagione: {}, percorso: null, percorsiFatti: [], ...p,
  });

  // profilo di scorta, usato solo prima che ne esista uno vero (onboarding)
  const PROFILO_SCORTA = profiloNuovo('', null);

  let profili = [];
  let attivoId = null;

  /* Impostazioni del dispositivo (valgono per tutti i bambini). */
  const DISPOSITIVO_DEFAULT = { velocita: 0.62, audio: true, suoni: true, microfono: 'spento' };
  // microfono: 'spento' | 'riascolta' (resta sul telefono) | 'riconosci' (servizio esterno)
  let dispositivo = { ...DISPOSITIVO_DEFAULT };

  function salvaDispositivo() {
    try { localStorage.setItem('dispositivo', JSON.stringify(dispositivo)); } catch {}
  }

  function salvaProfili() {
    try { localStorage.setItem('profili', JSON.stringify({ profili, attivo: attivoId })); } catch {}
  }

  function profiloAttivo() {
    return profili.find(p => p.id === attivoId) || null;
  }

  // scorciatoia sempre valida (mai null) per leggere il profilo corrente
  const P = () => profiloAttivo() || PROFILO_SCORTA;

  /* Carica i dati; se trova il vecchio formato a profilo singolo lo migra
     in un profilo, senza perdere né le impostazioni né le statistiche. */
  function caricaDati() {
    let vecchie = {};
    try { vecchie = JSON.parse(localStorage.getItem('impostazioni') || '{}'); } catch {}

    // impostazioni del dispositivo (nuovo formato o migrazione dal vecchio)
    try {
      const disp = JSON.parse(localStorage.getItem('dispositivo') || 'null');
      if (disp) {
        dispositivo = { ...DISPOSITIVO_DEFAULT, ...disp };
        // il vecchio interruttore acceso/spento del riconoscimento vocale
        if (!disp.microfono && disp.riconoscimentoVocale) dispositivo.microfono = 'riconosci';
        delete dispositivo.riconoscimentoVocale;
      }
      else {
        if (vecchie.velocita != null) dispositivo.velocita = vecchie.velocita;
        if (vecchie.audio != null) dispositivo.audio = vecchie.audio;
        if (vecchie.suoni != null) dispositivo.suoni = vecchie.suoni;
      }
    } catch {}

    // profili (nuovo formato)
    try {
      const raw = JSON.parse(localStorage.getItem('profili') || 'null');
      if (raw && Array.isArray(raw.profili) && raw.profili.length) {
        profili = raw.profili.map(completaProfilo);
        attivoId = raw.attivo && profili.some(p => p.id === raw.attivo) ? raw.attivo : profili[0].id;
        return;
      }
    } catch {}

    // migrazione dal vecchio profilo singolo
    if (vecchie.onboardingFatto && vecchie.genere) {
      let stat = {};
      try { stat = JSON.parse(localStorage.getItem('statistiche') || '{}'); } catch {}
      const p = profiloNuovo(vecchie.nome, vecchie.genere);
      if (vecchie.numScelte) p.numScelte = vecchie.numScelte;
      if (vecchie.maiuscole != null) p.maiuscole = vecchie.maiuscole;
      p.statistiche = stat || {};
      profili = [p];
      attivoId = p.id;
      salvaProfili();
      salvaDispositivo();
    }
  }

  caricaDati();

  /* ---------- statistiche (giusti/sbagliati), per bambino ----------
     Registrate nel profilo attivo, sia per attività sia per singolo
     elemento: base per i progressi e per la futura difficoltà adattiva. */

  // ritorna true se questa risposta ha fatto salire Gino di livello
  function registra(attivita, itemId, giusto) {
    const prof = profiloAttivo();
    if (!prof) return false;
    const s = prof.statistiche;
    if (!s[attivita]) s[attivita] = { giusti: 0, sbagliati: 0, items: {} };
    const a = s[attivita];
    if (giusto) a.giusti++; else a.sbagliati++;
    if (itemId != null) {
      if (!a.items[itemId]) a.items[itemId] = { giusti: 0, sbagliati: 0 };
      if (giusto) a.items[itemId].giusti++; else a.items[itemId].sbagliati++;
    }
    if (prof.adattiva) aggiornaLivello(prof, attivita, giusto);

    let salitoDiLivello = false;
    if (giusto) {
      prof.progressoGlobale = (prof.progressoGlobale || 0) + 1;
      salitoDiLivello = prof.progressoGlobale % SUCCESSI_PER_LIVELLO === 0;
      if (salitoDiLivello) fissaStagioneSeServe(prof, livelloGlobale(prof));
    }
    salvaProfili();
    return salitoDiLivello;
  }

  /* ---------- Gino sale di livello (sostituisce le vecchie "stelle") ----------
     Un traguardo GLOBALE, unico per bambino: cresce con ogni risposta giusta
     in QUALSIASI gioco, non si azzera mai lasciando l'app. Ogni tot livelli
     Gino sblocca un accessorio nuovo, che resta suo per sempre. Dal livello 7
     i nuovi accessori sono "stagionali": quando si sbloccano per la prima
     volta assumono l'aspetto della stagione reale in corso in quel momento
     (calcolata dalla data) e restano fissati così per sempre. */
  const SUCCESSI_PER_LIVELLO = 10;
  const ACCESSORI_GINO = [
    { daLivello: 2,  chiave: 'bandana',      etichetta: 'Bandana' },
    { daLivello: 3,  chiave: 'occhiali',     etichetta: 'Occhiali da sole' },
    { daLivello: 4,  chiave: 'mantello',     etichetta: 'Mantello da supereroe' },
    { daLivello: 5,  chiave: 'corona',       etichetta: 'Corona' },
    { daLivello: 6,  chiave: 'bacchetta',    etichetta: 'Bacchetta magica' },
    { daLivello: 7,  chiave: 'cappello',     etichetta: 'Cappellino',        stagionale: true },
    { daLivello: 8,  chiave: 'borsa',        etichetta: 'Borsa a tracolla',  stagionale: true },
    { daLivello: 9,  chiave: 'scarpe',       etichetta: 'Scarpe',            stagionale: true },
    { daLivello: 10, chiave: 'oggettozampa', etichetta: 'Oggetto speciale',  stagionale: true },
    { daLivello: 11, chiave: 'particelle',   etichetta: 'Decorazioni',       stagionale: true },
    { daLivello: 12, chiave: 'coronaSuprema', etichetta: 'Corona suprema',   stagionale: true },
  ];

  // stagione meteorologica corrente (dic-feb inverno, mar-mag primavera, ...)
  function stagioneCorrente(data = new Date()) {
    const m = data.getMonth() + 1;
    if (m === 12 || m <= 2) return 'inverno';
    if (m <= 5) return 'primavera';
    if (m <= 8) return 'estate';
    return 'autunno';
  }

  // se il livello appena raggiunto sblocca un accessorio stagionale mai
  // sbloccato prima, fissa per sempre la stagione con cui verrà disegnato
  function fissaStagioneSeServe(prof, livello) {
    const accessorio = accessorioAlLivello(livello);
    if (!accessorio || !accessorio.stagionale) return;
    if (!prof.accessoriStagione) prof.accessoriStagione = {};
    if (!prof.accessoriStagione[accessorio.chiave]) {
      prof.accessoriStagione[accessorio.chiave] = stagioneCorrente();
    }
  }

  function livelloGlobale(prof) {
    return Math.floor((prof.progressoGlobale || 0) / SUCCESSI_PER_LIVELLO) + 1;
  }
  function versoProssimoLivello(prof) {
    return (prof.progressoGlobale || 0) % SUCCESSI_PER_LIVELLO;
  }
  function accessoriSbloccati(livello) {
    return ACCESSORI_GINO.filter(a => livello >= a.daLivello).map(a => a.chiave);
  }
  // l'accessorio (se c'è) appena sbloccato raggiungendo esattamente questo livello
  function accessorioAlLivello(livello) {
    return ACCESSORI_GINO.find(a => a.daLivello === livello) || null;
  }

  /* Barra di progresso mostrata in cima ai 3 giochi, al posto delle vecchie
     stelle: livello attuale del bambino + quanto manca al prossimo. */
  function barraLivello() {
    const prof = P();
    const livello = livelloGlobale(prof);
    const verso = versoProssimoLivello(prof);
    const percento = Math.round((verso / SUCCESSI_PER_LIVELLO) * 100);
    return `
      <div class="barra-livello" aria-label="Livello ${livello}, ${verso} su ${SUCCESSI_PER_LIVELLO} verso il prossimo livello">
        <div class="mini-gino">${mascotte('normale', 52, accessoriSbloccati(livello), prof.accessoriStagione)}</div>
        <div class="livello-info">
          <div class="livello-numero">Livello ${livello}${inPercorso ? `<span class="pallini">${pallini(prof.percorso)}</span>` : ''}</div>
          <div class="barra-progresso"><div class="riempimento" style="width:${percento}%"></div></div>
        </div>
      </div>`;
  }

  /* ---------- difficoltà adattiva ----------
     Un livello (1..3) per attività, per bambino. Sale dove il bambino è
     costantemente bravo (graduale, con isteresi), scende se fatica. La
     selezione è "bilanciata": propone più spesso gli elementi deboli e, ai
     livelli alti, aggiunge distrattori insidiosi. Tutte le manopole qui: */
  const ADATTIVA = {
    FINESTRA: 12,        // quante risposte recenti si guardano
    MIN_PROMO: 8,        // campioni minimi prima di poter salire
    MIN_DEMO: 6,         // campioni minimi prima di poter scendere
    SOGLIA_PROMO: 0.85,  // accuratezza recente per salire
    SOGLIA_DEMO: 0.50,   // accuratezza recente per scendere
    LIVELLO_MAX: 3,
    SCELTE: { 1: 2, 2: 3, 3: 3 },  // scelte nel gioco per livello
    SIMILI_DA: 3,        // dal livello 3 i distrattori diventano insidiosi
  };

  function livelloAttivita(attivita) {
    const l = P().livelli[attivita];
    return l && l >= 1 ? Math.min(l, ADATTIVA.LIVELLO_MAX) : 1;
  }

  // scelte effettive: automatiche se adattiva, altrimenti quelle del genitore
  function numScelteEffettive(attivita) {
    return P().adattiva ? ADATTIVA.SCELTE[livelloAttivita(attivita)] : P().numScelte;
  }

  function distrattoriSimili(attivita) {
    return P().adattiva && livelloAttivita(attivita) >= ADATTIVA.SIMILI_DA;
  }

  // aggiorna la finestra recente e, se serve, promuove/retrocede il livello
  function aggiornaLivello(prof, attivita, giusto) {
    const r = prof.recenti[attivita] || (prof.recenti[attivita] = []);
    r.push(giusto ? 1 : 0);
    while (r.length > ADATTIVA.FINESTRA) r.shift();
    const somma = r.reduce((s, x) => s + x, 0);
    const acc = r.length ? somma / r.length : 0;
    const liv = prof.livelli[attivita] || 1;
    if (r.length >= ADATTIVA.MIN_PROMO && acc >= ADATTIVA.SOGLIA_PROMO && liv < ADATTIVA.LIVELLO_MAX) {
      prof.livelli[attivita] = liv + 1;
      prof.recenti[attivita] = [];   // si riparte per guadagnare il livello dopo
    } else if (r.length >= ADATTIVA.MIN_DEMO && acc <= ADATTIVA.SOGLIA_DEMO && liv > 1) {
      prof.livelli[attivita] = liv - 1;
      prof.recenti[attivita] = [];
    }
  }

  // padronanza di un elemento: 0.5 senza dati, → 1 se sempre giusto (Laplace)
  function padronanza(attivita, itemId) {
    const it = ((P().statistiche[attivita] || {}).items || {})[itemId];
    const g = it ? it.giusti : 0;
    const s = it ? it.sbagliati : 0;
    return (g + 1) / (g + s + 2);
  }

  /* Memoria degli ultimi bersagli proposti, per attività: evita che lo
     stesso numero/lettera/parola torni 2-3 volte di fila. Funziona sia
     con la difficoltà adattiva sia con quella manuale. */
  const MEMORIA_RECENTI = 3;
  let storiaRecente = {};

  function segnaRecente(attivita, id) {
    const r = storiaRecente[attivita] || (storiaRecente[attivita] = []);
    r.push(id);
    while (r.length > MEMORIA_RECENTI) r.shift();
  }

  // scelta pesata sui punti deboli se adattiva, altrimenti casuale;
  // in entrambi i casi evita gli ultimi bersagli già proposti (se il
  // pool è troppo piccolo il vincolo si rilassa pur di avere una scelta)
  function scegliBersaglio(pool, attivita) {
    const evitare = storiaRecente[attivita] || [];
    let candidati = pool.filter(x => !evitare.includes(x.id));
    if (!candidati.length) candidati = pool;

    let scelto;
    if (P().adattiva) {
      const pesi = candidati.map(x => 1 - padronanza(attivita, x.id) + 0.15);
      const totale = pesi.reduce((s, w) => s + w, 0);
      let soglia = Math.random() * totale;
      scelto = candidati[candidati.length - 1];
      for (let i = 0; i < candidati.length; i++) {
        soglia -= pesi[i];
        if (soglia <= 0) { scelto = candidati[i]; break; }
      }
    } else {
      scelto = casuale(candidati);
    }
    segnaRecente(attivita, scelto.id);
    return scelto;
  }

  /* Distrattori (item con id) per il gioco Trova: ai livelli alti si
     preferiscono quelli simili al bersaglio, poi si completa a caso. */
  function scegliDistrattori(bersaglio, pool, n, { simili, similiDi, glifoDi }) {
    const altri = pool.filter(x => x.id !== bersaglio.id);
    const scelti = [];
    const prendiDa = (lista) => {
      const disponibili = lista.filter(x => !scelti.some(s => s.id === x.id));
      while (scelti.length < n && disponibili.length) {
        const i = Math.floor(Math.random() * disponibili.length);
        scelti.push(disponibili.splice(i, 1)[0]);
      }
    };
    if (simili) {
      const set = similiDi(bersaglio) || [];
      prendiDa(altri.filter(x => set.includes(glifoDi(x))));
    }
    prendiDa(altri);   // riempi a caso se i simili non bastano
    return scelti;
  }

  /* ---------- voce: il motore è in voce.js ---------- */

  Voce.configura({ attiva: () => dispositivo.audio, velocita: () => dispositivo.velocita });
  const parla = Voce.parla;

  // il suono di una lettera isolata ("mm", "p"...) va quasi scandito per
  // essere percepibile: molto più lento della lettura normale
  const RATE_SUONO_LETTERA = 0.42;

  const PAUSA_DOPO_LODE = 700;  // ms di silenzio dopo il complimento, prima della domanda dopo

  /* Come parla(), ma aspetta la fine vera del complimento più un momento
     di silenzio prima di richiamare fn — così la domanda successiva non
     parte sopra al complimento. fn vale solo per la schermata in cui il
     complimento è INIZIATO: se intanto si è premuto 🏠, non succede nulla. */
  function parlaEPoi(testo, opzioni, fn) {
    const prosegui = sePresente(fn);
    parla(testo, { ...opzioni, alFine: () => setTimeout(prosegui, PAUSA_DOPO_LODE) });
  }

  /* Dice una frase e, se nel frattempo il bambino non ha fatto altro,
     ne aggancia un'altra (es. incoraggiamento → di nuovo la domanda). */
  function parlaEAggiungi(testo, seguito) {
    const prosegui = sePresente(seguito);
    parla(testo, { alFine: (interrotta) => { if (!interrotta) prosegui(); } });
  }

  function casuale(lista) {
    return lista[Math.floor(Math.random() * lista.length)];
  }

  /* ---------- confronto fra parola detta e parola attesa (Inglese) ---------- */

  // distanza di Levenshtein, per tollerare piccoli errori di trascrizione
  function distanza(a, b) {
    const m = a.length, n = b.length;
    const righe = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    righe[0] = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        righe[i][j] = a[i - 1] === b[j - 1]
          ? righe[i - 1][j - 1]
          : 1 + Math.min(righe[i - 1][j], righe[i][j - 1], righe[i - 1][j - 1]);
      }
    }
    return righe[m][n];
  }

  // confronto tollerante fra la trascrizione e la parola bersaglio:
  // uguale, parola intera contenuta, o a 1 errore di battitura di distanza
  function pronunciaRiconosciuta(trascrizione, bersaglio) {
    const pulisci = (t) => t.toLowerCase().trim().replace(/[.,!?;:"']/g, '');
    const detto = pulisci(trascrizione);
    const atteso = pulisci(bersaglio);
    if (!detto) return false;
    if (detto === atteso) return true;
    if (new RegExp(`\\b${atteso}\\b`).test(detto)) return true;
    return detto.split(/\s+/).some(parola => distanza(parola, atteso) <= 1);
  }

  /* ---------- complimenti e incoraggiamenti (col nome e col genere) ---------- */

  /* Complimento vario: a volte di genere (Bravo/Brava), a volte neutro,
     e spesso col nome del bambino, così ogni festa suona diversa. */
  function lode() {
    const genere = P().genere === 'f' ? LODI_F : LODI_M;
    let frase = Math.random() < 0.6 ? casuale(genere) : casuale(LODI_NEUTRE);
    if (P().nome && Math.random() < 0.6) frase += ` ${P().nome}`;
    return frase + '!';
  }

  function incoraggiamento() {
    let frase = casuale(INCORAGGIAMENTI);
    if (P().nome && Math.random() < 0.35) frase = `Dai ${P().nome}! ${frase}`;
    return frase;
  }

  /* ---------- suono di festa (Web Audio, nessun file esterno) ---------- */

  function suonaTaDa() {
    if (!dispositivo.suoni) return;
    try {
      const contestoAudio = Voce.contestoAudio();
      // tre note morbide (do-mi-sol): allegro ma non brusco
      [523.25, 659.25, 783.99].forEach((frequenza, i) => {
        const osc = contestoAudio.createOscillator();
        const gain = contestoAudio.createGain();
        osc.type = 'triangle';
        osc.frequency.value = frequenza;
        const t = contestoAudio.currentTime + i * 0.13;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain).connect(contestoAudio.destination);
        osc.start(t);
        osc.stop(t + 0.6);
      });
    } catch {}
  }

  function mostraTesto(testo) {
    return P().maiuscole ? testo.toUpperCase() : testo.toLowerCase();
  }

  /* ---------- Gino, la mascotte che festeggia ---------- */

  /* I 6 accessori "stagionali" (dal livello 7): stessa forma/posizione per
     tutti, cambiano solo colori e piccolo motivo secondo la stagione fissata
     al momento dello sblocco (vedi fissaStagioneSeServe). Un fallback su
     'estate' copre il caso (raro) di stagione mancante nei dati salvati. */
  function svgCappello(s) {
    const tese   = { primavera: '#a8d97a', estate: '#f6c344', autunno: '#e2793d', inverno: '#cfe8f3' };
    const corpi  = { primavera: '#ff8fab', estate: '#f6c344', autunno: '#8c4a2f', inverno: '#5b8fd6' };
    const motivi = {
      primavera: '<circle cx="150" cy="18" r="4" fill="#fff"/><circle cx="150" cy="18" r="2" fill="#f6c344"/>',
      estate:    '<rect x="134" y="25" width="32" height="5" fill="#5b8fd6"/>',
      autunno:   '<path d="M 147 14 Q 152 7 159 11 Q 154 18 147 14 Z" fill="#c9971f"/>',
      inverno:   '<circle cx="150" cy="7" r="6" fill="#fff"/>',
    };
    return `
      <ellipse cx="150" cy="30" rx="26" ry="9" fill="${tese[s]}" transform="rotate(-12 150 30)"/>
      <path d="M 132 28 Q 150 4 168 28 Z" fill="${corpi[s]}"/>
      ${motivi[s]}`;
  }
  function svgBorsa(s) {
    const cinghie = { primavera: '#8bc34a', estate: '#5b8fd6', autunno: '#8c4a2f', inverno: '#7fa8c9' };
    const borse   = { primavera: '#ff8fab', estate: '#f6c344', autunno: '#e2793d', inverno: '#cfe8f3' };
    return `
      <line x1="75" y1="50" x2="155" y2="163" stroke="${cinghie[s]}" stroke-width="7" stroke-linecap="round"/>
      <rect x="136" y="153" width="32" height="26" rx="6" fill="${borse[s]}" stroke="${cinghie[s]}" stroke-width="3"/>`;
  }
  function svgScarpe(s) {
    const colori = { primavera: '#8bc34a', estate: '#f6c344', autunno: '#8c4a2f', inverno: '#eaf6ff' };
    const bordi  = { primavera: '#5b8f2f', estate: '#c9971f', autunno: '#5c2f18', inverno: '#8fd0e0' };
    return `
      <ellipse cx="76" cy="192" rx="20" ry="10" fill="${colori[s]}" stroke="${bordi[s]}" stroke-width="2"/>
      <ellipse cx="124" cy="192" rx="20" ry="10" fill="${colori[s]}" stroke="${bordi[s]}" stroke-width="2"/>`;
  }
  // oggetto tenuto nella zampa sinistra: aquilone/secchiello/cesto/palla di neve
  function svgOggetto(s) {
    if (s === 'primavera') return `
      <line x1="45" y1="120" x2="30" y2="70" stroke="#8c4a2f" stroke-width="2"/>
      <path d="M 30 55 L 42 70 L 30 85 L 18 70 Z" fill="#ff8fab" stroke="#e0537a" stroke-width="2"/>`;
    if (s === 'autunno') return `
      <path d="M 18 112 Q 30 100 42 112 L 40 128 Q 30 134 20 128 Z" fill="#c9971f" stroke="#8c4a2f" stroke-width="2"/>
      <circle cx="26" cy="112" r="4" fill="#8c4a2f"/><circle cx="34" cy="110" r="4" fill="#e2793d"/>`;
    if (s === 'inverno') return `
      <circle cx="30" cy="115" r="14" fill="#eaf6ff" stroke="#8fd0e0" stroke-width="2"/>
      <circle cx="26" cy="111" r="2" fill="#fff"/>`;
    return `
      <path d="M 20 105 L 40 105 L 36 128 L 24 128 Z" fill="#5b8fd6" stroke="#3f6db0" stroke-width="2"/>
      <line x1="20" y1="105" x2="40" y2="105" stroke="#3f6db0" stroke-width="2"/>`;
  }
  // piccole decorazioni fluttuanti fuori dal corpo: nessun rischio di sovrapposizione
  function svgParticelle(s) {
    const p = {
      primavera: '<path d="M 15 60 q 5 -8 10 0 q -5 8 -10 0 Z" fill="#ff8fab"/>' +
                  '<path d="M 182 150 q 5 -8 10 0 q -5 8 -10 0 Z" fill="#ff8fab"/>',
      estate:    '<circle cx="18" cy="150" r="5" fill="#f6c344"/><circle cx="13" cy="140" r="3" fill="#f6c344"/>' +
                  '<circle cx="186" cy="60" r="5" fill="#f6c344"/>',
      autunno:   '<path d="M 12 100 q 6 4 2 10 q -6 -2 -2 -10 Z" fill="#e2793d"/>' +
                  '<path d="M 186 130 q 6 4 2 10 q -6 -2 -2 -10 Z" fill="#c9971f"/>',
      inverno:   '<circle cx="16" cy="80" r="3" fill="#eaf6ff"/><circle cx="11" cy="95" r="2" fill="#fff"/>' +
                  '<circle cx="188" cy="100" r="3" fill="#eaf6ff"/>',
    };
    return p[s] || p.estate;
  }
  // traguardo finale (livello 12): sostituisce la corona semplice, non si somma
  function svgCoronaSuprema(s) {
    const oro   = { primavera: '#ff8fab', estate: '#f6c344', autunno: '#c9971f', inverno: '#cfe8f3' };
    const gemme = { primavera: '#8bc34a', estate: '#5b8fd6', autunno: '#8c4a2f', inverno: '#5b8fd6' };
    return `
      <path d="M 72 32 L 80 8 L 92 22 L 100 4 L 108 22 L 120 8 L 128 32 Z" fill="${oro[s]}" stroke="#c9971f" stroke-width="2"/>
      <circle cx="80" cy="12" r="3.5" fill="${gemme[s]}"/>
      <circle cx="100" cy="8" r="3.5" fill="${gemme[s]}"/>
      <circle cx="120" cy="12" r="3.5" fill="${gemme[s]}"/>`;
  }

  /* accessori: array di chiavi sbloccate (vedi ACCESSORI_GINO) da disegnare
     addosso a Gino. Restano tutti addosso una volta sbloccati, si accumulano
     livello dopo livello. `stagioni` è la mappa profilo.accessoriStagione,
     usata solo dagli accessori con `stagionale: true`. */
  function mascotte(pose = 'felice', size = 150, accessori = [], stagioni = {}) {
    const braccia = pose === 'felice'
      // braccia in alto con le zampette: evviva!
      ? `<ellipse cx="28" cy="105" rx="12" ry="30" fill="#f5a54a" transform="rotate(42 28 105)"/>
         <ellipse cx="172" cy="105" rx="12" ry="30" fill="#f5a54a" transform="rotate(-42 172 105)"/>
         <circle cx="12" cy="86" r="11" fill="#f5a54a"/>
         <circle cx="188" cy="86" r="11" fill="#f5a54a"/>`
      // braccia lungo il corpo
      : `<ellipse cx="34" cy="132" rx="12" ry="26" fill="#f5a54a" transform="rotate(-25 34 132)"/>
         <ellipse cx="166" cy="132" rx="12" ry="26" fill="#f5a54a" transform="rotate(25 166 132)"/>`;
    const bocca = pose === 'felice'
      ? `<path d="M 78 128 Q 100 152 122 128 Z" fill="#8c4a2f"/>
         <path d="M 86 128 Q 100 140 114 128 Z" fill="#ff9d9d"/>`
      : `<path d="M 82 130 Q 100 142 118 130" stroke="#8c4a2f" stroke-width="6" fill="none" stroke-linecap="round"/>`;

    const ha = (chiave) => accessori.includes(chiave);
    const st = (chiave) => stagioni[chiave] || 'estate';

    // il mantello va DIETRO al corpo: si vede solo dove esce dai bordi.
    // I punti dopo ogni "Q" sono SUL bordo (non solo di controllo), così il
    // mantello sporge davvero oltre il cerchio del corpo (r=70) invece di
    // restarne quasi del tutto nascosto.
    const mantelloForma = 'M 62 88 Q 20 100 8 145 Q 4 175 25 205 Q 100 190 175 205' +
      ' Q 196 175 192 145 Q 180 100 138 88 Z';
    const mantelloDietro = ha('mantello') ? `
      <path d="${mantelloForma}" fill="#5b8fd6"/>
      <path d="${mantelloForma}" fill="none" stroke="#3f6db0" stroke-width="3"/>` : '';

    // il resto va DAVANTI a tutto (indossato sopra), disegnato per ultimo
    const accessoriDavanti = `
      ${ha('bandana') ? `
        <path d="M 62 152 Q 100 172 138 152 L 132 168 Q 100 182 68 168 Z" fill="#ef5b5b"/>
        <path d="M 96 172 L 100 190 L 104 172 Z" fill="#ef5b5b"/>` : ''}
      ${ha('coronaSuprema') ? svgCoronaSuprema(st('coronaSuprema')) : ha('corona') ? `
        <path d="M 78 30 L 85 12 L 100 24 L 115 12 L 122 30 Z" fill="#f6c344" stroke="#c9971f" stroke-width="2"/>
        <circle cx="85" cy="14" r="3" fill="#ef5b5b"/>
        <circle cx="100" cy="26" r="3" fill="#5b8fd6"/>
        <circle cx="115" cy="14" r="3" fill="#ef5b5b"/>` : ''}
      ${ha('occhiali') ? `
        <ellipse cx="76" cy="94" rx="18" ry="16" fill="#2b2b2b"/>
        <ellipse cx="124" cy="94" rx="18" ry="16" fill="#2b2b2b"/>
        <rect x="91" y="90" width="18" height="6" fill="#2b2b2b"/>
        <ellipse cx="70" cy="88" rx="5" ry="4" fill="#fff" opacity="0.5"/>
        <ellipse cx="118" cy="88" rx="5" ry="4" fill="#fff" opacity="0.5"/>` : ''}
      ${ha('bacchetta') ? `
        <line x1="152" y1="120" x2="182" y2="80" stroke="#c9971f" stroke-width="4" stroke-linecap="round"/>
        <path d="M 182 80 l 5 -12 l 5 12 l 12 5 l -12 5 l -5 12 l -5 -12 l -12 -5 Z" fill="#f6c344"/>
        <path d="M 30 40 l 3 -7 l 3 7 l 7 3 l -7 3 l -3 7 l -3 -7 l -7 -3 Z" fill="#f6c344" opacity="0.85"/>
        <path d="M 165 165 l 2.5 -6 l 2.5 6 l 6 2.5 l -6 2.5 l -2.5 6 l -2.5 -6 l -6 -2.5 Z" fill="#f6c344" opacity="0.85"/>` : ''}
      ${ha('cappello') ? svgCappello(st('cappello')) : ''}
      ${ha('borsa') ? svgBorsa(st('borsa')) : ''}
      ${ha('scarpe') ? svgScarpe(st('scarpe')) : ''}
      ${ha('oggettozampa') ? svgOggetto(st('oggettozampa')) : ''}
      ${ha('particelle') ? svgParticelle(st('particelle')) : ''}
    `;

    return `
      <svg viewBox="0 0 200 200" width="${size}" height="${size}" aria-hidden="true">
        <ellipse cx="58" cy="42" rx="22" ry="32" fill="#f5a54a" transform="rotate(-18 58 42)"/>
        <ellipse cx="142" cy="42" rx="22" ry="32" fill="#f5a54a" transform="rotate(18 142 42)"/>
        <ellipse cx="58" cy="46" rx="11" ry="18" fill="#ffd9a8" transform="rotate(-18 58 46)"/>
        <ellipse cx="142" cy="46" rx="11" ry="18" fill="#ffd9a8" transform="rotate(18 142 46)"/>
        ${braccia}
        ${mantelloDietro}
        <circle cx="100" cy="112" r="70" fill="#f5a54a"/>
        <ellipse cx="100" cy="140" rx="46" ry="34" fill="#ffe9cc"/>
        <circle cx="76" cy="94" r="15" fill="#fff"/>
        <circle cx="124" cy="94" r="15" fill="#fff"/>
        <circle cx="79" cy="97" r="7.5" fill="#3a3330"/>
        <circle cx="121" cy="97" r="7.5" fill="#3a3330"/>
        <circle cx="82" cy="94" r="2.5" fill="#fff"/>
        <circle cx="124" cy="94" r="2.5" fill="#fff"/>
        <circle cx="58" cy="118" r="10" fill="#ff9d9d" opacity="0.75"/>
        <circle cx="142" cy="118" r="10" fill="#ff9d9d" opacity="0.75"/>
        <ellipse cx="100" cy="114" rx="9" ry="7" fill="#8c4a2f"/>
        ${bocca}
        ${accessoriDavanti}
      </svg>`;
  }

  /* Gino salta fuori dal bordo dello schermo con i coriandoli
     ogni volta che la risposta è giusta (poi sparisce da solo). */
  function festeggiaMascotte() {
    suonaTaDa();
    const vecchio = document.getElementById('mascotte-pop');
    if (vecchio) vecchio.remove();
    const div = document.createElement('div');
    div.id = 'mascotte-pop';
    let coriandoli = '';
    const simboli = ['🎉', '⭐', '✨', '🎊', '💛'];
    for (let i = 0; i < 10; i++) {
      const sinistra = 8 + Math.random() * 84;
      const ritardo = Math.random() * 0.35;
      const durata = 0.9 + Math.random() * 0.6;
      coriandoli += `<span class="coriandolo" style="left:${sinistra}%;animation-delay:${ritardo}s;animation-duration:${durata}s">${casuale(simboli)}</span>`;
    }
    div.innerHTML = `${coriandoli}<div class="mascotte-salto">${mascotte('felice', 160)}</div>`;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 1600);
  }

  /* ---------- struttura comune delle schermate ---------- */

  let generazione = 0;

  // cose da spegnere (microfono, registrazioni) quando si cambia schermata
  let daSpegnere = [];
  const allUscita = (fn) => daSpegnere.push(fn);

  function render(html) {
    generazione++;
    const vecchie = daSpegnere;
    daSpegnere = [];
    vecchie.forEach(fn => fn());
    const festa = document.getElementById('mascotte-pop');
    if (festa) festa.remove();
    app.innerHTML = html;
    app.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /* Timer legato alla schermata corrente: se nel frattempo si è
     navigato altrove, non fa nulla (niente salti di schermata
     o voci "fantasma" dei giochi precedenti). */
  function dopo(ms, fn) {
    setTimeout(sePresente(fn), ms);
  }

  // versione di fn che non fa nulla se la schermata attuale è cambiata
  function sePresente(fn) {
    const g = generazione;
    return () => { if (g === generazione) fn(); };
  }

  const testoSicuro = (t) => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  /* Per le azioni che cancellano dati: il primo tocco chiede conferma,
     il secondo (entro 4 secondi) esegue. */
  function conConferma(btn, azione) {
    if (!btn) return;
    const testo = btn.textContent;
    let armato = false;
    btn.addEventListener('click', () => {
      if (armato) { azione(); return; }
      armato = true;
      btn.textContent = '⚠️ Tocca ancora per confermare';
      btn.classList.add('da-confermare');
      dopo(4000, () => {
        armato = false;
        btn.textContent = testo;
        btn.classList.remove('da-confermare');
      });
    });
  }

  /* Barra superiore: casa a sinistra, titolo al centro,
     a destra il pulsante genitori (solo in home) o il ripeti-audio. */
  function barra(titolo, opzioni = {}) {
    const sinistra = opzioni.home
      ? `<button class="btn-tondo btn-genitori" id="btn-genitori" aria-label="Area genitori (tieni premuto)">⚙️<span class="anello" id="anello-genitori"></span></button>`
      : `<button class="btn-tondo" id="btn-casa" aria-label="Torna alla pagina iniziale">🏠</button>`;
    return `
      <div class="barra">
        ${sinistra}
        <div class="titolo-schermata">${titolo}</div>
        <div style="width:68px"></div>
      </div>`;
  }

  /* Il pulsante 🏠 porta SEMPRE alla pagina iniziale: un solo
     comportamento, sempre uguale, facile da prevedere. */
  function collegaCasa() {
    const btn = document.getElementById('btn-casa');
    if (btn) btn.addEventListener('click', () => { Voce.zittisci(); vaiHome(); });
  }

  /* ---------- FORM PROFILO: crea o modifica un bambino ----------
     - primo=true: primissimo avvio, nessun profilo ancora (niente 🏠)
     - idModifica impostato: modifica un profilo esistente
     - altrimenti: crea un nuovo bambino (dall'area genitori) */

  function vaiProfiloForm({ idModifica = null, primo = false } = {}) {
    const esistente = idModifica ? profili.find(p => p.id === idModifica) : null;
    let genereScelto = esistente ? esistente.genere : null;
    const valoreNome = (esistente ? esistente.nome : '') || '';

    render(`
      ${primo ? '' : barra(esistente ? '✏️ Modifica' : '➕ Nuovo bambino')}
      <div class="onboarding">
        <div class="mascotte-dondola">${mascotte('felice', 150)}</div>
        <h1>${esistente ? 'Chi sei?' : 'Ciao!'}</h1>
        <p class="nota grande">Come si chiama il bambino o la bambina?</p>
        <input id="campo-nome" class="campo-nome" type="text" maxlength="16"
               placeholder="Nome" value="${testoSicuro(valoreNome)}"
               autocomplete="off" autocapitalize="words">
        <p class="nota grande">È un maschietto o una femminuccia?</p>
        <div class="scelte-genere">
          <button class="btn-genere ${genereScelto === 'm' ? 'attivo' : ''}" data-genere="m">
            <span class="faccia">👦</span><span>Maschio</span>
          </button>
          <button class="btn-genere ${genereScelto === 'f' ? 'attivo' : ''}" data-genere="f">
            <span class="faccia">👧</span><span>Femmina</span>
          </button>
        </div>
        <button class="btn-grande" id="btn-inizia" ${genereScelto ? '' : 'disabled'}>
          ${esistente ? '💾 Salva' : (primo ? '🚀 Inizia!' : '➕ Crea')}
        </button>
        ${primo ? `
          <button class="btn-valore" id="btn-ho-copia">📂 Ho una copia salvata</button>
          <div id="zona-ripristino" class="nota"></div>` : ''}
        ${esistente && profili.length > 1
          ? `<button class="btn-elimina" id="btn-elimina">🗑️ Elimina questo bambino</button>` : ''}
      </div>
    `);

    if (!primo) collegaCasa();
    else collegaRipristino(document.getElementById('btn-ho-copia'), document.getElementById('zona-ripristino'), () => vaiHome());

    conConferma(document.getElementById('btn-elimina'), () => {
      profili = profili.filter(p => p.id !== esistente.id);
      if (attivoId === esistente.id) attivoId = profili[0] ? profili[0].id : null;
      salvaProfili();
      vaiGenitori();
    });

    app.querySelectorAll('.btn-genere').forEach(btn => {
      btn.addEventListener('click', () => {
        genereScelto = btn.dataset.genere;
        app.querySelectorAll('.btn-genere').forEach(b => b.classList.toggle('attivo', b === btn));
        document.getElementById('btn-inizia').disabled = false;
        parla(genereScelto === 'f' ? 'Femmina' : 'Maschio');
      });
    });

    document.getElementById('btn-inizia').addEventListener('click', () => {
      if (!genereScelto) return;
      const nome = document.getElementById('campo-nome').value.trim().slice(0, 16);
      if (esistente) {
        esistente.nome = nome;
        esistente.genere = genereScelto;
      } else {
        const p = profiloNuovo(nome, genereScelto);
        profili.push(p);
        attivoId = p.id;   // il bambino appena creato diventa quello attivo
      }
      salvaProfili();
      if (primo) {
        vaiHome();
        const saluto = nome ? `Ciao ${nome}!` : 'Ciao!';
        parla(`${saluto} Impariamo insieme!`, { festa: true });
      } else {
        vaiGenitori();
      }
    });
  }

  /* ---------- HOME ---------- */

  /* Una versione nuova dell'app si attiva da sola appena si torna alla
     home: mai a metà di un gioco. (Alla prima installazione non c'è
     ancora un service worker precedente, e non serve ricaricare.) */
  let aggiornamentoPronto = false;
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { aggiornamentoPronto = true; });
  }

  function vaiHome() {
    inPercorso = false;
    if (aggiornamentoPronto) { location.reload(); return; }
    const oggi = percorsoDiOggi();
    const finito = oggi && percorsoFinito(oggi);
    render(`
      ${barra('Impara con Me', { home: true })}
      <button class="carta-percorso ${finito ? 'finito' : ''}" id="vai-percorso">
        <span class="mascotte-dondola">${mascotte(finito ? 'felice' : 'normale', 104, accessoriSbloccati(livelloGlobale(P())), P().accessoriStagione)}</span>
        <span class="testo">
          ${finito ? '✅ Percorso finito!' : oggi ? '☀️ Continua il percorso' : '☀️ Percorso di oggi'}
          ${oggi && !finito ? `<span class="pallini">${pallini(oggi)}</span>` : ''}
        </span>
      </button>
      <div class="menu-moduli menu-materie">
        <button class="btn-modulo indaco" id="vai-matematica"><span class="emoji">🧮</span> Matematica</button>
        <button class="btn-modulo verde" id="vai-italiano"><span class="emoji">📚</span> Italiano</button>
        <button class="btn-modulo rosa" id="vai-inglese"><span class="emoji">🇬🇧</span> Inglese</button>
        <button class="btn-modulo arancio" id="vai-scienze"><span class="emoji">🔬</span> Scienze</button>
        <button class="btn-modulo turchese" id="vai-autonomia"><span class="emoji">🏡</span> Autonomia</button>
      </div>
      ${dispositivo.audio && Voce.muta() ? `
      <p class="nota avviso-voce">🔇 La voce del telefono non risponde. Un adulto può controllarla da ⚙️ (tieni premuto) → «Prova voce e microfono».</p>` : ''}
    `);

    document.getElementById('vai-percorso').addEventListener('click', () => vaiPercorso());
    document.getElementById('vai-autonomia').addEventListener('click', () => { parla('Autonomia!'); vaiAutonomia(); });
    document.getElementById('vai-matematica').addEventListener('click', () => { parla('Matematica!'); vaiMatematica(); });
    document.getElementById('vai-italiano').addEventListener('click', () => { parla('Italiano!'); vaiItaliano(); });
    document.getElementById('vai-inglese').addEventListener('click', () => { parla('Inglese!'); vaiCategorie('inglese'); });
    document.getElementById('vai-scienze').addEventListener('click', () => { parla('Scienze!'); vaiScienze(); });

    collegaGenitori();
  }

  /* Il pulsante genitori si apre solo tenendolo premuto 2 secondi:
     così il bambino non ci entra per sbaglio. */
  function collegaGenitori() {
    const btn = document.getElementById('btn-genitori');
    const anello = document.getElementById('anello-genitori');
    let timer = null;
    let inizio = 0;
    let animazione = null;

    const parti = (e) => {
      e.preventDefault();
      inizio = Date.now();
      animazione = setInterval(() => {
        const frazione = Math.min((Date.now() - inizio) / 2000, 1);
        anello.style.clipPath = `inset(0 ${100 - frazione * 100}% 0 0)`;
      }, 50);
      timer = setTimeout(() => { ferma(); vaiGenitori(); }, 2000);
    };

    const ferma = () => {
      clearTimeout(timer);
      clearInterval(animazione);
      anello.style.clipPath = 'inset(0 100% 0 0)';
    };

    btn.addEventListener('pointerdown', parti);
    btn.addEventListener('pointerup', ferma);
    btn.addEventListener('pointerleave', ferma);
    btn.addEventListener('pointercancel', ferma);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ---------- MODULO: griglia di numeri o lettere ---------- */

  function vaiModulo(idModulo) {
    const modulo = DATA[idModulo];
    const carte = modulo.items.map((item, i) => {
      const glifo = idModulo === 'lettere' ? mostraTesto(item.glyph) : item.glyph;
      return `<button class="carta" data-i="${i}" aria-label="${item.say}">
                <span class="glifo">${glifo}</span>
                <span class="mini">${item.emoji}</span>
              </button>`;
    }).join('');

    render(`
      ${barra(`${modulo.emoji} ${modulo.titolo}`)}
      <div class="giochi-testa">
        <button class="btn-modulo viola" id="vai-gioco">
          <span class="emoji">🎮</span> Trova
        </button>
        ${idModulo === 'lettere' ? `
        <button class="btn-modulo viola" id="vai-gioco-parola">
          <span class="emoji">🧩</span> Completa la parola
        </button>` : ''}
      </div>
      <div class="modulo-${modulo.colore}">
        <div class="griglia">${carte}</div>
      </div>
    `);

    collegaCasa();
    app.querySelectorAll('.carta').forEach(carta => {
      carta.addEventListener('click', () => {
        vaiDettaglio(idModulo, modulo.items, Number(carta.dataset.i), () => vaiModulo(idModulo));
      });
    });
    document.getElementById('vai-gioco').addEventListener('click', () => {
      vaiGioco(idModulo, modulo.items, () => vaiModulo(idModulo));
    });
    const btnParola = document.getElementById('vai-gioco-parola');
    if (btnParola) btnParola.addEventListener('click', () => vaiGiocoParola());
  }

  /* ---------- PAROLE / INGLESE: prima le categorie, poi le parole ----------
     Le due sezioni condividono la stessa struttura dati (categorie → items)
     e la stessa navigazione, distinte solo da idModulo. */

  function vaiCategorie(idModulo) {
    const modulo = DATA[idModulo];
    const carte = modulo.categorie.map(cat => `
      <button class="btn-modulo ${modulo.colore}" data-cat="${cat.id}">
        <span class="emoji">${cat.emoji}</span> ${cat.titolo}
      </button>`).join('');

    render(`
      ${barra(`${modulo.emoji} ${modulo.titolo}`)}
      <div class="menu-moduli" style="justify-content:center">${carte}</div>
    `);

    collegaCasa();
    app.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = modulo.categorie.find(c => c.id === btn.dataset.cat);
        parla(cat.titolo);
        vaiCategoria(idModulo, cat);
      });
    });
  }

  function vaiCategoria(idModulo, cat) {
    const modulo = DATA[idModulo];
    const carte = cat.items.map((item, i) => `
      <button class="carta" data-i="${i}" aria-label="${item.say}">
        <span class="glifo">${item.emoji}</span>
        <span class="mini">${mostraTesto(item.glyph)}</span>
      </button>`).join('');

    const mostraRipeti = idModulo === 'inglese' && modoMicrofono() !== 'spento';

    render(`
      ${barra(`${cat.emoji} ${cat.titolo}`)}
      <div class="giochi-testa">
        <button class="btn-modulo viola" id="vai-gioco">
          <span class="emoji">🎮</span> Gioca
        </button>
        ${mostraRipeti ? `
        <button class="btn-modulo viola" id="vai-ripeti">
          <span class="emoji">🎤</span> Ripeti la parola
        </button>` : ''}
      </div>
      <div class="modulo-${modulo.colore}">
        <div class="griglia">${carte}</div>
      </div>
    `);

    collegaCasa();
    app.querySelectorAll('.carta').forEach(carta => {
      carta.addEventListener('click', () => {
        vaiDettaglio(idModulo, cat.items, Number(carta.dataset.i), () => vaiCategoria(idModulo, cat));
      });
    });
    document.getElementById('vai-gioco').addEventListener('click', () => {
      vaiGioco(idModulo, cat.items, () => vaiCategoria(idModulo, cat));
    });
    const btnRipeti = document.getElementById('vai-ripeti');
    if (btnRipeti) btnRipeti.addEventListener('click', () => vaiRipeti(cat));
  }

  /* ---------- SILLABE: trascina la sillaba sulla parola giusta ----------
     Esercizio fonematico ispirato ai fogli cartacei: 5 sillabe (stessa
     consonante + le 5 vocali) da trascinare nello spazio vuoto della
     parola giusta, scelta guardando il disegno. Trascinamento VERO
     (Pointer Events), non tocca-per-posizionare come "Completa la
     parola" — più fedele al materiale di riferimento. */

  function vaiSillabeGruppi() {
    const carte = DATA.sillabe.gruppi.map(g => `
      <button class="btn-modulo turchese" data-gruppo="${g.id}">
        <span class="emoji">🧩</span> ${g.lettera}
      </button>`).join('');

    render(`
      ${barra(`${DATA.sillabe.emoji} ${DATA.sillabe.titolo}`)}
      <div class="menu-moduli" style="justify-content:center">${carte}</div>
    `);

    collegaCasa();
    app.querySelectorAll('[data-gruppo]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gruppo = DATA.sillabe.gruppi.find(g => g.id === btn.dataset.gruppo);
        parla(`Lettera ${gruppo.lettera}`);
        vaiSillabeGioco(gruppo);
      });
    });
  }

  function vaiSillabeGioco(gruppo) {
    // ogni sillaba ha un piccolo pool di parole possibili: se ne pesca una
    // a caso a ogni ingresso, così il gruppo non è sempre lo stesso
    const parole = gruppo.sillabe.map(s => ({ ...casuale(gruppo.vocaboli[s]), sillaba: s }));
    const sillabeMescolate = [...gruppo.sillabe].sort(() => Math.random() - 0.5);
    const attivita = 'sillabe-' + gruppo.id;

    const righe = parole.map(p => `
      <div class="sillaba-riga" data-parola="${p.id}" data-sillaba="${p.sillaba}">
        <div class="sillaba-vuoto" id="vuoto-${p.id}"></div>
        <div class="sillaba-resto">${mostraTesto(p.resto)}</div>
        <div class="sillaba-figura">${p.emoji}</div>
      </div>`).join('');

    const tessere = sillabeMescolate.map(s => `
      <div class="sillaba-tile" id="tile-${s}" data-sillaba="${s}">${mostraTesto(s)}</div>`).join('');

    render(`
      ${barra(`🧩 Lettera ${gruppo.lettera}`)}
      ${barraLivello()}
      <p class="nota istruzione">Trascina la sillaba sulla parola giusta</p>
      <div class="sillaba-righe">${righe}</div>
      <div class="sillaba-vassoio">${tessere}</div>
    `);

    collegaCasa();

    const totale = parole.length;
    let completate = 0;

    function agganciaGiusta(tile, riga) {
      const parola = parole.find(p => p.id === riga.dataset.parola);
      const vuoto = document.getElementById('vuoto-' + parola.id);
      vuoto.textContent = mostraTesto(parola.sillaba);
      vuoto.classList.add('riempito');
      riga.classList.add('completata');
      tile.remove();
      completate++;

      festeggiaMascotte();
      const salito = registra(attivita, parola.id, true);
      const finito = completate >= totale;
      const dopoLode = salito || finito
        ? seguito(salito, finito ? vaiSillabeGruppi : () => vaiSillabeGioco(gruppo), finito) : null;
      if (dopoLode) parlaEPoi(`${lode()} ${parola.completa}!`, { festa: true }, dopoLode);
      else parla(`${lode()} ${parola.completa}!`, { festa: true });
    }

    function rifiuta(tile) {
      const propriaParola = parole.find(p => p.sillaba === tile.dataset.sillaba);
      registra(attivita, propriaParola.id, false);
      tile.classList.add('scossa');
      dopo(400, () => tile.classList.remove('scossa'));
      parla(incoraggiamento());
    }

    app.querySelectorAll('.sillaba-tile').forEach(tile => {
      rendiTrascinabile(tile, '.sillaba-riga', (riga, mosso) => {
        // solo un tocco: la legge; lasciata nel vuoto: non è un errore
        if (!mosso) { parla(tile.dataset.sillaba); return; }
        if (!riga || riga.classList.contains('completata')) return;
        if ( riga.dataset.sillaba === tile.dataset.sillaba) agganciaGiusta(tile, riga);
        else rifiuta(tile);
      });
    });
  }

  /* Trascinamento con Pointer Events: l'elemento segue il dito e al
     rilascio si chiama onRilascio(zona, mosso), dove zona è l'elemento
     `selettoreZona` sotto il dito (o null) e mosso è false se è stato
     solo un tocco. */
  function rendiTrascinabile(tile, selettoreZona, onRilascio) {
    tile.addEventListener('pointerdown', (evIniziale) => {
      evIniziale.preventDefault();
      if (tile.classList.contains('in-trascinamento')) return;
      const g = generazione;
      const dito = evIniziale.pointerId;
      let mosso = false;
      tile.classList.remove('scossa');
      tile.classList.add('in-trascinamento');

      // solo transform: la tessera resta nel layout, così la pagina non si
      // ricompone e le zone di rilascio non si spostano sotto il dito
      const posiziona = (x, y) => {
        tile.style.transform = `translate(${x - evIniziale.clientX}px, ${y - evIniziale.clientY}px) scale(1.1)`;
      };

      const onMove = (ev) => {
        if (g !== generazione || ev.pointerId !== dito) return;
        if (Math.hypot(ev.clientX - evIniziale.clientX, ev.clientY - evIniziale.clientY) > 10) mosso = true;
        posiziona(ev.clientX, ev.clientY);
      };
      const fine = (ev) => {
        if (ev.pointerId !== dito) return;
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', fine);
        document.removeEventListener('pointercancel', fine);
        if (g !== generazione) return;

        // finché ha la classe non riceve eventi: elementFromPoint vede sotto
        const sotto = document.elementFromPoint(ev.clientX, ev.clientY);
        tile.classList.remove('in-trascinamento');
        tile.style.transform = '';
        if (ev.type === 'pointerup') onRilascio(sotto && sotto.closest(selettoreZona), mosso);
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', fine);
      document.addEventListener('pointercancel', fine);
    });
  }

  /* ---------- MATEMATICA: forme e figure, problemi ----------
     Prima e unica attività dell'app con una vera tastiera numerica
     (0-9 + cancella + conferma): più fedele al foglio cartaceo (casella
     vuota da riempire) rispetto alla scelta a tocco usata altrove. */

  function tastieraNumericaHtml() {
    const tasti = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n =>
      `<button class="tasto-num" data-tasto="${n}">${n}</button>`).join('');
    return `
      <div class="tastiera">
        <div class="tastiera-display" id="tastiera-display">?</div>
        <div class="tastiera-tasti">
          ${tasti}
          <button class="tasto-num tasto-azione" data-tasto="cancella" aria-label="Cancella">⌫</button>
          <button class="tasto-num" data-tasto="0">0</button>
          <button class="tasto-num tasto-conferma" data-tasto="conferma" aria-label="Conferma">✓</button>
        </div>
      </div>`;
  }

  // onConferma(numero, pulisci) — pulisci() svuota il display per riprovare;
  // se ritorna true la risposta era giusta e la tastiera si ferma (un
  // doppio tocco su ✓ non deve valere due risposte)
  function collegaTastieraNumerica(onConferma) {
    let inserito = '';
    let risolto = false;
    const display = document.getElementById('tastiera-display');
    const aggiorna = () => { display.textContent = inserito || '?'; };
    const pulisci = () => { inserito = ''; aggiorna(); };
    app.querySelectorAll('.tasto-num').forEach(tasto => {
      tasto.addEventListener('click', () => {
        if (risolto) return;
        const t = tasto.dataset.tasto;
        if (t === 'cancella') { inserito = inserito.slice(0, -1); aggiorna(); }
        else if (t === 'conferma') { if (inserito !== '') risolto = onConferma(Number(inserito), pulisci) === true; }
        else if (inserito.length < 2) { inserito += t; aggiorna(); }
      });
    });
  }

  // scuote il display della tastiera per segnalare una risposta sbagliata
  // (nessuna vera penalità: si può sempre riprovare subito)
  function scuotiTastiera() {
    const el = document.getElementById('tastiera-display');
    if (!el) return;
    el.classList.add('scossa');
    dopo(400, () => el.classList.remove('scossa'));
  }

  function vaiMatematica() {
    render(`
      ${barra('🧮 Matematica')}
      <div class="menu-moduli menu-materie">
        <button class="btn-modulo indaco" id="vai-numeri"><span class="emoji">🔢</span> Numeri</button>
        <button class="btn-modulo indaco" id="vai-forme"><span class="emoji">🔷</span> Forme e Figure</button>
        <button class="btn-modulo indaco" id="vai-problemi"><span class="emoji">➕</span> Problemi</button>
        <button class="btn-modulo indaco" id="vai-linea"><span class="emoji">🎚️</span> La Linea dei Numeri</button>
        <button class="btn-modulo indaco" id="vai-scrivi-numeri"><span class="emoji">✍️</span> Scrivi i Numeri</button>
      </div>
    `);
    collegaCasa();
    document.getElementById('vai-numeri').addEventListener('click', () => { parla('Numeri!'); vaiModulo('numeri'); });
    document.getElementById('vai-forme').addEventListener('click', () => { parla('Forme e Figure!'); vaiForme(); });
    document.getElementById('vai-problemi').addEventListener('click', () => { parla('Problemi!'); vaiProblemi(); });
    document.getElementById('vai-linea').addEventListener('click', () => { parla('La linea dei numeri!'); vaiLineaNumeri(); });
    document.getElementById('vai-scrivi-numeri').addEventListener('click', () => { parla('Scrivi i numeri!'); vaiDettato('numeri'); });
  }

  function vaiItaliano() {
    render(`
      ${barra('📚 Italiano')}
      <div class="menu-moduli menu-materie">
        <button class="btn-modulo verde" id="vai-lettere"><span class="emoji">🔤</span> Lettere</button>
        <button class="btn-modulo verde" id="vai-sillabe"><span class="emoji">🧩</span> Sillabe</button>
        <button class="btn-modulo verde" id="vai-parole"><span class="emoji">🗣️</span> Parole</button>
        <button class="btn-modulo verde" id="vai-scrivi-lettere"><span class="emoji">✍️</span> Scrivi le Lettere</button>
      </div>
    `);
    collegaCasa();
    document.getElementById('vai-lettere').addEventListener('click', () => { parla('Lettere!'); vaiModulo('lettere'); });
    document.getElementById('vai-sillabe').addEventListener('click', () => { parla('Sillabe!'); vaiSillabeGruppi(); });
    document.getElementById('vai-parole').addEventListener('click', () => { parla('Parole!'); vaiCategorie('parole'); });
    document.getElementById('vai-scrivi-lettere').addEventListener('click', () => { parla('Scrivi le lettere!'); vaiDettato('lettere'); });
  }

  // disegna una forma (SVG) dal suo tipo/colore; "rosso" è l'unica
  // combinazione che non ha una variabile CSS con lo stesso nome
  function renderaForma(f) {
    const colore = `var(--${f.colore === 'rosso' ? 'rosso-soft' : f.colore})`;
    if (f.tipo === 'cerchio') return `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="${colore}" stroke="#3a3330" stroke-width="3"/>`;
    if (f.tipo === 'triangolo') return `<polygon points="${f.punti}" fill="${colore}" stroke="#3a3330" stroke-width="3"/>`;
    return `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="6" fill="${colore}" stroke="#3a3330" stroke-width="3"/>`;
  }

  // piccola icona 40x40 della stessa forma/colore, per illustrare la domanda
  function iconaFormaSvg(tipo, colore) {
    const forma =
      tipo === 'cerchio'   ? { tipo, colore, cx: 20, cy: 20, r: 16 } :
      tipo === 'triangolo' ? { tipo, colore, punti: '20,4 36,32 4,32' } :
      tipo === 'quadrato'  ? { tipo, colore, x: 4, y: 4, w: 32, h: 32 } :
                              { tipo, colore, x: 2, y: 10, w: 36, h: 20 };
    return `<svg class="icona-svg" viewBox="0 0 40 40">${renderaForma(forma)}</svg>`;
  }

  /* ---------- GIOCO "FORME E FIGURE" ----------
     Una figura composta da forme geometriche colorate; si conta quante
     forme di un certo tipo+colore ci sono e si scrive il numero. I
     conteggi corretti si calcolano dalle "forme" della figura, mai
     scritti a mano — non possono disallinearsi dal disegno. */
  function vaiForme() {
    const figura = scegliBersaglio(DATA.forme.figure, 'forme');

    const conteggi = {};
    figura.forme.forEach(f => {
      const chiave = f.tipo + '-' + f.colore;
      conteggi[chiave] = (conteggi[chiave] || 0) + 1;
    });
    const domande = Object.keys(conteggi).map(chiave => {
      const [tipo, colore] = chiave.split('-');
      const voce = DATA.forme.legenda.find(l => l.tipo === tipo && l.colore === colore);
      return { tipo, colore, corretto: conteggi[chiave], nome: voce.nome };
    }).sort(() => Math.random() - 0.5);

    let indice = 0;

    function disegna() {
      const d = domande[indice];
      const domandaTesto = `Quanti ${d.nome}?`;

      render(`
        ${barra('🔷 Forme e Figure')}
        ${barraLivello()}
        <svg class="figura-svg" viewBox="${figura.viewBox}">${figura.forme.map(renderaForma).join('')}</svg>
        <div class="forme-domanda">${iconaFormaSvg(d.tipo, d.colore)} ${domandaTesto}</div>
        ${tastieraNumericaHtml()}
      `);

      collegaCasa();
      parla(domandaTesto);

      collegaTastieraNumerica((numero, pulisci) => {
        const itemId = figura.id + '-' + d.tipo + '-' + d.colore;
        if (numero === d.corretto) {
          festeggiaMascotte();
          const salito = registra('forme', itemId, true);
          indice++;
          const finito = indice >= domande.length;
          const dopoLode = seguito(salito, finito ? vaiForme : disegna);
          parlaEPoi(lode(), { festa: true }, dopoLode);
          return true;
        } else {
          registra('forme', itemId, false);
          pulisci();
          scuotiTastiera();
          parla(incoraggiamento());
        }
      });
    }

    disegna();
  }

  /* ---------- GIOCO "PROBLEMI" ----------
     Un breve problema di addizione o sottrazione, con gli oggetti
     mostrati a icone; si scrive il risultato finale. Il risultato non è
     mai scritto a mano nel dato, si calcola da a/op/b. */
  function vaiProblemi() {
    const problema = scegliBersaglio(DATA.problemi.elenco, 'problemi');
    const risultato = problema.op === '+' ? problema.a + problema.b : problema.a - problema.b;
    const testo = problema.testo.replace('{a}', problema.a).replace('{b}', problema.b);

    let oggettiHtml;
    if (problema.op === '+') {
      const oggettiA = Array(problema.a).fill(`<span>${problema.emojiA}</span>`).join('');
      const oggettiB = Array(problema.b).fill(`<span>${problema.emojiB}</span>`).join('');
      oggettiHtml = `${oggettiA}<span class="segno">+</span>${oggettiB}`;
    } else {
      // sottrazione: si vedono tutti gli oggetti, gli ultimi "b" attenuati
      // per rappresentare quelli tolti
      oggettiHtml = Array.from({ length: problema.a }, (_, i) =>
        `<span class="${i >= problema.a - problema.b ? 'tolto' : ''}">${problema.emojiA}</span>`).join('');
    }

    render(`
      ${barra(problema.op === '+' ? '➕ Problemi' : '➖ Problemi')}
      ${barraLivello()}
      <div class="problema-testo">${testo}</div>
      <div class="problema-oggetti">${oggettiHtml}</div>
      ${tastieraNumericaHtml()}
    `);

    collegaCasa();
    parla(testo);

    collegaTastieraNumerica((numero, pulisci) => {
      if (numero === risultato) {
        festeggiaMascotte();
        const salito = registra('problemi', problema.id, true);
        const dopoLode = seguito(salito, () => vaiProblemi());
        parlaEPoi(lode(), { festa: true }, dopoLode);
        return true;
      } else {
        registra('problemi', problema.id, false);
        pulisci();
        scuotiTastiera();
        parla(incoraggiamento());
      }
    });
  }

  /* ---------- GIOCO "LA LINEA DEI NUMERI" ----------
     Riproduce la linea del 10/20 del metodo analogico di Camillo
     Bortolato: una leva per ogni numero. La quantità di partenza è già
     alzata; per aggiungere si tirano su le leve successive, per togliere
     si tirano giù partendo dall'ultima alzata, UNA ALLA VOLTA. Le leve
     alzate SONO la quantità: si vede, non si calcola. */
  function vaiLineaNumeri() {
    const problema = scegliBersaglio(DATA.lineaNumeri.elenco, 'linea');
    const { a, b } = problema;
    const aggiunge = problema.op === '+';
    const risultato = aggiunge ? a + b : a - b;
    const totaleLeve = Math.max(a, risultato) > 10 ? 20 : 10;

    // una riga per decina; dentro, due cinquine separate da uno spazio
    let righe = '';
    for (let n = 1; n <= totaleLeve; n++) {
      if (n % 10 === 1) righe += `<div class="leve decina-${n > 10 ? 2 : 1}">`;
      righe += `<button class="leva ${n <= a ? 'su' : ''}" id="leva-${n}" data-numero="${n}" aria-pressed="${n <= a}"><span>${n}</span></button>`;
      if (n % 10 === 0) righe += '</div>';
    }

    const testo = `Parti da ${a}. ${aggiunge ? 'Aggiungi' : 'Togli'} ${b}.`;
    const istruzione = aggiunge ? `Tira su ${b} leve.` : `Tira giù ${b} leve.`;
    render(`
      ${barra('🎚️ La Linea dei Numeri')}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="problema-testo">${testo}<br><span class="linea-istruzione">${aggiunge ? '⬆️' : '⬇️'} ${istruzione}</span></div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="linea-numeri">${righe}</div>
      <div class="linea-conto" aria-hidden="true">${'<i></i>'.repeat(b)}</div>
    `);
    collegaCasa();
    parla(`${testo} ${istruzione}`);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(`${testo} ${istruzione}`));

    let alzate = a;
    let fatti = 0;
    let errori = 0;
    const leva = (n) => document.getElementById(`leva-${n}`);
    // l'unica leva giusta in questo momento
    const attesa = () => aggiunge ? alzate + 1 : alzate;

    function aziona(n) {
      if (fatti >= b) return;
      const el = leva(n);
      if (n !== attesa()) {
        errori++;
        registra('linea', problema.id, false);
        scuoti(el);
        if (errori >= 2) leva(attesa()).classList.add('aiuto');
        // l'incoraggiamento dice anche cosa fare: tirare la leva accanto
        parla(errori >= 2 ? `${incoraggiamento()} ${aggiunge ? 'Tira su' : 'Tira giù'} il ${attesa()}.` : incoraggiamento());
        return;
      }
      errori = 0;
      el.classList.remove('aiuto');
      el.classList.toggle('su', aggiunge);
      el.setAttribute('aria-pressed', aggiunge);
      alzate += aggiunge ? 1 : -1;
      app.querySelectorAll('.linea-conto i')[fatti].classList.add('fatta');
      fatti++;
      if (fatti < b) {
        parla(String(alzate));   // si conta ad alta voce la quantità rimasta su
        return;
      }
      app.querySelector('.linea-numeri').classList.add('finita');
      festeggiaMascotte();
      const dopoLode = seguito(registra('linea', problema.id, true), () => vaiLineaNumeri());
      parlaEPoi(`${lode()} ${a} ${aggiunge ? 'più' : 'meno'} ${b} fa ${risultato}!`, { festa: true }, dopoLode);
    }

    app.querySelectorAll('.leve').forEach(riga => collegaLeve(riga, attesa, aziona));
  }

  /* Una leva si tira col dito (su o giù) oppure si tocca. Le leve sono
     strette: se il dito cade appena accanto a quella giusta, vale quella
     giusta — l'esercizio è contare, non prendere la mira. */
  function collegaLeve(riga, attesa, aziona) {
    const leve = [...riga.querySelectorAll('.leva')];
    const centro = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };

    riga.addEventListener('pointerdown', (inizio) => {
      if (riga.querySelector('.in-mano')) return;   // un dito alla volta
      inizio.preventDefault();
      const g = generazione;
      const distanzaDa = (el) => Math.abs(centro(el) - inizio.clientX);
      const passo = centro(leve[1]) - centro(leve[0]);
      const giusta = leve.find(el => Number(el.dataset.numero) === attesa());
      const el = giusta && distanzaDa(giusta) < passo * 0.8
        ? giusta : leve.reduce((x, y) => distanzaDa(y) < distanzaDa(x) ? y : x);
      const linguetta = el.firstElementChild;
      const corsa = el.clientHeight - linguetta.offsetHeight;
      const su = el.classList.contains('su');
      let spostamento = 0;   // quanto è stata tirata nel suo verso (0..corsa)
      let mosso = false;
      el.classList.add('in-mano');

      const muovi = (ev) => {
        if (ev.pointerId !== inizio.pointerId) return;
        const dy = ev.clientY - inizio.clientY;
        if (Math.abs(dy) > 8 || Math.abs(ev.clientX - inizio.clientX) > 14) mosso = true;
        spostamento = Math.max(0, Math.min(corsa, su ? dy : -dy));
        linguetta.style.transform = `translateY(${su ? spostamento - corsa : -spostamento}px)`;
      };
      const lascia = (ev) => {
        if (ev.pointerId !== inizio.pointerId) return;
        document.removeEventListener('pointermove', muovi);
        document.removeEventListener('pointerup', lascia);
        document.removeEventListener('pointercancel', lascia);
        el.classList.remove('in-mano');
        linguetta.style.transform = '';
        if (g !== generazione || ev.type === 'pointercancel') return;
        if (!mosso || spostamento > corsa * 0.3) aziona(Number(el.dataset.numero));
      };
      document.addEventListener('pointermove', muovi);
      document.addEventListener('pointerup', lascia);
      document.addEventListener('pointercancel', lascia);
    });
    // tastiera e lettori di schermo: "click" senza puntatore
    riga.addEventListener('click', (e) => {
      const el = e.target.closest('.leva');
      if (el && e.detail === 0) aziona(Number(el.dataset.numero));
    });
  }

  /* ---------- SCIENZE: gli animali ----------
     Un indovinello alla volta: o si porta il cibo all'animale, o si
     porta l'animale nel gruppo giusto. Toccare (senza trascinare) una
     tessera o un gruppo lo fa leggere ad alta voce. */

  const maiuscolaIniziale = (t) => t[0].toUpperCase() + t.slice(1);
  const mescola = (lista) => {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };

  function vaiScienze() {
    const temi = DATA.scienze.temi.map(t => `
      <button class="btn-modulo arancio" data-tema="${t.id}"><span class="emoji">${t.emoji}</span> ${t.titolo}</button>`).join('');
    render(`
      ${barra('🔬 Scienze')}
      <div class="menu-moduli menu-materie">
        <button class="btn-modulo arancio" id="vai-indovinelli"><span class="emoji">🍽️</span> Dai da mangiare</button>
        ${temi}
      </div>
    `);
    collegaCasa();
    document.getElementById('vai-indovinelli').addEventListener('click', () => vaiIndovinelloCibo());
    app.querySelectorAll('[data-tema]').forEach(btn => {
      const tema = DATA.scienze.temi.find(t => t.id === btn.dataset.tema);
      btn.addEventListener('click', () => vaiDividiAnimali(tema));
    });
  }

  function scuoti(el) {
    el.classList.add('scossa');
    dopo(400, () => el.classList.remove('scossa'));
  }

  function vaiIndovinelloCibo() {
    const attivita = 'scienze-cibo';
    const ind = scegliBersaglio(DATA.scienze.indovinelli, attivita);
    const animale = DATA.scienze.animali[ind.id];
    const cibi = DATA.scienze.cibi;
    const scelte = mescola([ind.cibo, ...mescola(ind.sbagliati).slice(0, numScelteEffettive(attivita) - 1)]);

    render(`
      ${barra('🔬 Scienze')}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="problema-testo">${ind.testo}</div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="scienze-animale" id="scienze-animale">
        <div class="figura">${animale.emoji}</div>
        <div class="nome">${mostraTesto(animale.nome)}</div>
        <div class="piatto" id="piatto">🍽️</div>
      </div>
      <div class="sillaba-vassoio">
        ${scelte.map(c => `
          <div class="sillaba-tile scienze-tile" data-cibo="${c}">
            <span class="figura">${cibi[c].emoji}</span>${mostraTesto(cibi[c].nome)}
          </div>`).join('')}
      </div>
    `);
    collegaCasa();
    parla(ind.testo);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(ind.testo));

    let risolto = false;
    let errori = 0;
    app.querySelectorAll('.scienze-tile').forEach(tile => {
      const cibo = cibi[tile.dataset.cibo];
      rendiTrascinabile(tile, '#scienze-animale', (zona, mosso) => {
        if (risolto) return;
        if (!zona) { if (!mosso) parla(cibo.con); return; }
        if (tile.dataset.cibo === ind.cibo) {
          risolto = true;
          tile.remove();
          document.getElementById('piatto').textContent = `${cibo.emoji} 😋`;
          zona.classList.add('completata');
          festeggiaMascotte();
          const salito = registra(attivita, ind.id, true);
          parlaEPoi(`${lode()} ${maiuscolaIniziale(animale.con)} mangia ${cibo.con}!`, { festa: true }, seguito(salito, vaiIndovinelloCibo));
          return;
        }
        errori++;
        registra(attivita, ind.id, false);
        scuoti(tile);
        if (errori >= 2) {
          app.querySelector(`[data-cibo="${ind.cibo}"]`).classList.add('aiuto');
          parla(`${incoraggiamento()} ${maiuscolaIniziale(animale.con)} mangia ${cibi[ind.cibo].con}.`);
        } else {
          parla(incoraggiamento());
        }
      });
    });
  }

  const ANIMALI_PER_GIRO = 6;

  function vaiDividiAnimali(tema) {
    const attivita = 'scienze-' + tema.id;
    const perGruppo = ANIMALI_PER_GIRO / tema.gruppi.length;
    const giro = mescola(tema.gruppi.flatMap(g =>
      mescola(g.animali).slice(0, perGruppo).map(id => ({ id, gruppo: g }))))
      .slice(0, inPercorso ? 3 : ANIMALI_PER_GIRO);   // nel percorso una tappa breve
    let indice = 0;

    function mostra() {
      const { id, gruppo: giusto } = giro[indice];
      const animale = DATA.scienze.animali[id];
      const nome = maiuscolaIniziale(animale.con);
      const domanda = `${nome}. ${tema.domanda}`;

      render(`
        ${barra('🔬 Scienze')}
        ${barraLivello()}
        <div class="scienze-gruppi">
          ${tema.gruppi.map(g => `
            <div class="scienze-gruppo ${g.colore}" data-gruppo-animali="${g.id}">
              <div class="testata"><span class="figura">${g.emoji}</span>
                <span><b>${mostraTesto(g.titolo)}</b><br>${g.descrizione}</span></div>
              <div class="dentro">${giro.slice(0, indice).filter(x => x.gruppo === g).map(x => DATA.scienze.animali[x.id].emoji).join(' ')}</div>
            </div>`).join('')}
        </div>
        <div class="scienze-domanda">
          <div class="problema-testo">${tema.domanda}</div>
          <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
        </div>
        <div class="sillaba-vassoio">
          <div class="sillaba-tile scienze-tile" id="animale-tile" data-animale="${id}">
            <span class="figura">${animale.emoji}</span>${mostraTesto(animale.nome)}
          </div>
        </div>
      `);
      collegaCasa();
      parla(indice === 0 ? `Porta l'animale nel gruppo giusto. ${domanda}` : domanda);
      document.getElementById('btn-domanda').addEventListener('click', () => parla(domanda));
      app.querySelectorAll('.scienze-gruppo').forEach(el => {
        const g = tema.gruppi.find(x => x.id === el.dataset.gruppoAnimali);
        el.addEventListener('click', () => { if (!risolto) parla(`${g.titolo}. ${g.descrizione}`); });
      });

      let risolto = false;
      let errori = 0;
      const tile = document.getElementById('animale-tile');
      rendiTrascinabile(tile, '.scienze-gruppo', (zona, mosso) => {
        if (risolto) return;
        if (!zona) { if (!mosso) parla(domanda); return; }
        if (zona.dataset.gruppoAnimali === giusto.id) {
          risolto = true;
          tile.remove();
          zona.querySelector('.dentro').append(' ' + animale.emoji);
          zona.classList.add('completata');
          festeggiaMascotte();
          const salito = registra(attivita, id, true);
          indice++;
          const prossimo = indice < giro.length ? mostra : vaiScienze;
          parlaEPoi(`${lode()} ${nome} ${giusto.fatto}!`, { festa: true },
            seguito(salito, prossimo, indice >= giro.length));
          return;
        }
        errori++;
        registra(attivita, id, false);
        scuoti(tile);
        if (errori >= 2) {
          app.querySelector(`[data-gruppo-animali="${giusto.id}"]`).classList.add('aiuto');
          parla(`${incoraggiamento()} ${nome} ${giusto.fatto}.`);
        } else {
          parla(incoraggiamento());
        }
      });
    }

    mostra();
  }

  /* ---------- AUTONOMIA: orologio, giorni, soldi, azioni in ordine ---------- */

  function vaiAutonomia() {
    const oggi = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    render(`
      ${barra('🏡 Autonomia')}
      <button class="oggi" id="btn-oggi">📅 Oggi è <b>${oggi}</b></button>
      <div class="menu-moduli menu-materie">
        <button class="btn-modulo turchese" id="vai-orologio"><span class="emoji">🕐</span> L'orologio</button>
        <button class="btn-modulo turchese" id="vai-giorni"><span class="emoji">📅</span> I giorni</button>
        <button class="btn-modulo turchese" id="vai-soldi"><span class="emoji">💶</span> I soldi</button>
        <button class="btn-modulo turchese" id="vai-azioni"><span class="emoji">🪥</span> Prima e dopo</button>
      </div>
    `);
    collegaCasa();
    document.getElementById('btn-oggi').addEventListener('click', () => parla(`Oggi è ${oggi}`));
    document.getElementById('vai-orologio').addEventListener('click', () => vaiOrologio());
    document.getElementById('vai-giorni').addEventListener('click', () => vaiGiorni());
    document.getElementById('vai-soldi').addEventListener('click', () => vaiSoldi());
    document.getElementById('vai-azioni').addEventListener('click', () => vaiAzioni());
  }

  // con la difficoltà manuale si resta sui contenuti di base
  const livelloContenuti = (attivita) => P().adattiva ? livelloAttivita(attivita) : 1;

  /* Scelta fra poche carte, con la domanda detta a voce: la carta sbagliata
     si spegne, la voce dice cos'era e ripete la domanda. */
  function collegaScelte({ attivita, giusta, domanda, spiegaErrore, dopoErrore, lodeFinale, riparti }) {
    parla(domanda);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(domanda));
    let risolto = false;
    app.querySelectorAll('.scelta').forEach(carta => {
      carta.addEventListener('click', () => {
        if (risolto) return;
        if (carta.dataset.id === giusta) {
          risolto = true;
          carta.classList.add('giusta');
          festeggiaMascotte();
          parlaEPoi(`${lode()} ${lodeFinale}`, { festa: true }, seguito(registra(attivita, giusta, true), riparti));
          return;
        }
        registra(attivita, giusta, false);
        carta.classList.add('sbagliata');
        carta.disabled = true;
        if (dopoErrore) dopoErrore();
        parlaEAggiungi(`${spiegaErrore(carta.dataset.id)} ${incoraggiamento()}`, () => parla(domanda));
      });
    });
  }

  /* --- l'orologio --- */

  function svgOrologio(ore, minuti) {
    const punto = (gradi, raggio) => {
      const a = (gradi - 90) * Math.PI / 180;
      return [100 + raggio * Math.cos(a), 100 + raggio * Math.sin(a)].map(n => n.toFixed(1));
    };
    let numeri = '';
    for (let n = 1; n <= 12; n++) {
      const [x, y] = punto(n * 30, 72);
      numeri += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="22" font-weight="bold" fill="#3a3330">${n}</text>`;
    }
    const lancetta = (gradi, lunghezza, spessore, colore) => {
      const [x, y] = punto(gradi, lunghezza);
      return `<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="${colore}" stroke-width="${spessore}" stroke-linecap="round"/>`;
    };
    return `
      <svg class="orologio" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="94" fill="#fff" stroke="#2fa8a3" stroke-width="8"/>
        ${numeri}
        ${lancetta(minuti * 6, 58, 6, '#4a90d9')}
        ${lancetta((ore % 12) * 30 + minuti / 2, 38, 11, '#e0658f')}
        <circle cx="100" cy="100" r="8" fill="#3a3330"/>
      </svg>`;
  }

  // "l'una", "le 3 e mezza"...
  function diciOra(id) {
    const [ore, minuti] = id.split(':').map(Number);
    return (ore === 1 ? "l'una" : `le ${ore}`) + { 0: '', 15: ' e un quarto', 30: ' e mezza', 45: ' e tre quarti' }[minuti];
  }

  function vaiOrologio() {
    const attivita = 'orologio';
    const minuti = { 1: [0], 2: [0, 30], 3: [0, 15, 30, 45] }[livelloContenuti(attivita)];
    const pool = minuti.flatMap(m => Array.from({ length: 12 }, (_, i) => ({ id: `${i + 1}:${m}` })));
    const bersaglio = scegliBersaglio(pool, attivita);
    const [ora] = bersaglio.id.split(':');
    // un distrattore con la stessa ora e minuti diversi, se il livello li prevede
    const stessaOra = mescola(pool.filter(x => x.id !== bersaglio.id && x.id.split(':')[0] === ora)).slice(0, 1);
    const altri = mescola(pool.filter(x => x.id.split(':')[0] !== ora));
    const scelte = mescola([bersaglio, ...[...stessaOra, ...altri].slice(0, numScelteEffettive(attivita) - 1)]);

    render(`
      ${barra("🕐 L'orologio")}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="problema-testo">Trova ${diciOra(bersaglio.id)}</div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="gioco-scelte ${scelte.length >= 3 ? 'tre' : ''}">
        ${scelte.map(s => `<button class="scelta" data-id="${s.id}" aria-label="Orologio">${svgOrologio(...s.id.split(':').map(Number))}</button>`).join('')}
      </div>
      <p class="nota legenda-orologio"><b class="ore">Corta</b>: le ore · <b class="minuti">lunga</b>: i minuti</p>
    `);
    collegaCasa();
    collegaScelte({
      attivita, giusta: bersaglio.id, riparti: vaiOrologio,
      domanda: `Trova l'orologio che segna ${diciOra(bersaglio.id)}.`,
      spiegaErrore: (id) => `Questo segna ${diciOra(id)}.`,
      lodeFinale: `${maiuscolaIniziale(diciOra(bersaglio.id))}!`,
    });
  }

  /* --- i giorni della settimana --- */

  function vaiGiorni() {
    const attivita = 'giorni';
    const giorni = DATA.autonomia.giorni;
    const bersaglio = scegliBersaglio(giorni.map(g => ({ id: g })), attivita).id;
    const i = giorni.indexOf(bersaglio);
    const accanto = (passo) => giorni[(i + passo + 7) % 7];
    const livello = livelloContenuti(attivita);
    const tipo = casuale(['dopo', 'dopo prima', 'dopo prima domani ieri'][livello - 1].split(' '));
    const avanti = tipo === 'dopo' || tipo === 'domani';
    const noto = accanto(avanti ? -1 : 1);
    const domanda = {
      dopo: `Che giorno viene dopo ${noto}?`,
      prima: `Che giorno viene prima di ${noto}?`,
      domani: `Oggi è ${noto}. Che giorno sarà domani?`,
      ieri: `Oggi è ${noto}. Che giorno era ieri?`,
    }[tipo];
    const scelte = mescola([bersaglio, ...mescola(giorni.filter(g => g !== bersaglio && g !== noto)).slice(0, numScelteEffettive(attivita) - 1)]);
    const vagoni = avanti ? [noto, '?'] : ['?', noto];

    render(`
      ${barra('📅 I giorni')}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="problema-testo">${domanda}</div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="vagoni">${vagoni.map(v => `<span class="vagone ${v === '?' ? 'buco' : ''}">${v === '?' ? '?' : mostraTesto(v)}</span>`).join('<span>➡️</span>')}</div>
      <div class="settimana" id="settimana" hidden>${giorni.map(g => `<span class="${g === noto ? 'noto' : ''}">${mostraTesto(g)}</span>`).join('')}</div>
      <div class="gioco-scelte scelte-giorni ${scelte.length >= 3 ? 'tre' : ''}">
        ${scelte.map(g => `<button class="scelta" data-id="${g}">${mostraTesto(g)}</button>`).join('')}
      </div>
    `);
    collegaCasa();
    collegaScelte({
      attivita, giusta: bersaglio, domanda, riparti: vaiGiorni,
      spiegaErrore: (g) => `Questo è ${g}. Guarda la settimana.`,
      dopoErrore: () => { document.getElementById('settimana').hidden = false; },
      lodeFinale: { dopo: `Dopo ${noto} viene ${bersaglio}!`, prima: `Prima di ${noto} viene ${bersaglio}!`,
        domani: `Domani sarà ${bersaglio}!`, ieri: `Ieri era ${bersaglio}!` }[tipo],
    });
  }

  /* --- i soldi: si compone il prezzo esatto toccando le monete --- */

  const diciEuro = (n) => n === 1 ? 'un euro' : `${n} euro`;
  const taglioHtml = (v, attributi) =>
    `<button class="soldo ${v >= 5 ? 'banconota' : 'moneta'} soldo-${v}" ${attributi} aria-label="${diciEuro(v)}">${v}<small>€</small></button>`;

  function vaiSoldi() {
    const attivita = 'soldi';
    const { min, max, tagli } = [
      { min: 1, max: 5, tagli: [1] },
      { min: 3, max: 9, tagli: [1, 2] },
      { min: 6, max: 20, tagli: [1, 2, 5, 10] },
    ][livelloContenuti(attivita) - 1];
    const cosa = scegliBersaglio(DATA.autonomia.soldi.filter(s => s.prezzo >= min && s.prezzo <= max), attivita);
    const domanda = `${maiuscolaIniziale(cosa.con)} costa ${diciEuro(cosa.prezzo)}. Tocca i soldi per pagare.`;

    render(`
      ${barra('💶 I soldi')}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="soldi-oggetto">${cosa.emoji}</div>
        <div class="problema-testo">${maiuscolaIniziale(cosa.con)}<br>costa <span class="prezzo">${cosa.prezzo} €</span></div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="cassa" id="cassa"></div>
      <div class="cassa-totale">Hai messo: <b id="totale-soldi">0 €</b></div>
      <div class="portafoglio">${tagli.map(t => taglioHtml(t, `data-taglio="${t}"`)).join('')}</div>
      <button class="btn-grande" id="btn-paga">✅ Pago!</button>
    `);
    collegaCasa();
    parla(domanda);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(domanda));

    const cassa = document.getElementById('cassa');
    let messi = [];
    let risolto = false;
    const totale = () => messi.reduce((s, v) => s + v, 0);
    const disegna = () => {
      cassa.innerHTML = messi.map((v, i) => taglioHtml(v, `data-messo="${i}"`)).join('')
        || '<span class="nota">Metti qui i soldi</span>';
      document.getElementById('totale-soldi').textContent = `${totale()} €`;
    };
    const cambia = (nuovi) => {
      if (risolto) return;
      messi = nuovi;
      disegna();
      parla(messi.length ? diciEuro(totale()) : 'zero euro');
    };
    disegna();

    app.querySelectorAll('[data-taglio]').forEach(b => b.addEventListener('click', () => {
      if (messi.length < 15) cambia([...messi, Number(b.dataset.taglio)]);
    }));
    // toccando un soldo già messo lo si riprende
    cassa.addEventListener('click', (e) => {
      const b = e.target.closest('[data-messo]');
      if (b) cambia(messi.filter((_, i) => i !== Number(b.dataset.messo)));
    });
    document.getElementById('btn-paga').addEventListener('click', () => {
      if (risolto) return;
      if (!messi.length) { parla(domanda); return; }
      if (totale() === cosa.prezzo) {
        risolto = true;
        cassa.classList.add('completata');
        festeggiaMascotte();
        parlaEPoi(`${lode()} Hai pagato ${diciEuro(cosa.prezzo)}!`, { festa: true }, seguito(registra(attivita, cosa.id, true), vaiSoldi));
        return;
      }
      registra(attivita, cosa.id, false);
      scuoti(cassa);
      parla(totale() < cosa.prezzo
        ? `Hai messo ${diciEuro(totale())}. Non bastano, aggiungi!`
        : `Hai messo ${diciEuro(totale())}. Sono troppi, tocca un soldo per toglierlo.`);
    });
  }

  /* --- prima e dopo: le azioni nell'ordine giusto --- */

  function vaiAzioni() {
    const attivita = 'azioni';
    const quante = livelloContenuti(attivita) >= 2 ? 4 : 3;
    const pool = DATA.autonomia.azioni;
    const storia = scegliBersaglio(pool.filter(s => s.passi.length >= quante), attivita);
    const passi = storia.passi.slice(0, quante);

    render(`
      ${barra('🪥 Prima e dopo')}
      ${barraLivello()}
      <div class="scienze-domanda">
        <div class="problema-testo">${storia.titolo}</div>
        <button class="btn-tondo btn-audio" id="btn-domanda" aria-label="Ascolta">🔊</button>
      </div>
      <div class="passi">${passi.map((_, i) => `<div class="passo" id="passo-${i}">${i + 1}</div>`).join('')}</div>
      <div class="azioni">${mescola(passi.map((p, i) => `
        <button class="azione" data-passo="${i}"><span class="figura">${p.emoji}</span>${mostraTesto(p.testo)}</button>`)).join('')}</div>
    `);
    collegaCasa();

    let fatti = 0;
    let errori = 0;
    const domanda = () => fatti === 0 ? `${storia.titolo}. Cosa faccio per prima cosa?` : 'E poi cosa faccio?';
    parla(domanda());
    document.getElementById('btn-domanda').addEventListener('click', () => parla(domanda()));

    app.querySelectorAll('.azione').forEach(carta => carta.addEventListener('click', () => {
      if (fatti >= passi.length) return;
      const n = Number(carta.dataset.passo);
      if (n !== fatti) {
        errori++;
        registra(attivita, storia.id, false);
        scuoti(carta);
        if (errori >= 2) app.querySelector(`.azione[data-passo="${fatti}"]`).classList.add('aiuto');
        parlaEAggiungi(`${passi[n].testo}. Non ancora!`, () => parla(domanda()));
        return;
      }
      errori = 0;
      const casella = document.getElementById(`passo-${n}`);
      casella.textContent = passi[n].emoji;
      casella.classList.add('pieno');
      carta.classList.remove('aiuto');
      carta.classList.add('usata');
      carta.disabled = true;
      fatti++;
      if (fatti < passi.length) {
        parlaEAggiungi(`${passi[n].testo}.`, () => parla(domanda()));
        return;
      }
      festeggiaMascotte();
      parlaEPoi(`${passi[n].testo}. ${lode()}`, { festa: true }, seguito(registra(attivita, storia.id, true), vaiAzioni));
    }));
  }

  /* ---------- IL PERCORSO DI OGGI ----------
     Sei esercizi brevi presi da materie diverse, con un inizio e una fine
     chiari. Si sceglie di più dove il bambino fatica, ma si comincia e si
     finisce con qualcosa che gli riesce. Uscendo a metà si riprende da lì
     (fino a mezzanotte). */

  const TAPPE_PERCORSO = 6;
  const parolaACaso = () => vaiGioco('parole', casuale(DATA.parole.categorie).items, vaiHome);
  const tema = (id) => () => vaiDividiAnimali(DATA.scienze.temi.find(t => t.id === id));

  // giri = quante risposte servono per chiudere la tappa
  const ATTIVITA_PERCORSO = [
    { id: 'trova-numeri',      materia: 'matematica', emoji: '🔢', titolo: 'Trova il numero', giri: 2, avvia: () => vaiGioco('numeri', DATA.numeri.items, vaiHome) },
    { id: 'forme',             materia: 'matematica', emoji: '🔷', titolo: 'Conta le forme',  giri: 2, avvia: () => vaiForme() },
    { id: 'problemi',          materia: 'matematica', emoji: '➕', titolo: 'Un problema',     giri: 1, avvia: () => vaiProblemi() },
    { id: 'linea',             materia: 'matematica', emoji: '🎚️', titolo: 'La linea dei numeri', giri: 1, avvia: () => vaiLineaNumeri() },
    { id: 'scrivi-numeri',     materia: 'matematica', emoji: '✍️', titolo: 'Scrivi il numero', giri: 1, avvia: () => vaiDettato('numeri') },
    { id: 'trova-lettere',     materia: 'italiano',   emoji: '🔤', titolo: 'Trova la lettera', giri: 2, avvia: () => vaiGioco('lettere', DATA.lettere.items, vaiHome) },
    { id: 'sillabe',           materia: 'italiano',   emoji: '🧩', titolo: 'Le sillabe',      giri: 1, avvia: () => vaiSillabeGioco(casuale(DATA.sillabe.gruppi)) },
    { id: 'trova-parole',      materia: 'italiano',   emoji: '🗣️', titolo: 'Trova la parola', giri: 2, avvia: parolaACaso },
    { id: 'completa',          materia: 'italiano',   emoji: '🔠', titolo: 'Completa la parola', giri: 2, avvia: () => vaiGiocoParola() },
    { id: 'scrivi-lettere',    materia: 'italiano',   emoji: '✏️', titolo: 'Scrivi la lettera', giri: 1, avvia: () => vaiDettato('lettere') },
    { id: 'trova-inglese',     materia: 'inglese',    emoji: '🇬🇧', titolo: 'Le parole inglesi', giri: 2, avvia: () => vaiGioco('inglese', casuale(DATA.inglese.categorie).items, vaiHome) },
    { id: 'scienze-cibo',      materia: 'scienze',    emoji: '🍽️', titolo: 'Dai da mangiare', giri: 1, avvia: () => vaiIndovinelloCibo() },
    { id: 'scienze-dieta',     materia: 'scienze',    emoji: '🥩', titolo: 'Cosa mangiano',   giri: 1, avvia: tema('dieta') },
    { id: 'scienze-nascita',   materia: 'scienze',    emoji: '🥚', titolo: 'Come nascono',    giri: 1, avvia: tema('nascita') },
    { id: 'scienze-scheletro', materia: 'scienze',    emoji: '🦴', titolo: 'La spina dorsale', giri: 1, avvia: tema('scheletro') },
    { id: 'orologio',          materia: 'autonomia',  emoji: '🕐', titolo: "L'orologio",      giri: 2, avvia: () => vaiOrologio() },
    { id: 'giorni',            materia: 'autonomia',  emoji: '📅', titolo: 'I giorni',        giri: 2, avvia: () => vaiGiorni() },
    { id: 'soldi',             materia: 'autonomia',  emoji: '💶', titolo: 'I soldi',         giri: 1, avvia: () => vaiSoldi() },
    { id: 'azioni',            materia: 'autonomia',  emoji: '🪥', titolo: 'Prima e dopo',    giri: 1, avvia: () => vaiAzioni() },
  ];
  const attivitaPercorso = (id) => ATTIVITA_PERCORSO.find(a => a.id === id);

  const MATERIE = [
    { id: 'matematica', testo: '🧮 Matematica' }, { id: 'italiano', testo: '📚 Italiano' },
    { id: 'inglese', testo: '🇬🇧 Inglese' }, { id: 'scienze', testo: '🔬 Scienze' },
    { id: 'autonomia', testo: '🏡 Autonomia' },
  ];
  const materiePercorso = () => P().percorsoMaterie || MATERIE.map(m => m.id);

  function dataDiOggi(giorniFa = 0) {
    const d = new Date();
    d.setDate(d.getDate() - giorniFa);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  }

  // quanto riesce un'attività: 0,5 se mai provata (come padronanza())
  function riuscita(id) {
    let giusti = 0, sbagliati = 0;
    for (const [k, s] of Object.entries(P().statistiche)) {
      if (k === id || (id === 'sillabe' && k.startsWith('sillabe-'))) { giusti += s.giusti; sbagliati += s.sbagliati; }
    }
    return (giusti + 1) / (giusti + sbagliati + 2);
  }

  function componiPercorso() {
    const materie = materiePercorso();
    const libere = ATTIVITA_PERCORSO.filter(a => materie.includes(a.materia));
    const scelte = [];
    // pesata sulle difficoltà, come scegliBersaglio
    const pesca = (candidate) => {
      const pesi = candidate.map(a => 1 - riuscita(a.id) + 0.15);
      let soglia = Math.random() * pesi.reduce((s, w) => s + w, 0);
      const i = pesi.findIndex(w => (soglia -= w) <= 0);
      const a = candidate[i < 0 ? candidate.length - 1 : i];
      libere.splice(libere.indexOf(a), 1);
      scelte.push(a);
    };
    mescola(materie).forEach(m => pesca(libere.filter(a => a.materia === m)));
    while (scelte.length < TAPPE_PERCORSO && libere.length) pesca([...libere]);

    // la più facile all'inizio, la seconda più facile alla fine
    const ordinate = scelte.sort((a, b) => riuscita(b.id) - riuscita(a.id));
    if (ordinate.length > 2) ordinate.push(ordinate.splice(1, 1)[0]);
    return { data: dataDiOggi(), tappe: ordinate.map(a => a.id), indice: 0, giri: 0 };
  }

  let inPercorso = false;   // vero solo mentre si gioca dentro il percorso

  // il percorso di oggi (iniziato o finito), o null
  function percorsoDiOggi() {
    const p = P().percorso;
    return p && p.data === dataDiOggi() && Array.isArray(p.tappe) && p.tappe.every(attivitaPercorso) ? p : null;
  }
  const percorsoFinito = (p) => p.indice >= p.tappe.length;

  // conta un giro riuscito; true se la tappa è conclusa
  function segnaGiroPercorso() {
    const p = P().percorso;
    p.giri++;
    const conclusa = p.giri >= attivitaPercorso(p.tappe[p.indice]).giri;
    if (conclusa) {
      p.indice++;
      p.giri = 0;
      if (percorsoFinito(p)) {
        const fatti = P().percorsiFatti || (P().percorsiFatti = []);
        if (!fatti.includes(p.data)) fatti.push(p.data);
      }
    }
    salvaProfili();
    return conclusa;
  }

  /* Cosa viene dopo una risposta giusta: il giro successivo dello stesso
     gioco, oppure — dentro il percorso — la tappa seguente. Se Gino è
     salito di livello, prima si festeggia. Va chiamata UNA volta per
     risposta. giroFinito=false: il gioco è a metà (es. altri animali). */
  function seguito(salito, riparti, giroFinito = true) {
    const avanti = inPercorso && giroFinito && segnaGiroPercorso() ? vaiPercorso : riparti;
    return salito ? () => vaiLivelloSuperato(avanti, livelloGlobale(P())) : avanti;
  }

  const pallini = (p) => p.tappe.map((_, i) =>
    `<i class="${i < p.indice ? 'fatta' : i === p.indice ? 'ora' : ''}"></i>`).join('');

  function vaiPercorso() {
    inPercorso = false;
    let p = percorsoDiOggi();
    if (!p) { p = P().percorso = componiPercorso(); salvaProfili(); }
    if (percorsoFinito(p)) { vaiPercorsoFinito(); return; }

    const ora = attivitaPercorso(p.tappe[p.indice]);
    const ultima = p.indice === p.tappe.length - 1;
    render(`
      ${barra('☀️ Percorso di oggi')}
      <div class="tappe">${p.tappe.map((id, i) => `
        <div class="tappa ${i < p.indice ? 'fatta' : i === p.indice ? 'ora' : ''}">
          <span class="figura">${attivitaPercorso(id).emoji}</span>
          <span class="segno">${i < p.indice ? '✅' : i + 1}</span>
        </div>`).join('')}</div>
      <div class="tappa-ora">
        <div class="figura">${ora.emoji}</div>
        <div class="problema-testo">${ora.titolo}</div>
      </div>
      <button class="btn-grande" id="btn-tappa">▶️ Via!</button>
    `);
    collegaCasa();
    parla(`${p.indice === 0 ? 'Ecco il percorso di oggi. Cominciamo!' : ultima ? "Adesso l'ultimo!" : 'Fatto! Adesso:'} ${ora.titolo}.`);
    document.getElementById('btn-tappa').addEventListener('click', () => {
      inPercorso = true;
      ora.avvia();
    });
  }

  function vaiPercorsoFinito() {
    const bravissimo = P().genere === 'f' ? 'Bravissima' : 'Bravissimo';
    const conNome = P().nome ? `${bravissimo} ${P().nome}` : bravissimo;
    render(`
      ${barra('☀️ Percorso di oggi')}
      <div class="festa">
        <div class="coriandoli-festa">${coriandoliFesta()}</div>
        <div class="mascotte-balla">${mascotte('felice', 170, accessoriSbloccati(livelloGlobale(P())), P().accessoriStagione)}</div>
        <h2>Hai finito!</h2>
        <div style="font-size:26px">${testoSicuro(conNome)}!</div>
        <button class="btn-grande" id="btn-fine">🏠 Fine</button>
        <button class="btn-grande secondario" id="btn-altro">🔁 Ancora uno</button>
      </div>
    `);
    collegaCasa();
    parla(`Hai finito il percorso di oggi! ${conNome}!`, { festa: true });
    document.getElementById('btn-fine').addEventListener('click', () => { Voce.zittisci(); vaiHome(); });
    document.getElementById('btn-altro').addEventListener('click', () => {
      P().percorso = componiPercorso();
      salvaProfili();
      vaiPercorso();
    });
  }

  /* ---------- COPIA DI SICUREZZA (area genitori e primo avvio) ---------- */

  // il file scelto va nell'elemento `zona`: riepilogo, poi conferma
  function collegaRipristino(btn, zona, alTermine) {
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = '.txt,.json,text/plain,application/json';
    btn.addEventListener('click', () => { campo.value = ''; campo.click(); });
    campo.addEventListener('change', async () => {
      const file = campo.files[0];
      if (!file) return;
      const g = generazione;
      let copia = null;
      try { if (file.size < 5e6) copia = Copia.leggi(await file.text()); } catch {}
      if (g !== generazione) return;
      if (!copia) { zona.textContent = '❌ Questo file non è una copia di Impara con Me. Il suo nome comincia con «impara-con-me».'; return; }
      const quando = copia.data ? ` del ${copia.data.toLocaleDateString('it-IT')}` : '';
      zona.innerHTML = `
        <p class="nota">Copia${quando}: ${copia.profili.map(p => `<b>${testoSicuro(p.nome || 'Senza nome')}</b> (livello ${livelloGlobale(p)})`).join(', ')}.
          Se un bambino è già più avanti su questo telefono, resta com'è.</p>
        <div class="valori"><button class="btn-valore attivo" id="btn-conferma-ripristino">✅ Ripristina</button></div>`;
      document.getElementById('btn-conferma-ripristino').addEventListener('click', () => {
        const unione = Copia.unisci(profili, copia.profili);
        profili = unione.profili.map(completaProfilo);
        if (!profiloAttivo()) attivoId = profili[0].id;
        salvaProfili();
        alTermine(unione.esito.map(e => `${e.nome || 'Senza nome'}: ${e.cosa}`).join(' · '));
      });
    });
  }

  /* ---------- DETTAGLIO: una cosa sola, grande, con audio ---------- */

  function vaiDettaglio(idModulo, items, indice, indietro) {
    const item = items[indice];
    let contenuto = '';
    let daDire = '';

    if (idModulo === 'numeri') {
      contenuto = `
        <div class="glifone">${item.glyph}</div>
        <div class="conteggio">${Array(item.count).fill(item.emoji).join(' ')}</div>
        <div class="sotto">${mostraTesto(item.say)}</div>`;
      daDire = item.say;
    } else if (idModulo === 'lettere') {
      contenuto = `
        <div class="glifone">${item.glyph} ${item.glyph.toLowerCase()}</div>
        <div class="figura">${item.emoji}</div>
        <div class="sotto">${mostraTesto(item.parola)}</div>`;
      daDire = `${item.suono}. ${item.glyph} come ${item.parola}`;
    } else {
      contenuto = `
        <div class="figura">${item.emoji}</div>
        <div class="glifone parola">${mostraTesto(item.glyph)}</div>`;
      daDire = item.say;
    }
    // il suono di una lettera va detto molto più lento della lettura normale;
    // le parole inglesi si pronunciano con la voce/lingua inglese
    const opzioniDaDire =
      idModulo === 'lettere' ? { rate: RATE_SUONO_LETTERA } :
      idModulo === 'inglese' ? { lingua: 'en' } :
      undefined;

    render(`
      ${barra('')}
      <div class="dettaglio" id="zona-dettaglio">${contenuto}</div>
      <div class="nav-dettaglio">
        <button class="btn-tondo" id="btn-prima" aria-label="Precedente" ${indice === 0 ? 'style="visibility:hidden"' : ''}>⬅️</button>
        <button class="btn-tondo btn-audio" id="btn-ripeti" aria-label="Ascolta di nuovo">🔊</button>
        <button class="btn-tondo" id="btn-dopo" aria-label="Successivo" ${indice === items.length - 1 ? 'style="visibility:hidden"' : ''}>➡️</button>
      </div>
    `);

    collegaCasa();
    parla(daDire, opzioniDaDire);

    document.getElementById('btn-ripeti').addEventListener('click', () => parla(daDire, opzioniDaDire));
    document.getElementById('zona-dettaglio').addEventListener('click', () => parla(daDire, opzioniDaDire));
    const prima = document.getElementById('btn-prima');
    const dopo = document.getElementById('btn-dopo');
    if (indice > 0) prima.addEventListener('click', () => vaiDettaglio(idModulo, items, indice - 1, indietro));
    if (indice < items.length - 1) dopo.addEventListener('click', () => vaiDettaglio(idModulo, items, indice + 1, indietro));
  }

  /* ---------- GIOCO "ASCOLTA E TROVA" ----------
     Nessun tempo limite, nessuna penalità: la risposta sbagliata
     si spegne con dolcezza e si può riprovare subito. */

  function vaiGioco(idModulo, pool, indietro) {
    const attivita = 'trova-' + idModulo;
    const bersaglio = scegliBersaglio(pool, attivita);
    // distrattori insidiosi solo per numeri/lettere (le parole del pool sono già
    // tutte della stessa categoria, quindi "simili" per natura)
    const mappaSimili = idModulo === 'numeri' ? SIMILI_NUMERI : idModulo === 'lettere' ? SIMILI_LETTERE : null;
    const glifoDi = (x) => idModulo === 'lettere' ? x.glyph.toLowerCase() : x.glyph;
    const distrattori = scegliDistrattori(bersaglio, pool, numScelteEffettive(attivita) - 1, {
      simili: distrattoriSimili(attivita) && !!mappaSimili,
      similiDi: (b) => mappaSimili ? (mappaSimili[glifoDi(b)] || []) : [],
      glifoDi,
    });
    const scelte = [bersaglio, ...distrattori].sort(() => Math.random() - 0.5);

    // per le lettere si pronuncia il SUONO (metodo fonematico), non il nome,
    // e molto più lento perché un suono isolato va scandito; per l'inglese
    // si pronuncia solo la parola, con voce inglese (niente cornice "Trova"
    // mescolata nella stessa frase con un'altra lingua)
    const domanda =
      idModulo === 'numeri' ? `Trova il numero ${bersaglio.say}` :
      idModulo === 'lettere' ? bersaglio.suono :
      idModulo === 'inglese' ? bersaglio.say :
      `Trova: ${bersaglio.say}`;
    const opzioniDomanda =
      idModulo === 'lettere' ? { rate: RATE_SUONO_LETTERA } :
      idModulo === 'inglese' ? { lingua: 'en' } :
      undefined;

    const carte = scelte.map(s => {
      if (idModulo === 'numeri') {
        return `<button class="scelta" data-id="${s.id}">${s.glyph}</button>`;
      }
      if (idModulo === 'lettere') {
        return `<button class="scelta" data-id="${s.id}">${mostraTesto(s.glyph)}</button>`;
      }
      // parole: prima solo la parola scritta; la figura è nascosta
      // e compare come aiuto dopo due tentativi sbagliati
      return `<button class="scelta scelta-parola" data-id="${s.id}">
                <span class="figura" hidden>${s.emoji}</span>
                <span class="parola-scritta">${mostraTesto(s.glyph)}</span>
              </button>`;
    }).join('');

    render(`
      ${barra('🎮 Trova!')}
      ${barraLivello()}
      <div class="gioco-domanda">
        <button class="btn-ripeti" id="btn-domanda">🔊 Ascolta</button>
      </div>
      <div class="gioco-scelte ${scelte.length >= 3 ? 'tre' : ''}">${carte}</div>
      <div style="height:16px"></div>
    `);

    collegaCasa();
    parla(domanda, opzioniDomanda);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(domanda, opzioniDomanda));

    let risolto = false;
    let errori = 0;
    app.querySelectorAll('.scelta').forEach(carta => {
      carta.addEventListener('click', () => {
        if (risolto) return;
        if (carta.dataset.id === bersaglio.id) {
          risolto = true;
          const salito = registra('trova-' + idModulo, bersaglio.id, true);
          carta.classList.add('giusta');
          festeggiaMascotte();
          const dopoLode = seguito(salito, () => vaiGioco(idModulo, pool, indietro));
          parlaEPoi(lode(), { festa: true }, dopoLode);
          return;
        }
        errori++;
        let consiglio = incoraggiamento();
        registra('trova-' + idModulo, bersaglio.id, false);
        if (idModulo === 'parole' || idModulo === 'inglese') {
          // nelle parole (italiane e inglesi) la carta sbagliata non si
          // spegne: si riprova, e al terzo tentativo compaiono le figure
          // come aiuto
          carta.classList.add('scossa');
          dopo(500, () => carta.classList.remove('scossa'));
          if (errori >= 2) {
            app.querySelectorAll('.scelta .figura').forEach(f => { f.hidden = false; });
            consiglio += ' Guarda i disegni!';
          }
        } else {
          carta.classList.add('sbagliata');
          carta.disabled = true;
        }
        // finito l'incoraggiamento si ripete la domanda
        parlaEAggiungi(consiglio, () => parla(domanda, opzioniDomanda));
      });
    });
  }

  /* ---------- GIOCO "RIPETI LA PAROLA" (solo Inglese, col microfono) ----------
     Due modi, scelti dal genitore (dispositivo.microfono):
     - 'riascolta': il bambino ripete e riascolta la propria voce accanto a
       quella modello. Funziona ovunque ci sia un microfono e nulla esce
       dal telefono;
     - 'riconosci': il telefono controlla la parola (servizio esterno).
     Se il riconoscimento non risponde si passa da soli a 'riascolta': un
     guasto del telefono non deve mai sembrare un errore del bambino. */

  function modoMicrofono() {
    const m = dispositivo.microfono;
    if (m === 'spento') return 'spento';
    if (m === 'riconosci' && Voce.riconoscimentoAffidabile()) return 'riconosci';
    return Voce.registrazioneDisponibile() ? 'riascolta' : 'spento';
  }

  let guastiRiconoscimento = 0;   // di fila; dopo 2 si cambia modo stabilmente

  function vaiRipeti(cat, modo = modoMicrofono()) {
    const attivita = modo === 'riconosci' ? 'ripeti-inglese' : 'riascolta-inglese';
    const bersaglio = scegliBersaglio(cat.items, attivita);

    render(`
      ${barra(`🎤 ${cat.titolo}`)}
      ${barraLivello()}
      <div class="dettaglio compatto">
        <div class="figura">${bersaglio.emoji}</div>
        <div class="glifone parola">${mostraTesto(bersaglio.glyph)}</div>
      </div>
      <div class="gioco-domanda">
        <button class="btn-ripeti" id="btn-ascolta">🔊 Ascolta</button>
      </div>
      <div class="barra-progresso livello-mic" id="livello-mic"><div class="riempimento" style="width:0%"></div></div>
      <p class="nota stato-ascolto" id="stato-ascolto"></p>
      <div class="ripeti-azioni">
        <div class="ripeti-coppia">
          <button class="btn-grande secondario" id="btn-mia-voce" hidden>▶️ Risenti</button>
          <button class="btn-grande" id="btn-microfono">🎤 Ripeti la parola</button>
        </div>
        <button class="btn-grande" id="btn-avanti" hidden>➡️ Avanti</button>
      </div>
    `);

    collegaCasa();
    const modello = () => parla(bersaglio.say, { lingua: 'en' });
    modello();

    const btnMic = document.getElementById('btn-microfono');
    const btnVoce = document.getElementById('btn-mia-voce');
    const btnAvanti = document.getElementById('btn-avanti');
    const btnAscolta = document.getElementById('btn-ascolta');
    const stato = document.getElementById('stato-ascolto');
    const livello = document.getElementById('livello-mic');
    let risolto = false;
    let prossimo = () => vaiRipeti(cat, modo);
    let ferma = () => {};           // ciò che è in corso: microfono o riascolto
    allUscita(() => ferma());

    const inAscolto = (attivo) => {
      btnMic.classList.toggle('in-ascolto', attivo);
      [btnMic, btnVoce, btnAvanti, btnAscolta].forEach(b => { b.disabled = attivo; });
      livello.classList.toggle('acceso', attivo && modo === 'riascolta');
    };

    // una sola volta per parola
    const premia = () => {
      if (risolto) return false;
      risolto = true;
      const salito = registra(attivita, bersaglio.id, true);
      if (salito) prossimo = () => vaiLivelloSuperato(() => vaiRipeti(cat, modo), livelloGlobale(P()));
      festeggiaMascotte();
      return true;
    };

    const spiega = (testoScritto, testoParlato) => {
      stato.textContent = testoScritto;
      parla(testoParlato || incoraggiamento());
    };

    const senzaPermesso = () => {
      stato.textContent = '🚫 Il microfono non è permesso. Un adulto può attivarlo nelle impostazioni del telefono.';
    };

    /* --- ripeti e riascolta --- */
    let miaTraccia = null;
    const riascolta = (alFine) => {
      ferma();
      ferma = Voce.riproduci(miaTraccia, alFine && sePresente(alFine));
    };

    function ascoltaERegistra() {
      inAscolto(true);
      stato.textContent = '🎙️ Un attimo...';
      ferma = Voce.registra({
        suInizio: () => { stato.textContent = '👂 Parla adesso!'; },
        suLivello: (l) => { livello.firstElementChild.style.width = Math.round(l * 100) + '%'; },
        suEsito: (esito) => {
          inAscolto(false);
          if (esito.tipo === 'permesso') { senzaPermesso(); return; }
          if (esito.tipo === 'silenzio') { spiega('Non ho sentito. Avvicinati e riprova!', 'Avvicinati e riprova!'); return; }
          if (esito.tipo !== 'voce') { spiega('Il microfono non è partito. Tocca ancora!', 'Tocca ancora!'); return; }
          miaTraccia = esito.traccia;
          stato.textContent = '👂 Questa è la tua voce!';
          livello.classList.add('finito');
          btnVoce.hidden = false;
          btnAvanti.hidden = false;
          btnMic.textContent = '🎤 Ancora';
          btnMic.classList.add('secondario');
          // un istante perché il telefono torni al volume normale
          dopo(350, () => riascolta(() => { if (premia()) parla(lode(), { festa: true }); }));
        },
      });
    }

    /* --- riconoscimento --- */
    function ascoltaERiconosci() {
      inAscolto(true);
      stato.textContent = '👂 Parla adesso!';
      ferma = Voce.riconosci({
        lingua: 'en-GB',
        accetta: (t) => pronunciaRiconosciuta(t, bersaglio.say),
        suEsito: (esito) => {
          inAscolto(false);
          if (esito.tipo === 'giusto' || esito.tipo === 'diverso') guastiRiconoscimento = 0;
          if (esito.tipo === 'giusto') {
            stato.textContent = '';
            btnMic.disabled = true;
            premia();
            parlaEPoi(lode(), { festa: true }, () => prossimo());
          } else if (esito.tipo === 'diverso') {
            registra(attivita, bersaglio.id, false);
            spiega(`Ho sentito: "${esito.testo}"`);
          } else if (esito.tipo === 'silenzio') {
            spiega('Non ho sentito. Avvicinati e riprova!', 'Avvicinati e riprova!');
          } else if (Voce.registrazioneDisponibile()) {
            if (esito.tipo === 'guasto' && ++guastiRiconoscimento >= 2) {
              dispositivo.microfono = 'riascolta';
              salvaDispositivo();
            }
            vaiRipeti(cat, 'riascolta');
          } else if (esito.tipo === 'permesso') {
            senzaPermesso();
          } else {
            spiega('Il telefono non risponde, riprova più tardi.');
          }
        },
      });
    }

    btnAscolta.addEventListener('click', () => { ferma(); modello(); });
    btnVoce.addEventListener('click', () => riascolta());
    btnAvanti.addEventListener('click', () => { ferma(); prossimo(); });
    btnMic.addEventListener('click', () => {
      ferma();
      if (modo === 'riconosci') { if (!risolto) ascoltaERiconosci(); }
      else ascoltaERegistra();
    });
  }

  /* ---------- PROVA VOCE E MICROFONO (area genitori) ----------
     Tre prove separate, ognuna avviata da un tocco (iPhone lo pretende),
     e un riassunto da copiare per chi deve capire il problema. */

  let versioneApp = 'non installata';
  async function leggiVersione() {
    try {
      const chiave = (await caches.keys()).filter(c => c.startsWith('impara-')).pop();
      if (chiave) versioneApp = chiave.replace('impara-', '');
    } catch {}
  }

  function vaiDiagnosticaVoce() {
    const prova = (id, titolo, pulsante) => `
      <div class="opzione">
        <div class="etichetta">${titolo}</div>
        <div class="valori"><button class="btn-valore" id="btn-${id}">${pulsante}</button></div>
        <p class="nota diagnosi" id="esito-${id}"></p>
      </div>`;

    render(`
      ${barra('🔬 Prova')}
      <div class="genitori">
        ${prova('prova-voce', '1. La voce dell\'app', '🔊 Fai parlare Gino')}
        ${Voce.registrazioneDisponibile() ? prova('prova-mic', '2. Il microfono', '🎙️ Registra e riascolta') : ''}
        ${Voce.riconoscimentoAffidabile() ? `
          ${prova('prova-ricon', '3. Il riconoscimento delle parole', '🎤 Di\' «baby»')}
          <p class="nota">Solo in questa prova la voce viene inviata a Google o Apple.</p>` : ''}
        <div class="opzione">
          <div class="etichetta">Se qualcosa non va</div>
          <p class="nota">Copia il risultato e invialo a chi ti aiuta con l'app.</p>
          <div class="valori"><button class="btn-valore" id="btn-copia">📋 Copia il risultato</button></div>
          <p class="nota diagnosi" id="riassunto"></p>
        </div>
      </div>
    `);
    collegaCasa();
    leggiVersione();

    let ferma = () => {};
    allUscita(() => ferma());
    const risultati = {};
    const collega = (id, avvia) => {
      const btn = document.getElementById('btn-' + id);
      if (!btn) return;
      const el = document.getElementById('esito-' + id);
      btn.addEventListener('click', () => {
        ferma();
        btn.disabled = true;
        const scrivi = (testo) => { el.textContent = testo; };
        const fine = sePresente(() => { btn.disabled = false; });
        avvia(scrivi, (breve, testo) => { risultati[id] = breve; scrivi(testo); fine(); });
      });
    };

    collega('prova-voce', (scrivi, concludi) => {
      if (!dispositivo.audio) { concludi('spenta', '🔇 La voce è spenta nelle impostazioni: riaccendila con «Voce → Accesa».'); return; }
      scrivi('Sta parlando...');
      const prima = Voce.stato().fallimenti;
      parla('Ciao! Sono Gino. Mi senti?', { alFine: (interrotta) => {
        const s = Voce.stato();
        if (interrotta) { concludi('interrotta', 'Prova interrotta: tocca di nuovo.'); return; }
        if (!s.disponibile || s.fallimenti > prima) {
          concludi('non parte', '❌ Il telefono non pronuncia la frase. Chiudi del tutto l\'app e riaprila; se non basta, riavvia il telefono. Controlla anche che ci sia una voce italiana (su iPhone: Impostazioni → Accessibilità → Contenuto letto → Voci).');
        } else {
          concludi('ok', `✅ Il telefono dice di aver parlato (voce: ${s.ultimaVoce}). Se non hai sentito nulla, alza il volume mentre Gino parla, togli il silenzioso e controlla che non siano collegate cuffie Bluetooth.`);
        }
      } });
    });

    collega('prova-mic', (scrivi, concludi) => {
      scrivi('🎙️ Un attimo...');
      ferma = Voce.registra({
        suInizio: () => scrivi('👂 Di\' qualcosa adesso!'),
        suEsito: (e) => {
          if (e.tipo === 'voce') {
            scrivi('▶️ Questa è la registrazione...');
            dopo(350, () => { ferma = Voce.riproduci(e.traccia, sePresente(() => concludi('ok', '✅ Il microfono funziona: «Ripeti la parola → Riascolta» si può usare.'))); });
          } else if (e.tipo === 'permesso') {
            concludi('permesso negato', '❌ Il microfono non è permesso. Su iPhone: Impostazioni → App → Safari → Microfono → Consenti, poi riapri l\'app.');
          } else if (e.tipo === 'silenzio') {
            concludi('silenzio', '⚠️ Il microfono è acceso ma non si sente nessuna voce. Parla più vicino e riprova.');
          } else {
            concludi(`guasto (${e.dettaglio})`, `❌ Il microfono non è partito (${e.dettaglio}). Chiudi le altre app che lo usano e riprova.`);
          }
        },
      });
    });

    collega('prova-ricon', (scrivi, concludi) => {
      scrivi('👂 Di\' «baby» adesso!');
      ferma = Voce.riconosci({
        lingua: 'en-GB',
        accetta: (t) => pronunciaRiconosciuta(t, 'baby'),
        suEsito: (e) => {
          if (e.tipo === 'giusto' || e.tipo === 'diverso') concludi(`ok (${e.testo})`, `✅ Funziona. Ho capito: "${e.testo}"`);
          else if (e.tipo === 'silenzio') concludi('silenzio', '⚠️ Non è arrivata nessuna parola. Parla più vicino e riprova.');
          else concludi(e.tipo === 'permesso' ? 'permesso negato' : `guasto (${e.dettaglio})`,
            '❌ Su questo telefono il riconoscimento non risponde. Usa «Riascolta», che funziona senza.' +
            (Voce.stato().suIPhone ? ' (Su iPhone richiede anche Impostazioni → Generali → Tastiera → Abilita dettatura.)' : ''));
        },
      });
    });

    document.getElementById('btn-copia').addEventListener('click', async () => {
      const s = Voce.stato();
      const nomi = { 'prova-voce': 'voce', 'prova-mic': 'microfono', 'prova-ricon': 'riconoscimento' };
      const testo = [
        `Impara con Me ${versioneApp}`,
        ...Object.keys(nomi).map(k => `${nomi[k]}: ${risultati[k] || 'non provato'}`),
        `voci italiane: ${s.vociItaliane}, usata: ${s.ultimaVoce || 'nessuna'}`,
        `aperta da: ${s.installata ? 'schermata Home' : 'browser'}`,
        navigator.userAgent,
      ].join('\n');
      const el = document.getElementById('riassunto');
      el.style.whiteSpace = 'pre-wrap';
      el.textContent = testo;
      try { await navigator.clipboard.writeText(testo); el.textContent = '✅ Copiato!\n' + testo; } catch {}
    });
  }

  // coriandoli sparsi (posizione/ritardo/durata casuali) che cadono per
  // tutta la schermata di livello superato, più ricchi del vecchio blocco fisso
  function coriandoliFesta() {
    const simboli = ['🎉', '⭐', '✨', '🎊', '💛'];
    let html = '';
    for (let i = 0; i < 14; i++) {
      const sinistra = Math.round(Math.random() * 100);
      const ritardo = (Math.random() * 0.6).toFixed(2);
      const durata = (1.6 + Math.random() * 1.2).toFixed(2);
      html += `<span class="coriandolo-festa" style="left:${sinistra}%;animation-delay:${ritardo}s;animation-duration:${durata}s">${casuale(simboli)}</span>`;
    }
    return html;
  }

  /* Sostituisce le vecchie "5 stelle": Gino balla e mostra tutti gli
     accessori sbloccati finora; se questo livello ne ha appena sbloccato
     uno nuovo, un piccolo annuncio in più. */
  function vaiLivelloSuperato(riparti, livello) {
    const bravissimo = P().genere === 'f' ? 'Bravissima' : 'Bravissimo';
    const conNome = P().nome ? `${bravissimo} ${P().nome}` : bravissimo;
    const nuovoAccessorio = accessorioAlLivello(livello);
    render(`
      ${barra('')}
      <div class="festa">
        <div class="coriandoli-festa">${coriandoliFesta()}</div>
        <div class="mascotte-balla">${mascotte('felice', 190, accessoriSbloccati(livello), P().accessoriStagione)}</div>
        <h2>Livello ${livello}!</h2>
        <div style="font-size:26px">${testoSicuro(conNome)}!</div>
        ${nuovoAccessorio ? `<div class="sbloccato">🎁 Hai sbloccato: ${nuovoAccessorio.etichetta}!</div>` : ''}
        <button class="btn-grande" id="btn-ancora">${inPercorso ? '➡️ Avanti' : '🎮 Gioca ancora'}</button>
        <button class="btn-grande secondario" id="btn-fine">🏠 Basta così</button>
      </div>
    `);

    collegaCasa();
    const fraseSblocco = nuovoAccessorio ? ` Hai sbloccato: ${nuovoAccessorio.etichetta}!` : '';
    parla(`${conNome}! Livello ${livello}!${fraseSblocco} Evviva!`, { festa: true });
    document.getElementById('btn-ancora').addEventListener('click', riparti);
    document.getElementById('btn-fine').addEventListener('click', () => { Voce.zittisci(); vaiHome(); });
  }

  /* ---------- GIOCO "COMPLETA LA PAROLA" ----------
     Una parola con una lettera nascosta: si ascolta la parola
     e si sceglie la lettera che manca. */

  function tutteLeParole() {
    return DATA.parole.categorie.flatMap(cat => cat.items);
  }

  function vaiGiocoParola() {
    const parola = scegliBersaglio(tutteLeParole(), 'completa-parola');
    const lettere = parola.glyph.split('');
    // si nasconde solo una lettera "semplice" (niente accentate)
    const indiciValidi = lettere
      .map((l, i) => ({ l: l.toLowerCase(), i }))
      .filter(x => 'abcdefghilmnopqrstuvz'.includes(x.l))
      .map(x => x.i);
    // adattiva: si buca la lettera in cui il bambino è più debole
    let buco;
    if (P().adattiva) {
      buco = indiciValidi.reduce((peggio, i) =>
        padronanza('completa', lettere[i].toLowerCase()) < padronanza('completa', lettere[peggio].toLowerCase()) ? i : peggio,
        indiciValidi[0]);
    } else {
      buco = casuale(indiciValidi);
    }
    const letteraGiusta = lettere[buco].toLowerCase();

    const alfabeto = DATA.lettere.items.map(x => x.glyph.toLowerCase());
    const simili = distrattoriSimili('completa');
    const distrattori = [];
    // ai livelli alti si preferiscono lettere facili da confondere
    if (simili) {
      const set = (SIMILI_LETTERE[letteraGiusta] || []).filter(l => l !== letteraGiusta);
      for (const l of set.sort(() => Math.random() - 0.5)) {
        if (distrattori.length < numScelteEffettive('completa') - 1 && !distrattori.includes(l)) distrattori.push(l);
      }
    }
    while (distrattori.length < numScelteEffettive('completa') - 1) {
      const d = casuale(alfabeto);
      if (d !== letteraGiusta && !distrattori.includes(d)) distrattori.push(d);
    }
    const scelte = [letteraGiusta, ...distrattori].sort(() => Math.random() - 0.5);

    const tessere = lettere.map((l, i) =>
      i === buco
        ? `<span class="tessera buco" id="tessera-buco">?</span>`
        : `<span class="tessera">${mostraTesto(l)}</span>`
    ).join('');

    const carte = scelte.map(l =>
      `<button class="scelta" data-lettera="${l}">${mostraTesto(l)}</button>`
    ).join('');

    render(`
      ${barra('🧩 Completa')}
      ${barraLivello()}
      <div class="parola-zona">
        <div class="parola-figura">${parola.emoji}</div>
        <div class="parola-tessere">${tessere}</div>
        <button class="btn-ripeti" id="btn-domanda">🔊 Ascolta</button>
      </div>
      <div class="gioco-scelte ${scelte.length >= 3 ? 'tre' : ''}">${carte}</div>
      <div style="height:16px"></div>
    `);

    collegaCasa();
    parla(parola.say);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(parola.say));

    let risolto = false;
    app.querySelectorAll('.scelta').forEach(carta => {
      carta.addEventListener('click', () => {
        if (risolto) return;
        if (carta.dataset.lettera === letteraGiusta) {
          risolto = true;
          carta.classList.add('giusta');
          const tessera = document.getElementById('tessera-buco');
          tessera.textContent = mostraTesto(letteraGiusta);
          tessera.classList.add('riempita');
          festeggiaMascotte();
          const salito = registra('completa', letteraGiusta, true);
          const dopoLode = seguito(salito, () => vaiGiocoParola());
          parlaEPoi(`${lode()} ${parola.say}!`, { festa: true }, dopoLode);
        } else {
          registra('completa', letteraGiusta, false);
          carta.classList.add('sbagliata');
          carta.disabled = true;
          parlaEAggiungi(incoraggiamento(), () => parla(parola.say));
        }
      });
    });
  }

  /* ---------- SCRIVI: dettato di lettere e numeri ----------
     La voce detta, il bambino scrive col dito sulla lavagna.
     Aiuti progressivi: se non riesce compare la traccia grigia
     da ricalcare, e i controlli diventano via via più generosi.
     Raggiungibile da "Scrivi i Numeri" (dentro Matematica) e "Scrivi le
     Lettere" (dentro Italiano), entrambi chiamano vaiDettato(idModulo)
     direttamente. */

  const FONTE_SCRITTURA = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';

  /* Confronta il disegno del bambino con la forma del glifo.
     Il disegno viene prima riportato (spostato e scalato) sulla sagoma,
     così non importa DOVE e QUANTO GRANDE ha scritto; poi si misurano
     le distanze punto-per-punto in entrambe le direzioni:
     - precisione: quanta scrittura sta vicino alla forma giusta
     - copertura:  quanta forma giusta è stata effettivamente ripassata
     - eccesso:    tratto troppo lungo = scarabocchio, non scrittura */
  function valutaScrittura(tratti, glifo, tentativi) {
    // ricampiona i tratti a passo fisso e misura la lunghezza totale
    const inchiostro = [];
    let lunghezza = 0;
    for (const tratto of tratti) {
      for (let i = 0; i < tratto.length; i++) {
        if (i === 0) { inchiostro.push(tratto[i]); continue; }
        const [x0, y0] = tratto[i - 1];
        const [x1, y1] = tratto[i];
        const d = Math.hypot(x1 - x0, y1 - y0);
        lunghezza += d;
        const n = Math.max(1, Math.floor(d / 4));
        for (let k = 1; k <= n; k++) {
          inchiostro.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]);
        }
      }
    }
    if (inchiostro.length < 12) return { ok: false, pochiPunti: true };

    // sagoma del glifo
    const W = 220, H = 280;
    const tela = document.createElement('canvas');
    tela.width = W; tela.height = H;
    const ctx = tela.getContext('2d');
    ctx.font = `bold 190px ${FONTE_SCRITTURA}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glifo, W / 2, H / 2);
    const dati = ctx.getImageData(0, 0, W, H).data;
    const sagoma = [];
    for (let y = 0; y < H; y += 3) {
      for (let x = 0; x < W; x += 3) {
        if (dati[(y * W + x) * 4 + 3] > 40) sagoma.push([x, y]);
      }
    }

    const bbox = (pts) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of pts) {
        if (x < x0) x0 = x; if (y < y0) y0 = y;
        if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
      return { x0, y0, w: Math.max(x1 - x0, 4), h: Math.max(y1 - y0, 4) };
    };
    const boxS = bbox(sagoma);
    const boxI = bbox(inchiostro);
    const scala = Math.min(boxS.w / boxI.w, boxS.h / boxI.h);
    const norm = inchiostro.map(([x, y]) => [
      boxS.x0 + boxS.w / 2 + (x - boxI.x0 - boxI.w / 2) * scala,
      boxS.y0 + boxS.h / 2 + (y - boxI.y0 - boxI.h / 2) * scala,
    ]);

    // griglie spaziali per cercare i punti vicini in fretta
    const cella = 8;
    const inGriglia = (pts) => {
      const g = new Map();
      for (const p of pts) {
        const k = ((p[0] / cella) | 0) + ',' + ((p[1] / cella) | 0);
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(p);
      }
      return g;
    };
    const cerca = (griglia, [x, y], raggio) => {
      const r = Math.ceil(raggio / cella);
      const cx = (x / cella) | 0, cy = (y / cella) | 0;
      for (let gx = cx - r; gx <= cx + r; gx++) {
        for (let gy = cy - r; gy <= cy + r; gy++) {
          const lista = griglia.get(gx + ',' + gy);
          if (!lista) continue;
          for (const [px, py] of lista) {
            if ((px - x) ** 2 + (py - y) ** 2 <= raggio * raggio) return true;
          }
        }
      }
      return false;
    };

    const TOLLERANZA_PRECISIONE = 8;   // quanto può sbordare il tratto
    const TOLLERANZA_COPERTURA = 14;   // metà spessore del glifo + un po' di gioco

    const grigliaSagoma = inGriglia(sagoma);
    let vicini = 0;
    for (const p of norm) if (cerca(grigliaSagoma, p, TOLLERANZA_PRECISIONE)) vicini++;
    const precisione = vicini / norm.length;

    const grigliaInchiostro = inGriglia(norm);
    let coperti = 0;
    for (const p of sagoma) if (cerca(grigliaInchiostro, p, TOLLERANZA_COPERTURA)) coperti++;
    const copertura = coperti / sagoma.length;

    // invasione: quanta parte delle zone VUOTE dentro la cornice del glifo
    // (i buchi della O, gli angoli liberi) è stata toccata dall'inchiostro.
    // La scrittura vera non le tocca; righe e riempimenti sì.
    const vuoti = [];
    for (let y = boxS.y0; y <= boxS.y0 + boxS.h; y += 6) {
      for (let x = boxS.x0; x <= boxS.x0 + boxS.w; x += 6) {
        if (!cerca(grigliaSagoma, [x, y], 12)) vuoti.push([x, y]);
      }
    }
    let vuotiToccati = 0;
    for (const p of vuoti) if (cerca(grigliaInchiostro, p, 8)) vuotiToccati++;
    const invasione = vuoti.length ? vuotiToccati / vuoti.length : 0;

    // tratto molto più lungo dello scheletro del glifo = scarabocchio
    const scheletro = (sagoma.length * 9) / 24;
    const eccesso = (lunghezza * scala) / Math.max(scheletro, 1);

    // soglie via via più generose ad ogni tentativo (mai frustrare),
    // ma l'eccesso resta sempre un limite: la scrittura vera è un tratto
    // solo, poco più lungo dello scheletro; le righe che riempiono la
    // lavagna lo superano sempre
    const soglie = tentativi === 0 ? [0.80, 0.80] : tentativi === 1 ? [0.70, 0.70] : [0.65, 0.65];
    const ok = precisione >= soglie[0] && copertura >= soglie[1] && eccesso <= 2.5 && invasione <= 0.35;
    return { ok, precisione, copertura, eccesso, invasione };
  }

  function vaiDettato(idModulo) {
    const item = scegliBersaglio(DATA[idModulo].items, 'scrivi-' + idModulo);
    const glifo = idModulo === 'lettere' ? mostraTesto(item.glyph) : item.glyph;
    // si pronuncia SOLO la lettera o il numero, senza frasi intorno;
    // per le lettere si usa il SUONO (metodo fonematico), non il nome,
    // e molto più lento perché un suono isolato va scandito
    const parlato = idModulo === 'lettere' ? item.suono : item.say;
    const opzioniParlato = idModulo === 'lettere' ? { rate: RATE_SUONO_LETTERA } : undefined;

    render(`
      ${barra(idModulo === 'lettere' ? '✍️ Scrivi le Lettere' : '✍️ Scrivi i Numeri')}
      ${barraLivello()}
      <div class="gioco-domanda" style="margin-bottom:12px">
        <button class="btn-ripeti" id="btn-domanda">🔊 Ascolta</button>
      </div>
      <div class="lavagna">
        <div class="guida" id="guida" aria-hidden="true">${glifo}</div>
        <canvas id="lavagna-canvas"></canvas>
      </div>
      <div class="dettato-bottoni">
        <button class="btn-tondo" id="btn-cancella" aria-label="Cancella e riprova">🗑️</button>
        <button class="btn-fatto" id="btn-fatto">✅ Fatto!</button>
        <button class="btn-tondo" id="btn-aiuto" aria-label="Mostra la traccia da ricalcare">💡</button>
      </div>
    `);

    collegaCasa();
    parla(parlato, opzioniParlato);
    document.getElementById('btn-domanda').addEventListener('click', () => parla(parlato, opzioniParlato));

    /* --- lavagna: disegno col dito --- */
    const canvas = document.getElementById('lavagna-canvas');
    const ctx = canvas.getContext('2d');
    const rett = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rett.width * dpr;
    canvas.height = rett.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = '#4a90d9';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let tratti = [];
    let trattoCorrente = null;

    const posizione = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      trattoCorrente = [posizione(e)];
      tratti.push(trattoCorrente);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!trattoCorrente) return;
      const p = posizione(e);
      const prima = trattoCorrente[trattoCorrente.length - 1];
      trattoCorrente.push(p);
      ctx.beginPath();
      ctx.moveTo(prima[0], prima[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    });
    const fineTratto = () => { trattoCorrente = null; };
    canvas.addEventListener('pointerup', fineTratto);
    canvas.addEventListener('pointercancel', fineTratto);

    const pulisci = () => {
      tratti = [];
      trattoCorrente = null;
      ctx.clearRect(0, 0, rett.width, rett.height);
    };

    const guida = document.getElementById('guida');
    const mostraAiuto = (forte) => {
      guida.classList.add('visibile');
      if (forte) guida.classList.add('forte');
    };

    document.getElementById('btn-cancella').addEventListener('click', pulisci);
    document.getElementById('btn-aiuto').addEventListener('click', () => {
      mostraAiuto(false);
      parlaEAggiungi('Ricalca con il dito.', () => parla(parlato, opzioniParlato));
    });

    /* --- controllo con aiuti progressivi --- */
    let tentativi = 0;
    let risolto = false;

    document.getElementById('btn-fatto').addEventListener('click', () => {
      if (risolto) return;
      const esito = valutaScrittura(tratti, glifo, tentativi);
      window.__ultimoEsito = esito; // per diagnosi e test automatici

      if (esito.ok) {
        risolto = true;
        festeggiaMascotte();
        const salito = registra('scrivi-' + idModulo, item.id, true);
        const dopoLode = seguito(salito, () => vaiDettato(idModulo));
        parlaEPoi(`${lode()} ${parlato}!`, { festa: true }, dopoLode);
        return;
      }

      tentativi++;
      if (esito.pochiPunti) {
        mostraAiuto(tentativi >= 2);
        parla('Scrivi qui, bello grande!');
        return;
      }
      registra('scrivi-' + idModulo, item.id, false);
      // primo aiuto: compare la traccia grigia; poi diventa più scura
      mostraAiuto(tentativi >= 2);
      pulisci();
      parlaEAggiungi(tentativi === 1 ? 'Quasi! Ricalca la traccia grigia.' : 'Prova ancora, segui la traccia.',
        () => parla(parlato, opzioniParlato));
    });
  }

  /* ---------- AREA GENITORI ---------- */

  function vaiGenitori(avviso = '') {
    const opzione = (titolo, nome, valori, nota = '') => `
      <div class="opzione">
        <div class="etichetta">${titolo}</div>
        ${nota ? `<p class="nota">${nota}</p>` : ''}
        <div class="valori">
          ${valori.map(v => `
            <button class="btn-valore ${v.attivo ? 'attivo' : ''}" data-opzione="${nome}" data-valore="${v.valore}">
              ${v.testo}
            </button>`).join('')}
        </div>
      </div>`;

    // elenco dei bambini: si tocca per rendere attivo, ✏️ per modificare
    const listaBambini = profili.map(p => {
      const faccia = p.genere === 'f' ? '👧' : '👦';
      const attivo = p.id === attivoId;
      return `
        <div class="riga-profilo ${attivo ? 'attivo' : ''}">
          <button class="btn-profilo" data-scegli="${p.id}">
            <span class="faccia">${faccia}</span>
            <span class="nome-profilo">${testoSicuro(p.nome || 'Senza nome')}</span>
            ${attivo ? '<span class="spunta">✓</span>' : ''}
          </button>
          <button class="btn-valore piccolo" data-modifica="${p.id}" aria-label="Modifica ${testoSicuro(p.nome)}">✏️</button>
        </div>`;
    }).join('');

    render(`
      ${barra('⚙️ Genitori')}
      <div class="genitori">
        <p class="nota">Impostazioni per adattare l'app al bambino. Questa pagina si apre solo tenendo premuto l'ingranaggio per 2 secondi.</p>

        <div class="opzione">
          <div class="etichetta">Bambini</div>
          <p class="nota">Tocca un nome per farlo giocare. Ogni bambino ha i suoi progressi.</p>
          <div class="lista-profili">${listaBambini}</div>
          <div class="valori"><button class="btn-valore" id="btn-nuovo-bambino">➕ Aggiungi bambino</button></div>
        </div>

        ${bloccoProgressi()}

        <div class="opzione">
          <div class="etichetta">☀️ Percorso di oggi</div>
          <p class="nota">Sei esercizi brevi al giorno, scelti soprattutto dove c'è più bisogno. Scegli da quali materie prenderli.</p>
          <div class="valori">${MATERIE.map(m => `
            <button class="btn-valore ${materiePercorso().includes(m.id) ? 'attivo' : ''}" data-materia="${m.id}">${m.testo}</button>`).join('')}
          </div>
        </div>

        <div class="opzione">
          <div class="etichetta">💾 Copia di sicurezza</div>
          <p class="nota">I progressi sono solo su questo telefono. Salva una copia (nomi e progressi di tutti i bambini) in un posto sicuro, o per passare a un altro telefono.
            ${dispositivo.ultimaCopia ? `Ultima copia: ${testoSicuro(dispositivo.ultimaCopia)}.` : ''}</p>
          <div class="valori">
            <button class="btn-valore" id="btn-salva-copia">💾 Salva una copia</button>
            <button class="btn-valore" id="btn-ripristina">📂 Ripristina</button>
          </div>
          <div id="zona-ripristino" class="nota">${testoSicuro(avviso)}</div>
        </div>

        ${opzione('Difficoltà adattiva (si regola da sola)', 'adattiva', [
          { testo: '✨ Attiva', valore: 'true', attivo: P().adattiva },
          { testo: '✋ Manuale', valore: 'false', attivo: !P().adattiva },
        ])}
        ${P().adattiva ? '' : opzione('Scelte nel gioco (meno scelte = più facile)', 'numScelte', [
          { testo: '2 scelte', valore: '2', attivo: P().numScelte === 2 },
          { testo: '3 scelte', valore: '3', attivo: P().numScelte === 3 },
        ])}
        ${opzione('Scrittura di lettere e parole', 'maiuscole', [
          { testo: 'MAIUSCOLE', valore: 'true', attivo: P().maiuscole },
          { testo: 'minuscole', valore: 'false', attivo: !P().maiuscole },
        ])}
        ${opzione('Velocità della voce', 'velocita', [
          { testo: '🐢 Lenta', valore: '0.5', attivo: dispositivo.velocita <= 0.6 },
          { testo: '🐇 Normale', valore: '0.7', attivo: dispositivo.velocita > 0.6 },
        ])}
        ${opzione('Voce', 'audio', [
          { testo: '🔊 Accesa', valore: 'true', attivo: dispositivo.audio },
          { testo: '🔇 Spenta', valore: 'false', attivo: !dispositivo.audio },
        ])}
        ${opzione('Suoni di festa', 'suoni', [
          { testo: '🎵 Accesi', valore: 'true', attivo: dispositivo.suoni },
          { testo: '🔕 Spenti', valore: 'false', attivo: !dispositivo.suoni },
        ])}
        ${Voce.registrazioneDisponibile() || Voce.riconoscimentoAffidabile() ? opzione('Microfono: «Ripeti la parola» (Inglese)', 'microfono', [
          { testo: '🔇 Spento', valore: 'spento', attivo: modoMicrofono() === 'spento' },
          ...(Voce.registrazioneDisponibile() ? [{ testo: '🎙️ Riascolta', valore: 'riascolta', attivo: modoMicrofono() === 'riascolta' }] : []),
          ...(Voce.riconoscimentoAffidabile() ? [{ testo: '🎤 Riconosci', valore: 'riconosci', attivo: modoMicrofono() === 'riconosci' }] : []),
        ], `<b>Riascolta</b>: il bambino ripete la parola e riascolta la sua voce. La registrazione resta sul telefono e sparisce subito.
          ${Voce.riconoscimentoAffidabile()
            ? '<br><b>Riconosci</b>: il telefono controlla se la parola è giusta. La voce viene inviata a Google o Apple: attivalo solo se sei d’accordo.'
            : ''}`) : ''}
        <div class="opzione">
          <div class="etichetta">Qualcosa non si sente?</div>
          <div class="valori"><button class="btn-valore" id="btn-diagnostica-voce">🔬 Prova voce e microfono</button></div>
        </div>
        <p class="nota" id="versione-app"></p>
      </div>
    `);

    collegaCasa();
    document.getElementById('btn-diagnostica-voce').addEventListener('click', () => vaiDiagnosticaVoce());
    const scriviVersione = sePresente(() => { document.getElementById('versione-app').textContent = `Versione: ${versioneApp}`; });
    leggiVersione().then(scriviVersione);

    // le impostazioni di difficoltà sono del BAMBINO; voce/suoni/microfono del dispositivo
    app.querySelectorAll('.opzione .btn-valore[data-opzione]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nome = btn.dataset.opzione;
        const valore = btn.dataset.valore;
        if (nome === 'numScelte') { P().numScelte = Number(valore); salvaProfili(); }
        else if (nome === 'adattiva') { P().adattiva = valore === 'true'; salvaProfili(); }
        else if (nome === 'maiuscole') { P().maiuscole = valore === 'true'; salvaProfili(); }
        else if (nome === 'velocita') { dispositivo.velocita = Number(valore); salvaDispositivo(); }
        else if (nome === 'audio') { dispositivo.audio = valore === 'true'; salvaDispositivo(); }
        else if (nome === 'suoni') { dispositivo.suoni = valore === 'true'; salvaDispositivo(); }
        else if (nome === 'microfono') { dispositivo.microfono = valore; salvaDispositivo(); }
        vaiGenitori();
      });
    });

    app.querySelectorAll('[data-materia]').forEach(btn => btn.addEventListener('click', () => {
      const attive = materiePercorso();
      const m = btn.dataset.materia;
      const nuove = attive.includes(m) ? attive.filter(x => x !== m) : [...attive, m];
      if (!nuove.length) return;   // almeno una materia
      P().percorsoMaterie = nuove;
      // un percorso non ancora cominciato si ricompone con la nuova scelta
      const oggi = percorsoDiOggi();
      if (oggi && !oggi.indice && !oggi.giri) P().percorso = null;
      salvaProfili();
      btn.classList.toggle('attivo');
    }));

    const zona = document.getElementById('zona-ripristino');
    document.getElementById('btn-salva-copia').addEventListener('click', async () => {
      const g = generazione;
      const esito = await Copia.salva(Copia.crea(profili));
      if (esito !== 'annullata') {
        dispositivo.ultimaCopia = new Date().toLocaleDateString('it-IT');
        salvaDispositivo();
      }
      if (g !== generazione) return;
      zona.textContent = { condivisa: '✅ Copia creata.', scaricata: '✅ Copia scaricata: la trovi tra i file scaricati.', annullata: 'Copia non salvata.' }[esito];
    });
    collegaRipristino(document.getElementById('btn-ripristina'), zona, (riepilogo) => vaiGenitori(`✅ Fatto. ${riepilogo}`));

    // scegli quale bambino gioca
    app.querySelectorAll('[data-scegli]').forEach(btn => {
      btn.addEventListener('click', () => {
        attivoId = btn.dataset.scegli;
        salvaProfili();
        vaiGenitori();
      });
    });
    app.querySelectorAll('[data-modifica]').forEach(btn => {
      btn.addEventListener('click', () => vaiProfiloForm({ idModifica: btn.dataset.modifica }));
    });
    document.getElementById('btn-nuovo-bambino').addEventListener('click', () => vaiProfiloForm({}));

    conConferma(document.getElementById('btn-azzera'), () => {
      const prof = profiloAttivo();
      if (prof) { prof.statistiche = {}; salvaProfili(); }
      vaiGenitori();
    });
  }

  /* Riepilogo dei progressi per l'area genitori: totali e dettaglio
     per attività, con la percentuale di risposte corrette. */
  const ETICHETTE_ATTIVITA = {
    'trova-numeri': '🎮 Trova numeri',
    'trova-lettere': '🎮 Trova lettere',
    'trova-parole': '🎮 Trova parole',
    'completa': '🧩 Completa la parola',
    'scrivi-numeri': '✍️ Scrivi numeri',
    'scrivi-lettere': '✍️ Scrivi lettere',
    'forme': '🔷 Forme e figure',
    'problemi': '➕ Problemi',
    'linea': '🎚️ Linea dei numeri',
    'sillabe-b': '🧩 Sillabe B',
    'sillabe-c': '🧩 Sillabe C',
    'sillabe-f': '🧩 Sillabe F',
    'sillabe-m': '🧩 Sillabe M',
    'sillabe-s': '🧩 Sillabe S',
    'trova-inglese': '🇬🇧 Trova inglese',
    'ripeti-inglese': '🎤 Ripeti in inglese',
    'riascolta-inglese': '🎙️ Ripeti e riascolta',
    'scienze-cibo': '🍽️ Dai da mangiare',
    'scienze-dieta': '🥩 Cosa mangiano',
    'scienze-nascita': '🥚 Come nascono',
    'scienze-scheletro': '🦴 Vertebrati e invertebrati',
    'orologio': "🕐 L'orologio",
    'giorni': '📅 I giorni',
    'soldi': '💶 I soldi',
    'azioni': '🪥 Prima e dopo',
  };

  function bloccoProgressi() {
    const stat = P().statistiche;
    const nome = testoSicuro(P().nome || 'questo bambino');
    const percorsiSettimana = P().percorsiFatti.filter(d => d > dataDiOggi(7)).length;
    const rigaLivelloGino = `<div class="riga-stat">
      <span class="nome-stat">🦊 Livello di Gino</span>
      <span class="val-stat">${livelloGlobale(P())}</span>
    </div>
    <div class="riga-stat">
      <span class="nome-stat">☀️ Percorsi finiti (7 giorni)</span>
      <span class="val-stat">${percorsiSettimana}</span>
    </div>
    <div class="riga-stat">
      <span class="nome-stat">☀️ Percorsi finiti in tutto</span>
      <span class="val-stat">${P().percorsiFatti.length}</span>
    </div>`;
    const chiavi = Object.keys(ETICHETTE_ATTIVITA).filter(k => stat[k]);
    if (!chiavi.length) {
      return `
        <div class="opzione">
          <div class="etichetta">Progressi di ${nome}</div>
          ${rigaLivelloGino}
          <p class="nota">Ancora nessun gioco completato. Qui vedrai quante risposte giuste e sbagliate fa in ogni attività.</p>
        </div>`;
    }

    const adattiva = P().adattiva;
    let totG = 0, totS = 0;
    const righe = chiavi.map(k => {
      const s = stat[k];
      totG += s.giusti; totS += s.sbagliati;
      const tot = s.giusti + s.sbagliati;
      const perc = tot ? Math.round(s.giusti / tot * 100) : 0;
      const liv = (P().livelli[k] || 1);
      const badge = adattiva ? `<span class="livello">Liv. ${liv}/${ADATTIVA.LIVELLO_MAX}</span> ` : '';
      return `
        <div class="riga-stat">
          <span class="nome-stat">${ETICHETTE_ATTIVITA[k]}</span>
          <span class="val-stat">${badge}<span class="ok">${s.giusti} ✓</span> · <span class="ko">${s.sbagliati} ✗</span> · ${perc}%</span>
        </div>`;
    }).join('');

    const totTot = totG + totS;
    const percTot = totTot ? Math.round(totG / totTot * 100) : 0;

    return `
      <div class="opzione">
        <div class="etichetta">Progressi di ${nome}</div>
        ${rigaLivelloGino}
        <div class="riga-stat totale">
          <span class="nome-stat">Totale</span>
          <span class="val-stat"><span class="ok">${totG} ✓</span> · <span class="ko">${totS} ✗</span> · ${percTot}%</span>
        </div>
        ${righe}
        <p class="nota">${adattiva
          ? 'Con la difficoltà adattiva il livello sale dove il bambino è costantemente bravo (fino a ' + ADATTIVA.LIVELLO_MAX + ') e riscende se fatica.'
          : 'Le percentuali più alte indicano dove il bambino è più sicuro.'}</p>
        <div class="valori"><button class="btn-valore" id="btn-azzera">🗑️ Azzera i progressi</button></div>
      </div>`;
  }

  /* ---------- avvio ---------- */

  // chiede al telefono di non cancellare i progressi quando fa pulizia
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  if (profili.length) vaiHome();
  else vaiProfiloForm({ primo: true });
})();
