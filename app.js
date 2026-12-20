// Jardin Réunion — appli perso, 100 % côté navigateur.
// Les clés API restent dans le stockage local du téléphone, jamais dans le code.

const PLANTNET = 'https://my-api.plantnet.org';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'];
const ZONES = {
  littoral: 'littoral (0 à 400 m, chaud toute l\'année)',
  'mi-pentes': 'mi-pentes (400 à 1000 m, plus frais et humide)',
  hauts: 'les Hauts (au-dessus de 1000 m, frais, risque de gel l\'hiver)',
};
const EST_OUEST = { est: 'côte Est / au vent (très pluvieuse)', ouest: 'côte Ouest / sous le vent (sèche)', sud: 'Sud', nord: 'Nord' };

// ---------- Stockage ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('jr.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { localStorage.setItem('jr.' + k, JSON.stringify(v)); },
};
const settings = () => ({
  plantnetKey: '', geminiKey: '', model: DEFAULT_MODELS[0], project: 'k-western-indian-ocean',
  zone: 'littoral', cote: 'ouest', autoSpeak: true, ...store.get('settings', {}),
});
const saveSettings = (s) => store.set('settings', s);
const garden = () => store.get('garden', []);
const saveGarden = (g) => {
  try { store.set('garden', g); return true; }
  catch { toast('Mémoire pleine : supprime une plante ou exporte ton jardin.'); return false; }
};

// ---------- Utilitaires ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDate = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const daysAgo = (t) => Math.floor((Date.now() - t) / 86400000);
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
const icon = {
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-4.4-9.2-9A5.3 5.3 0 0 1 12 6.4 5.3 5.3 0 0 1 21.2 12C19 16.6 12 21 12 21Z"/><path d="M12 10v6M9 13h6"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  leaf: '<svg viewBox="0 0 24 24"><path d="M12 21V11"/><path d="M12 11c0-4 3-7 8-7 0 5-3 8-8 7Z"/><path d="M12 14c0-3-2.5-5.5-7-5.5 0 4 2.5 6.5 7 5.5Z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17h.01"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 8a3.5 3.5 0 0 1 0 7Z"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/></svg>',
};

// Mini rendu Markdown sûr (titres, listes, gras, italique)
function md(text = '') {
  const lines = esc(text).split('\n');
  let html = ''; let inList = false;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  for (const raw of lines) {
    const l = raw.trim();
    const li = l.match(/^[-*•]\s+(.*)/) || l.match(/^\d+[.)]\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (!l) continue;
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) html += h[1].length <= 1 ? `<h2>${inline(h[2])}</h2>` : `<h3>${inline(h[2])}</h3>`;
    else html += `<p>${inline(l)}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}
const plainText = (t) => t.replace(/[#*_`>]/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\n{2,}/g, '. ');

// Compression des photos avant envoi (bord max 1280 px)
async function compress(file, max = 1280, quality = 0.85) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let w, h, src;
  if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
  else {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const r = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  return { blob, dataUrl: c.toDataURL('image/jpeg', quality) };
}
async function thumb(dataUrl, max = 360) {
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = dataUrl; });
  const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

// ---------- Saison à La Réunion ----------
function season(d = new Date()) {
  const m = d.getMonth() + 1;
  if (m >= 11 || m <= 4) return {
    ico: icon.rain, name: 'Été austral, saison des pluies',
    tip: m >= 1 && m <= 3 ? 'Pic cyclonique : tuteure, taille ce qui casse, surveille les champignons.' : 'Chaleur et averses : arrose tôt le matin et surveille les ravageurs.',
  };
  return {
    ico: icon.sun, name: 'Hiver austral, saison sèche',
    tip: m >= 6 && m <= 8 ? 'Temps frais et sec : espace les arrosages, paille le sol, bonne période pour planter.' : 'Saison de transition : bon moment pour planter et bouturer.',
  };
}

// fetch avec délai maximum : jamais d'attente infinie
async function fetchT(url, opts = {}, ms = 60000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctl.signal }); }
  catch (e) { if (e.name === 'AbortError') throw new Error(`pas de réponse après ${Math.round(ms / 1000)} s`); throw e; }
  finally { clearTimeout(t); }
}

// ---------- API Pl@ntNet ----------
async function plantnet(path, { files = [], organs = [], params = {}, field = 'images' } = {}) {
  const s = settings();
  if (!s.plantnetKey) throw new Error('Ajoute ta clé Pl@ntNet dans les Réglages.');
  const q = new URLSearchParams({ 'api-key': s.plantnetKey, lang: 'fr', ...params });
  const opts = {};
  if (files.length) {
    const fd = new FormData();
    files.forEach((f, i) => { fd.append(field, f, `photo${i + 1}.jpg`); fd.append('organs', organs[i] || 'auto'); });
    opts.method = 'POST'; opts.body = fd;
  }
  let r;
  try { r = await fetchT(`${PLANTNET}${path}?${q}`, opts, 45000); }
  catch (e) { throw new Error(/réponse/.test(e.message) ? `Pl@ntNet : ${e.message}.` : 'Pl@ntNet injoignable (réseau, ou domaine non autorisé pour la clé).'); }
  if (r.status === 404) return { results: [], notFound: true };
  if (r.status === 401 || r.status === 403) throw new Error('Clé Pl@ntNet refusée : vérifie la clé et le domaine autorisé.');
  if (r.status === 429) throw new Error('Quota Pl@ntNet du jour atteint (500 par jour).');
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const err = new Error(`Pl@ntNet a répondu ${r.status}${j.message ? ` : ${j.message}` : ''}.`); err.status = r.status; throw err;
  }
  const data = await r.json();
  if (typeof data.remainingIdentificationRequests === 'number') store.set('quota', { n: data.remainingIdentificationRequests, t: Date.now() });
  return data;
}

// ---------- API Gemini ----------
function systemPrompt() {
  const s = settings();
  const plants = garden().map((p) => p.common || p.name).slice(0, 40).join(', ');
  return `Tu es l'assistant jardin de Nicolas, jardinier à La Réunion (océan Indien, hémisphère Sud, climat tropical).
Son jardin : ${ZONES[s.zone] || s.zone}, ${EST_OUEST[s.cote] || s.cote}.
Plantes déjà dans son jardin : ${plants || 'aucune enregistrée pour l\'instant'}.
Règles :
- Réponds en français simple et concret, comme un jardinier expérimenté de La Réunion.
- Tiens compte du climat local : saison des pluies et cyclones de novembre à avril, saison sèche de mai à octobre, sols volcaniques, altitude.
- Pour les traitements, propose d'abord des solutions écologiques (gestes manuels, auxiliaires, purins, savon noir, huile de neem, bouillie bordelaise avec modération…), et le chimique seulement en dernier recours en le signalant clairement.
- Donne des quantités, des fréquences et des gestes précis.
- Si tu n'es pas sûr, dis-le franchement et dis ce qu'il faut observer pour trancher.
- Signale les plantes envahissantes à La Réunion (liste des espèces exotiques envahissantes) quand c'est pertinent.`;
}

async function gemini({ prompt, images = [], history = [], maxTokens = 4000 }) {
  const s = settings();
  if (!s.geminiKey) throw new Error('Ajoute ta clé Gemini dans les Réglages.');
  const parts = [{ text: prompt }];
  for (const d of images) parts.push({ inline_data: { mime_type: 'image/jpeg', data: d.split(',')[1] } });
  const body = {
    system_instruction: { parts: [{ text: systemPrompt() }] },
    contents: [...history, { role: 'user', parts }],
    generationConfig: { maxOutputTokens: maxTokens },
  };
  const models = [...new Set([s.model, ...DEFAULT_MODELS].filter(Boolean))];
  let lastErr;
  for (const m of models) {
    let r;
    try {
      r = await fetchT(`${GEMINI}/models/${encodeURIComponent(m)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.geminiKey }, body: JSON.stringify(body),
      }, images.length ? 90000 : 60000);
    } catch (e) { lastErr = new Error(/réponse/.test(e.message) ? `Gemini (${m}) : ${e.message}.` : 'Gemini injoignable (réseau).'); continue; }
    if (r.status === 400 || r.status === 401 || r.status === 403) {
      const j = await r.json().catch(() => ({}));
      const msg = j?.error?.message || '';
      if (/API key/i.test(msg)) throw new Error('Clé Gemini refusée : vérifie-la dans les Réglages.');
      lastErr = new Error(`Gemini (${m}) : ${msg || r.status}`); continue;
    }
    if (r.status === 429) { lastErr = new Error('Quota Gemini du jour atteint pour ce modèle.'); continue; }
    if (r.status === 404) { lastErr = new Error(`Modèle ${m} introuvable.`); continue; }
    if (!r.ok) { lastErr = new Error(`Gemini a répondu ${r.status}.`); continue; }
    const j = await r.json();
    const cand = j?.candidates?.[0];
    const text = cand?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('') || '';
    if (!text) {
      const why = j?.promptFeedback?.blockReason || cand?.finishReason || 'inconnue';
      lastErr = new Error(`Réponse vide de Gemini (${m}, raison : ${why}).`); continue;
    }
    if (m !== s.model) toast(`Réponse via ${m} (modèle principal indisponible).`);
    return text;
  }
  throw lastErr || new Error('Gemini indisponible.');
}

async function plantSheet(name, common) {
  return gemini({
    prompt: `Fais la fiche d'entretien de « ${name} »${common ? ` (${common})` : ''} pour mon jardin à La Réunion.
Structure exactement avec ces titres Markdown de niveau 3 :
### En bref
(2 phrases : ce que c'est, origine, indigène/endémique/exotique à La Réunion, envahissante ou non)
### Arrosage
(fréquence selon la saison des pluies et la saison sèche, signes d'excès et de manque)
### Lumière et emplacement
### Sol et plantation
(type de sol, période idéale de plantation à La Réunion, espacement, multiplication)
### Croissance et taille
### Engrais
### Problèmes fréquents
(ravageurs et maladies courants ici, avec la solution écologique)
### Astuce de pro
Sois concis : des listes courtes, pas de blabla.`,
  });
}

// ---------- Synthèse et reconnaissance vocale ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function speak(text) {
  if (!('speechSynthesis' in window)) return toast('Lecture vocale non disponible sur ce navigateur.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(plainText(text).slice(0, 3000));
  u.lang = 'fr-FR';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith('fr'));
  if (v) u.voice = v;
  u.rate = 1.03;
  speechSynthesis.speak(u);
}
function listen({ onInterim, onFinal, onEnd }) {
  if (!SR) { toast('Reconnaissance vocale non disponible : utilise Chrome.'); return null; }
  const rec = new SR();
  rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = false;
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t; else interim += t;
    }
    onInterim?.(finalText + interim);
  };
  rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Autorise le micro pour parler à l\'appli.'); else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Micro : ' + e.error); };
  rec.onend = () => { if (finalText.trim()) onFinal?.(finalText.trim()); onEnd?.(); };
  rec.start();
  return rec;
}

// ---------- Sélecteur de photos réutilisable ----------
function photoPicker(container, { max = 5, organs = true, key = 'photos' } = {}) {
  // Les photos sont aussi gardées en mémoire de session : sur Android, Chrome recharge parfois la page
  // au retour de l'appareil photo, et sans ça la photo serait perdue.
  const skey = 'jr.pick.' + key;
  const items = [];
  try {
    for (const it of JSON.parse(sessionStorage.getItem(skey) || '[]')) {
      const bin = atob(it.dataUrl.split(',')[1]); const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      items.push({ dataUrl: it.dataUrl, organ: it.organ, blob: new Blob([u8], { type: 'image/jpeg' }) });
    }
  } catch { /* rien à restaurer */ }
  const persist = () => { try { sessionStorage.setItem(skey, JSON.stringify(items.map(({ dataUrl, organ }) => ({ dataUrl, organ })))); } catch { /* mémoire pleine : tant pis */ } };
  // Deux entrées : l'appareil photo (capture) et la galerie. Sur Android, « capture » sans « multiple » ouvre directement l'appareil photo.
  const mk = (camera) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.hidden = true;
    if (camera) i.setAttribute('capture', 'environment'); else i.multiple = true;
    container.after(i); return i;
  };
  const cam = mk(true); const gal = mk(false);
  const organOpts = [['auto', 'Auto'], ['leaf', 'Feuille'], ['flower', 'Fleur'], ['fruit', 'Fruit'], ['bark', 'Écorce']];
  const buttons = (big) => `<div class="pick-btns${big ? ' big' : ''}">
      <button class="btn" data-cam>${icon.camera} Photo</button>
      <button class="btn secondary" data-gal>${icon.image} Galerie</button></div>`;
  function bind() {
    $$('[data-cam]', container).forEach((b) => b.onclick = () => cam.click());
    $$('[data-gal]', container).forEach((b) => b.onclick = () => gal.click());
  }
  function render() {
    if (!items.length) {
      container.innerHTML = `<div class="dropzone">${icon.camera}<b>Photographie la plante</b><span class="small">Jusqu'à ${max} photos de la même plante. Une fleur ou une feuille bien nette, c'est l'idéal.</span>${buttons(true)}</div>`;
      bind(); return;
    }
    container.innerHTML = `<div class="photos">${items.map((it, i) => `
      <div class="photo"><img src="${it.dataUrl}" alt="Photo ${i + 1}">
        <button class="rm" data-i="${i}" aria-label="Retirer">${icon.x}</button>
        ${organs ? `<select data-i="${i}" aria-label="Organe photographié">${organOpts.map(([v, l]) => `<option value="${v}" ${it.organ === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      </div>`).join('')}</div>
      ${items.length < max ? `<div style="margin-top:10px">${buttons(false)}</div>` : ''}`;
    $$('.rm', container).forEach((b) => b.onclick = () => { items.splice(+b.dataset.i, 1); persist(); render(); });
    $$('select', container).forEach((s) => s.onchange = () => { items[+s.dataset.i].organ = s.value; persist(); });
    bind();
  }
  const onPick = (input) => async () => {
    for (const f of [...input.files].slice(0, max - items.length)) {
      try { const c = await compress(f); items.push({ ...c, organ: 'auto' }); } catch { toast('Impossible de lire cette image.'); }
    }
    input.value = ''; persist(); render();
  };
  cam.onchange = onPick(cam); gal.onchange = onPick(gal);
  render();
  return { items, open: () => cam.click(), clear: () => { items.length = 0; persist(); render(); } };
}

// ---------- Vues ----------
const views = {};

views.home = () => {
  const s = settings(); const se = season(); const q = store.get('quota');
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  const g = garden();
  const thirsty = g.filter((p) => p.watered && daysAgo(p.watered) >= 7).length;
  return `
  <section class="hero">
    <svg class="hero-leaf" viewBox="0 0 24 24"><path d="M12 21V11"/><path d="M12 11c0-4 3-7 8-7 0 5-3 8-8 7Z"/><path d="M12 14c0-3-2.5-5.5-7-5.5 0 4 2.5 6.5 7 5.5Z"/></svg>
    <h1>${hello} Nicolas</h1>
    <p>${g.length ? `${g.length} plante${g.length > 1 ? 's' : ''} dans ton jardin` : 'Ton jardin tropical, dans ta poche.'}</p>
    <div class="season">${se.ico}<div><b>${se.name}</b>${se.tip}</div></div>
  </section>
  ${!s.plantnetKey || !s.geminiKey ? `<a href="#/reglages" class="banner" style="text-decoration:none;color:inherit">${icon.alert}<div><b>Termine la configuration</b><div class="small muted">Ajoute ${!s.plantnetKey ? 'ta clé Pl@ntNet' : ''}${!s.plantnetKey && !s.geminiKey ? ' et ' : ''}${!s.geminiKey ? 'ta clé Gemini' : ''} pour activer toutes les fonctions.</div></div></a>` : ''}
  <div class="actions">
    <a class="action leaf" href="#/identifier"><div class="ico">${icon.camera}</div><b>Identifier</b><span>Quelle est cette plante ?</span></a>
    <a class="action hibiscus" href="#/soigner"><div class="ico">${icon.heart}</div><b>Soigner</b><span>Maladie, ravageur, feuilles abîmées</span></a>
    <a class="action lagoon" href="#/assistant"><div class="ico">${icon.mic}</div><b>Parler</b><span>Pose ta question à voix haute</span></a>
    <a class="action sun" href="#/jardin"><div class="ico">${icon.leaf}</div><b>Mon jardin</b><span>${thirsty ? `${thirsty} plante${thirsty > 1 ? 's' : ''} pas arrosée${thirsty > 1 ? 's' : ''} depuis 7 j` : 'Fiches, notes, arrosages'}</span></a>
  </div>
  ${q ? `<p class="tiny" style="text-align:center">Pl@ntNet : ${q.n} identifications restantes aujourd'hui</p>` : ''}`;
};

views.identifier = () => `
  <h1>Identifier une plante</h1>
  <p class="muted">Flore de l'océan Indien occidental (Réunion, Maurice, Madagascar…).</p>
  <div class="card"><div id="picker"></div>
    <button class="btn block" id="go" style="margin-top:14px">${icon.leaf} Identifier</button></div>
  <div id="results"></div>`;
views.identifier.mount = () => {
  const picker = photoPicker($('#picker'), { key: 'identifier' });
  const out = $('#results');
  $('#go').onclick = async () => {
    if (!picker.items.length) return picker.open();
    const btn = $('#go'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Analyse en cours…';
    out.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
    try {
      const s = settings();
      const files = picker.items.map((i) => i.blob); const organs = picker.items.map((i) => i.organ);
      let data = await plantnet(`/v2/identify/${s.project}`, { files, organs, params: { 'include-related-images': 'true', 'nb-results': '5' } });
      if (data.notFound || !data.results?.length) {
        out.innerHTML = `<div class="card empty">${icon.alert}<h3>Aucune plante reconnue</h3><p>Essaie une photo plus nette d'une fleur ou d'une feuille, sur un fond simple.</p>
          ${s.project !== 'all' ? '<button class="btn secondary" id="world">Chercher dans la flore mondiale</button>' : ''}</div>`;
        const w = $('#world'); if (w) w.onclick = async () => {
          w.disabled = true; w.innerHTML = '<span class="spinner"></span>';
          try { data = await plantnet('/v2/identify/all', { files, organs, params: { 'include-related-images': 'true', 'nb-results': '5' } }); renderResults(data, picker, out); }
          catch (e) { toast(e.message); w.disabled = false; w.textContent = 'Réessayer'; }
        };
        return;
      }
      renderResults(data, picker, out);
    } catch (e) {
      out.innerHTML = `<div class="card">${icon.alert}<p><b>Oups.</b> ${esc(e.message)}</p></div>`;
    } finally { btn.disabled = false; btn.innerHTML = `${icon.leaf} Identifier`; }
  };
};
function renderResults(data, picker, out) {
  out.innerHTML = `<div class="section-title"><h2>Résultats</h2><span class="tiny">${data.remainingIdentificationRequests ?? ''} restantes</span></div>` +
    data.results.map((r, i) => {
      const sp = r.species; const pct = Math.round(r.score * 100);
      const img = r.images?.[0]?.url?.m || r.images?.[0]?.url?.s || '';
      return `<div class="card result">
        ${img ? `<img class="thumb" src="${esc(img)}" alt="" loading="lazy">` : `<div class="thumb"></div>`}
        <div><h3>${esc(sp.scientificNameWithoutAuthor)}</h3>
          <div class="common">${esc((sp.commonNames || []).slice(0, 3).join(', ') || sp.family?.scientificNameWithoutAuthor || '')}</div>
          <div class="row between small"><span class="badge ${pct >= 50 ? 'leaf' : pct >= 20 ? 'sun' : 'hibiscus'}">${pct} %</span><span class="tiny">${esc(sp.family?.scientificNameWithoutAuthor || '')}</span></div>
          <div class="meter ${pct >= 50 ? '' : pct >= 20 ? 'mid' : 'low'}" style="margin-top:6px"><i style="width:${Math.max(pct, 3)}%"></i></div></div>
        <div class="result-actions">
          <button class="btn small" data-sheet="${i}">Fiche entretien</button>
          <button class="btn small secondary" data-add="${i}">${icon.plus} Mon jardin</button>
        </div>
        <div class="sheet-${i}" style="grid-column:1/-1"></div>
      </div>`;
    }).join('') + '<p class="tiny" style="text-align:center">Identification : Pl@ntNet. Vérifie toujours le résultat sur le terrain.</p>';
  const meta = (i) => { const sp = data.results[i].species; return { name: sp.scientificNameWithoutAuthor, common: (sp.commonNames || [])[0] || '', family: sp.family?.scientificNameWithoutAuthor || '' }; };
  $$('[data-sheet]', out).forEach((b) => b.onclick = async () => {
    const i = +b.dataset.sheet; const m = meta(i); const box = $(`.sheet-${i}`, out);
    b.disabled = true; b.innerHTML = '<span class="spinner"></span> Rédaction…';
    try { const t = await plantSheet(m.name, m.common); box.innerHTML = `<div class="prose" style="margin-top:12px">${md(t)}</div>`; data.results[i]._sheet = t; b.remove(); }
    catch (e) { toast(e.message); b.disabled = false; b.textContent = 'Fiche entretien'; }
  });
  $$('[data-add]', out).forEach((b) => b.onclick = async () => {
    const i = +b.dataset.add; const m = meta(i);
    const photo = picker.items[0] ? await thumb(picker.items[0].dataUrl) : '';
    const g = garden();
    const item = { id: uid(), ...m, photo, added: Date.now(), watered: null, waterLog: [], notes: '', sheet: data.results[i]._sheet || '' };
    g.unshift(item);
    if (saveGarden(g)) { b.disabled = true; b.textContent = 'Ajoutée ✓'; toast(`${m.common || m.name} ajoutée à ton jardin`); }
  });
}

views.soigner = () => {
  const g = garden();
  return `
  <h1>Soigner une plante</h1>
  <p class="muted">Photo du problème (feuille tachée, insectes, pourriture…). Pl@ntNet et l'IA croisent leurs avis.</p>
  <div class="card"><div id="picker"></div></div>
  <div class="card">
    <label class="field"><span>Quelle plante ?</span>
      <input type="text" id="plant" list="garden-list" placeholder="Ex. : manguier, letchi, hibiscus… (facultatif)"></label>
    <datalist id="garden-list">${g.map((p) => `<option value="${esc(p.common ? `${p.common} (${p.name})` : p.name)}">`).join('')}</datalist>
    <label class="field" style="margin-bottom:0"><span>Ce que tu observes</span>
      <div style="position:relative"><textarea id="symptoms" placeholder="Ex. : taches noires sur les feuilles depuis les pluies, petites bêtes blanches dessous…"></textarea>
      <button class="icon-btn" id="dictate" aria-label="Dicter" style="position:absolute;right:6px;bottom:8px;color:var(--lagoon)">${icon.mic}</button></div></label>
  </div>
  <button class="btn block" id="go">${icon.heart} Lancer le diagnostic</button>
  <div id="results" style="margin-top:16px"></div>`;
};
views.soigner.mount = () => {
  const picker = photoPicker($('#picker'), { organs: false, key: 'soigner' });
  ['plant', 'symptoms'].forEach((id) => {
    const el = $('#' + id); const k = 'jr.soigner.' + id;
    if (!el.value) el.value = sessionStorage.getItem(k) || '';
    el.addEventListener('input', () => sessionStorage.setItem(k, el.value));
  });
  let rec = null;
  $('#dictate').onclick = () => {
    const ta = $('#symptoms'); const base = ta.value ? ta.value.trim() + ' ' : '';
    if (rec) { rec.stop(); return; }
    $('#dictate').style.color = 'var(--hibiscus)';
    rec = listen({ onInterim: (t) => { ta.value = base + t; }, onEnd: () => { rec = null; $('#dictate').style.color = 'var(--lagoon)'; } });
  };
  $('#go').onclick = async () => {
    const symptoms = $('#symptoms').value.trim(); const plant = $('#plant').value.trim();
    if (!picker.items.length && !symptoms) return toast('Ajoute une photo ou décris le problème.');
    const s = settings(); const out = $('#results'); const btn = $('#go');
    if (!s.geminiKey && !s.plantnetKey) return toast('Ajoute tes clés dans les Réglages.');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Diagnostic en cours…';
    const step = (txt) => `<div class="card row small muted" id="step"><span class="spinner" style="color:var(--leaf)"></span><span>${txt}</span></div>`;
    out.innerHTML = step(picker.items.length && s.plantnetKey ? 'Pl@ntNet examine les photos…' : 'L\'assistant analyse…');
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    let pnHtml = ''; let hints = '';
    if (picker.items.length && s.plantnetKey) {
      const files = picker.items.map((i) => i.blob);
      try {
        let d;
        try { d = await plantnet('/v2/diseases/identify', { files, params: { 'nb-results': '4' } }); }
        catch (e) { if (e.status === 400) d = await plantnet('/v2/diseases/identify', { files, field: 'image', params: { 'nb-results': '4' } }); else throw e; }
        if (d.results?.length) {
          hints = d.results.slice(0, 3).map((r) => `${r.description || r.name} (${Math.round(r.score * 100)} %)`).join(' ; ');
          pnHtml = `<div class="card"><div class="source"><span class="badge lagoon">Pl@ntNet</span><span class="tiny">pistes à confirmer</span></div>` +
            d.results.map((r) => { const p = Math.round(r.score * 100); return `<div style="margin-bottom:10px"><div class="row between"><b>${esc(r.description || r.name)}</b><span class="small muted">${p} %</span></div><div class="meter ${p >= 50 ? '' : p >= 20 ? 'mid' : 'low'}"><i style="width:${Math.max(p, 3)}%"></i></div><span class="tiny">Code EPPO : ${esc(r.name)}</span></div>`; }).join('') + '</div>';
        } else pnHtml = '<div class="card small muted">Pl@ntNet ne reconnaît pas de maladie de sa liste sur ces photos (elle est surtout faite pour les cultures d\'Europe).</div>';
      } catch (e) { pnHtml = `<div class="card small muted">Pl@ntNet : ${esc(e.message)}</div>`; }
    }
    if (!s.geminiKey) {
      out.innerHTML = pnHtml + '<div class="card small">Ajoute ta clé Gemini dans les Réglages pour avoir le diagnostic détaillé et les traitements.</div>';
      btn.disabled = false; btn.innerHTML = `${icon.heart} Lancer le diagnostic`; return;
    }
    out.innerHTML = pnHtml + step('L\'assistant examine les photos et prépare les traitements (jusqu\'à 1 minute)…');
    try {
      const t = await gemini({
        images: picker.items.slice(0, 3).map((i) => i.dataUrl),
        prompt: `Diagnostique le problème de cette plante${plant ? ` (« ${plant} »)` : ''} dans mon jardin à La Réunion.
${symptoms ? `Ce que j'observe : ${symptoms}` : ''}
${hints ? `Pistes de Pl@ntNet (fiabilité variable, souvent faites pour les cultures d'Europe) : ${hints}` : ''}
${picker.items.length ? 'Analyse attentivement les photos jointes. Si la photo ne permet pas de conclure, dis-le et indique quelle photo prendre.' : ''}

Structure exactement avec ces titres Markdown de niveau 3 :
### Diagnostic probable
(nom courant + nom scientifique du ravageur ou de la maladie, ou carence/excès d'eau/coup de soleil ; ton niveau de confiance)
### Ce qu'il faut vérifier
(2 à 4 observations pour confirmer)
### Traitement écologique
(étapes concrètes, recettes avec dosages, fréquence)
### En dernier recours
(seulement si nécessaire ; sinon écris « Pas nécessaire »)
### Prévention
Sois concis et pratique.`,
      });
      out.innerHTML = pnHtml + `<div class="card"><div class="source"><span class="badge leaf">Assistant IA</span><button class="btn ghost small" id="read">${icon.speaker} Écouter</button></div><div class="prose">${md(t)}</div></div>
        <p class="tiny" style="text-align:center">Diagnostic indicatif : observe bien avant de traiter.</p>`;
      $('#read').onclick = () => speak(t);
    } catch (e) {
      out.innerHTML = pnHtml + `<div class="card"><div class="row" style="color:var(--hibiscus)">${icon.alert}<b>Le diagnostic n'a pas abouti</b></div><p class="small" style="margin-top:8px">${esc(e.message)}</p><button class="btn small secondary" id="retry">Réessayer</button></div>`;
      $('#retry').onclick = () => $('#go').click();
    } finally { btn.disabled = false; btn.innerHTML = `${icon.heart} Lancer le diagnostic`; }
  };
};

// ---------- Assistant vocal ----------
const chat = { history: store.get('chat', []) };
views.assistant = () => `
  <div id="chat" class="chat"></div>
  <div class="composer"><div class="composer-inner">
    <textarea id="msg" rows="1" placeholder="Écris ou appuie sur le micro…"></textarea>
    <button class="send hidden" id="send" aria-label="Envoyer">${icon.send}</button>
    <button class="mic" id="mic" aria-label="Parler">${icon.mic}</button>
  </div></div>`;
views.assistant.mount = () => {
  const box = $('#chat'); const ta = $('#msg'); const mic = $('#mic'); const send = $('#send');
  const s = settings();
  const suggestions = ['Quand tailler mon manguier ?', 'Que planter en ce moment ?', 'Mon citronnier a les feuilles jaunes', 'Recette de purin naturel'];
  function render() {
    if (!chat.history.length) {
      box.innerHTML = `<div class="empty-chat"><div class="orb">${icon.mic}</div><h2>Parle à ton jardin</h2>
        <p class="muted">Appuie sur le micro et pose ta question. Je te réponds à voix haute.</p>
        <div class="suggestions" style="justify-content:center;flex-wrap:wrap">${suggestions.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <label class="row small muted" style="justify-content:center;margin-top:16px"><input type="checkbox" id="auto" ${s.autoSpeak ? 'checked' : ''}> Lire les réponses à voix haute</label></div>`;
      $$('[data-q]', box).forEach((b) => b.onclick = () => ask(b.dataset.q));
      $('#auto').onchange = (e) => { const st = settings(); st.autoSpeak = e.target.checked; saveSettings(st); };
      return;
    }
    box.innerHTML = chat.history.map((m, i) => m.role === 'user'
      ? `<div class="bubble user">${esc(m.parts[0].text)}</div>`
      : `<div class="bubble bot"><div class="prose">${md(m.parts[0].text)}</div><button class="btn ghost small speak" data-i="${i}">${icon.speaker} Écouter</button></div>`).join('') +
      `<div style="text-align:center"><button class="btn ghost small" id="clear">Nouvelle conversation</button></div>`;
    $$('.speak', box).forEach((b) => b.onclick = () => speak(chat.history[+b.dataset.i].parts[0].text));
    $('#clear').onclick = () => { chat.history = []; store.set('chat', []); speechSynthesis?.cancel(); render(); };
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }
  async function ask(q) {
    q = q.trim(); if (!q) return;
    ta.value = ''; toggleSend();
    const prev = chat.history.slice(-12);
    chat.history.push({ role: 'user', parts: [{ text: q }] });
    render();
    box.insertAdjacentHTML('beforeend', '<div class="bubble bot" id="typing"><span class="spinner"></span></div>');
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    try {
      const t = await gemini({ prompt: q + '\n\n(Réponds de façon courte et orale : 3 à 6 phrases ou une petite liste, sauf si je demande du détail.)', history: prev, maxTokens: 1500 });
      chat.history.push({ role: 'model', parts: [{ text: t }] });
      store.set('chat', chat.history.slice(-30));
      render();
      if (settings().autoSpeak) speak(t);
    } catch (e) {
      $('#typing')?.remove(); chat.history.pop(); toast(e.message); ta.value = q; toggleSend();
    }
  }
  function toggleSend() { const has = !!ta.value.trim(); send.classList.toggle('hidden', !has); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; }
  ta.oninput = toggleSend;
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } };
  send.onclick = () => ask(ta.value);
  let rec = null;
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    speechSynthesis?.cancel();
    mic.classList.add('listening');
    rec = listen({
      onInterim: (t) => { ta.value = t; toggleSend(); },
      onFinal: (t) => ask(t),
      onEnd: () => { rec = null; mic.classList.remove('listening'); },
    });
    if (!rec) mic.classList.remove('listening');
  };
  render();
};

// ---------- Mon jardin ----------
views.jardin = () => {
  const g = garden();
  if (!g.length) return `<h1>Mon jardin</h1><div class="card empty">${icon.leaf}<h3>Ton jardin est vide</h3><p>Identifie une plante puis appuie sur « Mon jardin » pour l'enregistrer ici avec sa fiche.</p><a class="btn" href="#/identifier">${icon.camera} Identifier une plante</a></div>`;
  return `<div class="row between"><h1 style="margin:0">Mon jardin</h1><span class="badge leaf">${g.length} plante${g.length > 1 ? 's' : ''}</span></div>
  <input type="search" id="filter" placeholder="Rechercher…" style="margin:14px 0">
  <div class="plant-list" id="list">${g.map((p) => `
    <a class="plant-card" href="#/plante/${p.id}" data-s="${esc((p.name + ' ' + p.common).toLowerCase())}">
      ${p.photo ? `<img src="${p.photo}" alt="" loading="lazy">` : `<div class="ph">${icon.leaf}</div>`}
      <div class="body"><b>${esc(p.common || p.name)}</b><i>${esc(p.name)}</i>
      <span class="tiny">${p.watered ? `${icon.drop.replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px"')} il y a ${daysAgo(p.watered)} j` : 'Pas encore arrosée'}</span></div>
    </a>`).join('')}</div>`;
};
views.jardin.mount = () => {
  const f = $('#filter'); if (!f) return;
  f.oninput = () => { const q = f.value.toLowerCase(); $$('#list .plant-card').forEach((c) => c.classList.toggle('hidden', !c.dataset.s.includes(q))); };
};

views.plante = (id) => {
  const p = garden().find((x) => x.id === id);
  if (!p) return `<a class="back" href="#/jardin">${icon.back} Mon jardin</a><div class="card empty"><h3>Plante introuvable</h3></div>`;
  const last = p.watered ? `il y a ${daysAgo(p.watered)} jour${daysAgo(p.watered) > 1 ? 's' : ''} (${fmtDate(p.watered)})` : 'jamais noté';
  return `<a class="back" href="#/jardin">${icon.back} Mon jardin</a>
  ${p.photo ? `<div class="plant-hero"><img src="${p.photo}" alt=""></div>` : ''}
  <h1 style="margin-bottom:2px">${esc(p.common || p.name)}</h1>
  <p class="muted" style="font-style:italic">${esc(p.name)}${p.family ? ` · ${esc(p.family)}` : ''}</p>
  <div class="card water-row"><div><b>Dernier arrosage</b><div class="small muted">${last}</div></div>
    <button class="btn lagoon small" id="water">${icon.drop} J'ai arrosé</button></div>
  <div class="card"><div class="row between"><h2 style="margin:0">Fiche d'entretien</h2>
    ${p.sheet ? `<button class="btn ghost small" id="read">${icon.speaker} Écouter</button>` : ''}</div>
    <div id="sheet" class="prose" style="margin-top:10px">${p.sheet ? md(p.sheet) : '<p class="muted">Pas encore de fiche.</p><button class="btn small" id="gen">Rédiger la fiche</button>'}</div></div>
  <div class="card"><label class="field" style="margin:0"><span>Mes notes</span>
    <textarea id="notes" placeholder="Emplacement, date de plantation, observations…">${esc(p.notes || '')}</textarea></label></div>
  <div class="grid-2">
    <a class="btn secondary" href="#/soigner?plant=${encodeURIComponent(p.common ? `${p.common} (${p.name})` : p.name)}">${icon.heart} Un problème ?</a>
    <button class="btn danger" id="del">Supprimer</button>
  </div>
  ${p.sheet ? '<button class="btn ghost block" id="regen" style="margin-top:10px">Mettre à jour la fiche</button>' : ''}`;
};
views.plante.mount = (id) => {
  const upd = (fn) => { const g = garden(); const p = g.find((x) => x.id === id); if (!p) return; fn(p); saveGarden(g); return p; };
  const w = $('#water'); if (!w) return;
  w.onclick = () => { upd((p) => { p.watered = Date.now(); p.waterLog = [...(p.waterLog || []), Date.now()].slice(-60); }); toast('Arrosage noté 💧'); route(); };
  let tmr; $('#notes').oninput = (e) => { clearTimeout(tmr); tmr = setTimeout(() => { upd((p) => { p.notes = e.target.value; }); toast('Notes enregistrées'); }, 700); };
  const gen = async (btn) => {
    const p = garden().find((x) => x.id === id);
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Rédaction…';
    try { const t = await plantSheet(p.name, p.common); upd((x) => { x.sheet = t; }); route(); }
    catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Réessayer'; }
  };
  $('#gen') && ($('#gen').onclick = (e) => gen(e.currentTarget));
  $('#regen') && ($('#regen').onclick = (e) => gen(e.currentTarget));
  $('#read') && ($('#read').onclick = () => speak(garden().find((x) => x.id === id).sheet));
  const del = $('#del'); let armed = false;
  del.onclick = () => {
    if (!armed) { armed = true; del.textContent = 'Confirmer ?'; setTimeout(() => { armed = false; del.textContent = 'Supprimer'; }, 3500); return; }
    saveGarden(garden().filter((x) => x.id !== id)); toast('Plante supprimée'); location.hash = '#/jardin';
  };
};

// ---------- Réglages ----------
views.reglages = () => {
  const s = settings();
  return `<h1>Réglages</h1>
  <div class="card">
    <h2>Mon jardin</h2>
    <div class="grid-2">
      <label class="field"><span>Altitude</span><select id="zone">${Object.entries({ littoral: 'Littoral', 'mi-pentes': 'Mi-pentes', hauts: 'Les Hauts' }).map(([v, l]) => `<option value="${v}" ${s.zone === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Côte</span><select id="cote">${Object.entries({ ouest: 'Ouest (sec)', est: 'Est (humide)', nord: 'Nord', sud: 'Sud' }).map(([v, l]) => `<option value="${v}" ${s.cote === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <p class="tiny" style="margin:0">Sert à adapter les conseils d'arrosage et de plantation.</p>
  </div>
  <div class="card">
    <h2>Clés d'accès</h2>
    <p class="small muted">Elles restent uniquement sur cet appareil.</p>
    <label class="field"><span>Clé Pl@ntNet</span><input type="password" id="pk" value="${esc(s.plantnetKey)}" autocomplete="off" placeholder="Colle ta clé ici"></label>
    <details class="help"><summary>Où la trouver ?</summary><p class="small">Sur <a href="https://my.plantnet.org/settings/api-key" target="_blank" rel="noopener">my.plantnet.org › Réglages › Clé API</a> : « Copier ». Coche « exposez ma clé API » et ajoute le domaine <code>${esc(location.origin)}</code>.</p></details>
    <label class="field" style="margin-top:14px"><span>Clé Gemini (Google AI Studio)</span><input type="password" id="gk" value="${esc(s.geminiKey)}" autocomplete="off" placeholder="Colle ta clé ici"></label>
    <details class="help"><summary>Où la trouver ?</summary><p class="small">Sur <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> : « Créer une clé API », gratuite, sans carte bancaire.</p></details>
    <div style="margin-top:14px">
      <label class="field"><span>Flore</span><select id="project"><option value="k-western-indian-ocean" ${s.project === 'k-western-indian-ocean' ? 'selected' : ''}>Océan Indien occidental (Réunion)</option><option value="all" ${s.project === 'all' ? 'selected' : ''}>Monde entier</option></select></label>
      <label class="field"><span>Modèle IA</span><select id="model">${[...new Set([s.model, ...DEFAULT_MODELS])].map((m) => `<option ${m === s.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    </div>
    <div class="row" style="flex-wrap:wrap">
      <button class="btn" id="save">Enregistrer</button>
      <button class="btn secondary" id="test">Tester les connexions</button>
    </div>
    <div id="status" style="margin-top:12px"></div>
  </div>
  <div class="card">
    <h2>Sauvegarde</h2>
    <p class="small muted">Ton jardin est stocké sur ce téléphone. Exporte-le de temps en temps.</p>
    <div class="row" style="flex-wrap:wrap">
      <button class="btn secondary small" id="export">Exporter</button>
      <button class="btn secondary small" id="import">Importer</button>
      <input type="file" id="importFile" accept="application/json" hidden>
    </div>
  </div>
  <p class="tiny" style="text-align:center">Jardin Réunion · v0.2 · Pl@ntNet + Gemini</p>`;
};
views.reglages.mount = () => {
  const read = () => ({ ...settings(), plantnetKey: $('#pk').value.trim(), geminiKey: $('#gk').value.trim(), model: $('#model').value, project: $('#project').value, zone: $('#zone').value, cote: $('#cote').value });
  $('#save').onclick = () => { saveSettings(read()); toast('Réglages enregistrés'); loadModels(); };
  ['zone', 'cote', 'project', 'model'].forEach((id) => $('#' + id).onchange = () => saveSettings(read()));
  const status = $('#status');
  const line = (cls, txt) => `<div class="status-line"><span class="dot ${cls}"></span><span>${txt}</span></div>`;
  $('#test').onclick = async () => {
    saveSettings(read());
    const s = settings();
    const voice = line(SR ? 'ok' : 'err', SR ? 'Micro : disponible' : 'Micro : non disponible sur ce navigateur') + line('speechSynthesis' in window ? 'ok' : 'err', 'Lecture vocale : ' + ('speechSynthesis' in window ? 'disponible' : 'non disponible'));
    status.innerHTML = line('wait', 'Pl@ntNet…') + line('wait', 'Gemini…') + voice;
    const res = await Promise.allSettled([
      (async () => {
        if (!s.plantnetKey) throw new Error('clé manquante');
        const r = await fetch(`${PLANTNET}/v2/projects?lang=fr&api-key=${encodeURIComponent(s.plantnetKey)}`);
        if (!r.ok) throw new Error(`réponse ${r.status}`);
        const j = await r.json();
        const list = Array.isArray(j) ? j : (j.projects || j.data || []);
        const found = list.find((p) => (p.id || p.projectId || p.name) === s.project);
        return `OK${list.length ? ` · ${list.length} flores` : ''}${s.project !== 'all' ? (found ? ` · flore « ${esc(found.title || found.name || s.project)} » trouvée` : ' · flore océan Indien non listée') : ''}`;
      })(),
      (async () => { await gemini({ prompt: 'Réponds juste « OK ».', maxTokens: 200 }); return `OK · modèle ${esc(settings().model)}`; })(),
    ]);
    const fmt = (name, r) => r.status === 'fulfilled' ? line('ok', `${name} : ${r.value}`) : line('err', `${name} : ${esc(r.reason?.message === 'Failed to fetch' ? 'appel bloqué (domaine non autorisé ou réseau)' : r.reason?.message || 'erreur')}`);
    status.innerHTML = fmt('Pl@ntNet', res[0]) + fmt('Gemini', res[1]) + voice;
  };
  async function loadModels() {
    const s = settings(); if (!s.geminiKey) return;
    try {
      const r = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': s.geminiKey } });
      if (!r.ok) return;
      const j = await r.json();
      const names = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/image|tts|audio|live|embedding/.test(m.name)).map((m) => m.name.replace('models/', ''));
      if (!names.length) return;
      const sel = $('#model'); if (!sel) return;
      const all = [...new Set([s.model, ...names])];
      sel.innerHTML = all.map((m) => `<option ${m === s.model ? 'selected' : ''}>${esc(m)}</option>`).join('');
    } catch { /* liste facultative */ }
  }
  loadModels();
  $('#export').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'jardin-reunion', v: 1, date: new Date().toISOString(), garden: garden() }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mon-jardin-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $('#import').onclick = () => $('#importFile').click();
  $('#importFile').onchange = async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(j.garden)) throw new Error();
      const cur = garden(); const ids = new Set(cur.map((p) => p.id));
      const merged = [...cur, ...j.garden.filter((p) => !ids.has(p.id))];
      if (saveGarden(merged)) toast(`${merged.length - cur.length} plante(s) importée(s)`);
    } catch { toast('Fichier invalide.'); }
  };
};

// ---------- Routeur ----------
function route() {
  const [path, query] = (location.hash.replace(/^#/, '') || '/').split('?');
  const parts = path.split('/').filter(Boolean);
  const name = parts[0] || 'home'; const arg = parts[1];
  const view = views[name] || views.home;
  const el = $('#view');
  el.classList.remove('view-enter'); void el.offsetWidth; el.classList.add('view-enter');
  el.innerHTML = view(arg);
  view.mount?.(arg);
  if (name === 'soigner' && query) { const p = new URLSearchParams(query).get('plant'); if (p && $('#plant')) $('#plant').value = p; }
  const tab = { home: 'home', identifier: 'identifier', soigner: 'soigner', assistant: 'assistant', jardin: 'jardin', plante: 'jardin' }[name];
  $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  if (name !== 'assistant') window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
if ('speechSynthesis' in window) speechSynthesis.getVoices();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
