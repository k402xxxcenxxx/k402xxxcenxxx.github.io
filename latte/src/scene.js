// 3D 示範場景。和流體共用同一個 WebGL，液面直接貼模擬結果。單位＝杯口半徑，y 往上，z＝模擬的 y（離拉花缸越遠越大）
function LatteScene(sim) {
  const gl = sim.gl, { sin, cos, max, min, hypot, PI } = Math, D = 1, H = 1.5, SUN = [-.3, 1, .1], LAND = 1.1, AWAY = 1.4;
  const ease = u => { u = min(1, max(0, u)); return u * u * u * (10 - 15 * u + 6 * u * u); }, sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const curve = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, b] = [K[i], K[i + 1]], p = K[i - 1] || a, n = K[i + 2] || b, w = b[0] - a[0], u = (t - a[0]) / w, m0 = (b[1] - p[1]) / (b[0] - p[0]) * w, m1 = (n[1] - a[1]) / (n[0] - a[0]) * w; return a[1] + u * (m0 + u * (3 * (b[1] - a[1]) - 2 * m0 - m1 + u * (2 * (a[1] - b[1]) + m0 + m1))); };

  // ---------- 形狀 ----------
  const steel = [[0, .6], [.06, .665], [.3, .69], [.6, .625], [.82, .555], [1, .59]];
  const wall = (a, t, inset = 0) => { const s = Math.exp(-((a / .4) ** 2)) * sm(.2, 1, t), r = curve(steel, t) - inset + .27 * s; return [r * sin(a), H * t + .06 * s, r * cos(a)]; };   // a=0 是缸嘴那一側
  const TIP = wall(0, 1), ring = u => (u - .5) * 2 * PI;
  const tube = (path, w, d) => (u, v) => { const p = path(v), q = path(v + .01), ty = q[1] - p[1], tz = q[0] - p[0], l = hypot(ty, tz), a = u * 2 * PI; return [w * cos(a), p[1] - tz / l * d * sin(a), p[0] + ty / l * d * sin(a)]; };   // 把手：在 yz 平面上的路徑 [z,y]
  const spin = (f, a) => (u, v) => { const [x, y, z] = f(u, v); return [x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)]; };
  const revolve = (r, y) => (u, v) => { const a = ring(u); return [r(v) * sin(a), y(v), r(v) * cos(a)]; };
  const bez = (a, b, c, d) => t => [0, 1].map(i => (1 - t) ** 3 * a[i] + 3 * t * (1 - t) ** 2 * b[i] + 3 * t * t * (1 - t) * c[i] + t ** 3 * d[i]);
  const mix = (f, g) => (u, v) => { const a = f(u), b = g(u); return a.map((x, i) => x + (b[i] - x) * v + (i === 1 ? .018 * sin(PI * v) : 0)); };

  const put = (m, P, I) => { gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), m.use); if (I) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), m.use); m.n = I.length; } };
  const blank = use => { const m = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), use, n: 0 }; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); } return m; };
  const grid = (f, nu, nv, m = blank(gl.STATIC_DRAW)) => {                                  // f(u,v)→位置；法線由差分算
    const P = [], I = [], e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), v0 = max(0, v - e), v1 = min(1, v + e), a = f(u + e, v).map((x, k) => x - f(u - e, v)[k]), b = f(u, v1).map((x, k) => x - f(u, v0)[k]);
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = hypot(...n) || 1; P.push(...p, n[0] / l, n[1] / l, n[2] / l);
      if (i < nu && j < nv) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    }
    put(m, P, I); return m;
  };
  const inR = v => v < .85 ? sin(v / .85 * PI / 2) : 1 + .02 * (v - .85) / .15, inY = v => v < .85 ? -D * cos(v / .85 * PI / 2) : .07 * (v - .85) / .15;
  const outR = v => v < .12 ? .5 : .52 + .55 * sin((v - .12) / .88 * PI / 2) ** .8, outY = v => v < .12 ? -1.1 + v / .12 * .05 : -1.05 + 1.12 * (1 - cos((v - .12) / .88 * PI / 2)) ** .9;
  const inner = revolve(inR, inY), outer = revolve(outR, outY);
  const ear = spin(tube(bez([1, -.1], [1.5, .08], [1.55, -.72], [.8, -.5]), .1, .055), PI / 2 - .42), grip = tube(bez([-.54, H * .9], [-1.25, H * 1.02], [-1.12, H * .3], [-.67, H * .26]), .1, .045);
  const cup = [grid(outer, 72, 28), grid(mix(u => inner(u, 1), u => outer(u, 1)), 72, 4), grid(ear, 14, 36)], bowl = grid(inner, 72, 24);
  const jug = [grid((u, v) => wall(ring(u), v), 96, 32), grid(mix(u => wall(ring(u), 1, .03), u => wall(ring(u), 1)), 96, 4), grid((u, v) => { const p = wall(ring(u), 0); return [p[0] * v, 0, p[2] * v]; }, 48, 2), grid(grip, 14, 32)], jugIn = [grid((u, v) => wall(ring(u), v, .03), 96, 24), grid((u, v) => { const p = wall(ring(u), 0, .03); return [p[0] * v, .02, p[2] * v]; }, 48, 2)];
  const disc = grid((u, v) => [v * sin(ring(u)), 0, v * cos(ring(u))], 96, 2), table = grid((u, v) => [5 * v * sin(ring(u)), -1.1, 5 * v * cos(ring(u))], 48, 8);
  const flow = blank(gl.DYNAMIC_DRAW), milk = blank(gl.DYNAMIC_DRAW);

  // ---------- 著色 ----------
  const vs = `#version 300 es
  layout(location=0) in vec3 a; layout(location=1) in vec3 b; uniform mat4 M, VP, LP; out vec3 P, N; out vec4 S;
  void main(){ vec4 p=M*vec4(a,1); P=p.xyz; N=mat3(M)*b; S=LP*vec4(P+normalize(N+1e-5)*.012,1); gl_Position=VP*p; }`;
  const fs = `#version 300 es
  precision highp float; precision highp sampler2D; precision highp sampler2DShadow;
  in vec3 P, N; in vec4 S; out vec4 o; uniform int mat; uniform vec3 eye; uniform sampler2DShadow Z; uniform float R, tall; uniform vec2 cp; uniform vec3 bg;
  const float SPAN=${SPAN}; const vec3 L=normalize(vec3(${SUN})); ${COFFEE}
  float lit(){ vec3 s=S.xyz*.5+.5; float t=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) t+=texture(Z,vec3(s.xy+vec2(i,j)*.006,s.z-.002)); return t/9.; }
  vec3 env(vec3 d){ float a=atan(d.x,d.z); vec3 c=mix(vec3(.34,.27,.235),vec3(.56,.52,.49),smoothstep(-.9,.1,d.y)); c=mix(c,vec3(.93,.92,.91),smoothstep(.05,.9,d.y));
    float w=smoothstep(-.95,-.5,d.y)*smoothstep(.95,.6,d.y); c+=vec3(.5,.48,.45)*w*smoothstep(.42,.2,abs(a+.9)); c+=vec3(.3,.32,.36)*w*smoothstep(.3,.12,abs(a-1.5)); return c-vec3(.3)*w*smoothstep(.4,.1,abs(a-.35)); }
  void main(){ vec3 V=normalize(eye-P), n=normalize(N); if(dot(n,V)<0.) n=-n; vec3 r=reflect(-V,n), c; float k=lit(), d=max(dot(n,L),0.)*k, f=pow(1.-max(dot(n,V),0.),4.), up=.5+.5*n.y;
    if(mat==0) c=vec3(.95,.925,.89)*(.5+.2*up+.34*d)+env(r)*(.05+.35*f)+.25*k*pow(max(dot(r,L),0.),60.);
    else if(mat==1) c=env(r)*vec3(.88,.89,.91)*(.84+.16*k)+.08*d+.5*k*pow(max(dot(r,L),0.),40.);
    else if(mat==2) c=env(r)*vec3(.5,.5,.51);                                                      // 缸內壁
    else if(mat==3) c=vec3(1.,.975,.935)*(.72+.14*up+.17*d)+.12*k*pow(max(dot(r,L),0.),30.);       // 牛奶
    else if(mat==4){ c=crema(P.xz/SPAN+.5)*(.66+.36*k)+env(r)*(.015+.3*f); }                       // 咖啡液面
    else { float q=length(P.xz); c=bg+vec3(.16,.105,.08)*smoothstep(4.6,.6,q)*(.25+.75*k)-.05*smoothstep(1.1,.5,q); c=mix(bg,c,smoothstep(0.,.2,gl_FragCoord.y/tall)); }
    o=vec4(c,1); }`;
  const link = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const main = link(vs, fs), dark = link(vs, `#version 300 es
  precision mediump float; void main(){}`);
  const SZ = 1024, zt = gl.createTexture(), zf = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, zt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, zf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, zt, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);

  // ---------- 矩陣（欄優先） ----------
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const look = (e, z, u) => { const x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]], d = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]); return [x[0], u[0], z[0], 0, x[1], u[1], z[1], 0, x[2], u[2], z[2], 0, d(x), d(u), d(z), 1]; };
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], l0 = hypot(...SUN), Lz = SUN.map(v => v / l0), lh = hypot(Lz[0], Lz[1]), Lu = [-Lz[2] * Lz[0] / 1, -Lz[2] * Lz[1] / 1, 1 - Lz[2] * Lz[2]].map(v => v / lh);
  const LP = mul([1 / 2.9, 0, 0, 0, 0, 1 / 2.9, 0, 0, 0, 0, -1 / 6, 0, 0, 0, 0, 1], look([0, .6, -.5], Lz, Lu));

  // ---------- 拉花缸的姿勢：位置照軌跡，傾斜依剩下的奶量算，手腕慢、缸嘴快 ----------
  // 沒指定杯子時（s.cup）：還沒滿就往拉花缸那邊斜，滿了放正。有指定就照那個角度 tl 和方向 to，斜到快溢出為止
  const settle = (R, s) => { const sink = D * Math.sqrt(1 - min(1, R * R)), brim = .95 * Math.asin(sink), tl = s.cup ? min(s.cup.tl, brim) : brim, rise = 1.1 * cos(tl) + .5 * sin(tl) - 1.1; return { tl, to: s.cup ? s.cup.to : s.ang, rise, level: rise - sink }; };
  const aim = (lean, yaw) => { const ct = cos(lean), st = sin(lean), cy = cos(yaw), sy = sin(yaw); return ([a, b, c]) => { const y = b * ct - c * st, w = b * st + c * ct; return [a * cy - w * sy, y, a * sy + w * cy]; }; };
  const mouth = (s, level) => { const back = .04 + .09 * s.up; return [s.x + sin(s.yaw) * back, level + s.up, s.z - cos(s.yaw) * back]; };
  const belly = []; for (let a = -1.5; a <= 1.5; a += .25) for (let t = .35; t <= 1; t += .05) belly.push(wall(a, t));
  // 傾斜 lean 時，水平面 top 以下裝了多少奶：一層一層把圓切一刀加起來
  const cut = (lean, top, y) => (y * cos(lean) - top) / sin(lean);
  const milkIn = (lean, top) => { let v = 0; for (let i = 0; i < 24; i++) { const t = (i + .5) / 24, R = curve(steel, t) - .03, z = min(R, max(-R, cut(lean, top, H * t))); v += R * R * Math.acos(z / R) - z * Math.sqrt(R * R - z * z); } return v / 24; };
  // 倒掉 used 之後，要傾到幾度奶才碰得到缸嘴；以及那時缸裡還有多少奶
  const tipAt = used => 1.27 - .5 * Math.exp(-((used / 1.1) ** 2)), holds = v => milkIn(v, TIP[1] * cos(v) - TIP[2] * sin(v));
  // 缸身離杯緣多近：回傳還要抬高多少才不會碰到（0＝沒問題）
  function bump(s, R) {
    const { tl, to, rise, level } = settle(R, s), turn = aim(s.lean, s.yaw), o = turn(TIP), m = mouth(s, level); let need = 0;
    for (const b of belly) { const q = turn(b), x = q[0] - o[0] + m[0], y = q[1] - o[1] + m[1] - rise, z = q[2] - o[2] + m[2], f = -x * sin(to) + z * cos(to), rim = .09 + f * Math.tan(tl), d = hypot(x, z); if (d > .93 && d < 1.13) need = max(need, rim - y); }
    return need;
  }
  function track(p, hz, ang) {
    const n = p.length, soft = (v, s) => { const w = Math.ceil(s * hz * 2.5), g = Array.from({ length: 2 * w + 1 }, (_, i) => Math.exp(-(((i - w) / s / hz) ** 2) / 2)), t = g.reduce((a, b) => a + b); return v.map((_, i) => { let q = 0; for (let k = -w; k <= w; k++) q += g[k + w] * v[min(n - 1, max(0, i + k))]; return q / t; }); };
    let used = 0; const col = i => p.map(r => r[i]), lean = [], left = [];
    for (const r of p) { used += r[3] / hz; const v = tipAt(used); left.push(holds(v)); lean.push(v + (r[3] > .03 ? .03 + .1 * r[3] : -.17)); }
    const T = { n, hz, ang, rows: p, x: soft(col(0), .2), z: soft(col(1), .2), h: soft(col(2).map(h => .09 + 1.7 * h * h), .06), lean: soft(lean, .16), left: soft(left, .1) };
    // 避讓：先算每一格要抬多少，再抹平，最後補足抹平後不夠的
    let fill = .34; const cups = p.map(r => .8 + .2 * (1 - (1 - min(1, fill = min(1, fill + r[3] / hz * .108))) ** 1.7)), need = p.map((_, i) => bump(pose({ ...T, clear: null }, i / hz), cups[i])), w = Math.round(.25 * hz);
    T.clear = soft(need.map((_, i) => max(...need.slice(max(0, i - w), i + w + 1))), .1); T.cups = cups; return T;
  }
  function pose(T, t) {
    const end = T.n / T.hz, c = min(end, max(0, t)), i = min(T.n - 1, c * T.hz), k = i | 0, f = i - k, g = v => v[k] + (v[min(T.n - 1, k + 1)] - v[k]) * f, [x, z, , q] = at(T.rows, c), a = T.ang;
    const d = (x - g(T.x)) * cos(a) + (z - g(T.z)) * sin(a), on = t < 0 ? ease(1 + t / LAND) : t > end ? 1 - ease((t - end) / AWAY) : 1;          // on＝進場、退場
    const go = (from, to) => from + (to - from) * on, back = go(1.75, 0);
    return { x: x + sin(a) * back, z: z - cos(a) * back, up: go(1.5, g(T.h) + (T.clear ? g(T.clear) : 0)), lean: go(.12, g(T.lean)), left: g(T.left), ang: a, yaw: a - Math.asin(max(-.5, min(.5, d / 1.9))), q: t < 0 || t >= end ? 0 : max(0, q) };
  }

  let last = null;
  const api = {
    track, pose, bump, tipAt, holds, LAND, AWAY, px: .005,
    spot(x, z) { const [a, y, b] = [x, last.level, z], q = [0, 1, 3].map(i => last.VP[i] * a + last.VP[4 + i] * y + last.VP[8 + i] * b + last.VP[12 + i]); return [(q[0] / q[2] + 1) / 2, (1 - q[1] / q[2]) / 2]; },   // 液面上的點 → 畫面位置（0~1）
    draw(W, Hh, cam, s, bg) {
      const R = sim.radius, { tl, to, rise, level } = settle(R, s), { x, z, up, lean, yaw, q, ang: T0 } = s, tip = mouth(s, level), ct = cos(lean), st = sin(lean);
      const turn = aim(lean, yaw), o = turn(TIP), J = [...turn([1, 0, 0]), 0, ...turn([0, 1, 0]), 0, ...turn([0, 0, 1]), 0, tip[0] - o[0], tip[1] - o[1], tip[2] - o[2], 1];
      // 杯內近似半球，繞球心轉時液面還是貼著杯壁
      const ca = cos(to), sa = sin(to), c1 = 1 - cos(tl), ax = [ca, 0, sa], sn = -sin(tl), K = [cos(tl) + ax[0] * ax[0] * c1, ax[2] * sn, ax[0] * ax[2] * c1, 0, -ax[2] * sn, cos(tl), ax[0] * sn, 0, ax[0] * ax[2] * c1, -ax[0] * sn, cos(tl) + ax[2] * ax[2] * c1, 0, 0, rise, 0, 1];
      // 缸裡的奶面：永遠水平，高度讓體積剛好等於剩下的奶（最多比缸嘴高一點點，就是正在流出去的那一層）
      let lo = -1.5, hi = TIP[1] * ct - TIP[2] * st + .07; for (let n = 0; n < 16; n++) { const m = (lo + hi) / 2; if (milkIn(lean, m) < s.left) lo = m; else hi = m; }
      const P = [], I = [], rows = []; for (let i = 0; i <= 240; i++) { const t = i / 240, z = cut(lean, hi, H * t); if (z < wall(0, t, .03)[2] && z > wall(PI, t, .03)[2]) rows.push(t); }
      if (rows.length > 1) for (let n = 0; n <= 24; n++) {
        const t = rows[0] + (rows[rows.length - 1] - rows[0]) * n / 24, z = cut(lean, hi, H * t); let a = 0, b = PI; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (wall(m, t, .03)[2] > z) a = m; else b = m; }
        const w = wall(a, t, .03)[0]; for (const e of [-w, w]) P.push(...turn([e, H * t, z]).map((c, k) => c + J[12 + k]), 0, 1, 0); if (n) { const k = n * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
      put(milk, P, I);
      const thick = (.022 + .062 * q) * sm(.02, .12, q);
      if (thick > .002) grid((u, v) => { const t = min(1, max(0, v)), a = u * 2 * PI, w = thick * (1.15 - .4 * t) * (up < .25 ? 1.25 : 1); return [tip[0] + (x - tip[0]) * t + w * cos(a), tip[1] + .015 + (level - tip[1] - .03) * (.3 * t + .7 * t * t), tip[2] + (z - tip[2]) * t + w * sin(a)]; }, 12, 14, flow); else flow.n = 0;

      const show = (g, m, mat, M) => { gl.uniformMatrix4fv(g.u.M, false, M); if (mat !== undefined && g.u.mat) gl.uniform1i(g.u.mat, mat); for (const e of [m].flat()) if (e.n) { gl.bindVertexArray(e.vao); gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0); } };
      gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, zf); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(dark.p); gl.uniformMatrix4fv(dark.u.VP, false, LP); show(dark, cup, 0, K); show(dark, jug, 1, J); show(dark, flow, 3, ID);

      const e = cam.el, a = cam.az, ride = cam.ride, zc = ride ? K.slice(4, 7) : [sin(a) * cos(e), sin(e), cos(a) * cos(e)], F = 1 / Math.tan(.27), as = W / Hh, ro = cam.roll || 0, half = cam.fit ? cam.fit / min(1, as) : max(2.45, 2.2 / as), dist = half * F, eye = zc.map((v, i) => v * dist + (ride ? [0, rise, 0] : cam.fit ? [sin(T0) * .3, .55, -cos(T0) * .3] : [sin(T0) * .55, .68, -cos(T0) * .55])[i]);
      const VP = mul(mul([F / as, 0, 0, 0, 0, F, 0, 0, 0, 0, -1.02, -1, 0, 0, -2, 0], [cos(ro), -sin(ro), 0, 0, sin(ro), cos(ro), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), look(eye, zc, ride ? K.slice(8, 11).map(v => -v) : [-sin(a) * sin(e), cos(e), -cos(a) * sin(e)]));
      last = { VP, level }; api.px = 2 * half / Hh;                                        // px＝畫面一點等於幾個杯半徑
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(main.p); const U = main.u;
      gl.uniformMatrix4fv(U.VP, false, VP); gl.uniformMatrix4fv(U.LP, false, LP); gl.uniform3f(U.eye, ...eye); gl.uniform3f(U.bg, ...bg); gl.uniform1f(U.R, R); gl.uniform1f(U.tall, Hh); gl.uniform2f(U.cp, sim.texel, sim.texel); gl.uniform3fv(U['pal[0]'], sim.palette);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sim.dye); gl.uniform1i(U.C, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, zt); gl.uniform1i(U.Z, 1);
      show(main, table, 5, ID); show(main, [...cup, bowl], 0, K); show(main, disc, 4, [R, 0, 0, 0, 0, 1, 0, 0, 0, 0, R, 0, 0, level, 0, 1]); if (!ride) { show(main, jug, 1, J); show(main, jugIn, 2, J); show(main, milk, 3, ID); } show(main, flow, 3, ID);   // 手機當杯子時，拉花缸就是另一支手機，這裡只畫影子和奶柱，才不會擋住圖案
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
    },
  };
  return api;
}
