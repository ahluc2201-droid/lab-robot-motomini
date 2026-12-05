// Kiểm thử chế độ nhiệm vụ: các bước tự đánh dấu, chấm điểm, báo cáo, tệp dự án
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js'); global.Vision = require('../js/vision.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js'); const M = require('../js/missions.js');
const V = global.Vision;
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const run = (S, sec, T) => { for (let t = 0; t < sec; t += 0.01) { S.step(0.01); if (T && Math.round(t * 100) % 10 === 0) T.poll(S); } };

console.log('— Danh sách nhiệm vụ');
ok(M.LIST.length === 10 && M.LIST.every(m => m.steps.length >= 4 && m.steps.every(s => s.t && s.hint && typeof s.ok === 'function')), `${M.LIST.length} nhiệm vụ, mỗi nhiệm vụ ≥ 4 bước có gợi ý`);
ok(new Set(M.LIST.map(m => m.id)).size === M.LIST.length, 'Mã nhiệm vụ không trùng');

console.log('— Nhiệm vụ Bài 5 (làm như sinh viên: hiệu chuẩn rồi chạy job)');
let S = new Lab.Sim(); S.b5seed = 4; S.reset('bai5');
let T = new M.Tracker(); T.start('m5', S);
ok(T.current() === 0 && T.score(S).total === 0, 'Mới bắt đầu: bước 1, 0 điểm');
const L0 = S.camSnap(); T.poll(S);
ok(T.done[0] != null && T.current() === 1, 'Chụp ảnh tách được 4 vật → bước 1 xong');
S.cam.pairs = L0.det.good.map(g => { const b = S.blocks.reduce((m, b) => { const p = V.project([b.x, b.y, 28]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); return d < m.d ? { d, b } : m; }, { d: 1e9 }).b; return { u: g.u, v: g.v, x: b.x, y: b.y }; });
S.cam.cal = V.calibrate(S.cam.pairs);
S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
for (const [n, xyz] of Object.entries(Ex.bai5Points)) S.setP(+n, xyz);
for (const [n, xyz] of Object.entries(Ex.bai5Offsets)) S.P[n] = { xyz: xyz.slice(), q: null };
S.jobs = { ...Ex.bai5Jobs }; S.job = 'MAIN'; S.setMode('PLAY'); S.servoReady(); S.start();
T.hint(2);
run(S, 90, T);
const sc = T.finished;
ok(!!sc && sc.steps === 5, `Hoàn thành ${sc && sc.steps}/5 bước`);
ok(sc && sc.comp === 70 && sc.time === 15 && sc.safe === 15 && sc.hintPen === 3 && sc.total === 97, `Điểm ${sc && sc.total}/100 (hoàn thành ${sc && sc.comp}, thời gian ${sc && sc.time}, an toàn ${sc && sc.safe}, trừ gợi ý ${sc && sc.hintPen})`);
const before = sc.total; run(S, 1, T); ok(T.finished.total === before, 'Đã xong thì điểm không đổi');

console.log('— Lỗi và ví dụ mẫu bị trừ điểm');
S = new Lab.Sim(); S.reset('bai1'); T = new M.Tracker(); T.start('m1', S);
S.setEstop(true); S.setEstop(false); S.resetAlarm(); S.alarm('thử'); T.poll(S);
ok(T.faults(S) === 2, `Đếm ${T.faults(S)} lỗi (E-STOP + alarm)`);
T.example = true; T.done = T.done.map(() => 10); T.finished = null; T.poll(S);
ok(T.finished && T.finished.total <= 50, `Đã nạp ví dụ mẫu → tối đa 50 điểm (được ${T.finished && T.finished.total})`);
S = new Lab.Sim(); S.reset('bai6'); T = new M.Tracker(); T.start('m6', S);
S.zstat.both = 2; ok(T.faults(S) === 2, 'Bài 6: mỗi lần hai robot cùng vào vùng chung tính một lỗi');

console.log('— Nhiệm vụ Bài 6 với job mẫu');
S = new Lab.Sim(); S.reset('bai6'); T = new M.Tracker(); T.start('m6', S);
const load = (r, pts, jobs) => S.withRobot(r, () => { S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) S.setP(+n, xyz); S.jobs = { ...jobs }; S.job = 'MAIN'; });
load(S.robots[0], Ex.bai6Points1, Ex.bai6Jobs1); load(S.robots[1], Ex.bai6Points2, Ex.bai6Jobs2); S.ladderText = Ex.bai6Ladder; S.ladder.load(Ex.bai6Ladder);
for (const r of S.robots) S.withRobot(r, () => { S.setMode('PLAY'); S.servoReady(); S.start(); });
S.panel.btn[0] = 1; run(S, 0.1, T); S.panel.btn[0] = 0;
run(S, 120, T);
ok(T.finished && T.finished.steps === 4 && T.finished.faults === 0, `Bài 6: ${T.finished ? T.finished.steps : T.done.filter(v => v != null).length}/4 bước, ${T.faults(S)} lỗi, điểm ${T.finished && T.finished.total}`);

{ let S, T;   // khối riêng: S/T của Bài 6 còn dùng cho phần báo cáo bên dưới
console.log('— Nhiệm vụ Bài 8 với job mẫu');
S = new Lab.Sim(); S.reset('bai8'); T = new M.Tracker(); T.start('m8', S);
S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai8Points)) S.setP(+n, xyz);
for (const [n, xyz] of Object.entries(Ex.bai8Offsets)) S.P[n] = { xyz: xyz.slice(), q: null };
S.jobs = { ...Ex.bai8Jobs }; S.job = 'MAIN'; S.ladderText = Ex.bai8Ladder; S.ladder.load(Ex.bai8Ladder);
T.poll(S); ok(T.done.every(v => v == null), 'Bài 8: chưa chạy gì thì chưa đạt bước nào');
S.setMode('PLAY'); S.servoReady(); S.start(); S.panel.btn[0] = 1; run(S, 0.1, T); S.panel.btn[0] = 0;
run(S, 150, T);
ok(T.finished && T.finished.steps === 6 && T.finished.total === 100, `Bài 8: ${T.finished ? T.finished.steps : T.done.filter(v => v != null).length}/6 bước, điểm ${T.finished && T.finished.total} (chu kỳ ${S.b8Result().cycle?.toFixed(2)} s)`);
{ const rp = M.report(S); ok(rp.includes('## Bài 8 · Kết quả xếp pallet') && rp.includes('6/6 ô đúng') && /Chu kỳ trung bình: \d\.\d\d s\/vật/.test(rp), 'Báo cáo Bài 8 có số ô đúng và chu kỳ'); }
{ const S8 = new Lab.Sim(); S8.reset('bai8'); const T8 = new M.Tracker(); T8.start('m8', S8); S8.setScene('bai2'); T8.poll(S8);
  ok(T8.done.every(v => v == null), 'Bài 8: rời cảnh Bài 8 thì không bước nào tự đạt (b8Result chỉ đọc ở cảnh bai8)'); }

console.log('— Nhiệm vụ Bài 7: gài lỗi, đo, chẩn đoán, sửa, kiểm chứng');
const F = require('../js/faults.js');
S = new Lab.Sim(); S.reset('bai2'); T = new M.Tracker();
const old = new F.Session(S, 'inverter'); old.submit('wire_in1'); run(S, 0.5);
T.start('m7', S); T.poll(S);
ok(T.done[0] == null && T.faults(S) === 0, 'Phiên chẩn đoán làm trước khi bắt đầu nhiệm vụ không được tính (kể cả lần nộp sai cũ)');
run(S, 0.5);
S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai2Points)) S.setP(+n, xyz);
S.jobs = { ...Ex.bai2Jobs }; S.job = 'MAIN'; S.ladderText = Ex.bai2Ladder; S.ladder.load(Ex.bai2Ladder);
const ses = new F.Session(S, 'wire_in1'); T.poll(S); ok(T.done[0] != null, 'Gài lỗi → bước 1');
S.setMode('PLAY'); S.servoReady(); S.start(); S.panel.btn[0] = 1; run(S, 0.1, T); S.panel.btn[0] = 0;
run(S, 15, T); ok(T.done[1] != null && T.done[2] == null, 'Robot chạy ở PLAY + băng tải được START → bước 2');
ses.measure('DO_1'); ses.measure('IN1'); T.poll(S); ok(T.done[2] != null, 'Đo 2 điểm → bước 3');
S.alarm('thử: alarm do lỗi gây ra'); ok(T.faults(S) === 0, 'Bài 7: alarm do chính sự cố gây ra không bị tính lỗi');
ses.submit('wire_out1'); T.poll(S); ok(T.done[3] == null && T.faults(S) === 1, 'Nộp sai một lần → tính 1 lỗi, chưa xong bước 4');
ses.submit('wire_in1'); T.poll(S); ok(T.done[3] != null, 'Chẩn đoán đúng → bước 4');
ses.fix(); const snap = S.snapshot(), t1 = S.time; S.reset('bai2'); S.restore(snap);
ok(S.time === t1, '"Đặt lại cảnh" không làm lùi đồng hồ mô phỏng');
S.iobox.sw[0] = 1; run(S, 0.2, T); S.iobox.sw[0] = 0; run(S, 0.2, T);
S.setMode('PLAY'); S.servoReady(); S.start(); S.panel.btn[0] = 1; run(S, 0.1, T); S.panel.btn[0] = 0;
for (let t = 0; t < 30 && !T.finished; t += 0.01) { S.step(0.01); ses.sample(); if (Math.round(t * 100) % 10 === 0) T.poll(S); }
ok(T.finished && T.finished.steps === 5 && T.finished.faults === 1 && T.finished.total === 95, `Bài 7: ${T.finished ? T.finished.steps : T.done.filter(v => v != null).length}/5 bước, ${T.faults(S)} lỗi, điểm ${T.finished && T.finished.total}`);
{ const rp = M.report(S, { tracker: T });
  ok(rp.includes('## Bài 7 · Nhật ký chẩn đoán sự cố') && rp.includes('Đứt dây DO_1') && rp.includes('| Cầu đấu IN#1 trên YRC1000micro |') && /Đứt dây OUT#1.*— sai/.test(rp) && rp.includes('đã sửa và kiểm chứng'),
    'Báo cáo ghi trình tự khoanh vùng Bài 7: nguyên nhân, từng lần đo, từng lần nộp (đúng/sai), đã sửa + kiểm chứng'); }
{ const S7 = new Lab.Sim(); S7.reset('bai2'); const T7 = new M.Tracker(); T7.start('m7', S7); run(S7, 0.2);
  S7.P[0] = { xyz: S7.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai2Points)) S7.setP(+n, xyz);
  S7.jobs = { ...Ex.bai2Jobs }; S7.job = 'MAIN'; S7.ladder.load(Ex.bai2Ladder); const s7 = new F.Session(S7, 'wire_di0');
  S7.setMode('PLAY'); S7.servoReady(); S7.start(); S7.panel.btn[0] = 1; for (let i = 0; i < 10; i++) { S7.step(0.01); s7.sample(); } S7.panel.btn[0] = 0;
  for (let i = 0; i < 100; i++) { S7.step(0.01); s7.sample(); } T7.poll(S7);
  ok(T7.done[1] != null && !S7.mem.M0, 'Lỗi đứt dây DI_0: bước "vận hành" vẫn đạt khi đã nhấn START (dù ladder không nhận được)'); }
{ const m7 = M.LIST.find(m => m.id === 'm7'); ok(m7.freeExample && !M.LIST.find(m => m.id === 'm8').freeExample, 'Bài 7 nạp sẵn job/ladder mẫu nên không bị giới hạn 50 điểm'); }

}
console.log('— Nhiệm vụ Bài 5 · camera trên máy tính');
{ const Y = require('../js/yerc.js'); const S = new Lab.Sim(); S.b5seed = 3; S.reset('bai5'); const T = new M.Tracker(); T.start('m5pc', S);
  const L = S.camSnap(); S.cam.pairs = L.det.good.map(g => { let m = null, md = 12; for (const b of S.blocks) { const p = V.project([b.x, b.y, b.z + Lab.BLOCK.h]); const d = Math.hypot(p[0] - g.u, p[1] - g.v); if (d < md) { md = d; m = b; } } return m && { u: g.u, v: g.v, x: m.x, y: m.y }; }).filter(Boolean); S.cam.cal = V.calibrate(S.cam.pairs);
  S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, x] of Object.entries(Ex.bai5Points)) S.setP(+n, x); for (const [n, x] of Object.entries(Ex.bai5Offsets)) S.P[n] = { xyz: x.slice(), q: null };
  S.jobs = { ...S.jobs, PCPICK: Ex.bai5PcJob }; S.setMode('REMOTE');
  const rq = f => { const r = S.udpSend(Lab.NET.pc, S.net.robotIp, 10040, Y.request(f)); return r && Y.parseResponse(r); };
  rq(Y.frames.writeP(40, [0, 0, 0, 0, 0, 0])); rq(Y.frames.servo(true));
  for (let k = 0; k < 6; k++) { const o = S.camSnap().det.good[0]; S.camRt.pc = (S.camRt.pc || 0) + 1; if (!o) break;
    rq(Y.frames.writeP(50, [o.x, o.y, S.cam.zPick, 180, 0, o.rz])); rq(Y.frames.selectJob('PCPICK')); rq(Y.frames.start()); run(S, 30, T); }
  T.poll(S); ok(T.finished && T.finished.steps === 6 && T.finished.faults === 0, `Bài 5 · máy tính: ${T.finished ? T.finished.steps : T.done.filter(v => v != null).length}/6 bước, điểm ${T.finished && T.finished.total}`); }

console.log('— Báo cáo');
ok(!M.report(new Lab.Sim()).includes('Bài 7 ·') && !M.report(new Lab.Sim()).includes('USER#1'), 'Chưa gài lỗi / chưa dạy khung thì báo cáo không có mục Bài 7, USER#1');
{ const S9 = new Lab.Sim(); S9.user1 = { ...Lab.frameFrom3([130, -195, 28], [210, -190, 28], [125, -145, 28]), teach: { org: [130, -195, 28] } }; const rp = M.report(S9); ok(rp.includes('## Khung người dùng USER#1') && rp.includes('ORG đã dạy: (130.00, -195.00, 28.00)'), 'Báo cáo ghi khung USER#1 đã dạy lại'); }
const rep = M.report(S, { student: 'Nguyễn Văn A', history: [{ lab: 'Bài 6', title: 'x', total: 90, steps: 4, of: 4, elapsed: 75, faults: 0, hints: 0 }], tracker: T, checks: [[true, 'đạt']] });
ok(rep.includes('Nguyễn Văn A') && rep.includes('## Job INFORM · robot 2') && rep.includes('WAIT IN#(13)=ON') && rep.includes('| P010 |') && rep.includes('## Ladder'), 'Báo cáo có tên, job của cả hai robot, bảng điểm P, ladder');
ok(rep.includes('| Bài 6 · x | 90/100 |') && rep.includes('- [x]'), 'Báo cáo có bảng kết quả nhiệm vụ và danh sách bước');

console.log('— Tệp dự án');
const f = M.projectFile(S, { missions: { history: [1] } }); const p = M.parseProject(f);
ok(!p.err && p.data.scene === 'bai6' && p.data.r2.jobs.MAIN === Ex.bai6Jobs2.MAIN && p.data.missions.history.length === 1, 'Lưu → đọc lại tệp dự án giữ cảnh, job hai robot, lịch sử nhiệm vụ');
const S2 = new Lab.Sim(); S2.reset(p.data.scene); S2.restore(p.data);
ok(S2.robots[1].jobs.MAIN === Ex.bai6Jobs2.MAIN && S2.multi && S2.ladderText === S.ladderText, 'Nạp tệp dự án vào mô phỏng mới');
ok(/JSON/.test(M.parseProject('abc').err) && /format/.test(M.parseProject('{"a":1}').err) && /job/.test(M.parseProject('{"format":"motomini-lab-project","jobs":5}').err), 'Tệp hỏng / sai định dạng → báo lỗi rõ ràng');

console.log(fails ? `\n${fails} kiểm thử THẤT BẠI` : '\nTất cả kiểm thử nhiệm vụ đều qua');
process.exitCode = fails ? 1 : 0;
