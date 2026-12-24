#!/usr/bin/env node
/* 驗證檢查本身有沒有用：每次放入一個錯誤，確認對應的檢查會抓到。用法：node tools/test-check.js */
const load = () => { delete require.cache[require.resolve('./check.js')]; return require('./check.js'); };
const T = W => W.tech.find(t => t.id === 'insect');
const cases = [
  ['ID 重複', W => W.tech.push({ ...T(W) })], ['ID 格式錯誤', W => W.signals[0].id = 's-1 x'], ['3.0 的 ID 遺失', W => W.tech.splice(5, 1)], ['3.0 的 ID 遺失', W => { delete W.refs.klein; }], ['舊資料欄位被改動', W => T(W).ev = 'A'],
  ['必要欄位缺漏', W => T(W).neck = ''], ['所屬領域不存在', W => T(W).dom = 'nope'], ['名稱重複', W => T(W).name = W.tech[0].name], ['領域指標不完整', W => W.marks.insect.pop()], ['領域指標不完整', W => W.marks.insect[1] = [7, 'x']], ['證據或應用狀態缺漏', W => delete W.status.insect], ['指標掛到不存在的主題', W => W.marks.ghost = []], ['狀態互相矛盾', W => W.status.chips[1] = 1], ['可信度高但證據不足', W => W.status.chips[0] = 'P'],
  ['引用了不存在的來源或論文', W => T(W).src = 'ghost'], ['引用了不存在的來源或論文', W => W.refsOf.insect.push('ghost')], ['引用了不存在的來源或論文', W => W.unknown.ai.src.push('r:ghost')], ['來源登錄不完整', W => W.sources.epfl[1] = 'ftp:x'], ['論文登錄不完整', W => W.refs.klein[5] = 'no-doi'], ['同一篇論文重複登錄', W => W.refs.klein[5] = W.refs.insect[5].toUpperCase()], ['同一網址重複登錄', W => W.sources.epfl[1] = W.sources.ifr[1]], ['日期在資料整理日之後', W => W.refs.klein[4] = '2031-01-01'], ['被撤稿的論文', W => W.retractionCheck.found = 1],
  ['起點或終點不存在', W => W.links[3].b = 'ghost'], ['重複的關聯', W => W.links.push({ ...W.links[0] })], ['類型或原因缺漏', W => W.links[9].type = 'zzz'], ['3.0 的關聯被改動', W => W.links[9].why = '改過'], ['引用沒有標明支持關係', W => W.links[9].srcs.push('epfl')], ['可信度和規則不符', W => W.links[33].conf = '高'], ['有引用但不支持關係', W => W.links[9].base = 'E'], ['代表路徑斷掉', W => W.chains[0].path.splice(1, 1)],
  ['欄位缺漏', W => W.futures[0].unsure = ''], ['主題或領域不存在', W => W.futures[0].hits.push('nope')], ['沒有任何引用', W => W.futures[0].src = []], ['引用和主題對不上', W => W.futures[0].src = ['waymo']], ['把自己的領域算進影響', W => W.futures[0].hits.push('ai')], ['內容不完整', W => W.unknown.ai.debate.pop()], ['沒有標明期間與來源', W => W.frontier.topics.llm[1].pop()], ['沒有標明期間與來源', W => W.trends[0].src = 'ghost']
];
const base = (() => { const { W, Rules } = load(); return Object.fromEntries(Rules.audit(W).map(r => [r.n, r.bad.length])); })(); let miss = 0;
cases.forEach(([n, f]) => { const { W, Rules } = load(); f(W); let hit = false, note = ''; try { const r = Rules.audit(W).find(r => r.n === n); hit = r.bad.length > base[n]; } catch (e) { note = ' 檢查中斷：'+e.message; } if (!hit) miss++; console.log(`${hit ? '✓ 抓到' : '✗ 沒抓到'}　${n}${note}`); });
/* 規則本身：引用變多不能讓可信度變高 */
{ const { W, Rules } = load(), l = W.links[33], a = Rules.judge(W, l).conf; W.support[33] = Array.from({ length:8 }, () => ['r:lhc', 'E', 'x']); const b = Rules.judge(W, l).conf; const ok = a === '低' && b === '低'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　八筆不支持的引用，可信度仍為${b}`); }
{ const { W, Rules } = load(); W.support[33] = Array.from({ length:8 }, () => ['r:klein', 'I', 'x']); const b = Rules.judge(W, W.links[33]).conf, ok = b === '低'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　八筆間接引用，可信度仍為${b}`); }
{ const { W, Rules } = load(); W.support[33] = [['r:insect','D','x'], ['r:geneedit','D','x',1]]; const b = Rules.judge(W, W.links[33]).conf, ok = b === '中'; if (!ok) miss++; console.log(`${ok ? '✓' : '✗'}　兩筆同源的直接支持只算一筆，可信度為${b}`); }
console.log(miss ? `\n${miss} 項沒有通過` : `\n${cases.length+3} 項全部通過`); process.exitCode = miss ? 1 : 0;
