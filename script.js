/* =========================================================
   HealthScale — scroll-driven scenes and interactions
   ========================================================= */
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const seg = (p, a, b) => smooth(clamp((p - a) / (b - a), 0, 1));

  const BASES = "ATGC";
  const COMP = { A: "T", T: "A", G: "C", C: "G" };
  const RGB = { A: [52, 211, 153], T: [251, 113, 133], G: [251, 191, 36], C: [96, 165, 250], U: [251, 146, 60] };

  // deterministic random so the scenes look the same on every visit
  let seed = 20261211;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());

  /* ---------- genetic code ---------- */
  const ORDER = "UCAG";
  const AA = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
  const THREE = { A: "Ala", R: "Arg", N: "Asn", D: "Asp", C: "Cys", E: "Glu", Q: "Gln", G: "Gly", H: "His", I: "Ile", L: "Leu", K: "Lys", M: "Met", F: "Phe", P: "Pro", S: "Ser", T: "Thr", W: "Trp", Y: "Tyr", V: "Val", "*": "Stop" };
  const tr = (c) => AA[ORDER.indexOf(c[0]) * 16 + ORDER.indexOf(c[1]) * 4 + ORDER.indexOf(c[2])];
  const toRNA = (s) => s.replace(/T/g, "U");
  const comp = (s) => s.split("").map((b) => COMP[b]).join("");

  /* ---------- canvas sizing ---------- */
  class Surface {
    constructor(canvas) {
      this.c = canvas; this.x = canvas.getContext("2d"); this.w = 1; this.h = 1;
      const ro = new ResizeObserver(() => this.fit());
      ro.observe(canvas);
      this.fit();
    }
    fit() {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      const r = this.c.getBoundingClientRect();
      this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
      this.c.width = Math.round(this.w * d); this.c.height = Math.round(this.h * d);
      this.x.setTransform(d, 0, 0, d, 0, 0);
    }
  }
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  const progress = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (el.offsetHeight - innerHeight), 0, 1); };

  /* =========================================================
     Point clouds: cell, chromosome, double helix
     ========================================================= */
  function buildClouds(N) {
    const cell = new Float32Array(N * 3), chrom = new Float32Array(N * 3), helix = new Float32Array(N * 3), scatter = new Float32Array(N * 3), jit = new Float32Array(N);
    const put = (arr, i, x, y, z) => { arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z; };
    const sph = (r) => { const t = rand() * Math.PI * 2, p = Math.acos(2 * rand() - 1); return [r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)]; };
    for (let i = 0; i < N; i++) {
      jit[i] = rand();
      // cell: membrane, cytoplasm specks, nuclear envelope, chromatin
      const f = i / N;
      let p;
      if (f < 0.55) p = sph(1 + gauss() * 0.012);
      else if (f < 0.63) p = sph(0.45 + rand() * 0.5);
      else if (f < 0.8) p = sph(0.34 + gauss() * 0.006);
      else p = sph(0.32 * Math.cbrt(rand()));
      put(cell, i, p[0], p[1] * 0.92, p[2]);

      // chromosome: an X of four rounded arms
      const arm = i % 4, t = Math.pow(rand(), 0.8);
      const sx = arm % 2 ? 1 : -1, sy = arm < 2 ? 1 : -1;
      const cx = sx * (0.36 * t + 0.07 * Math.sin(t * Math.PI)), cy = sy * 1.0 * t;
      const rr = 0.16 * (1 - 0.18 * t) * Math.sqrt(rand()), a = rand() * Math.PI * 2;
      put(chrom, i, cx + Math.cos(a) * rr, cy + (rand() - 0.5) * 0.03, Math.sin(a) * rr);

      // double helix (vertical): strands + rungs
      const yy = (rand() * 2 - 1) * 1.35;
      if (i % 10 < 7) {
        const ang = yy * 5.2 + (i % 2) * Math.PI;
        put(helix, i, 0.36 * Math.cos(ang) + gauss() * 0.01, yy, 0.36 * Math.sin(ang) + gauss() * 0.01);
      } else {
        const yq = Math.round(yy / 0.085) * 0.085, ang = yq * 5.2, u = rand() * 2 - 1;
        put(helix, i, 0.36 * Math.cos(ang) * u, yq, 0.36 * Math.sin(ang) * u);
      }

      // loose chromatin filling the nucleus, before it condenses
      put(scatter, i, (rand() * 2 - 1) * 2.4, (rand() * 2 - 1) * 1.6, (rand() * 2 - 1) * 1.6);
    }
    return { shapes: [cell, chrom, helix, scatter], jit };
  }

  function drawCloud(s, cloud, st) {
    const { x: ctx, w, h } = s;
    const { a, b, m, D, rot, alpha, cx, ink } = st;
    const A = cloud.shapes[a], B = cloud.shapes[b], J = cloud.jit;
    const F = Math.min(w, h) * 1.05;
    const cy = h / 2, ox = cx * w;
    const cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(0.22), stt = Math.sin(0.22);
    if (!st.keep) ctx.clearRect(0, 0, w, h);
    if (st.glow) {
      const gr = Math.min(w, h) * (1.2 / D);
      const g = ctx.createRadialGradient(ox, cy, 0, ox, cy, gr);
      g.addColorStop(0, `rgba(255,255,255,${0.16 * st.glow})`); g.addColorStop(0.5, `rgba(255,255,255,${0.05 * st.glow})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = ink;
    const N = J.length;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      const mi = m <= 0 ? 0 : m >= 1 ? 1 : smooth(clamp(m * 1.5 - J[i] * 0.5, 0, 1));
      const x = A[k] + (B[k] - A[k]) * mi, y = A[k + 1] + (B[k + 1] - A[k + 1]) * mi, z = A[k + 2] + (B[k + 2] - A[k + 2]) * mi;
      const x2 = x * cr + z * sr, z1 = -x * sr + z * cr;
      const y2 = y * ct - z1 * stt, z2 = y * stt + z1 * ct;
      const zc = z2 + D;
      if (zc < 0.04) continue;
      const sc = F / zc;
      const px = ox + x2 * sc, py = cy + y2 * sc;
      if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
      const size = clamp(3.2 / zc, 1.1, 8);
      let al = alpha * clamp(1.5 - zc / (D + 1.1), 0.3, 1);
      if (zc < 0.35) al *= zc / 0.35;
      ctx.globalAlpha = al;
      ctx.fillRect(px - size / 2, py - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  /* =========================================================
     Sound (generated with Web Audio)
     ========================================================= */
  const Sound = {
    ctx: null, out: null, on: false,
    init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = 0;
      const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700;
      this.out.connect(this.ctx.destination);
      this.lp = lp; this.v = {}; this.cut = -1;
      const voice = (name, base) => { const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.out); this.v[name] = { g, base, cur: -1 }; return g; };
      lp.connect(voice("dive", 1));
      // the reader: a glass chord, slowly breathing
      const glass = voice("glass", 1), trem = this.ctx.createGain(); trem.gain.value = 0.7; trem.connect(glass);
      const tl = this.ctx.createOscillator(), tg = this.ctx.createGain(); tl.frequency.value = 0.15; tg.gain.value = 0.3; tl.connect(tg).connect(trem.gain); tl.start();
      [523.25, 659.25, 783.99].forEach((f) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = f; g.gain.value = 0.016; o.connect(g).connect(trem); o.start(); });
      // the colours: a high shimmer
      const shim = voice("shimmer", 1);
      [[1567.98, 0], [1760, 4], [2093, -3]].forEach(([f, d], i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), l = this.ctx.createOscillator(), lg = this.ctx.createGain();
        o.frequency.value = f; o.detune.value = d; g.gain.value = 0.004;
        l.frequency.value = 0.21 + i * 0.13; lg.gain.value = 0.004; l.connect(lg).connect(g.gain);
        o.connect(g).connect(shim); o.start(); l.start();
      });
      // promises and contact: a calm open fifth
      const fifth = voice("fifth", 1), flp = this.ctx.createBiquadFilter(); flp.type = "lowpass"; flp.frequency.value = 900; flp.connect(fifth);
      [220, 329.63, 440].forEach((f, i) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "triangle"; o.frequency.value = f; g.gain.value = [0.03, 0.022, 0.008][i]; o.connect(g).connect(flp); o.start(); });
      [[55, 0.09], [82.4, 0.05], [110, 0.04], [164.8, 0.015]].forEach(([f, g], i) => {
        const o = this.ctx.createOscillator(); o.type = i % 2 ? "triangle" : "sine"; o.frequency.value = f;
        const gn = this.ctx.createGain(); gn.gain.value = g;
        const l = this.ctx.createOscillator(); l.frequency.value = 0.04 + i * 0.03;
        const lg = this.ctx.createGain(); lg.gain.value = 2;
        l.connect(lg).connect(o.detune); o.connect(gn).connect(lp); o.start(); l.start();
      });
      const sw = this.ctx.createOscillator(); sw.frequency.value = 0.05;
      const sg = this.ctx.createGain(); sg.gain.value = 260; sw.connect(sg).connect(lp.frequency); sw.start();
      return true;
    },
    set(on) {
      if (on && !this.ctx && !this.init()) return;
      if (!this.ctx) return;
      this.on = on;
      if (on) this.ctx.resume().catch(() => {});
      const t = this.ctx.currentTime;
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(on ? 0.55 : 0, t, 0.5);
      $$("[data-sound]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
      $(".sound-pill__state").textContent = on ? "on" : "off";
      $(".sound-pill__hint").textContent = on ? "tap to turn off" : "tap to turn on";
    },
    mix(levels, cutoff) {
      if (!this.ctx || !this.v) return;
      const now = this.ctx.currentTime;
      for (const k in levels) {
        const v = this.v[k], target = levels[k] * v.base;
        if (Math.abs(target - v.cur) > 0.02) { v.g.gain.setTargetAtTime(target, now, 0.6); v.cur = target; }
      }
      if (Math.abs(cutoff - this.cut) > 30) { this.lp.frequency.setTargetAtTime(cutoff, now, 0.3); this.cut = cutoff; }
    },
    tick(f = 520) {
      if (!this.on) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.32);
    },
  };
  $$("[data-sound]").forEach((b) => b.addEventListener("click", () => Sound.set(!Sound.on)));

  /* =========================================================
     Scene 1 — journey into the cell
     Two layers: a WebGL cell under a phase-contrast microscope,
     and a particle layer for the falling strand and the molecules.
     ========================================================= */
  const journey = $("#top"), hero = $("#hero");
  const lin = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const narrow = () => innerWidth < 900 && innerHeight > innerWidth * 0.9;
  const jS = new Surface($("#journey-pts"));
  const jCloud = buildClouds(window.innerWidth < 700 ? 1900 : 3000);
  const hud = $("#hud"), hudField = $("#hud-field"), hudZoom = $("#hud-zoom"), hudScene = $("#hud-scene");
  const jm = { x: -1e4, y: -1e4 };
  addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") { jm.x = e.clientX; jm.y = e.clientY; } }, { passive: true });

  // field of view, log-interpolated so the dive has a constant apparent speed
  const FOV = [[0, 30e-6], [0.52, 2.2e-6], [0.64, 1.6e-6], [0.84, 24e-9], [1, 3.4e-9]];
  const fovAt = (p) => {
    for (let i = 1; i < FOV.length; i++) if (p <= FOV[i][0]) {
      const [p0, v0] = FOV[i - 1], [p1, v1] = FOV[i], k = (p - p0) / (p1 - p0);
      return Math.exp(lerp(Math.log(v0), Math.log(v1), k));
    }
    return FOV[FOV.length - 1][1];
  };
  const sceneName = (p) => (p < 0.2 ? "cell" : p < 0.47 ? "nucleus" : p < 0.7 ? "chromosome" : "double helix");
  const NUC = [0.045, 0.02]; // nucleus centre inside the cell, in cell units

  /* ---------- WebGL cell ---------- */
  const FRAG = `
precision highp float;
uniform vec2 uRes, uShift, uFocus, uMouse;
uniform float uTime, uZoom, uFade;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),u.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.55; for(int i=0;i<5;i++){ v+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(3.1,1.7); a*=.48; } return v; }
vec2 turn(vec2 p,float a){ float c=cos(a), s=sin(a); return vec2(c*p.x-s*p.y, s*p.x+c*p.y); }
float specks(vec2 p, float n, float keep){
  vec2 g=p*n, id=floor(g), f=fract(g)-.5; float h=h21(id); if(h<keep) return 0.;
  vec2 o=vec2(h21(id+5.3), h21(id+9.1))-.5; return smoothstep(.16,.0,length(f-o*.6))*(h-keep)/(1.-keep); }
float fibre(vec2 p){ float f=1.-abs(fbm(p)*2.-1.); return f*f*f*f*f; }
void main(){
  vec2 sc=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec2 m=(uMouse-.5*uRes)/uRes.y;
  float t=uTime;
  vec2 q=(sc-uShift)/uZoom+uFocus;
  // background: drifting vesicles and debris, two depths
  vec3 col=vec3(specks(sc+vec2(t*.006,t*.002),24.,.982)*.55 + specks(sc*1.3+vec2(-t*.003,0.)+7.,58.,.99)*.3);
  col+=vec3(.025)*fbm(sc*3.+t*.02);
  // membrane, wobbling slowly
  float r=length(q), a=atan(q.y,q.x);
  float R=.34*(1.+.05*(fbm(vec2(a*1.6+3.,t*.12))-.5)+.01*sin(a*6.+t*.5));
  float d=r-R;
  float px=1./(uRes.y*uZoom);
  float rim=exp(-pow(d/max(.0065,px*1.5),2.));
  float halo=smoothstep(-.004,.004,d)*exp(-max(d,0.)/.06)*.32;
  float inside=smoothstep(.003,-.003,d);
  // cytoplasm: streaming texture, granules
  vec2 cq=turn(q, t*.04+.22/(r+.2));
  float cy=fbm(cq*8.+t*.03);
  vec3 cell=vec3(.05+.22*cy*cy)+specks(cq,64.,.9)*.6+specks(cq+2.,150.,.95)*.35;
  cell*=.75+.25*smoothstep(-.06,0.,d);
  // nucleus with envelope, pores and chromatin
  vec2 nq=q-vec2(NUCX,NUCY);
  float nr=length(nq), na=atan(nq.y,nq.x);
  float NR=.15*(1.+.04*(fbm(vec2(na*1.4+9.,t*.09))-.5));
  float nd=nr-NR;
  float nin=smoothstep(.002,-.002,nd);
  float pores=smoothstep(.7,1.,sin(na*56.)*.5+.5);
  float env=exp(-pow(nd/max(.0035,px*1.4),2.))*(1.-.55*pores);
  vec2 kq=turn(nq,t*.015);
  float chrom=fbm(kq*20.+t*.02);
  float fine=smoothstep(2.5,8.,uZoom);
  float fb=fibre(kq*13.+4.)*(1.-fine*.4)+fibre(kq*70.+t*.03)*fine;
  vec3 nuc=vec3(.05)+vec3(.4)*fb*(.3+chrom)*(1.-.35*fine)+specks(kq,120.,.93)*.22*fine;
  nuc+=smoothstep(.034,.022,length(nq-vec2(-.035,.03)))*(.12+.16*fbm(nq*80.));
  cell=mix(cell,nuc,nin)+env*.85;
  col=mix(col+halo,cell,inside)+rim;
  // the microscope light follows the cursor
  col*=1.+.35*exp(-dot(sc-m,sc-m)*7.);
  col*=1.-.5*dot(sc,sc);
  col+=(h21(gl_FragCoord.xy+fract(t)*91.)-.5)*.035;
  gl_FragColor=vec4(clamp(col,0.,1.)*uFade,1.);
}`.replace("NUCX", NUC[0].toFixed(3)).replace("NUCY", NUC[1].toFixed(3));
  const glC = $("#journey-gl");
  let gl = null, U = {}, glScale = 0.62, ft = 16;
  try {
    gl = glC.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    if (gl) {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.bindAttribLocation(prog, 0, "p");
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      ["uRes", "uShift", "uFocus", "uMouse", "uTime", "uZoom", "uFade"].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
    }
  } catch (err) { console.warn("HealthScale: WebGL cell unavailable, using the 2D fallback.", err); gl = null; }
  const sizeGL = () => {
    if (!gl) return;
    const d = Math.min(window.devicePixelRatio || 1, 2) * glScale;
    glC.width = Math.max(1, Math.round(glC.clientWidth * d)); glC.height = Math.max(1, Math.round(glC.clientHeight * d));
    gl.viewport(0, 0, glC.width, glC.height);
  };
  if (gl) new ResizeObserver(sizeGL).observe(glC); else glC.style.display = "none";
  sizeGL();

  /* ---------- the falling strand: a short DNA fragment ---------- */
  const SN = window.innerWidth < 700 ? 760 : 1300;
  const SS = new Float32Array(SN), SP = new Float32Array(SN), SU = new Float32Array(SN), SD = new Float32Array(SN);
  for (let i = 0; i < SN; i++) {
    const s = rand() - 0.5;
    SD[i] = rand();
    if (i % 9 < 7) { SS[i] = s; SP[i] = s * Math.PI * 2 * 2.6 + (i % 2) * Math.PI; SU[i] = 1 + gauss() * 0.06; }
    else { const sq = Math.round(s * 30) / 30; SS[i] = sq; SP[i] = sq * Math.PI * 2 * 2.6; SU[i] = rand() * 1.8 - 0.9; }
  }
  const BX = [...Array(6)].map(() => new Float32Array(SN * 2)), BN = new Int32Array(6);
  function drawStrand(ctx, W, H, tl, time, cx, cy) {
    if (tl >= 1) return;
    const mob = narrow();
    const len = Math.min(H * (mob ? 0.3 : 0.5), 500), rad = len * 0.09;
    const sx = W * (mob ? 0.66 : 0.47) - cx, sy = H * (mob ? 0.14 : 0.27) - cy;
    const R0 = Math.hypot(sx, sy), a0 = Math.atan2(sy, sx), e = ease(tl);
    const ang = a0 - e * Math.PI * 1.7, R = R0 * Math.pow(1 - tl, 1.25);
    const bx = cx + R * Math.cos(ang), by = cy + R * Math.sin(ang) + (RM ? 0 : Math.sin(time * 1.1) * 7 * (1 - tl));
    const th = Math.atan2(cy - by, cx - bx), c = Math.cos(th), s = Math.sin(th);
    const sc = 1 - 0.82 * Math.pow(tl, 0.85), tid = seg(tl, 0.25, 0.8), spin = time * 1.3 + tl * 7;
    BN.fill(0);
    for (let i = 0; i < SN; i++) {
      const ph = SP[i] + spin, depth = Math.sin(ph) * 0.5 + 0.5;
      const ax = SS[i] * len * sc * (1 + tid * 1.5), ac = Math.cos(ph) * SU[i] * rad * sc * (1 - tid * 0.5);
      let x = bx + ax * c - ac * s, y = by + ax * s + ac * c;
      // past the tidal limit each point peels off, orbits and falls in
      const det = ease(clamp((tl - (0.4 + SD[i] * 0.35)) / 0.25, 0, 1));
      if (det > 0) {
        const rx = x - cx, ry = y - cy, rr = Math.hypot(rx, ry), aa = Math.atan2(ry, rx) - det * (2 + SD[i] * 2.4), r2 = rr * (1 - 0.92 * det);
        x = lerp(x, cx + r2 * Math.cos(aa), det); y = lerp(y, cy + r2 * Math.sin(aa), det);
        if (det > 0.88 && SD[i] > 0.5) continue;
      }
      if (tl < 0.35) {
        const dx = x - jm.x, dy = y - jm.y, dd = dx * dx + dy * dy;
        if (dd < 10000) { const f = (1 - dd / 10000) * 28 * (1 - tl / 0.35), l = Math.sqrt(dd) || 1; x += (dx / l) * f; y += (dy / l) * f; }
      }
      const b = Math.min(5, ((Math.abs(SU[i]) < 0.95 ? 0.55 : 1) * depth * 6) | 0);
      BX[b][BN[b] * 2] = x; BX[b][BN[b] * 2 + 1] = y; BN[b]++;
    }
    const z = mob ? 1.15 : 1;
    for (let b = 0; b < 6; b++) {
      const g = 105 + b * 30, sz = (1.1 + b * 0.28) * z;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      const L = BX[b];
      for (let k = 0; k < BN[b]; k++) ctx.fillRect(L[k * 2] - sz / 2, L[k * 2 + 1] - sz / 2, sz, sz);
    }
  }

  function drawCellFallback(ctx, W, H, ux, uy, Z, fade) {
    if (fade <= 0.01) return;
    const x = W / 2 + ux * H, y = H / 2 - uy * H, r = 0.34 * Z * H;
    const g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.25);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.3, `rgba(255,255,255,${0.9 * fade})`); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill();
  }

  // molecules after the dive: scattered chromatin → X chromosome → double helix
  function cloudState(p) {
    if (p < 0.64) return { a: 3, b: 1, m: seg(p, 0.5, 0.64), D: 2.7 };
    if (p < 0.7) return { a: 1, b: 2, m: 0, D: lerp(2.7, 2.4, (p - 0.64) / 0.06) };
    if (p < 0.84) return { a: 1, b: 2, m: seg(p, 0.7, 0.84), D: 2.4 };
    return { a: 1, b: 2, m: 1, D: lerp(2.4, 0.5, seg(p, 0.84, 1)) };
  }

  function showWindows(root, p) {
    $$("[data-win]", root).forEach((el) => {
      const [a, b, c, d] = el.dataset.win.split(",").map(Number);
      const o = seg(p, a, b) * (1 - seg(p, c, d));
      el.style.opacity = o.toFixed(3);
      el.style.filter = o < 0.99 ? `blur(${((1 - o) * 12).toFixed(1)}px)` : "none";
      el.style.visibility = o <= 0.002 ? "hidden" : "visible";
    });
  }
  function showRanges(root, p) {
    $$("[data-show]", root).forEach((el) => {
      const [a, b] = el.dataset.show.split(",").map(Number);
      const fi = a <= 0 ? 1 : clamp((p - a) / 0.035, 0, 1), fo = b >= 1 ? 1 : clamp((b - p) / 0.035, 0, 1);
      const o = Math.min(fi, fo);
      el.style.opacity = o.toFixed(3);
      el.style.filter = o < 1 ? `blur(${((1 - o) * 10).toFixed(1)}px)` : "none";
      el.style.visibility = o <= 0.001 ? "hidden" : "visible";
    });
  }

  let glCleared = false;
  function renderJourney(t, dt) {
    const p = progress(journey), mob = narrow();
    const { x: ctx, w: W, h: H } = jS;
    const fov = fovAt(p), Z = (mob ? 0.55 : 1) * (30e-6 / Math.max(fov, 2.2e-6));
    // the cell starts beside the headline and drifts to the centre as we dive
    const kc = ease(lin(p, 0, 0.35)), kf = ease(lin(p, 0.05, 0.45));
    const sh = mob ? [0, lerp(0.16, 0, kc)] : [lerp(0.3, 0, kc), lerp(0.06, 0, kc)];
    const fo = [NUC[0] * kf, NUC[1] * kf];
    const fade = (1 - 0.8 * seg(p, 0.46, 0.6)) * (1 - seg(p, 0.64, 0.76));
    if (gl) {
      if (fade > 0.002) {
        const t0 = performance.now();
        const k = glC.width / Math.max(1, glC.clientWidth);
        gl.uniform2f(U.uRes, glC.width, glC.height);
        gl.uniform2f(U.uShift, sh[0], sh[1]);
        gl.uniform2f(U.uFocus, fo[0], fo[1]);
        gl.uniform2f(U.uMouse, jm.x * k, glC.height - jm.y * k);
        gl.uniform1f(U.uTime, t + 3);
        gl.uniform1f(U.uZoom, Z);
        gl.uniform1f(U.uFade, fade);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        glCleared = false;
        // keep the frame rate: drop the shader's resolution on slow machines
        ft = lerp(ft, dt * 1000, 0.05);
        if (ft > 30 && glScale > 0.3 && performance.now() - t0 < 100) { glScale -= 0.06; sizeGL(); ft = 16; }
      } else if (!glCleared) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); glCleared = true; }
    }
    // nucleus position on screen: where the strand falls
    const nx = W / 2 + (sh[0] + (NUC[0] - fo[0]) * Z) * H, ny = H / 2 - (sh[1] + (NUC[1] - fo[1]) * Z) * H;
    ctx.clearRect(0, 0, W, H);
    if (!gl) drawCellFallback(ctx, W, H, sh[0] - fo[0] * Z, sh[1] - fo[1] * Z, Z, fade);
    const ca = seg(p, 0.46, 0.56) * (1 - seg(p, 0.96, 1));
    if (ca > 0.002) {
      const st = cloudState(p);
      drawCloud(jS, jCloud, {
        ...st, keep: true, ink: "#fff", alpha: ca, cx: 0.5, glow: ca * (1 - seg(p, 0.85, 1)),
        rot: lerp(0.4 * Math.sin(t * 0.3 + p * 4), t * 0.3 + p * 2, seg(p, 0.64, 0.8)),
      });
    }
    drawStrand(ctx, W, H, lin(p, 0.03, 0.46), t, nx, ny);
    // headline steps back into a blur as soon as the dive starts
    const oh = 1 - seg(p, 0.02, 0.12);
    hero.style.opacity = oh.toFixed(3);
    hero.style.visibility = oh < 0.01 ? "hidden" : "visible";
    hero.style.filter = oh < 0.99 ? `blur(${((1 - oh) * 10).toFixed(1)}px)` : "none";
    showWindows(journey, p);
    hudField.textContent = fov >= 1e-6 ? (fov * 1e6).toFixed(1) + " µm" : (fov * 1e9).toFixed(1) + " nm";
    const z = 30e-6 / fov;
    hudZoom.textContent = "×" + (z < 100 ? z.toFixed(1) : Math.round(z).toLocaleString("en-US"));
    hudScene.textContent = sceneName(p);
  }

  /* =========================================================
     Approach — words light up with scroll
     ========================================================= */
  const words = $("#words");
  words.innerHTML = words.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(" ");
  const wordEls = $$("span", words);
  function renderWords() {
    const r = words.getBoundingClientRect();
    const p = clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35), 0, 1);
    const n = Math.round(p * wordEls.length);
    wordEls.forEach((w, i) => w.classList.toggle("lit", i < n));
  }

  /* =========================================================
     Scene 3 — the cell reads its DNA
     ========================================================= */
  const STAGE = "ATGGCCATTGTAATGGGCCGCTGA";
  const nt = (b, c = "") => `<span class="nt ${c}">${b}</span>`;
  $("#row-coding").innerHTML = STAGE.split("").map((b) => nt(b)).join("");
  $("#row-template").innerHTML = comp(STAGE).split("").map((b) => nt(b)).join("");
  $("#row-rna").innerHTML = toRNA(STAGE).split("").map((b, i) => nt(b, (b === "U" ? "u " : "") + (Math.floor(i / 3) % 2 ? "odd" : ""))).join("");
  let aaHTML = "";
  for (let i = 0; i < STAGE.length; i += 3) { const a = tr(toRNA(STAGE.slice(i, i + 3))); aaHTML += `<span class="aa ${a === "*" ? "stop" : ""}">${THREE[a]}</span>`; }
  $("#row-protein").innerHTML = aaHTML;

  const reader = $("#reader"), readerPin = $("#reader-pin"), stage = $("#stage"), caps = $$("#caps li"), stageStep = $("#stage-step");
  let readerStep = -1;
  function renderReader() {
    const p = progress(reader);
    const step = Math.min(4, Math.floor(p * 5));
    if (step === readerStep) return;
    readerStep = step;
    stage.dataset.step = String(step);
    stageStep.textContent = `${step + 1} / 5`;
    caps.forEach((c, i) => c.classList.toggle("on", i === step));
    Sound.tick(330 + step * 90);
  }
  readerPin.addEventListener("pointermove", (e) => {
    const r = readerPin.getBoundingClientRect();
    readerPin.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
    readerPin.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
  });

  /* =========================================================
     Scene 4 — services: one helix drawn three ways —
     pencil sketch, lit voxels, letters
     ========================================================= */
  const services = $("#services"), steps = $$("#steps li"), svcCap = $("#svc-cap");
  const svcS = new Surface($("#svc-canvas"));
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  // the helix laid out on a voxel grid
  const VX = [], vSeen = new Set();
  const VH = 13, VRAD = 3.4, TW = 0.4;
  const addV = (x, y, z, b) => { const k = x + "," + y + "," + z; if (vSeen.has(k)) return; vSeen.add(k); VX.push({ x, y, z, b, d: rand() }); };
  for (let y = -VH; y <= VH; y++) {
    const a = y * TW, b = BASES[(rand() * 4) | 0];
    const x1 = Math.round(VRAD * Math.cos(a)), z1 = Math.round(VRAD * Math.sin(a));
    addV(x1, y, z1, b); addV(-x1, y, -z1, COMP[b]);
    if (y % 2 === 0) for (let u = 1; u < 6; u++) { const k = u / 6; addV(Math.round(lerp(x1, -x1, k)), y, Math.round(lerp(z1, -z1, k)), u < 3 ? b : COMP[b]); }
  }
  const CAPS = ["sketch · 2 strands, " + (VH * 2 + 1) + " base pairs", "voxels · " + VX.length + " blocks", "code · " + VX.length + " letters"];
  const LIGHT = (() => { const l = [-0.55, 0.65, -0.52], m = Math.hypot(...l); return l.map((v) => v / m); })();
  let svF = 0, svHover = -1, svCur = -1;
  steps.forEach((li, i) => {
    li.addEventListener("pointerenter", () => { if (fine) svHover = i; });
    li.addEventListener("pointerleave", () => { svHover = -1; });
  });

  function renderServices(t) {
    const p = progress(services);
    // hold on each state, ease between them
    const raw = clamp(p * 1.08, 0, 1) * 2, base = Math.min(1, Math.floor(raw)), fs = base + ease(lin(raw - base, 0.5, 1));
    const target = svHover >= 0 ? svHover : fs;
    svF = RM || Math.abs(svF - target) < 0.002 ? target : lerp(svF, target, svHover >= 0 ? 0.08 : 0.15);
    const cur = Math.round(svF);
    if (cur !== svCur) {
      svCur = cur;
      steps.forEach((s, i) => s.classList.toggle("is-on", i === cur));
      svcCap.textContent = CAPS[cur];
      Sound.tick(600 + cur * 120);
    }
    const { x: ctx, w, h } = svcS;
    ctx.clearRect(0, 0, w, h);
    const flat = w > h * 1.25; // a wide, short band (phones): lay the helix on its side
    const span = VH * 2 + 2, girth = VRAD * 2 + 3;
    const u = flat ? Math.min(w * 0.94 / span, h * 0.9 / girth) : Math.min(h * 0.9 / span, w * 0.8 / girth);
    const cx = w / 2, cy = h / 2;
    const ry = t * 0.22 + svF * 0.9, rx = -0.32;
    const cyr = Math.cos(ry), syr = Math.sin(ry), cxr = Math.cos(rx), sxr = Math.sin(rx);
    const rot = (x, y, z) => { const X = x * cyr + z * syr, Z0 = -x * syr + z * cyr; return [X, y * cxr - Z0 * sxr, y * sxr + Z0 * cxr]; };
    const cam = span * 2.2;
    const proj = (X, Y, Z) => { const s = cam / (cam + Z); return flat ? [cx + Y * u * s, cy + X * u * s, s] : [cx + X * u * s, cy - Y * u * s, s]; };

    // 1. pencil sketch, re-drawn with a slow boil
    const sk = 1 - seg(svF, 0, 0.8);
    if (sk > 0.01) {
      const boil = Math.floor(t * 7), jit = (i, k) => (Math.sin(i * 12.9898 + k * 78.233 + boil * 37.719) * 43758.5453 % 1) * 1.4;
      ctx.strokeStyle = "#111"; ctx.lineWidth = 1;
      for (let pass = 0; pass < 2; pass++) {
        for (let sd = 0; sd < 2; sd++) {
          let prev = null;
          for (let y = -VH; y <= VH + 0.01; y += 0.25) {
            const a = y * TW + sd * Math.PI, P = rot(VRAD * Math.cos(a), y, VRAD * Math.sin(a)), q = proj(...P);
            const pt = [q[0] + jit(y * 4 + sd, pass), q[1] + jit(y * 4 + sd + 9, pass)];
            if (prev) {
              ctx.globalAlpha = sk * (pass ? 0.28 : 0.7) * (0.35 + 0.65 * clamp(0.5 - P[2] / (VRAD * 2), 0, 1));
              ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]); ctx.stroke();
            }
            prev = pt;
          }
        }
        for (let y = -VH; y <= VH; y += 2) {
          const a = y * TW, A = proj(...rot(VRAD * Math.cos(a), y, VRAD * Math.sin(a))), B = proj(...rot(-VRAD * Math.cos(a), y, -VRAD * Math.sin(a)));
          ctx.globalAlpha = sk * (pass ? 0.22 : 0.5);
          ctx.beginPath(); ctx.moveTo(A[0] + jit(y, pass + 3), A[1] + jit(y, pass + 5)); ctx.lineTo(B[0] + jit(y, pass + 7), B[1] + jit(y, pass + 11)); ctx.stroke();
          if (!pass) { ctx.beginPath(); ctx.arc(A[0], A[1], 2.2, 0, 6.283); ctx.arc(B[0] + 2.2, B[1], 2.2, 0, 6.283); ctx.stroke(); }
        }
      }
    }

    // 2 + 3. lit voxels and letters, sorted back to front
    if (svF > 0.02) {
      const ex = rot(1, 0, 0), ey = rot(0, 1, 0), ez = rot(0, 0, 1);
      const faces = [ex, ex.map((v) => -v), ey, ey.map((v) => -v), ez, ez.map((v) => -v)];
      const shade = faces.map((n) => { const l = 0.3 + 0.7 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]); const g = Math.round(80 + 170 * l); return `rgb(${g},${g},${g - 4})`; });
      const vis = faces.map((n) => n[2] < -0.02);
      const list = VX.map((v) => { const P = rot(v.x, v.y, v.z); return { v, P }; }).sort((a, b) => b.P[2] - a.P[2]);
      ctx.lineWidth = 0.7; ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const { v, P } of list) {
        const show = ease(clamp((svF - v.d * 0.6) / 0.4, 0, 1));
        const gone = ease(clamp((svF - 1 - v.d * 0.6) / 0.4, 0, 1));
        const hs = 0.46 * show * (1 - gone);
        if (hs > 0.01) {
          ctx.globalAlpha = 1;
          for (let f = 0; f < 6; f++) {
            if (!vis[f]) continue;
            const n = faces[f], a = f < 2 ? ey : ex, b = f < 4 ? ez : ey;
            const a2 = f >= 2 && f < 4 ? ex : a;
            const c = [P[0] + n[0] * hs, P[1] + n[1] * hs, P[2] + n[2] * hs];
            const corner = (s1, s2) => proj(c[0] + (a2[0] * s1 + b[0] * s2) * hs, c[1] + (a2[1] * s1 + b[1] * s2) * hs, c[2] + (a2[2] * s1 + b[2] * s2) * hs);
            const q1 = corner(-1, -1), q2 = corner(1, -1), q3 = corner(1, 1), q4 = corner(-1, 1);
            ctx.fillStyle = shade[f];
            ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.lineTo(q4[0], q4[1]); ctx.closePath();
            ctx.fill(); ctx.stroke();
          }
        }
        if (gone > 0.01) {
          const q = proj(...P), depth = clamp(0.5 - P[2] / (VRAD * 2.4), 0, 1);
          ctx.globalAlpha = gone * (0.3 + 0.7 * depth);
          ctx.fillStyle = "#111";
          ctx.font = `500 ${Math.max(8, Math.round(u * q[2] * (0.75 + 0.35 * depth)))}px "Geist Mono", monospace`;
          ctx.fillText(v.b, q[0], q[1]);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /* =========================================================
     Scene 6 — panels, one per scroll step
     ========================================================= */
  const PANELS = [
    { kind: "dna", title: "Hereditary cancer", desc: "Inherited variants linked to breast, ovarian, colon and other cancers. Knowing early opens the door to earlier screening and prevention.", genes: ["BRCA1", "BRCA2", "PALB2", "MLH1", "MSH2", "TP53"] },
    { kind: "dna", title: "Pharmacogenomics", desc: "How your genes change the way you process common medicines. Results map to published prescribing guidelines.", genes: ["CYP2C19", "CYP2D6", "CYP2C9", "SLCO1B1", "VKORC1", "DPYD"] },
    { kind: "dna", title: "Heart & metabolism", desc: "Genetic factors behind cholesterol, heart rhythm and cardiomyopathy. Conditions like familial hypercholesterolaemia are common, treatable and often missed.", genes: ["LDLR", "APOB", "PCSK9", "MYH7", "KCNQ1", "APOE"] },
    { kind: "dna", title: "Carrier screening", desc: "Variants you could pass on, even if you're healthy. Useful before or during pregnancy.", genes: ["CFTR", "HBB", "SMN1", "HEXA", "GBA1"] },
    { kind: "dna", title: "Nutrition & traits", desc: "Lactose, caffeine, folate, iron and other everyday biology, with guideline-backed actions where they exist.", genes: ["LCT", "CYP1A2", "MTHFR", "FTO", "HFE"] },
    { kind: "rna", title: "Immune activity", desc: "Interferon and inflammation signatures from blood. Shows when your immune system is switched on, and lets you track it over time.", genes: ["IFI27", "IFI44L", "ISG15", "IL1B", "TNF"] },
    { kind: "rna", title: "Stress & recovery", desc: "Expression patterns that shift with sleep, training and stress. Measured repeatedly, they show whether a change is reaching your cells.", genes: ["NR3C1", "FKBP5", "PER1", "HSPA1A"] },
    { kind: "rna", title: "Viral RNA", desc: "Many viruses carry their genome as RNA. Sequencing can detect several from a single sample and identify the strain.", genes: ["SARS-CoV-2", "Influenza A/B", "RSV"] },
    { kind: "rna", title: "Tumour transcriptome", desc: "RNA profiling of tumour tissue, ordered with your oncology team. Reveals fusions and expression that DNA alone can miss.", genes: ["ERBB2", "ESR1", "ALK fusions", "NTRK fusions"] },
    { kind: "dna", title: "Whole genome", desc: "All ~3.2 billion letters, stored so they can be reinterpreted as the science improves, with no new sample needed.", genes: ["30× WGS", "SNVs", "CNVs", "Structural variants"] },
  ];
  const panels = $("#panels"), card = $("#panel-card");
  const pIdx = $("#p-idx"), pNum = $("#p-num"), pMol = $("#p-mol"), pKind = $("#p-kind"), pTitle = $("#p-title"), pDesc = $("#p-desc"), pGenes = $("#p-genes"), ring = $("#portal-ring");
  $("#p-total").textContent = String(PANELS.length).padStart(2, "0");
  $("#p-all").textContent = `Show all panels (${PANELS.length})`;
  let panelIdx = -1, swapTimer;
  function setPanel(i, instant) {
    const d = PANELS[i];
    const apply = () => {
      const n = String(i + 1).padStart(2, "0");
      pIdx.textContent = n; pNum.textContent = n; pMol.textContent = d.kind.toUpperCase();
      pKind.textContent = `${d.kind.toUpperCase()} panel`;
      if (instant) pTitle.textContent = d.title; else decode(pTitle, 520, d.title);
      pTitle.setAttribute("aria-label", d.title); pDesc.textContent = d.desc;
      pGenes.innerHTML = d.genes.map((g) => `<li>${g}</li>`).join("");
      card.classList.remove("swap");
    };
    ring.style.setProperty("--rot", `${i * -36}deg`);
    clearTimeout(swapTimer);
    if (instant) apply(); else { card.classList.add("swap"); swapTimer = setTimeout(apply, 220); }
  }
  function renderPanels() {
    const i = Math.min(PANELS.length - 1, Math.floor(progress(panels) * PANELS.length));
    if (i === panelIdx) return;
    const first = panelIdx < 0;
    panelIdx = i; setPanel(i, first); if (!first) Sound.tick(780);
  }
  setPanel(0, true); panelIdx = 0;

  const modal = $("#all-modal"), grid = $("#all-grid");
  function renderGrid(filter) {
    grid.innerHTML = PANELS.map((p, i) => ({ ...p, i })).filter((p) => filter === "all" || p.kind === filter)
      .map((p) => `<li><button type="button" data-i="${p.i}"><i>${p.kind.toUpperCase()} · ${String(p.i + 1).padStart(2, "0")}</i><b>${p.title}</b><span>${p.genes.slice(0, 3).join(" · ")}…</span></button></li>`).join("");
  }
  renderGrid("all");
  $("#p-all").addEventListener("click", () => modal.showModal());
  modal.addEventListener("click", (e) => {
    if (e.target === modal) return modal.close();
    const chip = e.target.closest("[data-filter]");
    if (chip) {
      $$("[data-filter]", modal).forEach((c) => { c.classList.toggle("is-on", c === chip); c.setAttribute("aria-pressed", String(c === chip)); });
      return renderGrid(chip.dataset.filter);
    }
    const btn = e.target.closest("[data-i]");
    if (btn) {
      modal.close();
      const i = +btn.dataset.i;
      const top = panels.offsetTop + ((i + 0.5) / PANELS.length) * (panels.offsetHeight - innerHeight);
      window.scrollTo({ top, behavior: RM ? "auto" : "smooth" });
    }
  });
  $("#p-cta").addEventListener("click", () => { $("#wl-int").value = PANELS[Math.max(0, panelIdx)].kind; });

  /* =========================================================
     Scene 8 — coming soon orb
     ========================================================= */
  const soonC = $("#soon-canvas"), soonS = new Surface(soonC), soonCloud = buildClouds(900);
  function renderSoon(t) {
    drawCloud(soonS, soonCloud, { a: 0, b: 0, m: 0, D: 3.4, rot: t * 0.3, alpha: 0.9, cx: 0.5, ink: "#fff" });
  }

  /* =========================================================
     Scene 9 — the universe: DNA spoken back as RNA, in colour
     ========================================================= */
  const uni = $("#universe"), uniPin = $("#uni-pin"), uS = new Surface($("#uni-canvas"));
  const uColor = $("#u-color"), uStrands = $("#u-strands"), uSwap = $("#u-swap");
  const ARMS = 18, LEN = 64;
  const USEQ = Array.from({ length: ARMS * LEN }, () => BASES[(rand() * 4) | 0]);
  const tTotal = USEQ.filter((b) => b === "T").length;
  const mix = (a, b, k) => Math.round(a + (b - a) * k);
  function renderUniverse(t) {
    const p = progress(uni);
    const { x: ctx, w, h } = uS;
    const white = seg(p, 0.22, 0.42);          // flash to white
    const color = seg(p, 0.42, 0.72);          // colour blooms
    const paper = seg(p, 0.74, 0.9);           // settle to paper
    const bloom = seg(p, 0.3, 0.7);
    const bgv = Math.round(lerp(0, 242, white));
    const bgFinal = [mix(bgv, 236, paper), mix(bgv, 236, paper), mix(bgv, 234, paper)];
    uniPin.style.background = `rgb(${bgFinal.join(",")})`;
    ctx.clearRect(0, 0, w, h);

    // pre-flash: a small bright core growing out of the dark
    const cx = w / 2, cy = h / 2, M = Math.min(w, h);
    if (white < 1) {
      const r = M * lerp(0.04, 1.2, seg(p, 0.08, 0.42));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    // the bloom of strands
    const R = M * lerp(0.05, 0.46, bloom) * (1 - 0.25 * paper);
    const fade = 1 - seg(p, 0.8, 0.95);
    if (R > 2 && fade > 0.01) {
      const grey = [40, 40, 40];
      let swapped = 0;
      for (let k = 0; k < ARMS; k++) {
        const base = (k / ARMS) * Math.PI * 2 + t * 0.08;
        for (let j = 0; j < LEN; j++) {
          const f = j / (LEN - 1), r = f * R;
          const ang = base + Math.sin(f * 5 + t * 0.6 + k) * 0.22 * f;
          const wdt = Math.sin(j * 0.55 - t * 1.4) * R * 0.035 * (0.3 + f);
          const nx = -Math.sin(ang), ny = Math.cos(ang);
          const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
          let b = USEQ[k * LEN + j];
          if (b === "T" && color > f) { b = "U"; swapped++; }
          const c = RGB[b];
          const col = `rgb(${mix(grey[0], c[0], color)},${mix(grey[1], c[1], color)},${mix(grey[2], c[2], color)})`;
          const s = 1.2 + f * 3.6;
          ctx.globalAlpha = fade * (0.25 + 0.75 * Math.max(white, 0.3));
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(px + nx * wdt, py + ny * wdt, s, 0, 6.283); ctx.fill();
          if (color < 0.98) {  // the second (DNA) strand fades as RNA takes over
            ctx.globalAlpha = fade * (1 - color) * 0.7;
            ctx.beginPath(); ctx.arc(px - nx * wdt, py - ny * wdt, s * 0.8, 0, 6.283); ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
      // rim
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * white * fade})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.06, 0, 6.283); ctx.stroke();
      uSwap.textContent = `${swapped}/${tTotal}`;
    }
    uColor.textContent = Math.round(color * 100) + "%";
    uStrands.textContent = color > 0.5 ? "1" : "2";
    const dark = white < 0.5;
    $$(".say--uni", uniPin).forEach((el) => (el.style.color = dark ? "#fff" : "#111"));
    uniPin.classList.toggle("is-light", !dark);
    showRanges(uniPin, p);
  }

  /* =========================================================
     Nav, cursor, HUD visibility
     ========================================================= */
  const nav = $("#nav"), menu = $("#nav-menu"), links = $("#nav-links");
  menu.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open)); menu.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) { links.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); } });
  const navMap = new Map($$("a", links).map((a) => [a.getAttribute("href").slice(1), a]));
  const lightEls = $$("[data-light]");
  let lastY = scrollY;
  function renderChrome() {
    // light sections under the nav, or the universe once it turns white
    const probe = 30;
    let onLight = lightEls.some((el) => { const r = el.getBoundingClientRect(); return r.top <= probe && r.bottom >= probe; });
    const ur = uni.getBoundingClientRect();
    if (ur.top <= probe && ur.bottom >= probe && progress(uni) > 0.32) onLight = true;
    nav.classList.toggle("on-light", onLight);
    const jr = journey.getBoundingClientRect();
    hud.classList.toggle("off", jr.bottom < innerHeight * 0.5);
    // the header steps aside while reading down past the opening, and returns on any upward scroll
    const y = scrollY;
    if (Math.abs(y - lastY) > 4) {
      nav.classList.toggle("away", jr.bottom < innerHeight && y > lastY && !links.classList.contains("open"));
      lastY = y;
    }
    let current = null;
    navMap.forEach((_, id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); if (r.top <= innerHeight * 0.4 && r.bottom > innerHeight * 0.4) current = id; });
    navMap.forEach((a, id) => { a.classList.toggle("is-active", id === current); if (id === current) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }

  const cursor = $("#cursor");
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let mx = -50, my = -50, cx = -50, cy = -50;
    addEventListener("pointermove", (e) => {
      mx = e.clientX; my = e.clientY; cursor.classList.add("on");
      const onPill = !!e.target.closest(".pill");
      cursor.classList.toggle("hide", onPill);
      cursor.classList.toggle("big", !onPill && !!e.target.closest("a, button, summary, input, select, textarea, label"));
    }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("on"));
    const follow = () => { cx += (mx - cx) * (RM ? 1 : 0.22); cy += (my - cy) * (RM ? 1 : 0.22); cursor.style.transform = `translate3d(${cx}px,${cy}px,0)`; requestAnimationFrame(follow); };
    follow();
  }

  /* =========================================================
     Counters
     ========================================================= */
  const countObs = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    const el = en.target, target = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    const fmt = (v) => (el.dataset.sep ? Math.round(v).toLocaleString("en-US") : v.toFixed(dec));
    countObs.unobserve(el);
    if (RM) { el.textContent = fmt(target); return; }
    const t0 = performance.now();
    const step = (now) => { const k = clamp((now - t0) / 1500, 0, 1); el.textContent = fmt(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), { threshold: 0.4 });
  $$("[data-count]").forEach((el) => countObs.observe(el));

  /* =========================================================
     Transcription lab
     ========================================================= */
  const lf = $("#lab-form"), ls = $("#lab-seq"), le = $("#lab-error"), lst = $("#lab-start");
  const O = { len: $("#o-len"), gc: $("#o-gc"), cod: $("#o-cod"), aa: $("#o-aa"), tpl: $("#o-tpl"), rna: $("#o-rna"), pro: $("#o-pro"), one: $("#o-one") };
  const colorSeq = (s) => s.split("").map((b, i) => `<span class="b-${b}${i % 3 === 2 ? " g" : ""}">${b}</span>`).join("");
  function labError(msg) { le.textContent = msg; ls.setAttribute("aria-invalid", "true"); ls.focus(); }
  function runLab() {
    const raw = ls.value.toUpperCase().replace(/[\s\d]/g, "").replace(/U/g, "T");
    const bad = raw.match(/[^ATGC]/g);
    if (!raw) return labError("Enter a DNA sequence, for example ATGGCCATTGTA.");
    if (bad) return labError(`Only A, T, G and C are allowed. Remove: ${[...new Set(bad)].join(", ")}`);
    if (raw.length > 3000) return labError("Keep it under 3,000 bases so the result stays readable.");
    le.textContent = ""; ls.removeAttribute("aria-invalid");
    const rna = toRNA(raw);
    O.len.textContent = raw.length.toLocaleString("en-US");
    O.gc.textContent = (((raw.match(/[GC]/g) || []).length / raw.length) * 100).toFixed(1);
    O.tpl.innerHTML = colorSeq(comp(raw));
    O.rna.innerHTML = colorSeq(rna);
    let start = 0;
    if (lst.checked) {
      start = rna.indexOf("AUG");
      if (start < 0) {
        O.cod.textContent = "0"; O.aa.textContent = "0"; O.one.textContent = "—";
        O.pro.innerHTML = `<p class="help">No AUG start codon found. Untick "Start at the first ATG" to translate from the first base.</p>`;
        return;
      }
    }
    let html = "", protein = "", stopped = false, n = 0;
    for (let i = start; i + 3 <= rna.length && n < 400; i += 3) {
      const c = rna.slice(i, i + 3), a = tr(c); n++;
      const cls = stopped ? "out" : a === "*" ? "stop" : c === "AUG" && !protein ? "start" : "";
      html += `<span class="codon ${cls}" style="animation-delay:${Math.min(n, 40) * 16}ms"><span>${c}</span><b>${THREE[a]}</b></span>`;
      if (!stopped) { if (a === "*") stopped = true; else protein += a; }
    }
    O.cod.textContent = n.toLocaleString("en-US");
    O.aa.textContent = protein.length.toLocaleString("en-US");
    O.pro.innerHTML = html || `<p class="help">Too short to form a codon.</p>`;
    O.one.textContent = protein ? protein + (stopped ? " ■" : " …") : "—";
    Sound.tick(880);
  }
  lf.addEventListener("submit", (e) => { e.preventDefault(); runLab(); });
  lst.addEventListener("change", runLab);
  $$("[data-preset]").forEach((b) => b.addEventListener("click", () => {
    ls.value = b.dataset.preset === "random" ? "ATG" + Array.from({ length: 57 }, () => BASES[(Math.random() * 4) | 0]).join("") : b.dataset.preset;
    runLab();
  }));
  runLab();

  /* =========================================================
     Waitlist + copy email
     ========================================================= */
  const wl = $("#wl"), we = $("#wl-email"), werr = $("#wl-err"), wok = $("#wl-ok"), wbtn = $("#wl-btn");
  const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const badMsg = "That email doesn't look right. Check for a missing @ or domain.";
  we.addEventListener("blur", () => { if (we.value && !okEmail(we.value.trim())) { werr.textContent = badMsg; we.setAttribute("aria-invalid", "true"); } });
  we.addEventListener("input", () => { werr.textContent = ""; we.removeAttribute("aria-invalid"); });
  wl.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = we.value.trim(); wok.textContent = "";
    if (!okEmail(v)) { werr.textContent = v ? badMsg : "Enter your email so we can let you know."; we.setAttribute("aria-invalid", "true"); we.focus(); return; }
    wbtn.disabled = true; wbtn.textContent = "Sequencing…";
    setTimeout(() => {
      wbtn.disabled = false; wbtn.textContent = "Join the waitlist";
      const label = { both: "DNA + RNA", dna: "DNA", rna: "RNA" }[$("#wl-int").value];
      wok.textContent = `You're on the list for ${label}. We'll be in touch.`;
      wl.reset(); Sound.tick(990);
    }, 700);
  });
  const toast = $("#toast"); let tt;
  const showToast = (m) => { toast.textContent = m; toast.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("on"), 3000); };
  $("#copy").addEventListener("click", async () => {
    const mail = $("#mail-addr").textContent.trim();
    try { await navigator.clipboard.writeText(mail); showToast("Email copied"); } catch (_) { showToast(mail); }
  });

  /* =========================================================
     Promises — a nucleus in ink; each promise lights up word by word,
     and words already read spiral into the nucleus, first read first gone
     ========================================================= */
  const promise = $("#promise"), prPin = $("#promise-pin"), prS = new Surface($("#promise-canvas"));
  const prIdx = $("#pr-idx"), prBar = $("#pr-bar"), prQs = $$(".promise__q");
  const prWords = prQs.map((fig) => {
    const p = $("p", fig);
    p.innerHTML = p.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(" ");
    return $$(".w", p).map((el) => ({ el, x: 0, y: 0 }));
  });
  let prMeasured = false, prActive = -1, prCenter = [0, 0];
  const measurePromises = () => {
    const pr = prPin.getBoundingClientRect();
    prWords.flat().forEach((w) => { w.el.style.transform = ""; });
    prWords.flat().forEach((w) => { const r = w.el.getBoundingClientRect(); w.x = r.left + r.width / 2 - pr.left; w.y = r.top + r.height / 2 - pr.top; });
    prMeasured = true;
  };
  new ResizeObserver(() => { prMeasured = false; }).observe(prPin);
  document.fonts && document.fonts.ready.then(() => { prMeasured = false; });

  function inkNucleus(t) {
    const { x: ctx, w, h } = prS;
    ctx.clearRect(0, 0, w, h);
    const mob = w < 700;
    const cx = mob ? w * 0.5 : w * 0.68, cy = mob ? h * 0.46 : h * 0.4, R = Math.min(w, h) * (mob ? 0.17 : 0.15);
    prCenter = [cx, cy];
    ctx.strokeStyle = "#111"; ctx.fillStyle = "#111";
    // messenger RNA streaming out through the pores: dashed rings, spinning outward
    ctx.lineWidth = 1;
    for (let k = 0; k < 7; k++) {
      const ph = (t * 0.05 + k / 7) % 1, rr = R * (1.12 + ph * 1.9);
      ctx.globalAlpha = 0.55 * clamp(ph * 5, 0, 1) * (1 - ph);
      ctx.setLineDash([2, 5 + k]); ctx.lineDashOffset = (k % 2 ? 1 : -1) * t * 14;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.3, -0.1, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // nuclear envelope, broken by pores
    ctx.lineWidth = 1.3;
    const NP = 44;
    for (let i = 0; i < NP; i++) {
      const a0 = (i / NP) * Math.PI * 2 + t * 0.03;
      ctx.beginPath(); ctx.arc(cx, cy, R, a0, a0 + (Math.PI * 2 / NP) * 0.78); ctx.stroke();
    }
    ctx.globalAlpha = 0.35; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.93, 0, Math.PI * 2); ctx.stroke();
    // the nucleolus: a dark seed at the heart
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * (0.13 + 0.01 * Math.sin(t * 1.2)), 0, Math.PI * 2); ctx.fill();
    // a reader in orbit
    const oa = t * 0.45;
    ctx.beginPath(); ctx.arc(cx + Math.cos(oa) * R * 1.7, cy + Math.sin(oa) * R * 0.5 + R * 0.05, 2.6, 0, Math.PI * 2); ctx.fill();
  }

  function renderPromise(t) {
    const p = progress(promise);
    inkNucleus(t);
    if (!prMeasured) measurePromises();
    const qi = Math.min(prQs.length - 1, Math.floor(p * prQs.length)), q = clamp(p * prQs.length - qi, 0, 1);
    if (qi !== prActive) {
      prActive = qi;
      prQs.forEach((f, i) => f.classList.toggle("on", i === qi));
      prIdx.textContent = String(qi + 1).padStart(2, "0");
    }
    prBar.style.transform = `scaleX(${p.toFixed(4)})`;
    const last = qi === prQs.length - 1, words = prWords[qi], n = words.length, [tx, ty] = prCenter;
    words.forEach((w, i) => {
      const k = i / n;
      w.el.classList.toggle("on", q > 0.04 + (last ? 0.6 : 0.42) * k);
      const s = last || RM ? 0 : ease(lin(q, 0.5 + 0.38 * k, 0.62 + 0.38 * k));
      if (s <= 0) { if (w.el.style.transform) { w.el.style.transform = ""; w.el.style.opacity = ""; } return; }
      const vx = w.x - tx, vy = w.y - ty, r = Math.hypot(vx, vy) * (1 - s), a = Math.atan2(vy, vx) + s * 2.4;
      const nx = tx + r * Math.cos(a), ny = ty + r * Math.sin(a);
      w.el.style.transform = `translate(${(nx - w.x).toFixed(1)}px,${(ny - w.y).toFixed(1)}px) scale(${(1 - 0.85 * s).toFixed(3)})`;
      w.el.style.opacity = (1 - seg(s, 0.7, 1)).toFixed(3);
    });
    // words of the other promises rest in place
    prWords.forEach((ws, j) => { if (j !== qi) ws.forEach((w) => { if (w.el.style.transform) { w.el.style.transform = ""; w.el.style.opacity = ""; } }); });
  }

  /* =========================================================
     Hover layer (only for a real pointer)
     ========================================================= */
  // text decodes through the four letters, then settles on the real word
  const GLYPHS = "ACGTU";
  function decode(el, dur = 420, text) {
    if (text === undefined) { if (el._dec) return; text = el.dataset.text || (el.dataset.text = el.textContent); }
    if (RM) { el.textContent = text; return; }
    const tok = (el._dec = {}), t0 = performance.now();
    const step = (now) => {
      if (el._dec !== tok) return;
      const k = Math.min(1, (now - t0) / dur), done = Math.floor(k * text.length);
      el.textContent = [...text].map((c, i) => (c === " " || i < done ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
      if (k < 1) requestAnimationFrame(step); else { el.textContent = text; el._dec = null; }
    };
    requestAnimationFrame(step);
    // if frames stall (background tab), the real text still lands
    setTimeout(() => { if (el._dec === tok) { el.textContent = text; el._dec = null; } }, dur + 150);
  }
  $$(".nav__links a, .foot a").forEach((a) => {
    a.classList.add("ul");
    if (!a.getAttribute("aria-label")) a.setAttribute("aria-label", a.textContent.trim());
    if (fine) a.addEventListener("mouseenter", () => decode(a));
  });
  // the logo keeps its dot: only the word decodes
  const logo = $(".logo");
  if (logo) {
    const word = document.createElement("span");
    word.textContent = logo.textContent.trim();
    [...logo.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
    logo.append(word);
    logo.setAttribute("aria-label", "HealthScale, back to top");
    if (fine) logo.addEventListener("mouseenter", () => decode(word));
  }
  // buttons: a fill grows from where the pointer entered, with a gentle magnetic pull
  $$(".pill").forEach((b) => {
    const set = (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--x", e.clientX - r.left + "px");
      b.style.setProperty("--y", e.clientY - r.top + "px");
      b.style.setProperty("--d", Math.hypot(r.width, r.height) * 2.2 + "px");
    };
    b.addEventListener("pointerenter", set);
    b.addEventListener("pointerleave", (e) => { set(e); b.style.translate = ""; });
    if (fine && !RM) b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      b.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1)}px`;
    });
  });

  // "Coming soon": the title decodes once as it scrolls into view
  const soonSec = $("#soon"), soonTitle = $("#soon-title"), soonText = soonTitle.textContent;
  let soonDone = false;
  soonTitle.setAttribute("aria-label", soonText);
  function renderSoonTitle() {
    if (soonDone || RM) return;
    const r = soonSec.getBoundingClientRect(), k = lin((innerHeight - r.top) / (innerHeight + r.height), 0.12, 0.3);
    const done = Math.floor(k * soonText.length);
    soonTitle.textContent = [...soonText].map((c, i) => (c === " " || i < done ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
    if (k >= 1) { soonTitle.textContent = soonText; soonDone = true; }
  }

  /* =========================================================
     Sound: each scene has its own voice, cross-faded by scroll
     ========================================================= */
  const cover = (el) => { const r = el.getBoundingClientRect(); return clamp((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / innerHeight, 0, 1); };
  const approachEl = $("#approach"), labEl = $("#lab"), reportEl = $("#report"), faqEl = $("#faq"), contactEl = $("#contact");
  function mixSound() {
    if (!Sound.on) return;
    const jp = progress(journey);
    Sound.mix({
      dive: clamp(cover(journey) + cover(approachEl) * 0.5, 0, 1),
      glass: clamp(cover(reader) + cover(services) * 0.4 + cover(labEl) * 0.5, 0, 1),
      shimmer: clamp(cover(uni) + cover(panels) * 0.35 + cover(soonSec) * 0.6, 0, 1),
      fifth: clamp(cover(promise) + cover(faqEl) + cover(contactEl) + cover(reportEl) * 0.5, 0, 1),
    }, 260 + 1700 * jp);
  }
  // the sound pill shows itself after the first real scroll, and again as the colours begin, only while sound is off
  const pill = $(".sound-pill");
  let pillUntil = 0, pillScrolled = false, pillUni = false;
  const showPill = (ms = 7000) => { if (!Sound.on) pillUntil = performance.now() + ms; };
  pill.addEventListener("click", () => { pillUntil = performance.now() + 2500; });
  function renderPill() {
    if (!pillScrolled && scrollY > 150) { pillScrolled = true; showPill(); }
    if (!pillUni && progress(uni) > 0.02 && inView(uni)) { pillUni = true; showPill(); }
    pill.classList.toggle("hide", performance.now() > pillUntil);
  }

  /* =========================================================
     Main loop
     ========================================================= */
  let t = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!RM) t += dt;
    if (inView(journey)) renderJourney(t, dt);
    renderWords();
    if (inView(reader)) renderReader();
    if (inView(services)) renderServices(t);
    if (inView(panels)) renderPanels();
    if (inView(soonC)) renderSoon(t);
    if (inView(uni)) renderUniverse(t);
    if (inView(promise)) renderPromise(t);
    if (inView(soonSec)) renderSoonTitle();
    mixSound();
    renderPill();
    renderChrome();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
