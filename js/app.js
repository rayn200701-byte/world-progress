/* 路由、分析面板、搜尋、提示、深淺色與啟動 */
{
const NAV = [['home','地球','旋轉、點擊，走進任何一個領域'],['overview','總覽','所有主題走到哪個階段'],['domains','領域',`${WP.domains.length} 個領域與全部主題`],['cross','關聯','影響追蹤、關聯證據與融合'],['claims','知識主張','每個主張的證據、爭議與形成過程'],['future','文明進程','過去、現在與三段可能的未來'],['unknown','未知問題','人類還不知道什麼'],['research','研究','論文、已知與未解問題'],['radar','雷達','44 個訊號、趨勢與情境'],['global','全球','七個地區的相對位置'],['gaps','知識缺口','哪裡缺研究，為什麼'],['culture','文化','娛樂、遊戲、音樂與創作'],['business','機會','依你的權重排序'],['brief','週報','每週未來報告'],['watch','我的探索','收藏、比較、路線、筆記與備份'],['data','資料','來源、品質檢查與判斷標準']], MAIN = 10;
/* 每一頁需要的大型資料，進到那一頁才載入 */
const NEED = { overview:['map'], global:['map','proof'], domains:[], business:['proof'], culture:['proof'], t:['proof','measure','unknown','future','frontier','depth','recheck','claims','history','live'], claims:['proof','unknown','frontier','depth','recheck','claims'], gaps:['proof','unknown','frontier','depth','recheck','claims'], d:['proof','measure','unknown','frontier','depth','recheck'], future:['proof','future'], unknown:['proof','unknown'], watch:['proof','measure','frontier','depth','recheck'], research:['proof','frontier','depth','recheck'], cross:['proof','frontier','depth','recheck','claims'], data:['proof','measure','unknown','future','frontier','baseline','depth','recheck','claims','history','live','map'] };
const root = document.documentElement;
const ROUTE = { d:'domains', t:'domains', s:'radar', f:'cross', x:'cross', o:'business', r:'research', q:'research', e:'future', u:'unknown', c:'claims' };
let last = '', then = '', here = 'home';
window.go = h => { location.hash = h; };
window.toast = t => { $$('.toast').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2600); };
let turn = 0;
window.render = keep => {
  const h = location.hash.slice(1) || 'home', gm = Explore.is(h), m = h.match(/^([dtsfoxrqeuc])-([a-z0-9]+)$/), key = gm ? 'home' : m ? (m[1] === 'd' || m[1] === 't' ? m[1] : ROUTE[m[1]]) : Object.hasOwn(V, h) ? h : 'home', fn = V[key], y = scrollY;
  if (key === 'home' && Explore.live) { turn++; $('#main').removeAttribute('aria-busy'); if (keep) Explore.refresh(); else { closeSig(); Explore.nav(h); last = h; here = 'home'; pop(''); } return; }
  const wait = key === 'home' ? null : need(NEED[key] || ['proof']), my = ++turn;
  if (wait) { $('#main').setAttribute('aria-busy', 'true'); wait.then(() => my === turn && render(keep), () => { if (my !== turn) return; Explore.leave(); root.removeAttribute('data-globe'); $('#main').removeAttribute('aria-busy'); $('#main').innerHTML = '<div class="wrap phead"><h1 class="cn">這一頁的資料沒有載入</h1><p>可能是網路中斷。</p><div class="acts"><button type="button" class="btn pri" id="again">再試一次</button><a class="btn" href="#home">回到地球</a></div></div>'; $('#again').onclick = () => render(); }); return; }
  const paint = () => {
    if (h !== (location.hash.slice(1) || 'home')) return; /* 換頁動畫等待期間又去了別頁：不畫過期的頁面 */
    ros.forEach(r => r.disconnect()); ros = []; if (!keep) closeSig();
    Explore.leave(); root.toggleAttribute('data-globe', key === 'home');
    const v = key === 'home' ? Explore.view(h) : fn(m ? m[2] : '', m ? m[1] : '', last); $('#main').innerHTML = v.html;
    const cur = m && !gm ? ROUTE[m[1]] : key, link = ([k, t]) => `<a href="#${k}"${cur === k ? ' aria-current="page"' : ''}>${t}</a>`; here = cur; if (key !== 'home') { $('#nav').innerHTML = NAV.slice(0, MAIN).map(link).join(''); $('#nav').setAttribute('aria-label', '主選單'); } $('#fnav').innerHTML = NAV.map(link).join('');
    if (!keep) scrollTo(0, 0); v.mount && v.mount(); if (keep) scrollTo(0, y);
    if (last && !keep && !(key === 'home' && location.hash.includes('-'))) { const t = $('#main h1'); if (t) { t.tabIndex = -1; t.style.outline = 'none'; t.focus({ preventScroll:true }); } }
    if (then) { const i = then; then = ''; requestAnimationFrame(() => document.getElementById(i)?.scrollIntoView()); }
    last = h; pop(''); spy(); reveal(); $('#main').removeAttribute('aria-busy');
  };
  document.startViewTransition && last && !keep && !matchMedia('(prefers-reduced-motion:reduce)').matches ? document.startViewTransition(paint) : paint();
};
/* 選單與設定：同一時間只開一個 */
const conf = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, keep_ = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const SET = [['mode','內容頁外觀',[['dark','深色'],['light','淺色']]],['motion','動畫',[['','跟隨系統'],['full','完整'],['less','減少']]],['quality','地球效能',[['','自動'],['high','高畫質'],['saver','省電']]],['globe','地球顯示',[['','3D'],['2d','平面']]]];
const cfg = k => k === 'mode' ? root.dataset.mode === 'dark' ? 'dark' : 'light' : conf('wp-'+k);
let popped = '';
const pop = w => { const o = $('.pop'); if (o) o.remove(); ['menu','set'].forEach(k => $('#btn-'+k).setAttribute('aria-expanded', w === k)); popped = w; if (!w) return; const d = document.createElement('div'); d.className = 'pop glass '+w; d.id = 'pop';
  d.innerHTML = w === 'menu' ? `<nav class="pgs" aria-label="全部頁面">${NAV.map(([k, t, p]) => `<a href="#${k}"${here === k ? ' aria-current="page"' : ''}><b>${t}</b><small>${p}</small></a>`).join('')}</nav>` : SET.map(([k, t, l]) => `<fieldset><legend>${t}</legend><div class="seg">${l.map(([v, n]) => `<button type="button" data-set="${k}" data-v="${v}" aria-pressed="${cfg(k) === v}">${n}</button>`).join('')}</div></fieldset>`).join('')+'<p class="small mute">省電模式會關掉自轉、流動與玻璃模糊。地球首頁維持深色。</p>'; document.body.append(d); $('a,button', d).focus({ preventScroll:true }); };
const look = () => { const q = conf('wp-quality'), m = conf('wp-motion'); q ? root.dataset.quality = q : delete root.dataset.quality; m ? root.dataset.motion = m : delete root.dataset.motion; }; look();
$('#btn-menu').onclick = () => pop(popped === 'menu' ? '' : 'menu'); $('#btn-set').onclick = () => pop(popped === 'set' ? '' : 'set');
document.addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b) { const k = b.dataset.set, v = b.dataset.v, old = cfg(k); if (v === old) return; keep_('wp-'+k, v); if (k === 'mode') { v === 'dark' ? root.dataset.mode = 'dark' : delete root.dataset.mode; if (Explore.live) toast(v === 'dark' ? '其他頁面使用深色' : '其他頁面使用淺色，地球維持深色'); } look(); $$(`[data-set="${k}"]`).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v)); if ((k === 'quality' || k === 'globe') && Globe.ready) { toast('重新載入地球以套用設定'); setTimeout(() => location.reload(), 700); } else Globe.refresh?.(); return; } if (popped && !e.target.closest('#pop,#btn-menu,#btn-set')) pop(''); }, true);
const badge = () => { const n = Store.watch.size; $('#n-watch').textContent = n || ''; $('#btn-watch').setAttribute('aria-label', `我的探索，收藏 ${n} 項`); };
/* 圖表進入畫面時才依序呈現；不支援或減少動態時直接顯示 */
let io; const reveal = () => { io?.disconnect(); const m = conf('wp-motion'); if (m === 'less' || (m !== 'full' && matchMedia('(prefers-reduced-motion:reduce)').matches) || !('IntersectionObserver' in window)) return; const v = innerHeight; io = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.remove('wait'); io.unobserve(x.target); } }), { rootMargin:'0px 0px -8% 0px' }); $$('#main .chart,#main .led,#main .ring').forEach(c => { if (c.getBoundingClientRect().top > v*.9) { c.classList.add('wait'); io.observe(c); } }); };
addEventListener('hashchange', () => { closeSearch(); render(); });

/* 訊號分析面板 */
let back;
window.openSig = id => { const s = by(WP.signals, id); if (!s) return; let d = $('#drawer'); if (!d) { back = document.activeElement; d = document.createElement('aside'); d.id = 'drawer'; d.className = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '訊號分析'); document.body.append(d); } UI.sig = id; d.innerHTML = sigHtml(s); d.scrollTop = 0; $$('.sg').forEach(b => b.setAttribute('aria-pressed', b.dataset.sig === id)); $('h2', d).focus({ preventScroll:true }); };
window.closeSig = () => { const d = $('#drawer'); if (d) { d.remove(); UI.sig = ''; $$('.sg[aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', false)); back?.isConnected && back.focus({ preventScroll:true }); } };

let tick;
const spy = () => { const b = $$('.sub [data-jump]'); if (!b.length) return; let cur = b[0]; b.forEach(x => { const s = document.getElementById(x.dataset.jump); if (s && s.getBoundingClientRect().top < 200) cur = x; }); if (!cur.classList.contains('cur')) { b.forEach(x => x.classList.toggle('cur', x === cur)); const p = cur.parentElement; p.scrollLeft = cur.offsetLeft-p.offsetLeft-40; } };
addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; spy(); }); }, { passive:true });
document.addEventListener('click', async e => {
  const c = a => e.target.closest(`[data-${a}]`), j = c('jump'), w = c('watch'), d = c('del'), g = c('sig'), n = c('then');
  if (n) { then = n.dataset.then; if (location.hash === n.getAttribute('href')) { document.getElementById(then)?.scrollIntoView(); then = ''; } }
  if (g) openSig(g.dataset.sig); else if (c('close') || ($('#drawer') && !e.target.closest('#drawer') && !e.target.closest('.toast'))) closeSig();
  if (j) document.getElementById(j.dataset.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  if (w) { const k = w.dataset.watch, had = Store.watch.has(k); try { await Store.toggle(k); toast(had ? '已取消收藏' : '已收藏'); setTimeout(() => { if (w.isConnected) { w.textContent = Store.watch.has(k) ? '取消收藏' : '收藏'; w.setAttribute('aria-pressed', Store.watch.has(k)); } }, 250); } catch (x) { toast('這個檢視沒有連上資料庫，無法收藏'); } }
  if (d) { if (d.dataset.sure) { try { await Store.del(d.dataset.del); toast('紀錄已刪除'); } catch (x) { toast('沒有刪除，權限不足'); } } else { d.dataset.sure = 1; d.textContent = '確定刪除'; } }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('svg [role=button]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles:true })); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape') { box ? closeSearch() : popped ? pop('') : closeSig(); }
});

let tip; const hide = () => { if (tip) { tip.remove(); tip = null; } };
document.addEventListener('pointermove', e => { const t = e.pointerType === 'mouse' && e.target.closest?.('[data-tip]'); if (!t) return hide(); if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.append(document.createElement('b'), document.createElement('span')); document.body.append(tip); }
  const [a, b] = t.dataset.tip.split('|'); tip.firstChild.textContent = a; tip.lastChild.textContent = b || ''; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(e.clientX+14, innerWidth-r.width-8)+'px'; tip.style.top = (e.clientY+r.height+26 > innerHeight ? e.clientY-r.height-12 : e.clientY+16)+'px'; });

/* 全站搜尋 */
let deep = 0;
const INDEX = [
  ...WP.domains.map(d => ['領域', d.name, d.line, 'd-'+d.id, d.en+d.status]), ...WP.tech.map(t => [t.kind === 'R' ? '研究' : '主題', t.name, t.brk, 't-'+t.id, t.orgs+t.cos+t.neck+t.id+(t.focus || '')+(t.schools || '')+(t.known || '')]),
  ...WP.papers.map(p => ['論文', p.name, `${p.date}，${p.venue}。${p.what}`, 'r-'+p.id, p.why]), ...WP.problems.map(q => ['問題', q.name, q.known, 'q-'+q.id, q.camps+q.test]),
  ...WP.signals.map(s => ['訊號', s.name, s.what, 's-'+s.id, s.why]), ...WP.fusions.map(f => ['融合', f.name, f.need, 'f-'+f.id, f.problem+f.tech+f.product]), ...WP.opps.map(o => ['機會', o.name, o.need, 'o-'+o.id, o.gap+o.target+o.rivals]), ...WP.countries.map(c => ['地區', c.name, c.edge, 'global', c.firms+c.labs])
];
let box, sel = 0, sback;
const closeSearch = () => { if (box) { box.remove(); box = null; document.body.style.overflow = ''; sback?.isConnected && sback.focus(); } };
/* 論文、未知問題與未來情境在第一次搜尋時才載入 */
const more = async () => { if (deep) return; await need(['proof','unknown','future','claims']); if (deep) return; deep = 1; INDEX.push(...WP.claims.map(c => ['主張', c.t, `${WP.claimStates[c.state][0]}。${c.d}`, 'c-'+c.id, c.topics.map(t => T(t).name).join()+c.ev.map(e => e[2]).join()+c.open.join()]), ...Object.entries(WP.unknown).flatMap(([d, u]) => u.core.map(q => ['問題', q, dom(d).name, 'u-'+d, u.lack.join()+u.dir.join()])), ...WP.futures.map(f => ['情境', f.name, `推測。必須先發生：${f.need}`, 'e-'+f.id, f.block+f.path.join()]), ...Object.entries(WP.refsOf).flatMap(([t, l]) => l.map(r => ['論文', WP.refs[r][0], `${WP.refs[r][1]}，${WP.refs[r][3]}，${WP.refs[r][4].slice(0, 4)}。${WP.refs[r][6]}`, 't-'+t, T(t).name]))); };
const openSearch = () => {
  if (box) return; sback = document.activeElement; box = document.createElement('div'); box.className = 'search'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '搜尋');
  box.innerHTML = '<div class="box glass"><div class="hd"><input id="sq" type="search" aria-label="搜尋全站" placeholder="搜尋任何領域、研究或問題" autocomplete="off"><button type="button" class="tbtn" id="sx">關閉</button></div><div id="sr"></div></div>';
  document.body.append(box); document.body.style.overflow = 'hidden';
  const run = () => { const k = $('#sq').value.trim().toLowerCase().split(/\s+/).filter(Boolean); sel = 0;
    const l = k.length ? INDEX.map(x => { const n = x[1].toLowerCase(), all = (x[1]+x[2]+x[4]).toLowerCase(); return k.every(w => all.includes(w)) ? [k.every(w => n.includes(w)) ? 0 : 1, x] : null; }).filter(Boolean).sort((a, b) => a[0]-b[0]).slice(0, 30).map(x => x[1]) : INDEX.filter(x => ['d-science','t-entomology','q-q1','s-s34','r-r1','t-games','o-o13'].includes(x[3]));
    const to = h => Explore.live && /^[dtso]-/.test(h) ? 'g-'+h : h;
    const dot = x => { const [p, i] = [x[3][0], x[3].slice(2)], d = p === 'd' ? i : p === 't' ? T(i).dom : p === 's' ? by(WP.signals, i).dom : p === 'o' ? by(WP.opps, i).dom : p === 'q' ? by(WP.problems, i).dom : p === 'r' ? T(by(WP.papers, i).topic).dom : p === 'u' ? i : p === 'c' ? T(by(WP.claims, i).topics[0]).dom : p === 'e' ? T(by(WP.futures, i).topic).dom : ''; return d ? ` data-g="${grpOf(d)}"` : ''; }, kinds = [...new Set(l.map(x => x[0]))]; let n = 0;
    const item = x => `<a href="#${to(x[3])}" class="${n ? '' : 'sel'}" style="animation-delay:${Math.min(n++, 9)*18}ms"><i class="gd0"${dot(x)}></i><span><b>${x[1]}</b><small>${x[2]}</small></span>${x[3][0] === 't' && x[0] !== '論文' ? mst(stageOf(T(x[3].slice(2)))) : '<span></span>'}</a>`;
    $('#sr').innerHTML = !l.length ? '<p class="empty" style="padding:24px 14px">找不到相關內容。試試較短的詞，例如「昆蟲」或「台積電」。</p>' : k.length ? kinds.map(t => `<div><h4>${t}</h4>${l.filter(x => x[0] === t).map(item).join('')}</div>`).join('') : `<div><h4>可以從這些開始</h4>${l.map(item).join('')}</div>`; };
  $('#sq').oninput = run; $('#sx').onclick = closeSearch; run(); $('#sq').focus(); more().then(() => box && $('#sq').value && run()).catch(() => {}); box.onclick = e => { if (e.target === box || e.target.closest('a')) setTimeout(closeSearch); };
  box.onkeydown = e => { const a = $$('#sr a'); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(a.length-1, sel+(e.key === 'ArrowDown' ? 1 : -1))); a.forEach((x, i) => x.classList.toggle('sel', i === sel)); a[sel]?.scrollIntoView({ block:'nearest' }); } if (e.key === 'Enter' && e.target.id === 'sq' && a[sel]) a[sel].click();
    if (e.key === 'Tab') { const f = $$('input,button,a', box); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } } };
};
$('#btn-search').onclick = openSearch;

Store.on(badge); Store.on(() => { const a = document.activeElement; if (box || $('#drawer') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return; render(true); });
window.claude?.hot?.snapshot?.(() => ({ draft }));
const boot = d => { if (d && d.draft) Object.assign(draft, d.draft); render(); Store.init(); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
