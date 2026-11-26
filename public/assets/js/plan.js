// منطق الخطة: الأسابيع، إنشاء الخطة، الدمج للمدارس المشتركة، الصياغة، التقارير، المؤشرات
import { DOMAINS, DOMAIN, STAGE } from './data/domains.js';
import { CARDS, CARD } from './data/cards.js';
import { OCCASIONS, OCCASION } from './data/occasions.js';
import { ACTIVITIES, activitiesFor } from './data/activities.js';
import { CALENDARS, WEEK_NAMES } from './data/calendars.js';
import { addDays, dow, hFull, hRange, hMonthKey, hMonth, hYear, todayIso, num } from './hijri.js';

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ================= الصياغة حسب نوع المدرسة ================= */
export function terms(settings = {}) {
  const early = (settings.stages || []).length === 1 && settings.stages[0] === 'e';
  const girls = settings.gender === 'g' || early;
  return {
    girls, early,
    leader: girls ? 'رائدة النشاط' : 'رائد النشاط',
    students: early ? 'الأطفال' : girls ? 'الطالبات' : 'الطلاب',
    student: early ? 'الطفل' : girls ? 'الطالبة' : 'الطالب',
    studentsN: early ? 'طفلًا' : girls ? 'طالبة' : 'طالبًا',
    principal: girls ? 'مديرة المدرسة' : 'مدير المدرسة',
    teacher: girls ? 'المعلمة' : 'المعلم',
    teachers: girls ? 'المعلمات' : 'المعلمين',
    supervisor: girls ? 'المشرفة' : 'المشرف',
    talented: girls ? 'الموهوبات' : 'الموهوبون',
    you: girls ? 'كِ' : 'ك',
  };
}

const AR = '\u0621-\u063A\u0640-\u065F\u0671-\u06D3';
// يسمح بحرف عطف/جر ملتصق (و، ف، ب، ك) قبل الكلمة
const W = (w) => new RegExp(`(?<![${AR}])([وفبك]?)${w}(?![${AR}])`, 'g');
const GIRL_MAP = [
  ['رائد النشاط', 'رائدة النشاط'], ['مدير المدرسة', 'مديرة المدرسة'], ['مدير مدرسة', 'مديرة مدرسة'], ['الموجه الطلابي', 'الموجهة الطلابية'],
  ['والطلاب', 'والطالبات'], ['للطلاب', 'للطالبات'], ['بالطلاب', 'بالطالبات'], ['الطلاب', 'الطالبات'], ['طلاب', 'طالبات'], ['طلابك', 'طالباتك'],
  ['الطالب', 'الطالبة'], ['للطالب', 'للطالبة'], ['طالبًا', 'طالبة'], ['طالب', 'طالبة'],
  ['المعلمين', 'المعلمات'], ['معلمي', 'معلمات'], ['المعلم', 'المعلمة'], ['معلم', 'معلمة'], ['معلمك', 'معلمتك'],
  ['الموهوبون', 'الموهوبات'], ['الموهوبين', 'الموهوبات'], ['المتطوعين', 'المتطوعات'], ['أشبال', 'زهرات'], ['الأشبال', 'الزهرات'], ['شبل', 'زهرة'], ['الشبل', 'الزهرة'],
  ['الكشاف', 'المرشدة'], ['كشفية', 'إرشادية'], ['الكشفية', 'الإرشادية'], ['الكشفي', 'الإرشادي'], ['الجوالة', 'الجوالات'], ['المشرف', 'المشرفة'], ['مشرف', 'مشرفة'], ['لمشرف', 'لمشرفة'], ['مشرفو', 'مشرفات'], ['المعلمون', 'المعلمات'], ['عزيزي', 'عزيزتي'], ['تحبها', 'تحبينها'], ['ميولك', 'ميولكِ'], ['لديك', 'لديكِ'], ['اكتبها', 'اكتبيها'], ['تحب', 'تحبين'], ['موهوبًا', 'موهوبة'],
].map(([a, b]) => [W(a), b]);
const KID_MAP = [
  ['والطلاب', 'والأطفال'], ['للطلاب', 'للأطفال'], ['الطلاب', 'الأطفال'], ['طلاب', 'أطفال'], ['الطالبات', 'الأطفال'],
  ['الطالب', 'الطفل'], ['طالبًا', 'طفلًا'], ['طالب', 'طفل'],
].map(([a, b]) => [W(a), b]);

/** يحوّل النص لصيغة مدارس البنات أو الطفولة المبكرة */
export function gw(text, t) {
  if (!text || !t || !t.girls) return text || '';
  let s = String(text);
  if (t.early) for (const [re, b] of KID_MAP) s = s.replace(re, `$1${b}`);
  for (const [re, b] of GIRL_MAP) s = s.replace(re, `$1${b}`);
  return s;
}

/* ================= التقويم والأسابيع ================= */
export function semesterCal(calendarId = 'general', sem = 1) {
  return (CALENDARS[calendarId] || CALENDARS.general).semesters[sem];
}
export function weeksOf(calendarId, sem = 1) {
  const c = semesterCal(calendarId, sem);
  const weeks = [];
  for (let i = 0; i < c.weeks; i++) {
    const start = addDays(c.start, i * 7), end = addDays(start, 4);
    weeks.push({ n: i + 1, name: `الأسبوع ${WEEK_NAMES[i]}`, start, end, range: hRange(start, end), exam: c.examWeeks.includes(i + 1) });
  }
  return weeks;
}
export function holidayOf(calendarId, sem, iso) {
  const c = semesterCal(calendarId, sem);
  return c.holidays.find(h => iso >= h.from && iso <= h.to) || null;
}
export function weekOf(calendarId, sem, iso) {
  const c = semesterCal(calendarId, sem);
  if (!iso) return null;
  const d = Math.floor((new Date(iso) - new Date(c.start)) / 86400000);
  const n = Math.floor(d / 7) + 1;
  return n >= 1 && n <= c.weeks ? n : null;
}
export function semesterOfDate(calendarId, iso) {
  for (const s of [1, 2]) if (weekOf(calendarId, s, iso)) return s;
  return null;
}
/** أقرب يوم دراسي (بالرجوع للخلف ثم للأمام) */
function schoolDay(calendarId, sem, iso) {
  let d = iso;
  for (let k = 0; k < 10; k++) {
    const w = dow(d);
    if (w <= 4 && !holidayOf(calendarId, sem, d)) return d;
    d = addDays(d, w === 5 ? -1 : w === 6 ? -2 : -1);
  }
  return iso;
}

/* ================= إنشاء الخطة ================= */
const PLACE = { cit: 'قاعة النشاط', sci: 'المختبر', cul: 'قاعة النشاط', sco: 'الساحة المدرسية', spo: 'الملعب', day: 'الساحة المدرسية' };

function slotDate(calendarId, sem, week, day) {
  const weeks = weeksOf(calendarId, sem);
  const w = weeks[Math.min(week, weeks.length) - 1];
  for (let k = 0; k < 5; k++) {
    const d = addDays(w.start, (day + k) % 5);
    if (!holidayOf(calendarId, sem, d)) return d;
  }
  return w.start;
}

function teachingWeeks(calendarId, sem) {
  return weeksOf(calendarId, sem).filter(w => !w.exam && w.n > 1).map(w => w.n);
}

export function programsFromCard(card) {
  return { kind: 'program', ref: card.id, title: card.title, domain: card.domain, level: card.level };
}

/** يولد برامج مرحلة واحدة لفصل محدد */
export function generateStage(stage, calendarId = 'general', sem = 1) {
  const tw = teachingWeeks(calendarId, sem);
  const out = [];
  const year = semesterCal(calendarId, sem).start.slice(0, 4);
  DOMAINS.forEach((d, di) => {
    if (d.id === 'day') return;
    const all = CARDS.filter(c => c.domain === d.id);
    const chosen = all.filter(c => c.stages.includes(stage)).slice(0, 6);
    chosen.forEach(c => {
      const k = all.indexOf(c) + (sem === 2 ? 6 : 0);
      const week = tw[(di + 5 * k) % tw.length];
      out.push({
        ...programsFromCard(c), stages: [stage],
        date: slotDate(calendarId, sem, week, (di + k) % 5), time: 'حصة النشاط', place: PLACE[d.id],
      });
    });
  });
  // الأيام والمناسبات الواقعة في الفصل
  const c = semesterCal(calendarId, sem), last = addDays(c.start, c.weeks * 7 - 1);
  const occ = [];
  for (const o of OCCASIONS) {
    if (!o.stages.includes(stage)) continue;
    for (const y of [year, String(+year + 1)]) {
      const iso = `${y}-${o.md}`;
      if (iso >= c.start && iso <= last) occ.push({ o, iso });
    }
  }
  occ.slice(0, 6).forEach(({ o, iso }) => out.push({
    kind: 'occasion', ref: o.id, title: o.title, domain: 'day', level: 'وزاري', stages: [stage],
    date: schoolDay(calendarId, sem, iso), time: 'الطابور الصباحي', place: PLACE.day,
  }));
  // الأنشطة اللاصفية
  DOMAINS.forEach((d, di) => {
    activitiesFor(d.id, stage).forEach((a, j) => {
      const ai = ACTIVITIES.indexOf(a);
      const week = tw[(ai * 3 + j + (sem === 2 ? 4 : 0)) % tw.length];
      out.push({
        kind: 'activity', ref: a.id, title: a.title, domain: d.id, level: 'مدرسي', stages: [stage],
        date: slotDate(calendarId, sem, week, (di + j + 1) % 5), time: 'الاستراحة', place: PLACE[d.id],
      });
    });
  });
  return out;
}

/** خطة كاملة لمرحلة أو أكثر (المدرسة المشتركة): البرنامج المتكرر في الأسبوع نفسه يصبح برنامجًا مشتركًا واحدًا */
export function generatePlan(stages, calendarId = 'general', sem = 1) {
  const all = stages.flatMap(s => generateStage(s, calendarId, sem));
  const merged = new Map();
  for (const p of all) {
    const key = `${p.title}|${weekOf(calendarId, sem, p.date)}`;
    if (merged.has(key)) {
      const m = merged.get(key);
      m.stages = [...new Set([...m.stages, ...p.stages])];
    } else merged.set(key, { ...p });
  }
  return [...merged.values()].map(p => newProgram({ ...p, semester: sem }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function newProgram(p = {}) {
  return {
    id: uid('p'), semester: 1, kind: 'program', ref: null, title: '', domain: 'cit', level: 'مدرسي', stages: [],
    date: todayIso(), time: 'حصة النشاط', place: 'قاعة النشاط', target: 'جميع الطلاب', supervisor: '',
    status: 'planned', doneDate: null, beneficiaries: null, report: null, attendance: [], photos: [], qrOpen: true,
    ...p,
  };
}

/** نسخ برامج الفصل الأول للفصل الثاني بنفس ترتيب الأسابيع */
export function copyToSemester2(programs, calendarId) {
  const c1 = semesterCal(calendarId, 1), c2 = semesterCal(calendarId, 2);
  return programs.filter(p => p.semester === 1 && p.kind !== 'occasion').map(p => {
    const offset = Math.floor((new Date(p.date) - new Date(c1.start)) / 86400000);
    let week = Math.min(Math.floor(offset / 7) + 1, c2.weeks - c2.examWeeks.length);
    const date = slotDate(calendarId, 2, Math.max(week, 2), offset % 7 > 4 ? 0 : offset % 7);
    return newProgram({ ...p, id: undefined, semester: 2, date, status: 'planned', doneDate: null, beneficiaries: null, report: null, attendance: [], photos: [] , copiedFrom: p.id});
  }).map(p => ({ ...p, id: uid('p') }));
}

/** المناسبات المقترحة للفصل الثاني */
export function semester2Occasions(stages, calendarId) {
  const c = semesterCal(calendarId, 2), last = addDays(c.start, c.weeks * 7 - 1), y = c.start.slice(0, 4);
  return OCCASIONS.filter(o => stages.some(s => o.stages.includes(s))).map(o => ({ o, iso: `${y}-${o.md}` }))
    .filter(x => x.iso >= c.start && x.iso <= last)
    .map(({ o, iso }) => newProgram({ kind: 'occasion', ref: o.id, title: o.title, domain: 'day', level: 'وزاري', stages: [...stages], semester: 2, date: schoolDay(calendarId, 2, iso), time: 'الطابور الصباحي', place: PLACE.day }));
}

/* ================= البطاقة والتقرير ================= */
export function cardOf(p) {
  if (!p) return null;
  if (p.kind === 'occasion') return OCCASION[p.ref] || null;
  if (p.kind === 'activity') return ACTIVITIES.find(a => a.id === p.ref) || null;
  return CARD[p.ref] || null;
}

const RECS = {
  cit: ['الاستمرار في تنفيذ البرنامج بشكل دوري وتوسيع شريحة المستفيدين', 'إشراك الأسرة والمجتمع المحلي في البرامج القادمة'],
  sci: ['توفير أدوات وتجهيزات إضافية لتوسيع المشاركة', 'ترشيح المتميزين للمسابقات العلمية والتقنية'],
  cul: ['إقامة معرض دائم لأعمال الطلاب', 'ترشيح الموهوبين للمسابقات الثقافية والفنية'],
  sco: ['زيادة عدد اللقاءات الكشفية التطبيقية', 'التنسيق مع جمعية الكشافة لبرامج متقدمة'],
  spo: ['تخصيص أوقات منتظمة للنشاط البدني', 'متابعة الأثر الصحي للبرنامج بقياسات دورية'],
  day: ['البدء المبكر في التحضير للمناسبة', 'إشراك جميع الفصول في الفعاليات'],
};

/** يكتب تقرير التنفيذ تلقائيًا من البطاقة التنفيذية */
export function autoReport(p, ctx = {}) {
  const card = cardOf(p);
  const t = ctx.terms || terms();
  const d = DOMAIN[p.domain]?.name || '';
  const goals = card?.goals || (card?.desc ? [card.desc] : p.bankDesc ? [p.bankDesc, 'تنمية مهارات الطلاب وميولهم'] : ['تنمية مهارات الطلاب وميولهم', 'تعزيز المشاركة الطلابية في الأنشطة']);
  const date = hFull(p.doneDate || p.date);
  const n = p.beneficiaries;
  let procedures = [], mechanism = '', outputs = [];
  if (p.kind === 'occasion' && card) {
    procedures = [...card.sessions, ...card.activities.slice(0, 2)];
    mechanism = card.activities.join('، ');
    outputs = card.activities.slice(0, 2);
  } else if (p.kind === 'activity' && card) {
    procedures = ['تشكيل فريق النشاط من الطلاب الراغبين', `تنفيذ النشاط: ${card.desc}`, 'متابعة الأداء وتوثيق المشاركة', 'تكريم المتميزين'];
    mechanism = card.desc;
    outputs = ['فريق طلابي فاعل', 'مشاركة منتظمة في وقت النشاط'];
  } else if (card) {
    procedures = card.procedures;
    mechanism = card.procedures[1] || card.procedures[0];
    outputs = card.outputs;
  } else {
    procedures = ['التخطيط للبرنامج وتحديد الأهداف', 'الإعلان للطلاب واستقبال المشاركات', 'تنفيذ البرنامج وفق الخطة', 'التقييم والتكريم'];
    mechanism = p.title;
  }
  const summary = `نُفّذ برنامج «${p.title}» ضمن مجال ${d} يوم ${date} في ${p.place}، واستهدف ${p.target || 'جميع الطلاب'}، بهدف ${goals[0]}` +
    (goals[1] ? `، و${goals[1]}` : '') + '.' + (n ? ` وبلغ عدد المستفيدين ${num(n)}.` : '');
  const results = [...outputs];
  if (n) results.push(`استفاد من البرنامج ${num(n)} من الطلاب`);
  if (ctx.rating) results.push(`بلغ متوسط رضا الطلاب عن البرنامج ${num(Math.round(ctx.rating))}٪`);
  if (card?.indicator) results.push(`مؤشر النجاح المستهدف: ${card.indicator}`);
  return gwReport({
    summary, goals, mechanism, procedures, results, recommendations: RECS[p.domain] || RECS.cit,
  }, t);
}
function gwReport(r, t) {
  const g = s => gw(s, t);
  return { summary: g(r.summary), goals: r.goals.map(g), mechanism: g(r.mechanism), procedures: r.procedures.map(g), results: r.results.map(g), recommendations: r.recommendations.map(g) };
}

/* ================= الحضور والتقييم من رمز QR ================= */
export function programSubs(subs, pid) { return (subs || []).filter(s => s.kind === 'attend' && s.program === pid); }
export function attendanceOf(p, subs) {
  const fromQr = programSubs(subs, p.id).map(s => (s.data.name || '').trim()).filter(Boolean);
  const manual = (p.attendance || []).map(x => x.trim()).filter(Boolean);
  return [...new Set([...manual, ...fromQr])];
}
/** متوسط الرضا كنسبة (من ٣ عبارات كل منها ١-٣) */
export function ratingOf(pid, subs) {
  const r = programSubs(subs, pid).map(s => s.data.r).filter(a => Array.isArray(a) && a.length);
  if (!r.length) return null;
  const vals = r.flat().filter(v => v >= 1 && v <= 3);
  if (!vals.length) return null;
  return (vals.reduce((a, b) => a + b, 0) / vals.length - 1) / 2 * 100;
}
export const RATING_ITEMS = ['استمتعت بالنشاط', 'تعلمت شيئًا جديدًا', 'أرغب في المشاركة مرة أخرى'];

/* ================= المؤشرات ================= */
export const KPI_DEFS = [
  { id: 'exec', name: 'تنفيذ البرامج', target: 85 },
  { id: 'cover', name: 'تغطية المجالات الست', target: 100 },
  { id: 'part', name: 'مشاركة الطلاب', target: 70 },
  { id: 'sat', name: 'رضا الطلاب', target: 80 },
  { id: 'talent', name: 'رعاية الموهوبين', target: 60 },
  { id: 'doc', name: 'اكتمال التوثيق', target: 100 },
];

export function isDocumented(p) { return p.status === 'done' && !!p.report && (p.photos || []).length > 0 && !!p.beneficiaries; }

export function computeKpis(state, subs, { today = todayIso(), semester } = {}) {
  const progs = (state.programs || []).filter(p => !semester || p.semester === semester);
  const due = progs.filter(p => p.date <= today);
  const done = progs.filter(p => p.status === 'done');
  const exec = due.length ? done.filter(p => p.date <= today).length / due.length * 100 : (done.length ? 100 : 0);
  const cover = DOMAINS.filter(d => done.some(p => p.domain === d.id)).length / 6 * 100;
  const names = new Set();
  let maxBen = 0;
  done.forEach(p => { attendanceOf(p, subs).forEach(n => names.add(n)); maxBen = Math.max(maxBen, +p.beneficiaries || 0); });
  const studentsCount = +state.settings?.studentsCount || 0;
  const participants = Math.max(names.size, maxBen);
  const part = studentsCount ? Math.min(100, participants / studentsCount * 100) : 0;
  const ratings = done.map(p => ratingOf(p.id, subs)).filter(x => x != null);
  const sat = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
  const tal = state.talents || [];
  const talent = tal.length ? tal.filter(x => x.phase && x.phase !== 'discovered').length / tal.length * 100 : 0;
  const doc = done.length ? done.filter(isDocumented).length / done.length * 100 : 0;
  const values = { exec, cover, part, sat, talent, doc };
  return {
    list: KPI_DEFS.map(k => ({ ...k, value: values[k.id], ok: values[k.id] >= k.target })),
    counts: { total: progs.length, due: due.length, done: done.length, participants, beneficiaries: done.reduce((a, p) => a + (+p.beneficiaries || 0), 0), ratings: ratings.length, talents: tal.length },
  };
}

/** المتابعة الشهرية حسب الشهر الهجري */
export function monthly(state, semester) {
  const map = new Map();
  for (const p of (state.programs || []).filter(p => !semester || p.semester === semester)) {
    const k = hMonthKey(p.date);
    if (!map.has(k)) map.set(k, { key: k, name: `${hMonth(p.date)} ${hYear(p.date)}هـ`, planned: 0, done: 0, documented: 0, beneficiaries: 0 });
    const m = map.get(k);
    m.planned++;
    if (p.status === 'done') { m.done++; m.beneficiaries += +p.beneficiaries || 0; }
    if (isDocumented(p)) m.documented++;
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** مستهدفات الأداء المدرسي المرتبطة بالنشاط (٩) */
export const SCHOOL_TARGETS = [
  'نسبة الطلاب المشاركين في الأنشطة اللاصفية',
  'نسبة الطلاب المشاركين في المسابقات المحلية والوطنية',
  'عدد الجوائز والمراكز المحققة في المسابقات',
  'نسبة الطلاب الموهوبين المكتشفين والمرعيين',
  'نسبة الطلاب المسجلين في العمل التطوعي',
  'تنفيذ برامج تعزيز القيم والهوية الوطنية',
  'تنفيذ برامج الصحة واللياقة البدنية',
  'مشاركة الأسرة والمجتمع في الأنشطة المدرسية',
  'رضا الطلاب عن الأنشطة والبرامج المدرسية',
];

/* ================= ميول الطلاب ================= */
export function interestsAnalysis(state, subs) {
  const surveys = (subs || []).filter(s => s.kind === 'survey');
  const demand = Object.fromEntries(DOMAINS.map(d => [d.id, 0]));
  const acts = {}, times = {};
  surveys.forEach(s => {
    (s.data.domains || []).forEach(d => { if (d in demand) demand[d]++; });
    (s.data.activities || []).forEach(a => { acts[a] = (acts[a] || 0) + 1; });
    if (s.data.time) times[s.data.time] = (times[s.data.time] || 0) + 1;
  });
  const totalDemand = Object.values(demand).reduce((a, b) => a + b, 0) || 1;
  const progs = (state.programs || []);
  const totalProgs = progs.length || 1;
  const rows = DOMAINS.map(d => {
    const demandPct = demand[d.id] / totalDemand * 100;
    const planPct = progs.filter(p => p.domain === d.id).length / totalProgs * 100;
    return { ...d, votes: demand[d.id], demandPct, planPct, gap: demandPct - planPct };
  });
  return { count: surveys.length, rows, acts: Object.entries(acts).sort((a, b) => b[1] - a[1]), times: Object.entries(times).sort((a, b) => b[1] - a[1]) };
}

export const SURVEY_ACTIVITIES = {
  cit: ['التطوع', 'الإذاعة المدرسية', 'القيادة الطلابية', 'السلامة المرورية'],
  sci: ['الروبوت', 'البرمجة', 'التجارب العلمية', 'الفلك'],
  cul: ['الرسم', 'الخط العربي', 'المسرح', 'القراءة', 'الإلقاء', 'التصوير'],
  sco: ['المخيمات', 'المهارات الكشفية', 'خدمة المجتمع'],
  spo: ['كرة القدم', 'كرة السلة', 'الجري', 'الشطرنج', 'الإسعافات الأولية'],
  day: ['تزيين المناسبات', 'الأناشيد', 'المسابقات'],
};
export const SURVEY_TIMES = ['حصة النشاط', 'الاستراحة', 'بعد نهاية اليوم الدراسي'];

export const TALENT_PHASES = [
  { id: 'discovered', name: 'مكتشف' },
  { id: 'enrichment', name: 'برنامج إثرائي' },
  { id: 'competition', name: 'مسابقة' },
  { id: 'achievement', name: 'إنجاز' },
];

export const COMP_LEVELS = ['مدرسي', 'إدارة تعليم', 'منطقة', 'وطني', 'دولي'];

export const stageNames = (stages = []) => stages.map(s => STAGE[s]?.short).filter(Boolean).join(' و');

export function defaultState() {
  return {
    settings: null,
    programs: [],
    supervisors: {},
    teachers: [],
    talents: [],
    competitions: [],
    council: { formedDate: null, members: [], meetings: [] },
    handledSubs: [],
    dismissed: [],
    targets: {},
  };
}
