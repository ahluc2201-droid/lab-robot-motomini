// Kiểm thử Bài 6: hai robot dùng chung trạm đệm, dây interlock, vùng giao thoa, va chạm giữa hai robot
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js');
const K = global.Kin, Y = global.Yerc;
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const run = (S, sec, every) => { for (let t = 0; t < sec; t += 0.01) { S.step(0.01); every && every(S); } };
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) < tol);
function setup(job1 = Ex.bai6Jobs1, job2 = Ex.bai6Jobs2) {
  const S = new Lab.Sim(); S.reset('bai6');
  const load = (r, pts, jobs) => S.withRobot(r, () => { S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) S.setP(+n, xyz); S.jobs = { ...jobs }; S.job = 'MAIN'; });
  load(S.robots[0], Ex.bai6Points1, job1); load(S.robots[1], Ex.bai6Points2, job2);
  S.ladder.load(Ex.bai6Ladder);
  return S;
}
function play(S) {
  for (const r of S.robots) S.withRobot(r, () => { S.setMode('PLAY'); S.servoReady(); S.start(); });
  S.panel.btn[0] = 1; run(S, 0.1); S.panel.btn[0] = 0;
}
const outCount = S => S.blocks.filter(b => Math.hypot(b.x - Lab.B6.out[0], b.y - Lab.B6.out[1]) < 15 && b.on !== 'tool').length;

console.log('— Hai robot, khung đặt gốc');
let S = new Lab.Sim();
ok(!S.multi && S.robots.length === 2 && !S.robots[1].active, 'Cảnh Bài 1: chỉ robot 1 hoạt động');
S.reset('bai6'); ok(S.multi && S.robots[1].active, 'Cảnh Bài 6: có robot 2');
const w = [250, -120, 60, 180, 0, 0], l = S.toRobotXYZ(w, S.robots[1]);
ok(Math.abs(l[0] - 120) < 1e-6 && Math.abs(l[1] + 120) < 1e-6, `Đổi tọa độ thế giới → robot 2: (${l.slice(0, 3).map(v => v.toFixed(1)).join(', ')})`);
const q2 = S.withRobot(S.robots[1], () => S.ikSeeds(l).q), wp = S.worldPose(q2, S.robots[1]).p;
ok(near(wp, w.slice(0, 3), 0.05), 'IK robot 2 + khung gốc cho lại đúng điểm thế giới');
ok(Math.abs(Lab.segDist([0, 0, 0], [10, 0, 0], [5, 3, 4], [5, 3, 10]) - 5) < 1e-9 && Math.abs(Lab.segDist([0, 0, 0], [0, 0, 0], [3, 4, 0], [3, 4, 0]) - 5) < 1e-9, 'Khoảng cách đoạn thẳng – đoạn thẳng');
S.selectRobot(1); S.q = [10, 0, 0, 0, 0, 0]; S.selectRobot(0);
ok(S.q[0] === 0 && S.robots[1].q[0] === 10, 'Chọn robot: trạng thái (q) tách riêng từng robot');
S.selectRobot(1); S.setEstop(true); S.selectRobot(0);
ok(S.robots[1].estop && !S.robots[0].estop, 'E-STOP của bộ lập trình R2 không ảnh hưởng R1');
S.reset('bai1'); ok(!S.multi && S.sel === 0, 'Rời Bài 6: robot 2 tắt, bộ lập trình về R1');

console.log('— Dây interlock và vùng giao thoa');
S = setup();
S.withRobot(S.robots[0], () => S.setOut(9, 1)); run(S, 0.02);
ok(S.withRobot(S.robots[1], () => S.robotIn(9)) === 1 && S.withRobot(S.robots[0], () => S.robotIn(9)) === 0, 'R1 OUT#9 → R2 IN#9');
S.withRobot(S.robots[1], () => S.setOut(11, 1));
ok(S.withRobot(S.robots[0], () => S.robotIn(11)) === 1, 'R2 OUT#11 → R1 IN#11');
const b0 = S.blocks[0]; b0.x = Lab.B6.buffer[0]; b0.y = Lab.B6.buffer[1]; b0.z = Lab.GEO.palette.top; b0.on = null;
ok(S.withRobot(S.robots[0], () => S.robotIn(13)) === 1 && S.withRobot(S.robots[1], () => S.robotIn(13)) === 1, 'Cảm biến trạm đệm → IN#13 cả hai robot');
const r1 = S.robots[0], zq = S.withRobot(r1, () => S.ikSeeds([200, -150, 120, 180, 0, 0]).q);
r1.q = zq; run(S, 0.02);
ok(r1.inZone && r1.out[16] === 1 && S.withRobot(S.robots[1], () => S.robotIn(16)) === 1, 'TCP R1 trong hộp giao thoa → OUT#16 R1 → IN#16 R2');
r1.q = [0, 0, 0, 0, 0, 0]; run(S, 0.02); ok(!r1.inZone && r1.out[16] === 0, 'Ra khỏi hộp → OUT#16 tắt');
ok(S.withRobot(S.robots[1], () => S.udpSend(Lab.NET.pc, '192.168.1.12', 10040, Y.request(Y.frames.status()))) !== null, 'Robot 2 trả lời Ethernet ở 192.168.1.12');

console.log('— Kịch bản mẫu (R1 băng tải → trạm đệm, R2 trạm đệm → khu xếp hàng)');
S = setup(); play(S);
let minC = Infinity; run(S, 120, s => { minC = Math.min(minC, s.zstat.clear); });
ok(outCount(S) === 3, `R2 xếp đủ ${outCount(S)}/3 vật ở khu xếp hàng`);
ok(S.blocks.filter(b => Math.hypot(b.x - Lab.B6.out[0], b.y - Lab.B6.out[1]) < 15).map(b => Math.round(b.z)).sort((a, b) => a - b).join() === '0,20,40', 'Ba vật xếp chồng 0 / 20 / 40 mm');
ok(S.zstat.both === 0, 'Không lần nào hai robot cùng ở trong vùng giao thoa');
ok(S.zstat.collisions === 0 && minC > 10, `Không va chạm; khoảng hở nhỏ nhất ${minC.toFixed(1)} mm`);
ok(S.robots[1].runner.state === 'done' && !S.robots.some(r => r.alarms.length), 'Job R2 chạy xong, không alarm');

console.log('— Bài tập: bỏ WAIT IN#(9)=OFF ở R1');
const noWait = { MAIN: Ex.bai6Jobs1.MAIN.replace('WAIT IN#(9)=OFF\n', '') };
S = setup(noWait); play(S); run(S, 120);
ok(S.zstat.both > 0 || S.zstat.collisions > 0, `Thiếu bắt tay: ${S.zstat.both} lần cùng ở trong vùng, ${S.zstat.collisions} lần va chạm`);
ok(S.zstat.collisions === 0 || S.robots.every(r => r.alarms.length && r.servo === 'off'), 'Va chạm → ALARM và ngắt servo cả hai robot');
S = setup(noWait); S.zone.lock = true; play(S); run(S, 120);
ok(S.zstat.both === 0 && S.zstat.collisions === 0 && outCount(S) === 3, `Bật khóa cứng vùng giao thoa: robot tự chờ ở biên hộp, vẫn xếp đủ ${outCount(S)}/3 vật`);

console.log('— Va chạm khi JOG');
S = new Lab.Sim(); S.reset('bai6');
const ra = S.robots[0], rb = S.robots[1];
ra.q = S.withRobot(ra, () => S.ikSeeds([200, -150, 60, 180, 0, 0]).q); rb.q = S.withRobot(rb, () => S.ikSeeds(S.toRobotXYZ([205, -150, 160, 180, 0, 0], rb)).q);
for (const r of [ra, rb]) S.withRobot(r, () => { S.setMode('PLAY'); S.servoReady(); });
run(S, 0.02);
ok(S.zstat.collisions === 1 && ra.servo === 'off' && rb.servo === 'off' && ra.alarms.length && rb.alarms.length, 'Hai nam châm chồng lên nhau → ALARM cả hai, ngắt servo');

console.log('— Lưu / nạp');
S = setup(); S.zone.lock = true; S.zone.max[2] = 200;
const snap = JSON.parse(JSON.stringify(S.snapshot())); const S2 = new Lab.Sim(); S2.restore(snap);
ok(S2.robots[1].jobs.MAIN === Ex.bai6Jobs2.MAIN && S2.robots[0].jobs.MAIN === Ex.bai6Jobs1.MAIN && S2.robots[1].P[11], 'Job và điểm P của từng robot được lưu riêng');
ok(S2.zone.lock && S2.zone.max[2] === 200, 'Lưu cấu hình hộp giao thoa');

console.log('— Đo chu kỳ Bài 6');
{ const S = setup(); play(S); run(S, 120); const c = S.b6Cycle();
  ok(S.b6places.length === 3 && c > 2 && c < 40, `Ghi thời điểm 3 vật tới khu xếp hàng, chu kỳ trung bình ${c && c.toFixed(2)} s/vật`); }
console.log(fails ? `\n${fails} kiểm thử THẤT BẠI` : '\nTất cả kiểm thử Bài 6 đều qua');
process.exitCode = fails ? 1 : 0;
