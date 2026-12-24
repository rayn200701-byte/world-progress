/* 3D 地球引擎。只負責「畫」與「操作」，內容由 explore.js 決定。
   有 WebGL 時用 Three.js；沒有時改用 2D 畫布畫同一顆地球，操作方式相同。
   Three.js、海岸線與影像都等到打開地球才載入，而且只載入一次。
   地表：NASA 地形、海底地形與夜間燈光影像，重新調色；陸地的細線連接相鄰的明亮城市。
   座標：地球半徑 1，經度 0 朝向 +z，知識節點浮在半徑 1.2 的外層。 */
const Globe = (() => {
  const RAD = Math.PI/180, SHELL = 1.2, FOV = 35, SEG = 30;
  const sys = matchMedia('(prefers-reduced-motion:reduce)'), pref = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const still = { get matches() { const m = pref('wp-motion'); return m === 'less' || (m !== 'full' && sys.matches); } }, coarse = matchMedia('(pointer:coarse)'), quality = () => pref('wp-quality') || 'auto', saver = () => quality() === 'saver';
  const load = { once:{}, js(u) { return this.once[u] ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = u; e.onload = ok; e.onerror = () => { delete this.once[u]; no(new Error(u)); }; document.head.append(e); }); } };
  const ll = (lat, lon, r = 1) => { const c = Math.cos(lat*RAD); return [r*c*Math.sin(lon*RAD), r*Math.sin(lat*RAD), r*c*Math.cos(lon*RAD)]; };
  const toLL = p => { const r = Math.hypot(...p); return [Math.asin(p[1]/r)/RAD, Math.atan2(p[0], p[2])/RAD]; };
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x/l); }, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i+2), 16)/255), ease = t => t < .5 ? 4*t*t*t : 1-Math.pow(-2*t+2, 3)/2;

  /* ── 節點位置：領域均勻分布，並讓互相影響多的領域靠近。這是知識的排列，不是地理位置 ── */
  let nodes = [], links = [], N = {}, builtFor = 0;
  function layout() {
    const D = ordered(), n = D.length, spots = D.map((_, i) => { const y = .84-1.68*i/(n-1), r = Math.sqrt(1-y*y), a = i*2.399963; return [r*Math.sin(a), y, r*Math.cos(a)]; });
    const ix = Object.fromEntries(D.map((d, i) => [d.id, i])), W = D.map(() => D.map(() => 0));
    WP.links.forEach(l => { const a = ix[T(l.a).dom], b = ix[T(l.b).dom]; if (a !== b) { W[a][b]++; W[b][a]++; } });
    WP.groups.forEach(g => g[3].forEach(a => g[3].forEach(b => { if (a !== b) W[ix[a]][ix[b]] += .5; })));
    const A = spots.map(p => spots.map(q => Math.acos(clamp(dot(p, q), -1, 1)))), at = D.map((_, i) => i);
    let seed = 7; const rnd = () => (seed = seed*16807%2147483647)/2147483647, cost = i => W[i].reduce((s, w, j) => s+w*A[at[i]][at[j]], 0);
    for (let k = 0; k < 24000; k++) { const i = Math.floor(rnd()*n), j = Math.floor(rnd()*n); if (i === j) continue; const c = cost(i)+cost(j); [at[i], at[j]] = [at[j], at[i]]; const e = cost(i)+cost(j)-c; if (e > 0 && rnd() > Math.exp(-e/(2.2*(1-k/24000)+.001))) [at[i], at[j]] = [at[j], at[i]]; }
    nodes = []; links = []; N = {};
    const add = o => { o.i = nodes.length; nodes.push(o); N[o.id] = o; return o; };
    D.forEach((d, i) => { const h = spots[at[i]]; add({ id:'d-'+d.id, k:'d', dom:d.id, name:d.short, p:h.map(x => x*SHELL) }); });
    D.forEach((d, i) => { const h = spots[at[i]], ts = ofDom(d.id), e1 = unit(cross([0, 1, 0], h)), e2 = cross(h, e1), R = Math.min(17.5, 9.5+ts.length*.72)*RAD;
      ts.forEach((t, k) => { const r = R*Math.sqrt((k+1.1)/ts.length), a = k*2.399963+i, c = Math.cos(r), s = Math.sin(r); add({ id:'t-'+t.id, k:'t', dom:d.id, t, name:t.name, p:h.map((x, q) => (x*c+s*(Math.cos(a)*e1[q]+Math.sin(a)*e2[q]))*SHELL) }); }); });
    const arc = (A, B, lift) => { const a = unit(A), b = unit(B), ra = Math.hypot(...A), rb = Math.hypot(...B), w = Math.acos(clamp(dot(a, b), -1, 1)) || .001, s = Math.sin(w) || .001; return Array.from({ length:SEG+1 }, (_, i) => { const t = i/SEG, u = Math.sin((1-t)*w)/s, v = Math.sin(t*w)/s, r = ra+(rb-ra)*t+Math.sin(Math.PI*t)*lift*(w/Math.PI+.06); return [0, 1, 2].map(q => (a[q]*u+b[q]*v)*r); }); };
    const push = o => { o.i = links.length; links.push(o); };
    /* 全景只畫領域之間的主要關係，避免線條過密；選取後才展開主題層級的連線 */
    const pair = {}; WP.links.forEach(l => { const a = T(l.a).dom, b = T(l.b).dom; if (a === b) return; const k = [a, b].sort().join('>'); (pair[k] ||= {})[a] = (pair[k][a] || 0)+1; });
    Object.entries(pair).forEach(([k, c]) => { const [a, b] = k.split('>'), n = (c[a] || 0)+(c[b] || 0), [f, t] = (c[a] || 0) >= (c[b] || 0) ? [a, b] : [b, a]; push({ id:'b'+k, k:'b', a:'d-'+f, b:'d-'+t, n, da:f, db:t, pts:arc(N['d-'+f].p, N['d-'+t].p, .42) }); });
    WP.links.forEach(l => push({ id:'l'+l.id, k:'l', a:'t-'+l.a, b:'t-'+l.b, l, pts:arc(N['t-'+l.a].p, N['t-'+l.b].p, .55) }));
    WP.tech.forEach(t => push({ id:'h'+t.id, k:'h', a:'d-'+t.dom, b:'t-'+t.id, dom:t.dom, pts:arc(N['d-'+t.dom].p, N['t-'+t.id].p, 0) }));
    WP.countries.forEach(c => WP.domains.forEach(d => { if (c.pos[d.id] === 3) push({ id:'g'+c.id+d.id, k:'g', c:c.id, dom:d.id, a:c.id, b:'d-'+d.id, pts:arc(ll(...WP.earth.at[c.id], 1.005), N['d-'+d.id].p, .3) }); }));
    const deg = {}; WP.links.forEach(l => { deg[l.a] = (deg[l.a] || 0)+1; deg[l.b] = (deg[l.b] || 0)+1; }); nodes.forEach(o => { o.deg = o.k === 't' ? deg[o.t.id] || 0 : links.filter(l => l.k === 'b' && (l.a === o.id || l.b === o.id)).reduce((s, l) => s+l.n, 0); });
    nodes.forEach(o => { o.v = { s:0, a:0, g:0, r:1, gr:1, b:1, sel:0 }; o.to = { ...o.v }; o.kind = 0; });
    links.forEach(o => { o.v = { a:0 }; o.to = { a:0 }; o.w = 1; o.flow = 0; o.c = [.5, .7, 1]; });
    builtFor = WP.tech.length;
  }

  /* ── 狀態 ── */
  let el, cv, box, R = null, W = 0, Hh = 0, dpr = 1, live = false, raf = 0, prev = 0, clock = 0, dirty = true, tween = 0, mode = '', slow = 0, mapIn = 0, mapTo = 0, regIn = 0, regTo = 0, intro = 0, last = 0, awake = 0;
  const cam = { lon:112, lat:16, z:1, ox:0, oy:0 }; let fly = null, spin = true, idle = 0, vel = [0, 0], base = 1, cb = {}, hover = '', labels = [], overlay = null;
  const foc = () => Hh/2/Math.tan(FOV/2*RAD), dist = () => { const f = foc(), r = base*cam.z; return Math.max(1.62, Math.sqrt((f/r)**2+1)); };
  const view = () => { const a = -cam.lon*RAD, b = cam.lat*RAD, ca = Math.cos(a), sa = Math.sin(a), cb_ = Math.cos(b), sb = Math.sin(b), d = dist(), f = foc(), cx = W/2+cam.ox, cy = Hh/2+cam.oy;
    return { d, f, cx, cy, rot: p => { const x = p[0]*ca+p[2]*sa, z = -p[0]*sa+p[2]*ca; return [x, p[1]*cb_-z*sb, p[1]*sb+z*cb_]; },
      at(p) { const q = this.rot(p), k = d-q[2], v = [q[0], q[1], q[2]-d], L = Math.hypot(...v), tc = -(v[2]/L)*d, m2 = d*d-tc*tc; return { x:cx+f*q[0]/k, y:cy-f*q[1]/k, z:q[2], hid:m2 < .985 && tc < L, dim:clamp((q[2]+1.1)/1.5, .12, 1) }; } }; };

  /* ── 海岸線解碼與貼圖 ── */
  const ring = a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i+1]; const X = x/20, p = o[o.length-1]; o.push([p ? X+Math.round((p[0]-X)/360)*360 : X, y/20]); } const s = o[0], e = o[o.length-1]; if (Math.abs(e[0]-s[0]) > 180) o.push([e[0], -90], [s[0], -90]); /* 繞極的海岸線（南極）補到極點 */ return o; };
  let coast = null, reg = null; const shapes = () => { if (!coast) { coast = WP.earth.coast.map(ring); reg = Object.fromEntries(Object.entries(WP.earth.reg).map(([k, v]) => [k, v.map(ring)])); } };
  const inside = (la, lo) => { shapes(); for (const k in reg) for (const r of reg[k]) { let inn = false; const lw = lo+Math.round((r[0][0]-lo)/360)*360; for (let i = 0, j = r.length-1; i < r.length; j = i++) if ((r[i][1] > la) !== (r[j][1] > la) && lw < (r[j][0]-r[i][0])*(la-r[i][1])/(r[j][1]-r[i][1])+r[i][0]) inn = !inn; if (inn) return k; } return ''; };
  const trace = (g, rs, w, h, edge) => { g.beginPath(); rs.forEach(r => { let lo = 1e9, hi = -1e9; r.forEach(p => { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); }); [-360, 0, 360].forEach(s => { if (hi+s < -180 || lo+s > 180) return; r.forEach(([x, y], i) => { const X = (x+s+180)/360*w, Y = (90-y)/180*h; if (!i || (edge && y < -89)) g.moveTo(X, Y); else g.lineTo(X, Y); }); }); }); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function earthMap(w) { shapes(); const h = w/2, c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = '#071427'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,170,230,.10)'; g.lineWidth = w/4096; g.beginPath(); for (let i = 0; i < 24; i++) { g.moveTo(i*w/24, 0); g.lineTo(i*w/24, h); } for (let i = 1; i < 12; i++) { g.moveTo(0, i*h/12); g.lineTo(w, i*h/12); } g.stroke();
    trace(g, coast, w, h); g.fillStyle = '#122d50'; g.fill('evenodd'); trace(g, coast, w, h, true); g.lineJoin = 'round'; g.strokeStyle = 'rgba(110,170,235,.22)'; g.lineWidth = w/620; g.stroke(); g.strokeStyle = '#5f97d6'; g.lineWidth = w/2700; g.stroke(); return c; }
  const REGC = ['', 'rgba(70,104,138,.70)', 'rgba(92,158,190,.84)', 'rgba(140,192,212,.90)'];
  function paintRegions(c, lv, on) { shapes(); const g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h); if (!lv) return; for (const k in reg) { trace(g, reg[k], w, h); g.fillStyle = REGC[lv[k]] || 'rgba(0,0,0,0)'; g.fill('evenodd'); if (k === on) { g.strokeStyle = '#fff'; g.lineWidth = w/900; g.stroke(); } } }
  const landDots = () => { shapes(); const w = 1024, h = 512, c = canvas(w, h), g = c.getContext('2d', { willReadFrequently:true }); trace(g, coast, w, h); g.fillStyle = '#fff'; g.fill('evenodd'); const d = g.getImageData(0, 0, w, h).data, o = [], n = 17000; for (let i = 0; i < n; i++) { const y = 1-2*(i+.5)/n, la = Math.asin(y)/RAD, lo = ((i*137.50776)%360)-180; if (la < -62) break; if (d[(Math.floor((90-la)/180*h)*w+Math.floor((lo+180)/360*w))*4+3] > 128) o.push(...ll(la, lo, 1.002)); } return o; };

  /* ── WebGL 繪製 ── */
  function gl() {
    const T3 = window.THREE; if (!T3) throw new Error('no three');
    cv = document.createElement('canvas'); const r = new T3.WebGLRenderer({ canvas:cv, antialias:!saver(), alpha:true, powerPreference:coarse.matches || saver() ? 'low-power' : 'high-performance' }); r.setClearColor(0, 0);
    const lite = saver() || (coarse.matches && Math.min(innerWidth, innerHeight) < 700 && quality() !== 'high'), SUN = 'normalize(vec3(-.62,.50,.60))';
    const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(FOV, 1, .05, 80), world = new T3.Group(), sky = new T3.Group(); world.rotation.order = sky.rotation.order = 'XYZ'; scene.add(sky, world);
    const tex = c => { const t = new T3.Texture(c); t.wrapS = 1000; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.needsUpdate = true; return t; };
    const attr = (a, n) => new T3.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n), geo = o => { const g = new T3.BufferGeometry(); for (const k in o) g.setAttribute(k, o[k]); return g; };
    const ov = canvas(2048, 1024), oT = tex(ov), blank = tex(canvas(2, 2)), uT = { value:1 }, uTime = { value:0 }, uRes = { value:[1, 1] }, uDpr = { value:1 }, uZ = { value:1 }, uOv = { value:0 }, uMap = { value:0 }, uIn = { value:0 }, uM = { value:blank }, uL = { value:blank }, uCity = { value:1 };

    /* 地球：日照面用調色後的地形，背光面是夜間燈光，中間是柔和的晨昏線 */
    world.add(new T3.Mesh(new T3.SphereGeometry(1, 128, 80), new T3.ShaderMaterial({ uniforms:{ m:uM, l:uL, o:{ value:oT }, k:uOv, f:uMap },
      vertexShader:'varying vec2 vU;varying vec3 vN,vP;void main(){vU=vec2(uv.x+.25,uv.y);vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}',
      fragmentShader:`uniform sampler2D m,l,o;uniform float k,f;varying vec2 vU;varying vec3 vN,vP;void main(){vec3 n=normalize(vN),v=normalize(-vP),s=${SUN};float d=dot(n,s),day=smoothstep(-.32,.62,d),nv=max(dot(n,v),0.);
        vec3 t=texture2D(m,vU).rgb,base=mix(vec3(.022,.042,.078),t,f);vec4 q=texture2D(o,vU);float sea=smoothstep(.02,.09,t.b-t.r)*f;
        vec3 c=base*(.12+1.22*day*mix(1.,.62+.38*nv,.6));c+=vec3(1.,.83,.62)*texture2D(l,vU).r*(1.-smoothstep(-.1,.45,d))*f*(1.-k*.7)*.85;
        c+=vec3(.62,.80,.95)*pow(max(dot(reflect(-s,n),v),0.),26.)*sea*.30;float rl=.55+1.5*dot(t,vec3(.33));c=mix(c,q.rgb*rl*(.34+.66*day),q.a*k);
        c+=vec3(.40,.64,.86)*pow(1.-nv,3.6)*(.10+.72*day);gl_FragColor=vec4(c,1.);}` })));
    /* 大氣層：受光面較亮，向外快速變淡 */
    const halo = new T3.Mesh(geo({ position:attr([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, -2, 0, 2, 2, 0, -2, 2, 0], 3) }), new T3.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ r:{ value:1 } }, vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float r;varying vec2 p;void main(){float d=length(p)/r;if(d<.98)discard;float l=smoothstep(-.9,.95,dot(normalize(p),vec2(-.78,.63)));float x=max(d-1.,0.);float a=(exp(-x*30.)*.62+exp(-x*8.)*.15)*(.16+.84*l)*(1.-smoothstep(1.35,1.85,d));gl_FragColor=vec4(mix(vec3(.30,.50,.78),vec3(.62,.83,.95),exp(-x*22.)),a);}' })); halo.frustumCulled = false; scene.add(halo);

    /* 遠方的星點：只給空間深度，轉動比地球慢 */
    let seed = 11; const rnd = () => (seed = seed*16807%2147483647)/2147483647, sph = R => { const y = rnd()*2-1, a = rnd()*6.283, q = Math.sqrt(1-y*y); return [q*Math.cos(a)*R, y*R, q*Math.sin(a)*R]; };
    const dotMat = (vs, fs, u = {}) => new T3.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ d:uDpr, z:uZ, i:uIn, time:uTime, ...u }, vertexShader:vs, fragmentShader:fs });
    const many = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(...f(i)); return a; };
    const starN = lite ? 420 : 1000, stars = new T3.Points(geo({ position:attr(many(starN, () => sph(30)), 3), s:attr(many(starN, () => [Math.pow(rnd(), 5)]), 1) }), dotMat('attribute float s;uniform float d;varying float a;void main(){a=.16+s*.6;gl_PointSize=(1.+s*1.5)*d;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', 'uniform float i;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.80,.87,.96,a*i*(1.-smoothstep(.5,1.,r)));}')); stars.frustumCulled = false; sky.add(stars);
    /* 環繞的微粒 */
    const motes = lite ? null : new T3.Points(geo({ position:attr(many(240, () => sph(1.26+rnd()*rnd()*.75)), 3), s:attr(many(240, () => [rnd()]), 1) }), dotMat('attribute float s;uniform float d,time;varying float a;void main(){float w=time*(.012+.02*s);mat2 m=mat2(cos(w),-sin(w),sin(w),cos(w));vec3 p=position;p.xz=m*p.xz;vec4 e=modelViewMatrix*vec4(p,1.);a=.10+.26*s;gl_PointSize=(1.1+s*1.1)*d;gl_Position=projectionMatrix*e;}', 'uniform float i;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.72,.86,.96,a*i*(1.-smoothstep(.4,1.,r)));}')); if (motes) { motes.frustumCulled = false; world.add(motes); }
    /* 地表的城市網絡 */
    const city = WP.earth.city.map(c => ll(c[0], c[1], 1.0035)), road = WP.earth.road, FV = 'varying float f;float face(vec3 p){vec4 e=modelViewMatrix*vec4(p,1.);return max(dot(normalize(normalMatrix*p),normalize(-e.xyz)),0.);}';
    world.add(new T3.Points(geo({ position:attr(city.flat(), 3), s:attr(WP.earth.city.map(c => c[2]), 1) }), dotMat(`attribute float s;uniform float d,z;${FV}void main(){f=face(position)*(.35+.65*s);gl_PointSize=(1.5+s*1.6)*d*pow(z,.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, 'uniform float i,g;varying float f;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.86,.94,1.,f*i*g*(1.-smoothstep(.45,1.,r)));}', { g:uCity })),
      new T3.LineSegments(geo({ position:attr(road.flatMap(i => city[i]), 3) }), dotMat(`${FV}void main(){f=pow(face(position),1.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, 'uniform float i,g;varying float f;void main(){gl_FragColor=vec4(.66,.86,.96,f*.20*i*g);}', { g:uCity })));

    /* 連線：面向鏡頭的細帶。顏色由起點領域過渡到終點領域，光點沿影響方向緩緩移動，帶著漸淡的尾跡 */
    const V_ = links.length*(SEG+1)*2, at = (n, k) => attr(new Float32Array(n*k), k), P = at(V_, 3), Q = at(V_, 3), S = at(V_, 3), A = at(V_, 2), F = at(V_, 2), C = at(V_, 3), idx = [];
    links.forEach((l, i) => { for (let j = 0; j <= SEG; j++) { const o = (i*(SEG+1)+j)*2, p = l.pts[j], q = l.pts[j < SEG ? j+1 : j-1]; for (let s = 0; s < 2; s++) { P.setXYZ(o+s, ...p); Q.setXYZ(o+s, ...q); S.setXYZ(o+s, (s ? 1 : -1)*(j < SEG ? 1 : -1), j/SEG, (i*.618)%1); } if (j < SEG) idx.push(o, o+1, o+2, o+1, o+3, o+2); } });
    const lg = geo({ position:P, nx:Q, sd:S, al:A, wf:F, col:C }); lg.setIndex(new T3.BufferAttribute(new Uint32Array(idx), 1));
    const lines = new T3.Mesh(lg, new T3.ShaderMaterial({ transparent:true, depthWrite:false, side:T3.DoubleSide, uniforms:{ t:uT, time:uTime, res:uRes, d:uDpr, i:uIn },
      vertexShader:'attribute vec3 nx,sd,col;attribute vec2 al,wf;uniform float t,d,i;uniform vec2 res;varying float vA,vS,vT,vF,vR,vW;varying vec3 vC;void main(){vec4 e=modelViewMatrix*vec4(position,1.);vec4 a=projectionMatrix*e,b=projectionMatrix*modelViewMatrix*vec4(nx,1.);vec2 k=(b.xy/b.w-a.xy/a.w)*res;k=length(k)<.0001?vec2(1.,0.):normalize(k);float w=(wf.x+1.2)*d;a.xy+=vec2(-k.y,k.x)*sd.x*w/res*a.w;vec3 c=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz;vA=mix(al.x,al.y,t)*clamp((e.z-c.z+1.1)/1.5,.08,1.)*smoothstep(.55,1.,i)*step(sd.y,smoothstep(.55,1.,i)+.001);vS=sd.x;vT=sd.y;vR=sd.z;vF=wf.y;vW=wf.x;vC=col;gl_Position=a;}',
      fragmentShader:'uniform float time;varying float vA,vS,vT,vF,vR,vW;varying vec3 vC;void main(){if(vA<.003)discard;float e=1.-smoothstep(vW/(vW+1.2)*.5,1.,abs(vS));float g=.45+.55*vT;float p=fract(time*(.10+.12*vF)+vR)*1.35-.1,q=p-vT;float h=vF*(q>0.?exp(-q*15.):exp(q*70.));gl_FragColor=vec4(mix(vC,vec3(.95,.98,1.),h*.72),min(1.,vA*g*(1.+h*1.5))*e);}' })); lines.frustumCulled = false; world.add(lines);

    /* 知識節點：實心＝技術與文化，圓環＝學術研究，虛線環＝未驗證假設，雙環＝領域 */
    const n = nodes.length, nC = at(n, 4), nS = at(n, 4), ng = geo({ position:attr(nodes.flatMap(o => o.p), 3), col:nC, sz:nS, ord:attr(nodes.map((o, i) => o.k === 'd' ? .1+.25*((i*.618)%1) : .35+.5*((i*.618)%1)), 1) });
    const pts = new T3.Points(ng, new T3.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ d:uDpr, z:uZ, i:uIn },
      vertexShader:'attribute vec4 col,sz;attribute float ord;uniform float d,z,i;varying vec4 vC;varying vec3 vS;varying float vP;void main(){vec4 e=modelViewMatrix*vec4(position,1.);vec3 c=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz;float q=smoothstep(ord*.8,ord*.8+.2,i);vC=vec4(col.rgb,col.a*q*clamp((e.z-c.z+1.1)/1.5,.10,1.));vS=sz.yzw;float s=sz.x*pow(z,.55)*5.*d*(.6+.4*q);vP=s;gl_PointSize=s;gl_Position=projectionMatrix*e;}',
      fragmentShader:'varying vec4 vC;varying vec3 vS;varying float vP;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);float x=2.2/vP,core=.2;float kind=vS.y;float a=0.;vec3 c=vC.rgb;if(kind<.5){a=1.-smoothstep(core-x,core+x,r);c=mix(vC.rgb,vec3(1.),.55*(1.-smoothstep(0.,core*.9,length(q-vec2(-.05,-.06)))));}else if(kind<1.5)a=(1.-smoothstep(core-x,core+x,r))*max(smoothstep(core*.58-x,core*.58+x,r),.14);else if(kind<2.5)a=max(1.-smoothstep(core*.42-x,core*.42+x,r),smoothstep(x*1.25,0.,abs(r-core))*.9);else{float g=atan(q.y,q.x);a=max(smoothstep(x*1.4,0.,abs(r-core*.9))*step(0.,sin(g*8.)),(1.-smoothstep(core*.9-x,core*.9,r))*.14);}float sel=vS.z*smoothstep(x*1.4,0.,abs(r-core*1.8))*.95;float h=vS.x*(exp(-r*r*9.)*.55+exp(-r*r*3.2)*.18)*(1.-smoothstep(.7,1.,r));float al=max(max(a,sel),h*(1.-a));c=mix(c,vec3(1.),sel*(1.-a)*.85);float sh=(1.-smoothstep(core*.9,core*2.1,r))*.5*(1.-al);float o=al+sh;gl_FragColor=vec4(c*al/max(o,.001),o*vC.a);}' })); pts.frustumCulled = false; world.add(pts);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (mode === '3d') swap(); });
    /* 影像載入後淡入，在此之前是單色球體 */
    const img = u => new Promise((ok, no) => { const e = new Image(); e.decoding = 'async'; e.onload = () => ok(e); e.onerror = no; e.src = u; }), big = !lite && r.capabilities.maxTextureSize >= 4096 && Math.max(innerWidth, innerHeight)*Math.min(devicePixelRatio, 2) > 1300;
    (location.protocol === 'file:' ? Promise.reject() : Promise.all([img(`assets/earth-${big ? '4k' : '2k'}.webp`), img('assets/lights.webp')])).then(([a, b]) => { uM.value = tex(a); uL.value = tex(b); mapTo = 1; dirty = true; kick(); }).catch(() => { const c = earthMap(2048); uM.value = tex(c); mapTo = 1; dirty = true; kick(); });
    return { kind:'3d', lite, size() { r.setPixelRatio(dpr); r.setSize(W, Hh, false); camera.aspect = W/Hh; uRes.value = [W*dpr, Hh*dpr]; uDpr.value = dpr; },
      nodes() { nodes.forEach((o, i) => { const v = o.v; nC.setXYZW(i, v.r, v.gr, v.b, v.a); nS.setXYZW(i, v.s, v.g, o.kind, v.sel); }); nC.needsUpdate = nS.needsUpdate = true; },
      links() { links.forEach((l, i) => { const c2 = l.c2 || l.c; for (let j = 0; j < (SEG+1)*2; j++) { const o = i*(SEG+1)*2+j, u = (j >> 1)/SEG; A.setXY(o, l.v.a, l.to.a); F.setXY(o, l.w, l.flow); C.setXYZ(o, l.c[0]+(c2[0]-l.c[0])*u, l.c[1]+(c2[1]-l.c[1])*u, l.c[2]+(c2[2]-l.c[2])*u); } }); A.needsUpdate = F.needsUpdate = C.needsUpdate = true; },
      regions(lv, on) { if (lv) { paintRegions(ov, lv, on); oT.needsUpdate = true; } regTo = lv ? 1 : 0; },
      draw(v) { uT.value = ease(tween); uTime.value = still.matches ? 0 : clock; uZ.value = cam.z*base/290; uMap.value = mapIn; uOv.value = regIn; uCity.value = 1-regIn*.8; uIn.value = intro; if (motes) motes.visible = !still.matches; camera.position.z = v.d; camera.setViewOffset(W, Hh, -cam.ox, -cam.oy, W, Hh); world.rotation.set(cam.lat*RAD, -cam.lon*RAD, 0); sky.rotation.set(cam.lat*RAD*.25, -cam.lon*RAD*.25, 0); halo.material.uniforms.r.value = v.d/Math.sqrt(v.d*v.d-1); r.render(scene, camera); },
      end() { r.dispose(); } };
  }

  /* ── 2D 替代繪製：同一套座標與操作 ── */
  function flat() {
    shapes(); cv = document.createElement('canvas'); const g = cv.getContext('2d'), cs = coast.filter(r => r.length > 9).map(r => r.filter((p, i) => p[1] > -89 && (i%2 === 0 || r.length < 24)).map(([x, y]) => ll(y, x))); let lv = null, on = '';
    /* 陸地用點陣表示；每個點先記好屬於哪個地區 */
    const raw = landDots(), dots = []; for (let i = 0; i < raw.length; i += 3) { const p = [raw[i], raw[i+1], raw[i+2]], [la, lo] = toLL(p); dots.push([p, inside(la, lo)]); }
    const css = (c, a) => `rgba(${c.map(x => Math.round(x*255)).join()},${a})`;
    return { kind:'2d', size() { cv.width = W*dpr; cv.height = Hh*dpr; }, nodes() {}, links() {}, regions(a, b) { lv = a; on = b; }, end() {},
      draw(v) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh); const r = v.f/Math.sqrt(v.d*v.d-1); let q = g.createRadialGradient(v.cx, v.cy, r*.96, v.cx, v.cy, r*1.3); q.addColorStop(0, 'rgba(120,176,212,.34)'); q.addColorStop(1, 'rgba(120,176,212,0)'); g.fillStyle = q; g.beginPath(); g.arc(v.cx, v.cy, r*1.3, 0, 7); g.fill();
        q = g.createRadialGradient(v.cx-r*.4, v.cy-r*.45, r*.1, v.cx, v.cy, r); q.addColorStop(0, '#12263c'); q.addColorStop(1, '#050a13'); g.fillStyle = q; g.beginPath(); g.arc(v.cx, v.cy, r, 0, 7); g.fill();
        const lim = 1/v.d, sz = Math.max(1.2, r/190); g.strokeStyle = 'rgba(95,151,214,.75)'; g.lineWidth = .9; g.beginPath(); cs.forEach(k => { let f = 1; k.forEach(p => { const [x, y, z] = v.rot(p); if (z < lim) { f = 1; return; } const e = v.f/(v.d-z), X = v.cx+x*e, Y = v.cy-y*e; f ? g.moveTo(X, Y) : g.lineTo(X, Y); f = 0; }); }); g.stroke();
        dots.forEach(([p, k]) => { const [x, y, z] = v.rot(p); if (z < lim) return; const e = v.f/(v.d-z), l = lv && k ? lv[k] : 0, q = l ? sz*(1.2+l*.45) : sz; g.fillStyle = l ? ['', '#4a78b0', '#69a3e0', '#c4e2ff'][l] : k && k === on ? '#fff' : `rgba(125,180,240,${.25+.5*z})`; g.fillRect(v.cx+x*e-q/2, v.cy-y*e-q/2, q, q); });
        g.lineCap = 'round'; links.forEach(l => { const a = l.v.a+(l.to.a-l.v.a)*tween; if (a < .02) return; let pr = null; g.lineWidth = l.w; for (let j = 0; j <= SEG; j += 3) { const p = v.at(l.pts[j]); if (pr && !p.hid && !pr.hid) { g.strokeStyle = css(l.c, a*(.42+.58*j/SEG)*p.dim); g.beginPath(); g.moveTo(pr.x, pr.y); g.lineTo(p.x, p.y); g.stroke(); } pr = p; } });
        const z = Math.pow(cam.z*base/290, .55); nodes.map(o => [o, v.at(o.p)]).filter(x => !x[1].hid && x[0].v.a > .02).sort((a, b) => a[1].z-b[1].z).forEach(([o, p]) => { const c = [o.v.r, o.v.gr, o.v.b], a = o.v.a*p.dim, s = o.v.s*z/2;
          if (o.v.g > .1) { const h = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, s*3.2); h.addColorStop(0, css(c, .45*o.v.g*a)); h.addColorStop(1, css(c, 0)); g.fillStyle = h; g.beginPath(); g.arc(p.x, p.y, s*3.2, 0, 7); g.fill(); }
          g.fillStyle = g.strokeStyle = css(c, a); g.lineWidth = 1.6; g.beginPath(); if (o.kind === 0) { g.arc(p.x, p.y, s, 0, 7); g.fill(); } else { if (o.kind === 3) g.setLineDash([3, 2.5]); g.arc(p.x, p.y, Math.max(1, s-.8), 0, 7); g.stroke(); g.setLineDash([]); if (o.kind === 2) { g.beginPath(); g.arc(p.x, p.y, s*.5, 0, 7); g.fill(); } }
          if (o.v.sel > .1) { g.strokeStyle = `rgba(255,255,255,${o.v.sel})`; g.beginPath(); g.arc(p.x, p.y, s*1.75, 0, 7); g.stroke(); } }); } };
  }
  const swap = () => { const old = cv; try { R.end(); } catch (e) {} R = flat(); mode = '2d'; wire(); if (old.isConnected) old.replaceWith(cv); resize(); R.regions(overlay && overlay[0], overlay && overlay[1]); cb.mode && cb.mode(mode); };

  /* ── 標籤：HTML 按鈕，可用鍵盤操作，互相重疊時只留重要的 ── */
  function setLabels(l) { const old = new Map(labels.map(x => [x.id, x])); labels = l.map(o => { let x = old.get(o.id); if (x && x.html === o.html && x.cls === o.cls) { old.delete(o.id); return Object.assign(x, o); } x = { ...o }; x.el = document.createElement('button'); x.el.type = 'button'; x.el.className = 'e-lab '+(o.cls || ''); x.el.innerHTML = o.html; x.el.dataset.lab = o.id; x.el.onclick = e => { if (e.detail === 0) { touch(); cb.pick && cb.pick(o.id); } }; /* 滑鼠與觸控由 up() 統一處理，這裡只管鍵盤 */ x.el.onpointerenter = e => e.pointerType === 'mouse' && setHover(o.id); x.el.onpointerleave = () => setHover(''); x.el.style.visibility = 'hidden'; box.append(x.el); x.w = x.el.offsetWidth; x.h = x.el.offsetHeight; return x; }); old.forEach(x => x.el.remove()); dirty = true; }
  function placeLabels(v) { const used = [], z = Math.pow(cam.z*base/290, .55), show = labels.map(x => { const o = N[x.id], p = v.at(o ? o.p : x.p); return { x, p, r:o ? o.v.s*z/2 : 4 }; }).sort((a, b) => (b.x.pri+(b.x.on ? .5 : 0))-(a.x.pri+(a.x.on ? .5 : 0)));
    const nl = cam.pad || [0, 0, 0, 0];
    show.forEach(({ x, p, r }) => { let ok = false; if (!p.hid && (p.z > .12 || x.pri > 8)) { const g = r+7, c = [[g, -x.h/2], [-g-x.w, -x.h/2], [-x.w/2, g-2], [-x.w/2, -g-x.h+2]], ord = [x.c ?? (x.below ? 2 : 0), 0, 1, 2, 3];
        for (const k of ord) { const X = p.x+c[k][0], Y = p.y+c[k][1]; if (X < 4+nl[3] || X+x.w > W-4-nl[1] || Y < 2+nl[0] || Y+x.h > Hh-2-nl[2]) continue; if (used.some(u => X < u[2]+3 && X+x.w > u[0]-3 && Y < u[3] && Y+x.h > u[1])) continue; used.push([X, Y, X+x.w, Y+x.h]); x.c = k; const tr = `translate3d(${X.toFixed(1)}px,${Y.toFixed(1)}px,0)`; if (tr !== x.tr) { x.tr = tr; x.el.style.transform = tr; } ok = true; break; } }
      if (ok !== x.on) { x.on = ok; x.el.style.visibility = ok ? 'visible' : 'hidden'; } if (ok) { const op = (Math.round((x.pri > 8 ? 1 : clamp((p.z+.1)/.55, .35, 1))*clamp((intro-.45)/.4, 0, 1)*20)/20).toString(); if (op !== x.op) { x.op = op; x.el.style.opacity = op; } } }); }

  /* ── 主迴圈 ──
     畫面沒有變化時不重畫；只有環境動態（自轉、流動）時限制在每秒約 30 格；
     一段時間沒有操作就完全停止，直到再次操作。手機與省電模式停得更早 */
  const glide = (x, to, k, dt) => Math.abs(to-x) < .004 ? to : x+(to-x)*Math.min(1, dt*k);
  function frame(t) { raf = 0; if (!live) return; raf = requestAnimationFrame(frame); if (document.hidden || !W) return; const now = still.matches, gap = t-prev, busy = fly || drag.n || Math.hypot(...vel) > .4 || tween < 1 || intro < 1 || mapIn !== mapTo || regIn !== regTo || moving;
    if (!busy && !dirty) { const rest = t-awake > (saver() || now ? 0 : coarse.matches ? 25000 : 60000); if (rest) return; if (t-last < 30) return; }
    prev = t; const dt = Math.min(.05, gap/1000 || 0), long = Math.min(200, gap);
    if (intro < 1) { intro = now ? 1 : Math.min(1, intro+long/1900); dirty = true; }
    if (fly) { fly.t = Math.min(1, fly.t+(now ? 1 : long/fly.ms)); const e = ease(fly.t); for (const k in fly.to) cam[k] = fly.from[k]+(fly.to[k]-fly.from[k])*e; if (fly.z2) cam.z = (fly.from.z+(fly.to.z-fly.from.z)*e)-fly.z2*Math.sin(Math.PI*fly.t); dirty = true; if (fly.t >= 1) fly = null; }
    else if (!drag.n && Math.hypot(...vel) > .4) { cam.lon += vel[0]*dt; cam.lat = clamp(cam.lat+vel[1]*dt, -78, 78); vel = vel.map(x => x*Math.exp(-dt*3.2)); dirty = true; }
    else if (spin && !now && !saver() && !drag.n && !hover && t > idle) { cam.lon += Math.min(.05, gap/1000)*1.7; dirty = true; }
    if (tween < 1) { tween = Math.min(1, tween+(now ? 1 : dt/.42)); dirty = true; }
    if (mapIn !== mapTo) { mapIn = now ? mapTo : Math.min(mapTo, mapIn+dt/.9); dirty = true; } if (regIn !== regTo) { regIn = now ? regTo : glide(regIn, regTo, 7, dt); dirty = true; }
    moving = false; nodes.forEach(o => { for (const k in o.to) { const d = o.to[k]-o.v[k]; if (Math.abs(d) > .004) { o.v[k] += d*(now ? 1 : Math.min(1, dt*8)); moving = true; } else o.v[k] = o.to[k]; } }); if (moving) { R.nodes(); dirty = true; }
    if (flowing && !now && !saver() && R.kind === '3d') { clock += Math.min(.05, gap/1000); dirty = true; }
    if (!dirty) return; dirty = false; last = t; const v = view(); R.draw(v); placeLabels(v); stat.n++; if (busy) { stat.ms += gap; stat.c++; }
    if (busy && gap > 30 && gap < 400) { if (++slow > 40 && dpr > 1 && quality() !== 'high') { slow = 0; dpr = Math.max(1, dpr-.35); resize(); } } else slow = Math.max(0, slow-1); }
  const stat = { n:0, ms:0, c:0 }; let moving = false;
  let flowing = false, seen = '';
  const kick = () => { if (live && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); } };
  const touch = () => { awake = performance.now(); idle = awake+9000; };

  /* ── 操作：拖曳旋轉、滾輪與雙指縮放、點擊、鍵盤 ── */
  const drag = { n:0, pts:new Map(), moved:0, gap:0 };
  function near(x, y, tol) { const v = view(), z = Math.pow(cam.z*base/290, .55); let best = null, bd = 1e9; nodes.forEach(o => { if (o.v.a < .12) return; const p = v.at(o.p); if (p.hid) return; const d = Math.hypot(p.x-x, p.y-y)-o.v.s*z/2-(o.k === 'd' ? 3 : 0); if (d < tol && d < bd) { bd = d; best = o; } }); if (best) return best.id;
    if (overlay) { let q = null; bd = 1e9; WP.countries.forEach(c => { const p = v.at(ll(...WP.earth.at[c.id])); if (p.hid) return; const d = Math.hypot(p.x-x, p.y-y); if (d < 34 && d < bd) { bd = d; q = 'c-'+c.id; } }); return q || hit(v, x, y); } return ''; }
  const hit = (v, x, y) => { /* 地表點擊：反推經緯度，找出落在哪個地區 */ const dx = (x-v.cx)/v.f, dy = -(y-v.cy)/v.f, L = Math.hypot(dx, dy, 1), u = [dx/L, dy/L, -1/L], b = u[2]*v.d, c = v.d*v.d-1, D = b*b-c; if (D < 0) return ''; const t = -b-Math.sqrt(D), q = [u[0]*t, u[1]*t, v.d+u[2]*t], a = cam.lat*RAD, w = [q[0], q[1]*Math.cos(a)+q[2]*Math.sin(a), -q[1]*Math.sin(a)+q[2]*Math.cos(a)], l = cam.lon*RAD, p = [w[0]*Math.cos(l)+w[2]*Math.sin(l), w[1], -w[0]*Math.sin(l)+w[2]*Math.cos(l)], [la, lo] = toLL(p), k = inside(la, lo); return k ? 'c-'+k : ''; };
  const setHover = id => { if (id === hover) return; hover = id; cv.style.cursor = id ? 'pointer' : ''; awake = performance.now(); cb.hover && cb.hover(id); };
  const zoomBy = (k, x, y) => { fly = null; const z = clamp(cam.z*k, .72, 5.2); cam.z = z; dirty = true; };
  function wire() { if (!el) return;
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX-r.left, e.clientY-r.top]; };
    el.onpointerdown = e => { if (e.button) return; const lb = e.target.closest('[data-lab]'); try { el.setPointerCapture(e.pointerId); } catch (x) {} drag.lab = lb ? lb.dataset.lab : ''; drag.pts.set(e.pointerId, pos(e)); drag.n = drag.pts.size; if (drag.n === 1) { drag.moved = 0; drag.many = 0; } else drag.many = 1; drag.gap = 0; fly = null; vel = [0, 0]; touch(); setHover(''); cv.classList.add('grab'); };
    el.onpointermove = e => { awake = performance.now(); return onmove(e); }; const onmove = e => { const p = pos(e), o = drag.pts.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse' && e.target === cv) setHover(near(...p, 12)); return; }
      const dx = p[0]-o[0], dy = p[1]-o[1]; drag.pts.set(e.pointerId, p); drag.moved += Math.hypot(dx, dy); touch();
      if (drag.pts.size === 2) { const [a, b] = [...drag.pts.values()], g = Math.hypot(a[0]-b[0], a[1]-b[1]); if (drag.gap) zoomBy(g/drag.gap); drag.gap = g; }
      if (drag.moved < 5) return; const k = 57.3/(base*cam.z)*(drag.pts.size > 1 ? .5 : 1), dt = Math.max(.008, (e.timeStamp-(drag.t || 0))/1000); drag.t = e.timeStamp; cam.lon -= dx*k/Math.max(.35, Math.cos(cam.lat*RAD)); cam.lat = clamp(cam.lat+dy*k, -78, 78); if (dt < .2) vel = [vel[0]*.6-dx*k/dt*.4, vel[1]*.6+dy*k/dt*.4].map(x => clamp(x, -160, 160)); dirty = true; };
    const up = e => { if (!drag.pts.has(e.pointerId)) return; drag.pts.delete(e.pointerId); drag.n = drag.pts.size; drag.gap = 0; if (drag.n) return; cv.classList.remove('grab'); if (e.timeStamp-(drag.t || 0) > 90 || still.matches) vel = [0, 0]; if (drag.moved < 8 && !drag.many && e.type === 'pointerup') { vel = [0, 0]; const q = pos(e), id = near(...q, 1) || drag.lab || near(...q, e.pointerType === 'mouse' ? 12 : 24); id ? cb.pick && cb.pick(id) : cb.empty && cb.empty(); } };
    el.onpointerup = el.onpointercancel = up; el.onpointerleave = () => setHover(''); el.onwheel =  e => { e.preventDefault(); touch(); zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode ? 16 : 1), -120, 120)*.0022)); }; el.ondblclick = () => cb.reset && cb.reset();
  }
  const key = e => { const s = { ArrowLeft:[-12, 0], ArrowRight:[12, 0], ArrowUp:[0, 9], ArrowDown:[0, -9] }[e.key]; if (e.target !== el) return; if (s) { e.preventDefault(); touch(); to({ lon:cam.lon+s[0], lat:clamp(cam.lat+s[1], -78, 78) }, 260); } else if (e.key === '+' || e.key === '=') { touch(); to({ z:clamp(cam.z*1.3, .72, 5.2) }, 260); } else if (e.key === '-') { touch(); to({ z:clamp(cam.z/1.3, .72, 5.2) }, 260); } };
  function to(o, ms = 1100) { const f = { lon:cam.lon, lat:cam.lat, z:cam.z, ox:cam.ox, oy:cam.oy }, t = { ...f, ...(fly ? fly.in ? fly.to : { ox:fly.to.ox, oy:fly.to.oy } : {}), ...o }; if (fly && fly.in && o.lon === undefined) o = { ...o, lon:fly.to.lon }; const first = !!(fly && fly.in); if (first) ms = Math.max(ms, fly.ms*(1-fly.t)); awake = performance.now(); f.lon = ((f.lon+180)%360+360)%360-180; if (o.lon !== undefined) { let d = ((o.lon-f.lon+180)%360+360)%360-180; t.lon = f.lon+d; } else t.lon = f.lon; const far = Math.hypot(t.lon-f.lon, t.lat-f.lat); vel = [0, 0]; fly = { from:f, to:t, t:0, ms:Math.max(ms, Math.min(1900, far*13)), in:first, z2:far > 45 && ms > 500 && !first ? Math.min(f.z, t.z)*.22 : 0 }; dirty = true; kick(); }
  function resize() { if (!el) return; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; W = r.width; Hh = r.height; base = cam.fit ? cam.fit(W, Hh) : Math.min(W*.4, Hh*.34); cv.style.width = W+'px'; cv.style.height = Hh+'px'; R.size(); R.nodes(); R.links(); labels.forEach(x => { x.w = x.el.offsetWidth; x.h = x.el.offsetHeight; }); dirty = true; if (seen && seen !== W+'x'+Hh) cb.size && cb.size(); seen = W+'x'+Hh; }

  return {
    get mode() { return mode; }, get zoom() { return cam.z; }, get spinning() { return spin; }, get N() { return N; }, node: id => N[id], nodes: () => nodes, links: () => links, view, cam, ll,
    /* 第一次打開地球時才載入海岸線與 Three.js */
    async prepare() { const flat2 = this.flat; await Promise.all([load.js('data/coast.js'), flat2 ? 0 : load.js('vendor/three.min.js').catch(() => 0)]); },
    get flat() { return new URLSearchParams(location.search).get('globe') === '2d' || pref('wp-globe') === '2d'; }, get ready() { return !!R; }, get intro() { return intro; }, get still() { return still.matches; }, stat,
    init() { if (!builtFor) layout(); if (R) return mode; if (!this.flat) try { R = gl(); mode = '3d'; } catch (e) { R = null; } if (!R) { R = flat(); mode = '2d'; } return mode; },
    mount(host, opt) { el = host; cb = opt; cam.fit = opt.fit; this.init(); dpr = saver() ? 1 : Math.min(devicePixelRatio || 1, quality() === 'high' ? 2 : coarse.matches ? 1.6 : 2); touch(); box = document.createElement('div'); box.className = 'e-labs'; labels = []; seen = ''; el.prepend(cv, box); wire(); el.addEventListener('keydown', key); live = true; resize(); const ro = new ResizeObserver(resize); ro.observe(el); touch(); if (intro < 1 && !still.matches) { const l = cam.lon, z = cam.z; cam.lon = l-42; cam.z = z*.86; fly = { from:{ lon:l-42, lat:cam.lat-10, z:z*.86, ox:cam.ox, oy:cam.oy }, to:{ lon:l, lat:cam.lat, z, ox:cam.ox, oy:cam.oy }, t:0, ms:2300, z2:0, in:1 }; } idle = awake+(intro < 1 ? 3500 : 1500); kick(); this.off = () => { ro.disconnect(); live = false; cancelAnimationFrame(raf); raf = 0; drag.pts.clear(); drag.n = 0; }; },
    unmount() { this.off && this.off(); el = null; },
    style(fn, fl) { flowing = false; nodes.forEach(o => { const s = fn(o) || {}; const c = typeof s.c === 'string' ? hex(s.c) : s.c || [.6, .8, 1]; o.kind = s.kind ?? 0; o.to = { s:s.s ?? 6, a:s.a ?? 1, g:s.g ?? 0, r:c[0], gr:c[1], b:c[2], sel:s.sel ? 1 : 0 }; });
      links.forEach(l => { const s = fl(l) || { a:0 }; l.v.a = l.v.a+(l.to.a-l.v.a)*tween; l.to.a = s.a; if (s.a > 0) { l.w = s.w ?? 1; l.flow = s.f || 0; l.c = typeof s.c === 'string' ? hex(s.c) : s.c || [.56, .78, .90]; l.c2 = s.c2 ? hex(s.c2) : null; if (s.f) flowing = true; } }); tween = 0; if (R) { R.nodes(); R.links(); } dirty = true; kick(); },
    labels: setLabels, regions(lv, on) { overlay = lv ? [lv, on] : null; R.regions(lv, on); dirty = true; },
    to, toNode(id, z, ms) { const [la, lo] = toLL(N[id].p); to({ lon:lo, lat:clamp(la, -62, 62), z }, ms); },
    toMany(ids, z) { const s = ids.map(i => unit(N[i] ? N[i].p : ll(...WP.earth.at[i]))).reduce((a, b) => a.map((x, k) => x+b[k]), [0, 0, 0]), [la, lo] = toLL(s); to({ lon:lo, lat:clamp(la, -50, 50), z }); },
    zoomTo(k) { touch(); to({ z:clamp((fly ? fly.to.z : cam.z)*k, .72, 5.2) }, 300); }, spin(v) { spin = v; touch(); idle = 0; kick(); }, pad(p) { cam.pad = p; dirty = true; }, refresh() { dirty = true; kick(); }, resize
  };
})();
