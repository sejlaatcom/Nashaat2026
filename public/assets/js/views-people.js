// شاشات الطلاب (الميول، المواهب، المسابقات، لوحة الشرف)، الفريق، المجلس، المؤشرات
import { S, mutate, uploadPhoto, deletePhoto, refreshSubs, surveyUrl, deleteSub } from './store.js';
import { html, icon, modal, toast, confirmBox, formData, qrSvg, copyText, waLink, compressImage } from './ui.js';
import { DOMAINS, DOMAIN } from './data/domains.js';
import { BANK } from './data/bank.js';
import { hFull, hShort, num, pct, todayIso } from './hijri.js';
import {
  uid, interestsAnalysis, TALENT_PHASES, COMP_LEVELS, computeKpis, monthly, SCHOOL_TARGETS, newProgram, weeksOf,
} from './plan.js';
import * as PR from './print.js';
import { supervisorOf, COUNCIL_TASKS } from './print.js';
import { kpiRings } from './shared.js';
import { T, G, ctx, go, sem, domainChip, empty } from './common.js';
import { programForm } from './views-plan.js';

/* ===================== الطلاب ===================== */
let stTab = 'survey';
export function studentsView(el, tab) {
  if (tab) stTab = tab;
  const tabs = [['survey', 'ميول ' + G('الطلاب')], ['talents', 'بنك المواهب'], ['comps', 'المسابقات'], ['honor', 'لوحة الشرف']];
  el.innerHTML = html`<div class="tabs">${tabs.map(([k, n]) => html`<a href="#/students/${k}" class="${stTab === k ? 'on' : ''}">${n}</a>`)}</div><div id="sv"></div>`;
  const sv = el.querySelector('#sv');
  ({ survey: surveyTab, talents: talentsTab, comps: compsTab, honor: honorTab })[stTab](sv);
}

function surveyTab(el) {
  const url = surveyUrl();
  const a = interestsAnalysis(S.state, S.subs);
  const handled = new Set(S.state.handledSubs || []);
  const newTalents = S.subs.filter(s => s.kind === 'survey' && s.data.talent && !handled.has(s.id));
  const need = a.rows.filter(r => r.gap > 5 && r.votes).sort((x, y) => y.gap - x.gap);
  const stage = S.state.settings.stages[0];
  const open = S.state.settings.surveyOpen !== false;
  el.innerHTML = html`
  <div class="grid g2">
    <div class="card" style="text-align:center"><h3>استبانة الميول</h3>
      <p class="muted" style="margin-top:0">يختار ${G('الطالب')} مجالاته وأنشطته المفضلة ووقته المناسب ويسجّل موهبته من جواله.</p>
      <div class="qr-box">${qrSvg(url)}</div>
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn sm" id="cp">${icon('copy')} نسخ الرابط</button>
      <a class="btn sm wa" target="_blank" href="${waLink(`${G('عزيزي الطالب')}، شاركنا ميولك ومواهبك ليكون نشاط مدرستنا كما تحب:\n${url}`)}">${icon('chat')} واتساب</a>
      <button class="btn sm" id="ref">تحديث</button></div>
      <label class="opt" style="justify-content:center;margin-top:10px"><input type="checkbox" id="open" ${open ? 'checked' : ''}> الاستبانة مفتوحة</label></div>
    <div class="card"><div class="card-h"><h3>${icon('pie')} الطلب مقابل خطتك</h3><span class="chip">${num(a.count)} استجابة</span></div>
      ${a.count ? html`<table class="table"><tr><th>المجال</th><th>طلب ${G('الطلاب')}</th><th>حصته في الخطة</th><th></th></tr>
      ${a.rows.map(r => html`<tr><td>${r.name}</td><td><div class="bar"><i style="width:${r.demandPct}%;background:${r.color}"></i></div><small>${pct(r.demandPct)}</small></td><td><small>${pct(r.planPct)}</small></td><td>${r.gap > 5 ? html`<span class="chip warn">يحتاج زيادة</span>` : ''}</td></tr>`)}</table>`
      : empty('لم تصل استجابات بعد — شارك الرمز مع ' + G('الطلاب'))}
    </div>
  </div>
  ${need.length ? html`<div class="card"><div class="card-h"><h3>${icon('sparkle')} برامج مقترحة للمجالات التي تحتاج زيادة</h3></div>
    ${need.slice(0, 3).map(r => html`<div style="margin-bottom:10px"><b>${r.name}</b><div class="chips" style="margin-top:6px">${BANK.filter(b => b.stage === stage && b.domain === r.id).slice(0, 4).map(b => html`<a href="javascript:" class="chip" data-sug="${b.id}">${icon('plus')} ${b.title}</a>`)}</div></div>`)}</div>` : ''}
  ${a.count ? html`<div class="grid g2"><div class="card"><h3>الأنشطة الأكثر طلبًا</h3>${a.acts.slice(0, 10).map(([n, c]) => html`<div class="row between"><span>${n}</span><span class="chip gray">${num(c)}</span></div>`)}</div>
    <div class="card"><h3>الوقت المناسب</h3>${a.times.map(([n, c]) => html`<div class="row between"><span>${n}</span><span class="chip gray">${num(c)}</span></div>`)}</div></div>` : ''}
  ${newTalents.length ? html`<div class="card"><div class="card-h"><h3>${icon('star')} مواهب جديدة سجّلها ${G('الطلاب')}</h3><span class="chip gold">${num(newTalents.length)}</span></div>
    ${newTalents.map(s => html`<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="grow"><b>${s.data.name}</b> ${s.data.cls ? html`<small>· ${s.data.cls}</small>` : ''}<br><small>${s.data.talent}${s.data.talentDomain ? ' · ' + DOMAIN[s.data.talentDomain]?.name : ''}</small></div>
      <button class="btn sm primary" data-addt="${s.id}">${icon('plus')} لبنك المواهب</button><button class="btn sm ghost" data-skip="${s.id}">تجاهل</button></div>`)}</div>` : ''}
  ${a.count ? html`<details class="card"><summary style="cursor:pointer;font-weight:700">كل الاستجابات (${num(a.count)})</summary><div class="scroll-x"><table class="table" style="margin-top:10px"><tr><th>الاسم</th><th>الصف</th><th>المجالات</th><th>الأنشطة</th><th>الوقت</th><th>الموهبة</th><th></th></tr>
    ${S.subs.filter(s => s.kind === 'survey').map(s => html`<tr><td>${s.data.name}</td><td>${s.data.cls}</td><td>${(s.data.domains || []).map(d => DOMAIN[d]?.name).join('، ')}</td><td>${(s.data.activities || []).join('، ')}</td><td>${s.data.time}</td><td>${s.data.talent}</td><td><a href="javascript:" data-delsub="${s.id}">${icon('trash')}</a></td></tr>`)}</table></div></details>` : ''}`;
  const $ = s => el.querySelector(s);
  $('#cp').onclick = () => copyText(url);
  $('#ref').onclick = async () => { const n = await refreshSubs().catch(() => 0); toast(n ? `وصلت ${num(n)} استجابة جديدة` : 'لا جديد'); surveyTab(el); };
  $('#open').onchange = e => mutate(st => { st.settings.surveyOpen = e.target.checked; }, { render: false });
  el.querySelectorAll('[data-addt]').forEach(b => b.onclick = () => {
    const s = S.subs.find(x => x.id === +b.dataset.addt);
    mutate(st => { st.talents.push({ id: uid('t'), name: s.data.name, cls: s.data.cls, talent: s.data.talent, domain: s.data.talentDomain || (s.data.domains || [])[0] || 'cul', phase: 'discovered', notes: 'سجّل موهبته عبر الاستبانة', added: todayIso() }); (st.handledSubs ||= []).push(s.id); });
    toast('أُضيف لبنك المواهب');
  });
  el.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => mutate(st => { (st.handledSubs ||= []).push(+b.dataset.skip); }));
  el.querySelectorAll('[data-delsub]').forEach(b => b.onclick = async () => { if (await confirmBox('حذف هذه الاستجابة؟', 'حذف', true)) { await deleteSub(+b.dataset.delsub); surveyTab(el); } });
  el.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => {
    const it = BANK.find(x => x.id === b.dataset.sug), s = S.state.settings, sm = sem(), weeks = weeksOf(s.calendar, sm), today = todayIso();
    programForm(newProgram({ semester: sm, title: it.title, domain: it.domain, stages: [...s.stages], bankDesc: it.desc, date: today > weeks[0].start && today < weeks.at(-1).end ? today : weeks[1].start, target: 'جميع الطلاب' }), true);
  });
}

function talentsTab(el) {
  const tal = S.state.talents || [];
  el.innerHTML = html`<div class="row between" style="margin-bottom:12px"><span class="muted">${num(tal.length)} ${G('موهوبًا')} — المراحل: مكتشف ← برنامج إثرائي ← مسابقة ← إنجاز</span>
    <div class="row"><button class="btn" id="pdf">${icon('print')} ${G('سجل الموهوبين')} PDF</button><button class="btn primary" id="add">${icon('plus')} موهبة</button></div></div>
  <div class="grid g4">${TALENT_PHASES.map(ph => { const xs = tal.filter(x => (x.phase || 'discovered') === ph.id); return html`<div class="card" style="padding:12px;background:#fbfaff">
    <div class="card-h" style="margin-bottom:8px"><h3>${ph.name}</h3><span class="chip">${num(xs.length)}</span></div>
    ${xs.map(x => html`<div class="list-item" style="--dc:${DOMAIN[x.domain]?.color}" data-t="${x.id}"><div class="grow"><div class="t">${x.name}</div><div class="meta">${x.talent}${x.cls ? ' · ' + x.cls : ''}</div></div></div>`)}
    ${!xs.length ? html`<small class="muted">—</small>` : ''}</div>`; })}</div>`;
  el.querySelector('#add').onclick = () => talentForm({ id: uid('t'), name: '', cls: '', talent: '', domain: 'cul', phase: 'discovered', notes: '', added: todayIso() }, true, el);
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.talentsReport(ctx()), 'سجل الموهوبين');
  el.querySelectorAll('[data-t]').forEach(x => x.onclick = () => talentForm(tal.find(t => t.id === x.dataset.t), false, el));
}
function talentForm(x, isNew, host) {
  const m = modal(isNew ? 'إضافة موهبة' : x.name, html`<form id="tf">
    <div class="grid g2"><label class="f"><span>الاسم</span><input class="in" name="name" required value="${x.name}"></label>
    <label class="f"><span>الصف</span><input class="in" name="cls" value="${x.cls}"></label>
    <label class="f"><span>الموهبة</span><input class="in" name="talent" required value="${x.talent}"></label>
    <label class="f"><span>المجال</span><select class="in" name="domain">${DOMAINS.map(d => html`<option value="${d.id}" ${x.domain === d.id ? 'selected' : ''}>${d.name}</option>`)}</select></label></div>
    <div class="f"><span style="font-size:13px;font-weight:600">مرحلة الرعاية</span><div class="grid g4">${TALENT_PHASES.map(p => html`<label class="opt" style="margin:0"><input type="radio" name="phase" value="${p.id}" ${x.phase === p.id ? 'checked' : ''}> ${p.name}</label>`)}</div></div>
    <label class="f"><span>ملاحظات الرعاية</span><textarea class="in" name="notes">${x.notes}</textarea></label>
    <div class="row">${!isNew ? html`<button type="button" class="btn danger" id="del">${icon('trash')} حذف</button>` : ''}<span class="grow"></span><button class="btn primary">حفظ</button></div></form>`);
  const f = m.querySelector('#tf');
  f.onsubmit = e => { e.preventDefault(); const d = formData(f); mutate(st => { if (isNew) st.talents.push({ ...x, ...d }); else Object.assign(st.talents.find(t => t.id === x.id), d); }); m.close(); };
  m.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('حذف؟', 'حذف', true)) { mutate(st => { st.talents = st.talents.filter(t => t.id !== x.id); }); m.close(); } });
}

function compsTab(el) {
  const comps = (S.state.competitions || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  el.innerHTML = html`<div class="row between" style="margin-bottom:12px"><span class="muted">${num(comps.length)} مسابقة</span>
    <div class="row"><button class="btn" id="pdf">${icon('print')} PDF</button><button class="btn primary" id="add">${icon('plus')} مسابقة</button></div></div>
    ${comps.length ? comps.map(c => html`<div class="list-item" style="--dc:${DOMAIN[c.domain]?.color}" data-c="${c.id}"><div class="grow"><div class="t">${c.name}</div>
      <div class="meta">${domainChip(c.domain)}<span class="chip gray">${c.level}</span><span>${c.date ? hShort(c.date) : ''}</span>${(c.winners || []).length ? html`<span class="chip gold">${icon('trophy')} ${num(c.winners.length)} فائز</span>` : ''}</div></div></div>`)
      : empty('سجّل المسابقات التي شارك فيها ' + G('الطلاب') + ' بمستواها ونتائجها وصور شهاداتها')}`;
  el.querySelector('#add').onclick = () => compForm({ id: uid('c'), name: '', domain: 'cul', level: 'مدرسي', date: todayIso(), participants: [], winners: [], photos: [] }, true);
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.competitionsReport(ctx()), 'المسابقات');
  el.querySelectorAll('[data-c]').forEach(x => x.onclick = () => compForm(S.state.competitions.find(c => c.id === x.dataset.c), false));
}
function compForm(c, isNew) {
  const m = modal(isNew ? 'مسابقة جديدة' : c.name, html`<form id="cf">
    <label class="f"><span>اسم المسابقة</span><input class="in" name="name" required value="${c.name}"></label>
    <div class="grid g3"><label class="f"><span>المجال</span><select class="in" name="domain">${DOMAINS.map(d => html`<option value="${d.id}" ${c.domain === d.id ? 'selected' : ''}>${d.name}</option>`)}</select></label>
    <label class="f"><span>المستوى</span><select class="in" name="level">${COMP_LEVELS.map(l => html`<option ${c.level === l ? 'selected' : ''}>${l}</option>`)}</select></label>
    <label class="f"><span>التاريخ</span><input class="in" type="date" name="date" value="${c.date}"></label></div>
    <label class="f"><span>المشاركون (اسم في كل سطر)</span><textarea class="in" name="participants">${(c.participants || []).join('\n')}</textarea></label>
    <div class="f"><span style="font-size:13px;font-weight:600">النتائج والفائزون</span><div id="wins">${(c.winners || []).map(w => winRow(w))}</div>
    <button type="button" class="btn sm" id="addW">${icon('plus')} فائز</button></div>
    ${!isNew ? html`<div class="f"><span style="font-size:13px;font-weight:600">صور الشهادات</span><div class="photos">${(c.photos || []).map(ph => html`<div class="ph"><img src="${ctx().photo(ph)}"></div>`)}<label class="add">${icon('plus')} صورة<input type="file" accept="image/*" hidden id="cph" multiple></label></div></div>` : ''}
    <div class="row">${!isNew ? html`<button type="button" class="btn danger" id="del">${icon('trash')}</button>` : ''}<span class="grow"></span><button class="btn primary">حفظ</button></div></form>`, { wide: true });
  const f = m.querySelector('#cf');
  m.querySelector('#addW').onclick = () => m.querySelector('#wins').insertAdjacentHTML('beforeend', String(winRow({ name: '', cls: '', result: 'المركز الأول' })));
  m.querySelector('#wins').addEventListener('click', e => { if (e.target.closest('[data-rm]')) e.target.closest('.wrow').remove(); });
  f.onsubmit = e => {
    e.preventDefault();
    const d = formData(f);
    const winners = [...m.querySelectorAll('.wrow')].map(r => ({ name: r.querySelector('[data-n]').value.trim(), cls: r.querySelector('[data-c]').value.trim(), result: r.querySelector('[data-r]').value.trim() })).filter(w => w.name);
    const upd = { name: d.name, domain: d.domain, level: d.level, date: d.date, participants: d.participants.split('\n').map(x => x.trim()).filter(Boolean), winners };
    mutate(st => { if (isNew) st.competitions.push({ ...c, ...upd }); else Object.assign(st.competitions.find(x => x.id === c.id), upd); });
    // إضافة الفائزين لبنك المواهب في مرحلة «إنجاز»
    mutate(st => winners.forEach(w => { const t = st.talents.find(t => t.name === w.name); if (t) { if (['discovered', 'enrichment', 'competition'].includes(t.phase)) t.phase = 'achievement'; } }));
    m.close(); toast('حُفظت المسابقة');
  };
  m.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('حذف المسابقة؟', 'حذف', true)) { (c.photos || []).forEach(deletePhoto); mutate(st => { st.competitions = st.competitions.filter(x => x.id !== c.id); }); m.close(); } });
  m.querySelector('#cph')?.addEventListener('change', async e => {
    toast('جارٍ الرفع…', 15000);
    for (const file of e.target.files) { try { const id = await uploadPhoto(await compressImage(file), 'comp-' + c.id); mutate(st => { (st.competitions.find(x => x.id === c.id).photos ||= []).push(id); }); } catch (err) { toast(err.message); } }
    m.close(); compForm(S.state.competitions.find(x => x.id === c.id), false);
  });
}
const winRow = w => html`<div class="wrow row" style="margin-bottom:6px"><input class="in grow" data-n placeholder="الاسم" value="${w.name}" style="min-width:140px"><input class="in" data-c placeholder="الصف" value="${w.cls || ''}" style="width:110px"><input class="in" data-r placeholder="النتيجة" value="${w.result}" style="width:140px" list="results"><button type="button" class="icon-btn" data-rm>${icon('x')}</button>
<datalist id="results"><option value="المركز الأول"><option value="المركز الثاني"><option value="المركز الثالث"><option value="التأهل للمرحلة التالية"><option value="شهادة مشاركة متميزة"></datalist></div>`;

function honorTab(el) {
  const wins = (S.state.competitions || []).flatMap(c => (c.winners || []).map((w, i) => ({ ...w, comp: c, i })));
  el.innerHTML = html`<div class="row between" style="margin-bottom:12px"><span class="muted">${num(wins.length)} إنجازًا</span><div class="row">
    <button class="btn" id="pdf">${icon('print')} لوحة الشرف PDF</button>${wins.length ? html`<button class="btn primary" id="all">${icon('print')} كل الشهادات</button>` : ''}</div></div>
    ${wins.length ? html`<div class="grid g3">${wins.map((w, k) => html`<div class="card" style="text-align:center;background:linear-gradient(#fff,#fffbea)"><div style="font-size:30px">🏆</div><h3>${w.name}</h3><p class="muted" style="margin:0">${w.result}<br>${w.comp.name} · ${w.comp.level}</p>
      <button class="btn sm" style="margin-top:10px" data-cert="${k}">${icon('file')} شهادة شكر PDF</button></div>`)}</div>` : empty('سجّل نتائج المسابقات لتظهر هنا مع شهادات الشكر')}`;
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.honorBoard(ctx()), 'لوحة الشرف');
  el.querySelector('#all')?.addEventListener('click', () => PR.printDocs(wins.map(w => PR.certificate(ctx(), w, w.comp)).join(''), 'شهادات الشكر'));
  el.querySelectorAll('[data-cert]').forEach(b => b.onclick = () => { const w = wins[+b.dataset.cert]; PR.printDocs(PR.certificate(ctx(), w, w.comp), `شهادة ${w.name}`); });
}

/* ===================== المشرفون والمعلمون ===================== */
export function teamView(el) {
  const s = S.state.settings, t = T(), sm = sem();
  const teachers = S.state.teachers || [];
  const progs = S.state.programs.filter(p => p.semester === sm);
  const noSup = progs.filter(p => !supervisorOf(S.state, p)).length;
  el.innerHTML = html`
  <div class="card"><div class="card-h"><h3>${G('مشرفو المجالات')}</h3><small class="muted">يُسند ${G('المشرف')} لكل برامج مجاله تلقائيًا</small></div>
    <div class="grid g2">${DOMAINS.map(d => html`<label class="f" style="margin:0"><span style="color:${d.color}">${d.name} <small class="muted">(${num(progs.filter(p => p.domain === d.id).length)} برنامج)</small></span>
      <input class="in" list="tl" data-sup="${d.id}" value="${S.state.supervisors?.[d.id] || ''}" placeholder="اسم ${G('المعلم')}"></label>`)}</div>
    <datalist id="tl">${teachers.map(x => html`<option value="${x.name}">`)}</datalist>
    ${noSup ? html`<div class="alert" style="margin-top:12px">${icon('alert')}<div class="grow">${num(noSup)} برنامجًا بلا ${G('مشرف')}</div></div>` : ''}
  </div>
  <div class="card"><div class="card-h"><h3>${G('المعلمون')} والتكليف بالواتساب</h3><button class="btn" id="pdf">${icon('print')} ${G('توزيع البرامج على المعلمين')}</button></div>
    <form id="tf" class="row" style="margin-bottom:12px"><input class="in grow" name="name" placeholder="اسم ${G('المعلم')}" required style="min-width:150px"><input class="in" name="phone" placeholder="الجوال 05xxxxxxxx" inputmode="tel" style="width:170px"><button class="btn primary">${icon('plus')} إضافة</button></form>
    ${teachers.length ? teachers.map(x => {
      const mine = progs.filter(p => supervisorOf(S.state, p) === x.name).sort((a, b) => a.date.localeCompare(b.date));
      return html`<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="grow"><b>${x.name}</b> <small class="muted">${x.phone || ''}</small><br><small>${num(mine.length)} برنامجًا</small></div>
      ${mine.length ? html`<button class="btn sm wa" data-wa="${x.name}">${icon('chat')} رسالة التكليف</button>` : ''}<button class="icon-btn" data-rmt="${x.name}">${icon('trash')}</button></div>`;
    }) : empty('أضف ' + G('المعلمين') + ' لترسل لكل واحد رسالة تكليف جاهزة ببرامجه ومواعيدها')}
  </div>`;
  el.querySelectorAll('[data-sup]').forEach(i => i.onchange = () => mutate(st => { st.supervisors[i.dataset.sup] = i.value.trim(); if (i.value.trim() && !st.teachers.some(x => x.name === i.value.trim())) st.teachers.push({ name: i.value.trim(), phone: '' }); }));
  el.querySelector('#tf').onsubmit = e => { e.preventDefault(); const d = formData(e.target); if (teachers.some(x => x.name === d.name.trim())) return toast('موجود'); mutate(st => st.teachers.push({ name: d.name.trim(), phone: d.phone.trim() })); };
  el.querySelectorAll('[data-rmt]').forEach(b => b.onclick = async () => { if (await confirmBox(`حذف ${b.dataset.rmt}؟`, 'حذف', true)) mutate(st => { st.teachers = st.teachers.filter(x => x.name !== b.dataset.rmt); }); });
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.teachersDistribution(ctx(), sm), 'توزيع البرامج');
  el.querySelectorAll('[data-wa]').forEach(b => b.onclick = () => {
    const x = teachers.find(y => y.name === b.dataset.wa);
    const mine = progs.filter(p => supervisorOf(S.state, p) === x.name).sort((a, b) => a.date.localeCompare(b.date));
    const msg = `${t.girls ? 'الأستاذة' : 'الأستاذ'} ${x.name} ${t.girls ? 'المحترمة' : 'المحترم'}\nالسلام عليكم ورحمة الله وبركاته\nنشكر تعاونكم، ونأمل التكرم بالإشراف على تنفيذ برامج النشاط الطلابي الآتية:\n\n${mine.map((p, i) => `${i + 1}. ${p.title} — ${hFull(p.date)} (${p.time}، ${p.place})`).join('\n')}\n\nوفقكم الله\n${t.leader}: ${s.leader || ''}\n${s.school || ''}`;
    window.open(waLink(msg, x.phone), '_blank');
  });
}

/* ===================== مجلس النشاط ===================== */
export function councilView(el) {
  const c = S.state.council ||= { members: [], meetings: [] };
  const t = T();
  const meetings = (c.meetings || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const DEFAULT_MEMBERS = [[t.principal, 'رئيسًا'], [t.girls ? 'وكيلة الشؤون التعليمية' : 'وكيل الشؤون التعليمية', 'نائبًا للرئيس'], [t.leader, 'عضوًا ومقررًا'], [t.girls ? 'الموجهة الطلابية' : 'الموجه الطلابي', 'عضوًا'], ['مشرفو المجالات', 'أعضاء'], [t.girls ? 'ممثلة الطالبات' : 'ممثل الطلاب', 'عضوًا']];
  el.innerHTML = html`
  <div class="card"><div class="card-h"><h3>${icon('council')} قرار تشكيل المجلس</h3><button class="btn" id="pdf">${icon('print')} القرار PDF</button></div>
    <label class="f" style="max-width:260px"><span>تاريخ القرار</span><input class="in" type="date" id="fd" value="${c.formedDate || ''}"></label>
    <table class="table"><tr><th>الاسم</th><th>الصفة</th><th>المهمة</th><th></th></tr>
    ${(c.members || []).map((m, i) => html`<tr><td><input class="in" data-m="${i}" data-k="name" value="${m.name}"></td><td><input class="in" data-m="${i}" data-k="role" value="${m.role}"></td><td><input class="in" data-m="${i}" data-k="duty" value="${m.duty || ''}"></td><td><button class="icon-btn" data-rmm="${i}">${icon('trash')}</button></td></tr>`)}</table>
    <div class="row" style="margin-top:10px"><button class="btn sm" id="addM">${icon('plus')} عضو</button>${!(c.members || []).length ? html`<button class="btn sm primary" id="defM">تعبئة التشكيل المقترح</button>` : ''}</div>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">مهام المجلس في القرار</summary><ul>${COUNCIL_TASKS.map(x => html`<li>${G(x)}</li>`)}</ul></details>
  </div>
  <div class="card"><div class="card-h"><h3>محاضر الاجتماعات الشهرية</h3><button class="btn primary" id="addMt">${icon('plus')} اجتماع</button></div>
    ${meetings.length ? meetings.map((m, i) => { const recs = m.recommendations || []; return html`<div class="list-item" data-mt="${m.id}"><div class="grow"><div class="t">الاجتماع ${num(i + 1)}</div><div class="meta">${hFull(m.date)} · ${num(recs.length)} توصيات · ${num(recs.filter(r => r.done).length)} نُفّذت</div></div>
      <button class="btn sm" data-mpdf="${m.id}">${icon('print')} المحضر</button></div>`; }) : empty('سجّل اجتماعات المجلس، وتُتابع توصيات الاجتماع السابق تلقائيًا في كل محضر')}
  </div>`;
  const $ = s => el.querySelector(s);
  $('#pdf').onclick = () => PR.printDocs(PR.councilDecision(ctx()), 'قرار تشكيل المجلس');
  $('#fd').onchange = e => mutate(st => { st.council.formedDate = e.target.value; }, { render: false });
  el.querySelectorAll('[data-m]').forEach(i => i.onchange = () => mutate(st => { st.council.members[+i.dataset.m][i.dataset.k] = i.value; }, { render: false }));
  el.querySelectorAll('[data-rmm]').forEach(b => b.onclick = () => mutate(st => { st.council.members.splice(+b.dataset.rmm, 1); }));
  $('#addM').onclick = () => mutate(st => { (st.council.members ||= []).push({ name: '', role: 'عضوًا', duty: '' }); });
  $('#defM')?.addEventListener('click', () => mutate(st => { st.council.members = DEFAULT_MEMBERS.map(([name, role]) => ({ name, role, duty: '' })); st.council.formedDate ||= todayIso(); }));
  $('#addMt').onclick = () => meetingForm({ id: uid('m'), date: todayIso(), place: 'قاعة الاجتماعات', agenda: 'متابعة تنفيذ خطة النشاط للشهر\nمناقشة المؤشرات وميول الطلاب\nاعتماد برامج الشهر القادم', notes: '', recommendations: [], attendees: [] }, true);
  el.querySelectorAll('[data-mt]').forEach(x => x.onclick = e => { if (e.target.closest('[data-mpdf]')) return; meetingForm(c.meetings.find(m => m.id === x.dataset.mt), false); });
  el.querySelectorAll('[data-mpdf]').forEach(b => b.onclick = () => { const i = meetings.findIndex(m => m.id === b.dataset.mpdf); PR.printDocs(PR.meetingMinutes(ctx(), meetings[i], i + 1), 'محضر اجتماع'); });
}
function meetingForm(m, isNew) {
  const c = S.state.council;
  const prev = (c.meetings || []).filter(x => x.date < m.date && x.id !== m.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const md = modal(isNew ? 'اجتماع جديد' : 'محضر الاجتماع', html`<form id="mf">
    <div class="grid g2"><label class="f"><span>التاريخ</span><input class="in" type="date" name="date" value="${m.date}"></label><label class="f"><span>المكان</span><input class="in" name="place" value="${m.place}"></label></div>
    ${prev?.recommendations?.length ? html`<div class="f"><span style="font-size:13px;font-weight:600">متابعة توصيات الاجتماع السابق (${hShort(prev.date)})</span>${prev.recommendations.map((r, i) => html`<label class="opt" style="padding:7px 10px;font-weight:500"><input type="checkbox" data-prev="${i}" ${r.done ? 'checked' : ''}> ${r.text}</label>`)}</div>` : ''}
    <label class="f"><span>جدول الأعمال (بند في كل سطر)</span><textarea class="in" name="agenda">${m.agenda}</textarea></label>
    <label class="f"><span>المناقشات</span><textarea class="in" name="notes">${m.notes}</textarea></label>
    <label class="f"><span>التوصيات (توصية في كل سطر)</span><textarea class="in" name="recs">${(m.recommendations || []).map(r => r.text).join('\n')}</textarea></label>
    <label class="f"><span>الحضور (اتركه فارغًا لاعتماد أعضاء المجلس)</span><textarea class="in" name="att">${(m.attendees || []).join('\n')}</textarea></label>
    <div class="row">${!isNew ? html`<button type="button" class="btn danger" id="del">${icon('trash')}</button>` : ''}<span class="grow"></span><button class="btn primary">حفظ</button></div></form>`, { wide: true });
  const f = md.querySelector('#mf');
  f.onsubmit = e => {
    e.preventDefault();
    const d = formData(f), lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
    const old = m.recommendations || [];
    const upd = { date: d.date, place: d.place, agenda: d.agenda, notes: d.notes, attendees: lines(d.att), recommendations: lines(d.recs).map(text => ({ text, done: old.find(o => o.text === text)?.done || false })) };
    mutate(st => {
      if (isNew) st.council.meetings.push({ ...m, ...upd }); else Object.assign(st.council.meetings.find(x => x.id === m.id), upd);
      if (prev) md.querySelectorAll('[data-prev]').forEach(cb => { st.council.meetings.find(x => x.id === prev.id).recommendations[+cb.dataset.prev].done = cb.checked; });
    });
    md.close();
  };
  md.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('حذف الاجتماع؟', 'حذف', true)) { mutate(st => { st.council.meetings = st.council.meetings.filter(x => x.id !== m.id); }); md.close(); } });
}

/* ===================== المؤشرات ===================== */
export function kpiView(el) {
  const sm = sem(), t = T();
  const k = computeKpis(S.state, S.subs, { semester: sm });
  const months = monthly(S.state, sm);
  const tg = S.state.targets || {};
  el.innerHTML = html`
  <div class="row between" style="margin-bottom:12px"><span class="muted">تُحسب تلقائيًا من خطتك وتوثيقك ومشاركات ${G('الطلاب')}</span><button class="btn" id="pdf">${icon('print')} المؤشرات PDF</button></div>
  <div class="card">${kpiRings(k, t)}
    ${!+S.state.settings.studentsCount ? html`<div class="alert" style="margin-top:12px">${icon('alert')}<div class="grow">لحساب مؤشر المشاركة أدخل عدد ${G('الطلاب')} في <a href="#/settings">الإعدادات</a>.</div></div>` : ''}
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">كيف تُحسب المؤشرات؟</summary><ul style="font-size:14px">
      <li>تنفيذ البرامج: المنفذ ÷ ما حلّ موعده.</li><li>تغطية المجالات: المجالات التي نُفّذ فيها برنامج واحد على الأقل ÷ ٦.</li>
      <li>مشاركة ${G('الطلاب')}: عدد الأسماء الفريدة في كشوف الحضور (أو أكبر عدد مستفيدين) ÷ عدد ${G('الطلاب')}.</li><li>الرضا: متوسط تقييمات رمز QR.</li>
      <li>رعاية ${G('الموهوبين')}: من تجاوز مرحلة «مكتشف» ÷ كل ${G('الموهوبين')}.</li><li>اكتمال التوثيق: المنفذ الذي له تقرير وصور وعدد مستفيدين ÷ المنفذ.</li></ul></details></div>
  <div class="card"><div class="card-h"><h3>المتابعة الشهرية</h3></div><div class="scroll-x"><table class="table"><tr><th>الشهر</th><th>المخطط</th><th>المنفذ</th><th>النسبة</th><th>الموثق</th><th>المستفيدون</th></tr>
    ${months.map(m => html`<tr><td><b>${m.name}</b></td><td>${num(m.planned)}</td><td>${num(m.done)}</td><td><div class="bar" style="min-width:80px"><i style="width:${m.planned ? m.done / m.planned * 100 : 0}%"></i></div></td><td>${num(m.documented)}</td><td>${num(m.beneficiaries)}</td></tr>`)}</table></div></div>
  <div class="card"><div class="card-h"><h3>مستهدفات الأداء المدرسي المرتبطة بالنشاط</h3></div>
    ${SCHOOL_TARGETS.map((x, i) => html`<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><span class="chip">${num(i + 1)}</span><span class="grow" style="min-width:180px">${G(x)}</span>
      <input class="in" style="width:120px" data-tv="${i}" placeholder="القيمة" value="${tg[i]?.value || ''}"><input class="in" style="width:200px" data-tn="${i}" placeholder="ملاحظة" value="${tg[i]?.note || ''}"></div>`)}</div>`;
  el.querySelector('#pdf').onclick = () => PR.printDocs(PR.kpiReport(ctx(), sm), 'المؤشرات');
  el.querySelectorAll('[data-tv],[data-tn]').forEach(i => i.onchange = () => mutate(st => {
    const k = i.dataset.tv ?? i.dataset.tn; st.targets ||= {}; st.targets[k] ||= {};
    st.targets[k][i.dataset.tv != null ? 'value' : 'note'] = i.value;
  }, { render: false }));
}
