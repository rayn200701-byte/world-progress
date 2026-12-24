/* 持續追蹤的資料層。
   資料庫集合：
     observations/{id}  { target:'t:llm'|'s:s1', date, note, stage?, ev, srcName, srcUrl, created }
     briefs/{id}        與 WP.briefs 相同結構，可由排程寫入
     data/users/{uid}/{id}  個人資料（私人）。收藏 { target }；路線 { kind:'route', name, path, note, at }；筆記 { kind:'note', target, text, at }
   連不上資料庫時，網站仍可完整閱讀，只是不能儲存。
   不在 claude.ai 上開啟時（例如 GitHub Pages），改存在瀏覽器的 localStorage，只有這台裝置看得到。 */
function localDb() {
  const K = 'wp-data', subs = []; let d;
  try { localStorage.setItem(K+'-test', '1'); localStorage.removeItem(K+'-test'); } catch (e) { return null; }
  const read = () => { try { d = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { try { localStorage.setItem(K+'-broken', localStorage.getItem(K)); } catch (x) {} d = {}; } };
  const docs = p => ({ docs: Object.keys(d).filter(k => k.startsWith(p+'/') && !k.slice(p.length+1).includes('/')).map(k => ({ id: k.slice(p.length+1), data: () => d[k] })) });
  const fire = () => subs.forEach(([p, f]) => f(docs(p)));
  const change = fn => { read(); fn(); localStorage.setItem(K, JSON.stringify(d)); fire(); };
  read(); addEventListener('storage', e => { if (e.key === K) { read(); fire(); } });
  return { collection: p => ({ onSnapshot(f) { subs.push([p, f]); f(docs(p)); } }), doc: p => ({ set: async v => change(() => { d[p] = v; }), delete: async () => change(() => { delete d[p]; }) }) };
}
/* 一般瀏覽器的下載 */
const fileSave = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };
const Store = {
  db: null, local: false, dl: null, uid: null, ready: false, obs: [], briefs: [], watch: new Set(), routes: [], notes: [], subs: [], pending: null,
  on(f) { this.subs.push(f); }, emit() { this.subs.forEach(f => f()); },
  async init() {
    const c = window.claude, out = !c || !c.use;
    if (out) { this.db = localDb(); this.local = !!this.db; this.dl = fileSave; }
    else c.use('downloads').then(d => { this.dl = d; this.emit(); }).catch(() => {});
    try {
      if (!out) this.db = await c.use('db'); this.ready = true;
      if (!this.db) return this.emit();
      this.db.collection('observations').onSnapshot(s => { this.obs = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.date < b.date ? 1 : -1); this.emit(); }, () => {});
      this.db.collection('briefs').onSnapshot(s => { this.briefs = s.docs.map(d => ({ ...d.data(), id: d.id })); this.emit(); }, () => {});
      const u = out ? null : await c.use('user'); this.uid = out ? 'local' : u ? await u.id() : null;
      if (this.uid) this.db.collection('data/users/' + this.uid).onSnapshot(s => { const l = s.docs.map(d => ({ ...d.data(), id:d.id })), at = (a, b) => (a.at || '') < (b.at || '') ? 1 : -1; this.watch = new Set(l.filter(x => !x.kind && x.target).map(x => x.target)); this.routes = l.filter(x => x.kind === 'route' && Array.isArray(x.path)).sort(at); this.notes = l.filter(x => x.kind === 'note' && x.text).sort(at); this.daily(); this.emit(); }, () => {});
      this.emit();
    } catch (e) { this.ready = true; this.emit(); }
  },
  of(target) { return this.obs.filter(o => o.target === target); },
  async add(o) { await this.db.doc('observations/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).set(o); },
  async del(id) { await this.db.doc('observations/' + id).delete(); },
  async toggle(target) {
    if (!this.db || !this.uid) throw new Error('offline');
    const p = 'data/users/' + this.uid + '/' + target.replace(':', '-');
    this.watch.has(target) ? await this.db.doc(p).delete() : await this.db.doc(p).set({ target });
  },
  /* 個人資料：路線與筆記 */
  mine(id) { if (!this.db || !this.uid) throw new Error('offline'); return this.db.doc('data/users/' + this.uid + '/' + id); },
  async put(id, v) { await this.mine(id).set(v); }, async drop(id) { await this.mine(id).delete(); },
  /* 匯出、匯入、備份。匯入只合併：收藏取聯集，路線與筆記以較新的為準 */
  dump() { const cut = ({ id, kind, ...r }) => ({ id, ...r }); return { app:'world-progress', format:3, exported:new Date().toISOString(), watch:[...this.watch], routes:this.routes.map(cut), notes:this.notes.map(cut), observations:this.obs }; },
  count(d) { return ['watch','routes','notes','observations'].reduce((a, k) => a+(d[k]?.length || 0), 0); },
  check(j) {
    if (!j || typeof j !== 'object' || !['watch','routes','notes','observations'].some(k => Array.isArray(j[k]))) throw new Error('format');
    const S = (v, n) => String(v ?? '').slice(0, n), has = t => typeof t === 'string' && /^[dts]:[a-z0-9]+$/.test(t) && !!(t[0] === 'd' ? dom(t.slice(2)) : t[0] === 't' ? T(t.slice(2)) : by(WP.signals, t.slice(2))), idOk = i => /^[a-z0-9-]{1,60}$/i.test(i || ''); let skipped = 0;
    const l = (k, ok, f) => (Array.isArray(j[k]) ? j[k] : []).filter(x => { const y = !!x && ok(x); if (!y) skipped++; return y; }).map(f);
    return { watch:l('watch', has, x => x), routes:l('routes', r => idOk(r.id) && Array.isArray(r.path), r => ({ id:r.id, name:S(r.name, 60), path:r.path.filter(i => T(i)), note:S(r.note, 1200), at:S(r.at, 30) })), notes:l('notes', n => idOk(n.id) && has(n.target) && n.text, n => ({ id:n.id, target:n.target, text:S(n.text, 4000), at:S(n.at, 30) })),
      observations:l('observations', o => idOk(o.id) && has(o.target) && /^\d{4}-\d\d-\d\d$/.test(o.date), o => ({ id:o.id, target:o.target, date:o.date, note:S(o.note, 600), stage:o.stage >= 1 && o.stage <= 6 ? +o.stage : null, ev:'ABCD'.includes(o.ev) ? o.ev : 'B', ...(WP.proofs[o.proof] ? { proof:o.proof } : {}), ...(WP.uses[o.use] ? { use:String(o.use) } : {}), ...('ABCD'.includes(o.cls) && o.cls ? { cls:o.cls } : {}), srcName:S(o.srcName, 120), srcUrl:S(o.srcUrl, 500), created:S(o.created, 30) })), skipped };
  },
  async merge(d) {
    let ok = 0, fail = 0; const run = async f => { try { await f(); ok++; } catch (e) { fail++; } }; if (!this.db || !this.uid) throw new Error('offline');
    for (const t of d.watch) if (!this.watch.has(t)) await run(() => this.mine(t.replace(':', '-')).set({ target:t }));
    for (const [k, l] of [['route', d.routes], ['note', d.notes]]) for (const { id, ...x } of l) { const o = this[k+'s'].find(y => y.id === id); if (!o || (o.at || '') < (x.at || '')) await run(() => this.put(id, { kind:k, ...x })); }
    for (const { id, ...o } of d.observations) if (!this.obs.some(x => x.id === id)) await run(() => this.db.doc('observations/' + id).set(o));
    return { ok, fail };
  },
  backups() { try { const l = JSON.parse(localStorage.getItem('wp-backups')); return Array.isArray(l) ? l : []; } catch (e) { return []; } },
  backup(why) { const data = this.dump(); if (!this.count(data)) return; try { localStorage.setItem('wp-backups', JSON.stringify([{ at:Date.now(), why, data }, ...this.backups()].slice(0, 5))); } catch (e) {} },
  daily() { const l = this.backups(); if (!l.some(b => new Date(b.at).toDateString() === new Date().toDateString())) this.backup('daily'); }
};
/* 有新的觀察紀錄時，以最新紀錄的階段為準 */
function stageOf(t) { const o = Store.of('t:' + t.id).find(x => x.stage >= 1 && x.stage <= 6); return o ? +o.stage : t.stage; }
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
