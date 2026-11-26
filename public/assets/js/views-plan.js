// شاشات الخطة والبرنامج والمكتبة
import { S, mutate, uploadPhoto, deletePhoto, deleteSub, refreshSubs, qrUrl } from './store.js';
import { html, raw, icon, modal, toast, confirmBox, formData, compressImage, qrSvg, copyText, waLink } from './ui.js';
import { DOMAINS, DOMAIN, STAGES, STAGE, LEVELS, PLACES, TIMES } from './data/domains.js';
import { CARDS, sessionsText } from './data/cards.js';
import { OCCASIONS } from './data/occasions.js';
import { ACTIVITIES } from './data/activities.js';
import { BANK } from './data/bank.js';
import { hFull, hShort, num, pct, todayIso } from './hijri.js';
import {
  weeksOf, weekOf, newProgram, cardOf, autoReport, attendanceOf, ratingOf, programSubs, RATING_ITEMS,
  copyToSemester2, semester2Occasions, stageNames, holidayOf, isDocumented,
} from './plan.js';
import * as PR from './print.js';
import { supervisorOf } from './print.js';
import { T, G, ctx, go, sem, setSem, domainChip, statusChip, programItem, KIND_NAME, empty } from './common.js';

const planFilter = { domain: '', status: '', q: '' };
export const setPlanFilter = st => { planFilter.status = st; planFilter.domain = ''; planFilter.q = ''; };

/* ===================== الخطة ===================== */
export function planView(el) {
  const s = S.state.settings, sm = sem();
  const all = S.state.programs.filter(p => p.semester === sm);
  const today = todayIso();
  const f = planFilter;
  const list = all.filter(p => (!f.domain || p.domain === f.domain)
    && (!f.status || (f.status === 'done' ? p.status === 'done' : f.status === 'overdue' ? p.status !== 'done' && p.date < today : f.status === 'undoc' ? p.status === 'done' && !isDocumented(p) : p.status !== 'done'))
    && (!f.q || p.title.includes(f.q)));
  const weeks = weeksOf(s.calendar, sm);
  const curW = weekOf(s.calendar, sm, today);
  el.innerHTML = html`
  <div class="row between" style="margin-bottom:12px">
    <div class="tabs" style="margin:0">${[1, 2].map(n => html`<a href="javascript:" data-sem="${n}" class="${sm === n ? 'on' : ''}">الفصل ${n === 1 ? 'الأول' : 'الثاني'}</a>`)}</div>
    <div class="row"><button class="btn" id="pdfPlan">${icon('print')} PDF</button><button class="btn primary" id="addP">${icon('plus')} برنامج</button></div>
  </div>
  ${!all.length && sm === 2 ? html`<div class="card" style="text-align:center"><h3>الفصل الثاني فارغ</h3><p class="muted">انسخ برامج الفصل الأول بأسابيعها المقابلة مع مناسبات الفصل الثاني، ثم عدّل ما تشاء.</p><button class="btn primary" id="copy2">${icon('copy')} انسخ برامج الفصل الأول</button></div>` : ''}
  ${all.length ? html`
  <div class="card" style="padding:12px">
    <div class="row"><input class="in grow" id="q" placeholder="ابحث في الخطة…" value="${f.q}" style="min-width:160px">
    <select class="in" id="st" style="width:auto"><option value="">كل الحالات</option>${[['planned', 'لم ينفذ'], ['done', 'نُفّذ'], ['overdue', 'فات موعده'], ['undoc', 'ينقصه توثيق']].map(([v, n]) => html`<option value="${v}" ${f.status === v ? 'selected' : ''}>${n}</option>`)}</select></div>
    <div class="chips" style="margin-top:10px"><a href="javascript:" class="chip ${f.domain ? 'gray' : ''}" data-dom="">الكل ${num(all.length)}</a>
    ${DOMAINS.map(d => html`<a href="javascript:" class="chip" data-dom="${d.id}" style="${f.domain === d.id ? `background:${d.color};color:#fff` : `background:${d.soft};color:${d.color}`}">${d.name} ${num(all.filter(p => p.domain === d.id).length)}</a>`)}</div>
  </div>
  ${weeks.map(w => {
    const ps = list.filter(p => weekOf(s.calendar, sm, p.date) === w.n).sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
    if (!ps.length && (f.domain || f.status || f.q)) return '';
    return html`<div class="week-h ${w.n === curW ? 'now' : ''}" id="w${w.n}"><div class="week-badge">الأسبوع<b>${num(w.n)}</b></div><div class="grow"><b>${w.name}</b>${w.n === curW ? html` <span class="chip">الأسبوع الحالي</span>` : ''}<br><small>${w.range}${w.exam ? ' · أسبوع اختبارات' : ''}</small></div></div>
    ${ps.length ? ps.map(programItem) : html`<div class="muted" style="font-size:13px;padding:4px 14px">${w.exam ? 'لا برامج في أسابيع الاختبارات' : 'لا برامج'}</div>`}`;
  })}` : ''}
  <div class="alert info" style="margin-top:18px">${icon('alert')}<div class="grow">التواريخ هجرية بتقويم أم القرى. ${s.calendarName || ''}. عدّل أي برنامج أو موعد بالضغط عليه.</div></div>`;

  el.querySelectorAll('[data-sem]').forEach(a => a.onclick = () => { setSem(+a.dataset.sem); planView(el); });
  el.querySelectorAll('[data-dom]').forEach(a => a.onclick = () => { f.domain = a.dataset.dom; planView(el); });
  el.querySelector('#st')?.addEventListener('change', e => { f.status = e.target.value; planView(el); });
  el.querySelector('#q')?.addEventListener('change', e => { f.q = e.target.value.trim(); planView(el); });
  el.querySelector('#addP').onclick = () => programForm(newProgram({ semester: sm, stages: [...s.stages], date: today > weeks[0].start && today < weeks.at(-1).end ? today : weeks[1].start, target: 'جميع الطلاب' }), true);
  el.querySelector('#pdfPlan').onclick = () => PR.printDocs(PR.planFull(ctx(), sm), 'خطة النشاط');
  el.querySelector('#copy2')?.addEventListener('click', () => {
    mutate(st => { st.programs.push(...copyToSemester2(st.programs, s.calendar), ...semester2Occasions(s.stages, s.calendar)); });
    toast('نُسخت البرامج للفصل الثاني');
  });
  if (curW && !f.domain && !f.status && !f.q && !planView.scrolled) { planView.scrolled = true; setTimeout(() => el.querySelector(`#w${curW}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 100); }
}

/* ===================== نموذج البرنامج ===================== */
export function programForm(p, isNew = false) {
  const s = S.state.settings;
  const teachers = S.state.teachers || [];
  const m = modal(isNew ? 'برنامج جديد' : 'تعديل البرنامج', html`<form id="pf">
    <label class="f"><span>اسم البرنامج</span><input class="in" name="title" required value="${p.title}"></label>
    <div class="grid g2">
      <label class="f"><span>المجال</span><select class="in" name="domain">${DOMAINS.map(d => html`<option value="${d.id}" ${p.domain === d.id ? 'selected' : ''}>${d.name}</option>`)}</select></label>
      <label class="f"><span>النوع</span><select class="in" name="kind">${Object.entries(KIND_NAME).map(([k, n]) => html`<option value="${k}" ${p.kind === k ? 'selected' : ''}>${n}</option>`)}</select></label>
      <label class="f"><span>التاريخ</span><input class="in" type="date" name="date" value="${p.date}" required><small id="hj">${hFull(p.date)}</small></label>
      <label class="f"><span>الوقت</span><input class="in" name="time" list="times" value="${p.time}"></label>
      <label class="f"><span>المكان</span><input class="in" name="place" list="places" value="${p.place}"></label>
      <label class="f"><span>المستوى</span><select class="in" name="level">${LEVELS.map(l => html`<option ${p.level === l ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label class="f"><span>الفئة المستهدفة</span><input class="in" name="target" value="${G(p.target)}"></label>
      <label class="f"><span>${G('المشرف')} <small>(اتركه فارغًا ليُسند ${G('لمشرف')} المجال)</small></span><input class="in" name="supervisor" list="tlist" value="${p.supervisor}" placeholder="${S.state.supervisors?.[p.domain] || ''}"></label>
    </div>
    ${s.stages.length > 1 ? html`<div class="f"><span style="font-size:13px;font-weight:600">المراحل</span><div class="chips">${s.stages.map(st => html`<label class="opt" style="margin:0;padding:6px 12px"><input type="checkbox" name="stages" value="${st}" ${p.stages.includes(st) ? 'checked' : ''}> ${STAGE[st].short}</label>`)}</div></div>` : ''}
    <datalist id="times">${TIMES.map(t => html`<option value="${t}">`)}</datalist>
    <datalist id="places">${PLACES.map(t => html`<option value="${t}">`)}</datalist>
    <datalist id="tlist">${teachers.map(t => html`<option value="${t.name}">`)}</datalist>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button type="button" class="btn" data-close>إلغاء</button><button class="btn primary">${icon('check')} حفظ</button></div>
  </form>`);
  const form = m.querySelector('#pf');
  form.date.oninput = () => { const v = form.date.value; const hol = holidayOf(s.calendar, p.semester, v); m.querySelector('#hj').textContent = v ? hFull(v) + (hol ? ` — ⚠️ ${hol.name}` : '') : ''; };
  form.onsubmit = e => {
    e.preventDefault();
    const d = formData(form);
    const upd = { title: d.title.trim(), domain: d.domain, kind: d.kind, date: d.date, time: d.time, place: d.place, level: d.level, target: d.target, supervisor: d.supervisor.trim() };
    if (s.stages.length > 1) upd.stages = d.stages.length ? d.stages : [...s.stages];
    const semOf = weekOf(s.calendar, 1, d.date) ? 1 : weekOf(s.calendar, 2, d.date) ? 2 : p.semester;
    upd.semester = semOf;
    mutate(st => {
      if (isNew) st.programs.push({ ...p, ...upd });
      else Object.assign(st.programs.find(x => x.id === p.id), upd);
    });
    m.close();
    toast(isNew ? 'أُضيف البرنامج للخطة' : 'حُفظ التعديل');
    if (isNew) go('#/p/' + p.id);
  };
}

/* ===================== تفاصيل البرنامج ===================== */
export function programView(el, id) {
  const p = S.state.programs.find(x => x.id === id);
  if (!p) { el.innerHTML = html`${empty('البرنامج غير موجود')}`; return; }
  const t = T(), s = S.state.settings;
  const d = DOMAIN[p.domain];
  const card = cardOf(p);
  const att = attendanceOf(p, S.subs);
  const qrSubs = programSubs(S.subs, p.id);
  const rating = ratingOf(p.id, S.subs);
  const sup = supervisorOf(S.state, p);
  const r = p.report;
  const stage = s.stages[0];
  el.innerHTML = html`
  <a href="#/plan" class="muted" style="display:inline-flex;gap:4px;align-items:center;margin-bottom:10px">${icon('back')} الخطة</a>
  <div class="card" style="border-top:4px solid ${d.color}">
    <div class="chips">${domainChip(p.domain)}<span class="chip gray">${KIND_NAME[p.kind]}</span><span class="chip gray">${p.level}</span>${s.stages.length > 1 ? html`<span class="chip gray">${stageNames(p.stages)}</span>` : ''}${statusChip(p)}</div>
    <h1 style="margin-top:10px">${p.title}</h1>
    <div class="muted">${icon('calendar')} ${hFull(p.date)} · ${p.time} · ${p.place}</div>
    <div class="muted">${icon('users')} ${G('المشرف')}: ${sup || html`<a href="#/team">لم يُحدد — حدّده</a>`} · الفئة: ${G(p.target)}</div>
    ${p.status === 'done' ? html`<div class="alert ok" style="margin-top:12px">${icon('check')}<div class="grow"><b>نُفّذ</b> ${hFull(p.doneDate || p.date)} · عدد المستفيدين ${num(p.beneficiaries || 0)}</div><button class="btn sm" id="editDone">تعديل</button></div>` : ''}
    <div class="row" style="margin-top:14px">
      ${p.status !== 'done' ? html`<button class="btn ok" id="done">${icon('check')} نُفّذ</button>` : html`<button class="btn primary" id="pdf">${icon('file')} تقرير التنفيذ PDF</button>`}
      <button class="btn" id="qr">${icon('qr')} رمز QR</button>
      <button class="btn" id="edit">${icon('edit')} تعديل</button>
      ${sup ? html`<button class="btn" id="wa">${icon('chat')} تكليف</button>` : ''}
      <button class="btn danger ghost" id="del">${icon('trash')}</button>
    </div>
  </div>

  ${p.status === 'done' ? html`
  <div class="card"><div class="card-h"><h3>${icon('camera')} صور الشواهد</h3><small>${num((p.photos || []).length)} من ${num(8)}</small></div>
    <div class="photos">${(p.photos || []).map(ph => html`<div class="ph"><img loading="lazy" src="${ctx().photo(ph)}" alt=""><button data-delph="${ph}" title="حذف">${icon('x')}</button></div>`)}
    ${(p.photos || []).length < 8 ? html`<label class="add">${icon('plus')}<span>إضافة صور</span><input type="file" accept="image/*" multiple hidden id="phIn"></label>` : ''}</div>
  </div>
  <div class="card"><div class="card-h"><h3>${icon('sparkle')} تقرير التنفيذ</h3><span class="chip gold">يُكتب تلقائيًا</span><button class="btn sm" id="regen">إعادة الكتابة</button></div>
    ${r ? html`<form id="rf">
      <label class="f"><span>وصف التنفيذ</span><textarea class="in" name="summary">${r.summary}</textarea></label>
      <label class="f"><span>آلية التنفيذ</span><input class="in" name="mechanism" value="${r.mechanism}"></label>
      <div class="grid g2">
      <label class="f"><span>الأهداف <small>(سطر لكل هدف)</small></span><textarea class="in" name="goals">${(r.goals || []).join('\n')}</textarea></label>
      <label class="f"><span>الإجراءات</span><textarea class="in" name="procedures">${(r.procedures || []).join('\n')}</textarea></label>
      <label class="f"><span>النتائج</span><textarea class="in" name="results">${(r.results || []).join('\n')}</textarea></label>
      <label class="f"><span>التوصيات</span><textarea class="in" name="recommendations">${(r.recommendations || []).join('\n')}</textarea></label></div>
      <small class="muted">يُحفظ تلقائيًا عند التعديل</small></form>` : ''}
  </div>` : ''}

  <div class="card"><div class="card-h"><h3>${icon('users')} كشف الحضور</h3><span class="chip">${num(att.length)}</span><button class="btn sm" id="refresh">تحديث</button>${att.length ? html`<button class="btn sm" id="attPdf">${icon('print')} الكشف PDF</button>` : ''}</div>
    <label class="f"><span>أدخل الأسماء أو الصقها (اسم في كل سطر)</span><textarea class="in" id="attIn" placeholder="الصق كشف الأسماء هنا">${(p.attendance || []).join('\n')}</textarea></label>
    ${qrSubs.length ? html`<b style="font-size:14px">سجّلوا عبر رمز QR (${num(qrSubs.length)})</b>
      <div class="chips" style="margin-top:6px">${qrSubs.map(x => html`<span class="chip gray">${x.data.name}${x.data.cls ? ' · ' + x.data.cls : ''} <a href="javascript:" data-delsub="${x.id}" title="حذف">${icon('x')}</a></span>`)}</div>` : html`<small class="muted">شارك رمز QR ليسجل ${G('الطلاب')} حضورهم بأسمائهم من جوالاتهم.</small>`}
    ${rating != null ? html`<div style="margin-top:14px"><b>رضا ${G('الطلاب')}: ${pct(rating)}</b><div class="bar" style="margin-top:4px"><i style="width:${rating}%;background:var(--ok)"></i></div>
      <div class="grid g3" style="margin-top:8px">${RATING_ITEMS.map((it, i) => { const v = qrSubs.map(x => x.data.r?.[i]).filter(Boolean); const avg = v.length ? (v.reduce((a, b) => a + b, 0) / v.length - 1) / 2 * 100 : 0; return html`<div class="stat"><b style="font-size:1.1rem">${pct(avg)}</b><span>${it}</span></div>`; })}</div></div>` : ''}
  </div>

  ${card ? cardBlock(p, card, stage) : ''}`;

  const $ = s => el.querySelector(s);
  $('#edit').onclick = () => programForm(p);
  $('#del').onclick = async () => { if (await confirmBox(`حذف «${p.title}» من الخطة؟`, 'حذف', true)) { (p.photos || []).forEach(deletePhoto); mutate(st => { st.programs = st.programs.filter(x => x.id !== p.id); }); go('#/plan'); } };
  $('#done')?.addEventListener('click', () => doneForm(p));
  $('#editDone')?.addEventListener('click', () => doneForm(p));
  $('#pdf')?.addEventListener('click', () => PR.printDocs(PR.programReport(ctx(), p), `تقرير ${p.title}`));
  $('#attPdf')?.addEventListener('click', () => PR.printDocs(PR.attendanceSheet(ctx(), p), `حضور ${p.title}`));
  $('#qr').onclick = () => qrModal(p);
  $('#wa')?.addEventListener('click', () => {
    const tch = (S.state.teachers || []).find(x => x.name === sup);
    const msg = `${t.girls ? 'الأستاذة' : 'الأستاذ'} ${sup} ${t.girls ? 'المحترمة' : 'المحترم'}\nالسلام عليكم ورحمة الله وبركاته\nنأمل التكرم بالإشراف على تنفيذ برنامج «${p.title}» (${d.name}) يوم ${hFull(p.date)} — ${p.time} في ${p.place}.\nشاكرين تعاونكم.\n${t.leader}: ${s.leader || ''}`;
    window.open(waLink(msg, tch?.phone), '_blank');
  });
  $('#refresh').onclick = async () => { const n = await refreshSubs().catch(() => 0); toast(n ? `وصلت ${num(n)} مشاركة جديدة` : 'لا جديد'); programView(el, id); };
  $('#attIn').onchange = e => mutate(st => { st.programs.find(x => x.id === id).attendance = e.target.value.split('\n').map(x => x.trim()).filter(Boolean); });
  el.querySelectorAll('[data-delsub]').forEach(a => a.onclick = async () => { if (await confirmBox('حذف هذا التسجيل؟', 'حذف', true)) { await deleteSub(+a.dataset.delsub); programView(el, id); } });
  el.querySelectorAll('[data-delph]').forEach(b => b.onclick = async () => {
    if (!await confirmBox('حذف الصورة؟', 'حذف', true)) return;
    deletePhoto(b.dataset.delph);
    mutate(st => { const x = st.programs.find(x => x.id === id); x.photos = x.photos.filter(i => i !== b.dataset.delph); });
  });
  $('#phIn')?.addEventListener('change', async e => {
    const files = [...e.target.files].slice(0, 8 - (p.photos || []).length);
    toast('جارٍ رفع الصور…', 20000);
    let ok = 0;
    for (const f of files) {
      try {
        const blob = await compressImage(f);
        const pid = await uploadPhoto(blob, id);
        mutate(st => { const x = st.programs.find(x => x.id === id); (x.photos ||= []).push(pid); }, { render: false });
        ok++;
      } catch (err) { toast(err.message || 'تعذر رفع صورة'); }
    }
    toast(`رُفعت ${num(ok)} صورة`);
    programView(el, id);
  });
  $('#regen')?.addEventListener('click', async () => {
    if (r && !await confirmBox('ستُستبدل نصوص التقرير الحالية بنص جديد من البطاقة التنفيذية. متابعة؟', 'إعادة الكتابة')) return;
    mutate(st => { const x = st.programs.find(x => x.id === id); x.report = autoReport(x, { terms: T(), rating: ratingOf(id, S.subs) }); });
  });
  const rf = $('#rf');
  if (rf) rf.onchange = () => {
    const v = formData(rf), lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
    mutate(st => { st.programs.find(x => x.id === id).report = { summary: v.summary, mechanism: v.mechanism, goals: lines(v.goals), procedures: lines(v.procedures), results: lines(v.results), recommendations: lines(v.recommendations) }; }, { render: false });
  };
  el.querySelectorAll('[data-chk]').forEach(c => c.onchange = () => mutate(st => {
    const x = st.programs.find(x => x.id === id); const set = new Set(x.checklist || []);
    c.checked ? set.add(+c.dataset.chk) : set.delete(+c.dataset.chk); x.checklist = [...set];
  }, { render: false }));
  $('#cardPdf')?.addEventListener('click', () => PR.printDocs(PR.cardReport(ctx(), card, stage), card.title));
}

function cardBlock(p, card, stage) {
  const list = arr => html`<ul style="margin:4px 0;padding-inline-start:20px">${arr.map(x => html`<li>${G(x)}</li>`)}</ul>`;
  if (p.kind === 'occasion') return html`<div class="card"><div class="card-h"><h3>${icon('book')} بطاقة اليوم والمناسبة</h3></div>
    <div class="grid g2"><div><b>الأهداف</b>${list(card.goals)}</div><div><b>الحصص المقترحة</b>${list(card.sessions)}</div><div><b>الأنشطة المقترحة</b>${list(card.activities)}</div>
    <div><b>قائمة التحقق ${G('لرائد النشاط')}</b>${card.checklist.map((c, i) => html`<label class="opt" style="padding:7px 10px;margin:4px 0;font-weight:500"><input type="checkbox" data-chk="${i}" ${(p.checklist || []).includes(i) ? 'checked' : ''}> ${G(c)}</label>`)}</div></div></div>`;
  if (p.kind === 'activity') return html`<div class="card"><div class="card-h"><h3>${icon('book')} عن النشاط</h3></div><p>${G(card.desc)}</p></div>`;
  return html`<div class="card"><div class="card-h"><h3>${icon('book')} البطاقة التنفيذية</h3><button class="btn sm" id="cardPdf">${icon('print')} PDF</button></div>
    <div class="grid g2"><div><b>الأهداف</b>${list(card.goals)}</div><div><b>إجراءات التنفيذ</b>${list(card.procedures)}</div>
    <div><b>المخرجات</b>${list(card.outputs)}</div><div><b>الأدوات</b><p style="margin:4px 0">${card.tools}</p><b>مؤشر النجاح</b><p style="margin:4px 0">${G(card.indicator)}</p>
    <b>الحصص المقترحة</b><p style="margin:4px 0">${S.state.settings.stages.map(st => `${STAGE[st].short}: ${sessionsText(card, st)}`).join(' · ')}</p></div></div></div>`;
}

function doneForm(p) {
  const today = todayIso();
  const m = modal('تسجيل التنفيذ', html`<form id="df">
    <label class="f"><span>تاريخ التنفيذ</span><input class="in" type="date" name="doneDate" value="${p.doneDate || (p.date <= today ? p.date : today)}" required></label>
    <label class="f"><span>عدد المستفيدين</span><input class="in" type="number" min="1" name="ben" value="${p.beneficiaries || attendanceOf(p, S.subs).length || ''}" required inputmode="numeric"></label>
    <div class="alert info">${icon('sparkle')}<div class="grow">سيُكتب تقرير التنفيذ تلقائيًا من البطاقة التنفيذية، وتستطيع تعديله وإضافة صور الشواهد.</div></div>
    <div class="row" style="justify-content:flex-end;margin-top:14px">${p.status === 'done' ? html`<button type="button" class="btn danger" id="undo">إلغاء التنفيذ</button>` : ''}<span class="grow"></span><button class="btn ok">${icon('check')} حفظ</button></div></form>`);
  const f = m.querySelector('#df');
  f.onsubmit = e => {
    e.preventDefault();
    mutate(st => {
      const x = st.programs.find(x => x.id === p.id);
      const first = x.status !== 'done';
      x.status = 'done'; x.doneDate = f.doneDate.value; x.beneficiaries = +f.ben.value;
      if (first || !x.report) x.report = autoReport(x, { terms: T(), rating: ratingOf(x.id, S.subs) });
    });
    m.close(); toast('أحسنت! سُجّل التنفيذ وكُتب التقرير');
  };
  m.querySelector('#undo')?.addEventListener('click', () => { mutate(st => { const x = st.programs.find(x => x.id === p.id); x.status = 'planned'; }); m.close(); });
}

export function qrModal(p) {
  const url = qrUrl(p.id);
  const m = modal('رمز QR للبرنامج', html`<div style="text-align:center">
    <p class="muted">يمسحه ${G('الطلاب')} بكاميرا الجوال فيسجلون حضورهم بأسمائهم ويقيّمون النشاط في ٣ عبارات${T().early ? ' بالوجوه' : ''}.</p>
    <div class="qr-box">${qrSvg(url)}</div>
    <div class="row" style="justify-content:center;margin-top:12px">
      <button class="btn" id="cp">${icon('copy')} نسخ الرابط</button><a class="btn wa" target="_blank" href="${waLink(`سجّل حضورك وقيّم برنامج «${p.title}»:\n${url}`)}">${icon('chat')} واتساب</a>
      <button class="btn dark" id="poster">${icon('print')} ملصق QR للطباعة</button></div>
    <label class="opt" style="margin-top:14px;justify-content:center"><input type="checkbox" id="open" ${p.qrOpen !== false ? 'checked' : ''}> التسجيل مفتوح</label></div>`);
  m.querySelector('#cp').onclick = () => copyText(url);
  m.querySelector('#poster').onclick = () => PR.printDocs(PR.qrPoster(ctx(), p, url), `ملصق ${p.title}`);
  m.querySelector('#open').onchange = e => mutate(st => { st.programs.find(x => x.id === p.id).qrOpen = e.target.checked; }, { render: false });
}

/* ===================== المكتبة ===================== */
const libState = { tab: 'cards', domain: '', stage: null };
export function libraryView(el) {
  const s = S.state.settings;
  const L = libState;
  L.stage ||= s.stages[0];
  const used = new Set(S.state.programs.map(p => p.ref).filter(Boolean));
  const tabs = [['cards', `البطاقات التنفيذية (${num(CARDS.length)})`], ['days', `الأيام والمناسبات (${num(OCCASIONS.length)})`], ['bank', `بنك البرامج (${num(BANK.length)})`], ['acts', 'الأنشطة اللاصفية']];
  let items = [];
  if (L.tab === 'cards') items = CARDS.filter(c => (!L.domain || c.domain === L.domain) && c.stages.includes(L.stage));
  if (L.tab === 'days') items = OCCASIONS.filter(o => o.stages.includes(L.stage));
  if (L.tab === 'bank') items = BANK.filter(b => b.stage === L.stage && (!L.domain || b.domain === L.domain));
  if (L.tab === 'acts') items = ACTIVITIES.filter(a => a.stages.includes(L.stage) && (!L.domain || a.domain === L.domain));
  el.innerHTML = html`
  <div class="tabs">${tabs.map(([k, n]) => html`<a href="javascript:" data-tab="${k}" class="${L.tab === k ? 'on' : ''}">${n}</a>`)}</div>
  <div class="row" style="margin-bottom:12px">
    <select class="in" id="stg" style="width:auto">${STAGES.map(st => html`<option value="${st.id}" ${L.stage === st.id ? 'selected' : ''}>${st.name}</option>`)}</select>
    ${L.tab !== 'days' ? html`<select class="in" id="dm" style="width:auto"><option value="">كل المجالات</option>${DOMAINS.filter(d => L.tab !== 'cards' || d.id !== 'day').map(d => html`<option value="${d.id}" ${L.domain === d.id ? 'selected' : ''}>${d.name}</option>`)}</select>` : ''}
    <small class="muted grow">${num(items.length)} عنصرًا</small></div>
  <div class="grid g3">${items.map(it => html`<div class="card" style="border-top:3px solid ${DOMAIN[it.domain].color};display:flex;flex-direction:column">
    <div class="chips">${domainChip(it.domain)}${it.level ? html`<span class="chip gray">${it.level}</span>` : ''}${used.has(it.id) ? html`<span class="chip ok">في خطتك</span>` : ''}</div>
    <h3 style="margin:8px 0 4px">${it.title}</h3>
    <small class="muted grow">${G(it.goals ? it.goals[0] : it.desc)}</small>
    <div class="row" style="margin-top:10px">${L.tab === 'cards' || L.tab === 'days' ? html`<button class="btn sm" data-view="${it.id}">التفاصيل</button>` : ''}<button class="btn sm primary" data-add="${it.id}">${icon('plus')} أضف لخطتي</button></div></div>`)}</div>`;
  el.querySelectorAll('[data-tab]').forEach(a => a.onclick = () => { L.tab = a.dataset.tab; L.domain = ''; libraryView(el); });
  el.querySelector('#stg').onchange = e => { L.stage = e.target.value; libraryView(el); };
  el.querySelector('#dm')?.addEventListener('change', e => { L.domain = e.target.value; libraryView(el); });
  const find = id => [...CARDS, ...OCCASIONS, ...BANK, ...ACTIVITIES].find(x => x.id === id);
  el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
    const it = find(b.dataset.add);
    const kind = L.tab === 'days' ? 'occasion' : L.tab === 'acts' ? 'activity' : 'program';
    const sm = sem();
    const weeks = weeksOf(s.calendar, sm);
    const today = todayIso();
    programForm(newProgram({
      semester: sm, kind, ref: L.tab === 'bank' ? null : it.id, title: it.title, domain: it.domain, level: it.level || 'مدرسي',
      stages: s.stages.includes(L.stage) ? [L.stage] : [...s.stages], date: today > weeks[0].start && today < weeks.at(-1).end ? today : weeks[1].start,
      time: kind === 'activity' ? 'الاستراحة' : kind === 'occasion' ? 'الطابور الصباحي' : 'حصة النشاط', target: 'جميع الطلاب', bankDesc: L.tab === 'bank' ? it.desc : undefined,
    }), true);
  });
  el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
    const it = find(b.dataset.view);
    const list = arr => html`<ul>${arr.map(x => html`<li>${G(x)}</li>`)}</ul>`;
    const body = it.procedures ? html`<div class="chips">${domainChip(it.domain)}<span class="chip gray">${it.level}</span></div>
      <h3 style="margin-top:12px">الأهداف</h3>${list(it.goals)}<h3>إجراءات التنفيذ</h3>${list(it.procedures)}<h3>المخرجات</h3>${list(it.outputs)}
      <h3>الأدوات</h3><p>${it.tools}</p><h3>مؤشر النجاح</h3><p>${G(it.indicator)}</p>
      <h3>الحصص المقترحة</h3><p>${STAGES.map(st => `${st.short}: ${sessionsText(it, st.id)}`).join(' · ')}</p>
      <button class="btn" id="cpdf">${icon('print')} البطاقة PDF</button>`
      : html`<h3>الأهداف</h3>${list(it.goals)}<h3>الحصص المقترحة</h3>${list(it.sessions)}<h3>الأنشطة المقترحة</h3>${list(it.activities)}<h3>قائمة التحقق</h3>${list(it.checklist)}`;
    const m = modal(it.title, body, { wide: true });
    m.querySelector('#cpdf')?.addEventListener('click', () => PR.printDocs(PR.cardReport(ctx(), it, L.stage), it.title));
  });
}
