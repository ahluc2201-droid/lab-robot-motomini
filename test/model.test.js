// Kiểm thử mô hình CAD MotoMINI (models/motomini.bin): giải mã, kích thước khâu khớp với động học Kin
const fs = require('fs'), path = require('path');
const M = require('../js/model.js'), K = require('../js/kin.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const ab = M.fromBase64(fs.readFileSync(path.join(__dirname, '../models/motomini.b64.txt'), 'utf8')), buf = Buffer.from(ab);
const m = M.decode(ab);
console.log('— Mô hình CAD MotoMINI');
ok(m.parts.map(p => p.node).join() === 'base,S,L,U,R,B,T', 'Đủ 7 khâu gắn vào base, S, L, U, R, B, T');
ok(m.triangles > 20000 && m.triangles < 150000, `Số tam giác hợp lý cho web: ${m.triangles}`);
const bb = p => { const P = p.geo.P, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); } return { lo, hi }; };
const part = n => m.parts.find(p => p.node === n);
const nOk = m.parts.every(p => { const N = p.geo.N; for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l < 0.95 || l > 1.05) return false; } return true; });
ok(nOk, 'Pháp tuyến đơn vị');
// thể tích có dấu của từng khâu (lưới kín, tam giác hướng ra ngoài → dương)
const vol = p => { const { P, I } = p.geo; let v = 0; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } return v; };
ok(m.parts.every(p => vol(p) > 0), 'Mọi khâu có thể tích dương (tam giác quay ra ngoài): ' + m.parts.map(p => `${p.node} ${(vol(p) / 1000).toFixed(0)} cm³`).join(', '));
ok(bb(part('base')).lo[2] > -3 && Math.abs(bb(part('base')).lo[2]) < 3, 'Đáy đế nằm trên mặt bàn (Z ≈ 0)');
ok(K.D1 === 169 && K.A1 === 20 && K.A2 === 165 && K.D4 === 165 && K.D6 === 40, 'Động học khớp CAD: D1 169, A1 20, A2 165, D4 165, D6 40 mm');
const t = bb(part('T')); ok(Math.abs(t.hi[0] - 6) < 0.6 && Math.abs(t.hi[1] - 15.2) < 0.6, 'Mặt bích T: đường kính 30,4 mm, mặt ngoài cách tâm cổ tay 40 mm');
let bad = false; try { M.decode(new ArrayBuffer(16)); } catch (e) { bad = /định dạng/.test(e.message); } ok(bad, 'Tệp hỏng → báo lỗi rõ');
let cut = false; try { M.decode(buf.buffer.slice(buf.byteOffset, buf.byteOffset + 4000)); } catch (e) { cut = /cắt cụt/.test(e.message); } ok(cut, 'Tệp thiếu dữ liệu → báo lỗi');
const c = M.decode(M.fromBase64(fs.readFileSync(path.join(__dirname, '../models/yrc1000micro.b64.txt'), 'utf8')));
const cb = c.parts.reduce((a, p) => { const P = p.geo.P; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { a.lo[k] = Math.min(a.lo[k], P[i + k]); a.hi[k] = Math.max(a.hi[k], P[i + k]); } return a; }, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
ok(c.parts.every(p => p.node === 'yrc') && c.triangles > 10000 && c.triangles < 120000, `Tủ YRC1000micro: ${c.parts.length} khối, ${c.triangles} tam giác`);
ok(Math.abs(cb.lo[2]) < 1 && Math.abs(cb.hi[1] - cb.lo[1] - 425) < 2 && cb.hi[0] < 80 && cb.lo[0] > -320, 'Tủ: chân chạm kệ (Z = 0), rộng 425 mm, mặt đấu nối ở X ≈ 0 quay ra ngoài');
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử mô hình đều qua');
