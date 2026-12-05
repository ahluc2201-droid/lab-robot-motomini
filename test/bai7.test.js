// Kiểm thử Bài 7: chẩn đoán sự cố — mỗi lỗi gây đúng triệu chứng và cho kết quả đo đặc trưng; chấm điểm; sửa xong chạy lại bình thường
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js'); const F = require('../js/faults.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
function setup(fault) {
  const S = new Lab.Sim(); S.reset('bai2');
  S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai2Points)) S.setP(+n, xyz);
  S.jobs = { ...Ex.bai2Jobs }; S.job = 'MAIN'; S.ladder.load(Ex.bai2Ladder);
  const ses = fault ? new F.Session(S, fault) : null;
  S.setMode('PLAY'); S.servoReady(); S.start();
  S.panel.btn[0] = 1; for (let t = 0; t < 0.1; t += 0.01) { S.step(0.01); ses && ses.sample(); } S.panel.btn[0] = 0;   // giao diện lấy mẫu đồng hồ đo mỗi bước
  return { S, ses };
}
// chạy và ghi lại: lần đầu DO_2 bật, vật trên mâm, cảm biến từng sáng, DI_11 từng bật
function run(S, ses, sec, onStep) {
  const st = { do2: null, sensorSeen: false, di11Seen: false, moved: 0 }; const y0 = S.blocks.map(b => b.y);
  for (let t = 0; t < sec; t += 0.01) {
    S.step(0.01); ses && ses.sample();
    if (S.mem.DO_2 && st.do2 == null) st.do2 = S.time;
    if (S.sensorOut()) st.sensorSeen = true; if (S.mem.DI_11) st.di11Seen = true;
    onStep && onStep(S);
  }
  st.onRotary = S.blocks.filter(b => b.on === 'rotary').length;
  st.moved = Math.max(...S.blocks.map((b, i) => Math.abs(b.y - y0[i])));
  return st;
}
const okCycle = st => st.onRotary > 0 && st.do2 != null;

console.log('— Không có lỗi (đối chứng)');
let { S, ses } = setup(null), st = run(S, null, 25);
ok(okCycle(st), `Hệ thống Bài 2 chạy đủ chu trình: ${st.onRotary} vật trên mâm, DO_2 bật lúc ${st.do2?.toFixed(1)} s`);
ok(S.fault === null, 'Không gài lỗi thì sim.fault = null');

console.log('— Từng lỗi: triệu chứng + kết quả đo');
const M = (ses, id) => ses.measure(id);
for (const f of F.LIST) {
  ({ S, ses } = setup(f.id));
  let out3m = null, out1m = null, di0m = null;
  st = run(S, ses, 25, s => {
    if (!di0m) di0m = [M(ses, 'BTN0'), M(ses, 'DI_0')];   // ngay sau khi nhấn START (trong thời gian giữ MAX)
    if (!out3m && s.robots[0].out[3]) { out3m = [M(ses, 'OUT3'), M(ses, 'DI_12')]; }
    if (!out1m && s.robots[0].out[1]) { out1m = [M(ses, 'OUT1'), M(ses, 'MAG')]; }
  });
  ok(!okCycle(st), `${f.id}: chu trình không hoàn tất đúng (${st.onRotary} vật trên mâm, DO_2 ${st.do2 == null ? 'không bật' : 'bật'})`);
  const m = id => M(ses, id);
  if (f.id === 'wire_di0') ok(di0m[0].max === 1 && di0m[1].max === 0 && !S.mem.M0 && !S.mem.DO_0 && st.moved < 1 && S.robots[0].runner.state === 'run', 'wire_di0: nút START có 24 V (MAX) nhưng DI_0 luôn 0 V, băng tải không chạy, robot chờ');
  else ok(di0m[1].max === 1, `${f.id}: DI_0 nhận được xung START (đối chứng)`);
  if (f.id === 'sensor_dead') ok(!st.sensorSeen && !st.di11Seen && S.mem.DO_0 && m('sensor').max === 0 && m('DI_11').max === 0, 'sensor_dead: cảm biến 0 V, DI_11 0 V, băng tải vẫn chạy');
  if (f.id === 'sensor_stuck') ok(m('sensor').now === 1 && m('DI_11').now === 1 && !S.mem.DO_0 && st.moved < 1, 'sensor_stuck: cảm biến luôn 24 V, DI_11 ON, băng tải không chạy');
  if (f.id === 'wire_di11') ok(st.sensorSeen && !st.di11Seen && m('sensor').max === 1 && m('DI_11').max === 0, 'wire_di11: LED cảm biến sáng (24 V) nhưng DI_11 luôn 0 V');
  if (f.id === 'inverter') ok(m('DO_0').now === 1 && m('motor').now === 0 && st.moved < 1 && /0 V~/.test(m('motor').text), 'inverter: DO_0 = 24 V nhưng đầu ra biến tần 0 V~, băng tải đứng yên');
  if (f.id === 'wire_in1') ok(m('DO_1').now === 1 && m('IN1').now === 0 && S.robots[0].runner.state === 'run' && !S.robots[0].out[1], 'wire_in1: DO_1 = 24 V, IN#1 = 0 V, robot đứng chờ');
  if (f.id === 'wire_out1') ok(out1m && out1m[0].now === 1 && out1m[1].now === 0 && S.blocks.every(b => b.on !== 'tool'), 'wire_out1: OUT#1 = 24 V, cuộn nam châm 0 V, không hút được vật');
  if (f.id === 'wire_out3') ok(st.onRotary === 1 && st.do2 == null && out3m && out3m[0].now === 1 && out3m[1].max === 0, 'wire_out3: vật lên mâm, OUT#3 có xung 24 V nhưng DI_12 không lên');
}

console.log('— Đồng hồ giữ MAX, chấm điểm, sửa lỗi');
({ S, ses } = setup('wire_out3'));
let pulseT = null; run(S, ses, 25, s => { if (pulseT == null && s.robots[0].out[3]) pulseT = s.time; });
({ S, ses } = setup('wire_out3'));
run(S, ses, pulseT + 1.0);
let r = ses.measure('OUT3'); ok(r.now === 0 && r.max === 1 && /MAX 5 s: 24 V/.test(r.text), `Xung OUT#3 đã tắt nhưng chế độ MAX vẫn giữ 24 V trong ${F.HOLD} s: “${r.text}”`);
run(S, ses, F.HOLD + 0.5); r = ses.measure('OUT3'); ok(r.max === 0, 'Sau thời gian giữ, MAX về 0 V');
let a = ses.submit('wire_in1'); ok(!a.correct && !ses.solved, 'Nộp sai → chưa giải được');
a = ses.submit('wire_out3'); ok(a.correct && ses.solved && a.fault.fix.length > 10, 'Nộp đúng → giải được, có hướng dẫn sửa');
ok(ses.score() === 85, `Điểm: 100 − 15 (1 lần nộp sai) = ${ses.score()}`);
for (let i = 0; i < 10; i++) ses.measure('DO_0');
ok(ses.score() === 85 - 2 * (ses.meas.length - 8), `Đo quá 8 lần trừ 2 điểm mỗi lần: ${ses.score()} sau ${ses.meas.length} lần đo`);
ses.fix(); ok(S.fault === null && ses.summary().fixed, 'Sửa lỗi → sim.fault = null');
({ S, ses } = setup('wire_out3')); ses.submit('wire_out3'); ses.fix();
st = run(S, ses, 25); const al = S.robots[0].alarms.map(a => a.msg).join('; ');
ok(okCycle(st) && !al, 'Sửa dây xong, chu trình Bài 2 chạy bình thường (OUT#3 → DI_12 → DO_2)' + (al ? ' — alarm: ' + al : ''));
ok(ses.summary().verified, 'Phiên ghi nhận đã kiểm chứng sau khi sửa (có vật mới trên mâm + DO_2)');
({ S, ses } = setup('wire_out1')); run(S, ses, 25); ses.submit('wire_out1'); ses.fix(); run(S, ses, 2);
ok(S.mem.DO_2 === 1 && !ses.summary().verified, 'DO_2 còn bật từ lúc có lỗi (mâm trống) → chưa tính là kiểm chứng');
({ S, ses } = setup('wire_out3')); ses.submit('wire_out3'); run(S, ses, 25);
{ const hadPulse = ses.lastHigh.OUT3 != null; run(S, ses, F.HOLD + 1); const snap = S.snapshot(); S.reset('bai2'); S.restore(snap); S.fault = 'wire_out3';
  const r2 = ses.measure('OUT3'); ok(hadPulse && r2.max === 0, `“Đặt lại cảnh” không làm chế độ MAX báo 24 V từ xung cũ (${r2.text})`); }
({ S, ses } = setup('sensor_dead')); const rv = ses.reveal(); ok(rv.id === 'sensor_dead' && ses.score() === 0, 'Xem đáp án khi chưa giải → 0 điểm');
S.setScene('bai1'); ok(S.fault === null, 'Rời cảnh Bài 2 → lỗi tự gỡ');
({ S, ses } = setup('inverter')); S.setScene('bai2'); ok(S.fault === 'inverter', '“Đặt lại cảnh” Bài 2 vẫn giữ lỗi đang chẩn đoán');
const picks = new Set(); let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 200; i++) { const p = F.pick(rnd, 'inverter'); picks.add(p); if (p === 'inverter') picks.add('BAD'); }
ok(!picks.has('BAD') && picks.size === F.LIST.length - 1, `Chọn lỗi ngẫu nhiên: đủ ${picks.size} lỗi, không lặp lại lỗi vừa làm`);
{ const A = setup('wire_out3'); run(A.S, A.ses, 3); A.ses.measure('OUT3'); A.ses.submit('wire_in1'); A.ses.submit('wire_out3'); A.ses.fix();
  const j = JSON.parse(JSON.stringify(A.ses)); const S2 = new Lab.Sim(); S2.reset('bai2'); run(S2, null, 1.5); const B = F.Session.fromJSON(S2, j);
  ok(B && B.fault === 'wire_out3' && B.solved && B.fixed && S2.fault === null && B.meas.length === 1 && B.tries.length === 2 && B.score() === A.ses.score() && Math.abs(B.summary().seconds - A.ses.summary().seconds) <= 1,
    `Lưu → khôi phục phiên (tải lại trang): giữ lỗi, ${B && B.meas.length} lần đo, ${B && B.tries.length} lần nộp, điểm ${B && B.score()}, đã sửa thì không gài lại`);
  const C = setup('inverter'); const S3 = new Lab.Sim(); S3.reset('bai2'); const D = F.Session.fromJSON(S3, JSON.parse(JSON.stringify(C.ses)));
  ok(D && S3.fault === 'inverter' && !D.solved, 'Khôi phục phiên chưa giải: lỗi được gài lại');
  ok(F.Session.fromJSON(S3, { fault: 'khong_co', elapsed: 1 }) === null && F.Session.fromJSON(S3, null) === null && F.Session.fromJSON(S3, { fault: 'inverter', elapsed: -5 }) === null, 'Dữ liệu lưu hỏng → bỏ qua'); }
console.log('— Bài tập 3: ladder tự giám sát (watchdog) — đèn Q5/Q6/Q7 của I/O Box');
{ const want = { null: '', wire_di0: '', sensor_dead: 'Q7', sensor_stuck: 'Q5', wire_di11: 'Q7', inverter: 'Q7', wire_in1: 'Q6', wire_out1: 'Q5', wire_out3: 'Q6' };
  ok(!Ladder.compile(Ex.bai2Ladder + '\n' + Ex.bai7Monitor).errors.length, 'Ladder Bài 2 + 3 rung giám sát biên dịch không lỗi');
  let caught = 0;
  for (const f of [null, ...F.LIST.map(x => x.id)]) {
    const S = new Lab.Sim(); S.reset('bai2'); S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(Ex.bai2Points)) S.setP(+n, xyz);
    S.jobs = { ...Ex.bai2Jobs }; S.job = 'MAIN'; S.ladder.load(Ex.bai2Ladder + '\n' + Ex.bai7Monitor); if (f) new F.Session(S, f);
    S.setMode('PLAY'); S.servoReady(); S.start(); S.panel.btn[0] = 1; for (let i = 0; i < 10; i++) S.step(0.01); S.panel.btn[0] = 0;
    const seen = new Set(); for (let i = 0; i < 4500; i++) { /* 45 s: đủ cho Q6 của wire_out3 (≈ 30 s) */ S.step(0.01); for (const [q, b] of [['Q7', 'DO_31'], ['Q6', 'DO_30'], ['Q5', 'DO_29']]) if (S.mem[b]) seen.add(q); }
    const got = [...seen].sort().join(','); if (f && got) caught++;
    ok(got === want[f], `${f || 'không lỗi'}: ${got ? 'đèn ' + got + ' sáng' : 'không đèn nào sáng'}${got !== want[f] ? ` (mong đợi ${want[f] || 'không đèn'})` : ''}`);
    if (f === 'sensor_dead') { S.iobox.sw[7] = 1; S.step(0.05); S.iobox.sw[7] = 0; S.step(0.05); ok(!S.mem.DO_31 || S.mem.DO_0, 'I7 trên I/O Box xóa báo động (đèn sáng lại nếu lỗi còn)'); }
  }
  ok(caught === F.LIST.length - 1, `Ladder tự giám sát phát hiện ${caught}/${F.LIST.length} lỗi (đứt dây DI_0: tín hiệu không bao giờ tới MC nên ladder không thể biết)`); }
let thrown = false; try { new F.Session(S, 'khong_co'); } catch (e) { thrown = true; } ok(thrown, 'Lỗi không tồn tại → báo lỗi');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử Bài 7 đều qua');
