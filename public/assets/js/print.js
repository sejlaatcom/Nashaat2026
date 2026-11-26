// قوالب تقارير PDF (طباعة A4 أفقي بترويسة الوزارة) — مشتركة بين الأداة وصفحة اطلاع المدير
import { esc, logo, qrSvg } from './ui.js';
import { DOMAINS, DOMAIN, STAGE } from './data/domains.js';
import { hFull, hShort, hRange, num, pct, todayIso, hYear } from './hijri.js';
import {
  weeksOf, weekOf, cardOf, autoReport, attendanceOf, ratingOf, computeKpis, monthly, SCHOOL_TARGETS,
  TALENT_PHASES, stageNames, gw, isDocumented, RATING_ITEMS,
} from './plan.js';
import { sessionsText } from './data/cards.js';

const e = esc;
const SEM = { 1: 'الفصل الدراسي الأول', 2: 'الفصل الدراسي الثاني' };
const KIND = { program: 'برنامج', activity: 'نشاط لاصفي', occasion: 'يوم ومناسبة' };

export function supervisorOf(state, p) {
  return p.supervisor || state.supervisors?.[p.domain] || '';
}

function header(ctx, sem = 1) {
  const s = ctx.state.settings || {};
  return `<div class="mh"><div class="r">المملكة العربية السعودية<br>وزارة التعليم<br>${e(s.region ? 'الإدارة العامة للتعليم ' + s.region : 'الإدارة العامة للتعليم')}<br>${e(s.school || '')}</div>
  <div class="c">${logo(46, false)}</div>
  <div class="l">النشاط الطلابي<br>${SEM[sem] || ''}<br>العام الدراسي ١٤٤٨هـ</div></div>`;
}
const footer = (ctx) => `<div class="mf"><span>${e(ctx.state.settings?.school || '')}</span><span>أُعد بأداة النشاط الطلابي الذكية — ${hShort(todayIso())}</span></div>`;

/** صفحة بترويسة تتكرر في كل صفحة مطبوعة */
export function doc(ctx, body, sem = 1) {
  return `<table class="doc"><thead><tr><td>${header(ctx, sem)}</td></tr></thead><tbody><tr><td>${body}</td></tr></tbody><tfoot><tr><td>${footer(ctx)}</td></tr></tfoot></table>`;
}
const sig = (ctx, extra = []) => {
  const t = ctx.t;
  const s = ctx.state.settings || {};
  const items = [...extra, [t.leader, s.leader], [t.principal, s.principal]];
  return `<div class="sig avoid">${items.map(([k, v]) => `<div>${e(k)}<span>${e(v || '')}</span><span>التوقيع: ..................</span></div>`).join('')}</div>`;
};
const g = (ctx, s) => gw(s, ctx.t);
const ul = arr => `<ul>${(arr || []).map(x => `<li>${e(x)}</li>`).join('')}</ul>`;
const statusText = p => p.status === 'done' ? 'نُفّذ' : (p.date < todayIso() ? 'فات موعده' : 'قادم');

/* ========== الخطة ========== */
export function planFull(ctx, sem = 1) {
  const s = ctx.state.settings;
  const progs = ctx.state.programs.filter(p => p.semester === sem);
  const weeks = weeksOf(s.calendar, sem);
  let rows = '';
  for (const w of weeks) {
    const ps = progs.filter(p => weekOf(s.calendar, sem, p.date) === w.n).sort((a, b) => a.date.localeCompare(b.date));
    if (!ps.length && !w.exam) continue;
    rows += `<tr class="wk"><td colspan="9">${e(w.name)} — ${e(w.range)}${w.exam ? ' (أسبوع اختبارات)' : ''}</td></tr>`;
    ps.forEach((p, i) => rows += `<tr><td>${num(i + 1)}</td><td>${e(p.title)}</td><td>${e(DOMAIN[p.domain]?.name)}</td><td>${KIND[p.kind]}</td><td>${e(p.level)}</td><td>${e(stageNames(p.stages))}</td><td>${e(hFull(p.date, { withYear: false }))}<br>${e(p.time)}</td><td>${e(p.place)}</td><td>${e(supervisorOf(ctx.state, p))}</td></tr>`);
  }
  const body = `<h1>خطة النشاط الطلابي — ${SEM[sem]} ١٤٤٨هـ</h1>
  <p style="text-align:center">${e(stageNames(s.stages))} — ${e(s.calendarName || '')} — عدد البرامج والأنشطة: ${num(progs.length)}</p>
  <table class="pt"><thead><tr><th>م</th><th>البرنامج / النشاط</th><th>المجال</th><th>النوع</th><th>المستوى</th><th>المرحلة</th><th>التاريخ والوقت</th><th>المكان</th><th>${g(ctx, 'المشرف')}</th></tr></thead><tbody>${rows}</tbody></table>${sig(ctx)}`;
  return doc(ctx, body, sem);
}

export function planBrief(ctx, sem = 1) {
  const s = ctx.state.settings;
  const progs = ctx.state.programs.filter(p => p.semester === sem);
  const rows = DOMAINS.map(d => {
    const ps = progs.filter(p => p.domain === d.id).sort((a, b) => a.date.localeCompare(b.date));
    return `<tr><td><b>${e(d.name)}</b><br><small>${num(ps.length)}</small></td><td>${ps.map(p => `${e(p.title)} <small>(${e(hShort(p.date))})</small>`).join('، ')}</td><td>${e(ctx.state.supervisors?.[d.id] || '')}</td></tr>`;
  }).join('');
  return doc(ctx, `<h1>الخطة المختصرة للنشاط الطلابي — ${SEM[sem]}</h1><p style="text-align:center">${e(stageNames(s.stages))}</p>
  <table class="pt"><thead><tr><th style="width:130px">المجال</th><th>البرامج والأنشطة وتواريخها</th><th style="width:130px">${g(ctx, 'مشرف المجال')}</th></tr></thead><tbody>${rows}</tbody></table>${sig(ctx)}`, sem);
}

/* ========== تقرير تنفيذ برنامج ========== */
export function programReport(ctx, p, { attendancePage = true } = {}) {
  const r = p.report || autoReport(p, { terms: ctx.t, rating: ratingOf(p.id, ctx.subs) });
  const att = attendanceOf(p, ctx.subs);
  const rating = ratingOf(p.id, ctx.subs);
  const photos = (p.photos || []).slice(0, 8);
  const kv = [
    ['المجال', DOMAIN[p.domain]?.name], ['المستوى', p.level], ['تاريخ التنفيذ', hFull(p.doneDate || p.date)], ['المكان', p.place],
    ['الفئة المستهدفة', g(ctx, p.target)], ['عدد المستفيدين', p.beneficiaries ? num(p.beneficiaries) : '—'],
    [g(ctx, 'المشرف'), supervisorOf(ctx.state, p)], ['المرحلة', stageNames(p.stages)],
  ];
  let body = `<h1>تقرير تنفيذ برنامج «${e(p.title)}»</h1>
  <div class="kv">${kv.map(([k, v]) => `<div><b>${e(k)}</b><span>${e(v || '')}</span></div>`).join('')}</div>
  <div class="box"><b>وصف التنفيذ: </b>${e(r.summary)}</div>
  <div class="box"><b>آلية التنفيذ: </b>${e(r.mechanism)}</div>
  <table class="pt"><thead><tr><th style="width:33%">الأهداف</th><th style="width:34%">الإجراءات</th><th>النتائج</th></tr></thead>
  <tbody><tr><td>${ul(r.goals)}</td><td>${ul(r.procedures)}</td><td>${ul(r.results)}</td></tr></tbody></table>
  <div class="box"><b>التوصيات: </b>${(r.recommendations || []).map(e).join('، ')}</div>
  ${rating != null ? `<div class="box"><b>رضا ${g(ctx, 'الطلاب')}: </b>${pct(rating)} (من ${num(attendanceSubs(ctx, p).length)} تقييمًا عبر رمز QR)</div>` : ''}
  ${photos.length ? `<div class="phs avoid">${photos.map(id => `<img src="${ctx.photo(id)}" alt="">`).join('')}</div>` : ''}
  ${sig(ctx, [[g(ctx, 'المشرف'), supervisorOf(ctx.state, p)]])}`;
  let out = doc(ctx, body, p.semester);
  if (attendancePage && att.length) out += attendanceSheet(ctx, p, att);
  return out;
}
const attendanceSubs = (ctx, p) => (ctx.subs || []).filter(s => s.kind === 'attend' && s.program === p.id && s.data.r?.length);

export function attendanceSheet(ctx, p, names = null) {
  names = names || attendanceOf(p, ctx.subs);
  const rows = names.length ? names : Array(25).fill('');
  const half = Math.ceil(rows.length / 2);
  const col = (arr, off) => arr.map((n, i) => `<tr><td style="width:40px">${num(i + 1 + off)}</td><td>${e(n)}</td></tr>`).join('');
  return doc(ctx, `<h1>كشف حضور برنامج «${e(p.title)}»</h1><p style="text-align:center">${e(hFull(p.doneDate || p.date))} — ${e(p.place)} — عدد ${g(ctx, 'الحضور')}: ${num(names.length)}</p>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><table class="pt"><thead><tr><th>م</th><th>الاسم</th></tr></thead><tbody>${col(rows.slice(0, half), 0)}</tbody></table>
  <table class="pt"><thead><tr><th>م</th><th>الاسم</th></tr></thead><tbody>${col(rows.slice(half), half)}</tbody></table></div>${sig(ctx)}`, p.semester);
}

/* ========== سجل المتابعة وحصر المنفذ ========== */
export function followup(ctx, sem = 1) {
  const progs = ctx.state.programs.filter(p => p.semester === sem).sort((a, b) => a.date.localeCompare(b.date));
  const rows = progs.map((p, i) => `<tr><td>${num(i + 1)}</td><td>${e(p.title)}</td><td>${e(DOMAIN[p.domain]?.name)}</td><td>${e(hShort(p.date))}</td><td>${statusText(p)}</td><td>${p.doneDate ? e(hShort(p.doneDate)) : ''}</td><td>${p.beneficiaries ? num(p.beneficiaries) : ''}</td><td>${p.status === 'done' ? (isDocumented(p) ? 'مكتمل' : 'ناقص') : ''}</td><td>${e(supervisorOf(ctx.state, p))}</td></tr>`).join('');
  return doc(ctx, `<h1>سجل متابعة تنفيذ برامج النشاط — ${SEM[sem]}</h1>
  <table class="pt"><thead><tr><th>م</th><th>البرنامج</th><th>المجال</th><th>الموعد</th><th>الحالة</th><th>تاريخ التنفيذ</th><th>المستفيدون</th><th>التوثيق</th><th>${g(ctx, 'المشرف')}</th></tr></thead><tbody>${rows}</tbody></table>${sig(ctx)}`, sem);
}

export function doneList(ctx, sem = 1) {
  const progs = ctx.state.programs.filter(p => p.semester === sem && p.status === 'done').sort((a, b) => (a.doneDate || a.date).localeCompare(b.doneDate || b.date));
  const total = progs.reduce((a, p) => a + (+p.beneficiaries || 0), 0);
  const rows = progs.map((p, i) => `<tr><td>${num(i + 1)}</td><td>${e(p.title)}</td><td>${e(DOMAIN[p.domain]?.name)}</td><td>${KIND[p.kind]}</td><td>${e(p.level)}</td><td>${e(hShort(p.doneDate || p.date))}</td><td>${e(p.place)}</td><td>${p.beneficiaries ? num(p.beneficiaries) : ''}</td><td>${num((p.photos || []).length)}</td></tr>`).join('');
  return doc(ctx, `<h1>حصر البرامج المنفذة — ${SEM[sem]}</h1>
  <table class="pt"><thead><tr><th>م</th><th>البرنامج</th><th>المجال</th><th>النوع</th><th>المستوى</th><th>تاريخ التنفيذ</th><th>المكان</th><th>المستفيدون</th><th>الشواهد</th></tr></thead><tbody>${rows || '<tr><td colspan="9">لا توجد برامج منفذة بعد</td></tr>'}</tbody>
  <tfoot><tr><th colspan="7">الإجمالي: ${num(progs.length)} برنامجًا</th><th>${num(total)}</th><th></th></tr></tfoot></table>${sig(ctx)}`, sem);
}

/* ========== المؤشرات ========== */
export function kpiReport(ctx, sem = 1) {
  const k = computeKpis(ctx.state, ctx.subs, { semester: sem });
  const mrows = monthly(ctx.state, sem).map(m => `<tr><td>${e(m.name)}</td><td>${num(m.planned)}</td><td>${num(m.done)}</td><td>${m.planned ? pct(m.done / m.planned * 100) : ''}</td><td>${num(m.documented)}</td><td>${num(m.beneficiaries)}</td></tr>`).join('');
  const tg = ctx.state.targets || {};
  const trows = SCHOOL_TARGETS.map((t, i) => `<tr><td>${num(i + 1)}</td><td>${e(g(ctx, t))}</td><td>${e(tg[i]?.value || '')}</td><td>${e(tg[i]?.note || '')}</td></tr>`).join('');
  return doc(ctx, `<h1>مؤشرات أداء النشاط الطلابي — ${SEM[sem]}</h1>
  <table class="pt"><thead><tr><th>المؤشر</th><th>المستهدف</th><th>المتحقق</th><th>الحالة</th></tr></thead><tbody>
  ${k.list.map(x => `<tr><td>${e(g(ctx, x.name))}</td><td>${pct(x.target)}</td><td>${pct(x.value)}</td><td>${x.ok ? 'متحقق' : 'دون المستهدف'}</td></tr>`).join('')}</tbody></table>
  <h2>المتابعة الشهرية</h2><table class="pt"><thead><tr><th>الشهر</th><th>المخطط</th><th>المنفذ</th><th>نسبة التنفيذ</th><th>الموثق</th><th>المستفيدون</th></tr></thead><tbody>${mrows}</tbody></table>
  <h2>مستهدفات الأداء المدرسي المرتبطة بالنشاط</h2><table class="pt"><thead><tr><th>م</th><th>المستهدف</th><th>القيمة المتحققة</th><th>ملاحظات</th></tr></thead><tbody>${trows}</tbody></table>${sig(ctx)}`, sem);
}

/* ========== التقرير الأسبوعي والفصلي ========== */
export function weeklyReport(ctx, sem, weekN) {
  const s = ctx.state.settings;
  const w = weeksOf(s.calendar, sem)[weekN - 1];
  const progs = ctx.state.programs.filter(p => p.semester === sem && weekOf(s.calendar, sem, p.date) === weekN);
  const done = progs.filter(p => p.status === 'done');
  const rows = progs.map((p, i) => `<tr><td>${num(i + 1)}</td><td>${e(p.title)}</td><td>${e(DOMAIN[p.domain]?.name)}</td><td>${e(hFull(p.date, { withYear: false }))}</td><td>${statusText(p)}</td><td>${p.beneficiaries ? num(p.beneficiaries) : ''}</td><td>${e(p.report?.results?.[0] || '')}</td></tr>`).join('');
  return doc(ctx, `<h1>التقرير الأسبوعي — ${e(w.name)}</h1><p style="text-align:center">${e(w.range)}</p>
  <div class="stats"><div><b>${num(progs.length)}</b>مخطط</div><div><b>${num(done.length)}</b>منفذ</div><div><b>${num(done.reduce((a, p) => a + (+p.beneficiaries || 0), 0))}</b>مستفيد</div><div><b>${num(done.filter(isDocumented).length)}</b>موثق</div><div><b>${num(progs.length - done.length)}</b>لم ينفذ</div><div><b>${num(new Set(progs.map(p => p.domain)).size)}</b>مجالات</div></div>
  <table class="pt"><thead><tr><th>م</th><th>البرنامج</th><th>المجال</th><th>اليوم</th><th>الحالة</th><th>المستفيدون</th><th>أبرز النتائج</th></tr></thead><tbody>${rows || '<tr><td colspan="7">لا برامج في هذا الأسبوع</td></tr>'}</tbody></table>${sig(ctx)}`, sem);
}

export function semesterReport(ctx, sem = 1) {
  const k = computeKpis(ctx.state, ctx.subs, { semester: sem });
  const progs = ctx.state.programs.filter(p => p.semester === sem);
  const drows = DOMAINS.map(d => {
    const ps = progs.filter(p => p.domain === d.id), dn = ps.filter(p => p.status === 'done');
    return `<tr><td>${e(d.name)}</td><td>${num(ps.length)}</td><td>${num(dn.length)}</td><td>${ps.length ? pct(dn.length / ps.length * 100) : ''}</td><td>${num(dn.reduce((a, p) => a + (+p.beneficiaries || 0), 0))}</td></tr>`;
  }).join('');
  const comps = (ctx.state.competitions || []);
  const wins = comps.flatMap(c => (c.winners || []).map(w => ({ ...w, comp: c })));
  return doc(ctx, `<h1>التقرير الفصلي للنشاط الطلابي — ${SEM[sem]}</h1>
  <div class="stats"><div><b>${num(k.counts.done)}</b>برنامجًا منفذًا</div><div><b>${num(k.counts.total)}</b>برنامجًا مخططًا</div><div><b>${num(k.counts.beneficiaries)}</b>مستفيدًا</div><div><b>${num(k.counts.talents)}</b>${g(ctx, 'موهوبًا')}</div><div><b>${num(comps.length)}</b>مسابقة</div><div><b>${num(wins.length)}</b>إنجازًا</div></div>
  <h2>التنفيذ حسب المجالات</h2><table class="pt"><thead><tr><th>المجال</th><th>المخطط</th><th>المنفذ</th><th>النسبة</th><th>المستفيدون</th></tr></thead><tbody>${drows}</tbody></table>
  <h2>المؤشرات</h2><table class="pt"><thead><tr>${k.list.map(x => `<th>${e(g(ctx, x.name))}</th>`).join('')}</tr></thead><tbody><tr>${k.list.map(x => `<td>${pct(x.value)} / ${pct(x.target)}</td>`).join('')}</tr></tbody></table>
  ${wins.length ? `<h2>أبرز الإنجازات</h2>${ul(wins.slice(0, 12).map(w => `${w.name}: ${w.result} في ${w.comp.name} (${w.comp.level})`))}` : ''}
  ${sig(ctx)}`, sem);
}

/* ========== الموهوبون والمسابقات ========== */
export function talentsReport(ctx) {
  const tal = ctx.state.talents || [];
  const rows = tal.map((x, i) => `<tr><td>${num(i + 1)}</td><td>${e(x.name)}</td><td>${e(x.cls || '')}</td><td>${e(x.talent)}</td><td>${e(DOMAIN[x.domain]?.name || '')}</td><td>${e(TALENT_PHASES.find(p => p.id === x.phase)?.name || '')}</td><td>${e(x.notes || '')}</td></tr>`).join('');
  return doc(ctx, `<h1>سجل ${g(ctx, 'الطلاب الموهوبين')}</h1>
  <table class="pt"><thead><tr><th>م</th><th>الاسم</th><th>الصف</th><th>الموهبة</th><th>المجال</th><th>مرحلة الرعاية</th><th>ملاحظات</th></tr></thead><tbody>${rows || '<tr><td colspan="7">لا يوجد</td></tr>'}</tbody></table>${sig(ctx)}`);
}

export function competitionsReport(ctx) {
  const comps = ctx.state.competitions || [];
  const rows = comps.map((c, i) => `<tr><td>${num(i + 1)}</td><td>${e(c.name)}</td><td>${e(DOMAIN[c.domain]?.name || '')}</td><td>${e(c.level)}</td><td>${e(hShort(c.date))}</td><td>${num((c.participants || []).length || c.count || 0)}</td><td>${(c.winners || []).map(w => `${e(w.name)} (${e(w.result)})`).join('، ')}</td></tr>`).join('');
  return doc(ctx, `<h1>سجل المسابقات والإنجازات</h1>
  <table class="pt"><thead><tr><th>م</th><th>المسابقة</th><th>المجال</th><th>المستوى</th><th>التاريخ</th><th>المشاركون</th><th>النتائج</th></tr></thead><tbody>${rows || '<tr><td colspan="7">لا يوجد</td></tr>'}</tbody></table>${sig(ctx)}`);
}

export function honorBoard(ctx) {
  const wins = (ctx.state.competitions || []).flatMap(c => (c.winners || []).map(w => ({ ...w, comp: c })));
  const cards = wins.map(w => `<div class="avoid" style="border:1px solid #c9a227;border-radius:8px;padding:8px;text-align:center"><div style="font-size:20pt">🏆</div><b style="font-size:13pt;color:#0f4f40">${e(w.name)}</b><br>${e(w.result)}<br><small>${e(w.comp.name)} — ${e(w.comp.level)}</small></div>`).join('');
  return doc(ctx, `<h1>لوحة الشرف</h1><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${cards || '<p>لا إنجازات بعد</p>'}</div>`);
}

export function certificate(ctx, w, comp) {
  const s = ctx.state.settings || {}, t = ctx.t;
  return `<div class="cert"><div style="font-size:11pt;color:#555">المملكة العربية السعودية · وزارة التعليم · ${e(s.region ? 'الإدارة العامة للتعليم ' + s.region : 'الإدارة العامة للتعليم')} · ${e(s.school || '')}</div>
  <h1>شهادة شكر وتقدير</h1><div class="ln"></div>
  <p>${t.girls ? 'يسر إدارة المدرسة أن تتقدم بالشكر والتقدير للطالبة' : 'يسر إدارة المدرسة أن تتقدم بالشكر والتقدير للطالب'}</p>
  <div class="nm">${e(w.name)}</div>${w.cls ? `<p style="font-size:12pt;color:#666">${e(w.cls)}</p>` : ''}
  <p>${t.girls ? 'لحصولها' : 'لحصوله'} على ${e(w.result)} في ${e(comp.name)} على مستوى ${e(comp.level === 'مدرسي' ? 'المدرسة' : comp.level === 'إدارة تعليم' ? 'الإدارة التعليمية' : comp.level === 'منطقة' ? 'المنطقة' : comp.level === 'وطني' ? 'المملكة' : 'العالم')}،</p>
  <p>${t.girls ? 'متمنين لها' : 'متمنين له'} دوام التميز والإبداع.</p><p style="font-size:12pt;color:#666">${e(hFull(comp.date || todayIso(), { withDay: false }))}</p>
  <div class="sig"><div>${e(t.leader)}<span>${e(s.leader || '')}</span><span>..................</span></div><div>${e(t.principal)}<span>${e(s.principal || '')}</span><span>..................</span></div></div></div>`;
}

/* ========== مجلس النشاط ========== */
export function councilDecision(ctx) {
  const c = ctx.state.council || {}, s = ctx.state.settings || {}, t = ctx.t;
  const members = c.members || [];
  const rows = members.map((m, i) => `<tr><td>${num(i + 1)}</td><td>${e(m.name)}</td><td>${e(m.role)}</td><td>${e(m.duty || '')}</td><td></td></tr>`).join('');
  return doc(ctx, `<h1>قرار تشكيل مجلس النشاط الطلابي</h1>
  <p>إن ${e(t.principal)} ${e(s.school || '')}، بناءً على الصلاحيات الممنوحة، وتحقيقًا لأهداف النشاط الطلابي في تنمية شخصية ${e(t.students)} وصقل مواهبهم، وتفعيلًا للتخطيط والمتابعة الجماعية لبرامجه، <b>تقرر</b>:</p>
  <p><b>أولًا:</b> تشكيل مجلس النشاط الطلابي للعام الدراسي ١٤٤٨هـ من الأعضاء الآتية أسماؤهم:</p>
  <table class="pt"><thead><tr><th>م</th><th>الاسم</th><th>الصفة</th><th>المهمة</th><th>التوقيع</th></tr></thead><tbody>${rows || '<tr><td colspan="5">—</td></tr>'}</tbody></table>
  <p><b>ثانيًا: مهام المجلس:</b></p>${ul(COUNCIL_TASKS.map(x => g(ctx, x)))}
  <p><b>ثالثًا:</b> يجتمع المجلس اجتماعًا دوريًا مرة كل شهر، وكلما دعت الحاجة، وتُدوّن محاضر الاجتماعات.</p>
  <p><b>رابعًا:</b> يُبلّغ القرار لمن يلزم لاعتماده والعمل بموجبه. ${c.formedDate ? `<br>صدر في: ${e(hFull(c.formedDate))}` : ''}</p>
  <div class="sig"><div>${e(t.principal)}<span>${e(s.principal || '')}</span><span>التوقيع: ..................</span></div></div>`);
}
export const COUNCIL_TASKS = [
  'إقرار خطة النشاط الطلابي ومتابعة تنفيذها',
  'توزيع البرامج على المعلمين ومشرفي المجالات',
  'تشجيع الطلاب على المشاركة واكتشاف المواهب ورعايتها',
  'متابعة مؤشرات الأداء وتقويم البرامج المنفذة',
  'اقتراح البرامج والمبادرات وفق ميول الطلاب',
  'التنسيق مع الأسرة والمجتمع المحلي لدعم الأنشطة',
  'اعتماد تكريم المتميزين والمتعاونين',
];

export function meetingMinutes(ctx, m, idx) {
  const c = ctx.state.council || {};
  const prev = (c.meetings || []).filter(x => x.date < m.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const prevRecs = prev ? (prev.recommendations || []) : [];
  const att = (m.attendees || []).length ? m.attendees : (c.members || []).map(x => x.name);
  return doc(ctx, `<h1>محضر اجتماع مجلس النشاط الطلابي رقم (${num(idx)})</h1>
  <div class="kv"><div><b>التاريخ</b><span>${e(hFull(m.date))}</span></div><div><b>المكان</b><span>${e(m.place || 'قاعة الاجتماعات')}</span></div><div><b>عدد الحضور</b><span>${num(att.length)}</span></div><div><b>الرئيس</b><span>${e(ctx.state.settings?.principal || '')}</span></div></div>
  ${prevRecs.length ? `<h2>متابعة توصيات الاجتماع السابق</h2><table class="pt"><thead><tr><th>م</th><th>التوصية</th><th>الحالة</th></tr></thead><tbody>${prevRecs.map((r, i) => `<tr><td>${num(i + 1)}</td><td>${e(r.text)}</td><td>${r.done ? 'نُفّذت' : 'قيد التنفيذ'}</td></tr>`).join('')}</tbody></table>` : ''}
  <h2>جدول الأعمال</h2>${ul((m.agenda || '').split('\n').filter(Boolean))}
  <h2>المناقشات</h2><div class="box">${e(m.notes || '')}</div>
  <h2>التوصيات</h2><table class="pt"><thead><tr><th>م</th><th>التوصية</th><th>المسؤول</th><th>موعد التنفيذ</th></tr></thead><tbody>${(m.recommendations || []).map((r, i) => `<tr><td>${num(i + 1)}</td><td>${e(r.text)}</td><td>${e(r.owner || '')}</td><td>${e(r.due || '')}</td></tr>`).join('') || '<tr><td colspan="4">—</td></tr>'}</tbody></table>
  <h2>الحضور</h2><table class="pt"><thead><tr><th>م</th><th>الاسم</th><th>التوقيع</th><th>م</th><th>الاسم</th><th>التوقيع</th></tr></thead><tbody>${pairs(att).map(([a, b], i) => `<tr><td>${num(i * 2 + 1)}</td><td>${e(a)}</td><td></td><td>${b != null ? num(i * 2 + 2) : ''}</td><td>${e(b || '')}</td><td></td></tr>`).join('')}</tbody></table>`);
}
const pairs = arr => { const o = []; for (let i = 0; i < arr.length; i += 2) o.push([arr[i], arr[i + 1]]); return o; };

/* ========== توزيع البرامج على المعلمين ========== */
export function teachersDistribution(ctx, sem = 1) {
  const groups = {};
  for (const p of ctx.state.programs.filter(p => p.semester === sem)) {
    const sname = supervisorOf(ctx.state, p) || 'غير محدد';
    (groups[sname] ||= []).push(p);
  }
  const rows = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0], 'ar')).map(([name, ps]) =>
    `<tr><td><b>${e(name)}</b><br><small>${num(ps.length)}</small></td><td>${ps.sort((a, b) => a.date.localeCompare(b.date)).map(p => `${e(p.title)} <small>(${e(hShort(p.date))})</small>`).join('، ')}</td><td></td></tr>`).join('');
  return doc(ctx, `<h1>توزيع البرامج على ${g(ctx, 'المعلمين')} — ${SEM[sem]}</h1>
  <table class="pt"><thead><tr><th style="width:150px">${g(ctx, 'المعلم')}</th><th>البرامج المسندة ومواعيدها</th><th style="width:90px">التوقيع</th></tr></thead><tbody>${rows}</tbody></table>${sig(ctx)}`, sem);
}

/* ========== ملف الإنجاز ========== */
export function portfolioReport(ctx, sem = 1) {
  const k = computeKpis(ctx.state, ctx.subs, { semester: sem });
  const done = ctx.state.programs.filter(p => p.semester === sem && p.status === 'done');
  const wins = (ctx.state.competitions || []).flatMap(c => (c.winners || []).map(w => ({ ...w, comp: c })));
  const gallery = done.filter(p => (p.photos || []).length).slice(0, 16).map(p => `<div class="avoid" style="border:1px solid #ddd;border-radius:6px;overflow:hidden"><img src="${ctx.photo(p.photos[0])}" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block"><div style="padding:4px 6px;font-size:9.5pt"><b>${e(p.title)}</b><br><small>${e(DOMAIN[p.domain]?.name)} — ${e(hShort(p.doneDate || p.date))}</small></div></div>`).join('');
  return doc(ctx, `<h1>ملف إنجاز النشاط الطلابي</h1><p style="text-align:center">${e(ctx.state.settings?.leader || '')} — ${e(ctx.t.leader)}</p>
  <div class="stats"><div><b>${num(done.length)}</b>برنامجًا منفذًا</div><div><b>${num(k.counts.beneficiaries)}</b>مستفيدًا</div><div><b>${num(DOMAINS.filter(d => done.some(p => p.domain === d.id)).length)}/${num(6)}</b>مجالات</div><div><b>${num(k.counts.talents)}</b>${g(ctx, 'موهوبًا')}</div><div><b>${num(wins.length)}</b>إنجازًا</div><div><b>${pct(k.list[0].value)}</b>نسبة التنفيذ</div></div>
  <table class="pt"><thead><tr>${k.list.map(x => `<th>${e(g(ctx, x.name))}</th>`).join('')}</tr></thead><tbody><tr>${k.list.map(x => `<td>${pct(x.value)}</td>`).join('')}</tr></tbody></table>
  <h2>معرض البرامج المنفذة</h2><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${gallery || '<p>—</p>'}</div>
  ${wins.length ? `<h2>لوحة الشرف</h2>${ul(wins.map(w => `${w.name}: ${w.result} — ${w.comp.name}`))}` : ''}`, sem);
}

/* ========== نماذج فارغة ========== */
export function blankForms(ctx) {
  const t = ctx.t;
  const programForm = doc(ctx, `<h1>نموذج تقرير تنفيذ برنامج</h1>
  <div class="kv">${['اسم البرنامج', 'المجال', 'المستوى', 'تاريخ التنفيذ', 'المكان', 'الفئة المستهدفة', 'عدد المستفيدين', g(ctx, 'المشرف')].map(k => `<div><b>${k}</b><span>&nbsp;</span></div>`).join('')}</div>
  ${['آلية التنفيذ', 'الأهداف', 'الإجراءات', 'النتائج', 'التوصيات'].map(k => `<div class="box" style="min-height:22mm"><b>${k}:</b></div>`).join('')}
  <div class="box" style="min-height:30mm"><b>الشواهد:</b></div>${sig(ctx)}`);
  const att = attendanceSheet(ctx, { title: '........................', place: '..........', date: todayIso(), semester: 1, attendance: [] }, Array(30).fill(''));
  const minutes = doc(ctx, `<h1>نموذج محضر اجتماع مجلس النشاط الطلابي</h1>
  <div class="kv"><div><b>رقم الاجتماع</b><span></span></div><div><b>التاريخ</b><span></span></div><div><b>المكان</b><span></span></div><div><b>عدد الحضور</b><span></span></div></div>
  ${['متابعة توصيات الاجتماع السابق', 'جدول الأعمال', 'المناقشات', 'التوصيات'].map(k => `<div class="box" style="min-height:26mm"><b>${k}:</b></div>`).join('')}${sig(ctx)}`);
  const talent = doc(ctx, `<h1>نموذج ترشيح ${t.girls ? 'طالبة موهوبة' : 'طالب موهوب'}</h1>
  <div class="kv">${['الاسم', 'الصف', 'مجال الموهبة', 'وصف الموهبة', 'جهة الترشيح', 'التاريخ'].map(k => `<div><b>${k}</b><span>&nbsp;</span></div>`).join('')}</div>
  <div class="box" style="min-height:40mm"><b>مبررات الترشيح والشواهد:</b></div><div class="box" style="min-height:30mm"><b>خطة الرعاية المقترحة:</b></div>${sig(ctx)}`);
  return programForm + att + minutes + talent;
}

/* ========== ملصق QR ========== */
export function qrPoster(ctx, p, url) {
  const t = ctx.t;
  return `<div class="poster">${logo(60)}<div style="font-size:14pt;color:#555">${e(ctx.state.settings?.school || '')}</div>
  <h1>${e(p.title)}</h1><div style="font-size:13pt">${e(DOMAIN[p.domain]?.name)} — ${e(hFull(p.date))}</div>
  ${qrSvg(url)}<div style="font-size:16pt;font-weight:700">سجّل حضورك وقيّم النشاط</div><div style="font-size:12pt;color:#555">${t.early ? 'بمساعدة المعلمة' : `يمسحه ${t.students} بكاميرا الجوال`}</div></div>`;
}

/* ========== السجل الكامل ========== */
export function fullRecord(ctx, sem = 1) {
  const s = ctx.state.settings || {};
  const sections = [
    ['الخطة المختصرة', () => planBrief(ctx, sem)],
    ['خطة النشاط التفصيلية', () => planFull(ctx, sem)],
    ['توزيع البرامج', () => teachersDistribution(ctx, sem)],
    ['سجل المتابعة', () => followup(ctx, sem)],
    ['حصر البرامج المنفذة', () => doneList(ctx, sem)],
    ['تقارير تنفيذ البرامج', () => ctx.state.programs.filter(p => p.semester === sem && p.status === 'done').sort((a, b) => a.date.localeCompare(b.date)).map(p => programReport(ctx, p, { attendancePage: false })).join('')],
    ['المؤشرات والمتابعة الشهرية', () => kpiReport(ctx, sem)],
    ['التقرير الفصلي', () => semesterReport(ctx, sem)],
    [g(ctx, 'سجل الموهوبين'), () => talentsReport(ctx)],
    ['المسابقات والإنجازات', () => competitionsReport(ctx) + honorBoard(ctx)],
    ['مجلس النشاط الطلابي', () => councilDecision(ctx) + (ctx.state.council?.meetings || []).map((m, i) => meetingMinutes(ctx, m, i + 1)).join('')],
    ['ملف الإنجاز', () => portfolioReport(ctx, sem)],
  ];
  const cover = doc(ctx, `<div class="cover">${logo(110)}<h1>سجل النشاط الطلابي</h1><div class="s">${SEM[sem]} — العام الدراسي ١٤٤٨هـ</div><div class="s"><b>${e(s.school || '')}</b> — ${e(stageNames(s.stages))}</div><div class="s">${e(ctx.t.leader)}: ${e(s.leader || '')}</div><div class="s">${e(ctx.t.principal)}: ${e(s.principal || '')}</div></div>`, sem);
  const toc = doc(ctx, `<h1>الفهرس</h1><ol class="toc">${sections.map(([n]) => `<li>${e(n)}</li>`).join('')}</ol>`, sem);
  return cover + toc + sections.map(([, f]) => f()).join('');
}

/* ========== بطاقة تنفيذية ========== */
export function cardReport(ctx, card, stage) {
  return doc(ctx, `<h1>البطاقة التنفيذية: ${e(card.title)}</h1>
  <div class="kv"><div><b>المجال</b><span>${e(DOMAIN[card.domain]?.name)}</span></div><div><b>المستوى</b><span>${e(card.level)}</span></div><div><b>الحصص المقترحة</b><span>${e(sessionsText(card, stage))}</span></div><div><b>مؤشر النجاح</b><span>${e(g(ctx, card.indicator))}</span></div></div>
  <table class="pt"><thead><tr><th>الأهداف</th><th>إجراءات التنفيذ</th><th>المخرجات</th><th>الأدوات</th></tr></thead><tbody><tr><td>${ul(card.goals.map(x => g(ctx, x)))}</td><td>${ul(card.procedures.map(x => g(ctx, x)))}</td><td>${ul(card.outputs.map(x => g(ctx, x)))}</td><td>${e(card.tools)}</td></tr></tbody></table>`);
}

/* ========== تنفيذ الطباعة ========== */
export function printDocs(htmlStr, title = 'تقرير') {
  const root = document.getElementById('print-root');
  root.className = 'pr';
  root.innerHTML = htmlStr;
  const old = document.title;
  document.title = title;
  document.body.classList.add('printing');
  const imgs = [...root.querySelectorAll('img')];
  const ready = Promise.all(imgs.map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })));
  const timeout = new Promise(r => setTimeout(r, 8000));
  return Promise.race([ready, timeout]).then(() => document.fonts?.ready).then(() => new Promise(r => setTimeout(r, 150))).then(() => {
    let cleaned = false;
    const cleanup = () => { if (cleaned) return; cleaned = true; document.body.classList.remove('printing'); document.title = old; root.innerHTML = ''; };
    window.addEventListener('afterprint', cleanup, { once: true });
    // بعض متصفحات الجوال لا ترسل afterprint: ننظف عند أول تفاعل بعد الطباعة
    setTimeout(() => { ['pointerdown', 'keydown', 'focus'].forEach(ev => window.addEventListener(ev, cleanup, { once: true })); }, 1500);
    window.print();
  });
}
