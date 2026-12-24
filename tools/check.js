#!/usr/bin/env node
/* 資料完整性檢查。用法：node tools/check.js（加 --all 列出提醒與說明類的每一筆）。有錯誤時結束代碼為 1 */
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.join(__dirname, '..'), ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename:f });
['sources','tech','domains','intel','knowledge','map','earth','relate','status','review','proof','measure','unknown','future','frontier','baseline','depth','recheck','claims','history','live'].forEach(n => run(`data/${n}.js`)); run('js/rules.js');
const W = ctx.WP || vm.runInContext('WP', ctx);
module.exports = { W, Rules:ctx.Rules, ctx };
if (require.main === module) { const all = process.argv.includes('--all'), R = ctx.Rules.audit(W); let e = 0; R.forEach(r => { const n = r.bad.length; if (r.sev === 'error') e += n; console.log(`${n ? { error:'✗', warn:'!', info:'·' }[r.sev] : '✓'} [${r.g}] ${r.n}：${n} / ${r.total}`); if (n && (r.sev === 'error' || all)) r.bad.forEach(b => console.log('    '+b[0])); }); console.log(e ? `\n${e} 個錯誤` : `\n沒有錯誤。${R.length} 項檢查完成`); process.exitCode = e ? 1 : 0; }
