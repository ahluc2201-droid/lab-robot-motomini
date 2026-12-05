global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js');
const fmt = b => `(${b.x.toFixed(0)},${b.y.toFixed(0)},${b.z.toFixed(0)} ${b.on || '-'})`;
function load(S, pts, jobs) { S.P[0] = { xyz: S.tcpXYZ([0,0,0,0,0,0]), q: [0,0,0,0,0,0] }; for (const [n, xyz] of Object.entries(pts)) S.setP(+n, xyz); S.jobs = { ...jobs }; }
const run = (S, sec, every) => { for (let t = 0; t < sec; t += 0.01) { S.step(0.01); every && every(S); } };
// ---- Bai 1: PLAY MAIN ----
let S = new Lab.Sim(); S.on(e => { if (e.level !== 'info') console.log('  ', e.level, e.msg); });
load(S, Ex.bai1Points, Ex.bai1Jobs);
S.setMode('PLAY'); S.servoReady(); S.job = 'MAIN'; S.start();
run(S, 60);
console.log('Bai1 runner', S.runner.state, 'blocks', S.blocks.map(fmt).join(' '));
// ---- Bai 1: IO job ----
S = new Lab.Sim(); load(S, Ex.bai1Points, Ex.bai1Jobs); let lamps = new Set();
S.setMode('PLAY'); S.servoReady(); S.job = 'IO'; S.start();
const seq = [[5, 6], [35, 4], [65, 5], [95, 7]]; // [time, switch idx] ; I7 (idx7) set for 3rd
let t = 0;
for (; t < 130; t += 0.01) {
  for (const [ts, sw] of seq) { if (Math.abs(t - ts) < 0.005) { S.panel.sw[sw] = 1; if (ts === 65) S.panel.sw[7] = 1; } if (Math.abs(t - ts - 3) < 0.005) S.panel.sw[sw] = 0; }
  S.step(0.01); for (let i = 4; i < 8; i++) if (S.panelLamp(i)) lamps.add('Q' + i);
}
console.log('IO runner', S.runner.state, 'lamps seen', [...lamps], 'blocks', S.blocks.map(fmt).join(' '), 'B010', S.vars.B010, 'B011', S.vars.B011);
// ---- Bai 2 ----
S = new Lab.Sim(); S.on(e => { if (e.level === 'err') console.log('  ', e.level, e.msg); }); S.reset('bai2'); load(S, Ex.bai2Points, Ex.bai2Jobs);
const c = S.ladder.load(Ex.bai2Ladder); console.log('ladder errors', c.errors);
S.setMode('PLAY'); S.servoReady(); S.job = 'MAIN'; S.start();
S.panel.btn[0] = 1; run(S, 0.1); S.panel.btn[0] = 0;
let placed = 0, prevDO2 = 0;
for (let k = 0; k < 9000; k++) { S.step(0.01); if (S.mem.DO_2 && !prevDO2) { placed++; } prevDO2 = S.mem.DO_2;
  if (S.mem.DO_2 && S.time % 6 < 0.01) { // nguoi dung lay vat ra khoi mam va bat I0 tren IO box
    const b = S.blocks.find(b => b.on === 'rotary'); if (b) { b.x = 600; b.y = 600; b.z = 0; b.on = null; } S.iobox.sw[0] = 1; S.step(0.05); S.iobox.sw[0] = 0; } }
console.log('Bai2 placed on rotary', placed, 'conveyor', S.conveyorOn, 'blocks', S.blocks.map(fmt).join(' '), 'runner', S.runner.state);
