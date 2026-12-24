#!/usr/bin/env node
/* 統計一致性。所有數字都由 data/ 重新計算（js/rules.js 的 stats），不另外手寫。
     node tools/stats.js           比對 README、index.html、畫面程式與衍生資料，有不一致時結束代碼為 1
     node tools/stats.js --write   依資料改寫：README 的 <!--n:名稱-->數字<!--/n-->、index.html 的數量、
                                   作者重疊與集中（由 tools/authors.json 計算）、論文清單與論文說明的共用摘述
     node tools/stats.js --table   印出全部統計 */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), P = f => path.join(root, f), swap = {}, rd = f => swap[f] ?? fs.readFileSync(P(f), 'utf8'), wr = process.argv.includes('--write');
const fresh = () => { delete require.cache[require.resolve('./check.js')]; return require('./check.js'); };
/* ── 作者重疊 ── */
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), PART = ['de','van','von','der','den','di','la','le','el'];
const key = n => { const p = fold(n).replace(/[.\-‐]/g, ' ').trim().split(/\s+/); return [p.at(-1).toLowerCase(), p[0].toLowerCase()]; };
const last = n => { const p = n.trim().split(/\s+/); let i = p.length-1; while (i > 1 && PART.includes(p[i-1].toLowerCase())) i--; return p.slice(i).join(' '); };
const alike = (a, b, big) => { if (a[0] && a[0] === b[0]) return true; const [x, f] = key(a[1]), [y, g] = key(b[1]); return x === y && ((f === g && f.length > 1) || (!big && f[0] === g[0] && (f.length === 1 || g.length === 1 || f.slice(0, 3) === g.slice(0, 3)))); };
function authors(W) {
  const A = JSON.parse(rd('tools/authors.json')), miss = Object.keys(W.refs).filter(r => !A[r]), same = [], seen = new Set(), top = {};
  const share = (a, b) => { const X = A[a] || [], Y = A[b] || [], big = X.length*Y.length > 900; return X.filter(x => Y.some(y => alike(x, y, big))).length; };
  Object.entries(W.refsOf).forEach(([t, l]) => {
    l.forEach((a, i) => l.slice(i+1).forEach(b => { const k = [a, b].sort().join(); if (seen.has(k)) return; const n = share(a, b); if (n) { seen.add(k); same.push([a, b, n]); } }));
    if (l.length < 3) return; const people = []; l.forEach(r => (A[r] || []).forEach((x, i) => { const at = (i+1)/A[r].length; const g = people.find(p => p.who.some(y => alike(x, y, (A[r] || []).length > 30 || p.big))); if (g) { g.in.add(r); g.who.push(x); g.at += at; g.big ||= A[r].length > 30; } else people.push({ who:[x], in:new Set([r]), at, big:A[r].length > 30 }); }));
    const m = Math.max(...people.map(p => p.in.size)), best = people.filter(p => p.in.size === m).sort((a, b) => b.at-a.at); if (m > 1) top[t] = [last(best[0].who[0][1]), m, l.length, best.length];
  });
  const claim = [], cs = new Set(); (W.claims || []).forEach(c => { const l = c.ev.filter(e => e[0].startsWith('r:')).map(e => e[0].slice(2)); l.forEach((a, i) => l.slice(i+1).forEach(b => { const k = [a, b].sort().join(); if (cs.has(k)) return; cs.add(k); const n = share(a, b); if (n) claim.push([a, b, n]); })); });
  return { same, top, miss, claim };
}
/* ── 比對 ── */
function run(fake = {}) {
  Object.keys(swap).forEach(k => delete swap[k]); Object.assign(swap, fake); /* fake 只給測試用：假裝某個檔案的內容不同 */
  let { W, Rules } = fresh(), out = [];
  const au = authors(W), norm = l => l.map(x => [[x[0], x[1]].sort().join(), x[2]].join()).sort().join(';');
  const file = (f, fn) => { const a = rd(f), b = fn(a); if (a !== b) { if (wr) fs.writeFileSync(P(f), b); else out.push([f, '內容和資料不一致，請執行 node tools/stats.js --write']); } };
  if (au.miss.length) out.push(['tools/authors.json', `缺少 ${au.miss.length} 篇論文的作者：${au.miss.slice(0, 5).join('、')}`]);
  if (norm(au.same) !== norm(W.sameTeam) || JSON.stringify(au.top) !== JSON.stringify(W.topAuthor)) file('data/frontier.js', s => s.replace(/WP\.sameTeam = .*?;\n/, () => `WP.sameTeam = ${JSON.stringify(au.same)};\n`).replace(/WP\.topAuthor = .*?;\n/, () => `WP.topAuthor = ${JSON.stringify(au.top)};\n`));
  file('data/frontier.js', s => { const l = `WP.claimSame = ${JSON.stringify(au.claim)};\n`; return /WP\.claimSame = /.test(s) ? s.replace(/WP\.claimSame = .*?;\n/, () => l) : s.replace(/WP\.topAuthor = .*?;\n/, m => m+'/* 同一個知識主張裡，作者重疊的論文：[論文, 論文, 共同作者數]。由 tools/stats.js 計算 */\n'+l); });
  file('data/proof.js', s => { Object.entries(W.paperNotes).forEach(([k, n]) => { const r = W.refs[k]; if (r && r[6] !== n.f) s = s.split(JSON.stringify(r[6])).join(JSON.stringify(n.f)); }); return s; });
  if (wr) ({ W, Rules } = fresh());
  const S = { ...Rules.stats(W), checks:Rules.audit(W).length }, used = new Set();
  file('README.md', s => s.replace(/<!--n:([\w]+)-->[^<]*<!--\/n-->/g, (m, k) => { used.add(k); if (S[k] === undefined) out.push(['README.md', `沒有這個統計：${k}`]); return `<!--n:${k}-->${S[k]}<!--/n-->`; }));
  file('index.html', s => s.replace(/\d+ 個領域與 \d+ 個主題/g, `${S.domains} 個領域與 ${S.topics} 個主題`));
  /* 沒有標記的手寫數字。10、7、300、30 是抽查與取樣的門檻，不是統計 */
  const UNIT = '(?:篇|條|個主題|個領域|個來源|項完整性檢查)', bare = (f, s) => [...s.matchAll(new RegExp(`(?<![\\d}{$.,])(\\d[\\d,]*) ?${UNIT}`, 'g'))].filter(m => !['10','7','300','30','150','24'].includes(m[1])).forEach(m => out.push([f, `手寫的數字：「${s.slice(Math.max(0, m.index-12), m.index+m[0].length+6).replace(/\s+/g, ' ')}」`]));
  bare('README.md', rd('README.md').replace(/<!--n:\w+-->[^<]*<!--\/n-->/g, ''));
  fs.readdirSync(P('js')).forEach(f => bare('js/'+f, rd('js/'+f).replace(/\/\*[\s\S]*?\*\//g, '')));
  return { out, S, W, used };
}
module.exports = { run, authors };
if (require.main === module) {
  const { out, S } = run();
  if (process.argv.includes('--table')) Object.entries(S).forEach(([k, v]) => { if (k !== 'byTopic') console.log(k.padEnd(18), v); });
  out.forEach(x => console.log(`✗ ${x[0]}　${x[1]}`)); console.log(out.length ? `\n${out.length} 處不一致` : `統計一致：README、index.html、畫面程式與 data/ 的數字相同。論文 ${S.papers} 篇、關聯 ${S.links} 條、檢查 ${S.checks} 項`); process.exit(out.length ? 1 : 0);
}
