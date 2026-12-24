#!/usr/bin/env node
/* 歷史保留檢查：舊版本裡的每一筆內容，現在都要還在。改過的文字，原文必須能在紀錄裡找到。
   用法：node tools/history.js            檢查
         node tools/history.js --add 3.9  發布新版本時，把目前的資料記成新的比對基準（只新增，不改舊的）
   tools/history.json 只存每個值的雜湊，用來比對。原文在 Git 歷史裡 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.join(__dirname, 'history.json'), { W } = require('./check.js');
const h = s => crypto.createHash('sha1').update(String(s)).digest('base64').slice(0, 9);
/* 有編號的資料逐筆比對。程式計算的結果（論文數趨勢、作者重疊、自動檢查）本來就會更新，不列入 */
const LIST = ['tech','links','signals','papers','problems','fusions','opps','futures','domains','countries','claims'], MAP = ['refs','sources','refsOf','unknown','paperNotes','depth','paperDeep','notices','refMeta','status','support','marks','coi','extRefs','firstRead'], LOG = ['textFix','linkFix','supportFix','statusFix'];
const leaves = (v, out = [], at = '') => { if (Array.isArray(v)) v.forEach((x, i) => leaves(x, out, i)); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => leaves(x, out, k)); else if (v !== undefined && v !== '') out.push(h(typeof v === 'string' && v.length > 3 ? v : `${at}|${v}`)); return out; };
const snap = w => { const o = {}, put = (n, x) => { if (x && typeof x === 'object' && !Array.isArray(x)) Object.entries(x).forEach(([f, v]) => o[`${n}.${f}`] = leaves(v)); else o[n] = leaves(x); };
  LIST.forEach(k => (w[k] || []).forEach((x, i) => put(`${k}/${x.id ?? i}`, x))); MAP.forEach(k => Object.entries(w[k] || {}).forEach(([i, x]) => put(`${k}/${i}`, x)));
  if (w.oldText) o.oldText = w.oldText.flatMap(x => leaves(x)); LOG.forEach(k => Object.entries(w[k] || {}).forEach(([i, x]) => o[`${k}/${i}`] = leaves(x))); Object.entries(w.recheck?.items || {}).forEach(([i, x]) => put(`recheck/${i}`, x)); return o; };
/* 四種紀錄可以證明「改過，但有留底」：更正紀錄、複核紀錄、主張的歷史判斷，以及 data/history.js 的舊文字 */
const logged = w => new Set([...LOG.flatMap(k => leaves(w[k] || {})), ...leaves(w.recheck?.items || {}), ...leaves((w.claims || []).map(c => c.hist)), ...(w.oldText || []).map(x => leaves(x[2], [], x[1])[0])]);
/* 複核紀錄與更正紀錄本身不能改，只能新增 */
const strict = k => /^(recheck\/[^.]+\.(first|again|ai|second)|textFix|linkFix|supportFix|statusFix|claims\/[^.]+\.hist|oldText)/.test(k);
const run = (w = W, store = JSON.parse(fs.readFileSync(FILE, 'utf8'))) => { const now = snap(w), log = logged(w), bad = []; let n = 0, kept = 0;
  Object.entries(store).forEach(([ver, s]) => Object.entries(s).forEach(([k, t]) => { const l = t.split(' ').filter(Boolean), have = new Set(now[k] || []); n += l.length; const gone = !now[k] && !log.size, lost = l.filter(x => !have.has(x)), un = strict(k) ? lost : lost.filter(x => !log.has(x)); kept += lost.length-un.length; if (un.length || gone || (!now[k] && l.length && strict(k))) bad.push([ver, k, un.length]); }));
  return { bad, n, kept, vers:Object.keys(store) }; };
module.exports = { run, snap, h };
if (require.main === module) {
  const i = process.argv.indexOf('--add'), f = process.argv.indexOf('--from');
  if (i > 0) { const ver = process.argv[i+1], store = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}; if (!/^\d+(\.\d+)+$/.test(ver || '') || store[ver]) { console.log('要給一個還沒有記錄過的版本號'); process.exit(1); }
    if (f < 0 && run(W, store).bad.length) { console.log('目前的資料沒有通過檢查，不能記成基準'); process.exit(1); }
    const s = snap(f > 0 ? require(path.resolve(process.argv[f+1], 'tools/check.js')).W : W), seen = {}; Object.values(store).forEach(v => Object.entries(v).forEach(([k, t]) => t.split(' ').forEach(x => (seen[k] ||= new Set()).add(x))));
    store[ver] = Object.fromEntries(Object.entries(s).map(([k, l]) => [k, [...new Set(l)].filter(x => !seen[k]?.has(x)).join(' ')]).filter(x => x[1])); fs.writeFileSync(FILE, JSON.stringify(store, null, 0).replace(/","/g, '",\n"')+'\n'); console.log(`已記錄 ${ver}：${Object.keys(store[ver]).length} 筆欄位`); }
  else { const r = run(); r.bad.slice(0, 60).forEach(([v, k, n]) => console.log(`✗ ${v} 版的 ${k} 有 ${n} 個值不見了，也沒有留下紀錄`)); console.log(r.bad.length ? `\n${r.bad.length} 筆歷史資料沒有保留` : `歷史資料完整：${r.vers.join('、')} 版共 ${r.n} 個值，都還在。其中 ${r.kept} 個已經改寫，原文留在紀錄裡`); process.exitCode = r.bad.length ? 1 : 0; }
}
