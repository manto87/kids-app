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
const leggiLinea = async (p) => {
  const [, a, verbo, b] = (await p.textContent('.problema-testo')).match(/Parti da (\d+)\. (\w+) (\d+)/);
  return { a: +a, b: +b, togli: verbo === 'Togli' };
};
// dà la risposta giusta nel gioco mostrato (non copre "scrivi")
async function risolvi(p, attivita) {
  const prima = await progresso(p);
  const fatto = async () => await progresso(p) > prima;
  if (/^(trova|completa|orologio|giorni)/.test(attivita)) {
    for (const s of await p.$$('.scelta')) { if (await s.isEnabled()) await s.click(); if (await fatto()) return; }
  } else if (attivita === 'problemi') {
    await digita(p, await risultatoProblema(p));
    await p.click('[data-tasto="conferma"]');
  } else if (attivita === 'forme') {
    for (let n = 1; n < 20 && !(await fatto()); n++) { await digita(p, String(n)); await p.click('[data-tasto="conferma"]'); }
  } else if (attivita === 'linea') {
    const { a, b, togli } = await leggiLinea(p);
    for (let i = 0; i < b; i++) await p.click(`.leva[data-numero="${togli ? a - i : a + 1 + i}"]`);
  } else if (attivita === 'soldi') {
    const prezzo = parseInt(await p.textContent('.prezzo'), 10);
    for (let i = 0; i < prezzo; i++) await p.click('[data-taglio="1"]');
    await p.click('#btn-paga');
  } else if (attivita === 'azioni') {
    const n = await p.locator('.azione').count();
    for (let i = 0; i < n; i++) await p.click(`.azione[data-passo="${i}"]`);
  } else if (attivita === 'sillabe') {
    for (const s of await p.$$eval('.sillaba-riga', l => l.map(x => x.dataset.sillaba))) {
      if (await p.isVisible('#btn-ancora')) return;
      await trascina(p, `#tile-${s}`, `.sillaba-riga[data-sillaba="${s}"]`);
    }
  } else if (attivita === 'scienze-cibo') {
    const cibo = await p.evaluate(() => DATA.scienze.indovinelli.find(i => document.querySelector('.problema-testo').textContent.includes(i.testo)).cibo);
    await trascina(p, `[data-cibo="${cibo}"]`, '#scienze-animale');
  } else {
    const gruppo = await p.evaluate((t) => DATA.scienze.temi.find(x => 'scienze-' + x.id === t).gruppi
      .find(g => g.animali.includes(document.getElementById('animale-tile').dataset.animale)).id, attivita);
    await trascina(p, '#animale-tile', `[data-gruppo-animali="${gruppo}"]`);
  }
  assicura(await fatto(), 'risposta giusta non accettata in ' + attivita);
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
  const sborda = await p.$$eval('.riga-stat', l => l.filter(r => r.lastElementChild.getBoundingClientRect().right > r.getBoundingClientRect().right + 1).map(r => r.textContent));
  assicura(!sborda.length, 'righe che sbordano: ' + sborda);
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
    '#vai-autonomia': ['#vai-orologio', '#vai-giorni', '#vai-soldi', '#vai-azioni'],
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

prova('linea dei numeri: leve tirate su e giù col dito', async (p) => {
  const visti = new Set();
  for (let giro = 0; giro < 40 && visti.size < 2; giro++) {
    await p.click('#vai-matematica');
    await p.click('#vai-linea');
    const { a, b, togli } = await leggiLinea(p);
    if (visti.has(togli)) { await p.click('#btn-casa'); continue; }
    visti.add(togli);
    const su = () => p.locator('.leva.su').count();
    const tira = async (n, dy) => {
      const r = await p.locator(`.leva[data-numero="${n}"]`).boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2 + dy, { steps: 5 });
      await p.mouse.up();
    };
    assicura(await su() === a, `partenza ${await su()} invece di ${a}`);
    const prima = await progresso(p);
    const verso = togli ? 60 : -60;
    await tira(togli ? a - 2 : a + 3, verso);               // leva sbagliata
    assicura(await su() === a, 'leva sbagliata accettata');
    await tira(togli ? a : a + 1, -verso);                    // verso sbagliato
    assicura(await su() === a, 'verso sbagliato accettato');
    for (let i = 0; i < b; i++) {
      await tira(togli ? a - i : a + 1 + i, verso);
      assicura(await su() === (togli ? a - i - 1 : a + i + 1), 'leva giusta non mossa');
    }
    assicura(await progresso(p) === prima + 1, 'non conclusa');
    await attendiDetta(p, `${a} ${togli ? 'meno' : 'più'} ${b} fa ${togli ? a - b : a + b}`);
    await p.click('#btn-casa');
  }
  assicura(visti.size === 2, 'non sono usciti sia il più sia il meno');
});

/* ---------- autonomia ---------- */

prova('orologio: lancette giuste per ogni ora', async (p) => {
  await p.click('#vai-autonomia');
  await p.click('#vai-orologio');
  const errori = await p.evaluate(() => {
    const male = [];
    document.querySelectorAll('.scelta').forEach(c => {
      const [h, m] = c.dataset.id.split(':').map(Number);
      const [lunga, corta] = [...c.querySelectorAll('line')].map(l =>
        (Math.atan2(l.getAttribute('y2') - 100, l.getAttribute('x2') - 100) * 180 / Math.PI + 90 + 360) % 360);
      const scarto = (a, b) => Math.abs((a - b + 540) % 360 - 180);
      if (scarto(lunga, m * 6) > 1 || scarto(corta, (h % 12) * 30 + m / 2) > 1) male.push(c.dataset.id);
    });
    return male;
  });
  assicura(!errori.length, 'sbagliate: ' + errori);
  await risolvi(p, 'orologio');
}, { profilo: { livelli: { orologio: 3 } } });

prova('giorni: la risposta accettata è quella vera', async (p) => {
  await p.click('#vai-autonomia');
  await p.click('#vai-giorni');
  for (let i = 0; i < 4; i++) {
    const testo = await p.textContent('.problema-testo');
    await risolvi(p, 'giorni');
    const giusta = await p.evaluate(() => document.querySelector('.scelta.giusta').dataset.id);
    const ok = await p.evaluate(([t, g]) => {
      const s = DATA.autonomia.giorni;
      const noto = s.find(x => t.includes(x));
      return s[(s.indexOf(noto) + (/dopo|domani/.test(t) ? 1 : 6)) % 7] === g;
    }, [testo, giusta]);
    assicura(ok, `${testo} → ${giusta}`);
    await p.waitForFunction(() => !document.querySelector('.scelta.giusta'), null, { timeout: 5000 });
  }
}, { profilo: { livelli: { giorni: 3 } } });

prova('soldi: troppi, si tolgono, prezzo esatto', async (p) => {
  await p.click('#vai-autonomia');
  await p.click('#vai-soldi');
  const prezzo = parseInt(await p.textContent('.prezzo'), 10);
  for (let i = 0; i <= prezzo; i++) await p.click('[data-taglio="1"]');
  await p.click('#btn-paga');
  assicura(await progresso(p) === 0, 'accettato un euro di troppo');
  await p.click('[data-messo="0"]');
  await p.click('#btn-paga');
  assicura(await progresso(p) === 1, 'prezzo esatto rifiutato');
});

prova('contenuti di autonomia coerenti', async (p) => {
  const male = await p.evaluate(() => {
    const a = DATA.autonomia, m = [];
    const doppi = (l) => new Set(l).size !== l.length;
    if (doppi(a.soldi.map(x => x.id)) || doppi(a.azioni.map(x => x.id))) m.push('id doppi');
    a.azioni.forEach(s => { if (s.passi.length < 3 || doppi(s.passi.map(x => x.testo))) m.push(s.id); });
    [[1, 5], [3, 9], [6, 20]].forEach(([x, y]) => { if (a.soldi.filter(s => s.prezzo >= x && s.prezzo <= y).length < 5) m.push('pochi prezzi ' + x); });
    return m;
  });
  assicura(!male.length, male.join());
});

/* ---------- percorso di oggi ---------- */

const oggi = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const statoPercorso = (p) => p.evaluate(() => JSON.parse(localStorage.profili).profili[0].percorso);

// gioca il percorso salvato fino in fondo, qualunque gioco proponga
async function giocaPercorso(p) {
  await p.click('#vai-percorso');
  for (let passi = 0; passi < 40; passi++) {
    await p.waitForSelector('#btn-tappa, #btn-altro, #btn-ancora, .barra-livello', { timeout: 6000 });
    if (await p.isVisible('#btn-altro')) return;
    if (await p.isVisible('#btn-ancora')) { await p.click('#btn-ancora'); continue; }
    if (await p.isVisible('#btn-tappa')) await p.click('#btn-tappa');
    const s = await statoPercorso(p);
    if (s.indice >= s.tappe.length) { await p.waitForSelector('#btn-altro, #btn-ancora', { timeout: 6000 }); continue; }
    await p.evaluate(() => { document.getElementById('app').firstElementChild.dataset.vecchia = '1'; });
    await risolvi(p, s.tappe[s.indice]);
    // la schermata cambia quando finisce il complimento
    await p.waitForFunction(() => !document.querySelector('[data-vecchia]'), null, { timeout: 7000 });
  }
  throw new Error('il percorso non finisce');
}
const conTappe = (tappe, extra) => ({ profilo: { percorso: { data: oggi(), tappe, indice: 0, giri: 0 }, ...extra } });

for (const [nome, tappe] of Object.entries({
  A: ['trova-numeri', 'forme', 'problemi'],
  B: ['linea', 'trova-lettere', 'trova-parole'],
  C: ['completa', 'trova-inglese', 'scienze-cibo', 'soldi'],
  D: ['scienze-dieta', 'giorni'],
  E: ['scienze-nascita', 'azioni', 'orologio'],
  F: ['scienze-scheletro', 'sillabe'],
})) {
  prova(`percorso ${nome}: ${tappe.join(', ')}`, async (p) => {
    await giocaPercorso(p);
    const prof = await p.evaluate(() => JSON.parse(localStorage.profili).profili[0]);
    assicura(prof.percorsiFatti.join() === oggi(), 'giorno non registrato');
    await p.click('#btn-fine');
    assicura(/finito/.test(await p.textContent('#vai-percorso')), 'la home non lo dice');
  }, conTappe(tappe, { progressoGlobale: 8 }));   // 8: a metà si sale anche di livello
}

prova('percorso: anche «scrivi» fa avanzare la tappa', async (p) => {
  await p.click('#vai-percorso');
  // si rientra finché non esce la I, che è facile da tracciare
  for (let i = 0; i < 200; i++) {
    await p.click('#btn-tappa');
    if (await p.textContent('#guida') === 'I') break;
    await p.click('#btn-casa');
    await p.click('#vai-percorso');
  }
  const r = await p.locator('#lavagna-canvas').boundingBox();
  const x = r.x + r.width / 2;
  await p.mouse.move(x, r.y + 50);
  await p.mouse.down();
  await p.mouse.move(x, r.y + 190, { steps: 30 });
  await p.mouse.up();
  await p.click('#btn-fatto');
  assicura((await statoPercorso(p)).indice === 1, 'tappa non chiusa');
  await p.waitForSelector('#btn-altro', { timeout: 6000 });
}, conTappe(['scrivi-lettere']));

prova('percorso: composto da tutte le materie, si interrompe e riprende', async (p) => {
  await p.click('#vai-percorso');
  const s = await statoPercorso(p);
  assicura(s.tappe.length === 6 && new Set(s.tappe).size === 6, 'tappe: ' + s.tappe);
  assicura(await p.locator('.tappa').count() === 6, 'tabellone');
  await p.click('#btn-tappa');
  assicura(await p.isVisible('.barra-livello .pallini'), 'pallini assenti');
  await p.click('#btn-casa');
  assicura(/Continua/.test(await p.textContent('#vai-percorso')), 'non riprende');
  await p.click('#vai-matematica');
  await p.click('#vai-problemi');
  assicura(!(await p.locator('.pallini').count()), 'gioco libero contato nel percorso');
  await p.click('#btn-casa');
  await p.click('#vai-percorso');
  assicura((await statoPercorso(p)).tappe.join() === s.tappe.join(), 'percorso cambiato');
});

prova('percorso: solo le materie scelte dal genitore, almeno una', async (p) => {
  await apriGenitori(p);
  for (const m of ['matematica', 'italiano', 'inglese', 'scienze', 'autonomia']) await p.click(`[data-materia="${m}"]`);
  await p.click('#btn-casa');
  await p.click('#vai-percorso');
  const t = (await statoPercorso(p)).tappe;
  assicura(t.join() && t.every(x => ['orologio', 'giorni', 'soldi', 'azioni'].includes(x)), 'tappe: ' + t);
});

/* ---------- copia di sicurezza ---------- */

const scegliFile = async (p, pulsante, contenuto) => {
  const [f] = await Promise.all([p.waitForEvent('filechooser'), p.click(pulsante)]);
  await f.setFiles({ name: 'impara-con-me.txt', mimeType: 'text/plain', buffer: Buffer.from(contenuto) });
};

prova('copia: salva, azzera, ripristina', async (p) => {
  await apriGenitori(p);
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#btn-salva-copia')]);
  const testo = fs.readFileSync(await d.path(), 'utf8');
  await p.click('#btn-azzera');
  await p.click('#btn-azzera');
  await scegliFile(p, '#btn-ripristina', testo);
  await p.click('#btn-conferma-ripristino');
  const prof = await p.evaluate(() => JSON.parse(localStorage.profili).profili);
  assicura(prof.length === 1 && prof[0].statistiche.problemi.giusti === 3 && prof[0].progressoGlobale === 25, JSON.stringify(prof));
}, { profilo: { progressoGlobale: 25, statistiche: { problemi: { giusti: 3, sbagliati: 1, items: {} } } } });

prova('copia: vecchia o malfatta non fa danni', async (p) => {
  await apriGenitori(p);
  await scegliFile(p, '#btn-ripristina', 'ciao');
  await p.waitForFunction(() => /❌/.test(document.getElementById('zona-ripristino').textContent));
  await scegliFile(p, '#btn-ripristina', JSON.stringify({ app: 'impara-con-me', data: 'x', profili: [
    { id: 'a', nome: 'Sofia', genere: 'f', progressoGlobale: 5 },
    { id: '"><img src=x onerror=window.__male=1>', nome: '<img src=x onerror=window.__male=1>', genere: 'm',
      livelli: { problemi: '<img src=x onerror=window.__male=1>' }, statistiche: { problemi: { giusti: '<img src=x onerror=window.__male=1>' } } },
    'rotto', null,
  ] }));
  await p.click('#btn-conferma-ripristino');
  await p.click('.riga-profilo:nth-child(2) .btn-profilo');
  await p.waitForTimeout(300);
  const [prof, male] = await p.evaluate(() => [JSON.parse(localStorage.profili).profili, window.__male]);
  assicura(!male, 'codice del file eseguito');
  assicura(prof.length === 2 && prof[0].progressoGlobale === 25, 'progressi persi');
}, { profilo: { progressoGlobale: 25 } });

prova('copia: si ripristina anche al primo avvio', async (p) => {
  await p.evaluate(() => { localStorage.profili = '{"profili":[]}'; });
  await p.reload();
  await scegliFile(p, '#btn-ho-copia', JSON.stringify({ app: 'impara-con-me', data: new Date(), profili: [{ id: 'z', nome: 'Luca', genere: 'm', progressoGlobale: 31 }] }));
  await p.click('#btn-conferma-ripristino');
  await p.click('#vai-percorso');
  await attendiDetta(p, 'percorso di oggi');
});

prova('schermo piccolo: tutto visibile senza scorrere', async (p) => {
  // il pulsante o la tessera più in basso deve stare nello schermo
  const controlla = async (cosa, sel = 'button, .sillaba-tile') => {
    const fuori = await p.evaluate((q) => Math.max(...[...document.querySelectorAll(q)].map(b => b.getBoundingClientRect().bottom)) - innerHeight, sel);
    if (fuori > 0) male.push(`${cosa} +${Math.round(fuori)}px`);
  };
  const male = [];
  for (const [w, h] of [[390, 664], [320, 568]]) {
    await p.setViewportSize({ width: w, height: h });
    await controlla(`home ${w}`);
    for (const m of ['matematica', 'italiano', 'scienze', 'autonomia']) {
      await p.click('#vai-' + m);
      await controlla(`${m} ${w}`);
      await p.click('#btn-casa');
    }
    for (const v of ['orologio', 'giorni', 'soldi', 'azioni']) {
      await p.click('#vai-autonomia');
      await p.click('#vai-' + v);
      await controlla(`${v} ${w}`);
      await p.click('#btn-casa');
    }
    await p.click('#vai-matematica');
    // il caso più alto: due righe di leve e il testo più lungo
    await p.evaluate(() => { DATA.lineaNumeri.elenco = DATA.lineaNumeri.elenco.filter(x => x.a === 12); });
    await p.click('#vai-linea');
    await controlla(`linea ${w}`, '.leva, .linea-conto');
    await p.click('#btn-casa');
    await p.click('#vai-italiano');
    await p.click('#vai-sillabe');
    await p.click('[data-gruppo="m"]');
    await controlla(`sillabe ${w}`);
    await p.click('#btn-casa');
    await p.click('#vai-percorso');
    await controlla(`percorso ${w}`);
    await p.click('#btn-casa');
  }
  await p.setViewportSize({ width: 390, height: 664 });
  await apriRipeti(p);
  await p.click('#btn-microfono');
  await p.waitForSelector('#btn-avanti:visible', { timeout: 9000 });
  await controlla('ripeti');
  assicura(!male.length, male.join(', '));
}, { dispositivo: { microfono: 'riascolta' }, profilo: { livelli: { orologio: 3, giorni: 3, soldi: 3, azioni: 3 } } });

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
  await Promise.all(Array.from({ length: 6 }, lavora));
  await browser.close();
  server.close();
  console.log(falliti ? `\n${falliti} prove fallite` : '\nTutto a posto');
  process.exit(falliti ? 1 : 0);
})();
