/* 共用工具與圖表。顏色全部走 CSS 變數，切換深淺色不必重畫 */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const by = (list, id) => list.find(x => x.id === id);
const dom = id => by(WP.domains, id);
const T = id => by(WP.tech, id);
const ofDom = id => WP.tech.filter(t => t.dom === id);
const avg = id => { const l = ofDom(id); return l.reduce((a, t) => a + stageOf(t), 0) / l.length; };
const ordered = () => WP.groups.flatMap(g => g[3]).map(dom);
const SHORT = ['基礎', '實驗', '原型', '工程', '商業', '普及'], RSHORT = ['提問', '模型', '初證', '重現', '接受', '基礎'];

/* 兩個維度。證據狀態用圓形：越實心，證據越獨立。應用狀態用階梯：格數越多，用得越廣。
   舊的 A–D 換算（clsOf、clsT）只留給資料頁的遷移對照 */
const KNOW = ['science','ecology','humanities'];
const clsOf = (ev, d, fix) => fix || (ev === 'A' ? KNOW.includes(d) ? 'A' : 'B' : ev === 'B' ? 'C' : 'D');
const clsT = t => clsOf(t.ev, t.kind === 'R' ? 'science' : '', WP.clsFix.t[t.id]);
const pOf = t => WP.status[t.id][0], uOf = t => WP.status[t.id][1];
function evShape(c, x, y, r) {
  const ring = `<circle cx="${x}" cy="${y}" r="${r-.75}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.5"/>`;
  if (c === 'V') return `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)"/>`;
  if (c === 'S') return `${ring}<circle cx="${x}" cy="${y}" r="${r*.5}" fill="var(--ink)"/>`;
  if (c === 'P') return `${ring}<path d="M${x} ${y-r}A${r} ${r} 0 0 0 ${x} ${y+r}Z" fill="var(--ink)"/>`;
  if (c === 'M') return `${ring}<path d="M${x} ${y}V${y-r}A${r} ${r} 0 0 0 ${x-r} ${y}ZM${x} ${y}V${y+r}A${r} ${r} 0 0 0 ${x+r} ${y}Z" fill="var(--ink)"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r-.75}" fill="var(--bg)" stroke="var(--${c === 'N' ? 'warn' : 'mute'})" stroke-width="1.8" stroke-dasharray="2.6 2"/>`;
}
const evIcon = c => `<svg class="ic" width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">${evShape(c, 7, 7, 6)}</svg>`;
const uIcon = u => `<svg class="ic" width="15" height="13" viewBox="0 0 16 14" aria-hidden="true">${u === 'k' ? '<path d="M8 1.5L14 7L8 12.5L2 7Z" fill="none" stroke="var(--ink)" stroke-width="1.5"/>' : [1,2,3,4].map(i => `<rect x="${(i-1)*4+.5}" y="${11-i*2.4}" width="2.8" height="${i*2.4+2}" rx="1" fill="var(--${i <= u ? 'ink' : 'rule'})"/>`).join('')}</svg>`;
const pTag = (c, why) => `<span class="ev" data-tip="證據：${WP.proofs[c][0]}|${esc(why || WP.proofs[c][1])}">${evIcon(c)}${WP.proofs[c][0]}</span>`;
const uTag = (u, why) => `<span class="ev" data-tip="應用：${WP.uses[u][0]}|${esc(why || WP.uses[u][1])}">${uIcon(u)}${WP.uses[u][0]}</span>`;
const tTag = t => { const s = WP.status[t.id]; return pTag(s[0], s[2])+uTag(s[1], s[3]); };
/* 推測：不是證據狀態，而是「還沒發生」 */
const specTag = hypo => `<span class="ev" data-tip="推測，還沒發生|${hypo ? '沒有足夠證據的假設' : '依現有資料延伸的推論'}">${evIcon(hypo ? 'N' : 'D')}${hypo ? '推測（假設）' : '推測（推論）'}</span>`;
/* 單筆資料（突破、訊號、研究）的標籤：由舊代碼換算，沒有應用資訊就不標應用 */
const evTag = (ev, d, fix) => { const c = clsOf(ev, d, fix); return c === 'A' ? pTag('S') : c === 'B' ? pTag('S', '有實際案例或統計')+uTag(3, '已有人在使用，或已經發生') : c === 'C' ? pTag('P') : specTag(ev === 'D'); };
const evWord = (ev, d, fix) => ({ A:'有實證支持', B:'有實證支持，部分應用', C:'初步證據', D:'推測' }[clsOf(ev, d, fix)]);
/* 時間軸事件：已經發生的事不套用證據狀態 */
const whenCls = e => e[0] > 2026 ? e[2] === 'D' ? 'N' : 'D' : e[2] === 'A' ? 'V' : e[2] === 'B' ? 'P' : e[2] === 'D' ? 'N' : 'D';
const whenTag = e => { const c = whenCls(e); return c === 'V' ? `<span class="ev">${evIcon('V')}已發生</span>` : c === 'P' ? `<span class="ev">${evIcon('P')}進行中</span>` : specTag(c === 'N'); };
const evLeg = () => Object.keys(WP.proofs).map(k => `<span>${evIcon(k)}${WP.proofs[k][0]}</span>`).join('');
const whenLeg = () => `<span>${evIcon('V')}已發生</span><span>${evIcon('P')}進行中</span><span>${evIcon('D')}推論</span><span>${evIcon('N')}未驗證假設</span>`;

/* 大型資料用到才載入。need(['proof']) 回傳 Promise；都載好了回傳 null */
const LAZY = { proof:'refs', measure:'marks', unknown:'unknown', future:'futures', map:'map', frontier:'frontier', baseline:'baseline', live:'live', depth:'depth', recheck:'recheck', claims:'claims', history:'oldText' }, waits = {};
const need = l => { const m = l.filter(n => !WP[LAZY[n]]); return m.length ? Promise.all(m.map(n => waits[n] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `data/${n}.js`; s.onload = () => WP[LAZY[n]] ? ok() : no(new Error(n)); s.onerror = () => { delete waits[n]; s.remove(); no(new Error(n)); }; document.head.append(s); }))) : null; };

/* 20 個領域的圖示：同一套細線，形狀各自不同 */
const GLYPH = {
  science:'M12 3v18M3 12h18M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5.6 5.6l12.8 12.8', ecology:'M12 21V10M12 14c-5 0-7-3-7-8c5 0 7 3 7 8ZM12 11c0-4 2-7 7-8c0 5-2 8-7 8', earth:'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M4 9c5 2 11 2 16 0M4 15c5-2 11-2 16 0', humanities:'M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1ZM20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1Z',
  ai:'M12 5v4M12 15v4M5 12h4M15 12h4M9 9h6v6H9ZM5 5m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M19 19m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', robotics:'M5 20h7M8 20v-5l5-4M13 11l5-5M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 15m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0', bio:'M7 3c0 6 10 6 10 12s0 6 0 6M17 3c0 6-10 6-10 12s0 6 0 6M8.5 6h7M8.5 18h7M10 12h4', bionic:'M12 6v13M12 9C8 3 3 4 3 8s5 5 9 4M12 9c4-6 9-5 9-1s-5 5-9 4M12 14c-3 0-6 2-5 5M12 14c3 0 6 2 5 5',
  energy:'M13 3L6 13h5l-1 8l8-11h-5Z', space:'M12 3c4 4 4 9 2 13h-4c-2-4-2-9 2-13ZM10 14l-4 4M14 14l4 4M12 16v5', materials:'M12 3l8 4.5v9L12 21l-8-4.5v-9ZM12 12l8-4.5M12 12v9M12 12L4 7.5', mobility:'M4 15l2-6h12l2 6v3H4ZM7.5 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16.5 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 14h16',
  health:'M3 12h4l2-6l4 12l3-8l1.5 2H21', cities:'M4 21V9l5-3v15M9 21V4l7 3v14M16 11l4 2v8M3 21h18M12 10v1M12 14v1', education:'M2 9l10-5l10 5l-10 5ZM6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6', society:'M8 8m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M17 9m-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M2.5 20c0-8 11-8 11 0M15 14c4-1.5 7 1.5 7 5',
  finance:'M3 20h18M5 16l5-5l3 3l6-8M15 6h4v4', business:'M4 8h16v12H4ZM9 8V5h6v3M4 13h16M12 12v3', entertainment:'M4 5h16v14H4ZM10 9l5 3l-5 3Z', art:'M12 3c-5 0-9 4-9 9s4 9 8 9c2 0 2-2 1-3s0-3 2-3h3c2 0 4-2 4-4c0-5-4-8-9-8ZM8 10h.01M12 7.5h.01M16 10h.01' };
const glyph = (d, s = 22) => `<svg class="gly" data-g="${grpOf(d)}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[d]}"/></svg>`;
const stLeg = (names = WP.stages) => names.map((s, i) => `<span><i class="sw t${i+1}"></i>${s}</span>`).join('');
/* 領域五大類的顏色。CSS 用 data-g 取 --gc；地球用同一組十六進位值 */
const GC = { know:'#cfe8f6', tech:'#1fa294', life:'#f09aa8', econ:'#e9c46a', cult:'#857bea' };
const grpOf = d => WP.groups.find(g => g[3].includes(d))[0];
/* 成熟度環：六段圓環，填滿的段數就是階段；領域平均可以填到一半 */
const ring = (v, g, size = 96, txt) => { const R = 42, gap = .13, a = i => -Math.PI/2+i*Math.PI/3, P = (t, r = R) => `${(50+r*Math.cos(t)).toFixed(2)} ${(50+r*Math.sin(t)).toFixed(2)}`, arc = (i, k) => { const s = a(i)+gap/2, e = s+(Math.PI/3-gap)*k; return `M${P(s)}A${R} ${R} 0 0 1 ${P(e)}`; };
  return `<svg class="ring" data-g="${g}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="第 ${v} 階段，共 6 階段">${[0,1,2,3,4,5].map(i => `<path d="${arc(i, 1)}" class="rb"/>${v > i ? `<path d="${arc(i, Math.min(1, v-i))}" class="rf" style="--i:${i}"/>` : ''}`).join('')}<text x="50" y="${txt ? 56 : 62}" text-anchor="middle" class="rn">${Number.isInteger(v) ? v : v.toFixed(1)}</text>${txt ? `<text x="50" y="73" text-anchor="middle" class="rt">${txt}</text>` : ''}</svg>`; };
const mst = s => `<span class="mst" aria-hidden="true">${[1,2,3,4,5,6].map(i => `<i class="${i <= s ? 't'+s : ''}"></i>`).join('')}</span>`;

/* 圖表框：標題、單位與資料時間、圖例、圖、來源 */
const chart = ({ t, u, leg = '', body, foot = '' }) => `<figure class="chart"><figcaption><h3>${t}</h3><p class="unit">${u}</p>${leg ? `<div class="leg">${leg}</div>` : ''}</figcaption>${body}${foot ? `<footer>${foot}</footer>` : ''}</figure>`;

/* 首頁主圖：每一根長條是一個項目 */
function fieldHtml(mode, sel) {
  const items = mode === 'dom' ? WP.tech : WP.tech.filter(t => (t.kind === 'R') === (mode === 'know')), names = mode === 'know' ? WP.rstages : WP.stages;
  const groups = mode === 'dom' ? ordered().map(d => [d.short, items.filter(t => t.dom === d.id).sort((a, b) => stageOf(a)-stageOf(b)), d.id]) : names.map((n, i) => [n, items.filter(t => stageOf(t) === i+1)]).filter(g => g[1].length);
  let html = '', n = 0, nr = groups.filter(g => g[1].length < items.length*.07).length;
  groups.forEach(([name, list], gi) => {
    const s = mode === 'dom' ? 0 : names.indexOf(name) + 1, narrow = list.length < items.length*.07, top = s ? (narrow ? 64 + 16*(--nr) : s*15) : 0;
    html += `<div class="g" style="flex:${list.length} 1 0;--gg:${mode === 'dom' ? '.5%' : '0'}">${s ? `<span class="lab" style="bottom:calc(${top}% + 6px)${narrow ? `;padding-bottom:${0}px` : ';border-left:0;padding-left:0'}">${narrow ? '' : ''}<b class="num">${list.length}</b>${name}</span>` : ''}${narrow && s ? `<span aria-hidden="true" style="position:absolute;left:0;width:1px;background:var(--rule);bottom:${s*15}%;height:calc(${top-s*15}% + 8px)"></span>` : ''}${list.map(t => { const v = stageOf(t); n++; return `<a href="#t-${t.id}" tabindex="-1" data-f="${t.id}" class="${t.ev === 'D' ? 'D' : ''}${sel === t.id ? ' sel' : ''}" style="--h:${v*15}%" aria-label="${esc(t.name)}，${stageNames(t)[v-1]}"><i class="t${v}" style="height:${v*15}%"></i></a>`; }).join('')}</div>`;
  });
  return { html, labels: mode === 'dom' ? groups.map(g => `<a href="#d-${g[2]}" style="flex:${g[1].length} 1 0">${g[0]}</a>`).join('') : '' };
}

/* 領域比較：每個領域最早期到最成熟的範圍，圓面積是項目數 */
const px = s => (s-1)/5*100;
function range(id) {
  const c = {}; ofDom(id).forEach(t => c[stageOf(t)] = (c[stageOf(t)] || 0) + 1); const k = Object.keys(c).map(Number);
  return `<span class="rng" role="img" aria-label="${k.map(s => `第 ${s} 階段 ${c[s]} 項`).join('，')}，平均 ${avg(id).toFixed(1)}" style="--a:${px(Math.min(...k))}%;--b:${px(Math.max(...k))}%;--m:${px(avg(id))}%">${k.map(s => { const d = 9 + Math.sqrt(c[s])*7; return `<i class="t${s}" style="left:${px(s)}%;width:${d}px;height:${d}px" data-tip="${dom(id).short}|第 ${s} 階段有 ${c[s]} 項"></i>`; }).join('')}<u></u></span>`;
}

/* 成熟曲線：位置只由階段決定，曲線為示意 */
function drawCurve(svg, items, sel, names) {
  if (!svg) return; const W = svg.clientWidth; if (!W) return; const sm = W < 560, H = sm ? 250 : 330, L = 4, R = 4, B = 44, Tt = 44, iw = W-L-R, ih = H-B-Tt;
  const f = u => 1/(1+Math.exp(-8*(u-.5))), xy = u => [L+u*iw, H-B-f(u)*ih], u = s => (s-.5)/6, sh = names === WP.rstages ? RSHORT : SHORT;
  let g = `<defs><linearGradient id="cvg" x1="0" x2="1"><stop offset="0" stop-color="var(--s3)" stop-opacity=".02"/><stop offset="1" stop-color="var(--s5)" stop-opacity=".26"/></linearGradient><linearGradient id="cvs" x1="0" x2="1"><stop offset="0" stop-color="var(--s2)"/><stop offset="1" stop-color="var(--s6)"/></linearGradient></defs>`;
  for (let i = 0; i < 6; i++) { const x = L+i*iw/6; g += `${i ? `<path d="M${x} ${Tt-14}V${H-B}" stroke="var(--line)"/>` : ''}<text x="${x+iw/12}" y="${H-16}" text-anchor="middle">${sm ? sh[i] : names[i]}</text>`; }
  const line = Array.from({ length:61 }, (_, i) => (i ? 'L' : 'M')+xy(i/60).join(' ')).join('');
  g += `<path d="${line}L${L+iw} ${H-B}L${L} ${H-B}Z" fill="url(#cvg)"/><path d="M${L} ${H-B}H${L+iw}" stroke="var(--line)"/><path class="dr" pathLength="1" d="${line}" fill="none" stroke="url(#cvs)" stroke-width="2"/>`;
  const cnt = {}; let last = '';
  const ss = sel && items.find(t => t.id === sel), sst = ss && stageOf(ss);
  [...items].sort((a, b) => (b.id === sel)-(a.id === sel)).forEach(t => { const s = stageOf(t), k = cnt[s] = (cnt[s] || 0)+1, [x, y0] = xy(u(s)), y = y0-(k-1)*17-(s === sst && k > 1 ? 6 : 0), on = t.id === sel;
    const m = `<a href="#t-${t.id}" class="hit" aria-label="${esc(t.name)}" data-tip="${esc(t.name)}|${names[s-1]}"><circle cx="${x}" cy="${y}" r="11" fill="transparent"/>${on ? `<circle cx="${x}" cy="${y}" r="11" fill="var(--navy)"/>` : evShape(pOf(t), x, y, 6)}</a>`;
    if (on) { const e = s > 3; last = m + `<text x="${x+(e ? -18 : 18)}" y="${y+5}" text-anchor="${e ? 'end' : 'start'}" style="fill:var(--ink);font-weight:700;font-size:16px;paint-order:stroke;stroke:var(--bg);stroke-width:5px">${esc(t.name)}</text>`; } else g += m; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g + last;
}

/* 文明時間軸：各領域一列，1850 年以來 */
const YR = [[1850, 0], [1950, .1], [2000, .27], [2026, .62], [2050, .94], [2090, 1]];
const yx = y => { for (let i = 1; i < YR.length; i++) if (y <= YR[i][0]) { const [a, p] = YR[i-1], [b, q] = YR[i]; return p+(q-p)*(y-a)/(b-a); } return 1; };
function drawTime(svg, only, sel) {
  if (!svg) return; const W = svg.clientWidth; if (!W) return; const ds = ordered().filter(d => !only || d.id === only), L = W < 620 ? 70 : 112, rh = only ? 74 : 31, Tt = 30, H = Tt+ds.length*rh+8, X = y => L+10+yx(Math.max(1850, y))*(W-L-22);
  let g = `<rect x="${X(2026.98)}" y="${Tt-6}" width="${W-X(2026.98)}" height="${H-Tt}" fill="var(--sunk)"/>`;
  (W < 620 ? [1950, 2000, 2026, 2050] : [1850, 1900, 1950, 1975, 2000, 2010, 2020, 2026, 2030, 2040, 2050]).forEach(y => g += `<path d="M${X(y)} ${Tt-6}V${H}" stroke="var(--line)"/><text x="${X(y)}" y="16" text-anchor="middle">${y}</text>`);
  ds.forEach((d, i) => { const y = Tt+(i+.5)*rh; g += `<path d="M0 ${Tt+(i+1)*rh}H${W}" stroke="var(--line)"/><a href="#d-${d.id}" class="hit"><rect x="0" y="${y-rh/2}" width="${L}" height="${rh}" fill="transparent"/><text x="0" y="${y+5}" style="fill:var(--ink);font-size:${W < 620 ? 13 : 15}px">${d.short}</text></a>`;
    d.tl.forEach((e, k) => { const id = d.id+k, on = sel === id; g += `<g class="hit" role="button" tabindex="0" data-te="${id}" aria-label="${e[0]} ${esc(e[1])}" data-tip="${e[0]} ${d.short}|${esc(e[1])}"><circle cx="${X(e[0])}" cy="${y}" r="13" fill="transparent"/>${on ? `<circle cx="${X(e[0])}" cy="${y}" r="11" fill="none" stroke="var(--blue)" stroke-width="2.5"/>` : ''}${evShape(whenCls(e), X(e[0]), y, 5.5)}</g>`; }); });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
}

/* 世界地圖：七個地區在某領域的位置 */
const LV = ['有參與', '具基礎', '強項', '領先'];
function drawMap(svg, domId, on = []) {
  if (!svg) return; const M = WP.map, sm = svg.clientWidth < 560, fz = 1000/Math.max(svg.clientWidth, 1)*14, off = { us:[0,0], cn:[-22,2], jp:[28,-16], kr:[36,18], tw:[26,34], eu:[-6,-46], in:[-4,26] };
  svg.setAttribute('viewBox', '0 22 1000 474');
  svg.innerHTML = `<path class="land" d="${M.rest}"/>` + WP.countries.map(c => { const v = c.pos[domId], [x, y] = M.c[c.id]; return `<g class="hit" role="button" tabindex="0" data-c="${c.id}" aria-label="${c.name}，${LV[v]}" data-tip="${c.name}|${dom(domId).short}：${LV[v]}"><path class="rg l${v}${on.includes(c.id) ? ' on' : ''}" d="${M.reg[c.id]}" fill="var(--lc)"/>${['tw','kr'].includes(c.id) ? `<circle cx="${x}" cy="${y}" r="13" fill="transparent"/>` : ''}</g>`; }).join('') +
    (sm ? '' : WP.countries.map(c => { const [x, y] = M.c[c.id], o = off[c.id], lead = ['jp','kr','tw'].includes(c.id); return `${lead ? `<path d="M${x+3} ${y}L${x+o[0]} ${y+o[1]}" stroke="var(--ink)" stroke-width="1"/>` : ''}<text x="${x+o[0]+(lead ? 4 : 0)}" y="${y+o[1]+5}" text-anchor="${lead ? 'start' : 'middle'}" style="font-size:${fz}px;font-weight:700;fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:${fz*.3}px;stroke-linejoin:round;pointer-events:none">${c.name}</text>`; }).join(''));
}

/* 跨領域關聯：弧線圖。左側列出領域，弧線連接有融合機會的兩個領域 */
function drawNet(svg, sel, node) {
  if (!svg) return; const W = svg.clientWidth; if (!W) return; const ds = ordered(), L = W < 480 ? 74 : 118, rh = 36, H = ds.length*rh+8, Y = id => 4+(ds.findIndex(d => d.id === id)+.5)*rh, av = W-L-16;
  const cur = by(WP.fusions, sel); let g = '', top = '';
  WP.fusions.forEach((f, i) => { const a = Y(f.a), b = Y(f.b), r = Math.abs(a-b)/H*av*1.28+26, d = `M${L} ${a}C${L+r} ${a} ${L+r} ${b} ${L} ${b}`, on = f.id === sel, dim = (node && f.a !== node && f.b !== node) || (cur && !on && !node);
    const s = `<g class="hit" data-fus="${f.id}" tabindex="0" role="button" aria-label="${esc(f.name)}" data-tip="${esc(f.name)}|${WP.stages[f.stage-1]}"><path d="${d}" fill="none" stroke="transparent" stroke-width="14"/><path class="a" d="${d}" fill="none" stroke="var(--${on ? 'navy' : 's4'})" stroke-width="${on ? 2.6 : 1.2}" opacity="${node && dim ? .12 : on ? 1 : cur && !node ? .42 : .9}"/></g>`; on ? top += s : g += s; });
  g += top;
  ds.forEach(d => { const y = Y(d.id), n = WP.fusions.filter(f => f.a === d.id || f.b === d.id).length, on = node === d.id || (cur && (cur.a === d.id || cur.b === d.id)); g += `<g class="hit" role="button" tabindex="0" data-node="${d.id}" aria-label="${d.name}，${n} 組融合"><rect x="0" y="${y-rh/2}" width="${L+10}" height="${rh}" fill="transparent"/><circle cx="${L}" cy="${y}" r="${n ? 3+Math.sqrt(n)*2.2 : 3}" fill="var(--${on ? 'navy' : n ? 's4' : 'line'})"/><text x="${L-16}" y="${y+5}" text-anchor="end" style="fill:var(--ink);font-size:${W < 480 ? 13 : 15}px;font-weight:${on ? 700 : 400}">${d.short}</text></g>`; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
}

/* 預測追蹤折線 */
function drawLed(svg) {
  const l = by(WP.ledger, svg.dataset.led), p = l.track.filter(t => t[2] != null), W = svg.clientWidth, H = 132; if (!W) return;
  const v = p.map(t => t[2]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi-lo) || 1, X = i => 34+i*(W-92)/(p.length-1), Y = x => 92-(x-lo)/pad*52;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<path d="M0 108H${W}" stroke="var(--line)"/><path d="${p.map((t, i) => (i ? 'L' : 'M')+X(i)+' '+Y(t[2])).join('')}" fill="none" stroke="var(--s4)" stroke-width="1.8" class="dr" pathLength="1"/>` + p.map((t, i) => { const e = i === p.length-1; return `<circle cx="${X(i)}" cy="${Y(t[2])}" r="${e ? 7 : 5}" fill="var(--${e ? 'navy' : 's4'})"/><text x="${X(i)}" y="${Y(t[2])-14}" text-anchor="middle" class="en" style="font-size:21px;fill:var(--ink)">${t[2].toLocaleString('en-US', { useGrouping: l.unit !== '年' })}</text><text x="${X(i)}" y="126" text-anchor="middle" style="font-size:13px">${t[0].slice(0, 7)}</text>`; }).join('');
}

/* 小圖 */
const yl = s => s.replace('2024.5', '2024/5').replace('2026.3', '2026/3');
function trend(t) {
  const v = t.pts.map(p => p[1]), max = Math.max(...v), f = x => x.toLocaleString('en-US'), fc = t.pts.some(p => p[2]), time = /^\d/.test(t.pts[0][0]), g = grpOf(t.dom);
  const u = `單位：${t.unit}${time ? `，資料時間：${yl(t.pts[0][0])} 至 ${yl(t.pts.at(-1)[0])}` : ''}`, foot = `${t.note}。${src(t.src)}`, say = `role="img" aria-label="${t.pts.map(p => `${yl(p[0])} 為 ${f(p[1])}`).join('，')}"`;
  if (!time) return chart({ t: t.name, u, body: `<div class="lol" data-g="${g}" ${say}>${t.pts.map(p => `<div><span>${p[0]}</span><i><b style="width:${p[1]/max*100}%"></b></i><span class="num">${f(p[1])}</span></div>`).join('')}</div>`, foot });
  /* 線從零開始，橫軸依實際年份排列；虛線是預測或估計 */
  const W = 360, H = 190, x0 = +t.pts[0][0], x1 = +t.pts.at(-1)[0], X = p => 26+(+p[0]-x0)/(x1-x0)*(W-62), Y = p => 154-p[1]/max*112, L = (a, b) => `M${X(a)} ${Y(a)}L${X(b)} ${Y(b)}`, an = i => t.pts[i+1] && X(t.pts[i+1])-X(t.pts[i]) < 46 ? 'end' : i && X(t.pts[i])-X(t.pts[i-1]) < 46 ? 'start' : 'middle', dx = i => ({ end:3, start:-3, middle:0 })[an(i)];
  return chart({ t: t.name, u, leg: fc ? '<span><i class="ln"></i>實際值</span><span><i class="ln d"></i>預測或估計</span>' : '',
    body: `<svg class="trd" data-g="${g}" viewBox="0 0 ${W} ${H}" ${say}><path d="M${X(t.pts[0])} 154${t.pts.map(p => `L${X(p)} ${Y(p)}`).join('')}V154Z" class="ar"/><path d="M8 154H${W-8}" stroke="var(--line)"/>${t.pts.slice(1).map((p, i) => `<path d="${L(t.pts[i], p)}" class="${p[2] ? 'pj' : 'dr'}" pathLength="1"/>`).join('')}${t.pts.map((p, i) => `<circle cx="${X(p)}" cy="${Y(p)}" r="4" class="${p[2] ? 'po' : 'pt'}"/><text x="${X(p)+dx(i)}" y="${Y(p)-13}" text-anchor="${an(i)}" class="en" style="font-size:19px;fill:var(--ink)">${f(p[1])}</text><text x="${X(p)+dx(i)}" y="177" text-anchor="${an(i)}">${yl(p[0])}</text>`).join('')}</svg>`, foot });
}

/* 關聯圖：左邊影響它，右邊被它影響；線的顏色由起點領域過渡到終點領域 */
function drawEgo(svg, id) {
  if (!svg) return; const W = svg.clientWidth, gv = d => `var(--g-${grpOf(d)})`; if (!W) return;
  if (W < 640) { /* 窄螢幕改成直向的樹：上面影響它，下面被它影響 */
    const m = T(id), I = WP.links.filter(l => l.b === id), O = WP.links.filter(l => l.a === id), h = 56, y0 = I.length*h+34; let q = '';
    [...I.map((l, k) => [l, T(l.a), k*h+26, 1]), ...O.map((l, k) => [l, T(l.b), y0+48+k*h, 0])].forEach(([l, o, y, up]) => { q += `<path class="dr" pathLength="1" d="M16 ${y0}V${up ? y+12 : y-12}Q16 ${y} 28 ${y}H38" fill="none" stroke="${gv(up ? o.dom : m.dom)}" stroke-width="1.5"${l.conf === '高' ? '' : l.conf === '中' ? ' opacity=".62"' : ' opacity=".34"'}/><a href="#t-${o.id}" class="hit" aria-label="${esc(o.name)}：${esc(l.why)}"><rect x="30" y="${y-h/2}" width="${W-30}" height="${h}" fill="transparent"/><circle cx="43" cy="${y}" r="5" fill="${gv(o.dom)}"/><text x="60" y="${y-1}" style="fill:var(--ink);font-size:16px;font-weight:600">${esc(o.name)}</text><text x="60" y="${y+18}" style="font-size:14px">${esc(l.why)}</text></a>`; });
    const H = y0+48+Math.max(0, O.length-1)*h+36; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = q+`<circle cx="16" cy="${y0}" r="12" fill="var(--bg)" stroke="${gv(m.dom)}" stroke-width="1.4"/><circle cx="16" cy="${y0}" r="5.5" fill="${gv(m.dom)}"/><text x="38" y="${y0+6}" style="fill:var(--ink);font-size:17px;font-weight:600">${esc(m.name)}</text>`; return; }
  const me = T(id), inn = WP.links.filter(l => l.b === id), out = WP.links.filter(l => l.a === id), sm = false, rh = 54, H = Math.max(inn.length, out.length, 2)*rh+36, cx = W/2, cy = H/2, xi = sm ? 8 : W*.27, xo = sm ? W-8 : W*.73;
  const y = (l, i) => H/2+(i-(l.length-1)/2)*rh; let g = '', d = '<defs>';
  const side = (l, k, right) => { const o = T(right ? l.b : l.a), Y = y(right ? out : inn, k), x = right ? xo : xi, a = gv(right ? me.dom : o.dom), b = gv(right ? o.dom : me.dom), gid = 'eg'+l.id, sx = right ? cx+30 : x+(sm ? 0 : 12), ex = right ? x-(sm ? 0 : 12) : cx-30, y1 = right ? cy : Y, y2 = right ? Y : cy;
    d += `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${sx}" x2="${ex}" y1="0" y2="0"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    g += `<path class="dr" pathLength="1" d="M${sx} ${y1}C${(sx+ex)/2} ${y1} ${(sx+ex)/2} ${y2} ${ex} ${y2}" fill="none" stroke="url(#${gid})" stroke-width="1.6"${l.conf === '高' ? '' : l.conf === '中' ? ' opacity=".62"' : ' opacity=".34"'}/>`;
    const an = sm ? (right ? 'end' : 'start') : right ? 'start' : 'end', tx = sm ? x : right ? x+6 : x-6;
    g += `<a href="#t-${o.id}" class="hit" data-tip="${esc(o.name)}|${esc(l.why)}（${WP.linkTypes[l.type][0]}，可信度${l.conf}）" aria-label="${esc(o.name)}：${esc(l.why)}"><rect x="${right ? (sm ? cx+34 : x) : 0}" y="${Y-rh/2+3}" width="${sm ? cx-34 : W*.27}" height="${rh-6}" fill="transparent"/><circle cx="${sm ? (right ? x-3 : x+3) : x}" cy="${sm ? Y+13 : Y}" r="4.5" fill="${gv(o.dom)}"/><text x="${tx+(sm ? 0 : right ? 6 : -6)}" y="${Y-1}" text-anchor="${an}" style="fill:var(--ink);font-size:${sm ? 14 : 16}px;font-weight:600">${esc(sm && o.name.length > 9 ? o.name.slice(0, 8)+'…' : o.name)}</text><text x="${tx+(sm ? (right ? -10 : 10) : right ? 6 : -6)}" y="${Y+18}" text-anchor="${an}" style="font-size:13px">${esc(l.why.length > (sm ? 11 : 18) ? l.why.slice(0, sm ? 10 : 17)+'…' : l.why)}</text></a>`; };
  inn.forEach((l, k) => side(l, k, false)); out.forEach((l, k) => side(l, k, true)); const c = gv(me.dom);
  g += `<circle cx="${cx}" cy="${cy}" r="30" fill="${c}" opacity=".12"/><circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${c}" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="8" fill="${c}"/>${sm ? '' : `<text x="${cx}" y="${cy+52}" text-anchor="middle" style="fill:var(--ink);font-size:15px;font-weight:600">${esc(me.name)}</text>`}`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H+(sm ? 0 : 30)}`); svg.setAttribute('height', H+(sm ? 0 : 30)); svg.innerHTML = d+'</defs>'+g;
}
