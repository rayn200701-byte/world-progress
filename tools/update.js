#!/usr/bin/env node
/* 資料維護工具。只收集與提醒，不改動任何人工判斷過的資料，結果寫進 data/live.js。
   用法：
     node tools/update.js                 全部執行
     node tools/update.js retract links   只做指定的項目，其餘沿用上次結果
   項目：retract 撤稿、links 來源網址、papers 新論文候選、counts 論文數重新統計
   它不會：判斷什麼是突破、修改證據狀態、新增或刪除主題與關聯。這些列在「建議人工複核」 */
const fs = require('fs'), path = require('path'), out = path.join(__dirname, '../data/live.js');
const { W, Rules, ctx } = require('./check.js');
const ALL = ['retract','links','papers','counts'], want = process.argv.slice(2).filter(x => ALL.includes(x)), todo = want.length ? want : ALL;
const now = new Date(), day = d => d.toISOString().slice(0, 10), ago = n => day(new Date(now-n*864e5)), sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'world-progress-check/2.0 (https://github.com/rayn200701-byte/world-progress)', API = 'https://api.openalex.org/works?', F = W.frontier;
const live = ctx.WP.live || {}, errors = [];
const get = async (u, n = 5) => { let e; for (let i = 0; i < n; i++) try { const r = await fetch(u, { headers:{ 'User-Agent':UA }, signal:AbortSignal.timeout(40000) }); if (r.ok) return await r.json(); e = r.status; if (r.status < 429 && r.status !== 408) break; await sleep(2500*(i+1)); } catch (x) { e = x.cause?.code || x.name; await sleep(1500*(i+1)); } throw new Error(String(e)); };
const pool = async (l, n, f) => { const o = []; let i = 0; await Promise.all(Array.from({ length:n }, async () => { while (i < l.length) { const k = i++; o[k] = await f(l[k]).catch(e => { errors.push(`${Array.isArray(l[k]) ? l[k][0] : l[k]}：${e.message}`); return null; }); } })); return o; };
const part = (ran, extra) => ({ ran, ...extra });
const job = {
  /* 代表論文與關聯來源有沒有被撤稿 */
  async retract() { const ids = Object.entries(W.refMeta).filter(([, m]) => m[2]), found = []; let checked = 0; for (let i = 0; i < ids.length; i += 50) { const s = ids.slice(i, i+50), r = await get(`${API}filter=ids.openalex:${s.map(x => x[1][2]).join('|')}&per-page=50&select=id,is_retracted`); checked += r.results.length; r.results.filter(x => x.is_retracted).forEach(x => found.push(s.find(y => x.id.endsWith('/'+y[1][2]))[0])); } return part(day(now), { checked, total:ids.length, found }); },
  /* 來源網址還能不能打開。403、429 與逾時多半是網站擋自動程式，不能算失效 */
  async links() { const L = Object.entries(W.sources), o = await pool(L, 6, async ([k, s]) => { let last = 0; for (let i = 0; i < 2; i++) try { const r = await fetch(s[1], { redirect:'follow', signal:AbortSignal.timeout(25000), headers:{ 'User-Agent':'Mozilla/5.0 (compatible; '+UA+')', Accept:'text/html,*/*' } }); r.body?.cancel?.(); last = r.status; const a = new URL(s[1]), b = new URL(r.url); if (r.ok) return [k, a.pathname.length > 1 && b.pathname.length <= 1 ? 'home' : 'ok', r.status]; if (r.status === 404 || r.status === 410) return [k, 'dead', r.status]; await sleep(1500); } catch (e) { last = e.cause?.code || e.name; if (last === 'ENOTFOUND') return [k, 'dead', last]; await sleep(1500); } return [k, 'unsure', last]; }); const c = { ok:0, home:0, dead:0, unsure:0 }; o.forEach(x => x && c[x[1]]++); if (c.ok < L.length*.2) throw new Error(`只有 ${c.ok} 個網址可讀，可能是執行環境不能連外，結果不採用`); return part(day(now), { count:c, bad:o.filter(x => x && x[1] !== 'ok') }); },
  /* 新論文候選：近 120 天的整合研究，以及一年內被引用最多的。只看標題比對，沒有人讀過 */
  async papers() { const sel = '&per-page=3&select=id,doi,title,publication_date,type,cited_by_count', o = {}, base = q => `is_retracted:false,primary_location.source.type:journal|conference,type:article|review,to_publication_date:${day(now)},title.search:${q}`; await pool(Object.entries(F.topics), 4, async ([id, f]) => { const q = encodeURIComponent(f[0]), a = await get(`${API}filter=${base(q)},from_publication_date:${ago(120)},title.search:${encodeURIComponent('"systematic review" OR "meta-analysis"')}&sort=publication_date:desc${sel}`), b = await get(`${API}filter=${base(q)},from_publication_date:${ago(365)}&sort=cited_by_count:desc${sel}`); const row = (x, k) => [k, String(x.title || '').replace(/<[^>]+>/g, '').slice(0, 180), x.publication_date, (x.doi || x.id).replace('https://doi.org/', ''), x.cited_by_count]; const l = [...a.results.slice(0, 1).map(x => row(x, 'sr')), ...b.results.filter(x => x.cited_by_count >= 10).slice(0, 2).map(x => row(x, 'cited'))].filter(x => x[1]); if (l.length) o[id] = l; }); return part(day(now), { topics:o, n:Object.values(o).flat().length }); },
  /* 重新統計論文數，看熱度的分類有沒有改變。只提醒，不覆蓋 data/frontier.js */
  async counts() { const [y0, y1] = F.years, [a] = [await get(`${API}filter=${F.filter}&group_by=publication_year`)], yr = r => { const m = Object.fromEntries(r.group_by.map(g => [g.key, g.count])); return Array.from({ length:y1-y0+1 }, (_, i) => m[y0+i] || 0); }, all = yr(a), T = {}; await pool(Object.entries(F.topics), 4, async ([id, f]) => { T[id] = yr(await get(`${API}filter=${F.filter},${f[2].m === 't' ? 'title' : 'title_and_abstract'}.search:${encodeURIComponent(f[0])}&group_by=publication_year`)); }); const W2 = { frontier:{ ...F, all, topics:Object.fromEntries(Object.entries(T).map(([k, c]) => [k, ['', c]])) } }; const moved = Object.keys(T).map(id => [id, Rules.heat(W, id).k, Rules.heat(W2, id).k, +Rules.heat(W2, id).r.toFixed(2)]).filter(x => x[1] !== x[2]); return part(day(now), { checked:Object.keys(T).length, moved }); }
};
(async () => {
  const res = { ...live, by:process.env.GITHUB_ACTIONS ? (process.env.GITHUB_EVENT_NAME === 'schedule' ? '排程自動執行' : 'GitHub Actions，由人或更新程式觸發') : '在電腦上手動執行', ran:now.toISOString().slice(0, 16)+'Z', did:todo };
  for (const k of todo) try { res[k] = await job[k](); console.log(k, JSON.stringify(res[k]).slice(0, 240)); } catch (e) { errors.push(`${k}：${e.message}`); console.log(k, '沒有完成：', e.message); }
  /* 建議人工複核：由結果推出，不會自動改資料 */
  const tn = id => W.tech.find(t => t.id === id)?.name || id, tip = [];
  (res.retract?.found || []).forEach(r => tip.push(['retract', r, `代表論文被撤稿：${W.refs[r]?.[0]}`]));
  (res.links?.bad || []).filter(x => x[1] === 'dead' || x[1] === 'home').forEach(x => tip.push(['link', x[0], `${W.sources[x[0]]?.[0]}：${x[1] === 'dead' ? '網址失效' : '被轉到首頁'}`]));
  (res.counts?.moved || []).forEach(x => tip.push(['heat', x[0], `${tn(x[0])}：熱度分類改變，現在是 ${x[3]} 倍`]));
  Rules.stale(W, day(now)).forEach(x => tip.push(['stale', x[0], `${x[1]}：統計已過 ${x[3]} 個月`]));
  Object.entries(res.papers?.topics || {}).forEach(([id, l]) => { const s = l.find(x => x[0] === 'sr'); if (s && ['P','M','N'].includes(W.status[id]?.[0])) tip.push(['paper', id, `${tn(id)}：證據狀態是「${W.proofs[W.status[id][0]][0]}」，近期有新的系統性回顧或統合分析`]); });
  res.review = tip; res.errors = errors.slice(0, 40); res.log = [[res.ran, res.by, todo.join('、'), errors.length], ...(live.log || [])].slice(0, 20);
  fs.writeFileSync(out, '/* 由 tools/update.js 產生，請勿手動修改。這裡是自動收集的結果，沒有經過人工判讀 */\nWP.live = '+JSON.stringify(res).replace(/,"(retract|links|papers|counts|review|log)":/g, ',\n"$1":')+';\n');
  console.log(`寫入 data/live.js：${tip.length} 項建議複核，${errors.length} 個錯誤`); errors.slice(0, 8).forEach(e => console.log('  ', e));
})();
