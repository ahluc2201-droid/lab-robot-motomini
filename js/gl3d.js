// gl3d.js — Bộ dựng hình WebGL tối giản (không cần thư viện ngoài). Trục Z hướng lên, đơn vị mm.
const GL3D = (() => {
  // ---------- ma trận 4x4 cột-chính ----------
  const M4 = {
    id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b) { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; },
    persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), r = new Float32Array(16); r[0] = t / asp; r[5] = t; r[10] = (f + n) / (n - f); r[11] = -1; r[14] = 2 * f * n / (n - f); return r; },
    lookAt(e, c, u) {
      const z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm(cross(u, z)), y = cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
    },
    // T·Rz·Ry·Rx·S
    trs(p, r, s) {
      const [cx, cy, cz] = r.map(Math.cos), [sx, sy, sz] = r.map(Math.sin);
      const m00 = cz * cy, m01 = cz * sy * sx - sz * cx, m02 = cz * sy * cx + sz * sx;
      const m10 = sz * cy, m11 = sz * sy * sx + cz * cx, m12 = sz * sy * cx - cz * sx;
      const m20 = -sy, m21 = cy * sx, m22 = cy * cx;
      return new Float32Array([m00 * s[0], m10 * s[0], m20 * s[0], 0, m01 * s[1], m11 * s[1], m21 * s[1], 0, m02 * s[2], m12 * s[2], m22 * s[2], 0, p[0], p[1], p[2], 1]);
    },
    fromR3(R, p) { return new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, p[0], p[1], p[2], 1]); },
    xform(m, v) { const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]; return [(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / w, (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / w, (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) / w]; },
  };
  function norm(v) { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  // ---------- hình học ----------
  function box(w, d, h, cz = true) { // tâm ở gốc (cz: tâm theo z), kích thước x=w, y=d, z=h
    const x = w / 2, y = d / 2, z0 = cz ? -h / 2 : 0, z1 = cz ? h / 2 : h;
    const P = [], N = [], U = [];
    const face = (a, b, c, d, n) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) N.push(...n); U.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
    face([-x, -y, z1], [x, -y, z1], [x, y, z1], [-x, y, z1], [0, 0, 1]);
    face([-x, y, z0], [x, y, z0], [x, -y, z0], [-x, -y, z0], [0, 0, -1]);
    face([x, -y, z0], [x, y, z0], [x, y, z1], [x, -y, z1], [1, 0, 0]);
    face([-x, y, z0], [-x, -y, z0], [-x, -y, z1], [-x, y, z1], [-1, 0, 0]);
    face([-x, -y, z0], [x, -y, z0], [x, -y, z1], [-x, -y, z1], [0, -1, 0]);
    face([x, y, z0], [-x, y, z0], [-x, y, z1], [x, y, z1], [0, 1, 0]);
    return { P, N, U };
  }
  // trụ dọc theo trục (axis 'z' mặc định), r0 đáy, r1 đỉnh, từ 0 tới h
  function cyl(r0, r1, h, seg = 24, axis = 'z', caps = true) {
    const P = [], N = [], U = [];
    const sl = (r1 - r0) / h;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 2 * Math.PI, a1 = (i + 1) / seg * 2 * Math.PI;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const n0 = norm([c0, s0, -sl]), n1 = norm([c1, s1, -sl]);
      const A = [r0 * c0, r0 * s0, 0], B = [r0 * c1, r0 * s1, 0], C = [r1 * c1, r1 * s1, h], D = [r1 * c0, r1 * s0, h];
      P.push(...A, ...B, ...C, ...A, ...C, ...D); N.push(...n0, ...n1, ...n1, ...n0, ...n1, ...n0);
      for (let k = 0; k < 6; k++) U.push(0, 0);
      if (caps) {
        if (r1 > 0) { P.push(0, 0, h, ...D, ...C); N.push(0, 0, 1, 0, 0, 1, 0, 0, 1); U.push(.5, .5, .5 + c0 / 2, .5 + s0 / 2, .5 + c1 / 2, .5 + s1 / 2); }
        if (r0 > 0) { P.push(0, 0, 0, ...B, ...A); N.push(0, 0, -1, 0, 0, -1, 0, 0, -1); U.push(0, 0, 0, 0, 0, 0); }
      }
    }
    if (axis !== 'z') for (let i = 0; i < P.length; i += 3) {
      const [x, y, z] = [P[i], P[i + 1], P[i + 2]], [nx, ny, nz] = [N[i], N[i + 1], N[i + 2]];
      if (axis === 'x') { P[i] = z; P[i + 1] = y; P[i + 2] = -x; N[i] = nz; N[i + 1] = ny; N[i + 2] = -nx; }
      else { P[i] = x; P[i + 1] = z; P[i + 2] = -y; N[i] = nx; N[i + 1] = nz; N[i + 2] = -ny; }
    }
    return { P, N, U };
  }
  function sphere(r, seg = 16) {
    const P = [], N = [], U = [];
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) {
      const v = (a, b) => { const t = a / seg * Math.PI, p = b / (seg * 2) * 2 * Math.PI; return [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]; };
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      for (const q of [a, b, c, a, c, d]) { P.push(q[0] * r, q[1] * r, q[2] * r); N.push(...q); U.push(0, 0); }
    }
    return { P, N, U };
  }
  function plane(w, h) { // mặt phẳng XY hướng +Z, có UV để dán chữ
    const x = w / 2, y = h / 2;
    return { P: [-x, -y, 0, x, -y, 0, x, y, 0, -x, -y, 0, x, y, 0, -x, y, 0], N: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], U: [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0] };
  }
  // hộp bo tròn cạnh theo trục z (dạng "viên thuốc" dẹt) — dùng cho thân robot
  function rbox(w, d, h, r, seg = 6) {
    r = Math.min(r, w / 2, d / 2);
    const pts = [], cs = [[w / 2 - r, d / 2 - r], [-w / 2 + r, d / 2 - r], [-w / 2 + r, -d / 2 + r], [w / 2 - r, -d / 2 + r]];
    cs.forEach(([cx, cy], k) => { for (let i = 0; i <= seg; i++) { const a = (k + i / seg) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } });
    const P = [], N = [], U = [], z0 = -h / 2, z1 = h / 2, n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      P.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1);
      N.push(a[2], a[3], 0, b[2], b[3], 0, b[2], b[3], 0, a[2], a[3], 0, b[2], b[3], 0, a[2], a[3], 0);
      P.push(0, 0, z1, a[0], a[1], z1, b[0], b[1], z1, 0, 0, z0, b[0], b[1], z0, a[0], a[1], z0);
      N.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1);
      for (let k = 0; k < 12; k++) U.push(0, 0);
    }
    return { P, N, U };
  }

  // ---------- nút cảnh ----------
  class Node {
    constructor(opt = {}) {
      this.p = opt.p || [0, 0, 0]; this.r = opt.r || [0, 0, 0]; this.s = opt.s || [1, 1, 1];
      this.geo = opt.geo || null; this.color = opt.color || [0.7, 0.7, 0.7]; this.emit = opt.emit || 0; this.alpha = opt.alpha ?? 1;
      this.shine = opt.shine ?? 0.3; this.tex = opt.tex || null; this.visible = true; this.children = []; this.R = null; this.name = opt.name;
    }
    add(...c) { this.children.push(...c); return c[0]; }
    local() { return this.R ? M4.fromR3(this.R, this.p) : M4.trs(this.p, this.r, this.s); }
  }

  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;uniform mat4 uVP,uM;varying vec3 vN,vW;varying vec2 vU;
  void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=mat3(uM)*aN;vU=aU;gl_Position=uVP*w;}`;
  const FS = `precision mediump float;varying vec3 vN,vW;varying vec2 vU;uniform vec3 uC,uEye;uniform float uE,uA,uS,uT;uniform sampler2D uTex;
  void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 c=uC;if(uT>0.5){vec4 t=texture2D(uTex,vU);c=mix(c,t.rgb,t.a);}
  vec3 L1=normalize(vec3(0.45,-0.35,0.82)),L2=normalize(vec3(-0.6,0.5,0.35));vec3 V=normalize(uEye-vW);
  float hemi=0.5+0.5*n.z;vec3 amb=mix(vec3(0.30,0.30,0.33),vec3(0.52,0.54,0.58),hemi);
  float d1=max(dot(n,L1),0.0),d2=max(dot(n,L2),0.0);float sp=pow(max(dot(n,normalize(L1+V)),0.0),40.0)*uS;
  vec3 col=c*(amb+d1*vec3(0.62,0.6,0.56)+d2*vec3(0.18,0.2,0.24))+sp*vec3(0.9);
  col=mix(col,c*1.25+0.15,uE);float fog=clamp((length(uEye-vW)-4000.0)/9000.0,0.0,0.6);col=mix(col,vec3(0.83,0.85,0.87),fog);
  gl_FragColor=vec4(col,uA);}`;
  // bóng đổ phẳng: chiếu đỉnh theo hướng đèn chính xuống mặt phẳng z = uZ, chỉ giữ phần nằm trong hình chữ nhật uRect
  const SVS = `attribute vec3 aP;uniform mat4 uVP,uM;uniform vec3 uL;uniform float uZ;varying vec2 vXY;
  void main(){vec4 w=uM*vec4(aP,1.0);float t=max(w.z-uZ,0.0)/uL.z;vec3 s=w.xyz-uL*t;s.z=uZ;vXY=s.xy;gl_Position=uVP*vec4(s,1.0);}`;
  const SFS = `precision mediump float;varying vec2 vXY;uniform vec4 uRect;uniform float uA;
  void main(){if(vXY.x<uRect.x||vXY.x>uRect.z||vXY.y<uRect.y||vXY.y>uRect.w)discard;gl_FragColor=vec4(0.02,0.03,0.06,uA);}`;
  const LVS = `attribute vec3 aP;attribute vec3 aC;uniform mat4 uVP;varying vec3 vC;void main(){vC=aC;gl_Position=uVP*vec4(aP,1.0);gl_PointSize=6.0;}`;
  const LFS = `precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.0);}`;

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false, stencil: true }) || canvas.getContext('experimental-webgl', { stencil: true });
      if (!gl) throw new Error('Trình duyệt không hỗ trợ WebGL');
      this.gl = gl; this.cache = new Map();
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const pr = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
      this.prog = pr(VS, FS); this.lprog = pr(LVS, LFS); this.sprog = pr(SVS, SFS);
      const loc = (p, n) => gl.getUniformLocation(p, n);
      this.su = { VP: loc(this.sprog, 'uVP'), M: loc(this.sprog, 'uM'), L: loc(this.sprog, 'uL'), Z: loc(this.sprog, 'uZ'), Rect: loc(this.sprog, 'uRect'), A: loc(this.sprog, 'uA') };
      this.sa = gl.getAttribLocation(this.sprog, 'aP');
      // bóng đổ: nút có cast = true (kể cả con) đổ bóng lên các mặt phẳng nhận bóng {z, x0, x1, y0, y1}
      const L = [-0.3, 0.32, 0.9], l = Math.hypot(...L);   // đèn trần hơi lệch về phía sau: bóng ngắn, đổ ra phía người xem
      this.shadow = { on: true, L: L.map(v => v / l), alpha: 0.36, planes: [] };
      this.u = { VP: loc(this.prog, 'uVP'), M: loc(this.prog, 'uM'), C: loc(this.prog, 'uC'), E: loc(this.prog, 'uE'), A: loc(this.prog, 'uA'), S: loc(this.prog, 'uS'), T: loc(this.prog, 'uT'), Eye: loc(this.prog, 'uEye'), Tex: loc(this.prog, 'uTex') };
      this.a = { P: gl.getAttribLocation(this.prog, 'aP'), N: gl.getAttribLocation(this.prog, 'aN'), U: gl.getAttribLocation(this.prog, 'aU') };
      this.la = { P: gl.getAttribLocation(this.lprog, 'aP'), C: gl.getAttribLocation(this.lprog, 'aC') }; this.lu = { VP: loc(this.lprog, 'uVP') };
      this.lbuf = gl.createBuffer(); this.cbuf = gl.createBuffer();
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      this.cam = { target: [80, 40, 40], dist: 1500, yaw: -0.6, pitch: 0.45, fov: 45 * Math.PI / 180 };
      this.root = new Node();
      this.lines = []; // [{pts:[[x,y,z],..], color:[r,g,b], strip}]
      this.scale = 1;  // hệ số độ phân giải (ui.js tự giảm trên máy yếu)
    }
    mesh(g) {
      if (g._buf) return g._buf;
      const gl = this.gl, mk = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d instanceof Float32Array ? d : new Float32Array(d), gl.STATIC_DRAW); return b; };
      if (g.I) {   // lưới có chỉ số đỉnh (mô hình CAD): mảng kiểu sẵn, không sao chép
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.I, gl.STATIC_DRAW);
        g._buf = { p: mk(g.P), n: mk(g.N), u: mk(g.U || new Float32Array(g.P.length / 3 * 2)), ib, count: g.I.length };
      } else g._buf = { p: mk(g.P), n: mk(g.N), u: mk(g.U), count: g.P.length / 3 };
      return g._buf;
    }
    texture(canvas) {
      if (canvas._tex && !canvas._dirty) return canvas._tex;
      const gl = this.gl, t = canvas._tex || gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      canvas._tex = t; canvas._dirty = false; return t;
    }
    eye() { const c = this.cam, cp = Math.cos(c.pitch); return [c.target[0] + c.dist * cp * Math.cos(c.yaw), c.target[1] + c.dist * cp * Math.sin(c.yaw), c.target[2] + c.dist * Math.sin(c.pitch)]; }
    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1) * (this.scale || 1), w = Math.max(1, this.cv.clientWidth * dpr | 0), h = Math.max(1, this.cv.clientHeight * dpr | 0);
      if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    }
    render() {
      this.resize();
      const gl = this.gl; gl.viewport(0, 0, this.cv.width, this.cv.height);
      gl.clearColor(0.83, 0.85, 0.87, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      const e = this.eye();
      this.V = M4.lookAt(e, this.cam.target, [0, 0, 1]);
      this.Pm = M4.persp(this.cam.fov, this.cv.width / this.cv.height, 5, 30000);
      this.VP = M4.mul(this.Pm, this.V);
      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(this.u.VP, false, this.VP); gl.uniform3fv(this.u.Eye, e); gl.uniform1i(this.u.Tex, 0);
      const trans = [], casters = [], sh = this.shadow.on && this.shadow.planes.length;
      const draw = (n, parent, cast) => {
        if (!n.visible) return;
        const W = parent ? M4.mul(parent, n.local()) : n.local(); n.world = W; cast = cast || n.cast;
        if (n.geo) { if (n.alpha < 1) trans.push([n, W]); else { this.drawNode(n, W); if (sh && cast) casters.push([n, W]); } }
        n.children.forEach(c => draw(c, W, cast));
      };
      draw(this.root, null, false);
      if (casters.length) this.drawShadows(casters);
      if (trans.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); trans.forEach(([n, W]) => this.drawNode(n, W)); gl.depthMask(true); gl.disable(gl.BLEND); }
      this.drawLines();
    }
    drawNode(n, W) {
      const gl = this.gl, b = this.mesh(n.geo);
      gl.uniformMatrix4fv(this.u.M, false, W); gl.uniform3fv(this.u.C, n.color); gl.uniform1f(this.u.E, n.emit); gl.uniform1f(this.u.A, n.alpha); gl.uniform1f(this.u.S, n.shine);
      if (n.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture(n.tex)); gl.uniform1f(this.u.T, 1); } else gl.uniform1f(this.u.T, 0);
      if (n.noCull) gl.disable(gl.CULL_FACE);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.enableVertexAttribArray(this.a.P); gl.vertexAttribPointer(this.a.P, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.n); gl.enableVertexAttribArray(this.a.N); gl.vertexAttribPointer(this.a.N, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.u); gl.enableVertexAttribArray(this.a.U); gl.vertexAttribPointer(this.a.U, 2, gl.FLOAT, false, 0, 0);
      if (b.ib) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0); }
      else gl.drawArrays(gl.TRIANGLES, 0, b.count);
      if (n.noCull) gl.enable(gl.CULL_FACE);
    }
    drawShadows(casters) {
      const gl = this.gl, S = this.shadow, u = this.su;
      gl.useProgram(this.sprog); gl.uniformMatrix4fv(u.VP, false, this.VP); gl.uniform3fv(u.L, S.L); gl.uniform1f(u.A, S.alpha);
      for (const k of [this.a.P, this.a.N, this.a.U]) if (k >= 0) gl.disableVertexAttribArray(k);
      gl.enableVertexAttribArray(this.sa);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);   // mỗi điểm ảnh chỉ tối một lần
      gl.disable(gl.CULL_FACE);
      for (const pl of S.planes) {
        gl.uniform1f(u.Z, pl.z + 0.8); gl.uniform4f(u.Rect, pl.x0, pl.y0, pl.x1, pl.y1);
        for (const [n, W] of casters) {
          const b = this.mesh(n.geo);
          gl.uniformMatrix4fv(u.M, false, W);
          gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.vertexAttribPointer(this.sa, 3, gl.FLOAT, false, 0, 0);
          if (b.ib) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0); }
          else gl.drawArrays(gl.TRIANGLES, 0, b.count);
        }
      }
      gl.enable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(this.sa);
      gl.useProgram(this.prog);
    }
    drawLines() {
      if (!this.lines.length) return;
      const gl = this.gl, P = [], C = [];
      for (const l of this.lines) { const pts = l.pts; const segs = l.strip ? pts.length - 1 : pts.length / 2; for (let i = 0; i < segs; i++) { const a = l.strip ? pts[i] : pts[2 * i], b = l.strip ? pts[i + 1] : pts[2 * i + 1]; P.push(...a, ...b); C.push(...(l.colors ? l.colors[i] : l.color), ...(l.colors ? l.colors[i] : l.color)); } }
      if (!P.length) return;
      gl.useProgram(this.lprog); gl.uniformMatrix4fv(this.lu.VP, false, this.VP);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(this.la.P); gl.vertexAttribPointer(this.la.P, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(C), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(this.la.C); gl.vertexAttribPointer(this.la.C, 3, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.LINES, 0, P.length / 3); gl.enable(gl.DEPTH_TEST);
      gl.disableVertexAttribArray(this.la.C);
      gl.useProgram(this.prog);
    }
    // chiếu điểm thế giới -> pixel CSS trên canvas (null nếu sau camera)
    project(p) {
      if (!this.VP) return null; const m = this.VP;
      const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      if (w <= 0) return null;
      return [(x / w * 0.5 + 0.5) * this.cv.clientWidth, (1 - (y / w * 0.5 + 0.5)) * this.cv.clientHeight];
    }
    // điều khiển camera bằng chuột / cảm ứng
    attachControls() {
      const cv = this.cv, c = this.cam; let drag = null; const pts = new Map();
      const pan = (dx, dy) => {
        const k = c.dist * 0.0012, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
        c.target[0] += (sy * dx - cy * Math.sin(c.pitch) * dy) * k; c.target[1] += (-cy * dx - sy * Math.sin(c.pitch) * dy) * k; c.target[2] += Math.cos(c.pitch) * dy * k;
      };
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { b: e.button, shift: e.shiftKey, x: e.clientX, y: e.clientY }; });
      cv.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2) {
          const [a, b] = [...pts.values()], [pa] = [prev];
          const other = [...pts.entries()].find(([id]) => id !== e.pointerId)[1];
          const d0 = Math.hypot(pa[0] - other[0], pa[1] - other[1]), d1 = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (d0 > 0) c.dist = Math.max(150, Math.min(9000, c.dist * d0 / d1));
          pan((e.clientX - prev[0]) / 2, (e.clientY - prev[1]) / 2); return;
        }
        const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
        if (drag && (drag.b === 2 || drag.b === 1 || drag.shift)) pan(dx, dy);
        else { c.yaw -= dx * 0.006; c.pitch = Math.max(-0.2, Math.min(1.5, c.pitch + dy * 0.005)); }
      });
      const up = e => { pts.delete(e.pointerId); if (!pts.size) drag = null; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', e => { e.preventDefault(); c.dist = Math.max(150, Math.min(9000, c.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
    }
  }
  return { M4, Node, Renderer, box, cyl, sphere, plane, rbox };
})();
if (typeof module !== 'undefined') module.exports = GL3D;
