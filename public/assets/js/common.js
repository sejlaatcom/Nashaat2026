// أدوات مشتركة بين شاشات الأداة
import { S, photoUrl } from './store.js';
import { terms, gw, weekOf, stageNames } from './plan.js';
import { DOMAIN } from './data/domains.js';
import { html, raw, icon } from './ui.js';
import { hFull, todayIso } from './hijri.js';

export const T = () => terms(S.state?.settings || {});
export const G = s => gw(s, T());
export const ctx = () => ({ state: S.state, subs: S.subs, t: T(), photo: photoUrl });
export const go = h => { location.hash = h; };
let selSem = null;
export const sem = () => selSem || currentSemester();
export const setSem = n => { selSem = n; };
export function currentSemester() {
  const s = S.state?.settings;
  if (!s) return 1;
  return (weekOf(s.calendar, 2, todayIso()) || todayIso() > '2027-01-01') ? 2 : 1;
}

export const KIND_NAME = { program: 'برنامج', activity: 'نشاط لاصفي', occasion: 'يوم ومناسبة' };

export function domainChip(id) {
  const d = DOMAIN[id];
  return d ? html`<span class="chip" style="background:${d.soft};color:${d.color}">${d.name}</span>` : '';
}
export function statusChip(p) {
  if (p.status === 'done') return html`<span class="chip ok">${icon('check')} نُفّذ</span>`;
  if (p.date < todayIso()) return html`<span class="chip bad">فات موعده</span>`;
  if (p.date === todayIso()) return html`<span class="chip warn">اليوم</span>`;
  return html`<span class="chip gray">قادم</span>`;
}

export function programItem(p) {
  const d = DOMAIN[p.domain];
  return html`<div class="list-item ${p.kind === 'activity' ? 'dashed' : ''}" style="--dc:${d?.color}" data-go="#/p/${p.id}">
    <div class="grow"><div class="t">${p.title}</div>
    <div class="meta">${p.kind === 'activity' ? html`<span class="chip">نشاط لاصفي</span>` : domainChip(p.domain)}
      <span>${hFull(p.date, { withYear: false })}</span><span>· ${p.time}</span>${(S.state.settings.stages || []).length > 1 ? html`<span>· ${stageNames(p.stages)}</span>` : ''}</div></div>
    ${statusChip(p)}</div>`;
}

export const empty = (msg, extra = '') => html`<div class="empty">${msg}${extra}</div>`;
