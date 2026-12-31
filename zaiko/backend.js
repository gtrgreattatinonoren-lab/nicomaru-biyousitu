// データの保存(Firebase)とレシートの読み取り(Gemini)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, collection, doc, query, where, orderBy, limit, getDocs, getDoc, onSnapshot, runTransaction, connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './config.js';

export const configured = !!firebaseConfig.apiKey;
let db, auth;
if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  if (firebaseConfig.emulator) { // 開発時のテスト用
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}
const item = id => doc(db, 'items', id);
const round = n => Math.round(n * 100) / 100;
const added = (d, n) => { const qty = Math.max(0, round((Number(d.qty) || 0) + n)); return qty ? { qty } : { qty, exp: '' }; };

export const onUser = f => onAuthStateChanged(auth, f);
export const login = (mail, pw) => signInWithEmailAndPassword(auth, mail, pw);
export const logout = () => signOut(auth);
export const newId = () => doc(collection(db, 'items')).id;

export const watchItems = (f, err) => onSnapshot(collection(db, 'items'), { includeMetadataChanges: true }, f, err);
export const watchReceipts = (f, err) => onSnapshot(query(collection(db, 'receipts'), orderBy('at', 'desc'), limit(20)), f, err);

// 書き込みはすべてトランザクション。家族が同時に操作しても数が消えない。
export const createItem = (id, d) => runTransaction(db, async t => {
  t.set(item(id), { min: 0, place: '', exp: '', aliases: [], ...d, updatedAt: Date.now() });
});
export const changeItem = (id, fn) => runTransaction(db, async t => {
  const s = await t.get(item(id));
  if (!s.exists()) throw { code: 'gone' };
  const p = { ...fn(s.data()), updatedAt: Date.now() };
  t.update(item(id), p);
  return { ...s.data(), ...p };
});
export const addQty = (id, n) => changeItem(id, d => added(d, n));
export const removeItem = id => runTransaction(db, async t => { t.delete(item(id)); });

export const alreadyTaken = async key => (await getDocs(query(collection(db, 'receipts'), where('key', '==', key)))).docs.some(s => !s.data().undone);

// レシート1枚分を「全部入る」か「何も入らない」かのどちらかで保存する。
export const saveReceipt = (id, head, jobs) => runTransaction(db, async t => {
  const rref = doc(db, 'receipts', id);
  if ((await t.get(rref)).exists()) return; // 同じ保存のやり直しで二重に増やさない
  const old = await Promise.all(jobs.map(j => t.get(item(j.id))));
  jobs.forEach((j, i) => {
    const d = old[i].exists() ? old[i].data() : null, now = Date.now();
    if (d) t.update(item(j.id), { ...added(d, j.qty), aliases: [...new Set([...(d.aliases || []), ...j.raws])].slice(-30), updatedAt: now });
    else t.set(item(j.id), { name: j.name, cat: j.cat, unit: j.unit, qty: j.qty, min: 0, place: '', exp: '', aliases: j.raws.slice(0, 30), ask: !!j.ask, updatedAt: now });
  });
  t.set(rref, { ...head, at: Date.now(), undone: false, lines: jobs.map(j => ({ id: j.id, name: j.name, qty: j.qty })) });
});
export const undoReceipt = (id, now) => runTransaction(db, async t => {
  const rref = doc(db, 'receipts', id), r = await t.get(rref);
  if (!r.exists() || r.data().undone) return 0;
  const lines = r.data().lines.map(l => ({ ...l, id: now(l.id) })), old = await Promise.all(lines.map(l => t.get(item(l.id))));
  const sum = new Map(); // 統合で同じ品になった行は、まとめて引く
  lines.forEach((l, i) => { if (old[i].exists()) sum.set(l.id, { d: old[i].data(), n: (sum.get(l.id)?.n || 0) + l.qty }); });
  sum.forEach(({ d, n }, k) => t.update(item(k), { ...added(d, -n), updatedAt: Date.now() }));
  t.update(rref, { undone: true });
  return old.filter(s => !s.exists()).length;
});

// ---- 商品名の辞書(names.json は Claude Code が起動時に調べて更新する) ----
export const getNames = async () => { const r = await fetch('names.json', { cache: 'no-cache' }); if (!r.ok) throw { code: 'network' }; return r.json(); };
// 調べてほしい商品の表記だけを、ログインなしで読める場所に置く(個数・店名・日付は入れない)
export const publishAsk = async names => {
  const ref = doc(db, 'public', 'ask'), old = (await getDoc(ref)).data()?.names || [];
  if (JSON.stringify(old) !== JSON.stringify(names)) await runTransaction(db, async t => { t.set(ref, { names }); });
};
// 名前が分かった品を直す。同じ名前の品があれば、数を足して1つにまとめる。
export const settle = (id, name, cat, into) => runTransaction(db, async t => {
  const s = await t.get(item(id)), to = into && await t.get(item(into));
  if (!s.exists() || !s.data().ask) return false;
  const d = s.data(), updatedAt = Date.now();
  if (to?.exists()) {
    const o = to.data(), exp = [o.exp, d.exp].filter(Boolean).sort()[0] || '';
    t.update(item(into), { qty: round((Number(o.qty) || 0) + (Number(d.qty) || 0)), exp, aliases: [...new Set([...(o.aliases || []), ...(d.aliases || [])])].slice(-30), merged: [...(o.merged || []), ...(d.merged || []), id], updatedAt });
    t.delete(item(id));
  } else t.update(item(id), { ...(name && { name, cat }), ask: false, updatedAt });
  return true;
});

const keyRef = () => doc(db, 'settings', 'gemini');
export const getKey = async () => (await getDoc(keyRef())).data()?.key || '';
export const setKey = key => runTransaction(db, async t => { t.set(keyRef(), { key }); });

// ---- Gemini ----
const API = 'https://generativelanguage.googleapis.com/v1beta/';
async function toPart(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw { code: 'image' }; }
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return { inlineData: { mimeType: 'image/jpeg', data: c.toDataURL('image/jpeg', .85).split(',')[1] } };
}
async function api(path, key, signal, body) {
  let r;
  try {
    r = await fetch(API + path, { method: body ? 'POST' : 'GET', signal, headers: { 'x-goog-api-key': key, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch (e) { throw { code: signal.aborted ? 'cancelled' : 'network' }; }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const m = JSON.stringify(j.error || '');
  throw { code: /API_KEY|api key/i.test(m) || r.status === 401 || r.status === 403 ? 'key' : r.status === 429 ? 'limit' : r.status === 404 ? 'model' : r.status >= 500 ? 'server' : 'request', detail: j.error?.message };
}
// モデル名は頻繁に変わるため、使えるものをその場で調べ、新しい Flash から順に試す。
async function models(key, signal) {
  const list = (await api('models?pageSize=1000', key, signal)).models || [];
  return list.filter(m => m.supportedGenerationMethods?.includes('generateContent'))
    .map(m => /^models\/gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(m.name)).filter(Boolean)
    .sort((a, b) => b[1] - a[1] || (a[2] ? 1 : 0) - (b[2] ? 1 : 0)).map(m => m[0]);
}
export const checkKey = async key => { if (!(await models(key, new AbortController().signal)).length) throw { code: 'model' }; };
export async function readReceipt(prompt, files, signal) {
  const key = await getKey();
  if (!key) throw { code: 'nokey' };
  const parts = [];
  for (const f of files) parts.push(await toPart(f));
  const body = { contents: [{ role: 'user', parts: [...parts, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } };
  return (await ask(key, (await models(key, signal)).slice(0, 4), body, signal)).json;
}
// 使えるモデルが見つかるまで順に試し、答えの JSON を返す。
async function ask(key, list, body, signal) {
  let last = { code: 'model' };
  for (const m of list) {
    try {
      const c = (await api(m + ':generateContent', key, signal, body)).candidates?.[0];
      const text = (c?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      try {
        return { json: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), suggest: c.groundingMetadata?.searchEntryPoint?.renderedContent || '' };
      } catch { throw { code: 'json' }; }
    } catch (e) {
      last = e;
      if (!['limit', 'model', 'server'].includes(e.code)) throw e;
    }
  }
  throw last;
}
// 略されて分からない商品名を Google 検索つきで調べる。
// 検索は、無料プランでは新しいモデルで使えないことがあるため、2系のモデルから試す。
export async function searchNames(prompt, signal) {
  const key = await getKey(), all = await models(key, signal), old = all.filter(m => /gemini-2/.test(m));
  return ask(key, [...old, ...all.filter(m => !old.includes(m))].slice(0, 3), { contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ googleSearch: {} }] }, signal);
}
