const L = require('../js/ladder.js');
const prog = `// Bai 2 - Yeu cau 1.1
[DI_0 | M0] /DI_1 -> (M0)
M0 /DI_11 -> (DO_0)
M0 DI_11 -> (DO_1)
P:DI_12 -> (S DO_2) (S DO_24)
DI_24 -> (R DO_2)
   -> (R DO_24)
SB1 /T1 -> (TON T0 250)
T0 -> (TON T1 250)
{GL100 >= 3} -> (DO_19)
P:DI_3 -> (ADD GL100 1)`;
const c = L.compile(prog); console.log('errors', c.errors, 'rungs', c.rungs.length);
const mem = {}; const s = new L.Scanner(mem); s.load(prog);
const run = (n, f) => { for (let i = 0; i < n; i++) { f && f(i); s.scan(0.01); } };
mem.DI_0 = 1; run(1); mem.DI_0 = 0; run(1); console.log('after start DO_0', mem.DO_0, 'DO_1', mem.DO_1);
mem.DI_11 = 1; run(1); console.log('sensor: DO_0', mem.DO_0, 'DO_1', mem.DO_1);
mem.DI_12 = 1; run(2); mem.DI_12 = 0; run(1); console.log('robot pulse: DO_2', mem.DO_2, 'DO_24', mem.DO_24);
mem.DI_24 = 1; run(1); console.log('reset: DO_2', mem.DO_2, 'DO_24', mem.DO_24);
mem.DI_1 = 1; run(1); console.log('stop M0', mem.M0);
let toggles = 0, prev = 0; run(200, () => { if (mem.T0 !== prev) { toggles++; prev = mem.T0; } }); console.log('blink toggles in 2s', toggles);
for (let k = 0; k < 3; k++) { mem.DI_3 = 1; run(1); mem.DI_3 = 0; run(1); } console.log('GL100', mem.GL100, 'DO_19', mem.DO_19);
console.log(L.compile('DI_0 (DO_0)\n[DI_1 DI_2 -> (DO_1)\nDI_x -> (DO_2)\nDI_0 -> (FOO 1)').errors);
// lệnh số mới + so sánh viết sai
{
  let fails = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
  const L2 = require('../js/ladder.js'), m = { GL100: 7 }, s = new L2.Scanner(m);
  ok(!s.load('DI_0 -> (MUL GL100 3)\nDI_1 -> (DIV GL100 2)\nDI_2 -> (INC GL101) (DEC GL102)\nDI_3 -> (DIV GL100 0)\n{GL100 >= 10} -> (DO_3)\nDI_4 -> (SET M7)').errors.length, 'MUL / DIV / INC / DEC / SET biên dịch được');
  const st = k => { m[k] = 1; s.scan(0.01); s.scan(0.01); m[k] = 0; s.scan(0.01); };
  st('DI_0'); ok(m.GL100 === 21 && m.DO_3 === 1, 'MUL một lần ở cạnh lên (7 × 3 = 21), so sánh {GL100 >= 10} bật DO_3');
  st('DI_1'); ok(m.GL100 === 10, 'DIV lấy phần nguyên (21 / 2 = 10)');
  st('DI_2'); st('DI_2'); ok(m.GL101 === 2 && m.GL102 === -2, 'INC / DEC mỗi cạnh lên một lần');
  st('DI_3'); ok(m.GL100 === 10 && m.SB403 === 1, 'Chia cho 0: giữ nguyên, bật SB403');
  st('DI_4'); ok(m.M7 === 1, '(SET M7) giống (S M7)');
  ok(/ngoặc nhọn/.test(L2.compile('[GL100 > 5] -> (DO_3)').errors[0].msg) && /ngoặc nhọn/.test(L2.compile('GL100>5 -> (DO_3)').errors[0].msg), 'So sánh viết sai ([GL100 > 5], GL100>5) → gợi ý viết {GL100 > 5}');
  ok(!L2.compile('A1.RUNNING -> (DO_16)\nMSG1.ERR -> (DO_31)').errors.length, 'Bit có dấu chấm (A1.RUNNING, MSG1.ERR) vẫn là tiếp điểm hợp lệ');
  if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); }
}
