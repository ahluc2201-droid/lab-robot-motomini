// jsguard.js — Chèn lời gọi kiểm tra vào điều kiện của mọi vòng lặp while / do…while / for(;;) trong mã JavaScript sinh viên gõ ở
// console Bài 4, để vòng lặp quên "await" không làm treo trang (luồng chính bị chiếm, nút Dừng không bấm được).
// Chỉ CHÈN chữ (không thêm dòng) nên số dòng trong thông báo lỗi giữ nguyên. Bỏ qua chuỗi, template, chú thích; for…of / for…in giữ nguyên.
// Logic thuần, test bằng node.
const JsGuard = (() => {
  function guardLoops(src, fn = '__g') {
    const s = String(src), n = s.length, ins = [];   // ins: [vị trí, chữ chèn]
    // bỏ qua chuỗi / template / chú thích bắt đầu ở i; trả về vị trí ngay sau nó (hoặc i nếu không phải)
    const skip = i => {
      const c = s[i], d = s[i + 1];
      if (c === '/' && d === '/') { const j = s.indexOf('\n', i); return j < 0 ? n : j; }
      if (c === '/' && d === '*') { const j = s.indexOf('*/', i + 2); return j < 0 ? n : j + 2; }
      if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && s[j] !== c) { if (s[j] === '\\') j++; if (s[j] === '\n' && c !== '`') break; j++; } return Math.min(n, j + 1); }
      return i;
    };
    const ws = i => { for (;;) { while (i < n && /\s/.test(s[i])) i++; if (s[i] === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) { i = skip(i); continue; } return i; } };
    // tìm ')' khớp với '(' ở vị trí o; trả về vị trí ')' và các ';' ở mức ngoài cùng
    const close = o => {
      let depth = 0, semis = [];
      for (let i = o; i < n;) {
        const j = skip(i); if (j !== i) { i = j; continue; }
        const c = s[i];
        if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) { depth--; if (depth === 0) return { end: i, semis }; }
        else if (c === ';' && depth === 1) semis.push(i);
        i++;
      }
      return null;
    };
    const word = /[A-Za-z0-9_$]/;
    for (let i = 0; i < n;) {
      const j = skip(i); if (j !== i) { i = j; continue; }
      const kw = s.startsWith('while', i) ? 'while' : s.startsWith('for', i) ? 'for' : null;
      if (!kw || (i > 0 && (word.test(s[i - 1]) || s[i - 1] === '.')) || word.test(s[i + kw.length] || '')) { i++; continue; }
      let p = ws(i + kw.length);
      if (kw === 'for' && s.startsWith('await', p)) { i = p; continue; }          // for await (… of …): luôn có await
      if (s[p] !== '(') { i++; continue; }
      const m = close(p); if (!m) break;
      if (kw === 'while') { ins.push([p + 1, `${fn}() && (`], [m.end, ')']); }
      else if (m.semis.length === 2) {
        const [a, b] = m.semis, mid = s.slice(a + 1, b);
        if (mid.trim()) ins.push([a + 1, ` ${fn}() && (`], [b, ')']); else ins.push([a + 1, ` ${fn}()`]);
      }
      i = p + 1;   // quét tiếp bên trong ngoặc (vòng lặp lồng nhau)
    }
    ins.sort((x, y) => y[0] - x[0]);
    let out = s; for (const [pos, t] of ins) out = out.slice(0, pos) + t + out.slice(pos);
    return out;
  }
  // bộ đếm cho console: ném lỗi khi luồng chính bị chiếm quá ms mili giây (không có lần nhường nào cho setInterval chạy)
  function watchdog(ms = 3000, isStopped = () => false, now = () => Date.now()) {
    let last = now(), k = 0;
    const beat = () => { last = now(); };
    const g = () => {
      if ((++k & 1023) === 0) {
        if (isStopped()) throw new Error('Đã dừng chương trình');
        if (now() - last > ms) throw new Error(`Vòng lặp chạy liên tục hơn ${ms / 1000} giây mà không nhường lượt (thiếu "await sleep(…)" hoặc "await request(…)"?) — đã dừng để trang không bị treo`);
      }
      return true;
    };
    return { g, beat };
  }
  return { guardLoops, watchdog };
})();
if (typeof module !== 'undefined') module.exports = JsGuard;
