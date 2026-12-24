/* 規則：可信度怎麼算、資料怎麼檢查。網站與命令列（tools/check.js）共用這一份，不碰畫面。 */
const Rules = (() => {
  const okId = /^[a-z][a-z0-9]*$/i, STRONG = ['ma','rep','pf'], OFFICIAL = ['統計或報告原文'], COURT = ['thaler'];
  /* 一筆來源實際能算什麼。沒讀到內容的「直接支持」最多只算間接 */
  /* 期刊表達關切或撤稿的論文，不能當直接證據，也不計入研究品質 */
  const flagged = (W, id) => ['concern','retraction'].includes(W.notices?.[id]?.[0]);
  const pair = (W, [s, rel]) => {
    const p = s.startsWith('r:'), m = p ? W.refMeta[s.slice(2)] : W.srcMeta[s], read = p && flagged(W, s.slice(2)) ? 0 : m ? (p ? m[1] : m[1] >= 2 ? 2 : 0) : 0;
    return { rel: rel === 'D' && !read ? 'I' : rel, read, strong: read === 2 && !!m && (p ? STRONG.includes(m[0]) : OFFICIAL.includes(m[0]) || COURT.includes(s)) };
  };
  /* 關聯的證據等級與可信度。引用幾篇不影響結果；要看有沒有直接支持、方法是否能整合多項研究、來源是否互相獨立 */
  const judge = (W, l) => {
    const S = W.support[l.id] || [], P = S.map(x => ({ ...pair(W, x), same: !!x[3] })), D = P.filter(x => x.rel === 'D'), indep = D.filter((x, i) => !x.same).length;
    const base = !S.length ? 'X' : D.length ? 'D' : P.some(x => x.rel === 'I') ? 'I' : 'E';
    let conf = base === 'D' ? (indep >= 2 || D.some(x => x.strong) ? '高' : '中') : '低', why = base === 'D' ? indep >= 2 ? `${indep} 個互相獨立的來源直接支持` : D.some(x => x.strong) ? '有統合分析、重複實驗、證明、統計原文或判決直接支持' : '只有一個來源直接支持' : base === 'I' ? '來源只間接支持，或沒讀到內容' : base === 'E' ? '引用的來源沒有談到兩者的關係' : '沒有來源，是編輯推論';
    if (l.type === 'pot' && conf === '高') { conf = '中'; why += '；但影響還沒發生，最高只給中'; }
    return { base, conf, why };
  };
  /* 熱度：占全部論文的比例，2022–2024 相對於 2019–2021 */
  const heat = (W, id) => {
    const f = W.frontier.topics[id]; if (!f) return null; const c = f[1], A = W.frontier.all, y0 = W.frontier.years[0], sh = (a, b) => { let n = 0, d = 0; for (let y = a; y <= b; y++) { n += c[y-y0]; d += A[y-y0]; } return n/d; }, r = sh(2022, 2024)/(sh(2019, 2021) || NaN), n = c.slice(2022-y0, 2025-y0).reduce((a, b) => a+b, 0), old = c.slice(2019-y0, 2022-y0).reduce((a, b) => a+b, 0);
    return { r, n, old, k: n < 300 ? 'few' : old < 150 && r >= 3 ? 'new' : r >= 1.5 ? 'up2' : r >= 1.15 ? 'up' : r >= .87 ? 'flat' : 'down' };
  };
  /* 第二個資料庫（PubMed）的熱度，只有生醫主題有 */
  const heat2 = (W, id) => { const p = W.frontier.topics[id]?.[2]?.pm, a = W.frontier.pmAll; return p && p[0] ? p[1]/p[0]*a[0]/a[1] : null; };
  /* 一個主題的研究證據。逐項列出，不合成分數；代表論文少於 3 篇時 level 為 few，畫面必須顯示「資料不足」 */
  const REVIEW = ['ma','sr','rv'], OTHER = ['fw','db','cm'];
  const evidence = (W, id) => {
    const l = (W.refsOf[id] || []).map(r => [r, W.refMeta[r]]).filter(x => x[1]), ty = x => x[1][0], bad = l.filter(x => flagged(W, x[0])), core = l.filter(x => ty(x) !== 'cm' && !flagged(W, x[0])), n = core.length, tier = n ? Math.max(...core.map(x => W.designs[ty(x)][1])) : -1, dist = {}; l.forEach(x => dist[ty(x)] = (dist[ty(x)] || 0)+1);
    const f = W.frontier.topics[id]?.[2] || null, st = W.status[id] || [], ids = l.map(x => x[0]), same = W.sameTeam.filter(p => ids.includes(p[0]) && ids.includes(p[1])), firms = ids.filter(r => W.refTeam[r]?.[1]).map(r => [r, W.refTeam[r]]), old = n && l.every(x => +String(W.refs[x[0]][4]).slice(0, 4) < +W.checked.slice(0, 4)-10);
    const o = { list:l, n, level:!n ? 'none' : n < 3 ? 'few' : 'ok', tier, all:l.length, bad, lead:W.topAuthor?.[id] || null, top:core.filter(x => W.designs[ty(x)][1] === tier).length, dist, orig:core.filter(x => !REVIEW.includes(ty(x)) && !OTHER.includes(ty(x))).length, rev:core.filter(x => REVIEW.includes(ty(x))).length, comm:l.filter(x => ty(x) === 'cm').length, synth:core.filter(x => ['ma','sr'].includes(ty(x))).length, pool:f, proof:st[0], same, firms, limits:[] }, L = o.limits;
    if (!n) L.push('本站還沒有代表論文'); else if (n < 3) L.push(`只有 ${n} 篇代表論文，看不出整個主題的研究品質`);
    if (st[0] === 'P') L.push('還沒有其他團隊重複做出來'); if (st[0] === 'M') L.push('不同研究的結果不一致'); if (st[0] === 'N') L.push('還沒有可以檢驗的證據');
    if (n && !o.orig) L.push('代表論文都是綜述或概念說明，沒有原始研究');
    if (n && tier === 1) L.push('代表論文以展示、模型或個案為主，沒有對照');
    if (dist.cs) L.push('有代表論文只包含個案或極少數樣本'); if (dist.tr) L.push('臨床試驗沒有隨機分組，不能排除其他原因');
    if (same.length) L.push(`${same.length === 1 ? '有兩篇' : '有幾篇'}代表論文的作者重疊，不能當成互相獨立的證據`);
    if (firms.length) L.push(`${firms.length} 篇代表論文有企業作者（${[...new Set(firms.flatMap(x => x[1][2].split('、')))].slice(0, 3).join('、')}）`);
    bad.forEach(x => L.push(`${W.refs[x[0]][1]} 的論文已被期刊表達關切，不計入研究品質`)); if (o.lead && o.lead[1] >= 3 && o.lead[1]/o.lead[2] >= .4) L.push(`${o.lead[2]} 篇代表論文中有 ${o.lead[1]} 篇出自同一位作者（${o.lead[0]}），獨立驗證沒有看起來那麼多`);
    if (l.some(x => x[1][1] === 0)) L.push('有代表論文沒有取得摘要'); if (old) L.push('代表論文都超過十年，不一定反映現況');
    return o;
  };
  /* 統計過期：統計或報告類來源，發布超過 18 個月 */
  const months = (a, b) => (+b.slice(0, 4)-+a.slice(0, 4))*12+(+b.slice(5, 7) || 1)-(+a.slice(5, 7) || 1);
  const stale = (W, today) => Object.entries(W.sources).filter(([k, s]) => W.srcMeta[k]?.[0] === '統計或報告原文' && /^\d{4}/.test(s[2]) && months(s[2], today) > 18).map(([k, s]) => [k, s[0], s[2], months(s[2], today)]);

  /* ── 知識主張 ── */
  const paperOf = (W, s) => s.startsWith('r:') ? { k:s.slice(2), ref:W.refs[s.slice(2)], ext:false, read:W.paperNotes?.[s.slice(2)]?.read || (W.refMeta[s.slice(2)]?.[1] ? 'abs' : 'none') } : { k:s.slice(2), ref:W.extRefs?.[s.slice(2)], ext:true, read:'ext' };
  /* 沒有共同作者的才算不同團隊。claimSame 由 tools/stats.js 依作者名單算出 */
  const teams = (W, l) => { const g = []; l.forEach(k => { const hit = g.filter(x => x.some(y => (W.claimSame || []).some(p => (p[0] === k && p[1] === y) || (p[0] === y && p[1] === k)))); const n = [k, ...hit.flat()]; hit.forEach(h => g.splice(g.indexOf(h), 1)); g.push(n); }); return g.length; };
  /* 一個主張的八個面向。三項是判讀，五項由固定規則推得。不相加、不排名；查不到依據就是「尚無法評估」 */
  const dims = (W, c) => {
    const E = c.ev.map(e => ({ s:e[0], r:e[1], ...paperOf(W, e[0]) })), sup = E.filter(e => 'DPI'.includes(e.r)), D = E.filter(e => e.r === 'D'), P = E.filter(e => 'DP'.includes(e.r)), bad = E.filter(e => !e.ext && e.k === c.main && flagged(W, e.k)), full = sup.filter(e => e.read === 'full').length, pre = sup.filter(e => /^arXiv/i.test(e.ref?.[5] || '')).length, n = teams(W, D.filter(e => !e.ext).map(e => e.k)), O = E.filter(e => e.r === 'O').length, M = E.filter(e => e.r === 'M').length, part = E.filter(e => e.r === 'P').length;
    const coi = P.map(e => W.coi?.[e.k]), yes = P.filter(e => W.coi?.[e.k]?.[0] === 'yes'), no = coi.filter(x => x?.[0] === 'none').length, nt = E.filter(e => !e.ext && (e.k === c.main || 'DPIO'.includes(e.r)) && W.notices?.[e.k]);
    return [
      ['來源品質', bad.length ? 'low' : !sup.length ? 'na' : full && !pre ? 'ok' : 'mid', bad.length ? `主要來源已被期刊${W.noticeKinds[W.notices[bad[0].k][0]].replace('期刊', '')}` : sup.length ? `${sup.length} 篇支持的論文，${full} 篇讀過全文的重點段落，${sup.length-full} 篇只讀過摘要${pre ? `，${pre} 篇是預印本` : ''}。期刊名氣與引用次數不列入` : '沒有可用的支持論文', 'rule'],
      ['研究方法', ...c.method, 'read'], ['樣本與研究範圍', ...c.sample, 'read'],
      ['重複驗證程度', !D.length || bad.length ? 'na' : n > 2 ? 'ok' : n > 1 ? 'mid' : 'low', !D.length || bad.length ? '沒有可用的直接證據，談不上重複驗證' : `直接證據來自 ${n} 個沒有共同作者的團隊。只看本站收錄的論文，不代表世界上沒有其他人重做`, 'rule'],
      ['結果一致性', O || M ? 'low' : part ? 'mid' : D.length > 1 ? 'ok' : 'na', O || M ? [O ? `${O} 篇反駁` : '', M ? `${M} 篇質疑方法` : ''].filter(Boolean).join('，') : part ? `有 ${part} 篇只支持一部分` : D.length > 1 ? `${D.length} 篇直接證據的方向一致` : '直接證據不到兩篇，沒有東西可以比較', 'rule'],
      ['統計不確定性', ...c.stat, 'read'],
      ['利益衝突', yes.length ? 'low' : P.length && no === P.length ? 'ok' : 'na', yes.length ? yes.map(e => `${e.ref[1]} ${String(e.ref[4]).slice(0, 4)}：${W.coi[e.k][1]}`).join('；')+'。有揭露不代表結果有問題' : !P.length ? '沒有直接或部分支持的論文可以檢查' : no === P.length ? `${no} 篇的作者都聲明沒有利益衝突` : `${P.length} 篇中有 ${P.length-no} 篇還沒查到聲明`, 'rule'],
      ['後續修正或爭議', nt.length || O || M ? 'low' : 'na', [nt.length ? nt.map(e => `${e.ref[1]} ${String(e.ref[4]).slice(0, 4)}：${W.noticeKinds[W.notices[e.k][0]]}`).join('、') : '', O || M ? `有 ${O+M} 篇反駁或質疑${E.some(e => e.r === 'R') ? '，原作者已回應' : ''}` : ''].filter(Boolean).join('；') || '沒有查到更正或爭議。沒查到不代表沒有', 'rule']
    ];
  };
  /* 依證據推得的狀態，用來核對人工填的狀態 */
  const claimState = (W, c) => { const r = k => c.ev.filter(e => e[1] === k), D = r('D'), bad = c.ev.some(e => e[0] === 'r:'+c.main && flagged(W, c.main)); return bad ? 'hold' : r('O').length && !D.length ? 'refuted' : D.length && (r('O').length || r('M').length) ? 'split' : D.length ? teams(W, D.filter(e => e[0].startsWith('r:')).map(e => e[0].slice(2))) > 1 ? 'firm' : 'single' : 'indirect'; };

  /* ── 知識缺口 ──  每一筆 { kind, name, to, dom, why, basis }
     basis：S 論文或來源明確指出｜R 依本站的證據規則推得｜E 本站編輯整理｜L 只是本站沒有收錄，不代表世界上沒有研究 */
  const gaps = W => {
    const TT = Object.fromEntries(W.tech.map(t => [t.id, t])), out = [], add = (kind, name, to, dom, why, basis) => out.push({ kind, name, to, dom, why, basis }), yr = r => String(W.refs[r]?.[4]).slice(0, 4), nick = r => `${W.refs[r][1]} ${yr(r)}`;
    Object.entries(W.unknown).forEach(([d, u]) => { u.lack.forEach(x => add('lack', x, 'u-'+d, d, '這個領域回答核心問題時缺少的證據', 'E')); u.core.forEach(x => add('open', x, 'u-'+d, d, '列在這個領域尚未解決的核心問題', 'E')); });
    W.problems.forEach(q => add('open', q.name, 'q-'+q.id, q.dom, `目前只知道：${q.known}`, 'E'));
    Object.entries(W.depth).forEach(([t, d]) => { d.open.forEach(o => add('open', o[0], 't-'+t, TT[t]?.dom, `${o[1]}（${o[2].map(nick).join('、')}）`, 'S')); d.views.forEach(v => add('clash', v.q, 't-'+t, TT[t]?.dom, v.now, 'S')); (d.drivers || []).filter(x => x.ev === 'none').forEach(x => add('lack', `${x.n}對昆蟲的影響`, 't-'+t, TT[t]?.dom, x.now, 'L')); });
    W.tech.forEach(t => { const s = W.status[t.id] || []; if (t.kind !== 'R' && s[0] && 'PN'.includes(s[0])) add('test', t.name, 't-'+t.id, t.dom, `證據狀態是「${W.proofs[s[0]][0]}」：${s[2]}`, 'R'); if (s[0] === 'M') add('clash', t.name, 't-'+t.id, t.dom, `證據狀態是「${W.proofs.M[0]}」：${s[2]}`, 'R'); if (s[1] === 0 || s[1] === 1) add('use', t.name, 't-'+t.id, t.dom, `應用狀態是「${W.uses[s[1]][0]}」：${s[3]}`, 'R'); });
    W.claims.forEach(c => { const d = TT[c.topics[0]]?.dom, x = dims(W, c)[3]; if (c.state === 'split') add('clash', c.t, 'c-'+c.id, d, dims(W, c)[4][2], 'S'); if (x[1] === 'low') add('rep', c.t, 'c-'+c.id, d, x[2], 'L'); if (c.state === 'indirect') add('rep', c.t, 'c-'+c.id, d, '還沒有研究直接而完整地檢驗，更談不上重複驗證', 'L'); });
    Object.entries(W.topAuthor).filter(([, x]) => x[1] >= 3 && x[1]/x[2] >= .4).forEach(([t, x]) => add('rep', TT[t]?.name, 't-'+t, TT[t]?.dom, `${x[2]} 篇代表論文中有 ${x[1]} 篇包含同一位作者（${x[0]}）`, 'L'));
    W.links.filter(l => l.base === 'X' && TT[l.a]?.dom !== TT[l.b]?.dom).forEach(l => add('cross', `${TT[l.a]?.name} → ${TT[l.b]?.name}`, 'x-'+l.a, TT[l.a]?.dom, `本站推論「${l.why}」，還沒有收錄到直接研究這一步的論文`, 'L'));
    W.netPaths.forEach(p => p.steps.slice(1).filter(s => 'MH'.includes(s[2])).forEach((s, i) => { const k = p.steps.indexOf(s); add('cross', `${p.steps[k-1][0]} → ${s[0]}`, 't-'+s[1], TT[s[1]]?.dom, s[3], 'L'); }));
    return out;
  };

  /* ── 跨領域網絡的邊 ──  現有關聯的依據換成四種之一。編輯推論一律當成本站假設，除非另外寫出機制 */
  const net = W => W.links.map(l => ({ id:l.id, a:l.a, b:l.b, why:l.why, k:l.base === 'D' ? 'D' : l.base === 'X' ? 'H' : 'I', src:(W.support[l.id] || []).map(s => s[0]) }));

  /* ── 複核紀錄 ──  把散在各處的判讀攤平成同一種格式。kind：orig 原始判讀｜ai AI 輔助複核｜human 人工獨立複核 */
  const verOf = (n, W, k) => { const s = n?.src || ''; return n?.read !== 'full' ? '摘要' : /預印本|arXiv/i.test(s) ? `預印本（${s}）` : W.readVer?.[k] || (/PMC/.test(s) ? `PMC 收錄的全文（${s}）` : `機構典藏的全文（${s}）`); };
  const reviews = W => Object.entries(W.paperNotes).flatMap(([k, n]) => { const x = W.recheck.items[k], C = W.recheck, v = verOf(n, W, k), f1 = W.firstRead?.[k], rd = f1?.[0] === 'none' ? '沒有讀到論文，只依新聞稿整理' : n.read === 'full' ? '方法、結果與討論的重點段落，沒有逐字讀完' : '只讀過摘要', l = [{ paper:k, kind:'orig', by:C.by, date:C.firstDate, ver:f1 ? f1[1] : v, read:rd, what:'方法、發現、貢獻與限制', res:x ? x.first : n.f, human:false }];
    if (x) l.push({ paper:k, kind:'ai', by:C.by, date:C.date, ver:x.basis === 'full' ? v : `沒有全文（${x.src}）`, read:x.basis === 'full' ? '全文的重點段落' : '沒有讀到全文', what:C.ask.join('、'), res:`${C.splits[x.split[0]]}：${x.split[1]}`, human:false });
    (x?.ai || []).forEach(a => l.push({ paper:k, kind:'ai', by:a.by, date:/^\d{4}/.test(a.date) ? a.date : `未提供（${a.added} 整合）`, ver:'未提供', read:a.read, what:`${a.items.length} 項說法`, res:Object.entries(C.aiMarks).map(([m, t]) => [a.items.filter(i => i[1] === m).length, t]).filter(z => z[0]).map(z => `${z[0]} 項${z[1]}`).join('，'), human:false }));
    if (x?.second) l.push({ paper:k, kind:'human', by:x.second.by, date:x.second.date, ver:x.second.ver || '未提供', read:x.second.read || '未提供', what:x.second.what || '未提供', res:x.second.result, human:true });
    return l; });

  /* 全站統計的唯一出處。網頁、README 與 tools/stats.js 都由這裡取數字，不另外手寫 */
  const stats = W => {
    const count = (l, f) => l.reduce((c, x) => { const k = f(x); c[k] = (c[k] || 0)+1; return c; }, {}), R = Object.keys(W.refs), L = W.links, PN = Object.values(W.paperNotes || {}), RC = Object.values(W.recheck?.items || {});
    const byTopic = Object.fromEntries(W.tech.map(t => { const l = W.refsOf[t.id] || [], bad = l.filter(r => flagged(W, r)), cm = l.filter(r => W.refMeta[r]?.[0] === 'cm' && !flagged(W, r)); return [t.id, { all:l.length, usable:l.length-bad.length-cm.length, comment:cm.length, flagged:bad.length }]; })), T = Object.values(byTopic);
    const lk = count(L, l => l.base), cf = count(L, l => l.conf), nat = count(L, l => l.nat), st = count(L, l => l.st), rd = count(PN, n => n.read), nt = count(Object.values(W.notices || {}), n => n[0]), F = W.frontier?.topics || {};
    return { domains:W.domains.length, topics:W.tech.length, links:L.length, papers:R.length, sources:Object.keys(W.sources).length, unknown:Object.values(W.unknown || {}).reduce((a, u) => a+u.core.length, 0), futures:(W.futures || []).length,
      direct:lk.D || 0, indirect:lk.I || 0, unrelated:lk.E || 0, noSource:lk.X || 0, high:cf['高'] || 0, mid:cf['中'] || 0, low:cf['低'] || 0,
      natC:nat.C || 0, natU:nat.U || 0, natM:nat.M || 0, natR:nat.R || 0, natK:nat.K || 0, natN:nat.N || 0, st1:st[1] || 0, st2:st[2] || 0, st0:st[0] || 0, st9:st[9] || 0,
      noAbstract:R.filter(r => !W.refMeta[r]?.[1]).length, shallow:Object.keys(W.sources).filter(k => (W.srcMeta[k]?.[1] ?? 0) < 2).length, topicsWithPapers:T.filter(x => x.all).length, topicsNoPapers:T.filter(x => !x.all).length, topicsFew:T.filter(x => x.all && x.usable < 3).length, topicsEnough:T.filter(x => x.usable > 2).length,
      notes:PN.length, readFull:rd.full || 0, readAbs:rd.abs || 0, readNone:rd.none || 0, relations:(W.paperLinks || []).length, relText:(W.paperLinks || []).filter(x => x[4] === 'T').length, relEdit:(W.paperLinks || []).filter(x => x[4] === 'E').length, depth:Object.keys(W.depth || {}).length, noDepth:W.tech.length-Object.keys(W.depth || {}).length, routes:(W.routes || []).length,
      concern:(nt.concern || 0)+(nt.retraction || 0), correction:nt.correction || 0, addendum:nt.addendum || 0, samePairs:(W.sameTeam || []).length, concentrated:Object.values(W.topAuthor || {}).filter(x => x[1] >= 3 && x[1]/x[2] >= .4).length,
      frontier:Object.keys(F).length, skipped:Object.keys(W.frontier?.skip || {}).length, requery:Object.keys(W.frontier?.was || {}).length, pubmed:Object.values(F).filter(f => f[2]?.pm).length,
      recheck:RC.length, recheckFull:RC.filter(x => x.basis === 'full').length, recheckAbs:RC.filter(x => x.basis === 'abs').length, recheckFix:RC.filter(x => x.final !== 'keep').length, second:RC.filter(x => x.second).length, aiReview:RC.filter(x => x.ai?.length).length, ...(W.claims && W.unknown && W.depth ? (g => ({ claims:W.claims.length, claimEv:W.claims.reduce((a, c) => a+c.ev.length, 0), claimTopics:new Set(W.claims.flatMap(c => c.topics)).size, extRefs:Object.keys(W.extRefs).length, ...Object.fromEntries(Object.keys(W.claimStates).map(k => ['cl_'+k, W.claims.filter(c => c.state === k).length])), gaps:g.length, oldText:(W.oldText || []).length, revs:reviews(W).length, revOrig:reviews(W).filter(r => r.kind === 'orig').length, revAi:reviews(W).filter(r => r.kind === 'ai').length, revHuman:reviews(W).filter(r => r.kind === 'human').length, ...Object.fromEntries(['lack','test','open','clash','rep','use','cross'].map(k => ['gap_'+k, g.filter(x => x.kind === k).length])) }))(gaps(W)) : {}), deep:Object.keys(W.paperDeep || {}).length, noRecheck:PN.length-RC.length, byTopic };
  };

  /* 完整性檢查。每一項回傳 { g 類別, n 名稱, sev error|warn|info, total 檢查數, bad: [[說明, 網址]] , how 怎麼檢查 } */
  const audit = W => {
    const out = [], add = (g, n, sev, total, bad, how) => out.push({ g, n, sev, total, bad, how }), dup = l => { const c = {}; l.forEach(x => c[x] = (c[x] || 0)+1); return Object.keys(c).filter(k => c[k] > 1); };
    const TT = Object.fromEntries(W.tech.map(t => [t.id, t])), DD = Object.fromEntries(W.domains.map(d => [d.id, d])), src = s => typeof s === 'string' && (s.startsWith('r:') ? !!W.refs[s.slice(2)] : !!W.sources[s]), tn = i => TT[i]?.name || i, L = W.links, ln = l => `${tn(l.a)} → ${tn(l.b)}`, sets = { 主題:[W.tech,'t'], 領域:[W.domains,'d'], 訊號:[W.signals,'s'], 近期研究:[W.papers,'r'], 未解問題:[W.problems,'q'], 機會:[W.opps,'o'], 融合:[W.fusions,'f'], 未來情境:[W.futures,'e'] };
    /* 1 ID */
    const all = Object.entries(sets).flatMap(([n, [l, p]]) => l.map(x => [n, x.id, p]));
    add('ID', 'ID 重複', 'error', all.length, Object.entries(sets).flatMap(([n, [l]]) => dup(l.map(x => x.id)).map(i => [`${n} ${i}`])), '同一類資料裡，ID 只能出現一次');
    add('ID', 'ID 格式錯誤', 'error', all.length, all.filter(x => !okId.test(x[1] || '')).map(x => [`${x[0]} ${x[1]}`]), '只能用英文字母與數字，網址才打得開');
    const B = W.baseline, ids = { domains:W.domains, tech:W.tech, signals:W.signals, papers:W.papers, problems:W.problems, opps:W.opps, fusions:W.fusions, futures:W.futures }, has = k => new Set(ids[k] ? ids[k].map(x => x.id) : Object.keys(k === 'refs' ? W.refs : W.sources));
    add('ID', '3.0 的 ID 遺失', 'error', Object.values(B.ids).reduce((a, l) => a+l.length, 0), Object.entries(B.ids).flatMap(([k, l]) => { const h = has(k); return l.filter(i => !h.has(i)).map(i => [`${k} ${i}`]); }), '和 3.0 保存的清單逐一比對');
    add('ID', '舊資料欄位被改動', 'error', B.tech_ || W.tech.length, Object.entries(B.ev).filter(([i, e]) => TT[i] && TT[i].ev !== e).map(([i]) => [tn(i), 't-'+i]), '遷移只新增欄位，原本的 ev 必須不變');
    /* 2 主題 */
    const need = ['name','dom','stage','ev','conf','brk','neck','next','orgs','src'];
    add('主題', '必要欄位缺漏', 'error', W.tech.length*need.length, W.tech.flatMap(t => need.filter(k => t[k] === undefined || t[k] === '').map(k => [`${t.name}：${k}`, 't-'+t.id])), '十個必要欄位都要有值');
    add('主題', '所屬領域不存在', 'error', W.tech.length, W.tech.filter(t => !DD[t.dom]).map(t => [t.name, 't-'+t.id]), '');
    add('主題', '名稱重複', 'error', W.tech.length, dup(W.tech.map(t => t.name)).map(n => [n]), '');
    add('主題', '領域指標不完整', 'error', W.tech.length*4, W.tech.filter(t => { const m = W.marks[t.id], f = W.frames[t.dom]; return !m || !f || f[1].length !== 4 || m.length !== 4 || m.some(x => !Number.isInteger(x[0]) || x[0] < 0 || x[0] > 4 || !x[1]); }).map(t => [t.name, 't-'+t.id]), '每個主題四項，等級 0–4，而且要有理由');
    add('主題', '證據或應用狀態缺漏', 'error', W.tech.length, W.tech.filter(t => { const s = W.status[t.id]; return !s || !W.proofs[s[0]] || !W.uses[s[1]] || !s[2] || !s[3]; }).map(t => [t.name, 't-'+t.id]), '兩個維度都要有值與理由');
    add('主題', '指標掛到不存在的主題', 'error', Object.keys(W.marks).length+Object.keys(W.status).length, [...Object.keys(W.marks), ...Object.keys(W.status), ...Object.keys(W.refsOf), ...Object.keys(W.frontier.topics)].filter(i => !TT[i]).map(i => [i]), '');
    add('主題', '狀態互相矛盾', 'warn', W.tech.length, W.tech.filter(t => { const s = W.status[t.id]; if (!s) return false; const st = t.stage; return t.kind !== 'R' && ((st >= 5 && s[1] !== 'k' && s[1] < 3) || (st <= 2 && s[1] !== 'k' && s[1] >= 3)) || (s[0] === 'N' && s[1] !== 'k' && s[1] >= 3); }).map(t => [`${t.name}：第 ${t.stage} 階段，${W.uses[W.status[t.id][1]][0]}`, 't-'+t.id]), '例如標為高階段，應用狀態卻還在試用');
    add('主題', '可信度高但證據不足', 'warn', W.tech.length, W.tech.filter(t => t.conf === '高' && ['P','N'].includes(W.status[t.id]?.[0])).map(t => [`${t.name}：${W.proofs[W.status[t.id][0]][0]}`, 't-'+t.id]), '舊的可信度是指「資料正確」，不是「技術已證實」，兩者不同時列出');
    add('主題', '代表論文少於三篇', 'info', W.tech.length, W.tech.filter(t => { const n = evidence(W, t.id).n; return n > 0 && n < 3; }).map(t => [`${t.name}：${evidence(W, t.id).n} 篇`, 't-'+t.id]), '研究品質顯示「資料不足」，不推估整個主題');
    add('主題', '代表論文的作者重疊', 'info', W.sameTeam.length, W.sameTeam.map(p => { const t = Object.keys(W.refsOf).find(i => W.refsOf[i].includes(p[0]) && W.refsOf[i].includes(p[1])); return [`${tn(t)}：${W.refs[p[0]][1]} 與 ${W.refs[p[1]][1]}，共同作者 ${p[2]} 人`, 't-'+t]; }), '不能當成互相獨立的證據');
    add('主題', '沒有代表論文', 'info', W.tech.length, W.tech.filter(t => !(W.refsOf[t.id] || []).length).map(t => [t.name, 't-'+t.id]), '多半是產業型主題');
    const deg = {}; L.forEach(l => [l.a, l.b].forEach(i => deg[i] = (deg[i] || 0)+1));
    add('主題', '沒有任何關聯', 'warn', W.tech.length, W.tech.filter(t => !deg[t.id]).map(t => [t.name, 't-'+t.id]), '');
    /* 知識深度 */
    const PN = W.paperNotes, PL = W.paperLinks, DP = Object.entries(W.depth), yr = k => String(W.refs[k]?.[4] || ''), RT = W.routes;
    add('知識深度', '論文說明不完整', 'error', Object.keys(PN).length, Object.entries(PN).filter(([k, n]) => !W.refs[k] || !W.roles[n.role] || !['a','e','o'].includes(n.by) || !['full','abs','none'].includes(n.read) || ['m','f','c','l'].some(x => !n[x])).map(([k]) => [W.refs[k]?.[0] || k]), '每篇都要有角色、方法、發現、貢獻、限制與讀取程度');
    add('知識深度', '代表論文缺少說明', 'error', DP.length, DP.flatMap(([t]) => (W.refsOf[t] || []).filter(r => !PN[r]).map(r => [`${tn(t)}：${W.refs[r]?.[0] || r}`, 't-'+t])), '有發展脈絡的主題，每篇代表論文都要說明');
    add('知識深度', '讀取程度和登錄不符', 'error', Object.keys(PN).length, Object.entries(PN).filter(([k, n]) => { const r = W.refMeta[k]?.[1]; return (n.read === 'full' && !n.src) || (n.read === 'none') !== (r === 0) || (n.read !== 'none' && !r); }).map(([k, n]) => [`${W.refs[k]?.[0] || k}：標為 ${n.read}`]), '說讀過全文就要寫明全文出處；沒讀到摘要的不能標成讀過');
    add('知識深度', '論文關係不成立', 'error', PL.length, PL.filter(([a, b, k, w, e]) => !W.refs[a] || !W.refs[b] || a === b || !W.paperRel[k] || !w || !['T','E'].includes(e) || yr(a).slice(0, 4) > yr(b).slice(0, 4)).map(([a, b]) => [`${a} → ${b}`]), '兩篇都要存在，而且後者不能比前者早');
    add('知識深度', '論文關係重複', 'error', PL.length, dup(PL.map(x => x[0]+'>'+x[1])).map(x => [x]), '');
    add('知識深度', '脈絡引用了不存在的論文', 'error', DP.length, DP.flatMap(([t, d]) => [...d.threads.flatMap(x => x.refs), ...d.views.flatMap(v => v.sides.flatMap(x => x[1])), ...d.open.flatMap(o => o[2]), ...d.apply.flatMap(x => x[3])].filter(r => !W.refs[r]).map(r => [`${tn(t)}：${r}`, 't-'+t])), '');
    add('知識深度', '觀點比較只有一方', 'error', DP.reduce((a, [, d]) => a+d.views.length, 0), DP.flatMap(([t, d]) => d.views.filter(v => v.sides.length < 2 || !v.now).map(v => [`${tn(t)}：${v.q}`, 't-'+t])), '至少要有兩種立場，並寫出目前的狀態');
    add('知識深度', '跨領域步驟沒有標明依據', 'error', RT.reduce((a, r) => a+r.steps.length-1, 0), [...RT.flatMap(r => r.steps.slice(1).filter(s => !TT[s[1]] || !['D','I','X'].includes(s[2]) || !s[3] || (s[2] !== 'X' && !s[4]?.length) || (s[4] || []).some(x => !W.refs[x])).map(s => [`${r.n}：${s[0]}`])), ...DP.flatMap(([t, d]) => d.apply.filter(x => !TT[x[0]] || !['D','I','X'].includes(x[2]) || (x[2] !== 'X') !== !!x[3].length).map(x => [`${tn(t)} → ${tn(x[0])}`, 't-'+t]))], '直接與間接證據要附論文，編輯推論不能附論文充數');
    add('知識深度', '被期刊表達關切的論文當成證據', 'error', Object.keys(W.notices).length, L.filter(l => l.base === 'D' && (W.support[l.id] || []).some(s => s[1] === 'D' && s[0].startsWith('r:') && flagged(W, s[0].slice(2)))).map(l => [ln(l), 'x-'+l.a]), '表達關切或撤稿的論文不能支持任何關聯');
    add('知識深度', '論文有期刊的正式聲明', 'info', Object.keys(W.refs).length, Object.entries(W.notices).map(([k, n]) => [`${W.refs[k]?.[1] || k}：${W.noticeKinds[n[0]]}，${n[1]}`]), '更正多半不影響結論；表達關切代表期刊正在處理問題');
    add('知識深度', '代表論文集中在同一位作者', 'info', Object.keys(W.topAuthor).length, Object.entries(W.topAuthor).filter(([, x]) => x[1] >= 3 && x[1]/x[2] >= .4).map(([t, x]) => [`${tn(t)}：${x[0]} 占 ${x[2]} 篇中的 ${x[1]} 篇`, 't-'+t]), '多篇論文互相支持，不等於多個團隊互相支持');
    add('知識深度', '有代表論文，但還沒有發展脈絡', 'info', W.tech.length, W.tech.filter(t => (W.refsOf[t.id] || []).length > 2 && !W.depth[t.id]).map(t => [t.name, 't-'+t.id]), '');
    /* 複核與統計 */
    const AI = { test:s => /claude|gpt|openai|gemini|copilot|llama|deepseek|grok|perplexity|人工智慧/i.test(s) || /\bAI\b/.test(s) }, RC = Object.entries(W.recheck.items), FINAL = W.recheck.finals;
    add('複核', '複核紀錄不完整', 'error', RC.length, RC.filter(([k, x]) => !PN[k] || !x.first || !x.again || !['full','abs'].includes(x.basis) || x.q?.length !== 6 || x.q.some(a => !W.recheck.marks[a[0]] || !a[1]) || !W.recheck.splits[x.split?.[0]] || !x.split[1] || !FINAL[x.final] || !x.todo?.length).map(([k]) => [W.refs[k]?.[0] || k]), '初次判讀、第二次判讀、依據、分歧、最終狀態與尚待確認都要有，六個問題都要回答');
    add('複核', '沒有全文卻標成完成複核', 'error', RC.length, RC.filter(([k, x]) => (x.basis === 'full') !== (PN[k]?.read === 'full') || (x.basis !== 'full') !== (x.final === 'pre')).map(([k]) => [W.refs[k]?.[0] || k]), '沒讀到全文的只能標為初步複核');
    add('複核', '第二人複核沒有署名', 'error', RC.length, RC.filter(([, x]) => x.second !== null && !(x.second?.by && x.second.by !== W.recheck.by && !AI.test(x.second.by) && x.second.date && x.second.result)).map(([k]) => [W.refs[k]?.[0] || k]), '同一個判讀者重看，或任何 AI 做的複核，都不能算成第二人');
    const AR = RC.flatMap(([k, x]) => (x.ai || []).map(a => [k, a])), DE = Object.entries(W.paperDeep), nm = k => W.refs[k]?.[0] || k;
    add('複核', 'AI 複核標示不完整', 'error', AR.length, AR.filter(([, a]) => !/AI/.test(a.type || '') || !a.by || !/未經.*人類/.test(a.status || '') || !a.read || !a.date || !/^\d{4}-\d\d-\d\d$/.test(a.added || '') || !a.via || !a.items?.length || a.items.some(i => !i[0] || !W.recheck.aiMarks[i[1]] || !i[2])).map(([k]) => [nm(k)]), '要寫明類型、複核者、未經人類確認、閱讀程度、日期與來源，並逐條核對');
    add('複核', '舊版判讀遺失', 'error', DE.length, DE.filter(([k]) => { const r = W.recheck.items[k]?.rev; return !r || r.length < 2 || r.some(v => !v.v || !v.date || !v.f || !v.l) || r.at(-1).f === PN[k]?.f; }).map(([k]) => [nm(k)]), '改寫判讀時，原本的文字要完整保留');
    add('複核', '分項判斷不完整', 'error', DE.length, DE.filter(([k, d]) => !W.refs[k] || !d.nature || !d.found?.length || !d.scope?.length || !d.limits?.length || !d.view || !(d.claims?.length > 1) || d.claims.some(c => !c[0] || !W.claimEv[c[1]] || !c[2])).map(([k]) => [nm(k)]), '發現、範圍、限制、分項狀態與依據都要有');
    add('複核', '因果寫得太滿', 'error', DE.length, DE.filter(([, d]) => d.claims.some(c => /造成|導致|原因是/.test(c[0]) && ['obs','assoc'].includes(c[1]))).map(([k]) => [nm(k)]), '觀察到或有關聯，都不能當成原因');
    add('複核', '爭議只寫了一方', 'error', DE.length, DE.filter(([, d]) => d.dispute && (d.dispute.sides.length < 2 || d.dispute.sides.some(s => !s.who || !s.role || !s.says?.length || !/^10\.\d{4,}\//.test(s.ref?.doi || '') || !s.ref.t || !s.ref.j || !s.ref.y || !s.ref.read) || !d.claims.some(c => c[1] === 'dispute'))).map(([k]) => [nm(k)]), '質疑與回應都要有觀點、書目、DOI 與閱讀程度，而且分項判斷要標出爭議');
    add('複核', '還沒有第二人複核', 'info', Object.keys(PN).length, Object.keys(PN).filter(k => !W.recheck.items[k]?.second).map(k => [`${W.refs[k][1]} ${yr(k).slice(0, 4)}${W.recheck.items[k] ? '：同一判讀者重看過' : ''}`]), '沒有真正的第二個人看過，就一直顯示未複核');
    const DR = DP.flatMap(([t, d]) => (d.drivers || []).map(x => [t, x]));
    add('複核', '原因比較不完整', 'error', DR.length, DR.filter(([, x]) => !x.n || !W.driverEv[x.ev] || !x.now || (x.ev !== 'none' && !x.rows.length) || x.rows.some(r => !W.refs[r[0]] || !W.driverKind[r[1]] || !r[2] || !r[3] || !r[4] || flagged(W, r[0]))).map(([t, x]) => [`${tn(t)}：${x.n}`, 't-'+t]), '每一列都要有結論、範圍與限制，並標明是關聯、推測還是沒有量測');
    /* 知識主張、缺口與網絡 */
    const CL = W.claims, okS = s => s.startsWith('r:') ? !!W.refs[s.slice(2)] : s.startsWith('x:') && !!W.extRefs[s.slice(2)], cn = c => [c.t, 'c-'+c.id], dois = new Set(Object.values(W.refs).map(r => String(r[5]).toLowerCase()));
    add('主張', '主張欄位不完整', 'error', CL.length, CL.filter(c => !okId.test(c.id || '') || !c.t || !c.d || !W.refs[c.main] || !c.topics?.length || c.topics.some(t => !TT[t]) || !W.claimStates[c.state] || !c.ev?.length || !W.causeTypes[c.cause?.[0]] || !c.cause[1] || ['method','sample','stat'].some(k => !W.dimLevels[c[k]?.[0]] || !c[k][1]) || !c.open?.length || !/^\d{4}-\d\d-\d\d$/.test(c.last || '')).map(cn), '名稱、描述、主題、來源、證據、因果、三項判讀與尚待確認都要有');
    add('主張', '主張編號重複', 'error', CL.length, dup(CL.map(c => c.id)).map(x => [x]), '');
    add('主張', '證據對不到來源', 'error', CL.reduce((a, c) => a+c.ev.length, 0), CL.filter(c => c.ev.some(e => !okS(e[0])) || dup(c.ev.map(e => e[0])).length || !c.ev.some(e => e[0] === 'r:'+c.main)).map(cn), '每筆證據都要對到登錄過的論文，同一篇只能出現一次，主要論文要在裡面');
    add('主張', '證據關係不清楚', 'error', CL.reduce((a, c) => a+c.ev.length, 0), CL.filter(c => c.ev.some(e => !W.relTypes[e[1]] || !e[2] || (e[1] === 'R') !== !!e[3] || (e[3] && !c.ev.some(z => z[0] === e[3] && 'OM'.includes(z[1]))))).map(cn), '關係只能是七種之一，並寫明理由；作者回應要指出回應哪一篇反駁或質疑');
    add('主張', '狀態和證據不符', 'error', CL.length, CL.filter(c => c.state !== claimState(W, c)).map(c => [`${c.t}：標為「${W.claimStates[c.state]?.[0]}」，依證據應為「${W.claimStates[claimState(W, c)][0]}」`, 'c-'+c.id]), '用規則重新推一次。引用幾篇不影響結果');
    add('主張', '只讀摘要卻說方法充分', 'error', CL.length, CL.filter(c => c.method[0] === 'ok' && !c.ev.some(e => 'DPO'.includes(e[1]) && paperOf(W, e[0]).read === 'full')).map(cn), '至少要有一篇主要證據讀過全文，才能說研究方法依據充分');
    add('主張', '把關聯寫成因果', 'error', CL.length, CL.filter(c => (c.cause[0] === 'exp' && !c.ev.some(e => 'DPO'.includes(e[1]) && e[0].startsWith('r:') && ['ex','rct','rep','tr'].includes(W.refMeta[e[0].slice(2)]?.[0]))) || (/造成|導致/.test(c.t) && c.cause[0] === 'na')).map(cn), '要有實際改變條件的研究，才能標為實驗支持');
    add('主張', '歷史判斷不完整', 'error', CL.length, CL.filter(c => !(c.hist?.length > 1) || c.hist.some(h => !h[0] || !h[1] || !h[2] || !h[3]) || c.hist.some((h, i) => i && h[0] < c.hist[i-1][0]) || !c.hist[0][4]).map(cn), '至少要有第一次的判讀原文，並依時間排列');
    add('主張', '爭議文獻登錄有誤', 'error', Object.keys(W.extRefs).length, Object.entries(W.extRefs).filter(([k, r]) => r.length !== 7 || !/^10\.\d{4,}\//.test(r[5]) || dois.has(r[5].toLowerCase()) || !r[6] || !CL.some(c => c.ev.some(e => e[0] === 'x:'+k))).map(([k, r]) => [r[0] || k]), '要有 DOI 與閱讀程度，不能和代表論文重複，而且要被用到');
    add('主張', '共同作者沒有核對', 'error', CL.length, W.claimSame ? [] : [['缺少 claimSame']], '由 tools/stats.js 計算');
    const GP = gaps(W); add('缺口', '缺口沒有說明原因', 'error', GP.length, GP.filter(g => !g.name || !g.why || !W.gapKinds[g.kind] || !W.gapBasis[g.basis] || !DD[g.dom]).map(g => [g.name || g.kind, g.to]), '每個缺口都要寫明為什麼，以及判斷依據');
    add('缺口', '把沒有收錄當成沒有研究', 'error', GP.length, GP.filter(g => g.basis === 'L' && /(?<!不代表)世界上沒有|從來沒有人|沒有任何研究/.test(g.why)).map(g => [g.name, g.to]), '本站沒有收錄，只能說本站沒有收錄');
    const NS = W.netPaths.flatMap(p => p.steps.slice(1).map(s => [p, s])); add('網絡', '跨領域步驟依據有誤', 'error', NS.length, NS.filter(([, s]) => !TT[s[1]] || !W.netBasis[s[2]] || !s[3] || (s[2] === 'H') !== !s[4].length || s[4].some(x => !okS(x))).map(([p, s]) => [`${p.n}：${s[0]}`]), '直接、間接與機制推論要附來源；本站假設不能附來源充數');
    add('複核', '複核類型混淆', 'error', reviews(W).length, reviews(W).filter(r => !['orig','ai','human'].includes(r.kind) || !r.by || !r.date || !r.ver || !r.read || !r.res || r.human !== (r.kind === 'human') || (r.kind === 'human' && AI.test(r.by)) || (r.kind !== 'human' && !AI.test(r.by))).map(r => [`${W.refs[r.paper][1]}：${r.by}`]), 'AI 與人分開計算，每筆都要有版本、範圍與結果');
    const S = stats(W), sum = (n, a, b) => a === b ? [] : [[`${n}：${a} 與 ${b}`]];
    add('統計', '分項加總和總數不符', 'error', 9, [...sum('關聯的支持程度', S.direct+S.indirect+S.unrelated+S.noSource, S.links), ...sum('關聯的可信度', S.high+S.mid+S.low, S.links), ...sum('關聯的性質', S.natC+S.natU+S.natM+S.natR+S.natK+S.natN, S.links), ...sum('關聯的狀態', S.st1+S.st2+S.st0+S.st9, S.links), ...sum('論文說明的讀取程度', S.readFull+S.readAbs+S.readNone, S.notes), ...sum('論文關係的依據', S.relText+S.relEdit, S.relations), ...sum('主題的論文數', S.topicsEnough+S.topicsFew+S.topicsNoPapers, S.topics), ...sum('論文前沿的主題', S.frontier+S.skipped, S.topics), ...sum('期刊聲明', S.concern+S.correction+S.addendum, Object.keys(W.notices).length)], '由資料重新加總');
    add('統計', '論文摘述有兩個版本', 'error', Object.keys(PN).length, Object.keys(PN).filter(k => W.refs[k] && W.refs[k][6] !== PN[k].f).map(k => [W.refs[k][0]]), '論文清單與論文說明要寫同一句話');
    add('統計', '查詢核對用的論文數過期', 'error', Object.keys(W.frontier.topics).length, Object.entries(W.frontier.topics).filter(([t, f]) => (f[2]?.rec ? f[2].rec[1] : 0) !== (W.refsOf[t] || []).length).map(([t]) => [tn(t), 't-'+t]), '漏收率的分母要等於目前的代表論文數');
    add('統計', '作者集中的分母過期', 'error', Object.keys(W.topAuthor).length, Object.entries(W.topAuthor).filter(([t, x]) => x[2] !== (W.refsOf[t] || []).length).map(([t]) => [tn(t), 't-'+t]), '');
    add('統計', '撤稿檢查沒有涵蓋全部論文', 'error', 1, sum('檢查篇數', W.retractionCheck.checked, S.papers), '');
    /* 3 來源與論文 */
    const holders = [['主題', W.tech, 't'], ['訊號', W.signals, 's'], ['近期研究', W.papers, 'r'], ['未解問題', W.problems, 'q'], ['機會', W.opps, 'o'], ['融合', W.fusions, 'f'], ['趨勢', W.trends, '']], refUse = [...holders.flatMap(([n, l, p]) => l.map(x => [n, x.name || x.id, x.src, p && p+'-'+x.id])), ...W.domains.flatMap(d => d.breaks.map(b => ['領域突破', d.name, b[1], 'd-'+d.id])), ...L.flatMap(l => l.srcs.map(s => ['關聯', ln(l), s, 'x-'+l.a])), ...W.futures.flatMap(f => f.src.map(s => ['未來情境', f.name, s, 'e-'+f.id])), ...Object.entries(W.unknown).flatMap(([d, u]) => u.src.map(s => ['未知問題', DD[d]?.name || d, s, 'u-'+d])), ...Object.entries(W.srcMore).flatMap(([t, l]) => l.map(s => ['主題補充', tn(t), s, 't-'+t])), ...Object.entries(W.refsOf).flatMap(([t, l]) => l.map(s => ['代表論文', tn(t), 'r:'+s, 't-'+t]))];
    add('來源', '引用了不存在的來源或論文', 'error', refUse.length, refUse.filter(x => !src(x[2])).map(x => [`${x[0]}「${x[1]}」引用 ${x[2]}`, x[3]]), '所有引用都要找得到對應的登錄');
    add('來源', '來源登錄不完整', 'error', Object.keys(W.sources).length, Object.entries(W.sources).filter(([k, s]) => !s[0] || !/^https?:\/\//.test(s[1]) || !s[2] || !W.srcMeta[k]).map(([k, s]) => [`${k} ${s[0] || ''}`]), '要有名稱、網址、日期、類型與查證層級');
    const doi = Object.entries(W.refs).map(([k, r]) => [k, String(r[5]).toLowerCase()]);
    add('來源', '論文登錄不完整', 'error', doi.length, Object.entries(W.refs).filter(([k, r]) => !r[0] || !r[1] || !r[4] || !/^(10\.\d{4,}\/\S+|arXiv:\d{4}\.\d{4,5})$/i.test(r[5]) || !r[6] || !W.refMeta[k] || !W.designs[W.refMeta[k][0]]).map(([k, r]) => [`${k} ${r[0]}`]), '要有標題、作者、日期、DOI、說明與研究類型');
    add('來源', '同一篇論文重複登錄', 'error', doi.length, dup(doi.map(x => x[1])).map(d => [d]), '以 DOI 或 arXiv 編號比對');
    add('來源', '同一網址重複登錄', 'warn', Object.keys(W.sources).length, dup(Object.values(W.sources).map(s => s[1].replace(/\/$/, ''))).map(u => [Object.entries(W.sources).filter(([, s]) => s[1].replace(/\/$/, '') === u).map(x => x[1][0]).join('、')]), '');
    add('來源', '日期在資料整理日之後', 'error', doi.length+Object.keys(W.sources).length, [...Object.values(W.refs).map(r => [r[0], r[4]]), ...Object.values(W.sources).map(s => [s[0], s[2]])].filter(x => /^\d{4}-\d\d/.test(x[1]) && x[1] > W.checked).map(x => [`${x[0]}：${x[1]}`]), '');
    const used = new Set(refUse.map(x => x[2]).concat(Object.keys(W.sources).filter(k => JSON.stringify([W.ledger, W.briefs, W.culture, W.wildcards, W.extra, W.domains, W.countries]).includes(`"${k}"`))));
    add('來源', '登錄了但沒有被引用', 'info', doi.length+Object.keys(W.sources).length, [...Object.keys(W.refs).filter(k => !used.has('r:'+k)).map(k => [W.refs[k][0]]), ...Object.keys(W.sources).filter(k => !used.has(k)).map(k => [W.sources[k][0]])], '不是錯誤，只是可以整理');
    add('來源', '被撤稿的論文', 'error', W.retractionCheck.checked, W.retractionCheck.found ? [[`${W.retractionCheck.found} 篇`]] : [], `${W.retractionCheck.date} 以 OpenAlex 查詢，不會自動更新`);
    add('來源', '只讀過搜尋摘要或機構首頁', 'info', Object.keys(W.sources).length, Object.keys(W.sources).filter(k => (W.srcMeta[k]?.[1] ?? 0) < 2).map(k => [W.sources[k][0]]), '頁面上都有標示');
    add('來源', '論文沒有取得摘要', 'info', doi.length, Object.keys(W.refMeta).filter(k => W.refMeta[k][1] === 0).map(k => [W.refs[k]?.[0] || k]), '這些論文最多只能算間接支持');
    /* 4 關聯 */
    add('關聯', '起點或終點不存在', 'error', L.length, L.filter(l => !TT[l.a] || !TT[l.b] || l.a === l.b).map(l => [`${l.a} → ${l.b}`]), '');
    add('關聯', '重複的關聯', 'error', L.length, dup(L.map(l => l.a+'>'+l.b)).map(x => [x.split('>').map(tn).join(' → ')]), '方向相反的兩條不算重複');
    add('關聯', '類型或原因缺漏', 'error', L.length, L.filter(l => !W.linkTypes[l.type] || !l.why).map(l => [ln(l), 'x-'+l.a]), '');
    add('關聯', '3.0 的關聯被改動', 'error', B.links.length, B.links.map((x, i) => [x, L[i]]).filter(([x, l]) => !l || l.a !== x[0] || l.b !== x[1] || (l.type0 || l.type) !== x[2] || (l.why0 || l.why) !== x[4] || W.linkEv[l.id][1] !== x[3]).map(([x]) => [`${tn(x[0])} → ${tn(x[1])}`]), '起點、終點與舊可信度不變；更正過的類型與原因要保留原值');
    add('關聯', '引用沒有標明支持關係', 'error', L.reduce((a, l) => a+l.srcs.length, 0), L.filter(l => { const a = [...l.srcs].sort().join(), S = W.support[l.id] || []; return a !== S.map(x => x[0]).sort().join() || S.some(x => !W.rels[x[1]] || !x[2]); }).map(l => [ln(l), 'x-'+l.a]), '每一筆引用都要說明來源實際講了什麼');
    add('關聯', '可信度和規則不符', 'error', L.length, L.filter(l => { const j = judge(W, l); return j.conf !== l.conf || j.base !== l.base; }).map(l => [`${ln(l)}：顯示${l.conf}，規則為${judge(W, l).conf}`, 'x-'+l.a]), '用規則重新計算一次');
    add('關聯', '有引用但不支持關係', 'warn', L.length, L.filter(l => l.base === 'E').map(l => [ln(l), 'x-'+l.a]), '來源只談到其中一端，可信度一律為低，等待更好的來源');
    add('關聯', '編輯推論，沒有來源', 'info', L.length, L.filter(l => l.base === 'X').map(l => [ln(l), 'x-'+l.a]), '');
    add('關聯', '沒有標明性質、狀態與方向', 'error', L.length, L.filter(l => !W.natures[l.nat] || !W.states[l.st] || ![0,1,9].includes(l.dir)).map(l => [ln(l), 'x-'+l.a]), '每條都要說明是因果、採用、間接、相關或比較，以及發生了沒有');
    add('關聯', '沒有來源卻寫出判斷', 'error', L.length, L.filter(l => l.base === 'X' && (l.nat !== 'N' || l.st !== 9 || l.dir !== 9)).map(l => [ln(l), 'x-'+l.a]), '編輯推論一律標為無法判定、未查證');
    add('關聯', '把可能寫成已發生', 'error', L.length, L.filter(l => l.type === 'eff' && (l.base !== 'D' || l.st !== 1)).map(l => [ln(l), 'x-'+l.a]), '標為「已觀察到的影響」時，必須有來源直接記錄它已經發生');
    add('關聯', '只有相關，卻標為影響', 'warn', L.length, L.filter(l => l.type === 'eff' && l.nat === 'R').map(l => [ln(l), 'x-'+l.a]), '來源只看到一起變化，需要更強的證據才能說是影響');
    add('關聯', '更正沒有保留原值或原因', 'error', Object.keys(W.linkFix).length, Object.entries(W.linkFix).filter(([i, f]) => !L[i] || Object.entries(f).some(([k, v]) => L[i][k+'0'] === undefined || !v[1])).map(([i]) => [L[i] ? ln(L[i]) : i]), '');
    add('關聯', '來源也支持反方向', 'info', L.length, L.filter(l => l.dir === 1).map(l => [ln(l), 'x-'+l.a]), '兩者互相影響，箭頭只代表本站選的主要方向');
    add('關聯', '代表路徑斷掉', 'error', W.chains.length, W.chains.filter(c => c.path.some((b, i) => i && !L.some(l => l.a === c.path[i-1] && l.b === b))).map(c => [c.name]), '路徑上每一步都要有關聯');
    /* 5 未來情境與未知問題 */
    const F = W.futures, tops = t => new Set([...(W.refsOf[t] || []).map(r => 'r:'+r), TT[t]?.src, ...(W.srcMore[t] || [])]), eras = W.eras.map(e => e[0]);
    add('未來情境', '欄位缺漏', 'error', F.length*9, F.filter(f => !f.name || !eras.includes(f.tier) || !(f.path?.length >= 2) || !f.need || !f.block || !f.unsure || !f.sign || !f.hits?.length || !['推論','假設'].includes(f.base)).map(f => [f.name || f.id, 'e-'+f.id]), '路徑、條件、阻礙、影響、不確定性與跡象都要有');
    add('未來情境', '主題或領域不存在', 'error', F.length, F.filter(f => !TT[f.topic] || f.hits.some(h => !DD[h])).map(f => [f.name, 'e-'+f.id]), '');
    add('未來情境', '沒有任何引用', 'error', F.length, F.filter(f => !f.src?.length).map(f => [f.name, 'e-'+f.id]), '');
    add('未來情境', '引用和主題對不上', 'warn', F.length, F.filter(f => TT[f.topic] && !f.src.some(s => tops(f.topic).has(s))).map(f => [`${f.name}：引用中沒有一筆屬於「${tn(f.topic)}」`, 'e-'+f.id]), '至少一筆引用要是該主題自己的來源');
    add('未來情境', '把自己的領域算進影響', 'warn', F.length, F.filter(f => f.hits.includes(TT[f.topic]?.dom)).map(f => [f.name, 'e-'+f.id]), '影響清單只列其他領域');
    add('未來情境', '影響領域沒有對應關聯', 'info', F.reduce((a, f) => a+f.hits.length, 0), F.flatMap(f => { const d = TT[f.topic]?.dom, near = new Set(L.filter(l => TT[l.a]?.dom === d || TT[l.b]?.dom === d).flatMap(l => [TT[l.a]?.dom, TT[l.b]?.dom])); return f.hits.filter(h => !near.has(h)).map(h => [`${f.name} → ${DD[h]?.name || h}`, 'e-'+f.id]); }), '這個影響只是推測，關聯網絡裡還沒有任何連線');
    add('未知問題', '內容不完整', 'error', W.domains.length, W.domains.filter(d => { const u = W.unknown[d.id]; return !u || ['core','lack','need','dir','src'].some(k => !u[k]?.length) || u.debate?.length !== 2; }).map(d => [d.name, 'u-'+d.id]), '');
    /* 6 趨勢 */
    const FT = Object.entries(W.frontier.topics), ny = W.frontier.years[1]-W.frontier.years[0]+1;
    add('研究趨勢', '沒有標明期間與來源', 'error', FT.length+W.trends.length, [...FT.filter(([, f]) => !f[0] || f[1].length !== ny || f[1].some(n => !(n >= 0))).map(([i]) => [tn(i), 't-'+i]), ...W.trends.filter(t => !W.sources[t.src] || !(t.pts?.length > 1) || !t.unit).map(t => [t.name])], '論文趨勢要有查詢式與每一年的數字；其他趨勢要有來源、單位與年份');
    add('研究趨勢', '沒有記錄查詢方法與抽查', 'error', FT.length, FT.filter(([, f]) => { const m = f[2]; return !m || !['a','t'].includes(m.m) || !(m.hit >= 0 && m.hit <= 10) || !(m.sr >= 0) || !(m.rev >= 0); }).map(([i]) => [tn(i), 't-'+i]), '每個查詢都要記錄範圍、抽查結果與論文類型');
    add('研究趨勢', '抽查誤收太多', 'error', FT.length, FT.filter(([, f]) => f[2] && f[2].hit < 7).map(([i, f]) => [`${tn(i)}：10 篇只有 ${f[2].hit} 篇相關`, 't-'+i]), '10 篇中少於 7 篇相關就不採用');
    add('研究趨勢', '抽查有三成不相關', 'info', FT.length, FT.filter(([, f]) => f[2]?.hit === 7).map(([i]) => [tn(i), 't-'+i]), '可以看方向，數字不宜細比');
    add('研究趨勢', '查詢找不到本站的代表論文', 'info', FT.filter(([, f]) => f[2]?.rec).length, FT.filter(([, f]) => f[2]?.rec && !f[2].rec[0]).map(([i]) => [tn(i), 't-'+i]), '表示關鍵字會漏掉用詞不同的論文，實際數量比顯示的多');
    add('研究趨勢', '兩個資料庫的方向相反', 'warn', FT.filter(([i]) => heat2(W, i)).length, FT.filter(([i]) => { const p = heat2(W, i), h = heat(W, i); return p && h.k !== 'few' && ((h.r >= 1.15 && p < 1) || (h.r < .87 && p > 1)); }).map(([i]) => [`${tn(i)}：OpenAlex ${heat(W, i).r.toFixed(2)} 倍，PubMed ${heat2(W, i).toFixed(2)} 倍`, 't-'+i]), '生醫主題用 PubMed 再查一次，方向相反時不要採信');
    add('研究趨勢', '沒有評估，也沒有說明原因', 'error', W.tech.length, W.tech.filter(t => !W.frontier.topics[t.id] && !W.frontier.skip[t.id]).map(t => [t.name, 't-'+t.id]), '');
    add('研究趨勢', '不適合用論文數衡量', 'info', W.tech.length, W.tech.filter(t => !W.frontier.topics[t.id] && W.frontier.skip[t.id]).map(t => [`${t.name}：${W.frontier.skip[t.id]}`, 't-'+t.id]), '');
    return out;
  };
  return { paperOf, teams, dims, claimState, gaps, net, reviews, pair, flagged, judge, heat, heat2, evidence, stats, stale, months, audit };
})();
if (typeof globalThis !== 'undefined') globalThis.Rules = Rules;
