// الاتصال بالخادم ومزامنة البيانات بين الأجهزة
import { defaultState } from './plan.js';

const API = new URL('api/index.php', document.baseURI).href;
const LS = k => 'nashaat.' + k;
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(LS(k))); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(LS(k)); } catch { } },
};

export const S = {
  token: ls.get('token'),
  state: null, version: 0, pub: null, share: null, expires: null, orders: [],
  subs: [], syncStatus: 'ok', listeners: new Set(),
};

export class ApiError extends Error { constructor(msg, status, data) { super(msg); this.status = status; this.data = data; } }

export async function api(r, { method = 'GET', body, query = {}, form } = {}) {
  const u = new URL(API);
  u.searchParams.set('r', r);
  for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  const headers = {};
  if (S.token) headers.Authorization = 'Bearer ' + S.token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(u, { method, headers, body: form || (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch { throw new ApiError('تعذر الاتصال بالإنترنت', 0); }
  let data = {};
  try { data = await res.json(); } catch { }
  if (!res.ok) {
    if (res.status === 401 && r !== 'login') { logoutLocal(); location.hash = '#/login'; }
    throw new ApiError(data.error || 'حدث خطأ', res.status, data);
  }
  return data;
}

export const photoUrl = id => `${API}?r=photo&id=${encodeURIComponent(id)}&k=${encodeURIComponent(S.token || '')}`;

export function onChange(fn) { S.listeners.add(fn); return () => S.listeners.delete(fn); }
const emit = (what) => S.listeners.forEach(fn => fn(what));

export async function login(order, pin) {
  const d = await api('login', { method: 'POST', body: { order, pin } });
  if (d.token) { S.token = d.token; ls.set('token', d.token); }
  return d;
}
export function logoutLocal() { S.token = null; S.state = null; ls.del('token'); ls.del('cache'); }
export async function logout() { try { await api('logout', { method: 'POST' }); } catch { } logoutLocal(); }

export async function load() {
  const cached = ls.get('cache');
  if (cached && !S.state) { Object.assign(S, cached); }
  const d = await api('state');
  S.state = { ...defaultState(), ...(d.state || {}) };
  S.version = d.version; S.pub = d.pub; S.share = d.share; S.expires = d.expires; S.orders = d.orders || [];
  const subs = await api('subs', { query: { since: 0 } });
  S.subs = subs.subs;
  cache();
  return S;
}
function cache() { ls.set('cache', { state: S.state, version: S.version, pub: S.pub, share: S.share, expires: S.expires, subs: S.subs }); }

export async function refreshSubs() {
  const last = S.subs.reduce((m, s) => Math.max(m, s.id), 0);
  const d = await api('subs', { query: { since: last } });
  if (d.subs.length) { S.subs.push(...d.subs); cache(); emit('subs'); }
  return d.subs.length;
}

let timer = null, saving = false, pending = false;
function setSync(s) { S.syncStatus = s; document.querySelectorAll('.sync').forEach(el => { el.className = 'sync ' + (s === 'ok' ? '' : s); el.textContent = s === 'saving' ? 'جارٍ الحفظ…' : s === 'err' ? 'غير محفوظ — سيعاد المحاولة' : 'محفوظ'; }); }

/** تعديل البيانات ثم الحفظ التلقائي */
export function mutate(fn, { render = true } = {}) {
  fn(S.state);
  cache();
  if (render) emit('state');
  scheduleSave();
}
export function scheduleSave(delay = 700) {
  setSync('saving');
  clearTimeout(timer);
  timer = setTimeout(save, delay);
}
async function save() {
  if (saving) { pending = true; return; }
  saving = true;
  try {
    const d = await api('state', { method: 'PUT', body: { state: S.state, version: S.version } });
    S.version = d.version; cache(); setSync('ok');
  } catch (e) {
    if (e.status === 409) {
      S.state = { ...defaultState(), ...(e.data.state || {}) }; S.version = e.data.version; cache();
      emit('state'); setSync('ok');
      emit('conflict');
    } else { setSync('err'); setTimeout(() => scheduleSave(0), 8000); }
  } finally {
    saving = false;
    if (pending) { pending = false; scheduleSave(0); }
  }
}
window.addEventListener('beforeunload', e => { if (S.syncStatus !== 'ok') { e.preventDefault(); e.returnValue = ''; } });

/** تحديث البيانات عند العودة للتبويب (مزامنة بين الجوال والكمبيوتر) */
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !S.token || !S.state || S.syncStatus !== 'ok') return;
  try {
    const d = await api('state');
    if (d.version !== S.version) { S.state = { ...defaultState(), ...(d.state || {}) }; S.version = d.version; S.share = d.share; cache(); emit('state'); }
    await refreshSubs();
  } catch { }
});

export async function uploadPhoto(blob, programId) {
  const f = new FormData();
  f.append('file', blob, 'photo.jpg');
  f.append('program', programId);
  return (await api('photo', { method: 'POST', form: f })).id;
}
export const deletePhoto = id => api('photo', { method: 'DELETE', query: { id } }).catch(() => { });
export const deleteSub = async id => { await api('subs', { method: 'DELETE', query: { id } }); S.subs = S.subs.filter(s => s.id !== id); cache(); emit('subs'); };
export async function createShare() { const d = await api('share', { method: 'POST' }); S.share = d.share; cache(); return d.share; }
export async function revokeShare() { await api('share', { method: 'DELETE' }); S.share = null; cache(); }

export const baseUrl = () => new URL('.', document.baseURI).href;
export const qrUrl = pid => `${baseUrl()}p.html?a=${S.pub}&p=${encodeURIComponent(pid)}`;
export const surveyUrl = () => `${baseUrl()}p.html?a=${S.pub}&s=1`;
export const shareUrl = () => S.share ? `${baseUrl()}p.html?v=${S.share}` : null;
