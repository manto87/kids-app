/* ============================================================
   Impara con Me — copia di sicurezza dei progressi.
   I dati vivono solo sul telefono: qui diventano un file che il
   genitore conserva dove vuole, e si rileggono da quel file.
   Il file può arrivare da chiunque: di ciò che contiene si tiene
   solo quello che si riconosce, mai l'oggetto così com'è.
   ============================================================ */

const Copia = (function () {
  'use strict';

  const FIRMA = 'impara-con-me';
  const STAGIONI = ['primavera', 'estate', 'autunno', 'inverno'];
  const MATERIE = ['matematica', 'italiano', 'inglese', 'scienze', 'autonomia'];

  const intero = (v, max = 1e6) => Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
  const oggetto = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const mappa = (v, trasforma) => {
    const esito = {};
    for (const [k, x] of Object.entries(oggetto(v))) {
      if (k !== '__proto__' && k.length <= 40) esito[k] = trasforma(x);
    }
    return esito;
  };
  const conteggio = (v) => ({ giusti: intero(oggetto(v).giusti), sbagliati: intero(oggetto(v).sbagliati) });

  function pulisciProfilo(p) {
    p = oggetto(p);
    if (p.genere !== 'm' && p.genere !== 'f') return null;
    const profilo = {
      id: /^[\w-]{1,40}$/.test(p.id) ? p.id : 'p' + Math.random().toString(36).slice(2, 10),
      nome: typeof p.nome === 'string' ? p.nome.trim().slice(0, 16) : '',
      genere: p.genere,
      numScelte: p.numScelte === 3 ? 3 : 2,
      maiuscole: p.maiuscole !== false,
      adattiva: p.adattiva !== false,
      livelli: mappa(p.livelli, v => Math.max(1, intero(v, 3))),
      recenti: mappa(p.recenti, v => Array.isArray(v) ? v.slice(-12).map(x => x ? 1 : 0) : []),
      statistiche: mappa(p.statistiche, v => ({ ...conteggio(v), items: mappa(oggetto(v).items, conteggio) })),
      progressoGlobale: intero(p.progressoGlobale),
      accessoriStagione: {},
      percorsiFatti: Array.isArray(p.percorsiFatti)
        ? p.percorsiFatti.filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).slice(-400) : [],
    };
    for (const [k, v] of Object.entries(mappa(p.accessoriStagione, x => x))) {
      if (STAGIONI.includes(v)) profilo.accessoriStagione[k] = v;
    }
    const materie = Array.isArray(p.percorsoMaterie) ? MATERIE.filter(m => p.percorsoMaterie.includes(m)) : [];
    if (materie.length) profilo.percorsoMaterie = materie;
    return profilo;
  }

  function crea(profili) {
    return JSON.stringify({ app: FIRMA, formato: 1, data: new Date().toISOString(), profili });
  }

  // → { data: Date|null, profili: [...] }, oppure null se non è una copia valida
  function leggi(testo) {
    let d;
    try { d = JSON.parse(testo); } catch { return null; }
    if (!d || d.app !== FIRMA || !Array.isArray(d.profili)) return null;
    const profili = d.profili.slice(0, 50).map(pulisciProfilo).filter(Boolean);
    if (!profili.length) return null;
    const data = new Date(d.data);
    return { data: isNaN(data) ? null : data, profili };
  }

  /* Unisce senza mai far perdere strada a un bambino: se è già presente
     (stesso id, o stesso nome e genere) vince chi ha più progressi.
     A parità vince la copia, così si recupera un "Azzera" di troppo. */
  function unisci(locali, copiati) {
    const profili = [...locali];
    const esito = [];
    for (const c of copiati) {
      let i = profili.findIndex(p => p.id === c.id);
      if (i < 0) i = profili.findIndex(p => c.nome && p.genere === c.genere && (p.nome || '').toLowerCase() === c.nome.toLowerCase());
      if (i < 0) { profili.push(c); esito.push({ nome: c.nome, cosa: 'aggiunto' }); }
      else if ((c.progressoGlobale || 0) >= (profili[i].progressoGlobale || 0)) {
        profili[i] = { ...c, id: profili[i].id };
        esito.push({ nome: c.nome, cosa: 'ripristinato' });
      } else esito.push({ nome: c.nome, cosa: 'più avanti qui' });
    }
    return { profili, esito };
  }

  /* Apre la condivisione del telefono (Salva su File, WhatsApp, email...)
     oppure scarica il file. Si usa .txt perché molti telefoni non
     permettono di condividere file .json.
     → 'condivisa' | 'scaricata' | 'annullata' */
  async function salva(testo) {
    const oggi = new Date();
    const giorno = [oggi.getFullYear(), oggi.getMonth() + 1, oggi.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const file = new File([testo], `impara-con-me-${giorno}.txt`, { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return 'condivisa'; }
      catch (e) { if (e && e.name === 'AbortError') return 'annullata'; }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return 'scaricata';
  }

  return { crea, leggi, unisci, salva };
})();
