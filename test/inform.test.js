const I = require('../js/inform.js');
const outs = {}, ins = {}, log = [];
const host = {
  vars: {}, getIn: n => !!ins[n], getOut: n => !!outs[n], setOut: (n, v) => { outs[n] = v; log.push(`OT${n}=${v}`); },
  pulseOut: (n, t) => log.push(`PULSE${n} ${t}`), getPos: n => (n < 20 ? { n } : null), setPos() {}, addPos: (a) => a,
  startMove: s => { log.push(`${s.type}->P${s.pn} v=${s.vj ?? s.v}`); return { done: true }; }, stopMove() {},
  log: (m, l) => log.push(`[${l}] ${m}`),
};
const jobs = {
  MAIN: `0000 NOP
0001 CALL JOB: PICK-A1
0002 CALL JOB: PLACE-B
' vong lap theo I/O
SET B000 0
*LB1
IF ( IN#(5)=ON ) THEN
  SET B001 1
ELSEIF ( IN#(6)=ON ) THEN
  SET B001 2
ELSE
  SET B001 9
ENDIF
INC B000
JUMP *LB1 IF B000<3
WAIT IN#(7)=ON T=0.5
PULSE OT#(5) T=1.000
END`,
  'PICK-A1': `NOP
MOVJ P000 VJ=10.00
MOVJ P001 VJ=10.00
MOVJ P002 VJ=5.00 PL=0
DOUT OT#(1) ON
MOVJ P001 VJ=10.00
END`,
  'PLACE-B': `NOP
MOVJ P000 VJ=10.00
MOVL P008 V=20
DOUT #OT(1) OFF
END`,
};
const r = new I.Runner(host);
const res = r.load(jobs);
console.log('errors', res.errors, 'warnings', res.warnings);
ins[6] = 1;
r.start('MAIN');
for (let i = 0; i < 20 && r.state === 'run'; i++) r.tick(0.1);
console.log(log.join('\n'));
console.log('state', r.state, 'B000', host.vars.B000, 'B001', host.vars.B001);
// error cases
const bad = I.compileJob('BAD', 'MOVJ X1\nIF (B001=1)\nDOUT OT#(1) MAYBE\nCALL JOB:NOPE\nJUMP *NOWHERE\nFOO 1');
console.log(bad.errors.map(e => `${e.line}: ${e.msg}`).join('\n'));
// thiếu dấu ")" — trước đây bộ tách token lặp vô hạn (treo trang) với "WAIT IN#(1"
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
for (const [src, want] of [['WAIT IN#(1', 'Thiếu dấu ) trong IN#(1'], ['DOUT OT#(1 ON', 'Thiếu dấu ) trong OT#(1'], ['PULSE OT#(3 T=0.1', 'Thiếu dấu ) trong OT#(3'], ['IF ( IN#(5=ON ) THEN\nENDIF', 'Thiếu dấu ) trong IN#(5']]) {
  const c = I.compileJob('X', src); ok(c.errors.length >= 1 && c.errors[0].line === 1 && c.errors[0].msg === want, `"${src.split('\n')[0]}" → ${c.errors.map(e => e.msg).join('; ')}`);
}
ok(!I.compileJob('X', 'WAIT IN#(1)=ON\nWAIT IN#5=ON\nDOUT OT#(B010) ON').errors.length, 'IN#(1), IN#5, OT#(B010) vẫn hợp lệ');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); }
