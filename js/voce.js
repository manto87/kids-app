/* ============================================================
   Impara con Me — voce e microfono.
   Tutto ciò che parla e ascolta sta qui, perché è la parte più
   fragile sui telefoni (Safari su iPhone in particolare).

   Regole che tengono in piedi il resto dell'app:
   - parla() avvisa SEMPRE quando ha finito (alFine), anche se il
     telefono non emette alcun evento: un gioco non può restare fermo;
   - il microfono viene SEMPRE spento e l'audio riportato in "ascolto".
   ============================================================ */

const Voce = (function () {
  'use strict';

  const sintesi = 'speechSynthesis' in window ? window.speechSynthesis : null;

  // impostate da app.js con configura()
  let leggiAttiva = () => true;
  let leggiVelocita = () => 0.62;

  /* ---------- scelta della voce ---------- */

  // voci "scherzose" di Apple: poco comprensibili per chi impara
  const VOCI_SCHERZOSE = /(eddy|flo\b|grandma|grandpa|nonn|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)/;

  /* Preferisce le voci "naturali" e femminili morbide; per l'inglese
     l'accento britannico, coerente con "mum". L'elenco si rilegge a ogni
     frase: su iPhone può arrivare tardi o cambiare, e una voce vecchia
     tenuta da parte può far fallire la pronuncia in silenzio. */
  function scegliVoce(inglese) {
    const prefisso = inglese ? 'en' : 'it';
    const preferita = inglese ? 'en-gb' : 'it-it';
    const punteggio = (v) => {
      const n = (v.name || '').toLowerCase();
      let s = 0;
      if (v.lang.toLowerCase().replace('_', '-') === preferita) s += 4;
      if (/google/.test(n)) s += 6;
      if (/(natural|neural|enhanced|premium|siri)/.test(n)) s += 6;
      if (/(alice|federica|elsa|carla|paola|giulia|chiara|emma)/.test(n)) s += 3;
      if (/(luca|diego|cosimo)/.test(n)) s += 1;
      if (VOCI_SCHERZOSE.test(n)) s -= 20;
      if (navigator.onLine === false && v.localService === false) s -= 40; // voce che richiede internet
      return s;
    };
    return sintesi.getVoices()
      .filter(v => v.lang && v.lang.toLowerCase().startsWith(prefisso))
      .sort((a, b) => punteggio(b) - punteggio(a))[0] || null;
  }

  /* ---------- parlare ---------- */

  // Safari perde una frase chiesta nello stesso istante di cancel()
  const PAUSA_DOPO_CANCEL = 160;
  // se una frase non parte entro questo tempo si riprova con la voce di base
  const ATTESA_PARTENZA = 2500;

  let corrente = null;      // la frase in corso (il riferimento evita anche che
                            // Safari la elimini dalla memoria a metà)
  let fallimenti = 0;       // frasi di fila che il telefono non ha pronunciato
  let ultimaVoce = '';

  function chiudi(frase, interrotta) {
    if (!frase || frase.chiusa) return;
    frase.chiusa = true;
    frase.timer.forEach(clearTimeout);
    if (corrente === frase) corrente = null;
    if (frase.alFine) frase.alFine(interrotta);
  }

  function pronuncia(frase, vocePropria) {
    const u = new SpeechSynthesisUtterance(frase.testo);
    frase.enunciato = u;
    u.lang = frase.inglese ? 'en-GB' : 'it-IT';
    const voce = vocePropria ? scegliVoce(frase.inglese) : null;
    if (voce) u.voice = voce;
    ultimaVoce = voce ? voce.name : 'voce di base';
    u.rate = frase.rate;
    u.pitch = frase.pitch;

    const valida = () => frase.enunciato === u && !frase.chiusa;
    u.onstart = () => {
      if (!valida()) return;
      frase.partita = true;
      fallimenti = 0;
    };
    u.onend = () => {
      if (!valida()) return;
      fallimenti = 0;
      chiudi(frase, false);
    };
    u.onerror = () => { if (valida()) nonPartita(frase, vocePropria); };

    sintesi.resume();        // dopo una pausa di sistema può restare "in pausa"
    sintesi.speak(u);

    frase.timer.push(setTimeout(() => {
      if (valida() && !frase.partita) nonPartita(frase, vocePropria);
    }, ATTESA_PARTENZA));
    // tempo massimo generoso: se "end" non arriva si va avanti comunque
    frase.timer.push(setTimeout(() => {
      if (valida()) chiudi(frase, false);
    }, ATTESA_PARTENZA + 3000 + frase.testo.length * 130 / frase.rate));
  }

  function nonPartita(frase, vocePropria) {
    frase.timer.forEach(clearTimeout);
    frase.timer = [];
    if (vocePropria && !frase.partita) {
      frase.enunciato = null;
      sintesi.cancel();
      frase.timer.push(setTimeout(() => { if (!frase.chiusa) pronuncia(frase, false); }, PAUSA_DOPO_CANCEL));
      return;
    }
    if (!frase.partita) fallimenti++;
    chiudi(frase, false);
  }

  /* parla(testo, { rate, pitch, festa, alFine, lingua })
     - festa: consegna allegra, per i complimenti;
     - alFine(interrotta): chiamata UNA volta sola quando la frase finisce,
       oppure con true se un'altra frase (o l'uscita) l'ha interrotta;
     - lingua: 'it' (default) o 'en'. */
  function parla(testo, opzioni = {}) {
    const precedente = corrente;
    corrente = null;
    if (!sintesi || !leggiAttiva()) {
      chiudi(precedente, true);
      if (opzioni.alFine) opzioni.alFine(false);
      return;
    }
    const velocita = leggiVelocita();
    const frase = {
      testo,
      inglese: opzioni.lingua === 'en',
      // la festa è un filo più svelta e acuta, ma ancorata alla velocità
      // scelta dal genitore
      rate: opzioni.rate || (opzioni.festa ? Math.min(velocita + 0.12, 0.85) : velocita),
      pitch: opzioni.pitch || (opzioni.festa ? 1.3 + Math.random() * 0.2 : 1.15),
      alFine: opzioni.alFine,
      timer: [], partita: false, chiusa: false, enunciato: null,
    };
    corrente = frase;
    chiudi(precedente, true);
    if (document.hidden) return;   // la si dirà al ritorno nell'app

    if (precedente || sintesi.speaking || sintesi.pending) {
      sintesi.cancel();
      frase.timer.push(setTimeout(() => { if (!frase.chiusa) pronuncia(frase, true); }, PAUSA_DOPO_CANCEL));
    } else {
      // niente da interrompere: si parla subito, dentro il tocco del
      // bambino (iPhone sblocca la voce solo così)
      pronuncia(frase, true);
    }
  }

  function zittisci() {
    const frase = corrente;
    corrente = null;
    if (sintesi && (frase || sintesi.speaking || sintesi.pending)) sintesi.cancel();
    chiudi(frase, true);
  }

  /* ---------- sessione audio e contesto condiviso ---------- */

  /* Su iPhone, mentre il microfono è acceso, l'audio passa in modalità
     "telefonata" (volume bassissimo). Va dichiarato quando si ascolta e
     riportato a "playback" subito dopo; "playback" fa anche sentire i
     suoni con la levetta del silenzioso inserita. */
  function sessione(tipo) {
    try { if (navigator.audioSession) navigator.audioSession.type = tipo; } catch {}
  }
  sessione('playback');

  let contesto = null;

  // un solo AudioContext per tutta l'app; va chiesto durante un tocco
  function contestoAudio() {
    const Costruttore = window.AudioContext || window.webkitAudioContext;
    if (!Costruttore) return null;
    if (!contesto || contesto.state === 'closed') contesto = new Costruttore();
    // "suspended", oppure "interrupted" su iPhone dopo una telefonata
    if (contesto.state !== 'running') {
      const p = contesto.resume();
      if (p && p.catch) p.catch(() => {});
    }
    return contesto;
  }

  /* Uscendo dall'app iPhone lascia spesso la sintesi bloccata a metà:
     si azzera uscendo e si riparte puliti al ritorno. */
  document.addEventListener('visibilitychange', () => {
    if (!sintesi) return;
    const frase = corrente;
    if (document.hidden) {
      if (frase) { frase.enunciato = null; frase.timer.forEach(clearTimeout); frase.timer = []; }
      sintesi.cancel();
    } else {
      sintesi.resume();
      if (contesto && contesto.state !== 'running') contestoAudio();
      // la frase rimasta a metà si ripete, e il gioco che l'aspettava prosegue
      if (frase) frase.timer.push(setTimeout(() => {
        if (!frase.chiusa) { frase.partita = false; pronuncia(frase, true); }
      }, 400));
    }
  });

  /* ---------- registrare e riascoltarsi ----------
     Non serve alcun servizio esterno: la voce resta in memoria, sul
     telefono, e sparisce cambiando schermata. Si raccolgono direttamente
     i campioni invece di usare MediaRecorder, che nelle app sulla
     schermata Home di iPhone a volte smette di registrare. */

  const DURATA_MASSIMA = 5000;
  const SILENZIO_FINALE = 900;

  function registrazioneDisponibile() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia &&
      (window.AudioContext || window.webkitAudioContext));
  }

  /* Taglia il silenzio attorno alla voce e alza il volume dei bambini che
     parlano piano. `blocchi` = [{dati: Float32Array, rms}] */
  function preparaTraccia(ctx, blocchi, soglia) {
    const primo = blocchi.findIndex(b => b.rms > soglia);
    let ultimo = blocchi.length - 1;
    while (ultimo > primo && blocchi[ultimo].rms <= soglia) ultimo--;
    const utili = blocchi.slice(Math.max(0, primo - 3), ultimo + 4);
    const traccia = ctx.createBuffer(1, utili.reduce((s, b) => s + b.dati.length, 0), ctx.sampleRate);
    const canale = traccia.getChannelData(0);
    let posto = 0, picco = 0;
    utili.forEach(b => {
      canale.set(b.dati, posto);
      posto += b.dati.length;
      for (const c of b.dati) picco = Math.max(picco, Math.abs(c));
    });
    const guadagno = Math.min(8, 0.9 / Math.max(picco, 0.01));
    for (let i = 0; i < canale.length; i++) canale[i] *= guadagno;
    return traccia;
  }

  /* registra({ suInizio, suLivello(0..1), suEsito }) → funzione che annulla.
     suEsito riceve { tipo: 'voce', traccia } | { tipo: 'silenzio' } |
     { tipo: 'permesso' } | { tipo: 'guasto', dettaglio }.
     Va chiamata durante un tocco. */
  function registra({ suInizio, suLivello, suEsito }) {
    let finita = false;
    let stream = null, sorgente = null, nodo = null, scadenza = null;

    const spegni = () => {
      clearTimeout(scadenza);
      if (nodo) { nodo.onaudioprocess = null; try { nodo.disconnect(); } catch {} }
      if (sorgente) { try { sorgente.disconnect(); } catch {} }
      if (stream) stream.getTracks().forEach(t => t.stop());
      sessione('playback');
    };
    const concludi = (esito) => {
      if (finita) return;
      finita = true;
      spegni();
      suEsito(esito);
    };

    zittisci();
    sessione('play-and-record');
    let ctx;
    try { ctx = contestoAudio(); } catch (e) { ctx = null; }

    (async () => {
      try {
        if (!ctx) throw new Error('audio non disponibile');
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e) {
        const negato = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        concludi(negato ? { tipo: 'permesso' } : { tipo: 'guasto', dettaglio: (e && e.name) || 'errore' });
        return;
      }
      if (finita) { spegni(); return; }   // annullata mentre si chiedeva il permesso

      try {
        if (ctx.state !== 'running') {
          await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 1000))]);
        }
        if (finita) return;
        sorgente = ctx.createMediaStreamSource(stream);
        nodo = ctx.createScriptProcessor(2048, 1, 1);
        const blocchi = [];
        const msBlocco = 2048 / ctx.sampleRate * 1000;
        let minimo = Infinity, msVoce = 0, msSilenzio = 0;
        const soglia = () => Math.max(0.012, Math.min(minimo * 3, 0.05));
        // si ricontrolla tutto con la soglia finale, più precisa
        const valuta = () => concludi(blocchi.filter(b => b.rms > soglia()).length * msBlocco >= 120
          ? { tipo: 'voce', traccia: preparaTraccia(ctx, blocchi, soglia()) }
          : blocchi.length ? { tipo: 'silenzio' } : { tipo: 'guasto', dettaglio: 'nessun segnale' });

        nodo.onaudioprocess = (ev) => {
          const dati = new Float32Array(ev.inputBuffer.getChannelData(0));
          let somma = 0;
          for (const c of dati) somma += c * c;
          const rms = Math.sqrt(somma / dati.length);
          blocchi.push({ dati, rms });
          if (rms > 0) minimo = Math.min(minimo, rms);
          if (rms > soglia()) { msVoce += msBlocco; msSilenzio = 0; } else msSilenzio += msBlocco;
          if (suLivello) suLivello(Math.min(1, rms * 6));
          if (msVoce >= 120 && msSilenzio >= SILENZIO_FINALE) valuta();
        };
        sorgente.connect(nodo);
        nodo.connect(ctx.destination);    // senza uscita Safari non lo fa girare
        scadenza = setTimeout(valuta, DURATA_MASSIMA);
        if (suInizio) suInizio();
      } catch (e) {
        concludi({ tipo: 'guasto', dettaglio: (e && e.name) || 'errore' });
      }
    })();

    return () => { if (!finita) { finita = true; spegni(); } };
  }

  // riproduce una traccia registrata; ritorna la funzione che la ferma
  function riproduci(traccia, alFine) {
    zittisci();
    let finita = false;
    let fonte = null;
    const fine = () => {
      if (finita) return;
      finita = true;
      clearTimeout(rete);
      if (alFine) alFine();
    };
    const rete = setTimeout(fine, traccia.duration * 1000 + 1500);
    try {
      const ctx = contestoAudio();
      fonte = ctx.createBufferSource();
      fonte.buffer = traccia;
      fonte.connect(ctx.destination);
      fonte.onended = fine;
      fonte.start();
    } catch { fine(); }
    return () => {
      if (finita) return;
      finita = true;
      clearTimeout(rete);
      try { fonte.stop(); } catch {}
    };
  }

  /* ---------- riconoscimento vocale (opzionale, usa un servizio esterno) ---------- */

  const Riconoscitore = window.SpeechRecognition || window.webkitSpeechRecognition;

  const suIPhone = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const installata = navigator.standalone === true ||
    ['standalone', 'fullscreen'].some(m => window.matchMedia && matchMedia(`(display-mode: ${m})`).matches);

  /* Nelle app aperte dalla schermata Home, iPhone fa partire il
     riconoscimento ma non risponde mai (difetto di Safari): lì non lo si
     propone nemmeno. */
  function riconoscimentoAffidabile() {
    return !!Riconoscitore && !(suIPhone && installata);
  }

  /* riconosci({ lingua, accetta(testo), suTesto, suEsito }) → funzione che
     annulla. suEsito riceve { tipo: 'giusto'|'diverso', testo } |
     { tipo: 'silenzio' } | { tipo: 'permesso' } | { tipo: 'guasto', dettaglio }. */
  function riconosci({ lingua, accetta, suTesto, suEsito }) {
    let finita = false, sentito = '', quiete = null, arresto = null;
    const r = new Riconoscitore();
    r.lang = lingua;
    r.continuous = false;
    // Safari spesso consegna SOLO risultati provvisori: vanno ascoltati,
    // altrimenti la parola è capita ma non lo si viene mai a sapere
    r.interimResults = true;
    r.maxAlternatives = 5;

    const pulisci = () => {
      finita = true;
      clearTimeout(quiete);
      clearTimeout(arresto);
      r.onresult = r.onerror = r.onend = r.onnomatch = null;
      try { r.abort(); } catch {}
      sessione('playback');
    };
    const concludi = (esito) => { if (!finita) { pulisci(); suEsito(esito); } };
    const esitoFinale = () => concludi(sentito ? { tipo: 'diverso', testo: sentito } : { tipo: 'silenzio' });

    r.onresult = (e) => {
      let definitivo = false;
      for (const risultato of Array.from(e.results || [])) {
        const alternative = Array.from(risultato).map(a => (a && a.transcript) || '').filter(Boolean);
        const buona = alternative.find(accetta);
        if (buona) { concludi({ tipo: 'giusto', testo: buona }); return; }
        if (alternative[0]) sentito = alternative[0].trim();
        if (risultato.isFinal) definitivo = true;
      }
      if (suTesto && sentito) suTesto(sentito);
      if (definitivo) { esitoFinale(); return; }
      clearTimeout(quiete);
      quiete = setTimeout(esitoFinale, 1500);
    };
    r.onnomatch = esitoFinale;
    r.onend = esitoFinale;
    r.onerror = (e) => {
      const err = e.error;
      if (err === 'no-speech') concludi({ tipo: 'silenzio' });
      else if (err === 'not-allowed') concludi({ tipo: 'permesso' });
      else concludi({ tipo: 'guasto', dettaglio: err || 'errore' });
    };

    zittisci();
    sessione('play-and-record');
    try { r.start(); } catch (e) {
      // l'esito va comunque dopo il ritorno della funzione
      setTimeout(() => concludi({ tipo: 'guasto', dettaglio: (e && e.name) || 'errore' }), 0);
    }
    // si chiede di concludere: un motore sano risponde (risultato o "end"),
    // uno bloccato tace, e allora è un guasto e non colpa del bambino
    arresto = setTimeout(() => {
      try { r.stop(); } catch {}
      arresto = setTimeout(() => concludi(sentito
        ? { tipo: 'diverso', testo: sentito }
        : { tipo: 'guasto', dettaglio: 'nessuna risposta' }), 1500);
    }, 6500);

    return () => { if (!finita) pulisci(); };
  }

  return {
    configura({ attiva, velocita }) { leggiAttiva = attiva; leggiVelocita = velocita; },
    parla, zittisci, contestoAudio,
    registra, riproduci, registrazioneDisponibile,
    riconosci, riconoscimentoAffidabile,
    esisteRiconoscimento: () => !!Riconoscitore,
    // la voce è accesa ma il telefono non pronuncia più nulla
    muta: () => fallimenti >= 2,
    stato: () => ({
      disponibile: !!sintesi,
      vociItaliane: sintesi ? sintesi.getVoices().filter(v => /^it/i.test(v.lang || '')).length : 0,
      ultimaVoce, fallimenti, suIPhone, installata,
    }),
  };
})();
