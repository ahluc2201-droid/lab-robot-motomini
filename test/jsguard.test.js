// Kiểm thử chặn vòng lặp treo trang ở console Bài 4 (js/jsguard.js)
const G = require('../js/jsguard.js');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fails++; };
const AF = Object.getPrototypeOf(async function () {}).constructor;
const g = G.guardLoops;
console.log('— Chèn kiểm tra vào điều kiện vòng lặp');
ok(g('while (x < 3) x++;') === 'while (__g() && (x < 3)) x++;', 'while');
ok(g('for (let i = 0; i < 5; i++) {}') === 'for (let i = 0; __g() && ( i < 5); i++) {}', 'for (;;) có điều kiện');
ok(g('for (;;) { }') === 'for (; __g();) { }', 'for (;;) không điều kiện');
ok(g('do { a() } while (b)') === 'do { a() } while (__g() && (b))', 'do … while');
ok(g('for (const v of xs) f(v)') === 'for (const v of xs) f(v)' && g('for (k in o) {}') === 'for (k in o) {}', 'for…of / for…in giữ nguyên');
ok(g('const s = "while (1) {}"; // for (;;)\n/* while(true) */ format(1); x.for(1); awhile(2)') === 'const s = "while (1) {}"; // for (;;)\n/* while(true) */ format(1); x.for(1); awhile(2)', 'Bỏ qua chuỗi, chú thích, tên có chứa while/for');
ok(g('while (a) { for (;;) { while ((b)) {} } }') === 'while (__g() && (a)) { for (; __g();) { while (__g() && ((b))) {} } }', 'Vòng lặp lồng nhau');
ok(g('while (a') === 'while (a' && g('for (;') === 'for (;' && g('"abc') === '"abc' && g('/* while (1)') === '/* while (1)', 'Mã dở dang (thiếu ngoặc, chuỗi, chú thích chưa đóng) không làm treo và giữ nguyên');
const src = 'let a = 0;\nwhile (a < 10)\n  a++;\nfor (let i = 0;\n i < 2;\n i++) a += i;\nreturn a;';
ok(g(src).split('\n').length === src.split('\n').length, 'Không thêm dòng (giữ số dòng trong thông báo lỗi)');
console.log('— Chạy thật');
(async () => {
  let r = await new AF('__g', g(src))(() => true); ok(r === 11, `Mã có vòng lặp vẫn chạy đúng (${r})`);
  let t = 0; const wd = G.watchdog(200, () => false, () => t);
  let err = null; try { await new AF('__g', g('let i = 0; while (true) { i++; }'))(() => { t += 0.01; return wd.g(); }); } catch (e) { err = e; }
  ok(err && /liên tục hơn 0.2 giây/.test(err.message), 'while (true) không await → bị dừng với thông báo rõ: ' + (err && err.message.slice(0, 60)));
  err = null; t = 0; try { await new AF('__g', g('for (;;) {}'))(G.watchdog(100, () => false, () => (t += 0.01)).g); } catch (e) { err = e; } ok(!!err, 'for (;;) {} cũng bị dừng');
  let stop = false; const w2 = G.watchdog(1e9, () => stop); err = null;
  setTimeout(() => { stop = true; }, 0);
  try { await new AF('__g', 'sleep', g('let k = 0; while (true) { k++; if (k % 5000 === 0) await sleep(1); }'))(w2.g, ms => new Promise(r => setTimeout(r, ms))); } catch (e) { err = e; }
  ok(err && /Đã dừng/.test(err.message), 'Vòng lặp có await: nút Dừng vẫn có hiệu lực');
  const w3 = G.watchdog(50); const iv = setInterval(w3.beat, 5); err = null;
  try { await new AF('__g', 'sleep', g('for (let i = 0; i < 40; i++) await sleep(5); return 1;'))(w3.g, ms => new Promise(r => setTimeout(r, ms))); } catch (e) { err = e; } clearInterval(iv);
  ok(!err, 'Vòng lặp dài nhưng có await (nhường lượt) không bị dừng nhầm');
  if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử chặn vòng lặp đều qua');
})();
