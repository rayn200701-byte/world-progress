#!/usr/bin/env node
/* 驗證檢查本身有沒有用：每次放入一個錯誤，確認對應的檢查會抓到。用法：node tools/test-check.js */
const load = () => { delete require.cache[require.resolve('./check.js')]; return require('./check.js'); };
const T = W => W.tech.find(t => t.id === 'insect');
const cases = [
  ['ID 重複', W => W.tech.push({ ...T(W) })], ['ID 格式錯誤', W => W.signals[0].id = 's-1 x'], ['3.0 的 ID 遺失', W => W.tech.splice(5, 1)], ['3.0 的 ID 遺失', W => { delete W.refs.klein; }], ['舊資料欄位被改動', W => T(W).ev = 'A'],
  ['必要欄位缺漏', W => T(W).neck = ''], ['所屬領域不存在', W => T(W).dom = 'nope'], ['名稱重複', W => T(W).name = W.tech[0].name], ['領域指標不完整', W => W.marks.insect.pop()], ['領域指標不完整', W => W.marks.insect[1] = [7, 'x']], ['證據或應用狀態缺漏', W => delete W.status.insect], ['指標掛到不存在的主題', W => W.marks.ghost = []], ['狀態互相矛盾', W => W.status.chips[1] = 1], ['可信度高但證據不足', W => W.status.chips[0] = 'P'],
  ['引用了不存在的來源或論文', W => T(W).src = 'ghost'], ['引用了不存在的來源或論文', W => W.refsOf.insect.push('ghost')], ['引用了不存在的來源或論文', W => W.unknown.ai.src.push('r:ghost')], ['來源登錄不完整', W => W.sources.epfl[1] = 'ftp:x'], ['論文登錄不完整', W => W.refs.klein[5] = 'no-doi'], ['同一篇論文重複登錄', W => W.refs.klein[5] = W.refs.insect[5].toUpperCase()], ['同一網址重複登錄', W => W.sources.epfl[1] = W.sources.ifr[1]], ['日期在資料整理日之後', W => W.refs.klein[4] = '2031-01-01'], ['被撤稿的論文', W => W.retractionCheck.found = 1],
  ['起點或終點不存在', W => W.links[3].b = 'ghost'], ['重複的關聯', W => W.links.push({ ...W.links[0] })], ['類型或原因缺漏', W => W.links[9].type = 'zzz'], ['3.0 的關聯被改動', W => W.links[9].why = '改過'], ['引用沒有標明支持關係', W => W.links[9].srcs.push('epfl')], ['可信度和規則不符', W => W.links[33].conf = '高'], ['有引用但不支持關係', W => W.links[9].base = 'E'], ['代表路徑斷掉', W => W.chains[1].path.splice(1, 1)],
  ['欄位缺漏', W => W.futures[0].unsure = ''], ['主題或領域不存在', W => W.futures[0].hits.push('nope')], ['沒有任何引用', W => W.futures[0].src = []], ['引用和主題對不上', W => W.futures[0].src = ['waymo']], ['把自己的領域算進影響', W => W.futures[0].hits.push('ai')], ['內容不完整', W => W.unknown.ai.debate.pop()], ['沒有標明期間與來源', W => W.frontier.topics.llm[1].pop()], ['沒有標明期間與來源', W => W.trends[0].src = 'ghost'],
  ['沒有標明性質、狀態與方向', W => W.links[3].nat = 'Z'], ['沒有來源卻寫出判斷', W => Object.assign(W.links[3], { nat:'C', st:1, dir:0 })], ['把可能寫成已發生', W => W.links[60].type = 'eff'], ['只有相關，卻標為影響', W => W.links[90].type = 'eff'], ['更正沒有保留原值或原因', W => delete W.links[60].type0], ['3.0 的關聯被改動', W => W.links[60].type0 = 'sci'], ['來源也支持反方向', W => W.links[0].dir = 1],
  ['沒有記錄查詢方法與抽查', W => delete W.frontier.topics.llm[2].hit], ['抽查誤收太多', W => W.frontier.topics.llm[2].hit = 4], ['查詢找不到本站的代表論文', W => W.frontier.topics.organ[2].rec = [0, 2]], ['兩個資料庫的方向相反', W => W.frontier.topics.organ[2].pm = [900, 100]], ['沒有評估，也沒有說明原因', W => delete W.frontier.skip.newind], ['代表論文少於三篇', W => W.refsOf.llm.length = 2], ['代表論文的作者重疊', W => W.sameTeam.push(['agents', 'saycan', 3])],
  ['論文說明不完整', W => W.paperNotes.birch.l = ''], ['論文說明不完整', W => W.paperNotes.birch.role = 'zzz'], ['代表論文缺少說明', W => W.refsOf.insect.push('klein')], ['讀取程度和登錄不符', W => delete W.paperNotes.lentink.src], ['讀取程度和登錄不符', W => W.paperNotes.hallmann25.read = 'none'], ['論文關係不成立', W => W.paperLinks.push(['bates', 'ellington', 'ext', 'x', 'T'])], ['論文關係不成立', W => W.paperLinks[0][4] = '?'], ['論文關係重複', W => W.paperLinks.push([...W.paperLinks[0]])], ['脈絡引用了不存在的論文', W => W.depth.insect.threads[0].refs.push('ghost')], ['觀點比較只有一方', W => W.depth.insect.views[0].sides.length = 1], ['跨領域步驟沒有標明依據', W => W.routes[0].steps[1][4] = []], ['跨領域步驟沒有標明依據', W => W.depth.insect.apply[3][2] = 'D'], ['被期刊表達關切的論文當成證據', W => { W.links[158].base = 'D'; W.support[158] = [['r:klink', 'D', 'x']]; }], ['論文有期刊的正式聲明', W => W.notices.birch = ['correction', '2026-01-01', '10.1/x', 'x']], ['代表論文集中在同一位作者', W => W.topAuthor.insect = ['X', 9, 11]],
  ['複核紀錄不完整', W => W.recheck.items.neff.q.pop()], ['複核紀錄不完整', W => W.recheck.items.welti.todo = []], ['複核紀錄不完整', W => W.recheck.items.haase.split = ['zzz', 'x']], ['沒有全文卻標成完成複核', W => W.recheck.items.mueller.final = 'fix'], ['沒有全文卻標成完成複核', W => W.recheck.items.mueller.basis = 'full'], ['第二人複核沒有署名', W => W.recheck.items.bates.second = { by:'Claude', date:'2026-12-24', result:'同意' }], ['第二人複核沒有署名', W => W.recheck.items.bates.second = { by:'', date:'2026-12-24', result:'同意' }], ['原因比較不完整', W => W.depth.entomology.drivers[4].rows[0][4] = ''], ['原因比較不完整', W => W.depth.entomology.drivers[0].rows[0][0] = 'klink'], ['原因比較不完整', W => W.depth.entomology.drivers[2].rows[0][1] = 'cause'], ['分項加總和總數不符', W => W.notices.birch = ['other', '2026-01-01', '10.1/x', 'x']], ['分項加總和總數不符', W => W.links[3].nat = '?'], ['論文摘述有兩個版本', W => W.refs.seibold[6] = '改過'], ['查詢核對用的論文數過期', W => W.refsOf.insect.pop()], ['作者集中的分母過期', W => W.topAuthor.insect[2] = 99], ['撤稿檢查沒有涵蓋全部論文', W => W.retractionCheck.checked--],
  ['第二人複核沒有署名', W => W.recheck.items.seibold.second = { by:'ChatGPT', date:'2026-12-24', result:'同意' }], ['第二人複核沒有署名', W => W.recheck.items.seibold.second = { by:'AI 複核員', date:'2026-12-24', result:'同意' }], ['AI 複核標示不完整', W => W.recheck.items.seibold.ai[0].status = '已確認'], ['AI 複核標示不完整', W => W.recheck.items.seibold.ai[0].read = ''], ['AI 複核標示不完整', W => W.recheck.items.seibold.ai[0].type = '文獻複核'], ['AI 複核標示不完整', W => W.recheck.items.seibold.ai[0].items[0][1] = 'zzz'], ['舊版判讀遺失', W => W.recheck.items.seibold.rev.pop()], ['舊版判讀遺失', W => delete W.recheck.items.seibold.rev], ['分項判斷不完整', W => W.paperDeep.seibold.claims[0][1] = 'high'], ['分項判斷不完整', W => W.paperDeep.seibold.limits = []], ['因果寫得太滿', W => W.paperDeep.seibold.claims[2][1] = 'assoc'], ['因果寫得太滿', W => W.paperDeep.seibold.claims[2][1] = 'obs'], ['爭議只寫了一方', W => W.paperDeep.seibold.dispute.sides.pop()], ['爭議只寫了一方', W => W.paperDeep.seibold.dispute.sides[0].ref.doi = ''], ['爭議只寫了一方', W => W.paperDeep.seibold.claims.pop()],
  /* 3.8：主張、缺口、網絡與複核類型 */
  ['主張欄位不完整', W => W.claims[0].d = ''],
  ['主張欄位不完整', W => W.claims[0].cause = ['yes', 'x']],
  ['主張欄位不完整', W => W.claims[1].open = []],
  ['主張欄位不完整', W => W.claims[2].stat = ['ok', '']],
  ['主張編號重複', W => W.claims.push({ ...W.claims[0] })],
  ['證據對不到來源', W => W.claims[0].ev.push(['r:ghost', 'D', 'x'])],
  ['證據對不到來源', W => W.claims[0].ev.push(['x:ghost', 'I', 'x'])],
  ['證據對不到來源', W => W.claims[0].ev.push([...W.claims[0].ev[0]])],
  ['證據關係不清楚', W => W.claims[0].ev[0][1] = 'Z'],
  ['證據關係不清楚', W => W.claims[0].ev[0][2] = ''],
  ['證據關係不清楚', W => delete W.claims[1].ev.find(e => e[1] === 'R')[3]],
  ['證據關係不清楚', W => W.claims[1].ev.find(e => e[1] === 'R')[3] = 'r:mueller'],
  ['狀態和證據不符', W => W.claims.find(c => c.state === 'single').state = 'firm'],
  ['狀態和證據不符', W => W.claims.find(c => c.state === 'split').state = 'firm'],
  ['狀態和證據不符', W => W.claims.find(c => c.state === 'hold').state = 'single'],
  ['狀態和證據不符', W => W.claims.find(c => c.state === 'refuted').state = 'split'],
  ['狀態和證據不符', W => W.claims.find(c => c.id === 'lev').ev = W.claims.find(c => c.id === 'lev').ev.filter(e => e[1] !== 'D').concat([['r:birch', 'D', 'x']])],
  ['只讀摘要卻說方法充分', W => W.claims.find(c => c.id === 'untethered').method[0] = 'ok'],
  ['把關聯寫成因果', W => W.claims.find(c => c.id === 'biomass').cause[0] = 'exp'],
  ['把關聯寫成因果', W => W.claims.find(c => c.id === 'farming').cause[0] = 'exp'],
  ['歷史判斷不完整', W => W.claims[0].hist = [W.claims[0].hist.at(-1)]],
  ['歷史判斷不完整', W => delete W.claims[3].hist[0][4]],
  ['爭議文獻登錄有誤', W => W.extRefs.creply[5] = 'nope'],
  ['爭議文獻登錄有誤', W => W.extRefs.creply[5] = W.refs.lentink[5]],
  ['爭議文獻登錄有誤', W => W.extRefs.lonely = [...W.extRefs.creply]],
  ['共同作者沒有核對', W => delete W.claimSame],
  ['缺口沒有說明原因', W => W.links.find(l => l.base === 'X' && l.id === 3 || l.base === 'X').why = 'x' && (W.gapBasis.L = 0)],
  ['缺口沒有說明原因', W => W.problems[0].name = ''],
  ['把沒有收錄當成沒有研究', W => W.netPaths[0].steps.at(-1)[3] = '世界上沒有這種研究'],
  ['跨領域步驟依據有誤', W => W.netPaths[0].steps.find(s => s[2] === 'H')[2] = 'D'],
  ['跨領域步驟依據有誤', W => W.netPaths[1].steps[1][4] = []],
  ['跨領域步驟依據有誤', W => W.netPaths[0].steps.find(s => s[2] === 'H')[4] = ['r:insect']],
  ['跨領域步驟依據有誤', W => W.netPaths[1].steps[2][2] = 'Q'],
  ['複核類型混淆', W => W.recheck.items.seibold.second = { by:'ChatGPT', date:'2027-01-01', result:'同意' }],
  ['複核類型混淆', W => W.recheck.items.seibold.ai[0].by = '王小明'],
  ['複核類型混淆', W => W.recheck.by = '']
];
const base = (() => { const { W, Rules } = load(); return Object.fromEntries(Rules.audit(W).map(r => [r.n, r.bad.length])); })(); let miss = 0;
cases.forEach(([n, f]) => { const { W, Rules } = load(); f(W); let hit = false, note = ''; try { const r = Rules.audit(W).find(r => r.n === n); hit = r.bad.length > base[n]; } catch (e) { note = ' 檢查中斷：'+e.message; } if (!hit) miss++; console.log(`${hit ? '✓ 抓到' : '✗ 沒抓到'}　${n}${note}`); });
/* 規則本身：引用變多不能讓可信度變高 */
{ const { W, Rules } = load(), l = W.links[33]; W.support[33] = Array.from({ length:8 }, () => ['r:lhc', 'E', 'x']); const b = Rules.judge(W, l).conf; const ok = b === '低'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　八筆不支持的引用，可信度仍為${b}`); }
{ const { W, Rules } = load(); W.support[33] = Array.from({ length:8 }, () => ['r:klein', 'I', 'x']); const b = Rules.judge(W, W.links[33]).conf, ok = b === '低'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　八筆間接引用，可信度仍為${b}`); }
{ const { W, Rules } = load(); W.support[33] = [['r:insect','D','x'], ['r:geneedit','D','x',1]]; const b = Rules.judge(W, W.links[33]).conf, ok = b === '中'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　兩筆同源的直接支持只算一筆，可信度為${b}`); }
const say = (ok, m) => { if (!ok) miss++; extra++; console.log(`${ok ? '✓' : '✗'}　${m}`); }; let extra = 0;
{ const { W, Rules } = load(); W.support[33] = [['r:storage','D','x']]; const b = Rules.judge(W, W.links[33]).conf; say(b === '中', `單獨一篇一般綜述，可信度為${b}`); }
{ const { W, Rules } = load(), a = Rules.evidence(W, 'aimed'); say(a.level === 'few' && a.tier === 3, '只有一篇隨機試驗的主題，仍然標為資料不足'); }
{ const { W, Rules } = load(), a = Rules.evidence(W, 'film'); say(a.level === 'none' && a.tier === -1 && a.limits.length > 0, '沒有代表論文的主題，標為資料不足並說明原因'); }
{ const { W, Rules } = load(); W.refMeta.aimed[3] = 1e9; say(Rules.evidence(W, 'aimed').level === 'few' && Rules.judge(W, W.links[114]).conf === W.links[114].conf, '被引用次數變成十億次，判定不變'); }
{ const { W, Rules } = load(); W.support[33] = [['r:klink','D','x'], ['r:klink','D','y']]; const b = Rules.judge(W, W.links[33]); say(b.base !== 'D' && b.conf === '低', `用被表達關切的論文支持關聯，可信度為${b.conf}`); }
{ const { W, Rules } = load(), a = Rules.evidence(W, 'entomology'); say(!a.dist.ma || a.synth === 0, '被表達關切的整合分析，不算進系統性回顧或統合分析'); }
{ const { W, Rules } = load(); W.refsOf.film = ['tong', 'welti', 'duchenne']; say(Rules.evidence(W, 'film').level === 'none', '三篇都是評論文章的主題，仍然標為資料不足'); }
{ const { W, Rules } = load(), a = Rules.stats(W); say(a.aiReview === 1 && a.second === 0, 'AI 複核有紀錄，但第二人複核仍是 0'); }
{ const { W, Rules } = load(), n = Rules.stats(W).papers; say(!Object.values(W.refs).some(r => W.paperDeep.seibold.dispute.sides.some(s => s.ref.doi === r[5].toLowerCase())) && n === Object.keys(W.refs).length, '爭議引用的兩篇文獻，沒有算進論文數'); }
{ const { W, Rules } = load(); W.recheck.items.seibold.second = { by:'王小明', date:'2027-01-01', result:'同意' }; say(!Rules.audit(W).find(r => r.n === '第二人複核沒有署名').bad.length && Rules.stats(W).second === 1, '真正有人署名時，才計入第二人複核'); }
{ const { W, Rules } = load(); W.frontier.topics.organ[1] = W.frontier.topics.organ[1].map(n => n*100); say(Rules.judge(W, W.links[48]).conf === W.links[48].conf && Rules.evidence(W, 'organ').level === 'few', '論文數變成一百倍，可信度與研究品質不變'); }
/* 知識主張的規則 */
{ const get = (W, i) => W.claims.find(c => c.id === i), dim = (R, W, i, n) => R.dims(W, get(W, i)).find(d => d[0] === n)[1];
  { const { W, Rules } = load(); W.refMeta.hallmann[3] = 1e9; W.claims.forEach(c => c.ev.forEach(e => { if (e[0].startsWith('r:') && W.refMeta[e[0].slice(2)]) W.refMeta[e[0].slice(2)][3] = 1e9; })); const o = load(); say(JSON.stringify(W.claims.map(c => [Rules.claimState(W, c), Rules.dims(W, c)])) === JSON.stringify(o.W.claims.map(c => [o.Rules.claimState(o.W, c), o.Rules.dims(o.W, c)])), '每篇論文被引用十億次，十六個主張的狀態與八個面向都不變'); }
  { const { W, Rules } = load(), c = get(W, 'biomass'); for (let i = 0; i < 9; i++) c.ev.push(['r:neff', 'I', 'x']); say(Rules.claimState(W, c) === 'single', '多放九筆間接支持，狀態仍是「還缺獨立驗證」'); }
  { const { W, Rules } = load(); W.coi = {}; say(W.claims.every(c => Rules.dims(W, c).find(d => d[0] === '利益衝突')[1] === 'na'), '沒有利益衝突資料時，一律顯示尚無法評估'); }
  { const { W, Rules } = load(); W.claimSame = W.claims.flatMap(c => c.ev.flatMap(a => c.ev.map(b => [a[0].slice(2), b[0].slice(2), 1]))); say(Rules.claimState(W, get(W, 'lev')) === 'single' && dim(Rules, W, 'lev', '重複驗證程度') === 'low', '作者重疊的論文，不算獨立驗證'); }
  { const { W, Rules } = load(), r = Rules.reviews(W); say(r.filter(x => x.kind === 'human').length === 0 && r.every(x => !x.human) && r.filter(x => x.kind === 'orig').length === Object.keys(W.paperNotes).length, `${r.length} 筆複核紀錄中，人工獨立複核為 0，AI 沒有被算成人`); }
  { const { W, Rules } = load(); W.recheck.items.seibold.second = { by:'王小明', date:'2027-01-01', result:'同意' }; const r = Rules.reviews(W); say(r.filter(x => x.human).length === 1 && !Rules.audit(W).find(x => x.n === '複核類型混淆').bad.length, '真正有人署名時，才出現一筆人工獨立複核'); }
  { const { W, Rules } = load(), g = Rules.gaps(W); say(Object.keys(W.gapKinds).every(k => g.some(x => x.kind === k)) && g.filter(x => x.basis === 'L').length > 0, `七種缺口都有內容，共 ${g.length} 筆`); }
  { const { W, Rules } = load(), n = Rules.net(W); say(n.length === W.links.length && n.filter(e => e.k === 'H').length === W.links.filter(l => l.base === 'X').length && n.filter(e => e.k === 'D').every(e => W.links.find(l => l.id === e.id).base === 'D'), '網絡原型：編輯推論全部標成本站假設，沒有一條變成直接證據'); }
}
/* 歷史保留：刪掉或改寫舊內容，都要被發現 */
{ const H = require('./history.js'), H0 = H.run(load().W); say(!H0.bad.length, `歷史保留：${H0.vers.join('、')} 版共 ${H0.n} 個值都還在`);
  const hit = (n, f) => { const { W } = load(); f(W); say(H.run(W).bad.length > 0, `發現：${n}`); };
  hit('改寫論文說明卻沒有留底', W => W.paperNotes.wood.f = '改過的文字'); hit('刪掉初次判讀', W => W.recheck.items.hallmann.first = ''); hit('改寫第二次判讀', W => W.recheck.items.klink.again = '改過'); hit('刪掉 AI 複核紀錄', W => delete W.recheck.items.seibold.ai); hit('刪掉一篇論文', W => { delete W.refs.klein; }); hit('刪掉更正紀錄', W => { delete W.textFix.entomology; }); hit('刪掉一段舊文字', W => W.oldText.splice(20, 1)); hit('刪掉一條關聯', W => W.links.splice(5, 1));
  { const { W } = load(), o = W.paperNotes.wood.f; W.paperNotes.wood.f = '改過的文字'; W.oldText.push(['paperNotes/wood.f', '', o, '3.7', '9.9']); say(!H.run(W).bad.length, '改寫時把原文留進紀錄，就能通過'); } }
/* 畫面程式共用同一個全域範圍，同名的函式會無聲地蓋掉另一個 */
{ const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../js'), seen = {}, dup = []; fs.readdirSync(dir).forEach(f => { const s = fs.readFileSync(path.join(dir, f), 'utf8'); if (/^\(/m.test(s.replace(/\/\*[\s\S]*?\*\//g, '').trim().slice(0, 1))) return; [...s.matchAll(/^(?:async )?(?:const|let|var|function\*?|class) ([\w$]+)/gm)].forEach(m => { if (seen[m[1]] && seen[m[1]] !== f) dup.push(m[1]); seen[m[1]] = f; }); }); say(!dup.length, `畫面程式沒有同名的全域函式${dup.length ? '：'+dup.join('、') : ''}`); }
/* 統計一致性：改動任何一處的數字，都要被發現 */
{ const { run } = require('./stats.js'), fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), hit = (n, f, s) => { say(s !== rd(f) && run({ [f]:s }).out.some(x => x[0] === f || x[0] === 'data/frontier.js'), `統計一致性抓得到：${n}`); };
  say(!run().out.length, '統計一致性：目前的 README、網頁與資料沒有差異');
  hit('README 的論文數被改成別的數字', 'README.md', rd('README.md').replace(/(<!--n:papers-->)\d+/, '$1999'));
  hit('README 用了不存在的統計名稱', 'README.md', rd('README.md').replace('<!--n:papers-->', '<!--n:nope-->'));
  hit('README 多寫了一個沒有標記的數字', 'README.md', rd('README.md')+'\n目前有 321 篇論文。\n');
  hit('網頁程式把數字寫死', 'js/views.js', rd('js/views.js')+"\nconst x = '目前有 321 篇論文';\n");
  hit('index.html 的主題數過期', 'index.html', rd('index.html').replace(/個領域與 \d+ 個主題/, '個領域與 91 個主題')); }
console.log(miss ? `\n${miss} 項沒有通過` : `\n${cases.length+3+extra} 項全部通過`); process.exitCode = miss ? 1 : 0;
