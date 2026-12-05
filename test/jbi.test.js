// Kiểm thử nhập / xuất job .JBI (js/jbi.js) — thử nghiệm
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js'); global.Vision = require('../js/vision.js');
const Lab = require('../js/lab.js'); const J = require('../js/jbi.js');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
const src = `/JOB\r\n//NAME PICK1\r\n//POS\r\n///NPOS 2,0,0,0,0,0\r\n///TOOL 0\r\n///POSTYPE PULSE\r\n///PULSE\r\nC00000=0,0,0,0,0,0\r\n///POSTYPE BASE\r\n///RECTAN\r\n///RCONF 0,0,0,0,0,0,0,0\r\nC00001=200.000,0.000,150.000,180.0000,0.0000,0.0000\r\n//INST\r\n///DATE 2021/01/15 09:30\r\n///ATTR SC,RW\r\n///GROUP1 RB1\r\nNOP\r\nMOVJ C00000 VJ=25.00\r\nMOVL C00001 V=100.0\r\nDOUT OT#(1) ON\r\nTIMER T=0.50\r\nMOVJ C00000 VJ=25.00\r\nEND\r\n`;
console.log('— Nhập .JBI');
const j = J.parse(src);
ok(!j.errors.length && j.name === 'PICK1' && Object.keys(j.pos).length === 2 && j.pos.C00000.type === 'pulse' && j.pos.C00001.type === 'base', 'Đọc tên job, 2 vị trí (xung + Descartes)');
const S = new Lab.Sim(); S.setScene('bai1'); S.P[60] = { xyz: [1, 2, 3, 0, 0, 0], q: null };
const r = J.toSim(j, n => !!S.P[n], q => S.tcpXYZ(q));
ok(r.map.C00000 === 61 && r.map.C00001 === 62 && /MOVJ P061 VJ=25\.00/.test(r.text) && /MOVL P062 V=100\.0/.test(r.text), 'C00000/C00001 → P061/P062 (bỏ qua P060 đang dùng)');
ok(r.P[61].q.every(v => Math.abs(v) < 1e-9) && Math.abs(r.P[61].xyz[2] - 334) < 0.01 && r.P[62].xyz.join() === '200,0,150,180,0,0', 'Vị trí xung → q + FK; vị trí Descartes giữ X Y Z Rx Ry Rz');
ok(!Inform.compileJob('PICK1', r.text).errors.length, 'Job nhập vào biên dịch được');
Object.assign(S.P, r.P); S.jobs = { MAIN: r.text }; S.job = 'MAIN'; S.setMode('PLAY'); S.servoReady(); S.start(); for (let i = 0; i < 1500 && S.runner.state === 'run'; i++) S.step(0.01);
ok(S.runner.state === 'done' && !S.alarms.length, 'Chạy job nhập từ .JBI tới END, không alarm');
ok(J.parse('NOP\nEND').errors.length === 2 && J.parse(src.replace('C00001=200.000,0.000,', 'C00001=')).errors.length === 1, 'Tệp thiếu //NAME, //INST hoặc vị trí thiếu số → báo lỗi');
{ const ju = J.parse('/JOB\n//NAME U1\n//POS\n///POSTYPE USER\n///USER 1\nC00000=10,20,30,180,0,0\n//INST\nNOP\nMOVL C00000 V=50\nEND');
  let thrown = false; try { J.toSim(ju, () => false, q => q); } catch (e) { thrown = /khung người dùng/.test(e.message); }
  const ru = J.toSim(ju, () => false, q => q, 60, v => [v[0] + 80, v[1] - 235, v[2] + 8, v[3], v[4], v[5]]);
  ok(thrown && ru.P[60].xyz.join() === '90,-215,38,180,0,0', 'Vị trí theo khung người dùng được đổi sang khung đế (thiếu khung → báo lỗi)'); }
console.log('— Xuất .JBI');
const out = J.build('main', 'NOP\nMOVJ P001 VJ=25.00\nEND', new Date(2026, 11, 2, 21, 5));
ok(out.startsWith('/JOB\r\n//NAME MAIN\r\n//POS\r\n///NPOS 0,0,0,0,0,0\r\n//INST\r\n///DATE 2026/12/02 21:05\r\n///ATTR SC,RW\r\n///GROUP1 RB1\r\nNOP\r\nMOVJ P001 VJ=25.00\r\nEND\r\n'), 'Đầu tệp đúng khuôn, xuống dòng CRLF');
ok(J.build('X', 'MOVJ P001 VJ=10').includes('NOP\r\nMOVJ P001 VJ=10\r\nEND'), 'Tự thêm NOP / END nếu thiếu');
const back = J.parse(out); ok(back.name === 'MAIN' && back.inst.join('|') === 'NOP|MOVJ P001 VJ=25.00|END', 'Xuất rồi nhập lại được đúng job');
ok(J.varList('MOVJ P001\nMOVL P002', { 1: { xyz: [200, 0, 150, 180, 0, 0] } }).join('|') === 'P001 = 200.000, 0.000, 150.000, 180.0000, 0.0000, 0.0000|P002 = (chưa dạy)', 'Bảng giá trị biến P dùng trong job');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử JBI đều qua');
