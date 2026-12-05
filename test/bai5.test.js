// Kiểm thử Bài 5: camera ảo, tìm tâm/góc, hiệu chuẩn ảnh → robot, gắp bù góc theo kết quả camera
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js'); global.Vision = require('../js/vision.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js');
const V = global.Vision, K = global.Kin;
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const run = (S, sec) => { for (let t = 0; t < sec; t += 0.01) S.step(0.01); };
const PAL = Lab.GEO.palette;

console.log('— Mô hình camera');
const w = [150, -160, 28], uv = V.project(w), back = V.backProject(uv[0], uv[1], 28);
ok(Math.hypot(back[0] - w[0], back[1] - w[1]) < 1e-9, `Chiếu điểm → ảnh → ngược lại về đúng điểm (u ${uv[0].toFixed(1)}, v ${uv[1].toFixed(1)})`);
ok(['x0', 'x1'].every(k => ['y0', 'y1'].every(j => { const p = V.project([PAL[k], PAL[j], PAL.top]); return p[0] > 0 && p[0] < V.CAM.W && p[1] > 0 && p[1] < V.CAM.H; })), 'Cả palette nằm trong khung hình');
ok(Lab.B5.tray.every(t => { const p = V.project([t[0], t[1] - 12.5, 20]); return p[1] < 0 || p[0] < 0 || p[0] > V.CAM.W || p[1] > V.CAM.H; }), 'Khay đích nằm ngoài khung hình (vật đã xếp không bị chụp lại)');
ok(V.norm90(46) === -44 && V.norm90(-45) === 45 && V.norm90(135) === 45 && V.norm90(-90) === 0, 'Đưa góc vật vuông về (−45°, 45°]');

console.log('— Tìm tâm và góc (40 ảnh ngẫu nhiên)');
let maxC = 0, maxA = 0, found = 0;
for (let t = 1; t <= 40; t++) {
  const S = new Lab.Sim(); S.b5seed = t; S.reset('bai5');
  const L = S.camSnap(); found += L.det.good.length;
  for (const g of L.det.good) {
    const b = S.blocks.reduce((m, b) => { const p = V.project([b.x, b.y, b.z + 20]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); return d < m.d ? { d, b } : m; }, { d: 1e9 });
    maxC = Math.max(maxC, b.d);
    // góc trong ảnh so với góc thật chiếu vào ảnh
    const p0 = V.project([b.b.x, b.b.y, 28]), p1 = V.project([b.b.x + 10 * Math.cos(b.b.yaw), b.b.y + 10 * Math.sin(b.b.yaw), 28]);
    maxA = Math.max(maxA, Math.abs(V.norm90(Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI - g.ang)));
  }
}
ok(found === 160, `Tìm thấy ${found}/160 vật`);
ok(maxC < 0.5, `Sai số tâm lớn nhất ${maxC.toFixed(3)} px`);
ok(maxA < 1.5, `Sai số góc lớn nhất ${maxA.toFixed(2)}°`);
{ const S = new Lab.Sim(); S.b5seed = 3; S.reset('bai5'); S.cam.thr = 250; ok(S.camSnap().det.good.length === 0, 'Ngưỡng bão hòa quá cao → không tách được vật');
  S.cam.thr = 90; [[120, -150], [145, -150], [210, -140], [200, -200]].forEach(([x, y], k) => Object.assign(S.blocks[k], { x, y, yaw: 0 }));
  const d = S.camSnap().det; ok(d.good.length === 2 && d.blobs.some(b => /dính/.test(b.why || '')), 'Hai vật sát nhau → một vùng "quá lớn", bị loại'); }

console.log('— Hiệu chuẩn ảnh → robot');
ok(!!V.calibrate([{ u: 0, v: 0, x: 0, y: 0 }, { u: 10, v: 0, x: 1, y: 0 }]).err, 'Ít hơn 3 cặp → báo lỗi');
ok(/thẳng hàng/.test(V.calibrate([{ u: 0, v: 0, x: 0, y: 0 }, { u: 50, v: 50, x: 5, y: 5 }, { u: 100, v: 100, x: 10, y: 10 }]).err || ''), 'Ba điểm thẳng hàng → báo lỗi');
let S = new Lab.Sim(); S.b5seed = 5; S.reset('bai5');
const L = S.camSnap();
// cách sinh viên làm: chọn vật trong ảnh, JOG TCP tới tâm vật (giả lập: lấy tâm thật ± 0.3 mm), ghép cặp
S.cam.pairs = L.det.good.map((g, i) => { const b = S.blocks.reduce((m, b) => { const p = V.project([b.x, b.y, 28]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); return d < m.d ? { d, b } : m; }, { d: 1e9 }).b; return { u: g.u, v: g.v, x: b.x + (i % 2 ? 0.3 : -0.3), y: b.y }; });
const cal = S.cam.cal = V.calibrate(S.cam.pairs);
ok(!cal.err && cal.rms < 0.5, `Hiệu chuẩn từ ${S.cam.pairs.length} cặp: RMS ${cal.rms.toFixed(2)} mm, tỉ lệ ${cal.scale.toFixed(3)} mm/px, xoay ${cal.rot.toFixed(1)}°`);
ok(Math.abs(cal.scale - 0.72) < 0.02 && cal.mirror, 'Tỉ lệ ≈ 0.72 mm/px, ảnh bị lật (trục v hướng xuống)');
const chk = V.toRobot(cal, ...V.project([200, -200, 28]));
ok(Math.hypot(chk[0] - 200, chk[1] + 200) < 1, `Điểm kiểm tra (200, −200) → (${chk.map(v => v.toFixed(2)).join(', ')})`);

console.log('— Dây nối robot ↔ camera');
S.withRobot(S.robots[0], () => { S.setOut(14, 1); });
ok(S.camRt.busy > 0 && S.withRobot(S.robots[0], () => S.robotIn(14)) === 0, 'Cạnh lên OUT#14 → camera bận, IN#14 = OFF');
run(S, 0.2);
const P50 = S.robots[0].P[50];
ok(S.withRobot(S.robots[0], () => S.robotIn(14)) === 1 && S.robots[0].vars.B050 === 4 && P50 && Math.abs(P50.xyz[2] - 28) < 1e-9, `Sau ${Lab.B5.delay * 1000} ms: IN#14 = ON, B050 = ${S.robots[0].vars.B050}, P050 = ${P50 && P50.xyz.map(v => v.toFixed(1)).join(', ')}`);
S.withRobot(S.robots[0], () => S.setOut(14, 0));
{ const S2 = new Lab.Sim(); S2.reset('bai5'); S2.withRobot(S2.robots[0], () => S2.setOut(14, 1)); run(S2, 0.2); ok(S2.robots[0].vars.B050 === 0, 'Chưa hiệu chuẩn → B050 = 0 (robot không nhận tọa độ)'); }

console.log('— Kịch bản mẫu YC 3: gắp bù góc, xếp thẳng hàng vào khay');
function full(seed, jobs = Ex.bai5Jobs) {
  const S = new Lab.Sim(); S.b5seed = seed; S.reset('bai5');
  const L0 = S.camSnap();
  S.cam.pairs = L0.det.good.map(g => { const b = S.blocks.reduce((m, b) => { const p = V.project([b.x, b.y, 28]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); return d < m.d ? { d, b } : m; }, { d: 1e9 }).b; return { u: g.u, v: g.v, x: b.x, y: b.y }; });
  S.cam.cal = V.calibrate(S.cam.pairs);
  S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
  for (const [n, xyz] of Object.entries(Ex.bai5Points)) S.setP(+n, xyz);
  for (const [n, xyz] of Object.entries(Ex.bai5Offsets)) S.P[n] = { xyz: xyz.slice(), q: null };
  S.jobs = { ...jobs }; S.job = 'MAIN';
  S.setMode('PLAY'); S.servoReady(); S.start();
  run(S, 90);
  return S;
}
for (const seed of [1, 2, 7]) {
  const S = full(seed), r = S.b5Result();
  ok(r.inTray === 4 && r.aligned === 4 && r.left === 0, `Bộ vật #${seed}: ${r.inTray}/4 vật trong khay, ${r.aligned} vật thẳng hàng (lệch góc lớn nhất ${r.maxYaw.toFixed(2)}°, lệch tâm ${r.maxErr.toFixed(2)} mm)`);
  ok(S.runner.state === 'done' && !S.alarms.length && S.camRt.count === 5, `Job chạy xong, không alarm, chụp ${S.camRt.count} lần`);
}
{
  // bỏ bù góc: đặt Rz của điểm gắp về 0 bằng cách trừ đi phần góc
  const S = new Lab.Sim(); S.b5seed = 2; S.reset('bai5');
  const r0 = S.blocks.filter(b => Math.abs(V.norm90(b.yaw * 180 / Math.PI)) > 3).length;
  ok(r0 >= 2, `Có ${r0} vật nghiêng > 3° ban đầu — không bù góc thì không thể xếp thẳng hàng`); }

console.log('— Đổi cảnh / xáo vật khi job đang chạy');
{
  // chạy tới lúc robot đang hút vật hoặc đang chờ camera, rồi "Xáo vật mới" (= đặt lại cảnh Bài 5 với bộ vật khác)
  const S = full(4);                     // lấy hiệu chuẩn + điểm đã dạy từ một lần chạy đầy đủ
  const T = new Lab.Sim(); T.b5seed = 4; T.reset('bai5');
  Object.assign(T.cam, S.cam); T.robots[0].P = S.robots[0].P;
  T.jobs = { ...Ex.bai5Jobs }; T.job = 'MAIN'; T.setMode('PLAY'); T.servoReady(); T.start();
  let t = 0; while (!T.robots[0].held && t < 30) { T.step(0.01); t += 0.01; }
  ok(!!T.robots[0].held && T.robots[0].out[1] === 1, `Sau ${t.toFixed(1)} s robot đang hút vật`);
  T.b5seed = 9; T.setScene('bai5');
  ok(T.runner.state === 'idle' && !T.motion && !T.robots[0].held && T.robots[0].out[1] === 0 && T.blocks.every(b => b.on !== 'tool'), 'Đổi cảnh: job dừng, nam châm tắt, không còn vật "treo" trên dụng cụ');
  run(T, 2); ok(T.alarms.length === 0, 'Không phát sinh alarm sau khi đổi cảnh');
  T.start(); run(T, 90); const r = T.b5Result();
  ok(T.runner.state === 'done' && r.inTray === 4 && r.aligned === 4, `START lại trên bộ vật mới: ${r.inTray}/4 vật vào khay, ${r.aligned} thẳng hàng`);
  // PULSE OT#14 đang dở khi đổi cảnh → không bị kẹt ở ON
  const U = new Lab.Sim(); U.reset('bai5'); U.withRobot(U.robots[0], () => U.hostApi().pulseOut(14, 0.5));
  U.setScene('bai5'); run(U, 0.2); ok(U.robots[0].out[14] === 0 && U.camRt.busy === 0, 'Xung OUT#14 đang dở được kết thúc khi đổi cảnh');
}

console.log('— Lưu / nạp');
S = full(2); const snap = JSON.parse(JSON.stringify(S.snapshot())); const S3 = new Lab.Sim(); S3.restore(snap);
ok(S3.cam.pairs.length === 4 && S3.cam.cal && Math.abs(S3.cam.cal.rms - S.cam.cal.rms) < 1e-9 && S3.b5seed === 2, 'Lưu cặp điểm hiệu chuẩn, ngưỡng, bộ vật');

console.log('— Phương án camera trên máy tính (Ethernet 0x7F + job PCPICK)');
{ const Y = require('../js/yerc.js'); const S = new Lab.Sim(); S.b5seed = 3; S.reset('bai5');
  const L = S.camSnap(); S.cam.pairs = L.det.good.map(g => { let m = null, md = 12; for (const b of S.blocks) { const p = V.project([b.x, b.y, b.z + Lab.BLOCK.h]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); if (d < md) { md = d; m = b; } } return m && { u: g.u, v: g.v, x: m.x, y: m.y }; }).filter(Boolean); S.cam.cal = V.calibrate(S.cam.pairs);
  S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, x] of Object.entries(Ex.bai5Points)) S.setP(+n, x); for (const [n, x] of Object.entries(Ex.bai5Offsets)) S.P[n] = { xyz: x.slice(), q: null };
  S.jobs = { ...S.jobs, PCPICK: Ex.bai5PcJob }; S.setMode('REMOTE');
  const rq = f => { const r = S.udpSend(Lab.NET.pc, S.net.robotIp, 10040, Y.request(f)); return r && Y.parseResponse(r); };
  ok(!Inform.compileJob('PCPICK', Ex.bai5PcJob).errors.length, 'Job PCPICK biên dịch không lỗi');
  ok(rq(Y.frames.writeP(40, [0, 0, 0, 0, 0, 0])).ok && rq(Y.frames.servo(true)).ok, 'Máy tính đặt P040 = 0 và bật servo (REMOTE)');
  let rounds = 0;
  for (let k = 0; k < 6; k++) { const o = S.camSnap().det.good[0]; if (!o) break; rounds++;
    rq(Y.frames.writeP(50, [o.x, o.y, S.cam.zPick, 180, 0, o.rz])); rq(Y.frames.selectJob('PCPICK')); rq(Y.frames.start());
    for (let i = 0; i < 3000; i++) { S.step(0.01); if (S.runner.state !== 'run' && i > 5) break; } }
  const r = S.b5Result(); ok(rounds === 4 && r.inTray === 4 && r.aligned === 4 && !S.alarms.length, `Máy tính xử lý ảnh + gửi P050 bốn lần: ${r.inTray}/4 vật trong khay, ${r.aligned}/4 thẳng hàng, ${S.alarms.length} alarm`); }
console.log(fails ? `\n${fails} kiểm thử THẤT BẠI` : '\nTất cả kiểm thử Bài 5 đều qua');
process.exitCode = fails ? 1 : 0;
