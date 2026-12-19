'use strict';
/* MaxControl · gestão de campanhas · v4.1 */
const $ = id => document.getElementById(id);
const K = { data:'maxcontrol_v5', meta:'maxcontrol_meta_v5', sync:'maxcontrol_sync_v1', active:'maxcontrol_active_v1', collapse:'max-control-client-list-collapsed-v1', old4:'max-control-campaigns-and-clients-v4', old1:'max-control-items-v1' };
const SEED = ['ACADEMIA MAX FIT','BORBOLETAS OUTLET','CENTRAL MAGAZINE','CLINICA DR. IANKY CAMPOS','CLÍNICA DR. IRAN CAMPOS','CLINICA DRA. JANINE SUASSUNA','DS DESIGNER','GALEGO DOS BONES','GATO A JATO','GC MOTOS'];
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches, FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
const LINES = ['#1d1d1f', '#a5a5aa', '#6a6a70'];

/* ───── utilidades ───── */
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const cleanName = r => String(r || '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR').slice(0, 100);
const cleanCamp = r => String(r || '').replace(/\s+/g, ' ').trim().slice(0, 70);
const keyOf = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const isISO = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const diffDays = s => Math.round((toDate(s) - toDate(today())) / 864e5);
const fmtD = s => isISO(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '';
const fmtDY = s => isISO(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
const fmtDT = ts => new Date(ts).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
const safeFile = s => cleanCamp(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 55).toLowerCase() || 'campanha';
const initials = n => String(n).split(' ').filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const clone = o => JSON.parse(JSON.stringify(o));

/* ───── estado ───── */
const DEFAULT_CATS = () => [{ id:'lojas', name:'Loja', u:0 }, { id:'normal', name:'Normal', u:0 }];
let S = { clients:[], cats:DEFAULT_CATS(), campaigns:[], reminders:[], tomb:{}, ign:[], reviewed:false };
let activeId = null, meta = { lastBackupAt:null, lastChangeAt:null, syncedFor:null, dsLast:0 };
let U = { catF:'todos', statF:'todos', sort:'az', q:'', editing:null, selected:new Set(), vis:[], dlg:null, markFor:null, dsPending:null, editingReminder:null };
let undoStack = [];

function normMark(m) {
  if (!m || typeof m !== 'object') return null;
  return { clock:clocks41(m), d:m.d ? 1 : 0, o:m.o ? 1 : 0, due:isISO(m.due) ? m.due : '', n:typeof m.n === 'string' ? m.n.slice(0, 300) : '', u:Number(m.u) || 0 };
}
function normDoc(raw) {
  const o = { clients:[], cats:[], campaigns:[], reminders:[], tomb:{}, ign:[], reviewed:false };
  if (!raw || typeof raw !== 'object') return o;
  const seenC = new Set();
  (Array.isArray(raw.cats) ? raw.cats : []).forEach(c => { if (c && typeof c.id === 'string' && c.id && typeof c.name === 'string' && !seenC.has(c.id)) { seenC.add(c.id); o.cats.push({ id:c.id, name:cleanCamp(c.name).slice(0, 30) || 'Categoria', u:Number(c.u) || 0 }); } });
  if (!o.cats.length) o.cats = DEFAULT_CATS();
  const seen = new Set();
  (Array.isArray(raw.clients) ? raw.clients : []).forEach(c => {
    if (!c || typeof c.name !== 'string') return;
    const name = cleanName(c.name); if (!name) return;
    let id = typeof c.id === 'string' && c.id ? c.id : uid(); if (seen.has(id)) id = uid(); seen.add(id);
    const cat = o.cats.some(x => x.id === c.category) ? c.category : o.cats[0].id;
    o.clients.push({ id, name, category:cat, ds:typeof c.ds === 'string' ? c.ds : '', logo:typeof c.logo === 'string' && /^https?:\/\//.test(c.logo) ? c.logo : '', u:Number(c.u) || 0 });
  });
  const ids = new Set(o.clients.map(c => c.id)), seenK = new Set();
  (Array.isArray(raw.campaigns) ? raw.campaigns : []).forEach(c => {
    if (!c || typeof c.name !== 'string' || !cleanCamp(c.name)) return;
    let id = typeof c.id === 'string' && c.id ? c.id : uid(); if (seenK.has(id)) id = uid(); seenK.add(id);
    const marks = {};
    if (c.marks && typeof c.marks === 'object') Object.keys(c.marks).forEach(k => { if (ids.has(k)) { const m = normMark(c.marks[k]); if (m) marks[k] = m; } });
    else if (Array.isArray(c.doneIds)) c.doneIds.forEach(k => { if (ids.has(k)) marks[k] = { d:1, o:0, due:'', n:'', u:0 }; });
    o.campaigns.push({ id, roster:Array.isArray(c.roster)?c.roster.filter(k=>ids.has(k)).sort():[...ids].sort(), name:cleanCamp(c.name), date:isISO(c.date) ? c.date : '', createdAt:typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(), marks, u:Number(c.u) || 0 });
  });
  const seenR = new Set();
  (Array.isArray(raw.reminders) ? raw.reminders : []).forEach(r => {
    if (!r || typeof r.title !== 'string' || !r.title.trim() || !isISO(r.date)) return;
    let id = typeof r.id === 'string' && r.id ? r.id : uid(); if (seenR.has(id)) id = uid(); seenR.add(id);
    o.reminders.push({ id, title:String(r.title).trim().slice(0, 90), date:r.date, note:typeof r.note === 'string' ? r.note.slice(0, 300) : '', campaignId:typeof r.campaignId === 'string' ? r.campaignId : '', done:!!r.done, u:Number(r.u) || 0 });
  });
  if (raw.tomb && typeof raw.tomb === 'object') Object.keys(raw.tomb).forEach(k => { o.tomb[k] = Number(raw.tomb[k]) || 0; });
  o.ign = Array.isArray(raw.ign) ? [...new Set(raw.ign.filter(x => typeof x === 'string'))] : [];
  o.reviewed = !!raw.reviewed;
  for(const k of ['dates41','history41'])o[k]=Array.isArray(raw[k])?raw[k].filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&(k==='dates41'?isISO(x.date):Array.isArray(x.people))):[];
  return o;
}
const docOf = () => ({ v:6, dates41:S.dates41||[],history41:S.history41||[],clients:S.clients, cats:S.cats, campaigns:S.campaigns, reminders:S.reminders, tomb:S.tomb, ign:S.ign, reviewed:S.reviewed });
function canon(d) {
  const by = (a, b) => a.id < b.id ? -1 : 1;
  return JSON.stringify({
    extra:stable41([d.dates41||[],d.history41||[]]),rosters:[...d.campaigns].sort(by).map(c=>[c.roster||d.clients.map(x=>x.id).sort(),Object.keys(c.marks).sort().map(k=>stable41(clocks41(c.marks[k])))]),
    c:[...d.clients].sort(by).map(c => [c.id, c.name, c.category, c.ds, c.logo, c.u]),
    k:[...d.cats].sort(by).map(c => [c.id, c.name, c.u]),
    p:[...d.campaigns].sort(by).map(c => [c.id, c.name, c.date, c.u, Object.keys(c.marks).sort().map(k => [k, c.marks[k].d, c.marks[k].o, c.marks[k].due, c.marks[k].n, c.marks[k].u])]),
    m:[...(d.reminders || [])].sort(by).map(x => [x.id, x.title, x.date, x.note, x.campaignId, x.done, x.u]),
    t:Object.keys(d.tomb).sort().map(k => [k, d.tomb[k]]), i:[...d.ign].sort(), r:d.reviewed });
}
function loadState() {
  try { const st = JSON.parse(localStorage.getItem(K.data)); if (st && Array.isArray(st.clients)) { S = normDoc(st); return false; } } catch (e) {}
  /* migração das versões antigas */
  let old = null;
  try { const v4 = JSON.parse(localStorage.getItem(K.old4)); if (v4 && Array.isArray(v4.clients)) old = { clients:v4.clients, campaigns:v4.campaigns, active:v4.activeCampaignId }; } catch (e) {}
  if (!old) try { const v1 = JSON.parse(localStorage.getItem(K.old1)); if (Array.isArray(v1)) old = { clients:v1, campaigns:[{ id:uid(), name:'Campanha anterior (importada)', doneIds:v1.filter(x => x.done).map(x => x.id) }] }; } catch (e) {}
  if (old) { S = normDoc(old); if (old.active) activeId = old.active; }
  if (!S.clients.length && !old) { S = normDoc({ clients:SEED.map((n, i) => ({ id:'seed-' + i, name:n, category:'lojas' })) }); }
  if (!S.campaigns.length) S.campaigns.push({ id:uid(), name:'Campanha inicial', date:'', createdAt:new Date().toISOString(), marks:{}, u:0 });
  return true;
}
const A = () => S.campaigns.find(c => c.id === activeId) || S.campaigns[0];
const catName = id => (S.cats.find(c => c.id === id) || { name:'—' }).name;
const mk = (c, cid) => c.marks[cid] || { d:0, o:c.roster&&!c.roster.includes(cid)?1:0, due:'', n:'', u:0 };
function setMark(c,id,patch){
 const old=mk(c,id),t=Math.max(Date.now(),old.u+1),clock=clocks41(old);
 for(const k of fields41)if(k in patch&&old[k]!==patch[k])clock[k]=t;
 c.marks[id]={...old,...patch,clock,u:t};c.u=Math.max(c.u,t)
}
const partic = c => S.clients.filter(x => !mk(c, x.id).o);
const isDone = (c, cid) => !!mk(c, cid).d && !mk(c, cid).o;
const isLate = (c, cl) => { const m = mk(c, cl.id); return !m.d && !m.o && m.due && m.due < today(); };
function stats(c, cat) {
  const list = partic(c).filter(x => !cat || x.category === cat);
  return { done:list.filter(x => mk(c, x.id).d).length, total:list.length };
}

/* ───── persistência, desfazer ───── */
function persist(markChanged = true) {
  try {
    if (markChanged) meta.lastChangeAt = Date.now();
    localStorage.setItem(K.data, JSON.stringify(docOf()));
    localStorage.setItem(K.meta, JSON.stringify(meta));
    localStorage.setItem(K.active, activeId || '');
    return true;
  } catch (e) { toast('Não foi possível salvar neste navegador. Faça um backup.', 'err'); return false; }
}
function save(opts = {}) {
  if (U.editing && !S.clients.some(x => x.id === U.editing)) U.editing = null;
  if(persist())queue41(); if(sync?.session)syncStatus='pending'; renderAll(); scheduleSync();
}
function pushUndo() { undoStack.push(JSON.stringify(docOf())); if (undoStack.length > 25) undoStack.shift(); }
function undo() {
  const j = undoStack.pop(); if (!j) { toast('Nada para desfazer.'); return; }
  const prev = S, next = normDoc(JSON.parse(j)), t = Date.now();
  const had = (arr, id) => arr.find(x => x.id === id);
  next.clients.forEach(c => { const p = had(prev.clients, c.id); if (!p || JSON.stringify(p) !== JSON.stringify(c)) c.u = t; delete next.tomb[c.id]; });
  next.cats.forEach(c => { const p = had(prev.cats, c.id); if (!p || JSON.stringify(p) !== JSON.stringify(c)) c.u = t; delete next.tomb[c.id]; });
  next.campaigns.forEach(c => { const p = had(prev.campaigns, c.id); delete next.tomb[c.id];
    if (!p) { c.u = t; Object.values(c.marks).forEach(m => {m.u=t;m.clock=all41(t)}); return; }
    if (p.name !== c.name || p.date !== c.date) c.u = t;
    Object.keys(c.marks).forEach(k => { if (JSON.stringify(p.marks[k]) !== JSON.stringify(c.marks[k])) {c.marks[k].u=t;c.marks[k].clock=all41(t)} });
    Object.keys(p.marks).forEach(k => { if (!c.marks[k]) c.marks[k] = { d:0, o:mk(c,k).o, due:'', n:'', u:t }; });
  });
  prev.clients.forEach(c => { if (!had(next.clients, c.id) && !next.tomb[c.id]) next.tomb[c.id] = t; });
  prev.campaigns.forEach(c => { if (!had(next.campaigns, c.id) && !next.tomb[c.id]) next.tomb[c.id] = t; });
  next.reminders.forEach(r => { const p = had(prev.reminders, r.id); if (!p || JSON.stringify(p) !== JSON.stringify(r)) r.u = t; delete next.tomb[r.id]; });
  prev.reminders.forEach(r => { if (!had(next.reminders, r.id) && !next.tomb[r.id]) next.tomb[r.id] = t; });
  for(const k of ['dates41','history41']){
   for(const x of prev[k]||[])if(!had(next[k],x.id))next.tomb[x.id]=t;
   for(const x of next[k]){if(!had(prev[k]||[],x.id))x.u=t;delete next.tomb[x.id]}
  }
  S = next; if (!S.campaigns.some(c => c.id === activeId)) activeId = S.campaigns[0]?.id;
  U.selected.clear(); save(); toast('Desfeito.');
}

/* ───── avisos ───── */
function toast(msg, type = 'ok', withUndo = false) {
  const z = $('toasts'), e = document.createElement('div');
  e.className = 'toast' + (type === 'err' ? ' err' : '');
  e.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button type="button" data-undo>Desfazer</button>' : ''}`;
  while (z.children.length >= 2) z.firstChild.remove();
  z.appendChild(e);
  setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 250); }, withUndo ? 7000 : 3200);
}
$('toasts').addEventListener('click', e => { if (e.target.closest('[data-undo]')) { undo(); e.target.closest('.toast').remove(); } });

/* ───── feriados ───── */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function nthWeekday(y, m, wd, n) { const first = new Date(y, m, 1); const off = (wd - first.getDay() + 7) % 7; return new Date(y, m, 1 + off + 7 * (n - 1)); }
function original41(y) {
  const E = easter(y), D = (m, d) => new Date(y, m - 1, d);
  return [['Ano Novo', D(1, 1)], ['Dia da Mulher', D(3, 8)], ['Dia do Consumidor', D(3, 15)], ['Carnaval', addDays(E, -47)], ['Sexta-feira Santa', addDays(E, -2)], ['Páscoa', E],
    ['Tiradentes', D(4, 21)], ['Dia do Trabalho', D(5, 1)], ['Dia das Mães', nthWeekday(y, 4, 0, 2)], ['Dia dos Namorados', D(6, 12)], ['Corpus Christi', addDays(E, 60)], ['São João', D(6, 24)],
    ['Dia do Amigo', D(7, 20)], ['Dia dos Avós', D(7, 26)], ['Dia dos Pais', nthWeekday(y, 7, 0, 2)], ['Independência do Brasil', D(9, 7)], ['Dia do Cliente', D(9, 15)],
    ['Dia das Crianças', D(10, 12)], ['Dia dos Professores', D(10, 15)], ['Halloween', D(10, 31)], ['Finados', D(11, 2)], ['Proclamação da República', D(11, 15)],
    ['Consciência Negra', D(11, 20)], ['Black Friday', addDays(nthWeekday(y, 10, 4, 4),1)], ['Natal', D(12, 25)], ['Réveillon', D(12, 31)]].map(([name, d]) => ({ name, date:iso(d), year:y }));
}
function upcoming(n = 10) {
  const y = new Date().getFullYear(), t = today();
  return [...holidays(y), ...holidays(y + 1)].filter(h => h.date >= t).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, n);
}
const campOf = h => S.campaigns.find(c => keyOf(c.name) === keyOf(`${h.name} ${h.year}`));

/* ───── campanhas ───── */
function newCampaign(name, date = '', marks = {}) {
  const t = Date.now();
  return { id:uid(), roster:S.clients.map(x=>x.id).sort(),name:cleanCamp(name) || 'Campanha sem nome', date:isISO(date) ? date : '', createdAt:new Date().toISOString(), marks, u:t };
}
function createCampaign(name, date) {
  pushUndo(); const c = newCampaign(name, date); S.campaigns.push(c); activeId = c.id; resetFilters(); save(); setView('painel'); toast(`Campanha “${c.name}” criada.`, 'ok', true);
}
function resetFilters() { U.catF = 'todos'; U.statF = 'todos'; U.q = ''; U.selected.clear(); U.editing = null; $('search').value = ''; $('statusSel').value = 'todos'; }
function switchCampaign(id) { if (id === activeId || !S.campaigns.some(c => c.id === id)) return; activeId = id; resetFilters(); persist(false); renderAll(); }

/* ───── desenho ───── */
function avatarHTML(c) {
  const ini = esc(initials(c.name));
  return c.logo
    ? `<span class="avw"><img class="av" src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="av ini" style="display:none">${ini}</span></span>`
    : `<span class="avw"><span class="av ini">${ini}</span></span>`;
}
let firstPaint = true;
function setNum(id, val) {
  const el = $(id), first = el.dataset.v === undefined; el.dataset.v = val;
  if (first && !RM && val > 0) {
    const t0 = performance.now(), step = t => { if (el.dataset.v !== String(val)) { el.textContent = el.dataset.v; return; } const k = Math.min(1, (t - t0) / 800); el.textContent = Math.round(val * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  } else el.textContent = val;
}
function renderSidebar() {
  const counts = { todos:S.clients.length };
  S.cats.forEach(c => counts[c.id] = S.clients.filter(x => x.category === c.id).length);
  const dots = ['d1', 'd2', 'd3'];
  $('cats').innerHTML = `<button type="button" class="cat ${U.catF === 'todos' ? 'active' : ''}" data-cat="todos"><i class="dot d0"></i>Todos<b>${counts.todos}</b></button>` +
    S.cats.map((c, i) => `<button type="button" class="cat ${U.catF === c.id ? 'active' : ''}" data-cat="${esc(c.id)}"><i class="dot ${dots[i] || 'd2'}"></i>${esc(c.name)}<b>${counts[c.id]}</b></button>`).join('');
  $('catPills').innerHTML = [['todos', 'Todos'], ...S.cats.map(c => [c.id, c.name])].map(([id, n]) => `<button type="button" class="${U.catF === id ? 'active' : ''}" data-cat="${esc(id)}">${esc(n)}</button>`).join('');
  $('newCategory').innerHTML = S.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  $('bulkCat').innerHTML = '<option value="">Mudar categoria…</option>' + S.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
}
function renderHero() {
  const c = A(), t = today(), st = stats(c), late = partic(c).filter(x => isLate(c, x)).length;
  $('heroName').textContent = c.name;
  let chip = '', when = '';
  if (c.date) {
    const d = diffDays(c.date);
    when = d === 0 ? 'É hoje!' : d > 0 ? `Faltam ${plural(d, 'dia', 'dias')}` : `Passou há ${plural(-d, 'dia', 'dias')}`;
    chip = `<span class="chip dark">${esc(fmtDY(c.date))}</span><span class="chip ${d >= 0 && d <= 7 ? 'warn' : ''}">${esc(when)}</span>`;
  } else chip = '<button type="button" class="chip btn" data-act="camp-date">＋ definir data do feriado</button>';
  if (late) chip += `<span class="chip alert">${plural(late, 'atrasada', 'atrasadas')}</span>`;
  chip += `<span class="chip">${st.done} de ${st.total} prontas</span>`;
  $('heroMeta').innerHTML = chip;
  $('deleteCampaignBtn').disabled = S.campaigns.length < 2;
  $('listTitle').textContent = `Lista de produção · ${c.name}`;
}
function renderHolidays() {
  const list = upcoming(10);
  $('holidayList').innerHTML = list.map(h => {
    const d = diffDays(h.date), ex = campOf(h), dt = toDate(h.date);
    const lab = d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`;
    return `<div class="hday ${ex ? 'has' : ''}${d <= 14 ? ' soon' : ''}"><div class="hd"><b>${pad(dt.getDate())}</b><span>${dt.toLocaleDateString('pt-BR', { month:'short' }).replace('.', '')}</span></div>
      <div class="hi"><strong>${esc(h.name)}</strong><em>${lab}</em></div>
      ${ex ? `<button type="button" class="hgo" data-hopen="${esc(ex.id)}" title="Abrir a campanha">Abrir</button>` : `<button type="button" class="hgo" data-hname="${esc(h.name)}" data-hdate="${h.date}" data-hyear="${h.year}" title="Criar campanha">＋ Criar</button>`}</div>`;
  }).join('');
}
function renderRing() {
  const c = A(), t = stats(c), p = t.total ? Math.round(t.done / t.total * 100) : 0;
  const ratio = t.total ? t.done / t.total * 100 : 0;
  const arc = ratio > 0 ? `<circle class="ring-value" cx="80" cy="80" r="68" pathLength="100" stroke-dasharray="${ratio} 100" transform="rotate(-90 80 80)"/>` : '';
  $('ringBox').innerHTML = `<svg viewBox="0 0 160 160" role="img" aria-label="${p}%: ${t.done} de ${t.total} artes prontas"><circle class="ring-track" cx="80" cy="80" r="68"/>${arc}<text x="80" y="81" text-anchor="middle" class="ring-n">${p}%</text><text x="80" y="99" text-anchor="middle" class="ring-s">concluído</text></svg>
    <div class="ring-summary"><strong>${t.done} de ${t.total}</strong> prontas <span aria-hidden="true">·</span> ${t.total - t.done} pendentes</div>`;
  $('ringLegend').innerHTML = S.cats.map(k => {
    const s = stats(c, k.id), q = s.total ? Math.round(s.done / s.total * 100) : 0;
    return `<li class="ring-category"><div class="ring-category-label"><span>${esc(k.name)}</span><b>${s.done}/${s.total} <small>${q}%</small></b></div><div class="ring-category-track" role="progressbar" aria-label="${esc(k.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${q}"><span style="width:${q}%"></span></div></li>`;
  }).join('');
}
function smooth(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const a = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], b = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${a[0].toFixed(1)},${a[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
const pctC = (c, cat) => { const s = stats(c, cat); return s.total ? Math.round(s.done / s.total * 100) : 0; };
function renderChart() {
  const list = S.campaigns.slice(-7), cats = S.cats.slice(0,3);
  $('legend').innerHTML = cats.map((k,i)=>`<li><i class="cmp-dot cmp-${i}"></i>${esc(k.name)}</li>`).join('');
  $('chartBox').innerHTML = `<div class="cmp-list" data-campaign-count="${list.length}">${list.map(c=>{
    const act=c.id===A().id, total=stats(c), p=pctC(c,null);
    return `<div class="cmp-item${act?' cmp-active':''}"><div class="cmp-head"><strong title="${esc(c.name)}">${esc(c.name)}${act?'<small class="cmp-current">Atual</small>':''}</strong><span title="Artes prontas / clientes participantes">${total.done}/${total.total} · <b>${p}%</b></span></div><div class="cmp-tracks">${cats.map((k,i)=>{const q=pctC(c,k.id);return `<div class="cmp-category"><div class="cmp-category-label"><span><i class="cmp-dot cmp-${i}" aria-hidden="true"></i>${esc(k.name)}</span><b>${q}%</b></div><div class="cmp-track" role="progressbar" aria-label="${esc(c.name)} — ${esc(k.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${q}" title="${esc(k.name)}: ${q}%"><span class="cmp-${i}" style="width:${q}%"></span></div></div>`}).join('')}</div></div>`;
  }).join('')}</div>`;
}
function renderDash() {
  const c = A(), t = stats(c);
  setNum('bigDone', t.done); setNum('bigCamps', S.campaigns.length);
  setNum('total', t.total); setNum('finished', t.done); setNum('remaining', t.total - t.done);
  $('progressFill').style.width = t.total ? Math.round(t.done / t.total * 100) + '%' : '0%';
  renderRing(); renderChart();
}
function renderCampaignTabs() {
  $('campaignTabs').innerHTML = S.campaigns.map(c => {
    const s = stats(c), p = s.total ? Math.round(s.done / s.total * 100) : 0, act = c.id === A().id;
    const sub = c.date ? (diffDays(c.date) >= 0 ? `${fmtD(c.date)} · em ${diffDays(c.date)}d` : `${fmtD(c.date)} · passou`) : `${s.done} de ${s.total} prontas`;
    return `<button type="button" class="campaign-tab ${act ? 'active' : ''}" role="tab" aria-selected="${act}" data-campaign="${esc(c.id)}" aria-label="${esc(c.name)} — ${p}% concluído">
      <span class="mini-ring" style="--p:${p}"><b>${p}%</b></span><span class="campaign-tab-name">${esc(c.name)}</span><span class="campaign-tab-count">${esc(sub)}</span></button>`;
  }).join('') + '<button type="button" class="campaign-tab add-tile js-create"><span class="plus"><i class=" ti ti-plus du-icon" aria-hidden="true"></i></span><span class="campaign-tab-name">Nova campanha</span></button>';
}
function renderReminders() {
  const list = [...S.reminders].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'pt-BR'));
  const open = list.filter(r => !r.done), late = open.filter(r => r.date < today()).length, todayCount = open.filter(r => r.date === today()).length;
  $('reminderStats').innerHTML = `<article><span>Em aberto</span><b>${open.length}</b></article><article class="urgent"><span>Para hoje</span><b>${todayCount}</b></article><article class="late-stat"><span>Atrasados</span><b>${late}</b></article>`;
  const campaignName = id => S.campaigns.find(c => c.id === id)?.name || '';
  if (!list.length) { $('reminderList').innerHTML = `<div class="reminder-empty"><i class="ti ti-bell-ringing" aria-hidden="true"></i><strong>Seus lembretes aparecem aqui</strong><span>Crie um lembrete para acompanhar prazos, retornos e tarefas.</span><button type="button" class="btn-dark" id="emptyReminderBtn"><i class="ti ti-plus"></i> Criar primeiro lembrete</button></div>`; }
  else {
    const groups = [['Atrasados', list.filter(r => !r.done && r.date < today())], ['Hoje', list.filter(r => !r.done && r.date === today())], ['Próximos', list.filter(r => !r.done && r.date > today())], ['Concluídos', list.filter(r => r.done)]];
    $('reminderList').innerHTML = groups.filter(g => g[1].length).map(([label, items]) => `<section class="reminder-group"><h3>${label}<span>${items.length}</span></h3>${items.map(r => {
      const diff = diffDays(r.date), due = r.done ? 'Concluído' : diff < 0 ? `${plural(-diff, 'dia atrasado', 'dias atrasados')}` : diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : `Em ${plural(diff, 'dia', 'dias')}`;
      return `<article class="reminder-item ${r.done ? 'is-done' : ''} ${!r.done && diff < 0 ? 'is-late' : ''}" data-reminder="${esc(r.id)}"><button class="reminder-check" type="button" data-rem-action="toggle" aria-label="${r.done ? 'Reabrir' : 'Concluir'} lembrete" aria-pressed="${r.done}"><i class="ti ${r.done ? 'ti-check' : 'ti-circle'}"></i></button><div class="reminder-copy"><div class="reminder-titleline"><strong>${esc(r.title)}</strong><span class="reminder-due">${esc(due)} · ${fmtDY(r.date)}</span></div>${r.note ? `<p>${esc(r.note)}</p>` : ''}${campaignName(r.campaignId) ? `<span class="reminder-campaign"><i class="ti ti-calendar-event"></i>${esc(campaignName(r.campaignId))}</span>` : ''}</div><div class="reminder-actions"><button type="button" data-rem-action="edit" aria-label="Editar lembrete" title="Editar"><i class="ti ti-edit"></i></button><button type="button" data-rem-action="delete" aria-label="Excluir lembrete" title="Excluir"><i class="ti ti-trash"></i></button></div></article>`;
    }).join('')}</section>`).join('');
  }
  const sel = $('reminderCampaign'), old = sel.value;
  sel.innerHTML = '<option value="">Sem campanha vinculada</option>' + S.campaigns.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  if (S.campaigns.some(c => c.id === old)) sel.value = old;
}
function visibleClients() {
  const c = A(), q = U.q.toLocaleLowerCase('pt-BR');
  let list = S.clients.filter(x => (U.catF === 'todos' || x.category === U.catF) && x.name.toLocaleLowerCase('pt-BR').includes(q));
  list = list.filter(x => {
    const m = mk(c, x.id);
    switch (U.statF) { case 'pend': return !m.d && !m.o; case 'pronta': return m.d && !m.o; case 'atras': return isLate(c, x); case 'fora': return !!m.o; default: return true; }
  });
  const by = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity:'base' });
  if (U.sort === 'za') list.sort((a, b) => by(b, a));
  else if (U.sort === 'pend') list.sort((a, b) => (mk(c, a.id).d - mk(c, b.id).d) || by(a, b));
  else if (U.sort === 'prazo') list.sort((a, b) => { const da = mk(c, a.id).due || '9999', db = mk(c, b.id).due || '9999'; return da < db ? -1 : da > db ? 1 : by(a, b); });
  else list.sort(by);
  return list;
}
function renderList() {
  const c = A(), list = visibleClients(); U.vis = list.map(x => x.id);
  U.selected = new Set([...U.selected].filter(id => S.clients.some(x => x.id === id)));
  $('shownCount').textContent = plural(list.length, 'cliente', 'clientes');
  $('selectVisible').disabled = !list.length || clientListCollapsed;
  if (!list.length) {
    const none = !S.clients.length;
    $('items').innerHTML = `<div class="empty"><svg viewBox="0 0 64 64" class="eart" aria-hidden="true"><rect x="8" y="14" width="48" height="38" rx="10" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 26h48M22 8v10M42 8v10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="m24 40 6 6 12-13" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <strong>${none ? 'Nenhum cliente ainda' : 'Nada por aqui'}</strong><span>${none ? 'Entre na conta e clique em “Atualizar do DS Gestão”, ou adicione um cliente.' : 'Tente outra busca ou outro filtro.'}</span></div>`;
    return;
  }
  $('items').innerHTML = list.map(x => {
    const m = mk(c, x.id), done = !!m.d && !m.o, out = !!m.o, editing = U.editing === x.id, sel = U.selected.has(x.id);
    const late = isLate(c, x);
    let dueChip = '';
    if (m.due && !out) { const dd = diffDays(m.due); dueChip = done ? `<span class="chip sm">Entrega ${fmtD(m.due)}</span>` : late ? `<span class="chip sm alert">Atrasada · ${fmtD(m.due)}</span>` : dd === 0 ? '<span class="chip sm warn">Entrega hoje</span>' : `<span class="chip sm">Entrega ${fmtD(m.due)}</span>`; }
    const st = out ? 'Fora da campanha' : done ? 'Pronta' : 'Pendente';
    const nameBlock = editing
      ? `<input class="edit-input" data-action="edit-input" value="${esc(x.name)}" maxlength="100" aria-label="Editar nome"><span class="edit-hint">Enter salva · Esc cancela</span>`
      : `<button type="button" class="who ficha4" title="Ver ficha do cliente" data-action="ficha">${avatarHTML(x)}<span class="name">${esc(x.name)}</span><i class="ti ti-arrow-up-right"></i></button>${m.n ? `<p class="note" title="${esc(m.n)}">${esc(m.n)}</p>` : ''}`;
    const actions = editing
      ? '<button class="icon ok" title="Salvar nome" data-action="save-edit" aria-label="Salvar nome"><i class=" ti ti-check du-icon" aria-hidden="true"></i></button><button class="icon" title="Cancelar" data-action="cancel-edit" aria-label="Cancelar edição"><i class=" ti ti-x du-icon" aria-hidden="true"></i></button>'
      : `<select class="catsel" data-action="category" aria-label="Categoria de ${esc(x.name)}">${S.cats.map(k => `<option value="${esc(k.id)}" ${k.id === x.category ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
         <button class="icon" title="Prazo, observação e participação" data-action="details" aria-label="Prazo, observação e participação"><i class=" ti ti-calendar-event du-icon" aria-hidden="true"></i></button>
         ${x.ds ? '' : '<button class="icon" title="Editar nome em todas as campanhas" data-action="edit" aria-label="Editar nome em todas as campanhas"><i class=" ti ti-edit du-icon" aria-hidden="true"></i></button>'}
         <button class="icon del" title="Excluir cliente de todas as campanhas" data-action="delete" aria-label="Excluir cliente de todas as campanhas"><i class=" ti ti-trash du-icon" aria-hidden="true"></i></button>`;
    return `<article class="row ${done ? 'done' : ''} ${out ? 'out' : ''} ${late ? 'late' : ''} ${sel ? 'selected' : ''}" data-id="${esc(x.id)}" tabindex="0">
      <div class="row-top"><label class="pick" title="Selecionar"><input type="checkbox" class="sel" data-action="select" aria-label="Selecionar ${esc(x.name)}" ${sel ? 'checked' : ''}></label>
        <span class="kind">${esc(catName(x.category))}</span>${x.ds ? '<span class="kind ds" title="Vem do DS Gestão">DS</span>' : ''}${dueChip}<span class="status">${st}</span></div>
      <div class="info">${nameBlock}</div>
      <div class="row-bottom"><label class="toggle" title="Marcar como pronta somente nesta campanha"><input type="checkbox" data-action="check" aria-label="Marcar ${esc(x.name)} como pronta" ${done ? 'checked' : ''} ${out ? 'disabled' : ''}><span class="box" aria-hidden="true"></span><span class="tl">${out ? 'Fora' : done ? 'Pronta' : 'Marcar pronta'}</span></label>
        <div class="actions">${actions}</div></div></article>`;
  }).join('');
}
function renderBackup() {
  const pend = meta.lastChangeAt && (!meta.lastBackupAt || meta.lastChangeAt > meta.lastBackupAt);
  $('backupText').textContent = !meta.lastBackupAt ? 'Ainda não há backup. Baixe um arquivo para proteger todas as campanhas.' : pend ? `Há mudanças desde o último backup (${fmtDT(meta.lastBackupAt)}).` : `${meta.disk41?'Arquivo salvo e relido':'Download solicitado, confira a pasta'} em ${fmtDT(meta.lastBackupAt)}.`;
  $('backupStatus').classList.toggle('warn', !meta.lastBackupAt || pend);
}
function updateBulk() {
  const n = U.selected.size;
  $('bulkbar').classList.toggle('hidden', n === 0 || clientListCollapsed);
  $('bulkCount').textContent = plural(n, 'selecionado', 'selecionados');
}
let clientListCollapsed = false;
try { clientListCollapsed = localStorage.getItem(K.collapse) === '1'; } catch (e) {}
function renderCollapse() {
  $('items').classList.toggle('list-collapsed', clientListCollapsed);
  $('toggleClientList').setAttribute('aria-expanded', String(!clientListCollapsed));
  $('toggleClientListIcon').textContent = clientListCollapsed ? '⌄' : '⌃';
  $('toggleClientListText').textContent = clientListCollapsed ? 'Expandir lista' : 'Recolher lista';
}
function renderAll() {
  if (!S.campaigns.length) S.campaigns.push(newCampaign('Campanha inicial'));
  if (!S.campaigns.some(c => c.id === activeId)) activeId = S.campaigns[0].id;
  renderSidebar(); renderHero(); renderHolidays(); renderDash(); renderCampaignTabs(); renderList(); renderReminders(); renderBackup(); renderCollapse(); updateBulk(); renderSyncPill();
  render4(); firstPaint = false;
}

/* ───── eventos: lista ───── */
$('items').addEventListener('change', e => {
  const row = e.target.closest('.row'); if (!row) return;
  const act = e.target.dataset.action, id = row.dataset.id, c = A();
  if (act === 'select') { e.target.checked ? U.selected.add(id) : U.selected.delete(id); row.classList.toggle('selected', e.target.checked); updateBulk(); return; }
  const cl = S.clients.find(x => x.id === id); if (!cl) return;
  if (act === 'check') { pushUndo(); setMark(c, id, { d:e.target.checked ? 1 : 0 }); save(); }
  if (act === 'category') { pushUndo(); cl.category = e.target.value; cl.u = Date.now(); save(); }
});
$('items').addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.tagName === 'INPUT' || btn.tagName === 'SELECT') return;
  const row = btn.closest('.row'); if (!row) return;
  const cl = S.clients.find(x => x.id === row.dataset.id); if (!cl) return;
  switch (btn.dataset.action) {
    case 'edit': U.editing = cl.id; renderList(); { const i = document.querySelector('[data-action="edit-input"]'); if (i) { i.focus(); i.select(); } } break;
    case 'save-edit': {
      const input = row.querySelector('[data-action="edit-input"]'), name = cleanName(input.value);
      if (!name) { input.focus(); return; }
      const dup = S.clients.find(x => x.id !== cl.id && keyOf(x.name) === keyOf(name));
      if (dup) { toast(`Já existe “${dup.name}”.`, 'err'); input.focus(); return; }
      cl.name = name; cl.u = Date.now(); U.editing = null; save(); break;
    }
    case 'cancel-edit': U.editing = null; renderList(); break;
    case 'ficha': ficha4(cl); break;
    case 'details': openMark(cl.id); break;
    case 'delete':
      if (confirm(`Excluir “${cl.name}” do cadastro e de TODAS as campanhas?`)) { pushUndo(); removeClients([cl.id]); U.selected.delete(cl.id); save(); toast('Cliente excluído.', 'ok', true); }
      break;
  }
});
$('items').addEventListener('keydown', e => {
  if (e.target.dataset.action === 'edit-input') {
    if (e.key === 'Enter') { e.preventDefault(); e.target.closest('.row').querySelector('[data-action="save-edit"]').click(); }
    if (e.key === 'Escape') { U.editing = null; renderList(); }
    return;
  }
  if (e.target.classList.contains('row') && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault(); const id = e.target.dataset.id, c = A();
    if (mk(c, id).o) return; pushUndo(); setMark(c, id, { d:mk(c, id).d ? 0 : 1 }); save();
    const again = document.querySelector(`.row[data-id="${CSS.escape(id)}"]`); if (again) again.focus();
  }
});
function removeClients(ids) {
  const t = Date.now(), set = new Set(ids);
  S.clients.filter(x => set.has(x.id)).forEach(x => { S.tomb[x.id] = t; if (x.ds && !S.ign.includes(x.ds)) S.ign.push(x.ds); });
  S.clients = S.clients.filter(x => !set.has(x.id));
  S.campaigns.forEach(c => { c.roster=c.roster?.filter(k=>!set.has(k));ids.forEach(id => delete c.marks[id]); c.u = t; });
}
$('selectVisible').addEventListener('click', () => { U.vis.forEach(id => U.selected.add(id)); renderList(); updateBulk(); });
$('bulkbar').addEventListener('click', e => {
  const b = e.target.closest('[data-bulk]'); if (!b) return;
  const ids = [...U.selected], c = A(), act = b.dataset.bulk;
  if (act === 'clear') { U.selected.clear(); renderList(); updateBulk(); return; }
  if (!ids.length) return;
  pushUndo();
  if (act === 'done') ids.forEach(id => !mk(c, id).o && setMark(c, id, { d:1 }));
  if (act === 'pending') ids.forEach(id => setMark(c, id, { d:0 }));
  if (act === 'out') ids.forEach(id => setMark(c, id, { o:1 }));
  if (act === 'in') ids.forEach(id => setMark(c, id, { o:0 }));
  if (act === 'delete') { if (!confirm(`Excluir ${ids.length} clientes do cadastro e de TODAS as campanhas?`)) { undoStack.pop(); return; } removeClients(ids); }
  U.selected.clear(); save(); toast('Feito.', 'ok', true);
});
$('bulkCat').addEventListener('change', e => {
  const v = e.target.value; if (!v) return; pushUndo(); const t = Date.now();
  S.clients.filter(x => U.selected.has(x.id)).forEach(x => { x.category = v; x.u = t; }); U.selected.clear(); e.target.value = ''; save(); toast('Categoria alterada.', 'ok', true);
});
$('addForm').addEventListener('submit', e => {
  e.preventDefault(); const name = cleanName($('newName').value); if (!name) return;
  const dup = S.clients.find(x => keyOf(x.name) === keyOf(name));
  if (dup && !confirm(`Já existe “${dup.name}”. Adicionar “${name}” mesmo assim?`)) return;
  pushUndo(); S.clients.push({ id:uid(), name, category:$('newCategory').value, ds:'', logo:'', u:Date.now() });
  $('newName').value = ''; resetFilters(); save(); toast('Cliente adicionado.', 'ok', true);
});
$('search').addEventListener('input', e => { U.q = e.target.value; renderList(); });
$('showPending').addEventListener('click', () => {
  resetFilters();
  U.statF = 'pend';
  $('statusSel').value = 'pend';
  setView('clientes');
  renderList();
  $('statusSel').focus({preventScroll:true});
});
$('statusSel').addEventListener('change', e => { U.statF = e.target.value; renderList(); });
$('sortSel').addEventListener('change', e => { U.sort = e.target.value; renderList(); });
document.addEventListener('click', e => {
  const cb = e.target.closest('[data-cat]'); if (cb) {
    if (cb.closest('#du-mobile-more')) setView('clientes');
    U.catF = cb.dataset.cat; renderSidebar(); renderList();
  }
});
$('toggleClientList').addEventListener('click', () => { clientListCollapsed = !clientListCollapsed; try { localStorage.setItem(K.collapse, clientListCollapsed ? '1' : '0'); } catch (e) {} renderCollapse(); renderList(); updateBulk(); });

/* ───── eventos: campanhas ───── */
$('campaignTabs').addEventListener('click', e => {
  if (e.target.closest('.js-create')) { openCamp('create'); return; }
  const b = e.target.closest('[data-campaign]'); if (b) switchCampaign(b.dataset.campaign);
});
document.querySelectorAll('.js-create').forEach(b => b.addEventListener('click', () => openCamp('create')));
$('holidayList').addEventListener('click', e => {
  const o = e.target.closest('[data-hopen]'); if (o) { switchCampaign(o.dataset.hopen); setView('painel'); return; }
  const g = e.target.closest('[data-hname]'); if (g) start41(g.dataset.hname,g.dataset.hdate);
});
$('renameCampaignBtn').addEventListener('click', () => openCamp('edit'));
$('dupCampaignBtn').addEventListener('click', () => openCamp('dup'));
document.addEventListener('click', e => { if (e.target.closest('[data-act="camp-date"]')) openCamp('edit'); });
$('deleteCampaignBtn').addEventListener('click', () => {
  if (S.campaigns.length <= 1) return; const c = A();
  if (!confirm(`Excluir a campanha “${c.name}” e todas as suas marcações?\n\nOs clientes e as outras campanhas ficam preservados.`)) return;
  pushUndo(); S.tomb[c.id] = Date.now(); S.campaigns = S.campaigns.filter(x => x.id !== c.id); activeId = S.campaigns[0].id; U.selected.clear(); save(); toast('Campanha excluída.', 'ok', true);
});
function openDlg(id) { const d = $(id); if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', ''); }
function closeDlg(id) { const d = $(id); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) closeDlg(d.id); }));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeDlg(b.closest('dialog').id)));
let campMode = 'create';
function openCamp(mode) {
  $('campName').setCustomValidity('');campMode = mode; const c = A(), edit = mode === 'edit', dup = mode === 'dup';
  $('campTitle').textContent = edit ? 'Editar campanha' : dup ? 'Duplicar campanha' : 'Criar campanha';
  $('campHint').textContent = edit ? 'Mude o nome ou a data do feriado. As marcações ficam preservadas.' : dup ? 'A nova campanha começa com tudo pendente, com os mesmos clientes.' : 'Exemplo: Proclamação da República 2026. A nova campanha recebe todos os clientes.';
  $('campSave').textContent = edit ? 'Salvar' : dup ? 'Duplicar' : 'Criar campanha';
  $('campName').value = edit ? c.name : dup ? `${c.name} (cópia)` : '';
  $('campDate').value = edit || dup ? c.date : '';
  $('dupRow').classList.toggle('hidden', !dup); $('keepOut').checked = true;
  choose41(mode);openDlg('campDialog'); $('campName').focus(); if (edit) $('campName').select();
}
$('campForm').addEventListener('submit', e => {
  e.preventDefault(); const name = cleanCamp($('campName').value), date = $('campDate').value;
  if (!name) { $('campName').focus(); return; }
  const other = S.campaigns.find(c => keyOf(c.name) === keyOf(name) && (campMode !== 'edit' || c.id !== A().id));
  if(other){$('campName').setCustomValidity('Já existe uma campanha com esse nome.');$('campName').reportValidity();$('campName').oninput=()=>$('campName').setCustomValidity('');return}
  const selected=new Set([...$('pick41').querySelectorAll('[data-client41]:checked')].map(b=>b.value));
  if(S.clients.length&&!selected.size&&campMode!=='edit'){alert('Selecione pelo menos um cliente.');return}
  if(selection41!==selectionKey41()){alert('O cadastro mudou. Reabra a campanha.');return}
  closeDlg('campDialog');pushUndo();
  const edit=campMode==='edit',c=edit?A():newCampaign(name,date);
  c.name=name;c.date=date;c.u=Date.now();
  for(const x of S.clients){const o=selected.has(x.id)?0:1;if(mk(c,x.id).o!==o)setMark(c,x.id,{o})}
  if(!edit){S.campaigns.push(c);activeId=c.id;resetFilters()}
  save();setView('painel');toast(edit?'Campanha atualizada.':'Campanha criada.','ok',true)
});

/* detalhes do cliente na campanha */
function openMark(cid) {
  const cl = S.clients.find(x => x.id === cid), m = mk(A(), cid); U.markFor = cid;
  $('markWho').textContent = cl.name; $('markDue').value = m.due; $('markNote').value = m.n; $('markOut').checked = !!m.o;
  openDlg('markDialog'); $('markDue').focus();
}
$('markForm').addEventListener('submit', e => {
  e.preventDefault(); const cid = U.markFor; if (!cid) return;
  setMark(A(), cid, { due:$('markDue').value, n:$('markNote').value.trim().slice(0, 300), o:$('markOut').checked ? 1 : 0 }); closeDlg('markDialog'); save();
});

/* categorias */
function renderCatList() {
  $('catEdit').innerHTML = S.cats.map(c => `<div class="catrow"><input data-ce="${esc(c.id)}" value="${esc(c.name)}" maxlength="30" aria-label="Nome da categoria"><span class="catn">${S.clients.filter(x => x.category === c.id).length} clientes</span><button type="button" class="icon del" data-cd="${esc(c.id)}" title="Excluir categoria" ${S.cats.length < 2 ? 'disabled' : ''}>×</button></div>`).join('');
}
$('catManage').addEventListener('click', e => { e.preventDefault(); setView('clientes'); renderCatList(); openDlg('catDialog'); });
$('catEdit').addEventListener('change', e => {
  const id = e.target.dataset.ce; if (!id) return; const c = S.cats.find(x => x.id === id), name = cleanCamp(e.target.value).slice(0, 30);
  if (!name) { e.target.value = c.name; return; } c.name = name; c.u = Date.now(); save();
});
$('catEdit').addEventListener('click', e => {
  const id = e.target.closest('[data-cd]')?.dataset.cd; if (!id || S.cats.length < 2) return;
  const c = S.cats.find(x => x.id === id), n = S.clients.filter(x => x.category === id).length;
  if (!confirm(`Excluir a categoria “${c.name}”?${n ? `\n\n${plural(n, 'cliente passa', 'clientes passam')} para outra categoria.` : ''}`)) return;
  pushUndo(); const t = Date.now(), dest = S.cats.find(x => x.id !== id).id;
  S.clients.forEach(x => { if (x.category === id) { x.category = dest; x.u = t; } });
  S.cats = S.cats.filter(x => x.id !== id); S.tomb[id] = t; if (U.catF === id) U.catF = 'todos'; save(); renderCatList();
});
$('catAdd').addEventListener('submit', e => {
  e.preventDefault(); const name = cleanCamp($('catNew').value).slice(0, 30); if (!name) return;
  if (S.cats.some(c => keyOf(c.name) === keyOf(name))) { toast('Essa categoria já existe.', 'err'); return; }
  S.cats.push({ id:'c-' + uid().slice(0, 8), name, u:Date.now() }); $('catNew').value = ''; save(); renderCatList();
});

/* ───── lembretes ───── */
function openReminder(r = null) {
  U.editingReminder = r?.id || null;
  $('reminderDialogTitle').textContent = r ? 'Editar lembrete' : 'Novo lembrete';
  $('reminderTitle').value = r?.title || '';
  $('reminderDate').value = r?.date || today();
  $('reminderCampaign').value = r?.campaignId || '';
  $('reminderNote').value = r?.note || '';
  openDlg('reminderDialog'); setTimeout(() => $('reminderTitle').focus(), 60);
}
$('newReminderBtn').addEventListener('click', () => openReminder());
$('reminderList').addEventListener('click', e => {
  if (e.target.closest('#emptyReminderBtn')) { openReminder(); return; }
  const btn = e.target.closest('[data-rem-action]'), row = btn?.closest('[data-reminder]'); if (!btn || !row) return;
  const r = S.reminders.find(x => x.id === row.dataset.reminder); if (!r) return;
  if (btn.dataset.remAction === 'edit') openReminder(r);
  if (btn.dataset.remAction === 'toggle') { pushUndo(); r.done = !r.done; r.u = Date.now(); save(); toast(r.done ? 'Lembrete concluído.' : 'Lembrete reaberto.', 'ok', true); }
  if (btn.dataset.remAction === 'delete' && confirm(`Excluir o lembrete “${r.title}”?`)) { pushUndo(); S.reminders = S.reminders.filter(x => x.id !== r.id); S.tomb[r.id] = Date.now(); save(); toast('Lembrete excluído.', 'ok', true); }
});
$('reminderForm').addEventListener('submit', e => {
  e.preventDefault(); const title = $('reminderTitle').value.trim().slice(0, 90), date = $('reminderDate').value;
  if (!title || !isISO(date)) return;
  pushUndo(); const t = Date.now(), id = U.editingReminder, prior = S.reminders.find(x => x.id === id);
  const r = { id:id || uid(), title, date, campaignId:$('reminderCampaign').value || '', note:$('reminderNote').value.trim().slice(0, 300), done:prior?.done || false, u:t };
  if (prior) Object.assign(prior, r); else S.reminders.push(r);
  delete S.tomb[r.id]; closeDlg('reminderDialog'); save(); toast(prior ? 'Lembrete atualizado.' : 'Lembrete criado.', 'ok', true);
});

/* ───── exportar, imprimir, backup ───── */
function download(name, content, type) {
  const blob = new Blob([content], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function buildPrint() {
  const c = A(), list = visibleClients(), st = stats(c), all = partic(c), late = all.filter(x => isLate(c, x)).length;
  const p = st.total ? Math.round(st.done / st.total * 100) : 0, flt = [];
  if (U.catF !== 'todos') flt.push(catName(U.catF));
  if (U.statF !== 'todos') flt.push({ pend:'Pendentes', pronta:'Prontas', atras:'Atrasadas', fora:'Fora da campanha' }[U.statF]);
  if (U.q) flt.push('Busca: ' + U.q);
  const item = x => {
    const m = mk(c, x.id), tag = m.o ? 'fora' : m.d ? 'ok' : isLate(c, x) ? 'late' : 'pend';
    const info = [m.o ? 'Fora da campanha' : '', m.due && !m.o ? 'Entrega ' + fmtD(m.due) : '', m.n].filter(Boolean).join(' · ');
    return `<li class="pi ${tag}"><i class="pb">${m.d && !m.o ? '✓' : m.o ? '–' : ''}</i><span class="pn">${esc(x.name)}${info ? `<em>${esc(info)}</em>` : ''}</span></li>`;
  };
  const groups = U.catF === 'todos' ? S.cats.map(k => [k.name, list.filter(x => x.category === k.id)]).filter(g => g[1].length) : [[catName(U.catF), list]];
  $('printDoc').innerHTML = `<header class="ph"><img src="max-icon.png" alt="Dagner Max Control"><div class="pt"><small>Lista de produção</small><h1>${esc(c.name)}</h1>
    <p>${c.date ? fmtDY(c.date) + ' · ' : ''}Gerado em ${fmtDT(Date.now())}${flt.length ? ' · ' + esc(flt.join(' · ')) : ''}</p></div></header>
    <div class="ps"><div><b>${st.total}</b><span>No total</span></div><div><b>${st.done}</b><span>Prontas</span></div><div><b>${st.total - st.done}</b><span>Faltam</span></div>${late ? `<div class="al"><b>${late}</b><span>Atrasadas</span></div>` : ''}<div class="pp"><b>${p}%</b><i><u style="width:${p}%"></u></i></div></div>
    ${groups.map(([n, l]) => `<section><h2>${esc(n)} <span>${l.filter(x => mk(c, x.id).d && !mk(c, x.id).o).length}/${l.filter(x => !mk(c, x.id).o).length}</span></h2><ul>${l.map(item).join('')}</ul></section>`).join('') || '<p>Nenhum cliente nesta lista.</p>'}
    <footer>Max Control · Artes &amp; Feriados</footer>`;
}
$('printBtn').addEventListener('click', () => { buildPrint(); window.print(); });
$('printTop').addEventListener('click', () => $('printBtn').click());
const csvCell = v => { let s = String(v); if (/^[\s]*[=+@\-]/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
$('exportCsvBtn').addEventListener('click', () => {
  const c = A(), rows = [...S.clients].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(x => { const m = mk(c, x.id); return [c.name, fmtDY(c.date), x.name, catName(x.category), m.o ? 'Fora da campanha' : m.d ? 'Pronta' : 'Pendente', fmtDY(m.due), m.n]; });
  const csv = '﻿' + [['Campanha', 'Data do feriado', 'Nome', 'Categoria', 'Status', 'Entrega', 'Observação'], ...rows].map(r => r.map(csvCell).join(';')).join('\r\n');
  download(`max-control-${safeFile(c.name)}-${today()}.csv`, csv, 'text/csv;charset=utf-8');
});
$('backupBtn').addEventListener('click',download4);
$('restoreBtn').addEventListener('click', () => $('restoreFile').click());
$('restoreFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text()); let doc;
    if(data?.checksum || data?.format4) await verify4(data);
    else if(data?.campaigns && data?.clients){validate4(data);if(!confirm('Cópia antiga sem verificação de integridade. Conferir os totais para continuar?'))return}
    if (data && Array.isArray(data.clients) && Array.isArray(data.campaigns)) doc = normDoc(data);
    else { const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null); if (!list) throw new Error('formato inválido'); doc = normDoc({ clients:list, campaigns:[{ id:uid(), name:'Campanha restaurada (backup antigo)', doneIds:list.filter(x => x.done).map(x => x.id) }] }); }
    if (!doc.clients.length && !(data?.app==='max-control' && doc.campaigns.length && data.clients?.length===0)) throw new Error('o arquivo não tem clientes válidos');
    if (!confirm(`Restaurar backup com ${doc.clients.length} clientes, ${doc.campaigns.length} campanhas e ${doc.reminders.length} lembretes?\n\nIsso SUBSTITUI o cadastro e as campanhas atuais (dá para desfazer logo depois).`)) return;
    snapshot4(); const oldState4=S,oldActive4=activeId,oldMeta4={...meta}; pushUndo(); const t = Date.now();
    doc.clients.forEach(c => c.u = t); doc.cats.forEach(c => c.u = t); doc.campaigns.forEach(c => { c.u = t; Object.values(c.marks).forEach(m => {m.u=t;m.clock=all41(t)}); });
    S.clients.forEach(c => { if (!doc.clients.some(x => x.id === c.id)) doc.tomb[c.id] = t; });
    S.campaigns.forEach(c => { if (!doc.campaigns.some(x => x.id === c.id)) doc.tomb[c.id] = t; });
    S.cats.forEach(k=>{if(!doc.cats.some(x=>x.id===k.id))doc.tomb[k.id]=t});
    S.reminders.forEach(r => { if (!doc.reminders.some(x => x.id === r.id)) doc.tomb[r.id] = t; });
    doc.reminders.forEach(r => { r.u = t; });
    for(const k of ['dates41','history41']){
      for(const x of S[k]||[])if(!doc[k].some(v=>v.id===x.id))doc.tomb[x.id]=t;
      for(const x of doc[k])x.u=t;
    }
    doc.tomb = Object.assign({}, S.tomb, doc.tomb); doc.clients.forEach(c => delete doc.tomb[c.id]); doc.campaigns.forEach(c => delete doc.tomb[c.id]); doc.reminders.forEach(r => delete doc.tomb[r.id]); doc.cats.forEach(c => delete doc.tomb[c.id]);
    for(const c of doc.campaigns){
      const old=S.campaigns.find(k=>k.id===c.id);
      if(old)for(const id of Object.keys(old.marks))if(!c.marks[id]&&doc.clients.some(x=>x.id===id))setMark(c,id,{d:0,o:mk(c,id).o,n:'',due:''})
    }
    for(const x of [...doc.history41,...doc.dates41])delete doc.tomb[x.id];
    S = doc; if (!S.campaigns.length) S.campaigns.push(newCampaign('Campanha inicial'));
    activeId = S.campaigns.some(c => c.id === data.activeCampaignId) ? data.activeCampaignId : S.campaigns[0].id; meta.lastBackupAt = null;
    if(!persist()||!localOK4()){
      S=oldState4;activeId=oldActive4;meta=oldMeta4;undoStack.pop();localStorage.removeItem('max4_pre_restore');persist(false);renderAll();
      throw Error('Falha ao gravar. Confira o espaço disponível.')
    }
    resetFilters();save(); toast('Backup restaurado e conferido no aparelho.', 'ok', true);
  } catch (err) { toast('Não foi possível restaurar: ' + (err.message || 'arquivo inválido.'), 'err'); }
});
$('clearMarksBtn').addEventListener('click', () => {
  const c = A(); if (!confirm(`Limpar TODAS as marcações da campanha “${c.name}”?\n\n(Prazos e observações também são limpos. Dá para desfazer.)`)) return;
  pushUndo(); const t = Date.now(); Object.keys(c.marks).forEach(k => { c.marks[k] = { d:0, o:mk(c,k).o, due:'', n:'', u:t,clock:all41(t) }; }); c.u = t; save(); toast('Marcações limpas.', 'ok', true);
});

/* ───── conta e sincronização (Supabase) ───── */
let sync = null, syncBusy = false, syncTimer = null, syncStatus = 'local', syncErr = '';
try { sync = JSON.parse(localStorage.getItem(K.sync)); } catch (e) {}
const saveSync = () => { try { sync ? localStorage.setItem(K.sync, JSON.stringify(sync)) : localStorage.removeItem(K.sync); } catch (e) {} };
function renderSyncPill() {
  const map = { pending:'Envio pendente',local:'Salvo neste dispositivo', sync:'Sincronizando…', ok:'Sincronizado', off:'Sem conexão · salvo aqui', err:'Erro ao sincronizar', login:'Entrar para sincronizar' };
  const p = $('savedPill'); p.querySelector('span').textContent = map[syncStatus] || map.local; p.dataset.s = syncStatus; p.title = syncStatus === 'err' ? syncErr : 'Conta e sincronização';
  const on = !!sync?.session;
  $('syOff').classList.toggle('hidden', on); $('syOn').classList.toggle('hidden', !on);
  $('syNow').disabled=syncBusy; $('syOut').disabled=syncBusy;
  if (on) $('syInfo').textContent = `Conectado como ${sync.email || ''}${sync.last ? ' · ' + new Date(sync.last).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' }) : ''}`;
}
async function sb(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  if (auth) await ensureToken();
  const r = await fetch(sync.url.replace(/\/+$/, '') + path, { method, headers:{ apikey:sync.key, 'Content-Type':'application/json', ...(auth ? { Authorization:'Bearer ' + sync.session.access_token } : {}), ...headers }, body:body ? JSON.stringify(body) : undefined });
  if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error(t || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json().catch(() => null);
}
function storeSession(j) { sync.session = { access_token:j.access_token, refresh_token:j.refresh_token, expires_at:Date.now() + (j.expires_in || 3600) * 1000, user_id:j.user?.id || sync.session?.user_id }; saveSync(); }
async function ensureToken() { if (sync.session.expires_at - 60000 > Date.now()) return; storeSession(await sb('/auth/v1/token?grant_type=refresh_token', { method:'POST', body:{ refresh_token:sync.session.refresh_token }, auth:false })); }
function scheduleSync(ms = 1500) { if (!sync?.session) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), ms); }
function mergeDocs(L, R, first) {
  L = clone(L); R = normDoc(R); const idmap = {}, cmap = {};
  if (first) {
    const rc = new Map(R.clients.map(c => [keyOf(c.name), c.id])), rk = new Map(R.campaigns.map(c => [keyOf(c.name), c.id]));
    L.clients.forEach(c => { const rid = rc.get(keyOf(c.name)); if (rid && rid !== c.id) { idmap[c.id] = rid; c.id = rid; } });
    L.campaigns.forEach(c => { const rid = rk.get(keyOf(c.name)); if (rid && rid !== c.id) { cmap[c.id] = rid; c.id = rid; } if(c.roster)c.roster=c.roster.map(k=>idmap[k]||k).sort();c.marks = Object.fromEntries(Object.entries(c.marks).map(([k, v]) => [idmap[k] || k, v])); });
    L.reminders.forEach(r => { if (cmap[r.campaignId]) r.campaignId = cmap[r.campaignId]; });
  }
  const tomb = Object.assign({}, R.tomb); Object.keys(L.tomb).forEach(k => { tomb[k] = Math.max(tomb[k] || 0, L.tomb[k]); });
  const ml = (a, b) => { const m = new Map(); [...b, ...a].forEach(x => { const e = m.get(x.id); if (!e || (x.u || 0) > (e.u || 0)) m.set(x.id, x); }); return [...m.values()].filter(x => !(tomb[x.id] && tomb[x.id] >= (x.u || 0))); };
  const cats = ml(L.cats, R.cats), clients = ml(L.clients, R.clients), reminders = ml(L.reminders || [], R.reminders || []), ids = new Set(clients.map(c => c.id));
  const ca = new Map(); [...R.campaigns, ...L.campaigns].forEach(c => {
    const e = ca.get(c.id);
    if (!e) { ca.set(c.id, { ...c, marks:{ ...c.marks } }); return; }
    const base = (c.u || 0) > (e.u || 0) ? c : e; const marks = {};
    new Set([...Object.keys(e.marks), ...Object.keys(c.marks)]).forEach(k => { const a = e.marks[k], b = c.marks[k]; marks[k]=mergeMark41(a,b,c.id,k); });
    ca.set(c.id, { id:c.id,roster:base.roster, name:base.name, date:base.date, createdAt:e.createdAt < c.createdAt ? e.createdAt : c.createdAt, u:Math.max(e.u || 0, c.u || 0), marks });
  });
  const campaigns = [...ca.values()].filter(c => !(tomb[c.id] && tomb[c.id] >= (c.u || 0))).map(c => { Object.keys(c.marks).forEach(k => { if (!ids.has(k)) delete c.marks[k]; }); return c; });
  const cut = Date.now() - 120 * 864e5; Object.keys(tomb).forEach(k => { if (tomb[k] < cut) delete tomb[k]; });
  const cl2 = clients.map(c => ({ ...c, category:cats.some(k => k.id === c.category) ? c.category : cats[0]?.id }));
  return { doc:{ history41:ml(L.history41||[],R.history41),dates41:ml(L.dates41||[],R.dates41),clients:cl2, cats:cats.length ? cats : DEFAULT_CATS(), campaigns, reminders, tomb, ign:[...new Set([...L.ign, ...R.ign])], reviewed:L.reviewed || R.reviewed }, cmap };
}
async function syncNow(quiet) {
  if (!sync?.session || syncBusy) return; syncBusy = true; syncStatus = 'sync'; renderSyncPill();
  try {
    if (!navigator.onLine) throw Object.assign(new Error('offline'), { offline:true });
    const account4=sync.session.user_id;
    const rows = await sb('/rest/v1/maxcontrol_dados?select=dados,atualizado_em&limit=1');
    if(account4!==sync?.session?.user_id)return;
    if(!Array.isArray(rows))throw Error('Não foi possível conferir o servidor.');
    const remote = rows[0]?.dados, first = meta.syncedFor !== account4;
    if(rows.length&&(!remote||!Array.isArray(remote.clients)||!remote.campaigns?.length))throw Error('Resposta incompleta. Envio suspenso para conferência.');
    if (remote) {
      conflicts41=[];const { doc, cmap } = mergeDocs(docOf(), remote, first), cur = normDoc(docOf());
      if(conflicts41.length){throw Error('Conflito em marcações. Abra Backup para revisar.')}
      if (canon(normDoc(doc)) !== canon(cur)) { S = normDoc(doc); if (cmap[activeId]) activeId = cmap[activeId]; meta.lastChangeAt=Date.now(); if(persist(false))queue41();renderAll(); }
    }
    const need = !remote || canon(normDoc(docOf())) !== canon(normDoc(remote));
    const sent4=canon(normDoc(docOf()));
    if(need){
      if(remote&&!rows[0].atualizado_em)throw Error('Sem versão remota. Atualize antes de enviar.');
      const path='/rest/v1/maxcontrol_dados'+(remote?'?user_id=eq.'+encodeURIComponent(account4)+'&atualizado_em=eq.'+encodeURIComponent(rows[0].atualizado_em):'');
      const result=await sb(path,{method:remote?'PATCH':'POST',headers:{Prefer:'return=representation'},body:{user_id:account4,dados:docOf(),atualizado_em:new Date(Math.max(Date.now(),(Date.parse(rows[0]?.atualizado_em)||0)+1)).toISOString()}});
      if(!result?.length){scheduleSync(1800);throw Error('Outro aparelho salvou antes. Repetindo conferência.')}
    }
    if(need){
      if(account4!==sync?.session?.user_id)return;
      const latest=await sb('/rest/v1/maxcontrol_dados?select=dados&limit=1');
      if(!latest?.[0]?.dados||canon(normDoc(latest[0].dados))!==sent4)throw Error('Divergência após envio. Sincronize novamente.');
    }
    if(account4!==sync?.session?.user_id)return;
    if(sent4!==canon(normDoc(docOf()))){scheduleSync(400);return}
    remember41(account4);meta.cloud4={counts:counts4(docOf()),stamp:Date.now(),owner:sync.session.user_id};
    meta.syncedFor = sync.session.user_id; persist(false); sync.last = Date.now(); saveSync(); syncErr='';syncStatus = 'ok';
    renderSyncPill();
    if(!lastDS41||Date.now()-lastDS41>300000)pull41(false);
    if (Date.now() - (meta.dsLast || 0) > 180000) dsPull(false);
  } catch (e) {
    if (e.status === 401 || (e.status === 400 && /refresh|token|JWT/i.test(e.message))) { syncStatus = 'login'; syncErr = 'Entre de novo'; }
    else if (e.offline || e instanceof TypeError) syncStatus = 'off';
    else { syncStatus = 'err'; syncErr = String(e.message).slice(0, 120); if (!quiet) toast('Falha ao sincronizar: ' + syncErr, 'err'); }
  } finally { syncBusy = false; renderSyncPill(); health4(); }
}
$('fSync').addEventListener('submit', async e => {
  e.preventDefault(); const url = $('sUrl').value.trim(), key = $('sKey').value.trim(), email = $('sMail').value.trim(), pass = $('sPass').value, msg = $('syMsg');
  if (!/^https:\/\/[^\s/]+/.test(url) || !key || !email || !pass) { msg.textContent = 'Preencha URL (https://…), chave, e-mail e senha.'; msg.style.color = '#c0392b'; return; }
  sync = { url, key, email, session:null }; msg.textContent = 'Entrando…'; msg.style.color = ''; $('syBtn').disabled = true;
  try { storeSession(await sb('/auth/v1/token?grant_type=password', { method:'POST', body:{ email, password:pass }, auth:false })); $('sPass').value = ''; msg.textContent = ''; closeDlg('syncDialog'); toast('Conectado.'); await syncNow(false); }
  catch (err) { sync.session = null; saveSync(); let m = ''; try { const j = JSON.parse(err.message); m = j.error_description || j.msg || j.message || j.error || ''; } catch (x) { m = String(err.message || ''); }
    msg.textContent = 'Não entrou: ' + (err instanceof TypeError ? 'não consegui falar com o Supabase (confira a URL e a internet)' : /invalid login/i.test(m) ? 'e-mail ou senha não conferem' : /api key|apikey|jwt/i.test(m) ? 'a chave pública está errada' : m.slice(0, 90)); msg.style.color = '#c0392b'; }
  finally { $('syBtn').disabled = false; renderSyncPill(); }
});
function openSync() {
  if (!sync?.session) { try { $('sUrl').value = sync?.url || localStorage.getItem('ds_sb_url') || ''; $('sKey').value = sync?.key || localStorage.getItem('ds_sb_key') || ''; $('sMail').value = sync?.email || ''; } catch (x) {} }
  renderSyncPill(); openDlg('syncDialog');
}
$('savedPill').addEventListener('click', openSync); $('accountBtn').addEventListener('click', openSync);
$('syNow').addEventListener('click', () => syncNow(false));
$('syOut').addEventListener('click', () => { sync = null;lastDS41=0;conflicts41=[]; saveSync(); syncStatus = 'local'; renderSyncPill(); health4(); toast('Desconectado. Os dados continuam neste aparelho.'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(300); });
addEventListener('online', () => scheduleSync(500));
setInterval(() => { if (!document.hidden) scheduleSync(0); }, 60000);

/* ───── clientes do DS Gestão ───── */
const words = s => new Set(String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['CLINICA', 'LOJA', 'DRA', 'LTDA'].includes(w)));
const sim = (a, b) => { const x = words(a), y = words(b); if (!x.size || !y.size) return 0; let n = 0; x.forEach(w => { if (y.has(w)) n++; }); return n / Math.max(x.size, y.size); };
async function dsPull(manual) {
  if (!sync?.session) { if (manual) { toast('Entre na conta para ler os clientes do DS Gestão.'); openSync(); } return; }
  try {
    const rows = await sb('/rest/v1/clientes?select=id,empresa,responsavel,telefone,logo_url,status&order=empresa.asc') || [];
    meta.dsLast = Date.now(); persist(false);
    const ds = rows.map(r => ({ id:String(r.id), name:cleanName(r.empresa || r.responsavel), logo:/^https?:\/\//.test(r.logo_url || '') ? r.logo_url : '', active:!r.status || r.status === 'ativo' })).filter(r => r.name);
    let changed = false, linked = 0, created = 0, upd = 0; const t = Date.now();
    ds.forEach(d => {
      let c = S.clients.find(x => x.ds === d.id);
      if (!c) { c = S.clients.find(x => !x.ds && keyOf(x.name) === keyOf(d.name)); if (c) { c.ds = d.id; c.u = t; linked++; changed = true; } }
      if (c) { if (c.name !== d.name || (d.logo && c.logo !== d.logo)) { c.name = d.name; if (d.logo) c.logo = d.logo; c.u = t; upd++; changed = true; } }
    });
    const pendDS = ds.filter(d => d.active && !S.clients.some(x => x.ds === d.id) && !S.ign.includes(d.id));
    const pendLocal = S.clients.filter(x => !x.ds);
    if (pendDS.length && pendLocal.length && !S.reviewed) { if (changed) save(); openLink(pendDS, pendLocal); return; }
    pendDS.forEach(d => { S.clients.push({ id:uid(), name:d.name, category:S.cats[0].id, ds:d.id, logo:d.logo, u:t }); created++; changed = true; });
    if (changed) save();
    if (manual || created) toast(created || linked || upd ? `DS Gestão: ${created} novo(s), ${linked} ligado(s), ${upd} atualizado(s).` : 'Clientes já estão em dia com o DS Gestão.');
  } catch (e) { if (manual) toast('Não foi possível ler o DS Gestão agora.', 'err'); }
}
$('dsPullBtn').addEventListener('click', () => dsPull(true));
function openLink(pendDS, pendLocal) {
  U.dsPending = pendDS;
  $('linkBody').innerHTML = pendLocal.map(c => {
    let best = null, bs = 0; pendDS.forEach(d => { const s = sim(c.name, d.name); if (s > bs) { bs = s; best = d; } });
    return `<div class="linkrow"><strong>${esc(c.name)}</strong><select data-lc="${esc(c.id)}"><option value="">Manter só aqui (sem DS)</option>${pendDS.map(d => `<option value="${esc(d.id)}" ${best && bs >= .5 && best.id === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>`;
  }).join('');
  $('linkCount').textContent = `${plural(pendLocal.length, 'cliente daqui ainda não tem', 'clientes daqui ainda não têm')} par no DS Gestão. Confira as sugestões e aplique.`;
  openDlg('linkDialog');
}
$('linkApply').addEventListener('click', () => {
  const t = Date.now(); pushUndo(); const used = new Set();
  $('linkBody').querySelectorAll('select').forEach(s => {
    const c = S.clients.find(x => x.id === s.dataset.lc), d = (U.dsPending || []).find(x => x.id === s.value);
    if (c && d && !used.has(d.id)) { used.add(d.id); c.ds = d.id; c.name = d.name; if (d.logo) c.logo = d.logo; c.u = t; }
  });
  (U.dsPending || []).filter(d => !used.has(d.id) && !S.clients.some(x => x.ds === d.id)).forEach(d => S.clients.push({ id:uid(), name:d.name, category:S.cats[0].id, ds:d.id, logo:d.logo, u:t }));
  S.reviewed = true; closeDlg('linkDialog'); save(); toast('Clientes ligados ao DS Gestão.', 'ok', true);
});
$('linkSkip').addEventListener('click', () => { S.reviewed = true; closeDlg('linkDialog'); persist(); toast('Tudo bem. Use “Vincular clientes” quando quiser.'); });
$('linkBtn').addEventListener('click', () => { S.reviewed = false; dsPull(true); });

/* ───── atalhos, busca, menu, efeitos ───── */
$('searchBtn').addEventListener('click', () => { setView('clientes'); if (clientListCollapsed) { clientListCollapsed = false; renderCollapse(); renderList(); } setTimeout(() => $('search').focus(), 220); });
document.addEventListener('keydown', e => {
  const ae = document.activeElement, typing = /TEXTAREA|SELECT/.test(ae.tagName) || (ae.tagName === 'INPUT' && !/checkbox|radio|button/.test(ae.type)), dlg = document.querySelector('dialog[open]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing && !dlg) { e.preventDefault(); undo(); return; }
  if (typing || dlg || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); $('searchBtn').click(); }
  else if (e.key.toLowerCase() === 'n') { e.preventDefault(); setView('clientes'); setTimeout(() => $('newName').focus(), 220); }
  else if (e.key.toLowerCase() === 'c') { e.preventDefault(); openCamp('create'); }
});
const pageLabels = { painel:'Painel', agenda:'Calendário', clientes:'Clientes', lembretes:'Lembretes', backup:'Backup e conta' };
function setView(id, updateHash = true) {
  const valid = Object.hasOwn(pageLabels, id) ? id : 'painel';
  document.querySelectorAll('.app-page').forEach(p => p.classList.toggle('active', p.dataset.page === valid));
  document.querySelectorAll('[data-view-link]').forEach(a => { const current = a.dataset.viewLink === valid; a.classList.toggle('active', current); if (current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('pageTitle').textContent = pageLabels[valid];
  document.body.dataset.view = valid; render4();
  if (updateHash && location.hash !== '#' + valid) history.pushState({ view:valid }, '', '#' + valid);
  window.scrollTo({ top:0, behavior:RM ? 'auto' : 'smooth' });
  if (valid === 'clientes') renderSidebar();
  if (valid === 'lembretes') renderReminders();
}
document.querySelectorAll('[data-view-link]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); setView(a.dataset.viewLink); }));
const routeFromHash = () => setView(location.hash.slice(1) === 'campanhas' ? 'painel' : location.hash.slice(1), false);
window.addEventListener('hashchange', routeFromHash);
window.addEventListener('popstate', routeFromHash);
const itemsEl = $('items');
itemsEl.addEventListener('pointermove', e => {
  if (!FINE || RM) return; const c = e.target.closest('.row'); if (!c) return;
  const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  c.style.setProperty('--mx', x + 'px'); c.style.setProperty('--my', y + 'px');
  c.style.setProperty('--ry', ((x / r.width - .5) * 5).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((y / r.height - .5) * -5).toFixed(2) + 'deg');
});
itemsEl.addEventListener('pointerout', e => { const c = e.target.closest('.row'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); } });

/* Max Control 4 • prazos e produção */
let day4=today(),drag4=null;
const ico4=n=>`<i class="ti ti-${n}" aria-hidden="true"></i>`;
const btn4=(name,label,icon,cl='')=>`<button type="button" class="act4 ${cl}" data-mx="${esc(name)}">${icon?ico4(icon):''}${esc(label)}</button>`;
const date4=(d,n)=>iso(addDays(toDate(d),n));
const mon4=d=>toDate(d).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
function pop4(title,html){$('title4').textContent=title;$('body4').innerHTML=html;openDlg('pop4');$('pop4').scrollTop=0}
function events4(year){
 const map=new Map(),put=(d,v)=>{if(!d)return;if(!map.has(d))map.set(d,[]);map.get(d).push(v)};
 holidays(year).forEach(h=>put(h.date,{text:h.name,type:'Data sazonal',holiday:true}));
 S.campaigns.forEach(c=>{
 put(c.date,{text:c.name,type:'Campanha',c});
 for(const [id,m] of Object.entries(c.marks)){
 if(m.o||!m.due)continue;const x=S.clients.find(a=>a.id===id);
 if(x)put(m.due,{text:x.name,type:c.name,c,x,done:m.d})
 }});
 S.reminders.forEach(r=>put(r.date,{text:r.title,type:'Lembrete',r,done:r.done}));
 return map
}
function render4(){
 paint41();
 const c=A();if(!c)return;
 const st=stats(c),pct=st.total?Math.round(100*st.done/st.total):0;
 $('dial4').innerHTML=`<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="65" fill="none" stroke="#83edbb66" stroke-width="6" stroke-dasharray="1 5.805"/><circle cx="70" cy="70" r="52" fill="none" stroke="#ffffff14" stroke-width="9"/><circle class="arc4" pathLength="100" cx="70" cy="70" r="52" transform="rotate(-90 70 70)" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-dasharray="${pct} 101"/></svg><b>${pct}%</b>`;
 const list=partic(c).filter(x=>!mk(c,x.id).d),late=list.filter(x=>isLate(c,x)).length,free=list.filter(x=>!mk(c,x.id).due).length;
 const t=today(),data=events4(toDate(t).getFullYear()),due=S.reminders.filter(r=>!r.done&&r.date<=t).length;
 $('week4').innerHTML=`<div class="line4"><div><h2>Próximos 7 dias</h2><small>Artes pendentes com prazo · todas as campanhas</small></div>${btn4('agenda','Calendário','calendar-month')}</div><div class="weekgrid4">${Array.from({length:7},(_,i)=>{
 const d=date4(t,i),n=(data.get(d)||[]).filter(e=>e.x&&!e.done).length;
 return `<button type="button" data-mx="day${d}" class="${i?'':'now4'}"><span>${i?toDate(d).toLocaleDateString('pt-BR',{weekday:'short'}).replace('.',''):'Hoje'}</span><strong>${d.slice(-2)}</strong><small>${n||'–'}</small></button>`
 }).join('')}</div><div class="actions4">${btn4('late',late+' em atraso','alert-circle',late?'red4':'')}${btn4('plan',free+' sem prazo','calendar-plus')}${btn4('rem',due+' lembretes até hoje','bell')}${btn4('report','Relatório geral','file-analytics')}</div>`;
 if(document.body.dataset.view==='agenda')calendar4();
 if(document.body.dataset.view==='backup')health4()
}
function calendar4(){
 const first=day4.slice(0,8)+'01',dt=toDate(first),year=dt.getFullYear(),data=events4(year),start=(dt.getDay()+6)%7;
 const selected=data.get(day4)||[],days=new Date(year,dt.getMonth()+1,0).getDate();
 $('agenda').innerHTML=`<div class="mxpanel4"><div class="line4"><h2>${mon4(day4)}</h2><div class="actions4">${btn4('prev','‹')}${btn4('today','Hoje')}${btn4('next','›')}</div></div><div class="month4">${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(w=>'<small>'+w+'</small>').join('')}${'<div></div>'.repeat(start)}${Array.from({length:days},(_,i)=>{
 const d=date4(first,i),arr=data.get(d)||[];
 return `<div class="cell4 ${day4===d?'on4':''} ${d===today()?'today4':''}" data-date="${d}"><button data-mx="pick${d}" aria-label="${fmtDY(d)}, ${arr.length} itens"><b>${i+1}</b>${arr.length?`<em>${arr.length}</em>`:''}</button>${arr.slice(0,3).map((e,j)=>`<button class="event4 ${e.done?'ok4':e.holiday?'h4':d<today()?'red4':''}" data-mx="ev${j}" draggable="${!!(e.x||e.r)}">${esc(e.text)}</button>`).join('')}${arr.length>3?btn4('pick'+d,'+'+(arr.length-3)+' itens'):''}</div>`
 }).join('')}</div></div><section class="mxpanel4" id="detail4"><div class="line4"><h2>${fmtDY(day4)}</h2>${btn4('addrem','Lembrete','plus','green4')}</div><p>${plural(selected.length,'item','itens')} · Selecione para abrir os detalhes.</p>${selected.map((e,j)=>`<button class="entry4" data-mx="ev${j}">${ico4(e.done?'circle-check':e.x?'brush':e.r?'bell':'calendar-event')}<span>${esc(e.text)}<small>${esc(e.type)}${e.done?' · Concluída':''}</small></span>${ico4('chevron-right')}</button>`).join('')||'<p>Nenhum compromisso neste dia.</p>'}${btn4('plan','Planejar campanha ativa','calendar-plus')}</section>`
}
function ficha4(x){
 const campaigns=S.campaigns,all=campaigns.filter(c=>!mk(c,x.id).o),done=all.filter(c=>isDone(c,x.id)).length;
 pop4(x.name,`<p>${esc(catName(x.category))} · ${x.ds?'Vinculado ao Gestão':'Cadastro local'} · ${done} de ${all.length} prontas</p>${campaigns.map((c,i)=>{
 const m=mk(c,x.id);
 return `<button class="entry4" data-mx="mark${i}" data-x="${esc(x.id)}">${ico4(m.o?'minus':m.d?'circle-check':'clock')}<span>${esc(c.name)}<small>${m.o?'Fora':m.d?'Pronta':isLate(c,x)?'Atrasada':'Pendente'} · ${fmtDY(m.due)||'Sem prazo'} ${esc(m.n)}</small></span>${ico4('edit')}</button>`
 }).join('')}<p>Ao editar, a campanha escolhida fica ativa.</p>`)
}
function plan4(bulk=false){
 const c=A(),list=partic(c).filter(x=>!mk(c,x.id).d&&(bulk?U.selected.has(x.id):!mk(c,x.id).due));
 if(!list.length)return toast('Sem pendências '+(bulk?'na seleção.':'sem prazo nesta campanha.'),'err');
 const original=canon(docOf());
 pop4('Distribuir entregas',`<p>${esc(c.name)} · ${list.length} pendentes ${bulk?'selecionadas. Os prazos dessas artes serão substituídos.':'sem prazo. As datas já definidas serão mantidas.'}</p><form id="fplan4"><label>Início<input type="date" id="start4" required value="${today()}"></label><label>Capacidade diária de artes<input id="cap4" type="number" required min="1" max="999" value="${capacity41()}"></label><label><input type="checkbox" id="skipDates41" checked> Pular feriados e folgas marcadas</label><label><input id="skip4" type="checkbox" checked> Pular sábados e domingos</label><div id="sample4"></div><button class="act4 green4">Confirmar distribuição</button></form>`);
 let plan=[];
 function preview(){
 plan=[];$('sample4').textContent='';if(!$('fplan4').checkValidity())return;
 const load=new Map();
 for(const k of S.campaigns)for(const [id,m] of Object.entries(k.marks))if(m.due&&!m.o&&!m.d&&!(k===c&&list.some(x=>x.id===id)))load.set(m.due,(load.get(m.due)||0)+1);
 let d=$('start4').value;
 for(const x of list){
 while(($('skipDates41').checked&&blocked41(d))||($('skip4').checked&&[0,6].includes(toDate(d).getDay()))||(load.get(d)||0)>=+$('cap4').value)d=date4(d,1);
 plan.push([x,d]);load.set(d,(load.get(d)||0)+1)
 }
 $('sample4').innerHTML=`<p>Inclui a carga de outras campanhas.</p>${plan.map(([x,d])=>`<div class="line4"><span>${esc(x.name)}</span><b class="${c.date&&d>c.date?'red4':''}">${fmtDY(d)}</b></div>`).join('')}${c.date&&plan.some(a=>a[1]>c.date)?'<p class="red4">Há entregas após a data da campanha.</p>':''}`
 }
 preview();$('fplan4').oninput=preview;$('fplan4').onsubmit=e=>{
 e.preventDefault();closeDlg('pop4');if(c!==A()||original!==canon(docOf()))return toast('Campanha alterada. Abra o planejamento novamente.','err');
 if(!plan.length)return;meta.cap41=+$('cap4').value;pushUndo();plan.forEach(([x,d])=>setMark(c,x.id,{due:d}));U.selected.clear();save();toast('Prazos distribuídos.','ok',true)
 }
}
$('bulk4').onclick=()=>plan4(true);
function report4(){
 $('printDoc').innerHTML=`<header class="ph"><img src="max-icon.png"><div><small>MAX CONTROL • PRODUÇÃO</small><h1>Resumo de campanhas</h1><p>${fmtDT(Date.now())} · ${S.clients.length} clientes</p></div></header>${S.campaigns.map(c=>{
 const st=stats(c),n=partic(c).filter(x=>isLate(c,x)).length;
 return `<section><h2>${esc(c.name)} <span>${fmtDY(c.date)}</span></h2><p>${st.done}/${st.total} prontas · ${st.total-st.done} pendentes · ${n} atrasadas · ${pctC(c,null)}%</p></section>`
 }).join('')}`;window.print()
}

function counts4(d){return [d.clients.length,d.campaigns.length,d.reminders.length,d.campaigns.reduce((n,c)=>n+Object.keys(c.marks).length,0)]}
function localOK4(){try{return JSON.stringify(docOf())===localStorage.getItem(K.data)}catch{return false}}
function validate4(d){
 const norm=normDoc(d);
 for(const k of ['clients','campaigns','reminders','cats'])if(d[k]&&d[k].length!==norm[k].length)throw Error('Registros inconsistentes em '+k);
 if(!norm.campaigns.length||d.campaigns.some((c,i)=>Object.keys(c.marks||{}).length>Object.keys(norm.campaigns[i].marks).length))throw Error('Campanhas ou marcações inválidas.');
 if(d.format4&&canon(d)!==canon(norm))throw Error('Dados inconsistentes.')
}
async function digest4(data){
 const bytes=new TextEncoder().encode(JSON.stringify(data));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
}
async function verify4(data){
 const {checksum,...doc}=data;
 if(doc.app!=='max-control'||doc.format4!==1||await digest4(doc)!==checksum)throw Error('A cópia foi alterada ou está incompleta.');
 validate4(doc)
}
async function download4(){
 try{
 let handle=null;
 if(window.showSaveFilePicker){try{handle=await window.showSaveFilePicker({suggestedName:'MaxControl-'+today()+'.json',types:[{description:'Backup',accept:{'application/json':['.json']}}]})}catch(e){if(e.name==='AbortError')return toast('Salvamento cancelado.');if(e.name!=='SecurityError')throw e}}

 const d=clone({app:'max-control',version:6,format4:1,exportedAt:new Date().toISOString(),...docOf(),activeCampaignId:A().id});
 d.checksum=await digest4(d);
 const json=JSON.stringify(d,null,2);await verify4(JSON.parse(json));
 if(canon(d)!==canon(docOf()))throw Error('Dados alterados durante a conferência. Tente novamente.');
 const out='MaxControl-'+today()+'.json';
 if(handle){
  const w=await handle.createWritable();await w.write(json);await w.close();
  const actual=await (await handle.getFile()).text();if(actual!==json)throw Error('Falha na releitura do arquivo.');await verify4(JSON.parse(actual))
 }else download(out,json,'application/json');
 if(canon(d)!==canon(docOf()))throw Error('Conteúdo mudou durante a gravação. Faça uma nova cópia.');meta.disk41=!!handle;
 meta.lastBackupAt=Date.now();meta.history4=[meta.lastBackupAt,...(meta.history4||[])].slice(0,5);persist(false);renderBackup();health4();toast(handle?'Arquivo salvo e relido.':'Download solicitado. Confira a pasta.')
 }catch(e){toast('Backup não gerado. '+e.message,'err')}
}
function snapshot4(){
 const key='max4_pre_restore',json=JSON.stringify({app:'max-control',version:6,...docOf(),activeCampaignId:A().id});
 localStorage.setItem(key,json); if(localStorage.getItem(key)!==json)throw Error('Sem espaço para a cópia de segurança.')
}
function health4(){
 if(document.body.dataset.view==='backup')copies41();
 if(document.body.dataset.view!=='backup')return;
 const ok=localOK4(),counts=counts4(docOf()),remote=sync?.session&&meta.cloud4?.owner===sync.session.user_id?meta.cloud4:null;
 $('health4').innerHTML=`<section class="mxpanel4"><div class="line4"><h2>Integridade dos dados</h2>${btn4('sync','Sincronizar','refresh','green4')}</div>
 <p class="${ok?'':'red4'}">${ok?'Cópia local conferida':'Alterações sem gravação local'} · ${esc($('savedPill').textContent)} ${syncStatus==='err'?esc(syncErr):''}</p>
 <div class="metrics4">${['Clientes','Campanhas','Lembretes','Marcações'].map((name,i)=>`<div>${name}<b>${counts[i]} <small>/ ${remote?.counts[i]??'—'}</small></b></div>`).join('')}</div>
 <p>Aparelho / nuvem · ${remote?'Última conferência em '+fmtDT(remote.stamp):'Sem conferência remota'}${remote&&counts.some((v,i)=>remote.counts[i]!==v)?' · Totais diferentes. Sincronize novamente.':''}</p>
 <p id="quota4"></p><div class="actions4">${btn4('check','Verificar arquivo','shield-check')}${btn4('update','Buscar atualização','reload')}${localStorage.getItem('max4_pre_restore')?btn4('recover','Baixar cópia pré-restauração','download'):''}</div>
 <p>Últimos arquivos conferidos antes do download neste navegador</p>${(meta.history4||[]).map(t=>`<small>${fmtDT(t)} </small>`).join(' · ')||'Nenhum arquivo conferido.'}</section>`;
 navigator.storage?.estimate?.().then(v=>{if($('quota4')&&v.usage!=null)$('quota4').textContent='Armazenamento deste site no aparelho · '+(v.usage/1048576).toFixed(2)+' MB'}).catch(()=>{})
}
function event4(b){
 const d=b.closest('[data-date]')?.dataset.date||day4;
 return events4(toDate(d).getFullYear()).get(d)?.[Number(b.dataset.mx.slice(2))]
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-mx]');if(!b)return;
 const k=b.dataset.mx;
 if(k.startsWith('pick')||k.startsWith('day')||k==='agenda'){
 day4=k==='agenda'?today():k.slice(-10);if(document.body.dataset.view!=='agenda')setView('agenda');else calendar4();
 if(k.startsWith('pick')||k.startsWith('day'))$('detail4').scrollIntoView({block:'nearest',behavior:RM?'auto':'smooth'});return
 }
 if(k.startsWith('ev')){
 const a=event4(b);if(!a)return;
 if(a.r)openReminder(a.r);
 else if(a.c){switchCampaign(a.c.id);if(a.x)openMark(a.x.id);else setView('painel')}
 else start41(a.text,b.closest('[data-date]')?.dataset.date||day4);
 return
 }
 if(k.startsWith('mark')){const c=S.campaigns[+k.slice(4)];closeDlg('pop4');if(c&&S.clients.some(x=>x.id===b.dataset.x)){switchCampaign(c.id);openMark(b.dataset.x)}return}
 switch(k){
 case 'today':case 'next':case 'prev':{const d=toDate(day4);d.setDate(1);d.setMonth(d.getMonth()+(k==='next'?1:-1));day4=k==='today'?today():iso(d);calendar4();break}
 case 'plan':plan4();break;
 case 'rem':setView('lembretes');break;
 case 'report':report4();break;
 case 'late':resetFilters();U.statF='atras';clientListCollapsed=false;setView('clientes');renderAll();$('statusSel').value='atras';break;
 case 'addrem':openReminder();$('reminderDate').value=day4;break;
 case 'sync':if(sync?.session)await syncNow(false);else openSync();break;
 case 'recover':download('Pre-restauracao.json',localStorage.getItem('max4_pre_restore'),'application/json');break;
 case 'update':try{const reg=await navigator.serviceWorker?.getRegistration();if(!reg)throw Error();await reg.update();toast('Consulta concluída. Versão aberta 4.1. Reabra para aplicar atualizações.')}catch{toast('Atualização indisponível neste navegador ou conexão.','err')}break;
 case 'check':{const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=async()=>{if(!f.files.length)return;try{
 const data=JSON.parse(await f.files[0].text());if(data.format4||data.checksum)await verify4(data);else validate4(data);
 pop4('Conferência do arquivo',`<p>${data.format4?'Integridade SHA-256 confirmada.':'Arquivo antigo. Somente estrutura conferida.'}</p><p>${data.clients.length} clientes · ${data.campaigns.length} campanhas · ${data.reminders?.length||0} lembretes</p><p>Nenhum dado foi importado.</p>`)
 }catch{toast('Arquivo inválido ou incompleto.','err')}};f.click()}
 }
});
$('agenda').ondragstart=e=>{const b=e.target.closest('[draggable=true]');if(!b)return;drag4=event4(b);e.dataTransfer.setData('text/plain',b.textContent)};
$('agenda').ondragover=e=>{if(drag4&&e.target.closest('[data-date]'))e.preventDefault()};
$('agenda').ondragend=()=>drag4=null;
$('agenda').ondrop=e=>{
 const a=drag4,d=e.target.closest('[data-date]')?.dataset.date;if(!a||!d)return;e.preventDefault();drag4=null;
 if(!confirm('Reagendar '+a.text+' para '+fmtDY(d)+'?'))return;
 if(a.r?!S.reminders.includes(a.r):!S.campaigns.includes(a.c))return;
 pushUndo();if(a.r){a.r.date=d;a.r.u=Date.now()}else setMark(a.c,a.x.id,{due:d});day4=d;save();toast('Prazo atualizado.','ok',true)
};
if(FINE&&!RM){
 document.addEventListener('pointermove',e=>{
 const el=e.target.closest('.tile,.campaign-tab,.row,.weekgrid4 button,.hday,.entry4');if(!el)return;
 const r=el.getBoundingClientRect();el.style.setProperty('--spot4', (e.clientX-r.left)+'px '+(e.clientY-r.top)+'px')
 });
 document.addEventListener('pointerover',e=>{const a=e.target.closest('button,a');if(a&&!a.contains(e.relatedTarget))a.querySelector('.ti')?.animate([{scale:1},{scale:1.14,rotate:'-8deg'},{scale:1}],{duration:330})})
}


const baseDates41=[[1, 1, "Ano Novo"], [1, 6, "Dia de Reis"], [1, 25, "Aniversário de São Paulo"], [1, 30, "Dia da Saudade"], [2, 2, "Dia de Iemanjá"], [2, 13, "Dia Mundial do Rádio"], [2, 14, "Dia dos Namorados (internacional)"], [2, 21, "Dia Internacional da Língua Materna"], [3, 8, "Dia Internacional da Mulher"], [3, 15, "Dia do Consumidor"], [3, 20, "Dia Mundial da Felicidade"], [3, 21, "Dia Internacional pela Eliminação da Discriminação Racial"], [3, 21, "Dia Mundial da Poesia"], [3, 22, "Dia Mundial da Água"], [3, 27, "Dia Mundial do Teatro"], [4, 7, "Dia Mundial da Saúde"], [4, 18, "Dia Nacional do Livro Infantil"], [4, 19, "Dia dos Povos Indígenas (Brasil)"], [4, 21, "Tiradentes"], [4, 22, "Descobrimento do Brasil"], [4, 23, "Dia Mundial do Livro"], [4, 29, "Dia Internacional da Dança"], [5, 1, "Dia do Trabalho"], [5, 3, "Dia Mundial da Liberdade de Imprensa"], [5, 12, "Dia do Enfermeiro"], [5, 13, "Dia da Abolição da Escravidão"], [5, 15, "Dia Internacional das Famílias"], [5, 18, "Dia Nacional de Combate ao Abuso e Exploração de Crianças e Adolescentes"], [5, 25, "Dia do Orgulho Nerd"], [5, 31, "Dia Mundial Sem Tabaco"], [6, 5, "Dia Mundial do Meio Ambiente"], [6, 8, "Dia Mundial dos Oceanos"], [6, 12, "Dia dos Namorados"], [6, 13, "Dia de Santo Antônio"], [6, 19, "Dia do Cinema Brasileiro"], [6, 21, "Dia Mundial da Música"], [6, 24, "São João (Festas Juninas)"], [7, 4, "Independência dos Estados Unidos"], [7, 11, "Dia Mundial da População"], [7, 13, "Dia do Rock"], [7, 20, "Dia do Amigo"], [7, 26, "Dia dos Avós"], [7, 30, "Dia Internacional da Amizade (ONU)"], [8, 9, "Dia Internacional dos Povos Indígenas (ONU)"], [8, 12, "Dia Internacional da Juventude"], [8, 19, "Dia Mundial da Fotografia"], [8, 25, "Dia do Soldado"], [9, 5, "Dia da Amazônia"], [9, 7, "Independência do Brasil"], [9, 8, "Dia Internacional da Alfabetização"], [9, 15, "Dia do Cliente"], [9, 21, "Dia da Árvore / Início da Primavera"], [9, 22, "Dia Mundial sem Carro"], [9, 27, "Dia Mundial do Turismo"], [10, 1, "Outubro Rosa (mês de conscientização)"], [10, 4, "Dia Mundial dos Animais"], [10, 10, "Dia Mundial da Saúde Mental"], [10, 12, "Nossa Sra. Aparecida / Dia das Crianças"], [10, 15, "Dia do Professor"], [10, 16, "Dia Mundial da Alimentação"], [10, 24, "Dia das Nações Unidas"], [10, 31, "Halloween"], [11, 1, "Novembro Azul (mês de conscientização)"], [11, 2, "Dia de Finados"], [11, 11, "Dia dos Solteiros (Singles Day)"], [11, 15, "Proclamação da República"], [11, 19, "Dia da Bandeira"], [11, 20, "Dia da Consciência Negra"], [11, 25, "Dia Internacional pela Eliminação da Violência contra a Mulher"], [12, 1, "Dia Mundial de Luta contra a Aids"], [12, 3, "Dia Internacional da Pessoa com Deficiência"], [12, 10, "Dia Internacional dos Direitos Humanos"], [12, 24, "Véspera de Natal"], [12, 25, "Natal"], [12, 31, "Véspera de Ano Novo (Réveillon)"]];
/* Participação, histórico e calendário sazonal */
const fields41=['d','o','n','due'],all41=t=>Object.fromEntries(fields41.map(k=>[k,t]));
function stable41(v){return JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
function clocks41(m){return Object.fromEntries(fields41.map(k=>[k,Number(m.clock?.[k]??m.u)||0]))}
let conflicts41=[],lastDS41=0,selection41='',timer41,oldPct41='',cache41=new Map();
const act41=(op,name)=>`<button type="button" class="act4" data-op41="${esc(op)}">${esc(name)}</button>`;
function remember41(owner){
 const base={};for(const c of S.campaigns)for(const [id,m] of Object.entries(c.marks))base[JSON.stringify([c.id,id])]=clocks41(m);
 meta.seen41={owner,base}
}
function mergeMark41(a,b,c,id){
 if(!a||!b)return a||b;
 const ac=clocks41(a),bc=clocks41(b),clock={},m={clock,u:Math.max(a.u,b.u)};
 const ref=meta.seen41?.owner===sync?.session?.user_id?meta.seen41?.base?.[JSON.stringify([c,id])]:null;
 for(const k of fields41){
  const last=ref?.[k]||0;
  if(a[k]!==b[k]&&((ac[k]>last&&bc[k]>last&&meta.seen41?.owner===sync?.session?.user_id&&!!sync?.session)||(ac[k]===bc[k]&&ac[k]>0)))conflicts41.push({id,c,k,local:b[k],cloud:a[k],time:Math.max(ac[k],bc[k])});
  clock[k]=Math.max(ac[k],bc[k]);m[k]=bc[k]>=ac[k]?b[k]:a[k]
 }
 return m
}
const selectionKey41=()=>JSON.stringify([S.clients.map(x=>x.id),A().id,A().u]);
function choose41(mode){
 const c=A();selection41=selectionKey41();
 const el=$('pick41');
 el.innerHTML=`<details ${mode==='edit'?'':'open'}><summary>Participantes · <span id="total41"></span></summary><div class="actions4">${act41('all','Todos')}${act41('none','Limpar')}${S.cats.map((x,i)=>act41('cat'+i,x.name)).join('')}</div><small>Escolha uma categoria e ajuste os nomes abaixo.</small><div class="people41">${S.clients.map(x=>`<label><input type="checkbox" data-client41 value="${esc(x.id)}" ${mode==='create'||!mk(c,x.id).o?'checked':''}> ${esc(x.name)}</label>`).join('')}</div></details>`;
 el.onchange=count41;$('keepOut').onchange=()=>select41(x=>!$('keepOut').checked||!mk(c,x.id).o);count41()
}
function count41(){$('total41').textContent=$('pick41').querySelectorAll('input:checked').length+' de '+S.clients.length}
function select41(f){$('pick41').querySelectorAll('input').forEach((b,i)=>b.checked=f(S.clients[i]));count41()}
function start41(name,date){
 const found=campOf({name,year:+date.slice(0,4)});
 if(found){switchCampaign(found.id);setView('painel');return}
 openCamp('create');$('campName').value=cleanCamp(name+' '+date.slice(0,4));$('campDate').value=date
}
function snapshotPeople41(c){return S.clients.map(x=>({id:x.id,name:x.name,ds:x.ds,category:catName(x.category),...mk(c,x.id)}))}
function repeat41(c){
 const old=c.date||today(),year=+old.slice(0,4)+1,stem=c.name.replace(/\s*\b20\d\d\b\s*$/,'').trim();
 const holiday=holidays(+old.slice(0,4)).find(x=>x.date===old&&keyOf(stem).includes(keyOf(x.name)))||holidays(+old.slice(0,4)).find(x=>x.date===old&&x.name==='Páscoa');
 const match=holiday&&holidays(year).find(x=>x.name===holiday.name);
 const next=year+old.slice(4);
 openCamp('create');$('campTitle').textContent='Repetir no próximo ano';$('campName').value=cleanCamp(stem+' '+year);$('campDate').value=c.date?(match?.date||(iso(toDate(next))===next?next:year+'-02-28')):'';
 const people=(c.people||snapshotPeople41(c)).filter(x=>!x.o);
 select41(x=>people.some(y=>x.id===y.id||x.ds&&x.ds===y.ds));
 $('campHint').textContent='Confira a data e os participantes ainda cadastrados. As marcações começam em branco.'
}
function archive41(){
 const c=A(),last=S.campaigns.length===1;
 if(!confirm('Arquivar “'+c.name+'” com os resultados atuais? '+(last?'Será aberta uma nova campanha em branco.':'Os clientes continuam cadastrados.')))return;
 pushUndo();const t=Date.now();
 S.history41??=[];S.history41.push({id:uid(),name:c.name,date:c.date,u:t,people:snapshotPeople41(c),stamp:t});
 S.tomb[c.id]=t;S.campaigns=S.campaigns.filter(k=>k.id!==c.id);
 if(last)S.campaigns.push(newCampaign('Nova campanha'));
 activeId=S.campaigns[0].id;resetFilters();save();toast('Resultados arquivados.','ok',true)
}
function history41(){
 pop4('Campanhas arquivadas',(S.history41||[]).map((a,i)=>{
 const rows=a.people.filter(x=>!x.o),done=rows.filter(x=>x.d).length;
 return `<details class="hist41"><summary>${esc(a.name)} · ${done}/${rows.length} prontas</summary><p>${fmtDY(a.date)} · Arquivada em ${fmtDT(a.stamp)}</p>${act41('copy'+i,'Repetir no próximo ano')}${a.people.map(x=>`<p>${esc(x.name)} · ${esc(x.category)} · ${x.o?'Fora':x.d?'Pronta':'Pendente'} ${fmtD(x.due)} ${esc(x.n)}</p>`).join('')}</details>`
 }).reverse().join('')||'<p>Use Arquivar quando terminar uma campanha para preservar participantes e resultados.</p>')
}
function customDS41(){
 const owner=sync?.session?.user_id;return owner&&meta.calendar41?.owner===owner?meta.calendar41.rows:[]
}
async function pull41(manual){
 const owner=sync?.session?.user_id;if(!owner)return openSync();
 lastDS41=Date.now();
 try{
 const r=await sb('/rest/v1/rpc/dagner_sync160',{method:'POST',body:{op:'read',args:{account:owner,rev:-1}}});
 if(owner!==sync?.session?.user_id)return;
 if(!r||(!r.doc&&r.rev!==0))throw Error();
 let rows=r.rev===0?r.legacy?.sz_custom_dates_v80:r.doc?.cfg?.sz_custom_dates_v80;
 if(typeof rows==='string')rows=JSON.parse(rows);
 if(rows!=null&&!Array.isArray(rows))throw Error();
 meta.calendar41={owner,at:Date.now(),rows:(rows||[]).filter(x=>x&&x.name&&+x.m>=1&&+x.m<=12&&+x.d>0&&+x.d<=31).map(x=>[+x.m,+x.d,cleanCamp(x.name)])};
 meta.calErr41=false;persist(false);cache41.clear();renderHolidays();render4();if(manual)toast(meta.calendar41.rows.length+' datas personalizadas do Gestão.')
 }catch{meta.calErr41=true;paint41();if(manual)toast('Sem acesso às datas do Gestão. Mantida a última leitura disponível.','err')}
}
const capacity41=()=>Math.max(1,Number(meta.cap41)||5);
function holidays(y){
 const result=original41(y),thanks=nthWeekday(y,10,4,4);
 const extra=[[1,20,'Dia do Farmacêutico'],[5,28,'Dia do Hambúrguer'],[7,10,'Dia da Pizza'],[7,25,'Dia do Motorista'],[9,1,'Dia do Profissional de Educação Física'],[10,25,'Dia do Dentista']];
 const add=(name,date,custom=false)=>{
 if(iso(toDate(date))!==date||+date.slice(0,4)!==y||result.some(x=>x.date===date&&keyOf(x.name)===keyOf(name)))return;
 result.push({name,date,year:y,custom})
 };
 for(const [m,d,n] of [...baseDates41,...extra]){
 const date=y+'-'+pad(m)+'-'+pad(d);
 if(result.some(x=>x.date===date&&[308,624,1015,1102,1120,1231].includes(m*100+d)))continue;
 add(n,date)
 }
 add('Cyber Monday',iso(addDays(thanks,4)));add('Ação de Graças (EUA)',iso(thanks));
 for(const [m,d,n] of customDS41())add(n,y+'-'+pad(m)+'-'+pad(d),true);
 for(const h of S.dates41||[])add(h.name,h.annual?y+h.date.slice(4):h.date,true);
 return result.sort((a,b)=>a.date.localeCompare(b.date))
}
function blocked41(d){
 const y=+d.slice(0,4);
 if(!cache41.has(y)){
 const dates=original41(y).filter(h=>['Ano Novo','Sexta-feira Santa','Tiradentes','Dia do Trabalho','Independência do Brasil','Dia das Crianças','Finados','Proclamação da República','Consciência Negra','Natal'].includes(h.name)).map(h=>h.date);
 for(const h of S.dates41||[])if(h.stop)dates.push(h.annual?y+h.date.slice(4):h.date);
 cache41.set(y,new Set(dates))
 }
 return cache41.get(y).has(d)
}
function viewDS41(){
 const list=customDS41().slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 pop4('Datas do Dagner Gestão',list.length?'<p>Alterações feitas no Gestão aparecem após a próxima consulta. Escolha uma data para preparar a campanha.</p>'+list.map(([m,d,n],i)=>`<button type="button" class="entry4" data-op41="dsdate${i}"><strong>${pad(d)}/${pad(m)}</strong> <span>${esc(n)}</span>${ico4('chevron-right')}</button>`).join(''):'<p>Nenhuma data personalizada disponível nesta conta. As datas padrão já estão no calendário.</p>');
 $('body4').ds41=list
}
function dates41(){
 pop4('Minhas datas',`<form id="new41"><label>Nome<input id="n41" required maxlength="58" placeholder="Aniversário da empresa"></label><label>Data<input type="date" id="d41" required value="${today()}"></label><label><input type="checkbox" id="annual41" checked> Repetir todo ano</label><label><input type="checkbox" id="stop41"> Não planejar entregas nesse dia</label><button class="act4 green4">Adicionar data</button></form>${(S.dates41||[]).map((h,i)=>`<div class="line4"><span>${fmtDY(h.date)} · ${esc(h.name)}${h.stop?' · Folga':''}${h.annual?' · Anual':''}</span>${act41('del'+i,'Excluir')}</div>`).join('')}<p>Datas do Gestão são somente para consulta. Cadastre feriados locais ou folgas aqui para bloquear o planejamento.</p>`);
 $('new41').onsubmit=e=>{e.preventDefault();const name=cleanCamp($('n41').value);if(!name)return;
 pushUndo();S.dates41??=[];S.dates41.push({id:uid(),name,date:$('d41').value,annual:$('annual41').checked,stop:$('stop41').checked,u:Date.now()});closeDlg('pop4');save();toast('Data adicionada.','ok',true)}
}
function forecast41(){
 const c=A(),items=partic(c).filter(x=>!isDone(c,x.id)),t=today(),load=new Map(),cap=capacity41();
 let end=t,n=items.length,remaining=n,days=0;
 for(const k of S.campaigns)if(k!==c)for(const m of Object.values(k.marks))if(!m.o&&!m.d&&m.due)load.set(m.due,(load.get(m.due)||0)+1);
 for(let i=0;i<3660;i++){
 const d=date4(t,i);if(![6,0].includes(toDate(d).getDay())&&!blocked41(d)){
 if(d<=c.date)days++;
 if(remaining>0){remaining-=Math.max(0,cap-(load.get(d)||0));end=d}
 }
 if(remaining<=0&&(!c.date||d>=c.date))break
 }
 for(const x of items){const due=mk(c,x.id).due;if(due>end)end=due}
 const rate=n&&days?Math.ceil(n/days):0;
 const risk=n&&c.date&&(end>c.date||items.some(x=>mk(c,x.id).due>c.date));
 const label=!n?(partic(c).length?'Concluída':'Sem participantes'):!c.date?'Sem data':risk?'Risco de atraso':end===c.date?'No limite':'Dentro do prazo';
 return `<div class="paceGrid"><div><small>Ritmo necessário</small><strong>${rate?rate+' por dia':n&&c.date?'Sem dia útil':'—'}</strong></div><div><small>Conclusão estimada</small><strong>${remaining>0?'Além da previsão':n?fmtDY(end):'—'}</strong></div><div><small>Campanha ativa</small><strong class="${risk?'red4':''}">${label}</strong></div>${act41('cap',cap+' artes/dia')}</div>`
}
function paint41(){
 cache41.clear();const c=A();if(!c)return;
 const next=upcoming(120).find(h=>!campOf(h)&&!(S.history41||[]).some(a=>a.date===h.date&&keyOf(a.name).includes(keyOf(h.name)))&&(h.custom||original41(h.year).some(x=>x.name===h.name)||['Cyber Monday','Dia do Dentista','Dia da Pizza','Dia do Farmacêutico','Dia do Motorista','Dia do Hambúrguer','Dia do Profissional de Educação Física'].includes(h.name)));
 $('pace41').innerHTML=forecast41()+(next?`<div class="line4 suggest41"><span>${ico4('calendar-event')} Próxima sugestão · <b>${esc(next.name)}</b> · ${fmtDY(next.date)}</span>${act41('suggest','Criar campanha')}</div>`:'');
 $('pace41').nextDate41=next;
 $('history41').innerHTML=act41('repeat','Repetir no próximo ano')+act41('archive','Arquivar atual')+act41('history','Arquivadas ('+(S.history41||[]).length+')');
 $('custom41').innerHTML=act41('dates','Minhas datas')+act41('pull','Consultar Gestão')+`<small>${meta.calErr41?'Gestão indisponível · dados podem estar desatualizados':sync?.session&&meta.calendar41?.owner===sync.session.user_id?customDS41().length+' personalizadas do Gestão · '+fmtDT(meta.calendar41.at):'Calendário padrão disponível'}</small>`;
 const s=stats(c),key=c.id+'|'+(s.total&&s.total===s.done?'yes':'no');
 if(oldPct41===c.id+'|no'&&key.endsWith('|yes')){
 toast('Campanha concluída! '+s.done+' de '+s.total+' prontas.');
 if(!RM){const el=document.createElement('div');el.className='win41';el.textContent='✓ 100% · '+c.name;document.body.append(el);setTimeout(()=>el.remove(),2550)}
 }
 oldPct41=key
}

/* Cópias automáticas no aparelho e revisão de divergências */
let copyError41='';
function store41(mode,fn){
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('maxcontrol_41',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('history');
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const db=req.result,tx=db.transaction('history',mode),r=fn(tx.objectStore('history'));tx.oncomplete=()=>{db.close();resolve(r?.result)};tx.onabort=()=>{db.close();reject(tx.error)}}
 })
}
async function localCopy41(){
 try{
 const data=clone({app:'max-control',format4:1,version:6,exportedAt:new Date().toISOString(),...docOf(),activeCampaignId:A().id});
 data.checksum=await digest4(data);await verify4(data);
 const id=Date.now();await store41('readwrite',s=>s.put(data,id));await verify4(await store41('readonly',s=>s.get(id)));
 const keys=await store41('readonly',s=>s.getAllKeys());if(keys.length>5)await store41('readwrite',s=>keys.slice(0,-5).forEach(k=>s.delete(k)));
 copyError41=''
 }catch{copyError41='Falha na cópia local automática. Exporte um arquivo.'}
 copies41()
}
function queue41(){clearTimeout(timer41);timer41=setTimeout(localCopy41,1000)}
async function copies41(){
 if(document.body.dataset.view!=='backup')return;
 let keys=[];try{keys=await store41('readonly',s=>s.getAllKeys())}catch{copyError41='Histórico local indisponível.'}
 $('copies41').innerHTML=`<div class="mxpanel4"><div class="line4"><h2>Cópias automáticas locais</h2>${act41('savecopy','Criar agora')}</div><p>Até cinco versões neste navegador. Guarde também um arquivo fora do aparelho.</p>${copyError41?esc(copyError41):''}<div class="actions4">${keys.reverse().map(k=>act41('get'+k,'↓ '+fmtDT(k))).join('')}</div>${conflicts41.length?'<p class="red4">Envio pausado. Escolha qual informação manter.</p>'+act41('resolve','Revisar conflitos'):''}</div>`
}
function review41(){
 const fields={d:'Concluída',o:'Fora da campanha',due:'Prazo',n:'Observação'};
 const item=conflicts41[0];if(!item)return;
 const show=v=>typeof v==='number'?(v?'Sim':'Não'):v||'Em branco';
 pop4('Conflito de sincronização',`<p>${esc(S.campaigns.find(k=>k.id===item.c)?.name)} · ${esc(S.clients.find(x=>x.id===item.id)?.name)} · ${fields[item.k]}</p><p>Neste aparelho · ${esc(show(item.local))}</p><p>Na nuvem · ${esc(show(item.cloud))}</p><div class="actions4">${act41('local','Manter aparelho')}${act41('cloud','Manter nuvem')}</div>`);
 $('body4').choice41=item
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-op41]');if(!b)return;const k=b.dataset.op41;
 if(k==='all'||k==='none'||k.startsWith('cat'))return select41(x=>k==='all'||x.category===S.cats[+k.slice(3)]?.id&&k!=='none');
 if(k==='suggest'){const h=$('pace41').nextDate41;if(h)start41(h.name,h.date)}
 if(k==='repeat')repeat41(A());
 if(k==='archive')archive41();
 if(k==='history')history41();
 if(k.startsWith('copy')){const c=S.history41[+k.slice(4)];closeDlg('pop4');if(c)repeat41(c)}
 if(k==='dates')dates41();
 if(k==='pull'){await pull41(true);if(sync?.session&&!meta.calErr41)viewDS41()}
 if(k.startsWith('dsdate')){
  const [m,d,n]=$('body4').ds41[+k.slice(6)];let y=new Date().getFullYear();
  for(let i=0;i<9;i++,y++){const date=y+'-'+pad(m)+'-'+pad(d);if(date>=today()&&iso(toDate(date))===date){closeDlg('pop4');start41(n,date);break}}
 }
 if(k.startsWith('del')&&confirm('Excluir esta data do Max Control?')){pushUndo();const h=S.dates41.splice(+k.slice(3),1)[0];S.tomb[h.id]=Date.now();closeDlg('pop4');save()}
 if(k==='cap'){
 pop4('Ritmo de produção',`<form id="fc41"><label>Artes por dia útil<input type="number" min="1" max="999" id="limit41" value="${capacity41()}" required></label><p>Estimativa a partir de hoje. Desconta fins de semana, feriados nacionais previstos e folgas marcadas, além das entregas pendentes agendadas em outras campanhas. A previsão respeita a última entrega agendada. A data da campanha conta se for útil.</p><button class="act4 green4">Aplicar neste aparelho</button></form>`);
 $('fc41').onsubmit=e=>{e.preventDefault();meta.cap41=+$('limit41').value;persist(false);closeDlg('pop4');paint41()}
 }
 if(k==='savecopy')await localCopy41();
 if(k.startsWith('get')){try{const data=await store41('readonly',s=>s.get(+k.slice(3)));await verify4(data);download('MaxControl-'+k.slice(3)+'.json',JSON.stringify(data),'application/json')}catch{toast('Cópia indisponível ou inválida.','err')}}
 if(k==='resolve')review41();
 if(k==='local'||k==='cloud'){
 const item=$('body4').choice41;closeDlg('pop4');
 if(!item||!sync?.session||item!==conflicts41[0])return toast('Reabra a revisão.','err');
 const c=S.campaigns.find(c=>c.id===item.c);
 if(!c||!S.clients.some(x=>x.id===item.id)||mk(c,item.id)[item.k]!==item.local)return syncNow(false);
 const m=mk(c,item.id);m.clock=clocks41(m);m.clock[item.k]=Math.max(Date.now(),item.time+1);m.u=m.clock[item.k];m[item.k]=item[k];c.marks[item.id]=m;c.u=Math.max(c.u,m.u);
 if(meta.seen41?.owner!==sync.session.user_id)meta.seen41={owner:sync.session.user_id,base:{}};const base=meta.seen41;
 (base.base[JSON.stringify([item.c,item.id])]??={})[item.k]=item.time;
 conflicts41.shift();persist();queue41();renderAll();if(conflicts41.length)review41();else syncNow(false)
 }
});


/* ───── início ───── */
const migrated = loadState(); S=normDoc(S);
try { meta = Object.assign(meta, JSON.parse(localStorage.getItem(K.meta)) || {}); } catch (e) {}
try { activeId = localStorage.getItem(K.active) || activeId; } catch (e) {}
if (migrated) { meta.lastBackupAt = null; meta.lastChangeAt = Date.now(); }
if (!S.campaigns.length) S.campaigns.push(newCampaign('Campanha inicial'));
syncStatus = sync?.session ? 'sync' : 'local';
persist(false); renderAll();
setView(location.hash.slice(1) === 'campanhas' ? 'painel' : location.hash.slice(1), false);
if (sync?.session) syncNow(true);
setTimeout(() => { const sp = $('splash'); if (sp) { sp.classList.add('out'); setTimeout(() => sp.remove(), 450); } }, 250);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__mc = { S: () => S, mergeDocs, normDoc, canon, holidays, easter, docOf, setView };
