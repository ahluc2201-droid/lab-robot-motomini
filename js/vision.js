// vision.js — Camera ảo nhìn xuống bàn (Bài 5): dựng ảnh, tách vật theo độ bão hòa màu, tìm tâm + góc nghiêng,
// hiệu chuẩn ảnh → robot bằng phép biến đổi affine (bình phương tối thiểu). Logic thuần, không dùng DOM.
const Vision = (() => {
  const RAD = Math.PI / 180;
  // Camera lắp cố định phía trên palette, trục quang hướng thẳng xuống. Lắp lệch 2.5° quanh trục đứng và tâm ảnh
  // không trùng tâm cảm biến — sinh viên phải hiệu chuẩn, không đọc thẳng được tọa độ.
  const CAM = { W: 320, H: 240, f: 822, cu: 163.5, cv: 116.5, pos: [170, -175, 620], yaw: 2.5 };
  // màu vật (trùng scene.js) và tên màu tiếng Việt
  const COLORS = [[0.78, 0.25, 0.2], [0.92, 0.66, 0.15], [0.16, 0.55, 0.6], [0.45, 0.35, 0.7], [0.4, 0.62, 0.25]];
  const COLOR_NAMES = ['đỏ', 'vàng', 'xanh ngọc', 'tím', 'xanh lá'];
  const BW = 25;                                  // cạnh vật (mm)
  const EXPECT = (BW * CAM.f / (CAM.pos[2] - 28)) ** 2;   // diện tích ảnh của một vật nằm trên palette (≈ 1205 px)
  const axes = () => { const c = Math.cos(CAM.yaw * RAD), s = Math.sin(CAM.yaw * RAD); return { xc: [c, s], yc: [s, -c] }; };

  // điểm thế giới → điểm ảnh (u sang phải, v xuống dưới); null nếu ở sau camera
  function project(p) {
    const { xc, yc } = axes(), dx = p[0] - CAM.pos[0], dy = p[1] - CAM.pos[1], zc = CAM.pos[2] - p[2];
    if (zc < 1) return null;
    return [CAM.cu + CAM.f * (dx * xc[0] + dy * xc[1]) / zc, CAM.cv + CAM.f * (dx * yc[0] + dy * yc[1]) / zc];
  }
  // điểm ảnh → điểm trên mặt phẳng nằm ngang z = h
  function backProject(u, v, h) {
    const { xc, yc } = axes(), zc = CAM.pos[2] - h, a = (u - CAM.cu) * zc / CAM.f, b = (v - CAM.cv) * zc / CAM.f;
    return [CAM.pos[0] + a * xc[0] + b * yc[0], CAM.pos[1] + a * xc[1] + b * yc[1]];
  }
  // nhiễu giả ngẫu nhiên cố định theo điểm ảnh + số khung (để ảnh "sống" nhưng kiểm thử lặp lại được)
  const hash = (i, k) => { let x = (i * 374761393 + k * 668265263) | 0; x = (x ^ (x >>> 13)) * 1274126177 | 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

  // Dựng ảnh RGBA. scene = { blocks:[{x,y,z,yaw,color}], palette:{x0,x1,y0,y1,top,cells}, occluders:[[p,q,r,rgb]], frame, light }
  function render(scene) {
    const { W, H } = CAM, img = new Uint8ClampedArray(W * H * 4), pal = scene.palette, fr = scene.frame || 0, light = scene.light ?? 1;
    const blocks = (scene.blocks || []).map(b => {
      const o = { ...b, top: b.z + 20, c: Math.cos(-b.yaw), s: Math.sin(-b.yaw) }, pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => project([b.x + i * 18, b.y + j * 18, o.top]));
      o.bb = pts.every(Boolean) ? [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))] : [-1e9, -1e9, 1e9, 1e9];
      return o;
    }).sort((a, b) => b.top - a.top);
    // bóng của các khâu robot: chiếu đoạn thẳng lên ảnh, bán kính theo phối cảnh
    const occ = (scene.occluders || []).map(([p, q, r, rgb]) => { const a = project(p), b = project(q); if (!a || !b) return null; const ra = r * CAM.f / (CAM.pos[2] - p[2]), rb = r * CAM.f / (CAM.pos[2] - q[2]); return { a, b, ra, rb, rgb }; }).filter(Boolean);
    const cells = pal && pal.cells ? Object.values(pal.cells) : [];
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
      const i = v * W + u, uc = u + 0.5, vc = v + 0.5;
      let col = null;
      for (const o of occ) {                       // robot che khuất (ở trên cùng)
        const dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1], L = dx * dx + dy * dy;
        let t = L > 1e-9 ? ((uc - o.a[0]) * dx + (vc - o.a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(uc - o.a[0] - t * dx, vc - o.a[1] - t * dy);
        if (d < o.ra + (o.rb - o.ra) * t) { col = o.rgb.map(c => c * (0.85 + 0.15 * (1 - d / (o.ra + 1e-9)))); break; }
      }
      if (!col) for (const b of blocks) {
        if (uc < b.bb[0] || uc > b.bb[2] || vc < b.bb[1] || vc > b.bb[3]) continue;
        const p = backProject(uc, vc, b.top), dx = p[0] - b.x, dy = p[1] - b.y;
        const lx = dx * b.c - dy * b.s, ly = dx * b.s + dy * b.c;
        if (Math.abs(lx) < BW / 2 && Math.abs(ly) < BW / 2) {
          const edge = Math.min(BW / 2 - Math.abs(lx), BW / 2 - Math.abs(ly)) < 0.9 ? 0.8 : 0.97;   // mép vát hơi tối
          col = COLORS[b.color % COLORS.length].map(c => c * edge); break;
        }
      }
      if (!col) {
        const p = backProject(uc, vc, pal ? pal.top : 0);
        if (pal && p[0] > pal.x0 && p[0] < pal.x1 && p[1] > pal.y0 && p[1] < pal.y1) {
          col = [0.91, 0.89, 0.85];
          for (const [cx, cy] of cells) { const ex = Math.abs(Math.abs(p[0] - cx) - 17), ey = Math.abs(Math.abs(p[1] - cy) - 17);
            if ((ex < 0.8 && Math.abs(p[1] - cy) < 17.8) || (ey < 0.8 && Math.abs(p[0] - cx) < 17.8)) { col = [0.25, 0.25, 0.26]; break; } }
        } else { const q = backProject(uc, vc, 0); col = [0.78, 0.79, 0.8]; if (Math.abs(q[0] - 220) < 41 && q[1] > -92) col = [0.66, 0.68, 0.7]; }
      }
      // độ rọi giảm dần ra mép ảnh + nhiễu cảm biến
      const r2 = ((uc - W / 2) ** 2 + (vc - H / 2) ** 2) / (W * W / 4), vig = light * (1 - 0.18 * r2), n = (hash(i, fr) - 0.5) * 14;
      img[i * 4] = col[0] * 255 * vig + n; img[i * 4 + 1] = col[1] * 255 * vig + n; img[i * 4 + 2] = col[2] * 255 * vig + n; img[i * 4 + 3] = 255;
    }
    return { W, H, data: img };
  }

  // độ bão hòa (0..255) của một điểm ảnh — vật có màu, palette / bàn / thân robot gần như xám
  const sat = (d, k) => { const r = d[k], g = d[k + 1], b = d[k + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx < 30 ? 0 : (mx - mn) * 255 / mx; };
  function mask(img, thr) { const { W, H, data } = img, m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = sat(data, i * 4) > thr ? 1 : 0; return m; }

  // Tách vùng liên thông 4 lân cận, tính diện tích, tâm (moment bậc 1) và góc nghiêng.
  // Hình vuông có moment bậc 2 như nhau theo mọi hướng → dùng moment bậc 4: Σ (du + i·dv)^4 có pha = 4 × (góc cạnh) + 180°.
  function detect(img, opt = {}) {
    const thr = opt.thr ?? 90, minArea = opt.minArea ?? 200, maxArea = opt.maxArea ?? Math.round(1.5 * EXPECT);
    const { W, H, data } = img, m = mask(img, thr), lab = new Int32Array(W * H), blobs = [];
    let id = 0; const st = [];
    for (let s = 0; s < W * H; s++) {
      if (!m[s] || lab[s]) continue;
      id++; lab[s] = id; st.push(s);
      const px = [];
      while (st.length) {
        const k = st.pop(); px.push(k); const u = k % W, v = (k - u) / W;
        if (u > 0 && m[k - 1] && !lab[k - 1]) { lab[k - 1] = id; st.push(k - 1); }
        if (u < W - 1 && m[k + 1] && !lab[k + 1]) { lab[k + 1] = id; st.push(k + 1); }
        if (v > 0 && m[k - W] && !lab[k - W]) { lab[k - W] = id; st.push(k - W); }
        if (v < H - 1 && m[k + W] && !lab[k + W]) { lab[k + W] = id; st.push(k + W); }
      }
      let su = 0, sv = 0, u0 = W, u1 = 0, v0 = H, v1 = 0, rr = 0, gg = 0, bb = 0;
      for (const k of px) { const u = k % W, v = (k - u) / W; su += u + 0.5; sv += v + 0.5; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); rr += data[k * 4]; gg += data[k * 4 + 1]; bb += data[k * 4 + 2]; }
      const n = px.length, cu = su / n, cv = sv / n;
      let re = 0, im = 0;
      for (const k of px) { const u = k % W, v = (k - u) / W, du = u + 0.5 - cu, dv = v + 0.5 - cv, a = du * du - dv * dv, b = 2 * du * dv; re += a * a - b * b; im += 2 * a * b; }
      let ang = (Math.atan2(im, re) - Math.PI) / 4 / RAD; ang = norm90(ang);
      const rgb = [rr / n / 255, gg / n / 255, bb / n / 255], cmx = Math.max(...rgb) || 1, rgbN = rgb.map(c => c / cmx);
      let ci = 0, cd = Infinity; COLORS.forEach((c, j) => { const m2 = Math.max(...c), d = c.reduce((s, x, q) => s + (x / m2 - rgbN[q]) ** 2, 0); if (d < cd) { cd = d; ci = j; } });
      const border = u0 === 0 || v0 === 0 || u1 === W - 1 || v1 === H - 1;
      const why = n < minArea ? 'nhỏ (nhiễu)' : border ? 'chạm mép ảnh' : n > maxArea ? 'quá lớn (hai vật dính nhau?)' : null;
      blobs.push({ id, area: n, u: cu, v: cv, ang, bbox: [u0, v0, u1, v1], color: ci, colorName: COLOR_NAMES[ci], ok: !why, why });
    }
    const good = blobs.filter(b => b.ok).sort((a, b) => a.u - b.u || a.v - b.v);
    good.forEach((b, i) => { b.no = i + 1; });
    return { blobs, good, mask: m, labels: lab, thr, minArea };
  }
  // đưa góc về (−45°, 45°] — vật vuông giống nhau sau mỗi 90°
  function norm90(a) { a = ((a + 45) % 90 + 90) % 90 - 45; return a <= -45 + 1e-9 ? a + 90 : a; }

  // Hiệu chuẩn: X = a·u + b·v + c ; Y = d·u + e·v + f (cần ≥ 3 cặp điểm không thẳng hàng)
  function calibrate(pairs) {
    if (!pairs || pairs.length < 3) return { err: `Cần ít nhất 3 cặp điểm (hiện có ${pairs ? pairs.length : 0})` };
    const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    for (const p of pairs) { const r = [p.u, p.v, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) S[i][j] += r[i] * r[j]; bx[i] += r[i] * p.x; by[i] += r[i] * p.y; } }
    const det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det3(S), n = pairs.length;
    // độ "trải rộng" của các điểm ảnh: diện tích tam giác lớn nhất phải đủ lớn
    let spread = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) { const P = pairs; spread = Math.max(spread, Math.abs((P[j].u - P[i].u) * (P[k].v - P[i].v) - (P[k].u - P[i].u) * (P[j].v - P[i].v)) / 2); }
    if (Math.abs(D) < 1e-6 || spread < 400) return { err: 'Các điểm gần như thẳng hàng hoặc quá sát nhau — chọn vật ở các góc khác nhau của ảnh' };
    const cramer = b => [0, 1, 2].map(c => det3(S.map((row, i) => row.map((v, j) => (j === c ? b[i] : v)))) / D);
    const [a, b, c] = cramer(bx), [d, e, f] = cramer(by), cal = { a, b, c, d, e, f, n };
    cal.res = pairs.map(p => { const [x, y] = toRobot(cal, p.u, p.v); return Math.hypot(x - p.x, y - p.y); });
    cal.rms = Math.sqrt(cal.res.reduce((s, r) => s + r * r, 0) / n);
    const dt = a * e - b * d; cal.scale = Math.sqrt(Math.abs(dt)); cal.mirror = dt < 0;
    cal.rot = Math.atan2(d, a) / RAD;                 // hướng trục u của ảnh trong hệ robot
    return cal;
  }
  const toRobot = (cal, u, v) => [cal.a * u + cal.b * v + cal.c, cal.d * u + cal.e * v + cal.f];
  // góc trong ảnh (đo từ trục u về phía trục v) → góc Rz trong hệ robot, đưa về (−45°, 45°]
  function angleToRobot(cal, angDeg) {
    const c = Math.cos(angDeg * RAD), s = Math.sin(angDeg * RAD);
    return norm90(Math.atan2(cal.d * c + cal.e * s, cal.a * c + cal.b * s) / RAD);
  }
  return { CAM, EXPECT, COLORS, COLOR_NAMES, BW, project, backProject, render, mask, detect, calibrate, toRobot, angleToRobot, norm90, sat };
})();
if (typeof module !== 'undefined') module.exports = Vision;
