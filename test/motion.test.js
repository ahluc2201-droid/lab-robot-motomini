// Kiểm thử Bài 3: trình thông dịch Motion + trục A1/B1/C1 + MSEE từ ladder + kịch bản luân chuyển kín
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js');
const M = global.Motion;
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const run = (S, sec, every) => { for (let t = 0; t < sec; t += 0.01) { S.step(0.01); every && every(S); } };
const press = (S, i) => { run(S, 0.03); S.panel.btn[i] = 1; run(S, 0.05); S.panel.btn[i] = 0; run(S, 0.05); };

console.log('— Biên dịch');
for (const [n, t] of Object.entries(Ex.bai3Motion)) { const c = M.compile(t); ok(!c.errors.length, `MPM00${n} mẫu không lỗi (${c.ins.length} lệnh)`); if (c.errors.length) console.log(c.errors); }
const bad = M.compile(`MOV [D1]100;
MOV [A1];
WHILE GL1<3;
IF GL2==1;
ELSE;
DI_3 = 1;
FOO 1;
TIM;
MOV [A1]10 [A1]20;
GL5 = (3+;`);
const lines = bad.errors.map(e => e.line);
ok(lines.includes(1) && lines.includes(2) && lines.includes(6) && lines.includes(7) && lines.includes(8) && lines.includes(9) && lines.includes(10), 'Báo lỗi đúng dòng: ' + bad.errors.map(e => `${e.line}:${e.msg}`).join(' | '));
ok(bad.errors.some(e => /WHILE thiếu WEND/.test(e.msg)) && bad.errors.some(e => /IF thiếu IEND/.test(e.msg)), 'Phát hiện WHILE/IF chưa đóng');
ok(M.compile('ABS;\nMOV [A1]900').errors.some(e => /END/.test(e.msg)), 'Thiếu END bị báo lỗi');
ok(Ladder.norm('OB80800') === 'B1.SERVO' && Ladder.norm('IB80001') === 'A1.RUNNING' && Ladder.norm('IB0C40C') === 'DI_12' && Ladder.norm('ib0c41f') === 'DI_31', 'Bí danh địa chỉ MP3300 (OB80800, IB80001, IB0C40C…)');
ok(!Ladder.compile(Ex.bai3Ladder).errors.length, 'Ladder mẫu Bài 3 biên dịch được');

console.log('— Kịch bản đầy đủ Bài 3 YC 2.3');
let S = new Lab.Sim(); const errs = []; S.on(e => { if (e.level === 'err') errs.push(e.msg); });
S.reset('bai3');
S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
for (const [n, xyz] of Object.entries(Ex.bai2Points)) S.setP(+n, xyz);
S.jobs = { ...Ex.bai2Jobs };
S.ladderText = Ex.bai3Ladder; S.ladder.load(S.ladderText);
for (const [n, t] of Object.entries(Ex.bai3Motion)) { S.mprogs[n] = t; S.loadMotion(+n); }
Object.assign(S.mem, Ex.bai3Regs);
ok(!S.axes.A1.homed && S.mem.DI_10 !== 1, 'Ban đầu các trục chưa về zero');
press(S, 2);
ok(S.axes.A1.servo && S.axes.B1.servo && S.axes.C1.servo && S.mem.DO_16 && S.mem.DO_18, 'DI_2 bật servo cả 3 trục, đèn DO_16..18 sáng');
S.iobox.sw[0] = 1;                      // I0 → MPM001 về zero
let order = [];
run(S, 12, s => { for (const n of ['C1', 'B1', 'A1']) if (s.axes[n].homed && !order.includes(n)) order.push(n); });
ok(S.axes.A1.homed && S.axes.B1.homed && S.axes.C1.homed, `Về zero xong cả 3 trục (thứ tự ${order.join(' → ')})`);
ok(order[0] === 'C1', 'C1 về zero trước B1');
ok(Math.abs(S.axisPos(S.axes.B1)) < 1e-6 && Math.abs(S.axisPos(S.axes.A1)) < 1e-6 && S.mem.DO_24 && S.mem.DO_25 && S.mem.DO_26, 'Vị trí = 0, đèn DO_24..26 báo xong');
ok(S.mem['MPM001.DONE'] === 1, 'MPM001.DONE = 1');
press(S, 0);                            // START băng tải
S.setMode('PLAY'); S.servoReady(); S.job = 'MAIN'; S.start();
S.iobox.sw[1] = 1;                      // I1 → MPM002
let maxDO19 = 0;
run(S, 150, s => { maxDO19 |= s.mem.DO_19; });
ok(S.stats.toBelt >= 3, `Trục C đã đưa ${S.stats.toBelt} vật từ mâm xoay về băng tải (≥ 3)`);
ok(!errs.length && !maxDO19, 'Không có alarm nào trong 150 s' + (errs.length ? ': ' + errs.join(' | ') : ''));
ok(S.blocks.every(b => Math.abs(b.x - Lab.GEO.conveyor.x) < 40 || b.on === 'rotary' || b.on === 'tool' || b.on === 'mag2'), 'Vật luôn nằm trong hệ (băng tải / mâm xoay / đang gắp)');
// tạm dừng / tiếp tục
const pos0 = () => [S.axes.A1.x, S.axes.B1.x, S.axes.C1.x].join();
let moved = false; run(S, 20, s => { if (s.mem['A1.BUSY'] || s.mem['B1.BUSY'] || s.mem['C1.BUSY']) moved = true; });
S.iobox.sw[2] = 1; run(S, 0.1); const p1 = pos0(); run(S, 2); const p2 = pos0();
ok(S.mpe.state(2) === 'hold' && S.mem['MPM002.HOLD'] === 1 && p1 === p2, 'DI_26 tạm dừng: trục đứng yên, MPM002.HOLD = 1');
S.iobox.sw[2] = 0; run(S, 0.1); ok(S.mpe.state(2) === 'run', 'Nhả DI_26: chạy tiếp');
S.iobox.sw[1] = 0; run(S, 0.1); ok(S.mpe.state(2) === 'idle' && !S.axes.B1.move && !S.axes.C1.move && !S.axes.A1.move, 'Tắt DI_25: MPM002 dừng, các trục dừng');

console.log('— Lỗi & an toàn');
const fresh = () => { const s = new Lab.Sim(); s.reset('bai3'); s.ladder.load(Ex.bai3Ladder); Object.assign(s.mem, Ex.bai3Regs); press(s, 2); return s; };
// sai thứ tự về zero
S = fresh(); S.mprogs[5] = 'ZRN [B1]0 [C1]0;\nEND;'; S.loadMotion(5); S.mpe.start(5); run(S, 0.5);
ok(S.mpe.state(5) === 'alarm' && S.axes.B1.alarm && S.axes.B1.alarm.code === 4 && S.mem['B1.ALARM'] === 4, 'ZRN B1 trước C1 → alarm 4');
run(S, 0.6); ok(S.mem.DO_19 !== undefined, 'Đèn DO_19 được ladder điều khiển khi alarm');
let blink = new Set(); run(S, 1.2, s => blink.add(s.mem.DO_19)); ok(blink.has(1) && blink.has(0), 'DO_19 nhấp nháy khi có alarm');
S.iobox.sw[7] = 1; run(S, 0.1); S.iobox.sw[7] = 0; run(S, 0.1);
ok(S.mpe.state(5) === 'alarm', 'DI_31 chỉ reset MPM001/MPM002 — MPM005 vẫn alarm (đúng ladder mẫu)');
S.mem['MPM005.ARST'] = 1; run(S, 0.05); S.mem['MPM005.ARST'] = 0;
ok(S.mpe.state(5) === 'idle' && !S.axes.B1.alarm, 'MPM005.ARST cạnh lên: xóa alarm chương trình và trục');
// giới hạn mềm sau khi về zero
S = fresh(); S.mprogs[1] = Ex.bai3Motion[1]; S.loadMotion(1); S.mpe.start(1); run(S, 12);
S.mprogs[6] = 'MOV [B1]-3000;\nEND;'; S.loadMotion(6); S.mpe.start(6); run(S, 0.2);
ok(S.mpe.state(6) === 'alarm' && S.axes.B1.alarm.code === 1 && S.axisPos(S.axes.B1) === 0, 'MOV B1 tới −300 mm → alarm giới hạn mềm, trục không chạy');
S.mpe.resetAlarm(6); S.axisClear(S.axes.B1);
// va chạm khi hạ C1 quá thấp lên vật trên mâm
const blk = S.blocks[0]; blk.x = 85; blk.y = 250; blk.z = Lab.GEO.rotary.top; blk.on = 'rotary';
S.mprogs[7] = 'MOV [B1]-100;\nMOV [C1]-600;\nEND;'; S.loadMotion(7); S.mpe.start(7); run(S, 4);
ok(S.mpe.state(7) === 'alarm' && S.axes.C1.alarm && S.axes.C1.alarm.code === 5, 'C1 hạ quá thấp lên vật → alarm va chạm');
ok(S.slideMagnet()[2] >= blk.z + Lab.BLOCK.h - 1.5, 'Nam châm dừng trên mặt vật');
// MVS đồng bộ kết thúc + INC + TIM
S.axisClear(S.axes.C1); S.mpe.resetAlarm(7);
S.mprogs[8] = 'MOV [C1]0;\nINC;\nMVS [B1]-400 [C1]-300 F6000;\nTIM T50;\nGL300 = A1.POS + B1.POS;\nEND;'; S.loadMotion(8); S.mpe.start(8);
let tB = null, tC = null; const t0 = S.time; run(S, 12, s => { if (s.mpe.progs[8].rt.pc < 3) return; if (tB === null && Math.abs(s.axisPos(s.axes.B1) + 50) < 1e-6) tB = s.time; if (tC === null && Math.abs(s.axisPos(s.axes.C1) + 30) < 1e-6) tC = s.time; });
ok(tB !== null && tC !== null && Math.abs(tB - tC) < 0.03, `MVS: B1 và C1 kết thúc cùng lúc (${tB && (tB - t0).toFixed(2)} s / ${tC && (tC - t0).toFixed(2)} s)`);
ok(S.mpe.state(8) === 'done' && S.mem.GL300 === -500, 'INC + phép gán dùng A1.POS/B1.POS: GL300 = ' + S.mem.GL300);
// OT khi chưa về zero
S = fresh(); S.axes.B1.x = 6; S.mprogs[9] = 'MOV [B1]200;\nEND;'; S.loadMotion(9); S.mpe.start(9); run(S, 1);
ok(S.axes.B1.alarm && S.axes.B1.alarm.code === 2 && S.mem.DI_4 === 1, 'B1 chưa về zero chạy vào POT → alarm OT');
S.axisClear(S.axes.B1); S.axisMove('B1', 10000, 10, true); run(S, 0.2); ok(S.axes.B1.alarm, 'JOG tiếp chiều + vẫn bị chặn');
S.axisClear(S.axes.B1); S.axisMove('B1', -10000, 10, true); run(S, 0.5); ok(!S.axes.B1.alarm && S.mem.DI_4 === 0, 'JOG chiều − thoát khỏi OT');
// servo tắt khi đang chạy
S = fresh(); S.mprogs[1] = Ex.bai3Motion[1]; S.loadMotion(1); S.mpe.start(1); run(S, 0.3); press(S, 2);
ok(S.mpe.state(1) === 'alarm', 'Tắt servo khi đang về zero → MPM001 alarm');
// không nạp lại khi đang chạy; WHILE rỗng không treo
S = fresh(); S.mprogs[4] = 'WHILE SB1==1;\nGL1 = GL1 + 1;\nWEND;\nEND;'; S.loadMotion(4); S.mpe.start(4); run(S, 0.1);
ok(S.mem.GL1 > 1000 && S.mpe.state(4) === 'run', 'Vòng WHILE không có lệnh chờ không làm treo mô phỏng');
ok(S.loadMotion(4).errors.length === 1, 'Không cho nạp lại chương trình đang chạy');
// MSEE: cạnh lên chạy lại chương trình đã xong
S = fresh(); S.mprogs[3] = 'GL9 = GL9 + 1;\nEND;'; S.loadMotion(3);
S.ladder.load('DI_27 -> (MSEE 3)');
for (let k = 0; k < 3; k++) { S.iobox.sw[3] = 1; run(S, 0.05); S.iobox.sw[3] = 0; run(S, 0.05); }
ok(S.mem.GL9 === 3 && S.mem['MPM003.DONE'] === 0, 'Mỗi cạnh lên MSEE chạy chương trình một lần (GL9 = ' + S.mem.GL9 + ')');
// lưu / nạp
const snap = JSON.parse(JSON.stringify(S.snapshot())); const S2 = new Lab.Sim(); S2.restore(snap);
ok(S2.mprogs[3] && S2.mpe.progs[3] && S2.mem.GL9 === 3 && S2.mem.GL100 === 0 && S2.mem.GL202 === -1450, 'Lưu/nạp giữ chương trình motion và thanh ghi GL');

console.log('— FOR … NEXT, hằng số hex');
{ const mem = {}, logs = [], E = new Motion.Engine({ get: n => mem[n] || 0, set: (n, v) => { mem[n] = v; }, log: m => logs.push(m), abort() {}, axisPos: () => 0 });
  E.load(1, 'FOR GL1 = 1 TO 3 BY 1;\nGL2 = GL2 + GL1;\nNEXT;\nFOR GL4 = 5 TO 1 BY -2;\nGL3 = GL3 + 1;\nNEXT;\nFOR GL5 = 3 TO 1;\nGL6 = 1;\nNEXT;\nMW10 = H00FF;\nEND;'); E.start(1); E.tick(0.01);
  ok(E.state(1) === 'done' && mem.GL2 === 6 && mem.GL3 === 3 && !mem.GL6 && mem.MW10 === 255, `FOR tăng (Σ1..3 = ${mem.GL2}), FOR giảm BY −2 (${mem.GL3} vòng), FOR không chạy vòng nào khi đầu > cuối, H00FF = ${mem.MW10}`);
  E.load(2, 'FOR GL1 = 1 TO 3 BY GL9;\nNEXT;\nEND;'); E.start(2); E.tick(0.01); ok(E.state(2) === 'alarm' && /BY/.test(logs[logs.length - 1]), 'BY = 0 → alarm chương trình (không lặp vô hạn)');
  ok(/FOR thiếu NEXT/.test(Motion.compile('FOR GL1 = 1 TO 3;\nEND;').errors[0].msg) && /NEXT không có FOR/.test(Motion.compile('NEXT;\nEND;').errors[0].msg), 'FOR thiếu NEXT / NEXT thừa → báo lỗi đúng dòng'); }
console.log('— MVT (định vị theo thời gian)');
{ ok(!Motion.compile('ABS;\nMVT [B1]-50 [C1]-20 T2000;\nEND;').errors.length && /MVT cần thời gian/.test(Motion.compile('MVT [B1]-50;\nEND;').errors[0].msg), 'MVT … T2000 biên dịch được; thiếu T → báo lỗi');
  const S = new Lab.Sim(); S.reset('bai3'); for (const n of ['A1', 'B1', 'C1']) { S.axes[n].servo = 1; S.axes[n].homed = 1; S.axes[n].x = 0; S.axes[n].off = 0; }
  S.mprogs[7] = 'ABS;\nMVT [B1]-500 [C1]-200 T2000;\nEND;'; S.loadMotion(7); S.mpe.start(7);
  let t = 0; while (S.mpe.state(7) === 'run' && t < 5) { S.step(0.01); t += 0.01; }
  ok(S.mpe.state(7) === 'done' && Math.abs(S.axisPos(S.axes.B1) + 50) < 0.1 && Math.abs(S.axisPos(S.axes.C1) + 20) < 0.1 && Math.abs(t - 2) < 0.15, `MVT: B1 −50 mm và C1 −20 mm cùng tới đích sau ${t.toFixed(2)} s (đặt 2 s)`); }
console.log('— POS (đặt tọa độ chương trình)');
{ const S = new Lab.Sim(); S.reset('bai3'); for (const n of ['A1', 'B1', 'C1']) { const a = S.axes[n]; a.servo = 1; a.homed = 1; a.x = 0; a.off = 0; a.pofs = 0; }
  S.mprogs[7] = 'ABS;\nMOV [B1]-1000;\nPOS [B1]0;\nMOV [B1]-500;\nEND;'; S.loadMotion(7); S.mpe.start(7);
  for (let t = 0; t < 10 && S.mpe.state(7) === 'run'; t += 0.01) S.step(0.01);
  ok(S.mpe.state(7) === 'done' && Math.abs(S.axisPos(S.axes.B1) + 50) < 0.1 && Math.abs(S.axes.B1.x + 150) < 0.1, `POS [B1]0 tại −100 mm rồi MOV [B1]−500: tọa độ chương trình ${S.axisPos(S.axes.B1).toFixed(1)}, thực tế so với điểm zero ${S.axes.B1.x.toFixed(1)} mm`);
  S.mprogs[8] = 'ABS;\nMOV [B1]-2000;\nEND;'; S.loadMotion(8); S.mpe.start(8); for (let t = 0; t < 5 && S.mpe.state(8) === 'run'; t += 0.01) S.step(0.01);
  ok(S.mpe.state(8) === 'alarm' && S.axes.B1.alarm && /so với điểm zero -300/.test(S.axes.B1.alarm.msg), 'Giới hạn mềm vẫn tính theo điểm zero: −200 (chương trình) = −300 so với zero → alarm');
  S.axes.B1.alarm = null; S.mpe.resetAlarm(8); S.mprogs[9] = 'ZRN [B1]0;\nEND;'; S.loadMotion(9); S.mpe.start(9); for (let t = 0; t < 30 && S.mpe.state(9) === 'run'; t += 0.01) S.step(0.01);
  ok(S.axes.B1.pofs === 0 && Math.abs(S.axisPos(S.axes.B1)) < 0.1, 'Về zero (ZRN) xóa độ dời của POS'); }
console.log(fails ? `\n${fails} kiểm thử THẤT BẠI` : '\nTất cả kiểm thử Bài 3 đều qua');
process.exitCode = fails ? 1 : 0;
