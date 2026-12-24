/* 路由、分析面板、搜尋、提示、深淺色與啟動 */
{
const NAV = [['home','地球'],['overview','總覽'],['radar','未來雷達'],['research','學術研究'],['cross','跨領域'],['domains','領域'],['global','全球'],['culture','文化'],['business','機會'],['brief','週報'],['data','資料']];
const root = document.documentElement;
const ROUTE = { d:'domains', t:'domains', s:'radar', f:'cross', x:'cross', o:'business', r:'research', q:'research' };
let last = '', then = '';
window.go = h => { location.hash = h; };
window.toast = t => { $$('.toast').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2600); };
window.render = keep => {
  const h = location.hash.slice(1) || 'home', gm = Explore.is(h), m = h.match(/^([dtsfoxrq])-([a-z0-9]+)$/), key = gm ? 'home' : m ? (m[1] === 'd' || m[1] === 't' ? m[1] : ROUTE[m[1]]) : Object.hasOwn(V, h) ? h : 'home', fn = V[key], y = scrollY;
  if (key === 'home' && Explore.live) { if (keep) Explore.refresh(); else { closeSig(); Explore.nav(h); last = h; menu(false); } return; }
  const paint = () => {
    ros.forEach(r => r.disconnect()); ros = []; if (!keep) closeSig();
    Explore.leave(); root.toggleAttribute('data-globe', key === 'home');
    const v = key === 'home' ? Explore.view(h) : fn(m ? m[2] : '', m ? m[1] : ''); $('#main').innerHTML = v.html;
    const cur = m && !gm ? ROUTE[m[1]] : key, nav = NAV.map(([k, t]) => `<a href="#${k}"${cur === k ? ' aria-current="page"' : ''}>${t}</a>`).join(''); $('#nav').innerHTML = nav; $('#fnav').innerHTML = nav;
    if (!keep) scrollTo(0, 0); v.mount && v.mount(); if (keep) scrollTo(0, y);
    if (last && !keep && !(key === 'home' && location.hash.includes('-'))) { const t = $('#main h1'); if (t) { t.tabIndex = -1; t.style.outline = 'none'; t.focus({ preventScroll:true }); } }
    if (then) { const i = then; then = ''; requestAnimationFrame(() => document.getElementById(i)?.scrollIntoView()); }
    last = h; menu(false); spy();
  };
  document.startViewTransition && last && !keep && !matchMedia('(prefers-reduced-motion:reduce)').matches ? document.startViewTransition(paint) : paint();
};
const menu = o => { $('#nav').classList.toggle('open', o); $('#btn-menu').setAttribute('aria-expanded', o); $('#btn-menu').textContent = o ? '關閉' : '選單'; };
$('#btn-menu').onclick = () => menu(!$('#nav').classList.contains('open'));
addEventListener('hashchange', () => { closeSearch(); render(); });

/* 深色分析模式 */
const modeText = () => { $('#btn-mode').textContent = root.dataset.mode === 'dark' ? '淺色' : '深色'; $('#btn-mode').setAttribute('aria-label', root.dataset.mode === 'dark' ? '切換成淺色介面' : '切換成深色分析模式'); };
$('#btn-mode').onclick = () => { root.dataset.mode === 'dark' ? delete root.dataset.mode : root.dataset.mode = 'dark'; if (Explore.live) toast(root.dataset.mode === 'dark' ? '其他頁面使用深色' : '其他頁面使用淺色，地球維持深色'); try { localStorage.setItem('wp-mode', root.dataset.mode || 'light'); } catch (e) {} modeText(); }; modeText();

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
  if (w) { const k = w.dataset.watch, had = Store.watch.has(k); try { await Store.toggle(k); toast(had ? '已取消追蹤' : '已加入追蹤'); setTimeout(() => { if (w.isConnected) { w.textContent = Store.watch.has(k) ? '取消追蹤' : '加入追蹤'; w.setAttribute('aria-pressed', Store.watch.has(k)); } }, 250); } catch (x) { toast('這個檢視沒有連上資料庫，無法追蹤'); } }
  if (d) { if (d.dataset.sure) { try { await Store.del(d.dataset.del); toast('紀錄已刪除'); } catch (x) { toast('沒有刪除，權限不足'); } } else { d.dataset.sure = 1; d.textContent = '確定刪除'; } }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('svg [role=button]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles:true })); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape') { box ? closeSearch() : closeSig(); menu(false); }
});

let tip; const hide = () => { if (tip) { tip.remove(); tip = null; } };
document.addEventListener('pointermove', e => { const t = e.pointerType === 'mouse' && e.target.closest?.('[data-tip]'); if (!t) return hide(); if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.append(document.createElement('b'), document.createElement('span')); document.body.append(tip); }
  const [a, b] = t.dataset.tip.split('|'); tip.firstChild.textContent = a; tip.lastChild.textContent = b || ''; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(e.clientX+14, innerWidth-r.width-8)+'px'; tip.style.top = (e.clientY+r.height+26 > innerHeight ? e.clientY-r.height-12 : e.clientY+16)+'px'; });

/* 全站搜尋 */
const INDEX = [
  ...WP.domains.map(d => ['領域', d.name, d.line, 'd-'+d.id, d.en+d.status]), ...WP.tech.map(t => [t.kind === 'R' ? '研究' : '主題', t.name, t.brk, 't-'+t.id, t.orgs+t.cos+t.neck+t.id+(t.focus || '')+(t.schools || '')+(t.known || '')]),
  ...WP.papers.map(p => ['論文', p.name, `${p.date}，${p.venue}。${p.what}`, 'r-'+p.id, p.why]), ...WP.problems.map(q => ['問題', q.name, q.known, 'q-'+q.id, q.camps+q.test]),
  ...WP.signals.map(s => ['訊號', s.name, s.what, 's-'+s.id, s.why]), ...WP.fusions.map(f => ['融合', f.name, f.need, 'f-'+f.id, f.problem+f.tech+f.product]), ...WP.opps.map(o => ['機會', o.name, o.need, 'o-'+o.id, o.gap+o.target+o.rivals]), ...WP.countries.map(c => ['地區', c.name, c.edge, 'global', c.firms+c.labs])
];
let box, sel = 0, sback;
const closeSearch = () => { if (box) { box.remove(); box = null; document.body.style.overflow = ''; sback?.isConnected && sback.focus(); } };
const openSearch = () => {
  if (box) return; sback = document.activeElement; box = document.createElement('div'); box.className = 'search'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '搜尋');
  box.innerHTML = '<div class="wrap"><div class="hd"><input id="sq" type="search" aria-label="搜尋全站" placeholder="搜尋任何領域、研究或問題" autocomplete="off"><button type="button" class="tbtn" id="sx">關閉</button></div><div id="sr"></div></div>';
  document.body.append(box); document.body.style.overflow = 'hidden';
  const run = () => { const k = $('#sq').value.trim().toLowerCase().split(/\s+/).filter(Boolean); sel = 0;
    const l = k.length ? INDEX.map(x => { const n = x[1].toLowerCase(), all = (x[1]+x[2]+x[4]).toLowerCase(); return k.every(w => all.includes(w)) ? [k.every(w => n.includes(w)) ? 0 : 1, x] : null; }).filter(Boolean).sort((a, b) => a[0]-b[0]).slice(0, 40).map(x => x[1]) : INDEX.filter(x => ['d-science','t-entomology','q-q1','s-s34','r-r1','t-games','o-o13'].includes(x[3]));
    const to = h => Explore.live && /^[dtso]-/.test(h) ? 'g-'+h : h;
    $('#sr').innerHTML = (k.length ? '' : '<p class="small mute" style="margin-bottom:8px">可以從這些開始</p>') + (l.map((x, i) => `<a href="#${to(x[3])}" class="${i ? '' : 'sel'}"><span class="mute">${x[0]}</span><span><b>${x[1]}</b><small>${x[2]}</small></span></a>`).join('') || '<p class="empty">找不到相關內容。試試較短的詞，例如「昆蟲」或「台積電」。</p>'); };
  $('#sq').oninput = run; $('#sx').onclick = closeSearch; run(); $('#sq').focus(); box.onclick = e => { if (e.target.closest('a')) setTimeout(closeSearch); };
  box.onkeydown = e => { const a = $$('#sr a'); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(a.length-1, sel+(e.key === 'ArrowDown' ? 1 : -1))); a.forEach((x, i) => x.classList.toggle('sel', i === sel)); a[sel]?.scrollIntoView({ block:'nearest' }); } if (e.key === 'Enter' && e.target.id === 'sq' && a[sel]) a[sel].click();
    if (e.key === 'Tab') { const f = $$('input,button,a', box); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } } };
};
$('#btn-search').onclick = openSearch;

Store.on(() => { const a = document.activeElement; if (box || $('#drawer') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return; render(true); });
window.claude?.hot?.snapshot?.(() => ({ draft }));
const boot = d => { if (d && d.draft) Object.assign(draft, d.draft); render(); Store.init(); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
