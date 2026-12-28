// 拉花流體：二維表面流。座標以倒滿時的液面半徑為 1，y 往下（往下＝離拉花缸遠）。
const SPAN = 2.08, DT = 1 / 60;
// 液面顏色，正上方和 3D 共用
const COFFEE = `uniform sampler2D C; uniform vec3 pal[10];
    vec3 tone(float m){ float x=clamp(m,0.,1.)*9.; int i=int(min(x,8.)); return mix(pal[i],pal[i+1],x-float(i)); }
    vec3 crema(vec2 u){ vec2 c=texture(C,u).rg; float r=length((u-.5)*SPAN), n=(c.g-.5)*(1.-smoothstep(.15,.6,c.r)); vec3 col=tone(c.r+n*.12);
      vec2 g=vec2(texture(C,u+vec2(cp.x*2.,0)).r-texture(C,u-vec2(cp.x*2.,0)).r,texture(C,u+vec2(0,cp.y*2.)).r-texture(C,u-vec2(0,cp.y*2.)).r);
      col*=1.+clamp((g.x+g.y)*-.1,-.05,.05);                                 // 奶泡比咖啡略高，邊緣有一點點受光
      float e=smoothstep(R-.1,R,r); col*=1.-.26*e*(1.-c.r*.6); return mix(col,tone(.45),.35*smoothstep(R-.035,R-.02,r)*smoothstep(R,R-.012,r))/255.; }`;
// 流動對實測光流校準（kfit.py）；鋪白先對逐格實拍分布搜尋（opt.py），再對照完成圖手調（見 opt.py）
const TUNE = {
  drag: 4.38, visc: 0.0022, ss: 0.055, draw: 0.00562,   // 流動：阻力、黏度、源頭大小、後方回吸
  // [擺動倒, 停著倒]：往前推的力道與範圍、源頭在落點前方多遠、每秒鋪開面積、變白所需奶量。停著倒時奶泡會繞著缸嘴往後包（heartfit.py：第三支影片的實心愛心）
  push: [3.61, 2.82], ps: [.248, .179], ahead: [.126, .2], spread: [.36, .46], v0: [.9, .1],
  sw: [.013, .022], lay: 400, up0: 0.14, up1: 0.05, white0: 0.75, v1: 0.14, vs: 0.45,   // 鋪白：白線寬度 [擺動, 停著] 與速度、金色奶咖啡濃度（起始→之後）、起始白度、每次落下先推開咖啡多久（秒）、多慢算停著
  crisp: 1.1, mid: 0.5,   // 線條銳化
  // [細流, 粗一點, 高倒]：拖動液面的力道與範圍、把表面往下帶的量與範圍。由實拍收尾前後校準（finfit.py：葉子鬱金香；tipfit.py：愛心，兩側往中間吸才收得出尖）
  pull: [26, 14, 80], sp: [.021, .09, .045], sink: [.112, .45, .22], sk: [.016, .17, .05], pulllow: 30,
  stem: .46, stemr: 300,   // 收尾那條細梗的濃度與形成速度
  mh: 0.46, lh: 7, sh: 0.09, uph: 0.1,   // 高倒融合
};
// 軌跡取樣：位置走平滑曲線（Catmull-Rom），高度與流量線性
function at(p, t) {
  const i = Math.max(0, t * p.hz), n = p.length - 1, k = Math.min(n, i | 0), f = i % 1, g = j => p[Math.min(n, Math.max(0, j))], a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2);
  return b.map((v, m) => m > 1 ? v + (c[m] - v) * f : v + .5 * f * (c[m] - a[m] + f * (2 * a[m] - 5 * v + 4 * c[m] - d[m] + f * (3 * (v - c[m]) + d[m] - a[m]))));
}
function LatteSim(canvas, NV = 192, ND = 1024) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const vs = `#version 300 es
  in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0,1); }`;
  const head = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;
  uniform float dt, R; uniform vec2 px; const float SPAN=${SPAN};
  vec2 at(vec2 u){ return (u-.5)*SPAN; }`;
  const prog = src => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, head + src]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const jet = `uniform vec2 pos, old, vel; uniform float low, high, q, melt, tail; uniform vec2 dir; float blob(vec2 d,float s){ return exp(-dot(d,d)/(s*s)); }
    vec2 seg(vec2 p){ vec2 u=pos-old; return p-old-u*clamp(dot(p-old,u)/max(dot(u,u),1e-9),0.,1.); }`;   // 細流一步走很遠，算到線段的距離，才是一劃而不是一串點
  const P = {
    move: prog(jet + `uniform sampler2D V; uniform float drag, visc, push, ps, pull, pulllow, sp;
    void main(){ vec2 p=at(uv); if(length(p)>R){o=vec4(0);return;}
      vec2 v=texture(V,uv).xy; v=texture(V,uv-dt*v/SPAN).xy;
      vec2 s=texture(V,uv+vec2(px.x,0)).xy+texture(V,uv-vec2(px.x,0)).xy+texture(V,uv+vec2(0,px.y)).xy+texture(V,uv-vec2(0,px.y)).xy;
      v=mix(v,s*.25,min(.5,4.*visc*dt/(px.x*px.x*SPAN*SPAN)))*exp(-drag*dt);
      v+=dir*dt*low*q*push*blob(p-pos,ps); v+=(1.-exp(-dt*blob(seg(p),sp)*(pull*high+pulllow*low)))*(vel-v);
      o=vec4(v,0,1); }`),
    div: prog(jet + `uniform sampler2D V; uniform float ahead, spread, draw, sink, ss, sk, sh, uph;
    void main(){ vec2 p=at(uv); float r=length(p); if(r>R){o=vec4(0);return;}
      float h=px.x*SPAN;
      float d=(texture(V,uv+vec2(px.x,0)).x-texture(V,uv-vec2(px.x,0)).x+texture(V,uv+vec2(0,px.y)).y-texture(V,uv-vec2(0,px.y)).y)/(2.*h);
      float n=1./3.14159, a=1./(3.14159*R*R); vec2 c=p-pos;
      float s=low*q*spread*((blob(c-dir*ahead,ss)-draw*blob(c+dir*ahead,ss))*n/ss/ss-(1.-draw)*a)
             -high*sink*(blob(seg(p),sk)/(3.14159*sk*sk+1.77245*sk*length(pos-old))-a)+melt*uph*(blob(c,sh)*n/sh/sh-a);
      o=vec4(d-s,0,0,1); }`),
    press: prog(`uniform sampler2D Q, D; void main(){ vec2 p=at(uv); if(length(p)>R){o=vec4(0);return;}
      float c=texture(Q,uv).x, h=px.x*SPAN, s=0.; vec2 e[4]=vec2[4](vec2(px.x,0),vec2(-px.x,0),vec2(0,px.y),vec2(0,-px.y));
      for(int i=0;i<4;i++) s+=length(at(uv+e[i]))>R?c:texture(Q,uv+e[i]).x;
      o=vec4((s-h*h*texture(D,uv).x)*.25,0,0,1); }`),
    grad: prog(`uniform sampler2D V, Q; float q(vec2 u,float c){ return length(at(u))>R?c:texture(Q,u).x; }
    void main(){ vec2 p=at(uv); float r=length(p); if(r>R){o=vec4(0);return;} float c=texture(Q,uv).x,h=px.x*SPAN;
      vec2 v=texture(V,uv).xy-vec2(q(uv+vec2(px.x,0),c)-q(uv-vec2(px.x,0),c),q(uv+vec2(0,px.y),c)-q(uv-vec2(0,px.y),c))/(2.*h);
      vec2 n=p/max(r,1e-4); v-=n*max(0.,dot(v,n))*smoothstep(R-.05,R,r); o=vec4(v,0,1); }`),
    // r=濃度(0 咖啡~1 奶泡) g=表面細紋
    dye: prog(jet + `uniform sampler2D V, C; uniform float ahead, ss, sw, lay, spread, crisp, mid, mh, lh, sh, white, up, oldR, stem, stemr; uniform vec2 cp;
    vec4 cubic(vec2 u){ vec2 x=u/cp-.5,f=fract(x); x=floor(x); vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
      vec2 w12=w1+w2,t0=(x-.5)*cp,t3=(x+2.5)*cp,t12=(x+.5+w2/w12)*cp;
      vec4 s=(texture(C,vec2(t12.x,t0.y))*w0.y+texture(C,vec2(t12.x,t12.y))*w12.y+texture(C,vec2(t12.x,t3.y))*w3.y)*w12.x
        +texture(C,vec2(t0.x,t12.y))*w0.x*w12.y+texture(C,vec2(t3.x,t12.y))*w3.x*w12.y;
      float k=w12.x*(w0.y+w12.y+w3.y)+(w0.x+w3.x)*w12.y; s/=k;
      vec4 a=texture(C,(x+.5)*cp),b=texture(C,(x+vec2(1.5,.5))*cp),c=texture(C,(x+vec2(.5,1.5))*cp),d=texture(C,(x+1.5)*cp);
      return clamp(s,min(min(a,b),min(c,d)),max(max(a,b),max(c,d))); }
    void main(){ vec2 p=at(uv); float r=length(p); if(r>R+.01){o=texture(C,uv);return;}
      vec2 v=texture(V,uv).xy; v=texture(V,uv-.5*dt*v/SPAN).xy; vec2 b=uv-dt*v/SPAN; vec2 bp=at(b); float br=length(bp); if(br>oldR-.004) b=bp*(oldR-.004)/br/SPAN+.5;
      vec4 c=cubic(b); float m=c.r; vec2 d=p-pos-dir*ahead;
      m+=dt*crisp*max(m-.3,0.)*(1.-m)*(m-mid)*4.;
      m=mix(m,up,1.-exp(-dt*low*q*spread/(3.14159*ss*ss)*blob(d,ss)));      // 源頭湧出的金色奶咖啡
      m=mix(m,white,1.-exp(-dt*low*lay*blob(seg(p-dir*ahead),sw)));          // 中間那條白奶泡，連續一筆
      vec2 q0=old/SPAN+.5,q1=pos/SPAN+.5; float carry=max(max(texture(C,q0).r,texture(C,mix(q0,q1,.25)).r),texture(C,mix(q0,q1,.5)).r);   // 細流經過奶泡才帶得出白色，咖啡上不會憑空出現
      m=mix(m,max(m,min(stem,carry*.96)),1.-exp(-dt*tail*stemr*blob(seg(p),.012)));        // 收尾留下的細梗
      m=mix(m,mh,1.-exp(-dt*melt*lh*blob(p-pos,sh)));                        // 粗流高倒：融進去，留下金色流紋（收尾細流不會）
      o=vec4(clamp(m,0.,1.),c.g,0,1); }`),
    show: prog(`uniform vec2 cp; ${COFFEE}
    void main(){ vec2 u=vec2(uv.x,1.-uv.y),p=at(u); float r=length(p); vec3 col=crema(u);
      float a0=atan(p.y,p.x), k=smoothstep(.5,0.,abs(a0+2.25))*smoothstep(.022,0.,abs(r-R+.075)); col+=vec3(.27,.26,.23)*k; // 窗光
      vec3 wall=mix(vec3(.93,.91,.88),vec3(.72,.67,.61),smoothstep(1.,R,r)*.9); float a=smoothstep(R+.006,R-.006,r);
      o=vec4(mix(wall,col,a),1); }`),
  };
  const PAL = [[176,96,14],[214,132,28],[231,156,45],[240,171,61],[241,184,84],[243,196,112],[245,208,142],[249,220,170],[253,236,206],[252,246,238]].flat();
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (n, data) => {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, n, 0, gl.RGBA, gl.FLOAT, data || null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 1); if (!data) gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, n };
  };
  const pair = (n, d) => ({ a: tex(n, d), b: tex(n), flip() { [this.a, this.b] = [this.b, this.a]; } });
  let V, Q, D, C, last, fill, t, vol, pour, speed;
  const run = (pr, out, U, T) => {
    gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
    const n = out ? out.n : canvas.width; gl.viewport(0, 0, n, n);
    let i = 0; for (const k in T) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[k].t); gl.uniform1i(pr.u[k], i++); }
    for (const k in U) { const u = pr.u[k], v = U[k]; if (u === undefined) continue; if (v.length === 2) gl.uniform2f(u, v[0], v[1]); else gl.uniform1f(u, v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const api = {
    canvas, gl, palette: PAL, texel: 1 / ND, get dye() { return C.a.t; }, tune: { ...TUNE }, ang: 0,   // ang＝缸子從哪個方向伸進來（弧度，0＝正上方，正＝往右上轉）
    reset(seed = 1, start = .34) {
      let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const waves = Array.from({ length: 14 }, () => [rnd() * 7 - 3.5, rnd() * 7 - 3.5, rnd() * 6.28, .3 + rnd()]);
      const G = 256, grid = new Float32Array((G + 1) * (G + 1) * 2), data = new Float32Array(ND * ND * 4);   // 流紋很柔，先算 256 格再內插，手機才不會卡
      for (let y = 0, i = 0; y <= G; y++) for (let x = 0; x <= G; x++, i += 2) {
        const X = (x / G - .5) * SPAN, Y = (y / G - .5) * SPAN, a = 3.2 * Math.hypot(X, Y), u = X * Math.cos(a) - Y * Math.sin(a), v = X * Math.sin(a) + Y * Math.cos(a); let n = 0, m = 0, f = 0;
        waves.forEach((w, j) => { const q = Math.sin(w[0] * u + w[1] * v + w[2] + n * 1.4); n += q * w[3] * .3; m += w[3]; if (j > 6) f += Math.sin(w[0] * 3 * u - w[1] * 3 * v + n * 5 + w[2]) / 7; });
        grid[i] = .05 + .3 * smooth(-.08, .5, n / m); grid[i + 1] = .5 + f * .5;
      }
      for (let y = 0, i = 0; y < ND; y++) for (let x = 0; x < ND; x++, i += 4) {
        const gx = x * G / ND, gy = y * G / ND, X = gx | 0, Y = gy | 0, fx = gx - X, fy = gy - Y, j = (Y * (G + 1) + X) * 2, d = (G + 1) * 2;
        for (let c = 0; c < 2; c++) data[i + c] = (grid[j + c] * (1 - fx) + grid[j + 2 + c] * fx) * (1 - fy) + (grid[j + d + c] * (1 - fx) + grid[j + d + 2 + c] * fx) * fy;
        data[i + 3] = 1;
      }
      for (const p of [V, Q, C]) if (p) for (const k of [p.a, p.b]) { gl.deleteTexture(k.t); gl.deleteFramebuffer(k.f); }
      if (D) { gl.deleteTexture(D.t); gl.deleteFramebuffer(D.f); }
      V = pair(NV); Q = pair(NV); D = tex(NV); C = pair(ND, data); last = null; fill = start; t = vol = pour = speed = 0;
    },
    get fill() { return fill; }, get time() { return t; },
    get radius() { return .8 + .2 * (1 - (1 - Math.min(1, fill)) ** 1.7); },
    // 液面還低時，缸嘴再怎麼壓低也離液面很遠 → 奶泡浮不上來
    float(h, q) { return smooth(.5, .22, h + .75 * Math.max(0, .82 - fill)) * smooth(.06, .26, q); },
    step(x, y, h, q) {
      const k = api.tune, R = api.radius; if (fill >= 1) q = 0; fill = Math.min(1, fill + q * DT * .108);
      const old = last || [x, y], v = last ? [(x - last[0]) / DT, (y - last[1]) / DT] : [0, 0]; last = [x, y];
      const low = api.float(h, q), high = (1 - low) * Math.min(1, q * 2); vol += low * q * DT; pour = low < .05 ? 0 : pour + DT; speed += (Math.hypot(...v) - speed) * .12;
      // 第一次壓低先出金色奶咖啡，倒一陣子才轉白；每次落下先推開咖啡（層與層的間隔）；擺動越快間隔越明顯
      const still = Math.exp(-((speed / k.vs) ** 2)), pick = a => a[0] + (a[1] - a[0]) * still, rich = 1 - Math.exp(-((vol / pick(k.v0)) ** 2)), white = k.up0 + (k.white0 + (1 - k.white0) * rich - k.up0) * (1 - Math.exp(-((pour / k.v1) ** 2)));
      const wide = smooth(.36, .44, q), full = smooth(.46, .54, q), melt = high * full, by = a => a[0] + (a[1] - a[0]) * wide + (a[2] - a[1]) * full, mh = k.mh * (.15 + .85 * (Math.sin(t * 5.3) * Math.sin(t * 2.1 + 1)) ** 2);   // 奶和咖啡混得不均勻 → 底色的流紋
      const U = { dt: DT, dir: [-Math.sin(api.ang), Math.cos(api.ang)], R: api.radius, oldR: R, px: [1 / NV, 1 / NV], cp: [1 / ND, 1 / ND], pos: [x, y], old, vel: v, low, high, q, melt, tail: Math.min(1, (high - melt) * 1.5), white, up: k.up0 + (k.up1 + (white - k.up1) * still - k.up0) * rich, ...k, mh, pull: by(k.pull), sp: by(k.sp), sink: by(k.sink), sk: by(k.sk), push: pick(k.push), ps: pick(k.ps), ahead: pick(k.ahead), spread: pick(k.spread), sw: pick(k.sw), v0: 0 };
      run(P.move, V.b, U, { V: V.a }); V.flip();
      run(P.div, D, U, { V: V.a });
      for (let i = 0; i < 24; i++) { run(P.press, Q.b, U, { Q: Q.a, D }); Q.flip(); }
      run(P.grad, V.b, U, { V: V.a, Q: Q.a }); V.flip();
      run(P.dye, C.b, U, { V: V.a, C: C.a }); C.flip(); t += DT;
    },
    draw() { gl.useProgram(P.show.p); gl.uniform3fv(P.show.u['pal[0]'], PAL); run(P.show, null, { R: api.radius, cp: [1 / ND, 1 / ND] }, { C: C.a }); },
    // 白色部分的縮圖（0~1，n×n），用來和示範比對
    foam(n = 48) {
      const f = new Float32Array(ND * ND * 4), o = new Float32Array(n * n), b = ND / n;
      gl.bindFramebuffer(gl.FRAMEBUFFER, C.a.f); gl.readPixels(0, 0, ND, ND, gl.RGBA, gl.FLOAT, f);
      for (let y = 0; y < ND; y++) for (let x = 0; x < ND; x++) o[(y / b | 0) * n + (x / b | 0)] += Math.min(1, Math.max(0, (f[(y * ND + x) * 4] - .45) / .35)) / b / b;
      return o;
    },
  };
  api.reset(); return api;
}
