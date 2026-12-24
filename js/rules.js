/* 規則：可信度怎麼算、資料怎麼檢查。網站與命令列（tools/check.js）共用這一份，不碰畫面。 */
const Rules = (() => {
  const okId = /^[a-z][a-z0-9]*$/i, STRONG = ['ma','rv','pf'], OFFICIAL = ['統計或報告原文'], COURT = ['thaler'];
  /* 一筆來源實際能算什麼。沒讀到內容的「直接支持」最多只算間接 */
  const pair = (W, [s, rel]) => {
    const p = s.startsWith('r:'), m = p ? W.refMeta[s.slice(2)] : W.srcMeta[s], read = m ? (p ? m[1] : m[1] >= 2 ? 2 : 0) : 0;
    return { rel: rel === 'D' && !read ? 'I' : rel, read, strong: read === 2 && !!m && (p ? STRONG.includes(m[0]) : OFFICIAL.includes(m[0]) || COURT.includes(s)) };
  };
  /* 關聯的證據等級與可信度。引用幾篇不影響結果；要看有沒有直接支持、方法是否能整合多項研究、來源是否互相獨立 */
  const judge = (W, l) => {
    const S = W.support[l.id] || [], P = S.map(x => ({ ...pair(W, x), same: !!x[3] })), D = P.filter(x => x.rel === 'D'), indep = D.filter((x, i) => !x.same).length;
    const base = !S.length ? 'X' : D.length ? 'D' : P.some(x => x.rel === 'I') ? 'I' : 'E';
    let conf = base === 'D' ? (indep >= 2 || D.some(x => x.strong) ? '高' : '中') : '低', why = base === 'D' ? indep >= 2 ? `${indep} 個互相獨立的來源直接支持` : D.some(x => x.strong) ? '有整合多項研究的文獻、統計原文或判決直接支持' : '只有一個來源直接支持' : base === 'I' ? '來源只間接支持，或沒讀到內容' : base === 'E' ? '引用的來源沒有談到兩者的關係' : '沒有來源，是編輯推論';
    if (l.type === 'pot' && conf === '高') { conf = '中'; why += '；但影響還沒發生，最高只給中'; }
    return { base, conf, why };
  };
  /* 熱度：占全部論文的比例，2022–2024 相對於 2019–2021 */
  const heat = (W, id) => {
    const f = W.frontier.topics[id]; if (!f) return null; const c = f[1], A = W.frontier.all, y0 = W.frontier.years[0], sh = (a, b) => { let n = 0, d = 0; for (let y = a; y <= b; y++) { n += c[y-y0]; d += A[y-y0]; } return n/d; }, r = sh(2022, 2024)/(sh(2019, 2021) || NaN), n = c.slice(2022-y0, 2025-y0).reduce((a, b) => a+b, 0), old = c.slice(2019-y0, 2022-y0).reduce((a, b) => a+b, 0);
    return { r, n, old, k: n < 300 ? 'few' : old < 150 && r >= 3 ? 'new' : r >= 1.5 ? 'up2' : r >= 1.15 ? 'up' : r >= .87 ? 'flat' : 'down' };
  };
  const quality = (W, id) => { const l = (W.refsOf[id] || []).map(r => [r, W.refMeta[r]]).filter(x => x[1]); return { tier: l.length ? Math.max(...l.map(x => W.designs[x[1][0]][1])) : -1, list: l }; };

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
    add('主題', '沒有代表論文', 'info', W.tech.length, W.tech.filter(t => !(W.refsOf[t.id] || []).length).map(t => [t.name, 't-'+t.id]), '多半是產業型主題');
    const deg = {}; L.forEach(l => [l.a, l.b].forEach(i => deg[i] = (deg[i] || 0)+1));
    add('主題', '沒有任何關聯', 'warn', W.tech.length, W.tech.filter(t => !deg[t.id]).map(t => [t.name, 't-'+t.id]), '');
    /* 3 來源與論文 */
    const holders = [['主題', W.tech, 't'], ['訊號', W.signals, 's'], ['近期研究', W.papers, 'r'], ['未解問題', W.problems, 'q'], ['機會', W.opps, 'o'], ['融合', W.fusions, 'f'], ['趨勢', W.trends, '']], refUse = [...holders.flatMap(([n, l, p]) => l.map(x => [n, x.name || x.id, x.src, p && p+'-'+x.id])), ...W.domains.flatMap(d => d.breaks.map(b => ['領域突破', d.name, b[1], 'd-'+d.id])), ...L.flatMap(l => (W.linkEv[l.id]?.[2] ? W.linkEv[l.id][2].split(',') : []).map(s => ['關聯', ln(l), s, 'x-'+l.a])), ...W.futures.flatMap(f => f.src.map(s => ['未來情境', f.name, s, 'e-'+f.id])), ...Object.entries(W.unknown).flatMap(([d, u]) => u.src.map(s => ['未知問題', DD[d]?.name || d, s, 'u-'+d])), ...Object.entries(W.srcMore).flatMap(([t, l]) => l.map(s => ['主題補充', tn(t), s, 't-'+t])), ...Object.entries(W.refsOf).flatMap(([t, l]) => l.map(s => ['代表論文', tn(t), 'r:'+s, 't-'+t]))];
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
    add('關聯', '3.0 的關聯被改動', 'error', B.links.length, B.links.map((x, i) => [x, L[i]]).filter(([x, l]) => !l || l.a !== x[0] || l.b !== x[1] || l.type !== x[2] || l.why !== x[4] || W.linkEv[l.id][1] !== x[3]).map(([x]) => [`${tn(x[0])} → ${tn(x[1])}`]), '起點、終點、類型、原因與舊可信度都要保留');
    add('關聯', '引用沒有標明支持關係', 'error', L.reduce((a, l) => a+l.srcs.length, 0), L.filter(l => { const a = [...l.srcs].sort().join(), S = W.support[l.id] || []; return a !== S.map(x => x[0]).sort().join() || S.some(x => !W.rels[x[1]] || !x[2]); }).map(l => [ln(l), 'x-'+l.a]), '每一筆引用都要說明來源實際講了什麼');
    add('關聯', '可信度和規則不符', 'error', L.length, L.filter(l => { const j = judge(W, l); return j.conf !== l.conf || j.base !== l.base; }).map(l => [`${ln(l)}：顯示${l.conf}，規則為${judge(W, l).conf}`, 'x-'+l.a]), '用規則重新計算一次');
    add('關聯', '有引用但不支持關係', 'warn', L.length, L.filter(l => l.base === 'E').map(l => [ln(l), 'x-'+l.a]), '來源只談到其中一端，可信度一律為低，等待更好的來源');
    add('關聯', '編輯推論，沒有來源', 'info', L.length, L.filter(l => l.base === 'X').map(l => [ln(l), 'x-'+l.a]), '');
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
    add('研究趨勢', '尚未評估數量與熱度', 'info', W.tech.length, W.tech.filter(t => !W.frontier.topics[t.id]).map(t => [t.name, 't-'+t.id]), '多為產業、金融與娛樂主題，論文數不適合代表它們');
    return out;
  };
  return { pair, judge, heat, quality, audit };
})();
if (typeof globalThis !== 'undefined') globalThis.Rules = Rules;
