// kin.js — Động học cánh tay MotoMINI (đơn vị mm, độ)
// Kích thước theo catalogue, đối chiếu file CAD STEP của Yaskawa: trục L cao 169 so với mặt đế, S–L lệch 20, L-arm 165,
// U-arm (tới tâm cổ tay) 165, cổ tay–mặt bích 40.
// Hệ tọa độ gốc robot: X hướng ra trước, Y sang trái, Z hướng lên, gốc tại mặt đế.
// Quy ước khớp (độ): S quay quanh Z; L+ nghiêng cánh tay dưới ra trước; U+ nâng cánh tay trên;
// R lăn quanh trục cánh tay trên; B+ gập cổ tay xuống; T xoay mặt bích. Home = tất cả bằng 0.
const Kin = (() => {
  const D1 = 169, A1 = 20, A2 = 165, D4 = 165, D6 = 40;
  const NAMES = ['S', 'L', 'U', 'R', 'B', 'T'];
  const LIM = [[-170, 170], [-85, 90], [-50, 90], [-140, 140], [-30, 210], [-360, 360]];
  const VMAX = [315, 315, 420, 600, 600, 600];            // độ/giây
  const PPD = [34816 / 30, 102400 / 90, 51200 / 90, 10204 / 30, 10204 / 30, 10204 / 30]; // xung/độ
  const RAD = Math.PI / 180;

  // ---- ma trận 3x3, hàng-chính ----
  const mul = (a, b) => {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  };
  const tr = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
  const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const det3 = m => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const norm = a => Math.hypot(a[0], a[1], a[2]);
  // Khung dụng cụ: Z ra khỏi mặt bích (trùng trục x của chuỗi cổ tay)
  const M_TOOL = [0, 0, 1, 0, -1, 0, 1, 0, 0];

  // Euler kiểu Yaskawa: R = Rz(rz)·Ry(ry)·Rx(rx)
  const eulerToR = (rxd, ryd, rzd) => mul(rz(rzd * RAD), mul(ry(ryd * RAD), rx(rxd * RAD)));
  function rToEuler(R) {
    const sy = -R[6];
    let ryv, rxv, rzv;
    if (Math.abs(sy) < 0.99999) {
      ryv = Math.asin(sy);
      rxv = Math.atan2(R[7], R[8]);
      rzv = Math.atan2(R[3], R[0]);
    } else {               // suy biến (Ry = ±90°)
      ryv = Math.sign(sy) * Math.PI / 2;
      rzv = 0;
      rxv = Math.atan2(-R[5], R[4]);
    }
    return [rxv / RAD, ryv / RAD, rzv / RAD];
  }
  // vector quay (trục*góc) của ma trận R
  function rotvec(R) {
    const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2));
    const th = Math.acos(c);
    const v = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
    if (th < 1e-9) return [v[0] / 2, v[1] / 2, v[2] / 2];
    if (Math.PI - th < 1e-6) {          // gần 180°
      const x = Math.sqrt(Math.max(0, (R[0] + 1) / 2)), y = Math.sqrt(Math.max(0, (R[4] + 1) / 2)), z = Math.sqrt(Math.max(0, (R[8] + 1) / 2));
      const ax = [x, R[1] >= 0 ? y : -y, R[2] >= 0 ? z : -z];
      return scl(ax, th / (norm(ax) || 1));
    }
    return scl(v, th / (2 * Math.sin(th)));
  }
  function axisAngle(ax, th) {
    const n = norm(ax); if (n < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const [x, y, z] = scl(ax, 1 / n), c = Math.cos(th), s = Math.sin(th), t = 1 - c;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }
  // nội suy hướng (slerp bằng vector quay)
  function slerpR(Ra, Rb, u) {
    const rv = rotvec(mul(Rb, tr(Ra)));
    const th = norm(rv);
    return mul(axisAngle(rv, th * u), Ra);
  }

  // FK: trả về toàn bộ khung trung gian (để vẽ) và pose TCP
  // tool = { z: chiều dài dụng cụ theo trục Z dụng cụ (mm) }
  function fk(q, tool = { z: 0 }) {
    const [S, L, U, R, B, T] = q.map(v => v * RAD);
    const e = U - L;                                   // góc nâng cánh tay trên so với phương ngang
    const Rs = rz(S);
    const shoulder = mv(Rs, [A1, 0, D1]);
    const elbow = mv(Rs, [A1 + A2 * Math.sin(L), 0, D1 + A2 * Math.cos(L)]);
    const wrist = mv(Rs, [A1 + A2 * Math.sin(L) + D4 * Math.cos(e), 0, D1 + A2 * Math.cos(L) + D4 * Math.sin(e)]);
    const Rarm = mul(Rs, ry(-e));
    const Rr = mul(Rarm, rx(R));
    const Rb = mul(Rr, ry(B));
    const Rw = mul(Rb, rx(T));
    const flange = add(wrist, scl([Rw[0], Rw[3], Rw[6]], D6));
    const Rt = mul(Rw, M_TOOL);
    const tcp = add(flange, mv(Rt, [tool.x || 0, tool.y || 0, tool.z || 0]));
    return { shoulder, elbow, wrist, flange, tcp, R: Rt, frames: { Rs, Rarm, Rr, Rb, Rw } };
  }
  const pose = (q, tool) => { const f = fk(q, tool); return { p: f.tcp, R: f.R }; };
  // pose -> [X,Y,Z,Rx,Ry,Rz]
  const poseToXYZ = P => [...P.p, ...rToEuler(P.R)];
  const xyzToPose = v => ({ p: [v[0], v[1], v[2]], R: eulerToR(v[3], v[4], v[5]) });

  const clampQ = q => q.map((v, i) => Math.max(LIM[i][0], Math.min(LIM[i][1], v)));
  const inLimits = (q, tol = 1e-6) => q.every((v, i) => v >= LIM[i][0] - tol && v <= LIM[i][1] + tol);

  // ---- giải hệ tuyến tính nhỏ (Gauss) ----
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c] || 1e-12;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / (M[i][i] || 1e-12));
  }
  const ROT_W = 150; // trọng số sai số hướng (mm/rad)
  function poseErr(cur, tgt) {
    const dp = sub(tgt.p, cur.p);
    const dr = rotvec(mul(tgt.R, tr(cur.R)));
    return [...dp, ...scl(dr, ROT_W)];
  }
  // IK số: bình phương tối thiểu tắt dần (DLS), xuất phát từ q0.
  function ik(target, q0, tool, opt = {}) {
    let q = clampQ(q0.slice());
    const iters = opt.iters || 60, h = 1e-3;
    let err = poseErr(pose(q, tool), target), en = Math.hypot(...err);
    for (let it = 0; it < iters && en > (opt.tol || 0.005); it++) {
      const J = [[], [], [], [], [], []];
      for (let j = 0; j < 6; j++) {
        const qp = q.slice(); qp[j] += h;
        const ej = poseErr(pose(qp, tool), target);
        for (let i = 0; i < 6; i++) J[i][j] = (err[i] - ej[i]) / h;   // d(pose)/dq
      }
      const lam = Math.min(5, 0.01 + en * 0.002);
      const JJt = J.map((ri, i) => J.map((rk, k) => ri.reduce((s, v, j) => s + v * rk[j], 0) + (i === k ? lam * lam : 0)));
      const y = solve(JJt, err);
      let dq = [0, 1, 2, 3, 4, 5].map(j => J.reduce((s, r, i) => s + r[j] * y[i], 0));
      const mx = Math.max(...dq.map(Math.abs));
      if (mx > 10) dq = dq.map(v => v * 10 / mx);           // giới hạn bước 10°
      const qn = clampQ(q.map((v, j) => v + dq[j]));
      const en2 = Math.hypot(...poseErr(pose(qn, tool), target));
      if (en2 > en && mx < 1e-6) break;
      q = qn; err = poseErr(pose(q, tool), target); en = Math.hypot(...err);
    }
    const posErr = Math.hypot(err[0], err[1], err[2]), rotErr = Math.hypot(err[3], err[4], err[5]) / ROT_W / RAD;
    return { q, ok: posErr < 0.05 && rotErr < 0.05, posErr, rotErr };
  }

  const toPulse = q => q.map((v, i) => Math.round(v * PPD[i]));
  const fromPulse = p => p.map((v, i) => v / PPD[i]);

  return {
    D1, A1, A2, D4, D6, NAMES, LIM, VMAX, PPD, RAD,
    mul, tr, mv, rx, ry, rz, add, sub, scl, cross, det3, norm, eulerToR, rToEuler, rotvec, axisAngle, slerpR,
    fk, pose, poseToXYZ, xyzToPose, ik, clampQ, inLimits, toPulse, fromPulse,
  };
})();
if (typeof module !== 'undefined') module.exports = Kin;
