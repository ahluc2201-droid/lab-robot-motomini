// Kiểm thử Bài 8: xếp pallet 2×3 từ băng tải có máy cấp phôi — job mẫu xếp đủ 6 ô, đo thời gian chu kỳ
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
function setup(jobs = Ex.bai8Jobs, offsets = Ex.bai8Offsets) {
  const S = new Lab.Sim(); S.setScene('bai8');
  S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
  for (const [n, xyz] of Object.entries(Ex.bai8Points)) S.setP(+n, xyz);
  for (const [n, xyz] of Object.entries(offsets)) S.P[n] = { xyz: xyz.slice(), q: null };
  S.jobs = { ...jobs }; S.job = 'MAIN'; S.ladder.load(Ex.bai8Ladder);
  S.setMode('PLAY'); S.servoReady(); S.start();
  S.panel.btn[0] = 1; for (let t = 0; t < 0.1; t += 0.01) S.step(0.01); S.panel.btn[0] = 0;
  return S;
}
const run = (S, sec, until) => { for (let t = 0; t < sec; t += 0.01) { S.step(0.01); if (until && until(S)) break; } };

console.log('— Cảnh Bài 8');
let S = new Lab.Sim(); S.setScene('bai8');
ok(S.blocks.length === 2 && S.blocks.every(b => b.on === 'belt') && S.b8.fed === 2, 'Ban đầu 2 vật trên băng tải, máy cấp phôi đã cấp 2');
ok(S.b8Result().filled === 0 && S.b8Result().total === 6, 'Pallet trống, cần 6 vật');
const c = Inform.compileJob('MAIN', Ex.bai8Jobs.MAIN); ok(!c.errors.length, 'Job mẫu biên dịch không lỗi' + (c.errors.length ? ': ' + c.errors.map(e => e.line + ' ' + e.msg).join('; ') : ''));

console.log('— Job mẫu');
S = setup(); run(S, 150, s => s.runner.state !== 'run');
let r = S.b8Result();
ok(r.ok === 6 && r.filled === 6 && r.stray === 0, `Xếp đủ ${r.ok}/6 ô đúng vị trí (sai lệch lớn nhất ${r.maxErr.toFixed(2)} mm), không vật lạc`);
ok(S.b8.fed === 6 && S.blocks.length === 6, `Máy cấp phôi dừng sau đúng 6 vật (đã cấp ${S.b8.fed})`);
ok(S.runner.state === 'done' && !S.alarms.length, `Job chạy xong, không alarm (${S.runner.state}${S.alarms.length ? ': ' + S.alarms.map(a => a.msg).join('; ') : ''})`);
ok(r.cycle > 0.5 && r.cycle < r.target, `Thời gian chu kỳ trung bình ${r.cycle.toFixed(2)} s/vật (mục tiêu < ${r.target} s)`);
ok(S.blocks.every(b => b.on !== 'belt'), 'Băng tải trống khi xong');

console.log('— Lỗi thường gặp');
const neg = { ...Ex.bai8Offsets, 39: Ex.bai8Offsets[39].map(v => -v) };
S = setup(Ex.bai8Jobs, neg); run(S, 150, s => s.runner.state !== 'run'); r = S.b8Result();
ok(r.ok < 6, `P039 sai dấu (dịch −40 mm) → không xếp đúng lưới: ${r.ok}/6 ô đúng, ${r.stray} vật lạc / ${S.alarms.length} alarm`);
const noRow = { MAIN: Ex.bai8Jobs.MAIN.replace('  ADD P040 P037\n', '') };
S = setup(noRow); run(S, 150, s => s.runner.state !== 'run'); r = S.b8Result();
ok(r.ok < 6, `Quên cộng P037 khi sang hàng → hàng 2 đè lên hàng 1: ${r.ok}/6 ô đúng, ${S.alarms.length} alarm`);

{ const T = new Lab.Sim(); T.setScene('bai8'); const [a, b] = T.blocks, c0 = Lab.B8.cells[0], c1 = Lab.B8.cells[1], top = Lab.GEO.palette.top;
  Object.assign(a, { x: c0[0], y: c0[1], z: top + 3, on: 'tool' }); T.drop(a);
  Object.assign(b, { x: c0[0] + 1, y: c0[1], z: top + Lab.BLOCK.h + 3, on: 'tool' }); T.drop(b);
  const n1 = T.b8.places.length; Object.assign(b, { x: c1[0], y: c1[1], z: top + 3, on: 'tool' }); T.drop(b);
  ok(n1 === 1 && T.b8.places.length === 2, `Chỉ tính lần đặt vật xuống mặt pallet, vật đặt chồng lên vật khác không tính vào chu kỳ (${n1} rồi ${T.b8.places.length})`); }
console.log('— Pallet 2 tầng (bài tập 2)');
{ const two = { MAIN: Ex.bai8Jobs.MAIN.replace('JUMP *LOOP IF B020<6', "IF ( B020=6 ) THEN\n  SET P040 P036\nENDIF\nJUMP *LOOP IF B020<12") };
  const T = new Lab.Sim(); T.b8layers = 2; T.setScene('bai8');
  T.P[0] = { xyz: T.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai8Points)) T.setP(+n, xyz);
  for (const [n, xyz] of Object.entries({ ...Ex.bai8Offsets, 36: [0, 0, Lab.BLOCK.h, 0, 0, 0] })) T.P[n] = { xyz: xyz.slice(), q: null };
  T.jobs = { ...two }; T.job = 'MAIN'; T.ladder.load(Ex.bai8Ladder); T.setMode('PLAY'); T.servoReady(); T.start();
  T.panel.btn[0] = 1; run(T, 0.1); T.panel.btn[0] = 0; run(T, 300, s => s.runner.state !== 'run');
  const r2 = T.b8Result();
  ok(r2.total === 12 && T.b8.fed === 12, `2 tầng: cần 12 ô, máy cấp phôi cấp đủ ${T.b8.fed} vật`);
  ok(r2.ok === 12 && r2.stray === 0 && !T.alarms.length && T.runner.state === 'done', `Job 2 tầng (thêm SET P040 P036 khi B020 = 6) xếp ${r2.ok}/12 ô đúng, ${r2.stray} vật lạc, ${T.alarms.length} alarm`);
  ok(r2.places === 12 && r2.cycle < r2.target, `Mỗi vật được tính một lần (${r2.places}), chu kỳ ${r2.cycle && r2.cycle.toFixed(2)} s`);
  T.b8layers = 1; ok(T.b8Result().total === 6 && T.b8Result().ok === 6 && T.b8Result().stray === 6, 'Về 1 tầng: 6 vật tầng trên bị tính là nằm sai chỗ');
  const snap = T.snapshot(); T.b8layers = 2; const T2 = new Lab.Sim(); T2.restore({ ...snap, b8layers: 2 }); ok(T2.b8layers === 2 && T2.b8n() === 12, 'Số tầng pallet được lưu trong tệp dự án');
  const T3 = new Lab.Sim(); T3.restore({ b8layers: 7 }); ok(T3.b8layers === 1, 'Số tầng không hợp lệ trong tệp dự án → giữ 1 tầng'); }
console.log('— Pallet bị đặt lệch (bài tập 3): chỉ dạy lại ô 1');
{ const mk = pts => { const T = new Lab.Sim(); T.b8shift = [12, -8]; T.setScene('bai8');
    T.P[0] = { xyz: T.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) T.setP(+n, xyz);
    for (const [n, xyz] of Object.entries(Ex.bai8Offsets)) T.P[n] = { xyz: xyz.slice(), q: null };
    T.jobs = { ...Ex.bai8Jobs }; T.job = 'MAIN'; T.ladder.load(Ex.bai8Ladder); T.setMode('PLAY'); T.servoReady(); T.start();
    T.panel.btn[0] = 1; run(T, 0.1); T.panel.btn[0] = 0; run(T, 150, s => s.runner.state !== 'run'); return T; };
  let T = mk(Ex.bai8Points), r = T.b8Result();
  ok(r.ok === 0 && r.stray === 6 && T.b8cells()[0][0] === 142, `Pallet lệch (+12, −8) mà giữ điểm cũ: ${r.ok}/6 ô đúng, ${r.stray} vật nằm lệch`);
  const re = { ...Ex.bai8Points }; for (const n of [11, 12]) re[n] = [re[n][0] + 12, re[n][1] - 8, ...re[n].slice(2)];
  T = mk(re); r = T.b8Result();
  ok(r.ok === 6 && r.stray === 0 && !T.alarms.length, `Chỉ dạy lại P011/P012 cho ô 1 mới: ${r.ok}/6 ô đúng — các độ lệch P039/P037 giữ nguyên`);
  const S2 = new Lab.Sim(); S2.restore({ b8shift: [12, -8] }); const S3 = new Lab.Sim(); S3.restore({ b8shift: [999, 0] });
  ok(S2.b8shift[0] === 12 && S3.b8shift[0] === 0, 'Độ lệch pallet được lưu trong tệp dự án, giá trị vô lý bị bỏ qua'); }
console.log('— Pallet bị xoay 8°: dạy khung USER#1 + SFTON … UF#(1)');
{ const mk = (job, uf) => { const T = new Lab.Sim(); T.b8shift = [0, 0, 8]; T.setScene('bai8'); const C = T.b8cells(), z = Lab.GEO.palette.top + 20;
    if (uf) { const f = Lab.frameFrom3([...C[0], z], [...C[2], z], [...C[3], z]); T.user1 = f; }
    const pts = { ...Ex.bai8Points }; for (const n of [11, 12]) pts[n] = [C[0][0], C[0][1], ...pts[n].slice(2)];
    T.P[0] = { xyz: T.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) T.setP(+n, xyz);
    for (const [n, xyz] of Object.entries(Ex.bai8Offsets)) T.P[n] = { xyz: xyz.slice(), q: null };
    T.jobs = { MAIN: job }; T.job = 'MAIN'; T.ladder.load(Ex.bai8Ladder); T.setMode('PLAY'); T.servoReady(); T.start();
    T.panel.btn[0] = 1; run(T, 0.1); T.panel.btn[0] = 0; run(T, 150, s => s.runner.state !== 'run'); return T; };
  let T = mk(Ex.bai8Jobs.MAIN, false), r = T.b8Result();
  ok(r.ok < 6, `Chỉ dạy lại ô 1, độ lệch theo khung đế: ${r.ok}/6 ô đúng (lưới bị lệch góc)`);
  const ufJob = Ex.bai8Jobs.MAIN.replace('SFTON P040', 'SFTON P040 UF#(1)');
  T = mk(ufJob, true); r = T.b8Result();
  ok(r.ok === 6 && r.stray === 0 && !T.alarms.length, `Dạy USER#1 theo mép pallet (ORG ô 1, XX ô 3, XY ô 4) + SFTON P040 UF#(1): ${r.ok}/6 ô đúng, sai lệch lớn nhất ${r.maxErr.toFixed(2)} mm`);
  ok(Lab.frameFrom3([0, 0, 0], [3, 0, 0], [0, 50, 0]).err && Lab.frameFrom3([0, 0, 0], [50, 0, 0], [80, 2, 0]).err, 'Dạy khung sai (XX quá gần ORG, XY thẳng hàng trục X) → báo lỗi rõ');
  const S4 = new Lab.Sim(); S4.restore({ user1: { p: [1, 2, 3], R: [2, 0, 0, 0, 1, 0, 0, 0, 1] } }); ok(S4.user1.R[0] === 1, 'Khung người dùng hỏng trong tệp dự án (det ≠ 1) → bỏ qua'); }
console.log('— Đổi cảnh');
S.setScene('bai2'); ok(S.b8.fed === 3 && S.b8.places.length === 0, 'Rời Bài 8: không còn máy cấp phôi (giữ đúng 3 vật của Bài 2)');
S.setScene('bai2'); run(S, 0.5); ok(S.blocks.length === 3, 'Cảnh Bài 2 không tự cấp thêm vật');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử Bài 8 đều qua');
