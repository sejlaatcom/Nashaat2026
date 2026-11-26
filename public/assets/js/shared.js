// عناصر مشتركة بين الأداة وصفحة اطلاع المدير: ملف الإنجاز وقائمة التقارير
import { html, raw, icon, logo } from './ui.js';
import { DOMAINS, DOMAIN } from './data/domains.js';
import { hShort, num, pct } from './hijri.js';
import { computeKpis, gw, weeksOf, stageNames } from './plan.js';
import * as PR from './print.js';

export const domainIcon = d => raw(`<span class="dot" style="background:${d.color}">${icon(d.icon)}</span>`);

export function kpiRings(k, t) {
  return html`<div class="grid g6">${k.list.map(x => html`<div class="kpi" style="text-align:center">
    <div class="ring" style="--p:${Math.min(100, Math.round(x.value))};--c:${x.ok ? 'var(--ok)' : x.value >= x.target * .7 ? 'var(--warn)' : 'var(--bad)'}"><span>${pct(x.value)}</span></div>
    <div class="n">${gw(x.name, t)}</div><small>المستهدف ${pct(x.target)}</small></div>`)}</div>`;
}

export function portfolioView(ctx, sem = 1) {
  const { state, t } = ctx;
  const k = computeKpis(state, ctx.subs, { semester: sem });
  const done = state.programs.filter(p => p.semester === sem && p.status === 'done').sort((a, b) => (b.doneDate || b.date).localeCompare(a.doneDate || a.date));
  const wins = (state.competitions || []).flatMap(c => (c.winners || []).map(w => ({ ...w, comp: c })));
  const s = state.settings || {};
  return html`
  <div class="hero"><div class="row" style="position:relative;z-index:1">${logo(52)}<div class="grow"><h1>ملف الإنجاز</h1>
    <div class="muted">${s.school} — ${stageNames(s.stages)} — ${t.leader}: ${s.leader || ''}</div></div></div></div>
  <div class="grid g4" style="margin-top:14px">
    <div class="stat"><b>${num(done.length)}</b><span>برنامجًا منفذًا</span></div>
    <div class="stat"><b>${num(k.counts.beneficiaries)}</b><span>مستفيدًا</span></div>
    <div class="stat"><b>${num(DOMAINS.filter(d => done.some(p => p.domain === d.id)).length)}/${num(6)}</b><span>مجالات</span></div>
    <div class="stat"><b>${num(wins.length)}</b><span>إنجازًا</span></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h3>المجالات الست</h3></div>
    <div class="grid g3">${DOMAINS.map(d => {
      const ps = state.programs.filter(p => p.semester === sem && p.domain === d.id), dn = ps.filter(p => p.status === 'done').length;
      return html`<div class="row">${domainIcon(d)}<div class="grow"><b>${d.name}</b><div class="bar"><i style="width:${ps.length ? dn / ps.length * 100 : 0}%;background:${d.color}"></i></div><small>${num(dn)} من ${num(ps.length)}</small></div></div>`;
    })}</div></div>
  <div class="card"><div class="card-h"><h3>المؤشرات</h3></div>${kpiRings(k, t)}</div>
  <div class="card"><div class="card-h"><h3>معرض البرامج المنفذة</h3><small>${num(done.length)}</small></div>
    ${done.length ? html`<div class="photos" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">${done.map(p => html`<div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff">
      ${p.photos?.length ? html`<div class="ph" style="border-radius:0"><img loading="lazy" src="${ctx.photo(p.photos[0])}" alt=""></div>` : html`<div style="aspect-ratio:4/3;display:grid;place-items:center;background:${DOMAIN[p.domain]?.soft}">${domainIcon(DOMAIN[p.domain])}</div>`}
      <div style="padding:8px 10px"><b style="font-size:14px">${p.title}</b><br><small>${DOMAIN[p.domain]?.name} · ${hShort(p.doneDate || p.date)}${p.beneficiaries ? ' · ' + num(p.beneficiaries) + ' مستفيد' : ''}</small>
      ${ctx.onReport ? html`<br><button class="btn sm" style="margin-top:6px" data-report="${p.id}">${icon('file')} التقرير PDF</button>` : ''}</div></div>`)}</div>`
      : html`<div class="empty">لا برامج منفذة بعد</div>`}
  </div>
  <div class="card"><div class="card-h"><h3>${icon('trophy')} لوحة الشرف</h3></div>
    ${wins.length ? html`<div class="grid g4">${wins.map(w => html`<div class="stat" style="background:var(--gold-soft);border-color:#f3e2a6"><b style="font-size:1.05rem">${w.name}</b><span>${w.result} — ${w.comp.name} (${w.comp.level})</span></div>`)}</div>` : html`<div class="empty">لا إنجازات مسجلة بعد</div>`}
  </div>`;
}

/** كتالوج التقارير: [المعرف، العنوان، الوصف، الدالة] */
export function reportCatalog(ctx, sem) {
  const t = ctx.t, g = s => gw(s, t);
  return [
    ['full', 'السجل الكامل', 'كل التقارير في ملف واحد بغلاف وفهرس', () => PR.fullRecord(ctx, sem)],
    ['plan', 'الخطة كاملة', 'البرامج أسبوعًا بأسبوع بتواريخها', () => PR.planFull(ctx, sem)],
    ['brief', 'الخطة المختصرة', 'البرامج حسب المجالات', () => PR.planBrief(ctx, sem)],
    ['dist', g('توزيع البرامج على المعلمين'), 'لتوقيع المكلفين', () => PR.teachersDistribution(ctx, sem)],
    ['follow', 'سجل المتابعة', 'حالة كل برنامج وتوثيقه', () => PR.followup(ctx, sem)],
    ['done', 'حصر البرامج المنفذة', 'بالمستفيدين والشواهد', () => PR.doneList(ctx, sem)],
    ['reports', 'تقارير التنفيذ بالصور', 'كل البرامج المنفذة', () => ctx.state.programs.filter(p => p.semester === sem && p.status === 'done').map(p => PR.programReport(ctx, p)).join('') || PR.doc(ctx, '<h1>لا برامج منفذة بعد</h1>')],
    ['kpi', 'المؤشرات والمتابعة الشهرية', 'مع مستهدفات الأداء المدرسي', () => PR.kpiReport(ctx, sem)],
    ['sem', 'التقرير الفصلي', 'ملخص الفصل بالأرقام', () => PR.semesterReport(ctx, sem)],
    ['talents', g('سجل الموهوبين'), 'بمراحل الرعاية', () => PR.talentsReport(ctx)],
    ['comps', 'المسابقات ولوحة الشرف', 'النتائج والإنجازات', () => PR.competitionsReport(ctx) + PR.honorBoard(ctx)],
    ['council', 'المجلس والمحاضر', 'قرار التشكيل ومحاضر الاجتماعات', () => PR.councilDecision(ctx) + (ctx.state.council?.meetings || []).map((m, i) => PR.meetingMinutes(ctx, m, i + 1)).join('')],
    ['portfolio', 'ملف الإنجاز', 'صفحة مصورة بالأرقام', () => PR.portfolioReport(ctx, sem)],
    ['blank', 'نماذج فارغة للطباعة', 'تقرير، حضور، محضر، ترشيح', () => PR.blankForms(ctx)],
  ];
}

export function reportsView(ctx, sem, { weekly = true } = {}) {
  const cat = reportCatalog(ctx, sem);
  const weeks = weeksOf(ctx.state.settings.calendar, sem);
  return html`<div class="grid g3">${cat.map(([id, name, desc]) => html`
    <button class="card" style="text-align:start;cursor:pointer;display:flex;gap:12px;align-items:center" data-print="${id}">
      <span class="dot" style="background:var(--brand-soft);color:var(--brand)">${icon(id === 'full' ? 'book' : 'file')}</span>
      <span class="grow"><b>${name}</b><br><small>${desc}</small></span>${icon('print')}</button>`)}</div>
    ${weekly ? html`<div class="card" style="margin-top:14px"><div class="card-h"><h3>التقرير الأسبوعي</h3></div>
      <div class="row"><select class="in grow" id="weekSel">${weeks.map(w => html`<option value="${w.n}">${w.name} — ${w.range}</option>`)}</select>
      <button class="btn primary" data-print="weekly">${icon('print')} PDF</button></div></div>` : ''}`;
}

export function bindReports(root, ctx, sem) {
  const cat = Object.fromEntries(reportCatalog(ctx, sem).map(r => [r[0], r]));
  root.querySelectorAll('[data-print]').forEach(b => b.onclick = () => {
    const id = b.dataset.print;
    if (id === 'weekly') {
      const n = +root.querySelector('#weekSel').value;
      return PR.printDocs(PR.weeklyReport(ctx, sem, n), 'التقرير الأسبوعي');
    }
    PR.printDocs(cat[id][3](), cat[id][1]);
  });
}
