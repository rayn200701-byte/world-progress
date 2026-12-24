/* 持續追蹤的資料層。
   資料庫集合：
     observations/{id}  { target:'t:llm'|'s:s1', date, note, stage?, ev, srcName, srcUrl, created }
     briefs/{id}        與 WP.briefs 相同結構，可由排程寫入
     data/users/{uid}/{id}  { target }  個人追蹤清單（私人）
   連不上資料庫時，網站仍可完整閱讀，只是不能儲存。
   不在 claude.ai 上開啟時（例如 GitHub Pages），改存在瀏覽器的 localStorage，只有這台裝置看得到。 */
function localDb() {
  const K = 'wp-data', subs = []; let d;
  try { localStorage.setItem(K+'-test', '1'); localStorage.removeItem(K+'-test'); } catch (e) { return null; }
  const read = () => { try { d = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { d = {}; } };
  const docs = p => ({ docs: Object.keys(d).filter(k => k.startsWith(p+'/') && !k.slice(p.length+1).includes('/')).map(k => ({ id: k.slice(p.length+1), data: () => d[k] })) });
  const fire = () => subs.forEach(([p, f]) => f(docs(p)));
  const change = fn => { read(); fn(); localStorage.setItem(K, JSON.stringify(d)); fire(); };
  read(); addEventListener('storage', e => { if (e.key === K) { read(); fire(); } });
  return { collection: p => ({ onSnapshot(f) { subs.push([p, f]); f(docs(p)); } }), doc: p => ({ set: async v => change(() => { d[p] = v; }), delete: async () => change(() => { delete d[p]; }) }) };
}
/* 一般瀏覽器的下載 */
const fileSave = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };
const Store = {
  db: null, local: false, dl: null, uid: null, ready: false, obs: [], briefs: [], watch: new Set(), subs: [],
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
      if (this.uid) this.db.collection('data/users/' + this.uid).onSnapshot(s => { this.watch = new Set(s.docs.map(d => d.data().target)); this.emit(); }, () => {});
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
  }
};
/* 有新的觀察紀錄時，以最新紀錄的階段為準 */
function stageOf(t) { const o = Store.of('t:' + t.id).find(x => x.stage >= 1 && x.stage <= 6); return o ? +o.stage : t.stage; }
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
