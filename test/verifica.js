/* Verifica automatica dell'app (vedi .claude/skills/verify/SKILL.md).
   Uso:  NODE_PATH=$(npm root -g) node test/verifica.js [filtro]
   Serve solo il modulo globale `playwright`; il server è incluso. */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const RADICE = path.join(__dirname, '..');
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const nome = decodeURIComponent(q.url.split('?')[0]);
  const file = path.join(RADICE, nome === '/' ? 'index.html' : nome);
  fs.readFile(file, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TIPI[path.extname(file)] || 'application/octet-stream' });
    r.end(d);
  });
});

const profilo = (extra = {}) => ({ id: 'a', nome: 'Sofia', genere: 'f', ...extra });
const assicura = (cond, testo) => { if (!cond) throw new Error(testo); };

// riconoscitore finto: window.__ricon decide come si comporta
const riconoscitoreFinto = () => {
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      window.__avvii = (window.__avvii || 0) + 1;
      const m = window.__ricon;
      const ris = (testo, finale) => { const r = [{ transcript: testo }]; r.isFinal = finale; return { results: [r] }; };
      setTimeout(() => {
        if (m === 'provvisorio') this.onresult && this.onresult(ris(document.querySelector('.glifone').textContent.toLowerCase(), false));
        if (m === 'sbagliato') this.onresult && this.onresult(ris('window', true));
        if (m === 'negato') this.onerror && this.onerror({ error: 'service-not-allowed' });
      }, 100);
    }
    stop() {} abort() {}
  };
};

const prove = [];
const prova = (nome, fn, opzioni = {}) => prove.push({ nome, fn, opzioni });

const dette = (p) => p.evaluate(() => window.__voce.dette);
const attendiDetta = (p, regex, ms = 4000) => p.waitForFunction(
  (r) => window.__voce.dette.some(t => new RegExp(r, 'i').test(t)), regex, { timeout: ms });
const progresso = (p) => p.evaluate(() => JSON.parse(localStorage.profili).profili[0].progressoGlobale || 0);

async function apriGenitori(p) {
  const b = await p.locator('#btn-genitori').boundingBox();
  await p.mouse.move(b.x + 30, b.y + 30);
  await p.mouse.down();
  await p.waitForSelector('.genitori', { timeout: 4000 });
  await p.mouse.up();
}
async function trascina(p, da, a) {
  const r1 = await p.locator(da).boundingBox();
  const r2 = await p.locator(a).boundingBox();
  await p.mouse.move(r1.x + r1.width / 2, r1.y + r1.height / 2);
  await p.mouse.down();
  await p.mouse.move(r2.x + r2.width / 2, r2.y + r2.height / 2, { steps: 6 });
  await p.mouse.up();
}
async function apriRipeti(p) {
  await p.click('#vai-inglese');
  await p.click('[data-cat]');
  await p.click('#vai-ripeti');
}
// risposta giusta del problema mostrato
const risultatoProblema = (p) => p.evaluate(() => {
  const t = document.querySelector('.problema-testo').textContent;
  const q = DATA.problemi.elenco.find(x => x.testo.replace('{a}', x.a).replace('{b}', x.b) === t);
  return String(q.op === '+' ? q.a + q.b : q.a - q.b);
});
async function digita(p, numero) {
  for (const c of numero) await p.click(`[data-tasto="${c}"]`);
}

/* ---------- voce ---------- */

prova('voce: due frasi ravvicinate, la seconda si sente (difetto Safari)', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-problemi');
  const testo = await p.textContent('.problema-testo');
  await p.waitForFunction((t) => window.__voce.dette.includes(t), testo, { timeout: 3000 });
  assicura((await p.evaluate(() => window.__voce.perse.length)) === 0, 'frasi perse');
});

prova('voce: dopo la risposta giusta arriva la domanda nuova', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-numeri');
  await p.click('#vai-gioco');
  await attendiDetta(p, 'Trova il numero');
  await p.evaluate(() => {
    const detto = window.__voce.dette.find(t => /Trova il numero/.test(t)).replace('Trova il numero ', '');
    const id = DATA.numeri.items.find(x => x.say === detto).id;
    document.querySelector(`.scelta[data-id="${id}"]`).click();
  });
  await p.waitForFunction(() => window.__voce.dette.filter(t => /Trova il numero/.test(t)).length === 2, null, { timeout: 5000 });
});

prova('voce: dopo un errore, incoraggiamento e poi di nuovo la domanda', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-numeri');
  await p.click('#vai-gioco');
  await attendiDetta(p, 'Trova il numero');
  await p.evaluate(() => {
    const detto = window.__voce.dette.find(t => /Trova il numero/.test(t)).replace('Trova il numero ', '');
    const id = DATA.numeri.items.find(x => x.say === detto).id;
    document.querySelector(`.scelta:not([data-id="${id}"])`).click();
  });
  await p.waitForFunction(() => window.__voce.dette.filter(t => /Trova il numero/.test(t)).length === 2, null, { timeout: 4000 });
  const d = await dette(p);
  assicura(d.length >= 3 && !/Trova/.test(d[d.length - 2]), 'manca l\'incoraggiamento: ' + d.join(' | '));
});

prova('voce rotta: il gioco non si blocca e la home avvisa', async (p) => {
  await p.evaluate(() => { window.__voce.rotta = true; });
  await p.click('#vai-matematica');
  await p.click('#vai-problemi');
  const prima = await p.textContent('.problema-testo');
  await digita(p, await risultatoProblema(p));
  await p.click('[data-tasto="conferma"]');
  await p.waitForFunction((t) => document.querySelector('.problema-testo').textContent !== t, prima, { timeout: 9000 });
  await p.waitForTimeout(5600);
  await p.click('#btn-casa');
  await p.waitForSelector('.avviso-voce', { timeout: 500 });
});

prova('🏠 durante il complimento: si resta in home', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-problemi');
  await digita(p, await risultatoProblema(p));
  await p.click('[data-tasto="conferma"]');
  await p.click('#btn-casa');
  await p.waitForTimeout(2500);
  assicura(await p.isVisible('#vai-scienze'), 'riportato nel gioco');
});

prova('doppio tocco su ✓ vale una risposta sola', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-problemi');
  await digita(p, await risultatoProblema(p));
  await p.evaluate(() => { const b = document.querySelector('[data-tasto="conferma"]'); b.click(); b.click(); b.click(); });
  assicura(await progresso(p) === 1, 'contate ' + await progresso(p));
});

prova('uscita e ritorno nell\'app: la frase si ripete', async (p) => {
  await p.click('#vai-matematica');
  await p.click('#vai-linea');
  await attendiDetta(p, 'Parti da');
  const nascondi = (v) => p.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await nascondi(true);
  await p.waitForTimeout(300);
  await nascondi(false);
  await p.waitForFunction(() => window.__voce.dette.filter(t => /Parti da/.test(t)).length === 2, null, { timeout: 2000 });
});

/* ---------- microfono ---------- */

prova('microfono: registra, riascolta, premia, avanti', async (p) => {
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForSelector('#btn-avanti:visible', { timeout: 9000 });
  await p.waitForFunction(() => JSON.parse(localStorage.profili).profili[0].progressoGlobale === 1, null, { timeout: 9000 });
  await p.click('#btn-mia-voce');
  await p.click('#btn-microfono');   // ancora: non conta due volte
  await p.waitForFunction(() => !document.getElementById('btn-microfono').disabled, null, { timeout: 9000 });
  await p.waitForTimeout(500);
  assicura(await progresso(p) === 1, 'contata due volte');
  const spenti = await p.evaluate(() => window.__stream.every(s => s.getTracks().every(t => t.readyState === 'ended')));
  assicura(spenti, 'microfono rimasto acceso');
  const prima = await p.textContent('.glifone');
  await p.click('#btn-avanti');
  assicura(await p.textContent('.glifone') !== prima, 'non avanza');
}, { dispositivo: { microfono: 'riascolta' } });

prova('microfono: 🏠 mentre ascolta lo spegne', async (p) => {
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => window.__stream.length, null, { timeout: 3000 });
  await p.click('#btn-casa');
  await p.waitForTimeout(200);
  assicura(await p.evaluate(() => window.__stream[0].getTracks()[0].readyState) === 'ended', 'ancora acceso');
}, { dispositivo: { microfono: 'riascolta' } });

prova('microfono: permesso negato, messaggio chiaro', async (p) => {
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => /non è permesso/.test(document.getElementById('stato-ascolto').textContent), null, { timeout: 2000 });
  assicura(await p.isEnabled('#btn-microfono'), 'pulsante bloccato');
}, { dispositivo: { microfono: 'riascolta' } });

prova('microfono: silenzio, si riprova senza penalità', async (p) => {
  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => /Non ho sentito/.test(document.getElementById('stato-ascolto').textContent), null, { timeout: 8000 });
  const s = await p.evaluate(() => JSON.parse(localStorage.profili).profili[0].statistiche);
  assicura(!Object.keys(s || {}).length, 'registrato un errore');
}, { dispositivo: { microfono: 'riascolta' } });

prova('riconoscimento: basta il risultato provvisorio (Safari)', async (p) => {
  await p.evaluate(() => { window.__ricon = 'provvisorio'; });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => JSON.parse(localStorage.profili).profili[0].progressoGlobale === 1, null, { timeout: 2000 });
}, { dispositivo: { riconoscimentoVocale: true }, riconoscitore: true });

prova('riconoscimento: motore muto, si passa a «Riascolta»', async (p) => {
  await p.evaluate(() => { window.__ricon = 'muto'; });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => /Un attimo|^$/.test(document.getElementById('stato-ascolto').textContent), null, { timeout: 10000 });
  const avvii = await p.evaluate(() => window.__avvii);
  await p.click('#btn-microfono');
  await p.waitForSelector('#btn-avanti:visible', { timeout: 9000 });
  assicura(await p.evaluate(() => window.__avvii) === avvii, 'riprova il motore guasto');
}, { dispositivo: { microfono: 'riconosci' }, riconoscitore: true });

prova('riconoscimento: parola diversa, nessun blocco', async (p) => {
  await p.evaluate(() => { window.__ricon = 'sbagliato'; });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForFunction(() => /window/.test(document.getElementById('stato-ascolto').textContent), null, { timeout: 2000 });
  assicura(await p.isEnabled('#btn-microfono'), 'pulsante bloccato');
}, { dispositivo: { microfono: 'riconosci' }, riconoscitore: true });

prova('iPhone da schermata Home: riconoscimento non proposto, si registra', async (p) => {
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForSelector('#btn-avanti:visible', { timeout: 9000 });
  assicura(!(await p.evaluate(() => window.__avvii)), 'motore avviato');
  await p.click('#btn-casa');
  await apriGenitori(p);
  assicura(!(await p.locator('[data-valore="riconosci"]').count()), 'opzione proposta');
}, { dispositivo: { riconoscimentoVocale: true }, riconoscitore: true, iphoneHome: true });

prova('area genitori: prova voce e microfono', async (p) => {
  await apriGenitori(p);
  await p.waitForFunction(() => /Versione: /.test(document.getElementById('versione-app').textContent));
  await p.click('#btn-diagnostica-voce');
  await p.click('#btn-prova-voce');
  await p.waitForFunction(() => /✅/.test(document.getElementById('esito-prova-voce').textContent), null, { timeout: 4000 });
  assicura(/Alice/.test(await p.textContent('#esito-prova-voce')), 'voce scherzosa scelta');
  await p.click('#btn-prova-mic');
  await p.waitForFunction(() => /✅/.test(document.getElementById('esito-prova-mic').textContent), null, { timeout: 12000 });
  await p.click('#btn-copia');
  assicura(/voce: ok/.test(await p.textContent('#riassunto')), 'riassunto');
});

/* ---------- resto dell'app ---------- */

prova('azzera ed elimina chiedono conferma', async (p) => {
  await apriGenitori(p);
  await p.click('#btn-azzera');
  assicura(await p.evaluate(() => !!JSON.parse(localStorage.profili).profili[0].statistiche.problemi), 'azzerato subito');
  await p.click('#btn-azzera');
  assicura(await p.evaluate(() => !JSON.parse(localStorage.profili).profili[0].statistiche.problemi), 'non azzerato');
}, { profilo: { statistiche: { problemi: { giusti: 3, sbagliati: 1, items: {} } } } });

prova('nome con caratteri speciali mostrato come testo', async (p) => {
  await apriGenitori(p);
  assicura(await p.textContent('.nome-profilo') === '<b>Zoe</b>', 'interpretato come HTML');
}, { profilo: { nome: '<b>Zoe</b>' } });

prova('sillabe: tocco legge, sillaba giusta si aggancia', async (p) => {
  await p.click('#vai-italiano');
  await p.click('#vai-sillabe');
  await p.click('[data-gruppo="b"]');
  await p.click('#tile-ba');
  await attendiDetta(p, '^ba$');
  assicura(!(await p.evaluate(() => JSON.parse(localStorage.profili).profili[0].statistiche)), 'il tocco conta come errore');
  await trascina(p, '#tile-be', '.sillaba-riga[data-sillaba="bo"]');
  assicura(await p.isVisible('#tile-be'), 'sillaba sbagliata accettata');
  for (const s of ['ba', 'be', 'bi', 'bo', 'bu']) await trascina(p, `#tile-${s}`, `.sillaba-riga[data-sillaba="${s}"]`);
  await p.waitForSelector('[data-gruppo="b"]', { timeout: 5000 });
  assicura(await progresso(p) === 5, 'progresso ' + await progresso(p));
});

prova('scienze: indovinello e gruppi', async (p) => {
  await p.click('#vai-scienze');
  await p.click('#vai-indovinelli');
  const cibo = await p.evaluate(() => {
    const t = document.querySelector('.problema-testo').textContent;
    return DATA.scienze.indovinelli.find(i => t.includes(i.testo)).cibo;
  });
  await trascina(p, `[data-cibo="${cibo}"]`, '#scienze-animale');
  assicura(await progresso(p) === 1, 'indovinello');
  await p.click('#btn-casa');
  await p.click('#vai-scienze');
  await p.click('[data-tema="dieta"]');
  assicura(await p.isVisible('#animale-tile'), 'gruppi');
});

prova('tutte le schermate si aprono senza errori', async (p) => {
  for (const [materia, voci] of Object.entries({
    '#vai-matematica': ['#vai-numeri', '#vai-forme', '#vai-problemi', '#vai-linea', '#vai-scrivi-numeri'],
    '#vai-italiano': ['#vai-lettere', '#vai-sillabe', '#vai-parole', '#vai-scrivi-lettere'],
    '#vai-inglese': ['[data-cat]'],
    '#vai-scienze': ['#vai-indovinelli', '[data-tema="dieta"]', '[data-tema="nascita"]', '[data-tema="scheletro"]'],
  })) {
    for (const v of voci) {
      await p.click(materia);
      await p.click(v);
      const largo = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assicura(largo <= 0, `${v} esce di ${largo}px in larghezza`);
      const tagliato = await p.evaluate(() => { const t = document.querySelector('.titolo-schermata'); return t.scrollWidth > t.clientWidth + 1 ? t.textContent : ''; });
      assicura(!tagliato, 'titolo troncato: ' + tagliato);
      await p.click('#btn-casa');
    }
  }
});

prova('schermo piccolo: tutte le materie e «Avanti» visibili', async (p) => {
  const dentro = (sel) => p.evaluate((q) => document.querySelector(q).getBoundingClientRect().bottom <= innerHeight, sel);
  await p.setViewportSize({ width: 320, height: 568 });
  assicura(await dentro('#vai-scienze'), 'Scienze fuori a 320x568');
  await p.setViewportSize({ width: 390, height: 664 });
  assicura(await dentro('#vai-scienze'), 'Scienze fuori a 390x664');
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForSelector('#btn-avanti:visible', { timeout: 9000 });
  assicura(await dentro('#btn-avanti'), 'Avanti fuori');
}, { dispositivo: { microfono: 'riascolta' } });

prova('senza connessione l\'app si apre', async (p, ctx) => {
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(500);
  await ctx.setOffline(true);
  await p.reload();
  assicura(await p.isVisible('#vai-scienze'), 'home assente');
}, { serviceWorker: true });

/* ---------- esecuzione ---------- */

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
  const filtro = process.argv[2];
  const coda = prove.filter(x => !filtro || x.nome.includes(filtro));
  let falliti = 0;
  const lavora = async () => {
    for (let x; (x = coda.shift());) {
      const o = x.opzioni;
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 664 }, hasTouch: true, locale: 'it-IT',
        serviceWorkers: o.serviceWorker ? 'allow' : 'block',
        permissions: ['microphone'],
        ...(o.iphoneHome ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' } : {}),
      });
      const errori = [];
      const p = await ctx.newPage();
      p.setDefaultTimeout(5000);
      p.on('pageerror', e => errori.push(e.message));
      await p.addInitScript({ path: path.join(__dirname, 'safari-finto.js') });
      if (o.riconoscitore) await p.addInitScript(riconoscitoreFinto);
      if (o.iphoneHome) await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await p.addInitScript(([prof, disp]) => {
        window.__stream = [];
        if (navigator.mediaDevices) {
          const vero = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = async (c) => { const s = await vero(c); window.__stream.push(s); return s; };
        }
        if (localStorage.profili) return;
        localStorage.profili = JSON.stringify({ profili: [prof], attivo: 'a' });
        if (disp) localStorage.dispositivo = JSON.stringify(disp);
      }, [profilo(o.profilo), o.dispositivo || null]);
      try {
        await p.goto(url);
        await x.fn(p, ctx);
        assicura(!errori.length, 'errori JS: ' + errori.join('; '));
        console.log('✅', x.nome);
      } catch (e) {
        falliti++;
        console.log('❌', x.nome, '\n   ', e.message.split('\n')[0], errori.join('; '));
      }
      await ctx.close();
    }
  };
  await Promise.all(Array.from({ length: 5 }, lavora));
  await browser.close();
  server.close();
  console.log(falliti ? `\n${falliti} prove fallite` : '\nTutto a posto');
  process.exit(falliti ? 1 : 0);
})();
