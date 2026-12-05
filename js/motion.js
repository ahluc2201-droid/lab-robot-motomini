// motion.js — Trình thông dịch chương trình Motion kiểu MPE720 (MP3300), rút gọn cho Bài 3.
// Mỗi lệnh kết thúc bằng ";" (có thể bỏ ở cuối dòng). Ghi chú: " … hoặc ' … hoặc // … tới hết dòng.
//   VAR; TEN : GL100 [:= 0]; … END_VAR;    đặt tên cho thanh ghi (tùy chọn gán giá trị đầu)
//   ABS; INC;                              chế độ tọa độ tuyệt đối / tương đối (mặc định ABS)
//   MOV [A1]900 [B1]GL200;                 định vị nhanh: các trục bắt đầu cùng lúc, mỗi trục tốc độ riêng
//   MVS [B1]-1000 [C1]-200 F12000;         nội suy thẳng: các trục kết thúc cùng lúc, F = đơn vị tham chiếu/phút
//   ZRN [C1]0;                             về zero cách 19 (chỉ tín hiệu INPUT)
//   IOW DI_12==1;  TIM T50; (×10 ms)  TIM1MS T250; (ms)
//   WHILE cond; … WEND;   IF cond; … ELSE; … IEND;   END;
//   GL100 = GL100 + 10;  DO_5 = 1;  OB80000 = 1;  (gán thanh ghi / bit)
// Đơn vị tham chiếu 0.1 mm hoặc 0.1°  →  MOV [A1]900 = quay 90°.
// Host (lab.js) cung cấp: get(name), set(name,v), axisPos(ax), move(list, owner, sync) -> {err}|handle,
//   zrn(axes, owner) -> {err}|handle, isDone(handle) -> true/false/'alarm', abort(owner), pause(owner, bool), log(msg, level).
const Motion = (() => {
  const LD = (typeof Ladder !== 'undefined') ? Ladder : require('./ladder.js');
  const AXES = ['A1', 'B1', 'C1'];
  const RAPID = { A1: 50, B1: 50, C1: 50 };             // tốc độ định vị nhanh (°/s hoặc mm/s)
  const READ_RE = /^((GL|ML|MW|GW|DL|DW|MF|DF)\d+|(DB|MB)\d+|M\d+|T\d+|C\d+|(DI|DO)_\d+|SB\d+|[A-Z]+\d*\.[A-Z]+)$/;
  const WRITE_RE = /^((GL|ML|MW|GW|DL|DW|MF|DF)\d+|(DB|MB)\d+|M\d+|DO_\d+|[A-Z]\d\.(SERVO|ACLR)|MPM\d+\.(PAUSE|ARST))$/;

  class MotionError extends Error { constructor(msg, line) { super(msg); this.line = line; } }

  function tokenize(s, line) {
    const out = []; const re = /\s*(\[\s*[A-Za-z]\d\s*\]|==|!=|<>|<=|>=|:=|&&|\|\||[-+*/()<>=:]|[A-Za-z_][A-Za-z0-9_.]*|\d+(?:\.\d+)?)/y;
    let m; re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      const at = re.lastIndex; m = re.exec(s);
      if (!m) { const rest = s.slice(at).trim(); if (!rest) break; throw new MotionError(`Ký tự không hợp lệ: "${rest[0]}"`, line); }
      out.push(m[1].replace(/\s+/g, ''));
    }
    return out;
  }

  // ---------- biểu thức ----------
  function parseExpr(t, ctx) {
    let p = 0;
    const peek = () => t[p], next = () => t[p++];
    const err = msg => { throw new MotionError(msg, ctx.line); };
    const reg = w => {
      let n = ctx.alias[w.toUpperCase()] || w;
      n = LD.norm(n);
      if (!READ_RE.test(n)) err(`Tên thanh ghi không hợp lệ: ${w} (dùng GL100, DI_12, DO_5, SB1, A1.POS…)`);
      return n;
    };
    function primary() {
      const w = next();
      if (w === undefined) err('Biểu thức bị thiếu');
      if (w === '(') { const e = or(); if (next() !== ')') err('Thiếu dấu ) trong biểu thức'); return e; }
      if (w === '-') { const e = primary(); return g => -e(g); }
      if (/^\d/.test(w)) { const v = +w; return () => v; }
      if (/^H[0-9A-F]+$/i.test(w) && !ctx.alias[w.toUpperCase()]) { const v = parseInt(w.slice(1), 16); return () => v; }   // hằng số hex: H00FF
      if (/^[A-Za-z_]/.test(w)) { const n = reg(w); return g => g(n); }
      err(`Không hiểu "${w}" trong biểu thức`);
    }
    function mul() { let a = primary(); while (peek() === '*' || peek() === '/') { const op = next(), b = primary(), x = a; a = op === '*' ? g => x(g) * b(g) : g => { const d = b(g); if (!d) throw new MotionError('Chia cho 0', ctx.line); return x(g) / d; }; } return a; }
    function add() { let a = mul(); while (peek() === '+' || peek() === '-') { const op = next(), b = mul(), x = a; a = op === '+' ? g => x(g) + b(g) : g => x(g) - b(g); } return a; }
    const CMP = { '==': (a, b) => a == b, '=': (a, b) => a == b, '!=': (a, b) => a != b, '<>': (a, b) => a != b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };
    function cmp() { const a = add(); if (CMP[peek()]) { const f = CMP[next()], b = add(); return g => (f(a(g), b(g)) ? 1 : 0); } return a; }
    function and() { let a = cmp(); while (peek() === '&&') { next(); const b = cmp(), x = a; a = g => (x(g) && b(g) ? 1 : 0); } return a; }
    function or() { let a = and(); while (peek() === '||') { next(); const b = and(), x = a; a = g => (x(g) || b(g) ? 1 : 0); } return a; }
    const api = { p: () => p, set: v => { p = v; }, primary, or, peek, next, reg };
    return api;
  }
  function exprAll(t, ctx, what) {
    if (!t.length) throw new MotionError(`${what} cần một điều kiện / biểu thức`, ctx.line);
    const P = parseExpr(t, ctx); const e = P.or();
    if (P.p() < t.length) throw new MotionError(`Thừa "${t[P.p()]}" sau ${what}`, ctx.line);
    return e;
  }

  // ---------- biên dịch ----------
  function compile(text) {
    const ins = [], errors = [], alias = {}, inits = [];
    const blocks = []; let inVar = false;
    const stmts = [];
    String(text).split('\n').forEach((raw, i) => {
      const s = raw.replace(/(\/\/|["']).*$/, '');
      s.split(';').forEach(piece => { const st = piece.trim(); if (st) stmts.push({ s: st, line: i + 1 }); });
    });
    for (const { s, line } of stmts) {
      const ctx = { line, alias };
      try {
        const t = tokenize(s, line), op = t[0].toUpperCase();
        if (inVar) {
          if (op === 'END_VAR') { inVar = false; continue; }
          if (t[1] !== ':' || !t[2]) throw new MotionError('Khai báo biến dạng:  TEN : GL100;  hoặc  TEN : GL100 := 0;', line);
          if (!/^[A-Za-z_]\w*$/.test(t[0]) || READ_RE.test(LD.norm(t[0]))) throw new MotionError(`Tên biến không hợp lệ hoặc trùng tên thanh ghi: ${t[0]}`, line);
          const r = LD.norm(t[2]); if (!WRITE_RE.test(r)) throw new MotionError(`Biến phải gắn với thanh ghi ghi được (GL…, DB…, DO_…): ${t[2]}`, line);
          alias[op] = r;
          if (t[3] === ':=') { const e = exprAll(t.slice(4), ctx, 'giá trị đầu'); inits.push({ reg: r, e }); }
          else if (t.length > 3) throw new MotionError(`Thừa "${t[3]}" trong khai báo`, line);
          continue;
        }
        const one = o => { if (t.length > 1) throw new MotionError(`${op} không cần tham số`, line); ins.push({ op: o, line }); };
        switch (op) {
          case 'VAR': if (ins.length) throw new MotionError('VAR … END_VAR phải đặt ở đầu chương trình', line); inVar = true; break;
          case 'END_VAR': throw new MotionError('END_VAR không có VAR tương ứng', line);
          case 'ABS': one('abs'); break;
          case 'INC': one('inc'); break;
          case 'END': case 'RET': one('end'); break;
          case 'MOV': case 'MVS': case 'MVT': case 'ZRN': case 'POS': {
            const axes = [], seen = new Set(); let f = null, tm = null, p = 1;
            while (p < t.length) {
              const w = t[p];
              const am = /^\[([A-Za-z]\d)\]$/.exec(w);
              if (am) {
                const ax = am[1].toUpperCase(); if (!AXES.includes(ax)) throw new MotionError(`Không có trục ${ax} (dùng A1, B1, C1)`, line);
                if (seen.has(ax)) throw new MotionError(`Trục ${ax} xuất hiện hai lần trong một lệnh`, line); seen.add(ax);
                const P = parseExpr(t.slice(p + 1), ctx);
                if (t[p + 1] === undefined || /^\[/.test(t[p + 1])) throw new MotionError(`Thiếu giá trị sau [${ax}]`, line);
                const e = P.primary(); axes.push({ ax, e }); p += 1 + P.p(); continue;
              }
              const fm = /^F(\d+(?:\.\d+)?)$/i.exec(w);
              if (op === 'MVS' && (fm || /^F$/i.test(w))) {
                if (fm) { const v = +fm[1]; f = () => v; p++; }
                else { const P = parseExpr(t.slice(p + 1 + (t[p + 1] === '=' ? 1 : 0)), ctx); f = P.primary(); p += 1 + (t[p + 1] === '=' ? 1 : 0) + P.p(); }
                continue;
              }
              const tmm = /^T(\d+(?:\.\d+)?)$/i.exec(w);
              if (op === 'MVT' && (tmm || /^T$/i.test(w))) {   // MVT … T1000: tới đích sau đúng 1000 ms
                if (tmm) { const v = +tmm[1]; tm = () => v; p++; }
                else { const P = parseExpr(t.slice(p + 1 + (t[p + 1] === '=' ? 1 : 0)), ctx); tm = P.primary(); p += 1 + (t[p + 1] === '=' ? 1 : 0) + P.p(); }
                continue;
              }
              throw new MotionError(`Không hiểu "${w}" trong lệnh ${op} (dạng ${op} [B1]-1000 [C1]GL100${op === 'MVS' ? ' F12000' : op === 'MVT' ? ' T1000' : ''};)`, line);
            }
            if (!axes.length) throw new MotionError(`${op} cần ít nhất một trục, ví dụ ${op} [C1]0;`, line);
            if (op === 'MVT' && !tm) throw new MotionError('MVT cần thời gian, ví dụ MVT [B1]-1000 T1000;  (ms)', line);
            ins.push({ op: op.toLowerCase(), axes, f, tm, line }); break;
          }
          case 'IOW': ins.push({ op: 'iow', cond: exprAll(t.slice(1), ctx, 'IOW'), line }); break;
          case 'TIM': case 'TIM1MS': {
            let rest = t.slice(1), unit = op === 'TIM' ? 10 : 1;
            if (!rest.length) throw new MotionError(`${op} cần thời gian, ví dụ ${op} T50;`, line);
            const tm = /^T(\d+)$/i.exec(rest[0]);
            let e;
            if (tm && rest.length === 1) { const v = +tm[1]; e = () => v; }
            else { if (/^T$/i.test(rest[0])) rest = rest.slice(rest[1] === '=' ? 2 : 1); e = exprAll(rest, ctx, op); }
            ins.push({ op: 'tim', e, unit, line }); break;
          }
          case 'WHILE': { const k = ins.length; ins.push({ op: 'while', cond: exprAll(t.slice(1), ctx, 'WHILE'), line }); blocks.push({ k, kind: 'while' }); break; }
          case 'WEND': { const b = blocks.pop(); if (!b || b.kind !== 'while') throw new MotionError('WEND không có WHILE tương ứng', line); ins[b.k].end = ins.length; ins.push({ op: 'wend', start: b.k, line }); break; }
          case 'FOR': {   // FOR GL1 = 1 TO 10 BY 1; … NEXT;
            const up = t.map(x => x.toUpperCase()), iTo = up.indexOf('TO'), iBy = up.indexOf('BY');
            if (t[2] !== '=' || iTo < 0) throw new MotionError('Cú pháp: FOR GL1 = 1 TO 10 BY 1;', line);
            const tgt = alias[t[1].toUpperCase()] || LD.norm(t[1]); if (!WRITE_RE.test(tgt)) throw new MotionError(`Biến đếm của FOR phải ghi được (GL…, ML…): ${t[1]}`, line);
            const from = exprAll(t.slice(3, iTo), ctx, 'FOR (giá trị đầu)'), to = exprAll(t.slice(iTo + 1, iBy < 0 ? t.length : iBy), ctx, 'FOR (giá trị cuối)'), by = iBy < 0 ? () => 1 : exprAll(t.slice(iBy + 1), ctx, 'FOR (bước)');
            const k = ins.length; ins.push({ op: 'for', reg: tgt, from, to, by, line }); blocks.push({ k, kind: 'for' }); break;
          }
          case 'NEXT': { const b = blocks.pop(); if (!b || b.kind !== 'for') throw new MotionError('NEXT không có FOR tương ứng', line); ins[b.k].end = ins.length; ins.push({ op: 'next', start: b.k, line }); break; }
          case 'IF': { const k = ins.length; ins.push({ op: 'if', cond: exprAll(t.slice(1), ctx, 'IF'), line }); blocks.push({ k, kind: 'if' }); break; }
          case 'ELSE': { const b = blocks[blocks.length - 1]; if (!b || b.kind !== 'if' || b.els !== undefined) throw new MotionError('ELSE không nằm trong IF … IEND', line); if (t.length > 1) throw new MotionError('ELSE đứng riêng một lệnh: ELSE;', line); b.els = ins.length; ins[b.k].els = ins.length; ins.push({ op: 'else', line }); break; }
          case 'IEND': case 'ENDIF': { const b = blocks.pop(); if (!b || b.kind !== 'if') throw new MotionError('IEND không có IF tương ứng', line); ins[b.k].end = ins.length; if (b.els !== undefined) ins[b.els].end = ins.length; ins.push({ op: 'iend', line }); break; }
          default: {
            const ai = t.indexOf('=');
            if (ai === 1) {
              const tgt = alias[op] || LD.norm(t[0]);
              if (!READ_RE.test(tgt)) throw new MotionError(`Lệnh không được hỗ trợ: ${t[0]}`, line);
              if (!WRITE_RE.test(tgt)) throw new MotionError(`Không ghi được vào ${t[0]} (ngõ vào hoặc bit trạng thái chỉ đọc)`, line);
              ins.push({ op: 'set', reg: tgt, e: exprAll(t.slice(2), ctx, 'phép gán'), line }); break;
            }
            throw new MotionError(`Lệnh không được hỗ trợ: ${t[0]}`, line);
          }
        }
      } catch (e) { if (e instanceof MotionError) errors.push({ line: e.line || line, msg: e.message }); else throw e; }
    }
    if (inVar) errors.push({ line: stmts.length ? stmts[stmts.length - 1].line : 1, msg: 'Thiếu END_VAR' });
    for (const b of blocks) errors.push({ line: ins[b.k].line, msg: b.kind === 'while' ? 'WHILE thiếu WEND' : b.kind === 'for' ? 'FOR thiếu NEXT' : 'IF thiếu IEND' });
    if (!errors.length && !ins.some(i => i.op === 'end')) errors.push({ line: stmts.length ? stmts[stmts.length - 1].line : 1, msg: 'Chương trình cần lệnh END; ở cuối' });
    return { ins, errors, alias, inits };
  }

  // ---------- thực thi ----------
  const name = n => 'MPM' + String(n).padStart(3, '0');
  class Engine {
    constructor(host) { this.host = host; this.progs = {}; }
    load(n, text) { const c = compile(text); const p = this.progs[n] || (this.progs[n] = { n, rt: { state: 'idle' } }); p.text = text; if (!c.errors.length) p.comp = c; p.lastErrors = c.errors; return c; }
    remove(n) { this.stop(n); delete this.progs[n]; }
    state(n) { const p = this.progs[n]; return p ? p.rt.state : 'none'; }
    start(n) {
      const p = this.progs[n], H = this.host;
      if (!p || !p.comp) { H.log(`${name(n)}: chưa có chương trình hợp lệ để chạy`, 'warn'); return false; }
      if (p.lastErrors && p.lastErrors.length) { H.log(`${name(n)}: chương trình còn lỗi cú pháp — sửa rồi biên dịch lại`, 'err'); return false; }
      if (p.rt.state === 'alarm') { H.log(`${name(n)}: đang alarm, cần reset alarm trước khi chạy`, 'warn'); return false; }
      if (p.rt.state === 'run' || p.rt.state === 'hold') return true;
      p.rt = { state: 'run', pc: 0, abs: true, f: 12000, wait: null, line: null };
      try { for (const it of p.comp.inits) H.set(it.reg, it.e(H.get)); } catch (e) { this.fail(n, e.message); return false; }
      H.log(`${name(n)}: bắt đầu chạy`, 'ok'); return true;
    }
    stop(n, quiet) { const p = this.progs[n]; if (!p) return; const was = p.rt.state; if (was === 'done') p.rt = { state: 'idle' }; if (was === 'run' || was === 'hold') { this.host.abort(n); p.rt = { state: 'idle' }; if (!quiet) this.host.log(`${name(n)}: dừng`); } }
    pause(n, on) {
      const p = this.progs[n]; if (!p) return; const r = p.rt;
      if (on && r.state === 'run') { r.state = 'hold'; this.host.pause(n, true); this.host.log(`${name(n)}: tạm dừng`); }
      else if (!on && r.state === 'hold') { r.state = 'run'; this.host.pause(n, false); this.host.log(`${name(n)}: tiếp tục`); }
    }
    fail(n, msg) { const p = this.progs[n]; if (!p) return; this.host.abort(n); p.rt = { state: 'alarm', msg, line: p.rt.line }; this.host.log(`${name(n)} ALARM: ${msg}`, 'err'); }
    resetAlarm(n) { const p = this.progs[n]; if (p && p.rt.state === 'alarm') { p.rt = { state: 'idle' }; this.host.log(`${name(n)}: đã reset alarm`, 'ok'); } }
    tick(dt) { for (const p of Object.values(this.progs)) if (p.rt.state === 'run') this.run(p, dt); }
    run(p, dt) {
      const r = p.rt, H = this.host, ins = p.comp.ins, g = H.get;
      if (r.wait && r.wait.kind === 'tim') r.wait.left -= dt;
      let budget = 400;
      try {
        while (r.state === 'run' && budget-- > 0) {
          if (r.wait) {
            const w = r.wait;
            if (w.kind === 'tim') { if (w.left > 1e-9) return; }
            else if (w.kind === 'iow') { if (!w.cond(g)) return; }
            else { const d = H.isDone(w.h); if (d === 'alarm') { if (r.state === 'run') this.fail(p.n, w.h.err || 'Trục báo alarm'); return; } if (!d) return; }
            r.wait = null;
          }
          const it = ins[r.pc];
          if (!it) { r.state = 'done'; H.log(`${name(p.n)}: chạy xong (END)`, 'ok'); return; }
          r.pc++; r.line = it.line;
          switch (it.op) {
            case 'abs': r.abs = true; break;
            case 'inc': r.abs = false; break;
            case 'end': r.state = 'done'; H.log(`${name(p.n)}: chạy xong (END)`, 'ok'); return;
            case 'set': H.set(it.reg, it.e(g)); break;
            case 'iow': r.wait = { kind: 'iow', cond: it.cond }; break;
            case 'tim': { const v = it.e(g); if (!(v >= 0)) throw new MotionError('Thời gian TIM phải ≥ 0', it.line); r.wait = { kind: 'tim', left: v * it.unit / 1000 }; break; }
            case 'while': if (!it.cond(g)) r.pc = it.end + 1; break;
            case 'wend': r.pc = it.start; break;
            case 'for': { const b = it.by(g); if (!b) throw new MotionError('BY của FOR không được bằng 0', it.line); const v = it.from(g); H.set(it.reg, v); if (b > 0 ? v > it.to(g) : v < it.to(g)) r.pc = it.end + 1; break; }
            case 'next': { const f = ins[it.start], b = f.by(g); if (!b) throw new MotionError('BY của FOR không được bằng 0', f.line); const v = g(f.reg) + b; H.set(f.reg, v); if (b > 0 ? v <= f.to(g) : v >= f.to(g)) r.pc = it.start + 1; break; }
            case 'if': if (!it.cond(g)) r.pc = it.els !== undefined ? it.els + 1 : it.end + 1; break;
            case 'else': r.pc = it.end + 1; break;
            case 'iend': break;
            case 'pos': { for (const a of it.axes) { const v = a.e(g) / 10; if (!isFinite(v)) throw new MotionError(`Giá trị trục ${a.ax} không hợp lệ`, it.line); if (H.setPos) H.setPos(a.ax, v); } break; }
            case 'zrn': { const h = H.zrn(it.axes.map(a => a.ax), p.n); if (h.err) { this.fail(p.n, h.err); return; } r.wait = { kind: 'move', h }; break; }
            case 'mov': case 'mvs': case 'mvt': {
              const list = it.axes.map(a => { const v = a.e(g) / 10; if (!isFinite(v)) throw new MotionError(`Giá trị trục ${a.ax} không hợp lệ`, it.line); const cur = H.axisPos(a.ax); return { ax: a.ax, from: cur, target: r.abs ? v : cur + v }; });
              if (it.op === 'mov') list.forEach(m => { m.v = RAPID[m.ax]; });
              else if (it.op === 'mvt') { const T = it.tm(g) / 1000; if (!(T > 0)) throw new MotionError('Thời gian T của MVT phải > 0', it.line); list.forEach(m => { m.v = Math.max(1e-3, Math.abs(m.target - m.from) / T); }); }
              else {
                if (it.f) { const f = it.f(g); if (!(f > 0)) throw new MotionError('Tốc độ F phải > 0', it.line); r.f = f; }
                const v = r.f / 10 / 60, L = Math.hypot(...list.map(m => m.target - m.from)), T = L / v;
                list.forEach(m => { m.v = T > 0 ? Math.abs(m.target - m.from) / T : v; });
              }
              const h = H.move(list, p.n, it.op !== 'mov'); if (h.err) { this.fail(p.n, h.err); return; }
              r.wait = { kind: 'move', h }; break;
            }
          }
        }
      } catch (e) { if (e instanceof MotionError) this.fail(p.n, `dòng ${e.line}: ${e.message}`); else throw e; }
    }
  }
  return { compile, tokenize, Engine, AXES, RAPID, name, READ_RE, WRITE_RE };
})();
if (typeof module !== 'undefined') module.exports = Motion;
