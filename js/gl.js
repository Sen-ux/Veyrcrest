/* Veyrcrest: three small WebGL pieces (no libraries).
   VGL.haze     Mephitic haze that creeps in from the edges
   VGL.parallax Depth parallax for the academy panorama, with day / dusk / night
   VGL.atlas    Real-time 3D relief of Aevoria
   Every piece returns null when WebGL is unavailable, and the page falls back to plain images. */
(() => {
"use strict";
const still = () => document.documentElement.classList.contains("still");
const VS2 = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
const NOISE = `
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return r;}
float fb3(vec2 p){float a=.5,r=0.;for(int i=0;i<3;i++){r+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return r;}`;
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; }
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
  const u = {}; const c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < c; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
function quad(gl) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); return b; }
const cache = new Map();
/* Images are fetched as blobs so that sandboxed frames can still read them as textures. */
function image(src) {
  if (cache.has(src)) return cache.get(src);
  const load = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const job = fetch(src).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => load(URL.createObjectURL(b))).catch(() => load(src));
  cache.set(src, job); job.catch(() => cache.delete(src)); return job;
}
function texture(gl, img, opt = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  if (opt.aniso) { const e = gl.getExtension("EXT_texture_filter_anisotropic"); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  return t;
}
/* one shared ticker, paused in hidden tabs */
const jobs = new Set(); let raf = 0, last = 0;
function tick(t) { raf = 0; if (t - last > 30) { const dt = Math.min(80, t - last); last = t; for (const j of [...jobs]) j(t / 1000, dt / 1000); } if (jobs.size && !document.hidden) raf = requestAnimationFrame(tick); }
const run = j => { jobs.add(j); if (!raf) raf = requestAnimationFrame(tick); return () => jobs.delete(j); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && jobs.size && !raf) raf = requestAnimationFrame(tick); });

/* ------------------------------------------------------------------ haze */
const HAZE = `precision mediump float;varying vec2 v;uniform float t,c,a;uniform vec3 g;${NOISE}
void main(){vec2 p=vec2(v.x*a,v.y);
 float side=min(v.x,1.-v.x)*max(a,1.25),edge=min(min(side*1.25,v.y*.95),(1.-v.y)*1.7);
 vec2 q=p*1.55+vec2(0.,-t*.035);vec2 w=vec2(fbm(q+vec2(t*.021,0.)),fbm(q+vec2(5.2,1.3-t*.017)));
 float d=fbm(q+1.7*w+vec2(t*.012,-t*.02));float d2=fb3(q*2.3+w*2.4-vec2(t*.03,t*.05));
 float reach=c*1.55;float front=reach-edge*1.75+(d-.5)*1.15;
 float k=smoothstep(-.05,.62,front);k*=.55+.75*smoothstep(.18,.72,d*.7+d2*.4);
 float full=smoothstep(.72,1.,c);k=mix(k,1.,full*.9);
 float wisp=smoothstep(.34,.80,d2*.62+d*.42);vec3 col=mix(vec3(.014,.008,.020),vec3(.20,.105,.275),wisp*wisp);col=mix(col,vec3(.34,.20,.43),pow(smoothstep(.60,.92,d2*.6+d*.5),2.)*.55);
 col+=g*pow(smoothstep(.55,.95,d2),3.)*.22;
 float al=clamp(k,0.,1.)*(.62+.38*c);gl_FragColor=vec4(col*al,al);}`;
function haze(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" }); if (!gl) return null;
  const P = program(gl, VS2, HAZE); if (!P) return null; const b = quad(gl);
  let cur = 0, target = 0, stop = null, drawn = -1; const glow = [.45, .16, .75];
  const size = () => { const k = 300 / Math.max(innerWidth, 300); canvas.width = Math.round(innerWidth * k) || 300; canvas.height = Math.round(innerHeight * k) || 200; drawn = -1; };
  addEventListener("resize", size); size();
  const draw = t => {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (cur < .004) return; gl.useProgram(P.p); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    const l = gl.getAttribLocation(P.p, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(P.u.t, t); gl.uniform1f(P.u.c, cur); gl.uniform1f(P.u.a, canvas.width / canvas.height); gl.uniform3fv(P.u.g, glow); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const step = (t, dt) => {
    cur += (target - cur) * Math.min(1, dt * 3.2); if (Math.abs(target - cur) < .002) cur = target;
    if (still()) { cur = target; if (drawn !== cur) { draw(40); drawn = cur; } if (!cur) { stop && stop(); stop = null; } return; }
    draw(t); if (cur === 0 && target === 0) { stop && stop(); stop = null; }
  };
  return { set(v, now) { target = Math.max(0, Math.min(1, v)); if (now) cur = target; if (!stop && (target || cur)) stop = run(step); }, get value() { return cur; } };
}

/* -------------------------------------------------------------- parallax */
const PARA = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D A,B,D;uniform float m;uniform vec2 o,s;uniform float z,t,nt;${NOISE}
void main(){vec2 u=vec2(v.x,1.-v.y);u=(u-.5)*s+vec2(.5)+o*0.;float d=texture2D(D,u).r;vec2 k=u;
 for(int i=0;i<6;i++){d=texture2D(D,k).r;k=u+o*(d-.35)-(u-vec2(.62,.45))*z*d;}
 vec3 a=texture2D(A,k).rgb,b=texture2D(B,k).rgb;vec3 c=mix(a,b,m);
 float mist=smoothstep(.56,.70,k.y)*smoothstep(.86,.72,k.y)*smoothstep(.62,.22,k.x);mist*=smoothstep(.35,.75,fb3(vec2(k.x*5.+t*.03,k.y*11.-t*.008)));c=mix(c,vec3(.80,.80,.88)*(1.-.62*nt),mist*.34);
 gl_FragColor=vec4(c,1.);}`;
async function parallax(canvas, base, first) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false }); if (!gl) return null;
  const P = program(gl, VS2, PARA); if (!P) return null; quad(gl);
  const modes = ["day", "dusk", "night"], tex = {};
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE), maxBuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), maxView = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const highRes = maxTex >= 3840 && Math.max(canvas.clientWidth, innerWidth) * (devicePixelRatio || 1) >= 1500;
  const need = async m => {
    if (tex[m]) return tex[m];
    const stem = m === "dusk" ? "academy-dusk-perspective" : m === "night" ? "academy-night-perspective" : `academy-${m}`;
    const standard = `${base}${stem}.webp`;
    const src = highRes ? await image(`${base}${stem}-4k.webp`).catch(() => image(standard)) : await image(standard);
    return (tex[m] = texture(gl, src));
  };
  let D; try { [D] = await Promise.all([image(`${base}academy-depth.webp`).then(i => texture(gl, i)), need(first)]); } catch { return null; }
  if (!canvas.isConnected) return null;
  let from = first, to = first, mix = 1, ox = 0, oy = 0, tx = 0, ty = 0, sc = 0, drawn = "", stop = null, seen = true;
  const l = gl.getAttribLocation(P.p, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.useProgram(P.p);
  const draw = t => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    // Match physical display pixels while limiting the panorama to a 4K pixel budget.
    const r = Math.min(devicePixelRatio || 1, 2.5, 3840 / w, 2160 / h, maxBuffer / w, maxBuffer / h, maxView[0] / w, maxView[1] / h);
    const W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H);
    const asp = w / h, ia = 16 / 9, s = asp > ia ? [1, ia / asp] : [asp / ia, 1];
    [[tex[from], "A"], [tex[to], "B"], [D, "D"]].forEach(([x, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(P.u[n], i); });
    const night = m => m === "night" ? 1 : m === "dusk" ? .35 : 0;
    gl.uniform2f(P.u.s, s[0] * .955, s[1] * .955); gl.uniform2f(P.u.o, ox * .016 + (asp < 1 ? .0 : 0), oy * .010); gl.uniform1f(P.u.z, sc * .11); gl.uniform1f(P.u.m, mix * mix * (3 - 2 * mix)); gl.uniform1f(P.u.t, t); gl.uniform1f(P.u.nt, night(from) * (1 - mix) + night(to) * mix);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const step = (t, dt) => {
    if (!canvas.isConnected) { stop(); return; } if (!seen) return;
    if (still()) { mix = 1; ox = oy = 0; sc = 0; const k = to + canvas.clientWidth + "x" + canvas.clientHeight; if (k !== drawn) { draw(20); drawn = k; } return; }
    drawn = ""; mix = Math.min(1, mix + dt / 1.6); ox += (tx - ox) * Math.min(1, dt * 2.4); oy += (ty - oy) * Math.min(1, dt * 2.4); sc += (Math.min(1, scrollY / innerHeight) - sc) * Math.min(1, dt * 6);
    draw(t);
  };
  const move = e => { tx = (e.clientX / innerWidth - .5) * -2; ty = (e.clientY / innerHeight - .5) * -2; };
  addEventListener("pointermove", move, { passive: true });
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(canvas);
  stop = run(step); canvas.classList.add("ready");
  let modeRequest = 0;
  return { async mode(m) { if (!modes.includes(m)) return; const request = ++modeRequest; if (m === to) return; try { await need(m); } catch { if (request === modeRequest && canvas.isConnected) canvas.classList.remove("ready"); return; } if (request !== modeRequest || !canvas.isConnected) return; canvas.classList.add("ready"); from = to; to = m; mix = 0; } };
}

/* ----------------------------------------------------------------- atlas */
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, a, n, r) { const t = 1 / Math.tan(f / 2), d = 1 / (n - r); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) * d, -1, 0, 0, 2 * r * n * d, 0]); },
  look(e, c, u) { const s = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nn = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); }, d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = nn(s(e, c)), X = nn(x(u, z)), Y = x(z, X); return new Float32Array([X[0], Y[0], z[0], 0, X[1], Y[1], z[1], 0, X[2], Y[2], z[2], 0, -d(X, e), -d(Y, e), -d(z, e), 1]); }
};
const AW = 1500, AH = 960, GX = 300, GY = 192, LIFT = 96;
const AVS = `attribute vec3 q;uniform mat4 V;uniform float lift;varying vec2 u;varying float e;void main(){u=vec2(q.x/${AW}.,q.z/${AH}.);e=q.y;gl_Position=V*vec4(q.x,max(q.y,0.)*lift,q.z,1.);}`;
const AFS = `precision highp float;varying vec2 u;varying float e;uniform sampler2D R,C,S;uniform float t,ch,sel,day,hz;uniform vec3 bg;${NOISE}
void main(){vec3 c=texture2D(R,u).rgb;vec2 w=u*vec2(1500.,960.);
 float sea=smoothstep(.004,-.006,e);
 if(ch<1.){float a=n(w*.22+vec2(t*.55,t*.2)),b=n(w*.31-vec2(t*.4,-t*.35));float sp=smoothstep(.62,1.05,a*b*1.75);c+=sea*sp*vec3(.10,.15,.17)*(1.-day*.5);
  float sh=smoothstep(.52,.74,fb3(w*.0042+vec2(t*.010,t*.004)));c*=1.-.20*sh*(1.-ch);}
 vec3 dusk=c*vec3(1.10,.74,.66)+vec3(.045,.012,.045);float lum=dot(c,vec3(.3,.55,.15));vec3 nt=mix(vec3(lum),c,.35)*vec3(.24,.33,.58);
 c=mix(c,dusk,clamp(day*2.,0.,1.));c=mix(c,nt,clamp(day*2.-1.,0.,1.));
 c=mix(c,texture2D(C,u).rgb,ch);
 vec2 d=(w-vec2(650.,266.))/vec2(150.,122.);float r=length(d);float sw=fbm(w*.018+vec2(t*.05,-t*.03)+fb3(w*.03-t*.04)*1.5);
 float fog=smoothstep(1.25,.25,r+(.5-sw)*1.3)*hz;float vein=smoothstep(.75,.25,r)*(.5+.5*sin(t*.8+w.x*.04));
 c=mix(c,vec3(.045,.022,.07)+vec3(.20,.07,.32)*pow(sw,2.2)*1.6,fog*.72*(1.-ch*.55));c+=vec3(.28,.06,.42)*vein*.18*hz*(1.-ch);
 float wl=smoothstep(150.,-10.,w.y+70.*(fb3(w*.012+vec2(t*.02,0.))-.5));c=mix(c,mix(vec3(.80,.84,.90),vec3(.30,.34,.46),day),wl*.55*(1.-ch));
 float ex=smoothstep(1330.,1500.,w.x+90.*(fb3(w*.01-t*.012)-.5));c=mix(c,mix(vec3(.62,.70,.76),vec3(.16,.20,.32),day),ex*.62*(1.-ch));
 if(sel>0.){float m=texture2D(S,u).a;float ln=smoothstep(.34,.46,m)*smoothstep(.66,.54,m);c=mix(c*mix(1.,.50,sel),c*1.10,smoothstep(.4,.6,m));c=mix(c,vec3(1.,.86,.52),ln*.95*sel);}
 vec2 f=min(u,1.-u)*vec2(1500.,960.);float k=smoothstep(0.,64.,min(f.x,f.y)+26.*(fb3(w*.03)-.5));gl_FragColor=vec4(mix(bg,c,k),1.);}`;
const FVS = `attribute vec2 q;uniform mat4 V;uniform float y;varying vec2 w;void main(){w=vec2(650.,266.)+q*vec2(210.,170.);gl_Position=V*vec4(w.x,y,w.y,1.);}`;
const FFS = `precision mediump float;varying vec2 w;uniform float t,a;uniform highp float y;${NOISE}
void main(){float r=length((w-vec2(650.,266.))/vec2(170.,136.));float s=fbm(w*.020+vec2(t*.06+y*.05,-t*.04)+fb3(w*.03+t*.03)*1.7);float k=smoothstep(1.,.15,r+(.5-s)*.9)*smoothstep(.38,.78,s)*a;gl_FragColor=vec4((vec3(.05,.025,.08)+vec3(.30,.10,.46)*pow(s,3.)*1.5)*k,k);}`;

async function atlas(canvas, base, hooks) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" }); if (!gl) return null;
  const P = program(gl, AVS, AFS), F = program(gl, FVS, FFS); if (!P || !F) return null;
  let R, C, data;
  try {
    const [r, tr] = await Promise.all([image(base + "relief-2k.webp"), image(base + "terrain.png")]);
    const c = document.createElement("canvas"); c.width = tr.naturalWidth; c.height = tr.naturalHeight; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(tr, 0, 0); data = x.getImageData(0, 0, c.width, c.height); R = texture(gl, r, { aniso: 1 });
  } catch { return null; }
  if (!canvas.isConnected) return null;
  const DW = data.width, DH = data.height, px = data.data;
  const hgt = (x, y) => { const at = (i, j) => { const k = (Math.max(0, Math.min(DH - 1, j)) * DW + Math.max(0, Math.min(DW - 1, i))) * 4; return (px[k] * 256 + px[k + 1]) / 65535 * 2 - .5; }; const u = x / AW * DW - .5, v = y / AH * DH - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
  const region = (x, y) => { const i = Math.floor(x / AW * DW), j = Math.floor(y / AH * DH); return i < 0 || j < 0 || i >= DW || j >= DH ? -1 : Math.round(px[(j * DW + i) * 4 + 2] / 18); };
  /* mesh */
  const vb = new Float32Array((GX + 1) * (GY + 1) * 3), ib = new Uint16Array(GX * GY * 6); let k = 0;
  for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) { const x = i / GX * AW, y = j / GY * AH; vb[k++] = x; vb[k++] = hgt(x, y); vb[k++] = y; }
  k = 0; for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const a = j * (GX + 1) + i; ib[k++] = a; ib[k++] = a + GX + 1; ib[k++] = a + 1; ib[k++] = a + 1; ib[k++] = a + GX + 1; ib[k++] = a + GX + 2; }
  const VB = gl.createBuffer(), IB = gl.createBuffer(), QB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, VB); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, IB); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  /* selection mask: blurred so its outline is smooth */
  const MW = 375, MH = 240, mask = new Uint8Array(MW * MH), S = gl.createTexture();
  const setMask = id => {
    let a = new Float32Array(MW * MH), b = new Float32Array(MW * MH);
    if (id >= 0) for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const x = (i + .5) / MW * AW, y = (j + .5) / MH * AH; let on = region(x, y) === id; if (id === 10) on = x > 1275 && region(x, y) === 10; a[j * MW + i] = on ? 1 : 0; }
    for (let p = 0; p < 3; p++) { for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { let s = 0; for (let q = -2; q <= 2; q++) s += a[j * MW + Math.max(0, Math.min(MW - 1, i + q))]; b[j * MW + i] = s / 5; } for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { let s = 0; for (let q = -2; q <= 2; q++) s += b[Math.max(0, Math.min(MH - 1, j + q)) * MW + i]; a[j * MW + i] = s / 5; } }
    for (let i = 0; i < a.length; i++) mask[i] = a[i] * 255; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, S); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, MW, MH, 0, gl.ALPHA, gl.UNSIGNED_BYTE, mask);
    for (const [n, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
  }; setMask(-1);
  const V = { x: 700, y: 500, z: 1, tilt: 1, chart: 0, day: 0, sel: 0 }, T = { ...V }; let mat = null, stop = null, dirty = 4, seen = true, selected = -1;
  const bg = [.055, .10, .16];
  const whole = a => Math.max(AW / a * .60, 590), base0 = a => Math.min(whole(a), a < 1 ? 1150 : 1e9), zmin = () => { const a = (canvas.clientWidth || 1) / (canvas.clientHeight || 1); return base0(a) / whole(a); };
  const camera = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, a = w / h, f = .62; const span = base0(a) * (1.16 - .16 * V.tilt) / V.z, dist = span / (2 * Math.tan(f / 2)) * 1.28;
    const p = (1.5 - .72 * V.tilt), tx = V.x, tz = V.y, e = [tx, Math.sin(p) * dist, tz + Math.cos(p) * dist]; mat = M.mul(M.persp(f, a, dist * .05, dist * 5), M.look(e, [tx, 0, tz], [0, Math.sin(p) > .999 ? 0 : 1, Math.sin(p) > .999 ? -1 : 0]));
    return { w, h };
  };
  const project = (x, y, up = 0) => { const Y = Math.max(0, hgt(x, y)) * LIFT * V.tilt + up, m = mat, c = [0, 1, 3].map(r => m[r] * x + m[4 + r] * Y + m[8 + r] * y + m[12 + r]); return { x: (c[0] / c[2] * .5 + .5) * canvas.clientWidth, y: (.5 - c[1] / c[2] * .5) * canvas.clientHeight, w: c[2] }; };
  const unproject = (sx, sy) => { let x = V.x, y = V.y; for (let i = 0; i < 24; i++) { const p = project(x, y), a = project(x + 2, y), b = project(x, y + 2), ex = sx - p.x, ey = sy - p.y; if (Math.hypot(ex, ey) < .4) break; const j = [(a.x - p.x) / 2, (b.x - p.x) / 2, (a.y - p.y) / 2, (b.y - p.y) / 2], d = j[0] * j[3] - j[1] * j[2] || 1e-6; x += Math.max(-160, Math.min(160, (ex * j[3] - ey * j[1]) / d)); y += Math.max(-160, Math.min(160, (ey * j[0] - ex * j[2]) / d)); } return [x, y]; };
  const draw = t => {
    const { w, h } = camera(), r = Math.min(devicePixelRatio || 1, w < 700 ? 1.6 : 1.4), W = Math.round(w * r), H = Math.round(h * r); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(P.p); [[R, "R"], [C || R, "C"], [S, "S"]].forEach(([x, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(P.u[n], i); });
    gl.uniformMatrix4fv(P.u.V, false, mat); gl.uniform1f(P.u.lift, LIFT * V.tilt); gl.uniform1f(P.u.t, t); gl.uniform1f(P.u.ch, C ? V.chart : 0); gl.uniform1f(P.u.sel, V.sel); gl.uniform1f(P.u.day, V.day); gl.uniform1f(P.u.hz, 1); gl.uniform3fv(P.u.bg, bg);
    let l = gl.getAttribLocation(P.p, "q"); gl.bindBuffer(gl.ARRAY_BUFFER, VB); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, IB); gl.drawElements(gl.TRIANGLES, GX * GY * 6, gl.UNSIGNED_SHORT, 0);
    if (V.chart < .6) { gl.useProgram(F.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); l = gl.getAttribLocation(F.p, "q"); gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.uniformMatrix4fv(F.u.V, false, mat); gl.uniform1f(F.u.t, t); for (let i = 0; i < 4; i++) { gl.uniform1f(F.u.y, (16 + i * 13) * V.tilt + 2); gl.uniform1f(F.u.a, (.42 - i * .06) * (1 - V.chart)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.depthMask(true); }
    hooks.frame && hooks.frame(project, V);
  };
  const step = (t, dt) => {
    if (!canvas.isConnected) { stop(); return; } if (!seen) return; let moving = false;
    for (const q in V) { const d = T[q] - V[q]; if (Math.abs(d) > 1e-4) { moving = true; V[q] += still() ? d : d * Math.min(1, dt * (q === "x" || q === "y" || q === "z" ? 6 : 3.4)); if (Math.abs(T[q] - V[q]) < 1e-3) V[q] = T[q]; } }
    if (V.sel < .01 && !T.sel && selected !== -1) { selected = -1; }
    if (still() && !moving && dirty <= 0) return; dirty--; draw(still() ? 12 : t);
  };
  new IntersectionObserver(e => { seen = e[0].isIntersecting; dirty = 3; }).observe(canvas); new ResizeObserver(() => { dirty = 3; }).observe(canvas);
  camera(); stop = run(step);
  if (Math.min(innerWidth, 9e9) > 760 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) image(base + "relief-4k.webp").then(i => { if (canvas.isConnected) { const o = R; R = texture(gl, i, { aniso: 1 }); gl.deleteTexture(o); dirty = 3; } }).catch(() => {});
  const clampT = () => { T.z = Math.max(zmin(), Math.min(4.2, T.z)); const a = (canvas.clientWidth || 1) / (canvas.clientHeight || 1), mx = Math.min(560, base0(a) * a * .55) / T.z, my = 330 / T.z; T.x = Math.max(mx * .55, Math.min(AW - mx * .55, T.x)); T.y = Math.max(my * .7, Math.min(AH - my * .35, T.y)); };
  return {
    to(o, now) { Object.assign(T, o); clampT(); if (now) Object.assign(V, T); dirty = 4; }, pan(dx, dy) { const [a, b] = unproject(canvas.clientWidth / 2, canvas.clientHeight / 2), [c, d] = unproject(canvas.clientWidth / 2 - dx, canvas.clientHeight / 2 - dy); T.x += c - a; T.y += d - b; V.x = T.x; V.y = T.y; clampT(); V.x = T.x; V.y = T.y; dirty = 4; },
    select(id) { if (id >= 0) { setMask(id); selected = id; T.sel = 1; } else T.sel = 0; dirty = 30; },
    async chart(on) { if (on && !C) C = texture(gl, await image(base + "chart-2k.webp"), { aniso: 1 }); T.chart = on ? 1 : 0; T.tilt = on ? 0 : 1; dirty = 30; }, day(v) { T.day = v; dirty = 30; },
    get min() { return zmin(); }, pick(sx, sy) { const [x, y] = unproject(sx, sy); return region(x, y); }, get view() { return T; }
  };
}
window.VGL = { haze, parallax, atlas, image, run, still };
})();
