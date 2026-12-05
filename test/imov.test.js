// Kiểm thử lệnh INFORM mới: IMOV (đi tương đối theo BF / TF / UF#(1)), SETE / GETE (đọc–ghi từng phần tử biến P, đơn vị 0.001 mm / 0.0001°)
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js'); global.Vision = require('../js/vision.js');
const Lab = require('../js/lab.js');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
function runJob(text, pts, offs = {}) {
  const S = new Lab.Sim(); S.setScene('bai1'); S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
  for (const [n, x] of Object.entries(pts)) S.setP(+n, x); for (const [n, x] of Object.entries(offs)) S.P[n] = { xyz: x.slice(), q: null };
  S.jobs = { MAIN: text }; S.job = 'MAIN'; S.setMode('PLAY'); S.servoReady(); S.start();
  for (let i = 0; i < 2000 && S.runner.state === 'run'; i++) S.step(0.01); return S;
}
const near = (a, b, e = 0.05) => a.every((v, i) => Math.abs(v - b[i]) < e);
console.log('— IMOV');
let S = runJob('NOP\nMOVJ P001 VJ=50.00\nIMOV P009 V=50.0\nEND', { 1: [200, 0, 150, 180, 0, 0] }, { 9: [0, 0, -50, 0, 0, 0] });
ok(S.runner.state === 'done' && near(S.tcpXYZ().slice(0, 3), [200, 0, 100]), `IMOV P009 (0, 0, −50) theo BF: TCP từ Z 150 xuống ${S.tcpXYZ()[2].toFixed(2)}`);
S = runJob('NOP\nMOVJ P001 VJ=50.00\nIMOV P009 V=50.0 TF\nEND', { 1: [200, 0, 150, 180, 0, 0] }, { 9: [0, 0, 30, 0, 0, 0] });
ok(S.runner.state === 'done' && near(S.tcpXYZ().slice(0, 3), [200, 0, 120]), `IMOV theo TF: dụng cụ hướng xuống nên +30 Z dụng cụ = xuống 30 mm (Z = ${S.tcpXYZ()[2].toFixed(2)})`);
S = runJob('NOP\nMOVJ P001 VJ=50.00\nIMOV P009 V=50.0\nIMOV P009 V=50.0\nEND', { 1: [180, -40, 150, 180, 0, 0] }, { 9: [10, 5, 0, 0, 0, 0] });
ok(near(S.tcpXYZ().slice(0, 3), [200, -30, 150]), `Hai lần IMOV cộng dồn: (${S.tcpXYZ().slice(0, 3).map(v => v.toFixed(1))})`);
S = runJob('NOP\nMOVJ P001 VJ=50.00\nIMOV P009 V=50.0\nEND', { 1: [200, 0, 150, 180, 0, 0] }, { 9: [0, 0, 900, 0, 0, 0] });
ok(S.runner.state !== 'done' && S.alarms.length > 0, 'IMOV ra ngoài vùng làm việc → báo lỗi, robot không chạy');
console.log('— Profile tốc độ (hình thang)');
{ const S = new Lab.Sim(); S.setScene('bai1'); S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; S.setP(1, [200, 0, 150, 180, 0, 0]); S.setP(2, [200, -120, 150, 180, 0, 0]);
  S.jobs = { MAIN: 'NOP\nMOVJ P001 VJ=40.00\nMOVL P002 V=100.0\nEND' }; S.job = 'MAIN'; S.setMode('PLAY'); S.servoReady(); S.start();
  let prev = S.tcpXYZ(), pq = S.q.slice(), vL = [], qJ = [0, 0, 0, 0, 0, 0], tL = 0;
  for (let i = 0; i < 1000 && S.runner.state === 'run'; i++) { S.step(0.01); const x = S.tcpXYZ(), c = S.runner.current && S.runner.current.src;
    if (c === 3) S.q.forEach((q, j) => { qJ[j] = Math.max(qJ[j], Math.abs(q - pq[j]) / 0.01); });
    if (c === 4) { vL.push(Math.hypot(x[0] - prev[0], x[1] - prev[1], x[2] - prev[2]) / 0.01); tL += 0.01; } prev = x; pq = S.q.slice(); }
  const vmax = Math.max(...vL), plateau = vL.filter(v => Math.abs(v - 100) < 0.5).length * 0.01;
  ok(vmax <= 100.5 && plateau > 0.8, `MOVL V=100: tốc độ TCP lớn nhất ${vmax.toFixed(1)} mm/s, giữ đúng 100 mm/s trong ${plateau.toFixed(2)} s (cả đoạn ${tL.toFixed(2)} s)`);
  ok(qJ.every((v, j) => v <= Kin.VMAX[j] * 0.4 + 0.5) && qJ.some((v, j) => Math.abs(v - Kin.VMAX[j] * 0.4) < 1), `MOVJ VJ=40: khớp chậm nhất chạy đúng 40 % tốc độ tối đa, không khớp nào vượt (${qJ.map(v => v.toFixed(0)).join(', ')} °/s)`); }
console.log('— SETE / GETE');
S = runJob('NOP\nGETE D000 P001 (3)\nSET D001 D000\nADD D001 25000\nSETE P002 (3) D001\nSETE P002 (1) 210000\nGETE D002 P001 (6)\nEND', { 1: [200, -10, 150, 180, 0, 0] });
ok(S.vars.D000 === 150000, `GETE D000 P001 (3) = ${S.vars.D000} (0.001 mm)`);
ok(S.P[2] && near(S.P[2].xyz, [210, 0, 175, 0, 0, 0]) && S.P[2].q === null, `SETE tạo/sửa P002 → (${S.P[2] && S.P[2].xyz.map(v => v.toFixed(1))}), q = null để giải lại IK khi MOV`);
S = runJob('NOP\nSET P003 P001\nGETE D000 P001 (3)\nSUB D000 40000\nSETE P003 (3) D000\nMOVL P003 V=100.0\nEND', { 1: [200, 0, 150, 180, 0, 0] });
ok(S.runner.state === 'done' && near(S.tcpXYZ().slice(0, 3), [200, 0, 110]), `Hạ điểm bằng GETE/SUB/SETE rồi MOVL: Z = ${S.tcpXYZ()[2].toFixed(2)}`);
S = runJob('NOP\nGETE D000 P007 (3)\nEND', {}); ok(S.runner.state !== 'done', 'GETE biến P chưa dạy → báo lỗi');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử IMOV / SETE / GETE đều qua');
