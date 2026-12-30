/* Motore vocale finto che imita i difetti noti di Safari su iPhone.
   Va iniettato PRIMA dell'app (page.addInitScript). Difetti imitati:
   - una frase richiesta nello stesso istante di cancel() si perde;
   - cancel() non emette né "end" né "error";
   - window.__voce.rotta = true: nessuna frase parte mai. */
(() => {
  const stato = window.__voce = { dette: [], perse: [], rotta: false };
  let corrente = null, coda = [], ultimoCancel = -1e9, timer = null;
  const avanti = () => {
    if (corrente || !coda.length) return;
    const u = corrente = coda.shift();
    timer = setTimeout(() => {
      stato.dette.push(u.text);
      if (u.onstart) u.onstart({});
      timer = setTimeout(() => {
        corrente = null;
        if (u.onend) u.onend({});
        avanti();
      }, 250);
    }, 20);
  };
  const finto = {
    paused: false,
    get speaking() { return !!corrente; },
    get pending() { return coda.length > 0; },
    getVoices: () => [
      { name: 'Grandma', lang: 'it-IT', localService: true },
      { name: 'Alice', lang: 'it-IT', localService: true },
      { name: 'Daniel', lang: 'en-GB', localService: true },
    ],
    speak(u) {
      if (stato.rotta || performance.now() - ultimoCancel < 50) { stato.perse.push(u.text); return; }
      coda.push(u); avanti();
    },
    cancel() { clearTimeout(timer); corrente = null; coda = []; ultimoCancel = performance.now(); },
    resume() { this.paused = false; },
    pause() { this.paused = true; },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: finto, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
})();
