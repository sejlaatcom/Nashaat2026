// الصفحات العامة: تسجيل الحضور والتقييم (QR)، استبانة الميول، صفحة اطلاع المدير
import { html, icon, logo, toast } from './ui.js';
import { DOMAINS, DOMAIN, STAGE } from './data/domains.js';
import { hFull, num } from './hijri.js';
import { terms, gw, RATING_ITEMS, SURVEY_ACTIVITIES, SURVEY_TIMES, stageNames, defaultState, weeksOf, weekOf } from './plan.js';
import { portfolioView, reportsView, bindReports, domainIcon } from './shared.js';
import * as PR from './print.js';

const root = document.getElementById('app');
const q = new URLSearchParams(location.search);
const API = new URL('api/index.php', document.baseURI).href;

async function call(r, { method = 'GET', body, query = {} } = {}) {
  const u = new URL(API); u.searchParams.set('r', r);
  Object.entries(query).forEach(([k, v]) => u.searchParams.set(k, v));
  let res;
  try { res = await fetch(u, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error('تعذر الاتصال بالإنترنت'); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'حدث خطأ');
  return d;
}

const frame = (inner) => html`<div class="auth"><div class="card" style="width:min(520px,100%)">${inner}</div></div>`;
const head = (info, t, sub) => html`<div class="row" style="background:var(--ink);color:#fff;margin:-28px -28px 18px;padding:18px 22px;border-radius:var(--r) var(--r) 0 0">
  ${logo(40)}<div class="grow"><b>النشاط الطلابي</b><br><small style="color:#c9c4f5">${info.school || ''}${sub ? ' · ' + sub : ''}</small></div></div>`;
const fail = msg => { root.innerHTML = frame(html`<div style="text-align:center">${logo(56)}<h2 style="margin-top:12px">${msg}</h2></div>`); };
const done = (title, msg) => { root.innerHTML = frame(html`<div style="text-align:center;padding:20px 0"><div style="font-size:60px">🎉</div><h2>${title}</h2><p class="muted">${msg}</p></div>`); };

/* ========== الحضور والتقييم ========== */
async function attendPage() {
  const info = await call('public', { query: { a: q.get('a'), p: q.get('p') } });
  const t = terms(info), p = info.program;
  if (!p.open) return fail('أُغلق التسجيل في هذا البرنامج');
  const faces = [['😟', 'لا'], ['🙂', 'إلى حد ما'], ['😍', 'نعم']];
  const key = `att.${q.get('a')}.${q.get('p')}`;
  let already = false; try { already = !!localStorage.getItem(key); } catch { }
  root.innerHTML = frame(html`${head(info, t, 'رمز QR للبرنامج')}
    <div style="text-align:center"><span class="chip">سجّل حضورك وقيّم النشاط</span>
    <h2 style="margin:10px 0 2px">${p.title}</h2><small class="muted">${DOMAIN[p.domain]?.name} · ${hFull(p.date)}</small></div>
    ${already ? html`<div class="alert ok" style="margin-top:12px">${icon('check')}<div class="grow">سُجّل حضورك من هذا الجوال مسبقًا. يمكنك تسجيل زميل آخر.</div></div>` : ''}
    <form id="f" style="margin-top:16px">
      <label class="f"><span>${t.early ? 'اسم الطفل' : 'الاسم الثلاثي'}</span><input class="in" name="name" required minlength="3" autocomplete="name"></label>
      ${!t.early ? html`<label class="f"><span>الصف (اختياري)</span><input class="in" name="cls" placeholder="مثال: الثاني المتوسط / ٢"></label>` : ''}
      ${RATING_ITEMS.map((it, i) => html`<div class="f"><span style="font-size:14px;font-weight:600">${it}</span><div class="faces">${faces.map(([e, l], v) => html`<label><input type="radio" name="r${i}" value="${v + 1}" required><b>${e}</b>${l}</label>`)}</div></div>`)}
      <div id="err" class="alert bad hidden"></div>
      <button class="btn primary block" style="padding:12px">${icon('check')} تسجيل الحضور</button></form>`);
  const f = root.querySelector('#f');
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      await call('attend', { method: 'POST', body: { a: q.get('a'), p: q.get('p'), name: f.elements.name.value, cls: f.cls?.value || '', r: [0, 1, 2].map(i => +f[`r${i}`].value) } });
      try { localStorage.setItem(key, '1'); } catch { }
      done('شكرًا لك!', `سُجّل حضورك في «${p.title}» وتقييمك للنشاط.`);
    } catch (ex) { const er = root.querySelector('#err'); er.textContent = ex.message; er.classList.remove('hidden'); btn.disabled = false; }
  };
}

/* ========== استبانة الميول ========== */
async function surveyPage() {
  const info = await call('public', { query: { a: q.get('a') } });
  if (!info.surveyOpen) return fail('الاستبانة مغلقة حاليًا');
  const t = terms(info);
  const g = s => gw(s, t);
  root.innerHTML = frame(html`${head(info, t, 'استبانة الميول')}
    <h2 style="margin-bottom:2px">${g('شاركنا ميولك ومواهبك')}</h2><p class="muted" style="margin-top:0">${g('ليكون النشاط كما تحب')}</p>
    <form id="f">
      <label class="f"><span>الاسم الثلاثي</span><input class="in" name="name" required minlength="3"></label>
      <label class="f"><span>الصف</span><input class="in" name="cls" placeholder="مثال: الأول المتوسط / ٣"></label>
      <div class="f"><span style="font-size:14px;font-weight:600">${g('المجالات التي تحبها')} (اختر ما يناسبك)</span>
        ${DOMAINS.map(d => html`<label class="opt"><input type="checkbox" name="domains" value="${d.id}"> ${domainIcon(d)} ${d.name}</label>`)}</div>
      <div class="f" id="acts"></div>
      <div class="f"><span style="font-size:14px;font-weight:600">الوقت المناسب للنشاط</span>${SURVEY_TIMES.map(x => html`<label class="opt"><input type="radio" name="time" value="${x}"> ${x}</label>`)}</div>
      <label class="f"><span>${g('هل لديك موهبة؟ اكتبها')} (اختياري)</span><input class="in" name="talent" placeholder="مثال: الرسم، الإلقاء، البرمجة، كرة القدم…"></label>
      <label class="f"><span>مجال الموهبة</span><select class="in" name="talentDomain"><option value="">—</option>${DOMAINS.map(d => html`<option value="${d.id}">${d.name}</option>`)}</select></label>
      <div id="err" class="alert bad hidden"></div>
      <button class="btn primary block" style="padding:12px">إرسال</button></form>`);
  const f = root.querySelector('#f'), acts = root.querySelector('#acts');
  const drawActs = () => {
    const sel = [...f.querySelectorAll('[name=domains]:checked')].map(x => x.value);
    const kept = new Set([...f.querySelectorAll('[name=activities]:checked')].map(x => x.value));
    acts.innerHTML = sel.length ? html`<span style="font-size:14px;font-weight:600">الأنشطة المفضلة</span><div class="chips">${sel.flatMap(d => SURVEY_ACTIVITIES[d]).map(a => html`<label class="opt" style="margin:0;padding:6px 12px"><input type="checkbox" name="activities" value="${a}" ${kept.has(a) ? 'checked' : ''}> ${a}</label>`)}</div>` : '';
  };
  f.querySelectorAll('[name=domains]').forEach(c => c.onchange = drawActs);
  f.onsubmit = async e => {
    e.preventDefault();
    const domains = [...f.querySelectorAll('[name=domains]:checked')].map(x => x.value);
    const er = root.querySelector('#err');
    if (!domains.length) { er.textContent = 'اختر مجالًا واحدًا على الأقل'; er.classList.remove('hidden'); return; }
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      await call('survey', { method: 'POST', body: { a: q.get('a'), name: f.elements.name.value, cls: f.cls.value, domains, activities: [...f.querySelectorAll('[name=activities]:checked')].map(x => x.value), time: f.querySelector('[name=time]:checked')?.value || '', talent: f.talent.value, talentDomain: f.talentDomain.value } });
      done('شكرًا لك!', g('وصلت إجاباتك إلى رائد النشاط.'));
    } catch (ex) { er.textContent = ex.message; er.classList.remove('hidden'); btn.disabled = false; }
  };
}

/* ========== اطلاع المدير (قراءة فقط) ========== */
async function viewPage() {
  const v = q.get('v');
  const d = await call('view', { query: { v } });
  const state = { ...defaultState(), ...d.state };
  if (!state.settings) return fail('لم تُجهّز الخطة بعد');
  const t = terms(state.settings);
  const ctx = { state, subs: d.subs, t, photo: id => `${API}?r=photo&id=${encodeURIComponent(id)}&v=${encodeURIComponent(v)}`, onReport: true };
  let tab = 'portfolio', sm = state.programs.some(p => p.semester === 2) ? 2 : 1;
  const draw = () => {
    root.innerHTML = html`<div class="main" style="max-width:1180px;margin:0 auto">
      <header class="top"><span>${logo(34)}</span><h1>${state.settings.school}</h1><span class="chip">${icon('eye')} اطلاع فقط</span></header>
      <div class="page"><div class="tabs">${[['portfolio', 'ملف الإنجاز'], ['plan', 'الخطة'], ['reports', 'التقارير PDF']].map(([k, n]) => html`<a href="javascript:" data-t="${k}" class="${tab === k ? 'on' : ''}">${n}</a>`)}
        ${[1, 2].map(n => html`<a href="javascript:" data-s="${n}" class="${sm === n ? 'on' : ''}" style="margin-inline-start:${n === 1 ? 'auto' : '0'}">الفصل ${n === 1 ? 'الأول' : 'الثاني'}</a>`)}</div>
      <div id="c"></div></div></div>`;
    const c = root.querySelector('#c');
    if (tab === 'portfolio') { c.innerHTML = portfolioView(ctx, sm); c.querySelectorAll('[data-report]').forEach(b => b.onclick = () => { const p = state.programs.find(x => x.id === b.dataset.report); PR.printDocs(PR.programReport(ctx, p), `تقرير ${p.title}`); }); }
    if (tab === 'reports') { c.innerHTML = reportsView(ctx, sm); bindReports(c, ctx, sm); }
    if (tab === 'plan') {
      const s = state.settings, weeks = weeksOf(s.calendar, sm);
      c.innerHTML = html`${weeks.map(w => { const ps = state.programs.filter(p => p.semester === sm && weekOf(s.calendar, sm, p.date) === w.n).sort((a, b) => a.date.localeCompare(b.date)); return ps.length ? html`
        <div class="week-h"><div class="week-badge">الأسبوع<b>${num(w.n)}</b></div><div class="grow"><b>${w.name}</b><br><small>${w.range}</small></div></div>
        ${ps.map(p => html`<div class="list-item" style="--dc:${DOMAIN[p.domain].color};cursor:default"><div class="grow"><div class="t">${p.title}</div><div class="meta"><span class="chip" style="background:${DOMAIN[p.domain].soft};color:${DOMAIN[p.domain].color}">${DOMAIN[p.domain].name}</span>${hFull(p.date, { withYear: false })}</div></div>
          ${p.status === 'done' ? html`<button class="btn sm" data-report="${p.id}">${icon('file')} التقرير</button>` : html`<span class="chip gray">لم ينفذ</span>`}</div>`)}` : ''; })}`;
      c.querySelectorAll('[data-report]').forEach(b => b.onclick = () => { const p = state.programs.find(x => x.id === b.dataset.report); PR.printDocs(PR.programReport(ctx, p), `تقرير ${p.title}`); });
    }
    root.querySelectorAll('[data-t]').forEach(a => a.onclick = () => { tab = a.dataset.t; draw(); });
    root.querySelectorAll('[data-s]').forEach(a => a.onclick = () => { sm = +a.dataset.s; draw(); });
  };
  document.title = 'ملف إنجاز النشاط — ' + state.settings.school;
  draw();
}

(async () => {
  try {
    if (q.get('v')) await viewPage();
    else if (q.get('a') && q.get('p')) await attendPage();
    else if (q.get('a') && q.get('s')) await surveyPage();
    else fail('الرابط غير صحيح');
  } catch (e) { fail(e.message); }
})();
