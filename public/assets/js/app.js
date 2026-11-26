// أداة النشاط الطلابي الذكية — الواجهة الرئيسية
import { S, api, login, load, logout, mutate, onChange, refreshSubs, createShare, revokeShare, shareUrl, surveyUrl } from './store.js';
import { html, raw, icon, logo, modal, toast, confirmBox, formData, copyText, waLink } from './ui.js';
import { DOMAINS, DOMAIN, STAGES, STAGE } from './data/domains.js';
import { CALENDARS } from './data/calendars.js';
import { hFull, hShort, num, pct, todayIso, addDays } from './hijri.js';
import { generatePlan, weeksOf, weekOf, computeKpis, isDocumented, stageNames, terms } from './plan.js';
import { supervisorOf } from './print.js';
import { portfolioView, reportsView, bindReports, kpiRings } from './shared.js';
import { T, G, ctx, go, sem, setSem, programItem, empty } from './common.js';
import { planView, programView, libraryView, setPlanFilter } from './views-plan.js';
import { studentsView, teamView, councilView, kpiView } from './views-people.js';
import * as PR from './print.js';

const root = document.getElementById('app');

const NAV = [
  ['home', 'الرئيسية', 'home'], ['plan', 'الخطة', 'calendar'], ['library', 'البطاقات والبنك', 'book'],
  ['students', 'الطلاب والمواهب', 'star'], ['team', 'المشرفون والتكليف', 'users'], ['council', 'مجلس النشاط', 'council'],
  ['kpi', 'المؤشرات', 'chart'], ['portfolio', 'ملف الإنجاز', 'folder'], ['reports', 'التقارير PDF', 'print'], ['settings', 'الإعدادات', 'settings'],
];
const TABBAR = [['home', 'الرئيسية', 'home'], ['plan', 'الخطة', 'calendar'], ['students', 'الطلاب', 'star'], ['reports', 'التقارير', 'print'], ['more', 'المزيد', 'menu']];

/* ===================== الدخول ===================== */
function loginView(msg = '') {
  root.innerHTML = html`<div class="auth"><div class="card">
    <div style="text-align:center">${logo(64)}<h1 style="margin-top:12px">أداة النشاط الطلابي <em>الذكية</em></h1>
    <p class="muted" style="margin-top:0">خطتك جاهزة • برامجك موثّقة • إنجازك أمام مديرك</p></div>
    <form id="lf" style="margin-top:18px">
      <label class="f"><span>رقم الطلب</span><input class="in" name="order" inputmode="numeric" autocomplete="username" required placeholder="مثال: 123456789"></label>
      <div id="pinBox" class="hidden"><label class="f"><span id="pinL">الرمز السري</span><input class="in" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8"></label>
      <label class="f hidden" id="pin2B"><span>أعد كتابة الرمز</span><input class="in" name="pin2" type="password" inputmode="numeric" maxlength="8"></label></div>
      <div id="err" class="alert bad ${msg ? '' : 'hidden'}">${msg}</div>
      <button class="btn primary block" style="margin-top:12px;padding:12px">دخول</button>
    </form>
    <p class="muted" style="font-size:13px;text-align:center;margin-bottom:0">تدخل برقم طلبك من المتجر — الترخيص صالح سنة كاملة من تاريخ الشراء</p></div></div>`;
  const f = root.querySelector('#lf'), err = root.querySelector('#err');
  let first = false;
  f.onsubmit = async e => {
    e.preventDefault();
    err.classList.add('hidden');
    const d = formData(f);
    if (first) {
      if (!/^[0-9٠-٩]{4,8}$/.test(d.pin)) return showErr('اختر رمزًا من ٤ إلى ٨ أرقام');
      if (d.pin !== d.pin2) return showErr('الرمزان غير متطابقين');
    }
    try {
      const r = await login(d.order, d.pin);
      if (r.needPin) {
        first = r.first;
        root.querySelector('#pinBox').classList.remove('hidden');
        root.querySelector('#pin2B').classList.toggle('hidden', !first);
        root.querySelector('#pinL').textContent = first ? 'أول دخول: اختر رمزًا سريًا (٤ أرقام أو أكثر) لحماية حسابك' : 'الرمز السري';
        f.pin.focus();
        return;
      }
      await start();
    } catch (ex) { showErr(ex.message); }
  };
  const showErr = m => { err.textContent = m; err.classList.remove('hidden'); };
}

/* ===================== الإعداد الأولي ===================== */
function setupView(edit = false) {
  const s = S.state.settings || { gender: 'b', stages: [], calendar: 'general' };
  const target = edit ? root.querySelector('.page') : root;
  const body = html`<form id="sf">
    ${!edit ? html`<div style="text-align:center;margin-bottom:10px">${logo(56)}<h1 style="margin-top:10px">لنجهّز خطتك</h1><p class="muted" style="margin-top:0">اختر مرحلتك وتقويمك فتُنشأ خطة الفصل الأول ١٤٤٨هـ بتواريخها الهجرية</p></div>` : ''}
    <div class="grid g2">
      <label class="f"><span>اسم المدرسة</span><input class="in" name="school" required value="${s.school || ''}"></label>
      <label class="f"><span>إدارة التعليم (المنطقة/المحافظة)</span><input class="in" name="region" value="${s.region || ''}" placeholder="بمنطقة الرياض"></label>
    </div>
    <div class="f"><span style="font-size:13px;font-weight:600">نوع المدرسة</span><div class="grid g2">
      <label class="opt"><input type="radio" name="gender" value="b" ${s.gender !== 'g' ? 'checked' : ''}> بنين</label>
      <label class="opt"><input type="radio" name="gender" value="g" ${s.gender === 'g' ? 'checked' : ''}> بنات</label></div></div>
    <div class="f"><span style="font-size:13px;font-weight:600">المرحلة <small class="muted">— مدرسة مشتركة؟ اختر مرحلتين أو أكثر فتجتمع برامجها في خطة واحدة</small></span>
      ${STAGES.map(st => html`<label class="opt"><input type="checkbox" name="stages" value="${st.id}" ${s.stages?.includes(st.id) ? 'checked' : ''} ${edit ? 'disabled' : ''}> ${st.id === 'e' ? 'الطفولة المبكرة' : st.short}</label>`)}</div>
    <div class="f"><span style="font-size:13px;font-weight:600">التقويم الدراسي</span>
      ${Object.entries(CALENDARS).map(([k, c]) => html`<label class="opt"><input type="radio" name="calendar" value="${k}" ${(s.calendar || 'general') === k ? 'checked' : ''} ${edit ? 'disabled' : ''}> ${c.name}</label>`)}</div>
    <div class="grid g2">
      <label class="f"><span>اسم رائد/رائدة النشاط</span><input class="in" name="leader" value="${s.leader || ''}"></label>
      <label class="f"><span>اسم مدير/مديرة المدرسة</span><input class="in" name="principal" value="${s.principal || ''}"></label>
      <label class="f"><span>عدد الطلاب/الطالبات في المدرسة</span><input class="in" type="number" min="0" name="studentsCount" value="${s.studentsCount || ''}" inputmode="numeric"></label>
    </div>
    <div id="err" class="alert bad hidden"></div>
    <button class="btn primary block" style="padding:12px;margin-top:8px">${edit ? 'حفظ' : 'أنشئ خطتي'}</button></form>`;
  if (edit) {
    target.innerHTML = html`<div class="card">${body}</div>`;
  } else {
    root.innerHTML = html`<div class="auth"><div class="card" style="width:min(640px,100%)">${body}</div></div>`;
  }
  const f = (edit ? target : root).querySelector('#sf');
  f.onsubmit = e => {
    e.preventDefault();
    const d = formData(f);
    if (!edit && !d.stages.length) { const er = f.querySelector('#err'); er.textContent = 'اختر مرحلة واحدة على الأقل'; er.classList.remove('hidden'); return; }
    if (!edit && d.stages.includes('e') && d.stages.length > 1) { const er = f.querySelector('#err'); er.textContent = 'الطفولة المبكرة تُختار منفردة'; er.classList.remove('hidden'); return; }
    const upd = { school: d.school.trim(), region: d.region.trim(), gender: d.gender, leader: d.leader.trim(), principal: d.principal.trim(), studentsCount: +d.studentsCount || 0 };
    if (!edit) {
      const stages = STAGES.map(x => x.id).filter(id => d.stages.includes(id));
      mutate(st => {
        st.settings = { ...upd, stages, calendar: d.calendar, calendarName: CALENDARS[d.calendar].name, surveyOpen: true, createdAt: todayIso() };
        st.programs = generatePlan(stages, d.calendar, 1);
      }, { render: false });
      toast(`جُهّزت خطتك: ${num(S.state.programs.length)} برنامجًا ونشاطًا`);
      shell(); go('#/home'); route();
    } else {
      mutate(st => Object.assign(st.settings, upd));
      toast('حُفظت الإعدادات');
    }
  };
}

/* ===================== الهيكل والتوجيه ===================== */
function shell() {
  const s = S.state.settings;
  root.innerHTML = html`<div class="app">
    <aside class="side"><div class="brand">${logo(40)}<div>النشاط الطلابي<small>${s.school || ''}</small></div></div>
      <nav>${NAV.map(([k, n, i]) => html`<a href="#/${k}" data-nav="${k}">${icon(i)} ${n}</a>`)}</nav>
      <div class="foot">الترخيص حتى ${S.expires || ''}<br><a href="javascript:" id="lo" style="color:#c9c4f5">${icon('logout')} خروج</a></div></aside>
    <div class="main"><header class="top"><span class="mob-logo">${logo(32)}</span><h1 id="title"></h1><span class="sync">محفوظ</span></header><div class="page" id="page"></div></div>
    <nav class="tabbar">${TABBAR.map(([k, n, i]) => html`<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${n}</span></a>`)}</nav></div>`;
  root.querySelector('#lo').onclick = doLogout;
}
async function doLogout() { if (await confirmBox('تسجيل الخروج من هذا الجهاز؟', 'خروج')) { await logout(); loginView(); } }

const TITLES = { home: 'الرئيسية', plan: 'خطة النشاط', p: 'البرنامج', library: 'البطاقات التنفيذية وبنك البرامج', students: 'الطلاب والمواهب', team: 'المشرفون والتكليف', council: 'مجلس النشاط الطلابي', kpi: 'المؤشرات والمتابعة', portfolio: 'ملف الإنجاز ورابط المدير', reports: 'التقارير PDF', settings: 'الإعدادات', more: 'المزيد' };

function route() {
  if (!S.state?.settings) return;
  const [name = 'home', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const page = document.getElementById('page');
  if (!page) { shell(); return route(); }
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === name || (name === 'p' && a.dataset.nav === 'plan')));
  const titleKey = TITLES[name] ? name : 'home';
  document.getElementById('title').textContent = G(TITLES[titleKey]);
  const views = {
    home: homeView, plan: planView, p: el => programView(el, arg), library: libraryView, students: el => studentsView(el, arg),
    team: teamView, council: councilView, kpi: kpiView, portfolio: portfolioPage, reports: reportsPage, settings: settingsView, more: moreView,
  };
  (views[name] || homeView)(page);
  if (route.last !== location.hash) window.scrollTo(0, 0);
  route.last = location.hash;
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g && !e.target.closest('button,a,input,label')) go(g.dataset.go);
});
onChange(what => { if (what === 'conflict') toast('حُدّثت البيانات من جهاز آخر'); if (S.state?.settings) route(); });

/* ===================== الرئيسية ===================== */
function alertsOf() {
  const today = todayIso(), sm = sem();
  const ps = S.state.programs.filter(p => p.semester === sm);
  const out = [];
  const overdue = ps.filter(p => p.status !== 'done' && p.date < today);
  if (overdue.length) out.push(['bad', `${num(overdue.length)} برنامجًا فات موعده ولم يُسجّل تنفيذه`, '#/plan', 'overdue']);
  const undoc = ps.filter(p => p.status === 'done' && !isDocumented(p));
  if (undoc.length) out.push(['', `${num(undoc.length)} برنامجًا منفذًا ينقصه توثيق (صور أو عدد مستفيدين)`, '#/plan', 'undoc']);
  const noSup = ps.filter(p => !supervisorOf(S.state, p));
  if (noSup.length) out.push(['', G(`${num(noSup.length)} برنامجًا بلا مشرف — حدّد مشرفي المجالات`), '#/team']);
  const soon = ps.filter(p => p.kind === 'occasion' && p.status !== 'done' && p.date >= today && p.date <= addDays(today, 10));
  soon.forEach(p => out.push(['info', `مناسبة قريبة: ${p.title} — ${hFull(p.date)}`, '#/p/' + p.id]));
  const handled = new Set(S.state.handledSubs || []);
  const nt = S.subs.filter(s => s.kind === 'survey' && s.data.talent && !handled.has(s.id));
  if (nt.length) out.push(['ok', G(`${num(nt.length)} موهبة جديدة سجّلها الطلاب في الاستبانة`), '#/students/survey']);
  if (!S.state.council?.members?.length) out.push(['info', 'لم يُشكّل مجلس النشاط الطلابي بعد', '#/council']);
  return out;
}

function homeView(el) {
  const s = S.state.settings, t = T(), sm = sem(), today = todayIso();
  const weeks = weeksOf(s.calendar, sm);
  const wn = weekOf(s.calendar, sm, today);
  const w = wn ? weeks[wn - 1] : weeks.find(x => x.start > today) || weeks.at(-1);
  const thisWeek = S.state.programs.filter(p => p.semester === sm && weekOf(s.calendar, sm, p.date) === w.n).sort((a, b) => a.date.localeCompare(b.date));
  const k = computeKpis(S.state, S.subs, { semester: sm });
  const al = alertsOf();
  el.innerHTML = html`
  <div class="hero"><div style="position:relative;z-index:1"><div class="muted">${hFull(today)}</div>
    <h1 style="margin:4px 0">مرحبًا ${s.leader ? s.leader.split(' ')[0] : ''} 👋</h1>
    <div class="muted">${s.school} · ${stageNames(s.stages)} · الفصل ${sm === 1 ? 'الأول' : 'الثاني'}${wn ? ' · ' + w.name : ''}</div>
    <div class="row" style="margin-top:14px"><a class="btn" href="#/plan">${icon('calendar')} الخطة</a><a class="btn" href="#/portfolio" style="background:#ffffff1a;color:#fff;border-color:#ffffff33">${icon('share')} رابط المدير</a></div></div></div>
  <div class="grid g4" style="margin-top:14px">
    <div class="stat"><b>${num(k.counts.done)}<small style="font-size:.9rem;color:var(--muted)">/${num(k.counts.total)}</small></b><span>برنامجًا منفذًا</span></div>
    <div class="stat"><b>${num(k.counts.beneficiaries)}</b><span>مستفيدًا</span></div>
    <div class="stat"><b>${num(S.state.talents.length)}</b><span>${G('موهوبًا')}</span></div>
    <div class="stat"><b>${pct(k.list[0].value)}</b><span>نسبة التنفيذ</span></div></div>
  ${al.length ? html`<div class="card"><div class="card-h"><h3>${icon('bell')} تنبيهات</h3></div>${al.map(([c, m, h, f]) => html`<div class="alert ${c}">${icon(c === 'ok' ? 'star' : c === 'info' ? 'calendar' : 'alert')}<div class="grow"><a href="${h}" ${f ? raw(`data-filter="${f}"`) : ''} style="color:inherit">${m}</a></div></div>`)}</div>` : ''}
  <div class="card"><div class="card-h"><h3>${w.name}</h3><small class="muted">${w.range}</small><a href="#/plan" class="btn sm">الخطة كاملة</a></div>
    ${thisWeek.length ? thisWeek.map(programItem) : empty('لا برامج في هذا الأسبوع')}</div>
  <div class="card"><div class="card-h"><h3>المؤشرات</h3><a href="#/kpi" class="btn sm">التفاصيل</a></div>${kpiRings(k, t)}</div>`;
  el.querySelectorAll('[data-filter]').forEach(a => a.addEventListener('click', () => setPlanFilter(a.dataset.filter)));
}

/* ===================== ملف الإنجاز ورابط المدير ===================== */
function portfolioPage(el) {
  const url = shareUrl(), t = T(), sm = sem();
  el.innerHTML = html`<div class="card" style="border:2px solid var(--brand-soft)"><div class="card-h"><h3>${icon('link')} رابط الاطلاع ${G('لمدير المدرسة')} أو ${G('المشرف')}</h3>${url ? html`<span class="chip ok">مفعّل</span>` : html`<span class="chip gray">غير مفعّل</span>`}</div>
    <p class="muted" style="margin-top:0">يتصفح منه ملف إنجازك وتقاريرك ويصدّرها PDF متى شاء — للقراءة فقط دون أي تعديل، وتلغيه متى شئت فيتوقف فورًا.</p>
    ${url ? html`<div class="row"><input class="in grow" readonly value="${url}" style="direction:ltr;min-width:200px"><button class="btn" id="cp">${icon('copy')} نسخ</button>
      <a class="btn wa" target="_blank" href="${waLink(`السلام عليكم ورحمة الله\n${t.girls ? 'أضع بين يديكِ' : 'أضع بين يديك'} ملف إنجاز النشاط الطلابي وتقاريره للاطلاع:\n${url}\n${t.leader}: ${S.state.settings.leader || ''}`)}">${icon('chat')} واتساب</a>
      <a class="btn" target="_blank" href="${url}">${icon('eye')} معاينة</a><button class="btn danger" id="rv">إلغاء الرابط</button></div>`
      : html`<button class="btn primary" id="mk">${icon('link')} إنشاء رابط الاطلاع</button>`}</div>
    <div class="row between" style="margin:18px 0 10px"><h2 style="margin:0">معاينة ملف الإنجاز</h2><button class="btn" id="pdf">${icon('print')} PDF</button></div>
    ${portfolioView(ctx(), sm)}`;
  el.querySelector('#mk')?.addEventListener('click', async () => { try { await createShare(); portfolioPage(el); toast('أُنشئ الرابط'); } catch (e) { toast(e.message); } });
  el.querySelector('#cp')?.addEventListener('click', () => copyText(url));
  el.querySelector('#rv')?.addEventListener('click', async () => { if (await confirmBox('إلغاء الرابط؟ سيتوقف فورًا ولن يعمل لمن أرسلته له.', 'إلغاء الرابط', true)) { await revokeShare(); portfolioPage(el); toast('أُلغي الرابط'); } });
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.portfolioReport(ctx(), sm), 'ملف الإنجاز');
}

/* ===================== التقارير ===================== */
function reportsPage(el) {
  const sm = sem();
  el.innerHTML = html`<div class="tabs">${[1, 2].map(n => html`<a href="javascript:" data-sem="${n}" class="${sm === n ? 'on' : ''}">الفصل ${n === 1 ? 'الأول' : 'الثاني'}</a>`)}</div>
    <div class="alert info" style="margin-bottom:14px">${icon('print')}<div class="grow">تُفتح نافذة الطباعة: اختر «حفظ بتنسيق PDF». التقارير أفقية مقاس A4 بترويسة الوزارة في كل صفحة. على الجوال: مشاركة ← طباعة ← حفظ PDF.</div></div>
    ${reportsView(ctx(), sm)}`;
  el.querySelectorAll('[data-sem]').forEach(a => a.onclick = () => { setSem(+a.dataset.sem); reportsPage(el); });
  bindReports(el, ctx(), sm);
}

/* ===================== المزيد (للجوال) ===================== */
function moreView(el) {
  el.innerHTML = html`<div class="grid g2">${NAV.filter(([k]) => !['home', 'plan', 'reports'].includes(k)).map(([k, n, i]) => html`<a class="card row" href="#/${k}" style="color:var(--ink)"><span class="dot" style="background:var(--brand-soft);color:var(--brand)">${icon(i)}</span><b>${G(n)}</b></a>`)}
    <a class="card row" href="javascript:" id="lo2" style="color:var(--bad)"><span class="dot" style="background:var(--bad-soft);color:var(--bad)">${icon('logout')}</span><b>خروج</b></a></div>`;
  el.querySelector('#lo2').onclick = doLogout;
}

/* ===================== الإعدادات ===================== */
function settingsView(el) {
  setupView(true);
  const s = S.state.settings;
  el.insertAdjacentHTML('beforeend', String(html`
  <div class="card"><div class="card-h"><h3>الحساب والترخيص</h3></div>
    <p>رقم الطلب: <b>${(S.orders || []).join('، ')}</b><br>صالح حتى: <b>${S.expires}</b><br><small class="muted">بياناتك محفوظة في حسابك وتتزامن بين الجوال والكمبيوتر، وعند تجديد اشتراكك تكمل على خطتك وتقاريرك السابقة.</small></p>
    <form id="pinf" class="row"><input class="in" name="old" type="password" placeholder="الرمز الحالي" inputmode="numeric" style="width:150px"><input class="in" name="new" type="password" placeholder="الرمز الجديد" inputmode="numeric" style="width:150px"><button class="btn">تغيير الرمز السري</button></form></div>
  <div class="card"><div class="card-h"><h3>الخطة</h3></div>
    <p class="muted" style="margin-top:0">${stageNames(s.stages)} · ${s.calendarName}</p>
    <div class="row"><button class="btn danger" id="regen">إعادة إنشاء الخطة من جديد</button><button class="btn" id="export">${icon('upload')} نسخة احتياطية (JSON)</button></div></div>`));
  el.querySelector('#pinf').onsubmit = async e => { e.preventDefault(); const d = formData(e.target); try { await api('pin', { method: 'POST', body: d }); toast('تغيّر الرمز السري'); e.target.reset(); } catch (ex) { toast(ex.message); } };
  el.querySelector('#regen').onclick = async () => {
    const m = modal('إعادة إنشاء الخطة', html`<p>اختر المرحلة والتقويم لإنشاء خطة جديدة. <b>ستُحذف برامج الخطة الحالية وتقاريرها</b> (تبقى المواهب والمسابقات والمجلس).</p>
      <form id="rg">${STAGES.map(st => html`<label class="opt"><input type="checkbox" name="stages" value="${st.id}" ${s.stages.includes(st.id) ? 'checked' : ''}> ${st.short}</label>`)}
      ${Object.entries(CALENDARS).map(([k, c]) => html`<label class="opt"><input type="radio" name="calendar" value="${k}" ${s.calendar === k ? 'checked' : ''}> ${c.name}</label>`)}
      <button class="btn danger block">حذف الخطة الحالية وإنشاء خطة جديدة</button></form>`);
    m.querySelector('#rg').onsubmit = ev => {
      ev.preventDefault(); const d = formData(ev.target);
      const stages = STAGES.map(x => x.id).filter(id => d.stages.includes(id));
      if (!stages.length || (stages.includes('e') && stages.length > 1)) return toast('اختيار المراحل غير صحيح');
      mutate(st => { st.settings.stages = stages; st.settings.calendar = d.calendar; st.settings.calendarName = CALENDARS[d.calendar].name; st.programs = generatePlan(stages, d.calendar, 1); });
      m.close(); toast('أُنشئت خطة جديدة');
    };
  };
  el.querySelector('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.state, null, 1)], { type: 'application/json' }));
    a.download = `nashaat-backup-${todayIso()}.json`; a.click();
  };
}

/* ===================== البدء ===================== */
async function start() {
  root.innerHTML = html`<div class="auth"><div style="text-align:center">${logo(64)}<p class="muted">جارٍ تحميل بياناتك…</p></div></div>`;
  try { await load(); }
  catch (e) { if (e.status === 401 || e.status === 402) return loginView(e.message); if (!S.state) return loginView(e.message); }
  if (!S.state.settings) return setupView();
  shell(); route();
  setInterval(() => { if (document.visibilityState === 'visible') refreshSubs().catch(() => { }); }, 60000);
}

S.token ? start() : loginView();
