// أدوات التاريخ الهجري (أم القرى) والأرقام العربية
const LOCALE = 'ar-SA-u-ca-islamic-umalqura-nu-arab';
const toDate = iso => new Date(iso + 'T12:00:00Z');
const fmt = opts => new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', ...opts });

const fDay = fmt({ day: 'numeric' }), fMonth = fmt({ month: 'long' }), fYear = fmt({ year: 'numeric' }), fWeekday = fmt({ weekday: 'long' });
const fParts = fmt({ day: 'numeric', month: 'numeric', year: 'numeric' });

const clean = s => s.replace(/\s?هـ$/, '').trim();

export const num = n => (n ?? '').toLocaleString('ar-SA-u-nu-arab', { useGrouping: false });
export const pct = n => num(Math.round(n)) + '٪';

export function hDay(iso) { return clean(fDay.format(toDate(iso))); }
export function hMonth(iso) { return fMonth.format(toDate(iso)); }
export function hYear(iso) { return clean(fYear.format(toDate(iso))); }
export function weekday(iso) { return fWeekday.format(toDate(iso)); }

/** الاثنين ٢٥ ربيع الأول ١٤٤٨هـ */
export function hFull(iso, { withDay = true, withYear = true } = {}) {
  if (!iso) return '';
  const s = `${hDay(iso)} ${hMonth(iso)}` + (withYear ? ` ${hYear(iso)}هـ` : '');
  return withDay ? `${weekday(iso)} ${s}` : s;
}
/** ٢٥/٣/١٤٤٨هـ */
export function hShort(iso) {
  if (!iso) return '';
  const p = Object.fromEntries(fParts.formatToParts(toDate(iso)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${clean(p.year)}هـ`;
}
/** مفتاح الشهر الهجري الرقمي (لترتيب المتابعة الشهرية) */
export function hMonthKey(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(toDate(iso)).map(x => [x.type, x.value]));
  return `${parseInt(p.year)}-${String(p.month).padStart(2, '0')}`;
}
/** نطاق أسبوع: ٢٤ - ٢٨ ربيع الأول ١٤٤٨هـ */
export function hRange(fromIso, toIso) {
  const m1 = hMonth(fromIso), m2 = hMonth(toIso);
  if (m1 === m2) return `${hDay(fromIso)} - ${hDay(toIso)} ${m2} ${hYear(toIso)}هـ`;
  return `${hDay(fromIso)} ${m1} - ${hDay(toIso)} ${m2} ${hYear(toIso)}هـ`;
}

export function addDays(iso, n) {
  const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function todayIso() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);
}
export function dow(iso) { return toDate(iso).getUTCDay(); } // 0 = الأحد
export function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }
