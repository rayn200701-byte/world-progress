#!/usr/bin/env node
/* 用 js/rules.js 重新計算每條關聯的證據等級與可信度，寫回 data/status.js 最後一段。改過關聯或來源後執行一次 */
const fs = require('fs'), path = require('path'), f = path.join(__dirname, '../data/status.js'), mark = '/* 由 js/rules.js 算出';
let s = fs.readFileSync(f, 'utf8'); const i = s.indexOf(mark); if (i >= 0) s = s.slice(0, i); fs.writeFileSync(f, s);
const { W, Rules } = require('./check.js'), now = W.links.map(l => { const j = Rules.judge(W, l); return [j.base, j.conf, j.why]; });
fs.writeFileSync(f, s+mark+'：依關聯 id 排列的 [證據等級, 可信度, 原因]。資料品質頁會重算並比對。conf0 是 3.0 的舊可信度 */\nWP.linkNow = '+JSON.stringify(now).replace(/\],\[/g, '],\n[')+';\nWP.links.forEach(l => { l.conf0 = WP.linkEv[l.id][1]; [l.base, l.conf, l.why2] = WP.linkNow[l.id]; });\n');
console.log(now.reduce((c, x) => (c[x[0]+x[1]] = (c[x[0]+x[1]] || 0)+1, c), {}));
