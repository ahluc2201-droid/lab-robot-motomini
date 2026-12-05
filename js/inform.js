// inform.js — Trình biên dịch + thực thi ngôn ngữ INFORM (tập con của YRC1000micro)
// Host phải cung cấp: getIn(n), getOut(n), setOut(n,v), pulseOut(n,sec), startMove(spec) -> {done},
// stopMove(m), getPos(n) -> biến P, log(msg,level), vars (B/I/D/R).
const Inform = (() => {
  class InformError extends Error { constructor(msg, job, line) { super(msg); this.job = job; this.line = line; } }

  // ---------- tách token ----------
  function tokenize(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"') { const j = s.indexOf('"', i + 1); out.push({ t: 'str', v: s.slice(i + 1, j < 0 ? s.length : j) }); i = j < 0 ? s.length : j + 1; continue; }
      const two = s.slice(i, i + 2);
      if (['<>', '>=', '<=', '=='].includes(two)) { out.push({ t: 'op', v: two === '==' ? '=' : two }); i += 2; continue; }
      if ('=<>()[],'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
      const m = /^[#*A-Za-z0-9_.:+\-$]+/.exec(s.slice(i));
      if (m) {
        // IN#(5), OT#(1), #OT(1) -> một token
        let w = m[0]; i += w.length;
        const io = /^(IN|OT|OUT|IG|OG|#OT|#IN)#?$/i.exec(w);
        // chỉ nhận "(số)" ngay sau tên I/O; thiếu ')' (gõ dở "WAIT IN#(1") → token "IN#(1" để báo lỗi rõ. Trước đây indexOf(')') = −1 làm i quay về 0 → lặp vô hạn, treo trang
        if (io && s[i] === '(') { const m2 = /^\(\s*[A-Za-z0-9_]*\s*\)?/.exec(s.slice(i))[0]; w += m2.replace(/\s+/g, ''); i += m2.length; }
        out.push({ t: 'w', v: w }); continue;
      }
      out.push({ t: 'op', v: c }); i++;
    }
    return out;
  }

  const ioRe = /^#?(IN|OT|OUT|IG|OG)#?(?:\((\d+|[BID]\d+)\)|(\d+|[BID]\d+))$/i;   // ngoặc phải đủ cặp: IN#(5) hoặc IN#5
  function parseIO(w) {
    const m = ioRe.exec(w); if (!m) return null;
    let kind = m[1].toUpperCase(); if (kind === 'OUT') kind = 'OT';
    const a = m[2] || m[3], n = /^\d+$/.test(a) ? +a : { v: a.toUpperCase() };
    return { io: kind, n, typo: w.startsWith('#') };
  }
  const varRe = /^([BIDR])(\d{1,3})$/i, posRe = /^P(\d{1,3})$/i, posIdx = /^P\[([BID]\d{1,3})\]$/i;

  // ---------- biểu thức điều kiện ----------
  // cond := term ((AND|OR) term)* ; term := '(' cond ')' | operand op operand | IO (=ON ngầm)
  function parseCond(toks, pos, jobName, lineNo) {
    let p = pos;
    const operand = () => {
      const t = toks[p++]; if (!t) throw new InformError('Thiếu toán hạng trong điều kiện', jobName, lineNo);
      const io = parseIO(t.v);
      if (io) return { k: 'io', io };
      if (/^(ON|OFF)$/i.test(t.v)) return { k: 'num', v: /^ON$/i.test(t.v) ? 1 : 0 };
      if (varRe.test(t.v)) return { k: 'var', v: t.v.toUpperCase() };
      if (/^-?\d+(\.\d+)?$/.test(t.v)) return { k: 'num', v: +t.v };
      if (t.v.includes('(') && !t.v.includes(')')) throw new InformError(`Thiếu dấu ) trong ${t.v}`, jobName, lineNo);
      throw new InformError(`Toán hạng không hợp lệ: ${t.v}`, jobName, lineNo);
    };
    const term = () => {
      if (toks[p] && toks[p].v === '(') { p++; const c = expr(); if (!toks[p] || toks[p].v !== ')') throw new InformError('Thiếu dấu )', jobName, lineNo); p++; return c; }
      const a = operand();
      const op = toks[p] && ['=', '<>', '>', '<', '>=', '<='].includes(toks[p].v) ? toks[p++].v : null;
      if (!op) return { k: 'cmp', a, op: '=', b: { k: 'num', v: 1 } };
      return { k: 'cmp', a, op, b: operand() };
    };
    const expr = () => {
      let l = term();
      while (toks[p] && /^(AND|OR)$/i.test(toks[p].v)) { const o = toks[p++].v.toUpperCase(); l = { k: o, l, r: term() }; }
      return l;
    };
    const c = expr();
    return { c, p };
  }

  // ---------- biên dịch một dòng ----------
  function compileLine(raw, jobName, lineNo) {
    let s = raw.replace(/\r/g, '').trim();
    s = s.replace(/^\d{4}\s+/, '');                           // bỏ địa chỉ 0000
    if (!s || /^JOB\s*:/i.test(s)) return null;
    if (s.startsWith("'") || s.startsWith('‘') || s.startsWith('//')) return { op: 'NOP', comment: true, raw: s };
    if (s.startsWith('*')) return { op: 'LABEL', label: s.split(/\s/)[0].toUpperCase(), raw: s };
    const toks = tokenize(s);
    const op = toks[0].v.toUpperCase();
    const ins = { op, raw: s, warn: [] };
    const err = m => { throw new InformError(m, jobName, lineNo); };
    { const b = toks.find(t => t.t === 'w' && /^#?(IN|OT|OUT|IG|OG)#?\(/i.test(t.v) && !t.v.includes(')')); if (b) err(`Thiếu dấu ) trong ${b.v.split(/\s/)[0]}`); }
    // tách "IF điều kiện" ở đuôi lệnh (JUMP/CALL/RET/PAUSE) và UNTIL
    const tailCond = kw => {
      const i = toks.findIndex((t, k) => k > 0 && t.v.toUpperCase() === kw);
      if (i < 0) return null;
      const { c, p } = parseCond(toks, i + 1, jobName, lineNo);
      if (p < toks.length) err(`Thừa ký tự sau điều kiện: ${toks[p].v}`);
      toks.length = i; return c;
    };
    const kv = (from) => {
      const o = {};
      for (let k = from; k < toks.length; k++) {
        if (toks[k + 1] && toks[k + 1].v === '=') { o[toks[k].v.toUpperCase()] = toks[k + 2] ? toks[k + 2].v : ''; k += 2; }
      }
      return o;
    };
    const num = (v, name) => { if (v === undefined || v === '') err(`Thiếu giá trị ${name}`); if (varRe.test(v)) return { v: v.toUpperCase() }; if (isNaN(+v)) err(`Giá trị ${name} không hợp lệ: ${v}`); return +v; };
    switch (op) {
      case 'NOP': case 'END': case 'ELSE': case 'ENDIF': case 'ENDWHILE': case 'SFTOF': break;
      case 'MOVJ': case 'MOVL': case 'MOVC': case 'MOVS': {
        ins.until = tailCond('UNTIL');
        const tgt = toks[1] && toks[1].v.toUpperCase();
        if (!tgt) err('Thiếu điểm đích (VD: P001)');
        let m;
        if ((m = posRe.exec(tgt))) ins.p = +m[1];
        else if ((m = posIdx.exec(tgt))) ins.pIdx = m[1].toUpperCase();
        else if (tgt === 'P' && toks[2] && toks[2].v === '[') { ins.pIdx = toks[3].v.toUpperCase(); }
        else if (/^(VJ|V|VL|PL)$/i.test(tgt) || (toks[2] && toks[2].v === '=')) err(`${op} cần điểm đích dạng biến P, ví dụ ${op} P001 ${op === 'MOVJ' ? 'VJ=25.00' : 'V=100.0'} — trên robot thật lệnh dạy bằng pendant lưu vị trí ẩn trong job; ở mô phỏng hãy dạy vào một biến P`);
        else err(`Điểm đích không hợp lệ: ${toks[1].v} (dùng P000..P127)`);
        const o = kv(2);
        if (!(tgt === 'P' && toks[2] && toks[2].v === '[')) {   // phần đuôi không phải dạng KHÓA=giá trị → nhắc (trước đây bị bỏ qua lặng lẽ)
          const used = new Set(); for (let k = 2; k < toks.length; k++) if (toks[k + 1] && toks[k + 1].v === '=') { used.add(k).add(k + 1).add(k + 2); k += 2; }
          const extra = toks.slice(2).filter((t, j) => !used.has(j + 2)); if (extra.length) ins.warn.push(`Bỏ qua phần không hiểu: ${extra.map(t => t.v).join(' ')}`);
        }
        if (op === 'MOVJ') { if (o.VJ !== undefined) ins.vj = num(o.VJ, 'VJ'); if (o.V !== undefined) { ins.vj = num(o.V, 'V'); ins.warn.push('MOVJ dùng VJ= (%), không phải V='); } }
        else { if (o.V !== undefined) ins.v = num(o.V, 'V'); if (o.VL !== undefined) ins.v = num(o.VL, 'VL'); if (o.VJ !== undefined) ins.warn.push(`${op} dùng V= (mm/s), không phải VJ=`); }
        if (o.PL !== undefined) ins.pl = +o.PL;
        if (op === 'MOVS') ins.warn.push('MOVS được mô phỏng như MOVL');
        break;
      }
      case 'SPEED': { const o = kv(1); if (o.VJ !== undefined) ins.vj = num(o.VJ, 'VJ'); if (o.V !== undefined) ins.v = num(o.V, 'V'); break; }
      case 'DOUT': {
        const io = toks[1] && parseIO(toks[1].v);
        if (!io || (io.io !== 'OT' && io.io !== 'OG')) err('Cú pháp: DOUT OT#(n) ON/OFF');
        if (io.typo) ins.warn.push(`Viết đúng là OT#(${io.n}) chứ không phải #OT(${io.n})`);
        ins.io = io;
        const v = toks[2] && toks[2].v.toUpperCase();
        if (v === 'ON' || v === 'OFF') ins.val = v === 'ON' ? 1 : 0;
        else if (v && varRe.test(v)) ins.val = { v };
        else if (v && /^\d+$/.test(v)) ins.val = +v;
        else err('DOUT cần ON/OFF hoặc biến B');
        break;
      }
      case 'PULSE': {
        const io = toks[1] && parseIO(toks[1].v);
        if (!io || io.io !== 'OT') err('Cú pháp: PULSE OT#(n) T=0.500');
        if (io.typo) ins.warn.push(`Viết đúng là OT#(${io.n})`);
        ins.io = io; const o = kv(2); ins.t = o.T !== undefined ? num(o.T, 'T') : 0.3; break;
      }
      case 'IMOV': {   // IMOV P009 V=50.0 [BF|RF|TF|UF#(1)] — đi thẳng một đoạn bằng X Y Z (Rx Ry Rz) của biến P, tính từ vị trí hiện tại
        ins.until = tailCond('UNTIL');
        const tgt = toks[1] && toks[1].v.toUpperCase(); let m;
        if (tgt && (m = posRe.exec(tgt))) ins.p = +m[1]; else if (tgt && (m = posIdx.exec(tgt))) ins.pIdx = m[1].toUpperCase(); else err('Cú pháp: IMOV P009 V=50.0 [BF|TF|UF#(1)]');
        const o = kv(2); ins.v = o.V !== undefined ? num(o.V, 'V') : undefined;
        ins.frame = 'BF';
        { const up = s.toUpperCase(), fr = /\b(BF|RF|TF)\b/.exec(up), uf = /\bUF#\s*\(?\s*(\d+)/.exec(up); if (fr) ins.frame = fr[1]; if (uf) { if (+uf[1] !== 1) err('Mô phỏng chỉ có khung người dùng UF#(1)'); ins.frame = 'UF'; } }
        break;
      }
      case 'SETE': case 'GETE': {   // SETE P001 (3) D000 · GETE D000 P001 (3) — phần tử 1..6 = X Y Z (0.001 mm) Rx Ry Rz (0.0001°)
        const iP = op === 'SETE' ? 1 : 2, pt = toks[iP] && toks[iP].v.toUpperCase(); let m;
        if (pt && (m = posRe.exec(pt))) ins.p = +m[1]; else if (pt && (m = posIdx.exec(pt))) ins.pIdx = m[1].toUpperCase();
        else err(op === 'SETE' ? 'Cú pháp: SETE P001 (3) D000' : 'Cú pháp: GETE D000 P001 (3)');
        if (!toks[iP + 1] || toks[iP + 1].v !== '(' || !toks[iP + 3] || toks[iP + 3].v !== ')' || !/^[1-6]$/.test(toks[iP + 2] && toks[iP + 2].v)) err('Phần tử viết trong ngoặc, từ (1) đến (6): X Y Z Rx Ry Rz');
        ins.el = +toks[iP + 2].v;
        if (op === 'SETE') { const b = toks[5] && toks[5].v.toUpperCase(); if (!b || !(varRe.test(b) || /^-?\d+$/.test(b))) err('SETE cần giá trị nguyên hoặc biến D (đơn vị 0.001 mm hoặc 0.0001°)'); ins.b = b; if (toks.length > 6) err(`Thừa ký tự sau lệnh: ${toks.slice(6).map(t => t.v).join(' ')}`); }
        else { const a = toks[1] && toks[1].v.toUpperCase(); if (!a || !varRe.test(a)) err('GETE cần biến nhận kết quả, ví dụ D000'); ins.a = a; if (toks.length > 6) err(`Thừa ký tự sau lệnh: ${toks.slice(6).map(t => t.v).join(' ')}`); }
        break;
      }
      case 'DIN': {
        const v = toks[1] && toks[1].v.toUpperCase(), io = toks[2] && parseIO(toks[2].v);
        if (!v || !varRe.test(v) || !io) err('Cú pháp: DIN B016 IN#(6)');
        ins.dst = v; ins.io = io; break;
      }
      case 'WAIT': {
        const ti = toks.findIndex(t => t.v.toUpperCase() === 'T');
        if (ti > 0 && toks[ti + 1] && toks[ti + 1].v === '=') { ins.t = num(toks[ti + 2] && toks[ti + 2].v, 'T'); toks.length = ti; }
        const { c } = parseCond(toks, 1, jobName, lineNo); ins.cond = c; break;
      }
      case 'TIMER': { const o = kv(1); ins.t = num(o.T, 'T'); break; }
      case 'JUMP': case 'CALL': {
        ins.cond = tailCond('IF');
        const t = toks.slice(1).map(x => x.v).join('');
        let m;
        if ((m = /^JOB:(.+)$/i.exec(t))) ins.job = m[1].toUpperCase();
        else if (op === 'JUMP' && t.startsWith('*')) ins.label = t.toUpperCase();
        else err(op === 'CALL' ? 'Cú pháp: CALL JOB:TEN_JOB' : 'Cú pháp: JUMP *NHAN hoặc JUMP JOB:TEN');
        break;
      }
      case 'RET': case 'PAUSE': ins.cond = tailCond('IF'); break;
      case 'IF': case 'ELSEIF': case 'WHILE': {
        const end = toks.length - (toks[toks.length - 1].v.toUpperCase() === 'THEN' ? 1 : 0);
        if (op !== 'WHILE' && end === toks.length) err(`${op} cần kết thúc bằng THEN`);
        const { c, p } = parseCond(toks.slice(0, end), 1, jobName, lineNo);
        if (p !== end) err('Điều kiện không hợp lệ');
        ins.cond = c; break;
      }
      case 'SET': case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'AND': case 'OR': case 'XOR': {
        const a = toks[1] && toks[1].v.toUpperCase(), b = toks[2] && toks[2].v.toUpperCase();
        if (!a || !b) err(`Cú pháp: ${op} biến1 biến2/hằng`);
        if (!(varRe.test(a) || posRe.test(a))) err(`Biến không hợp lệ: ${a}`);
        if (posRe.test(a) ? !posRe.test(b) : !(varRe.test(b) || /^-?\d+(\.\d+)?$/.test(b))) err(posRe.test(a) ? `${op} ${a} cần một biến P thứ hai (VD: ${op} ${a} P039), không phải ${toks[2].v}` : `Giá trị không hợp lệ: ${toks[2].v} (dùng số hoặc biến B/I/D/R)`);
        if (toks.length > 3) err(`Thừa ký tự sau lệnh: ${toks.slice(3).map(t => t.v).join(' ')}`);
        ins.a = a; ins.b = b; break;
      }
      case 'INC': case 'DEC': case 'NOT': case 'CLEAR': {
        const a = toks[1] && toks[1].v.toUpperCase();
        if (!a || !varRe.test(a)) err(`Cú pháp: ${op} B000`);
        ins.a = a; break;
      }
      case 'SFTON': { const a = toks[1] && toks[1].v.toUpperCase(); if (!posRe.test(a)) err('Cú pháp: SFTON P010 [UF#(1)]'); ins.p = +posRe.exec(a)[1];
        const uf = /\bUF#\s*\(?\s*(\d+)/.exec(s.toUpperCase()); if (uf) { if (+uf[1] !== 1) err('Mô phỏng chỉ có khung người dùng UF#(1)'); ins.frame = 'UF'; } break; }
      case 'MSG': ins.text = toks[1] ? toks[1].v : ''; break;
      default: err(`Lệnh không được hỗ trợ: ${op}`);
    }
    return ins;
  }

  function compileJob(name, text) {
    const lines = [], errors = [], warnings = [];
    text.split('\n').forEach((raw, i) => {
      try {
        const ins = compileLine(raw, name, i + 1);
        if (ins) { ins.src = i + 1; lines.push(ins); (ins.warn || []).forEach(w => warnings.push({ job: name, line: i + 1, msg: w })); }
      } catch (e) { errors.push({ job: name, line: i + 1, msg: e.message }); }
    });
    // ghép cấu trúc IF/ELSEIF/ELSE/ENDIF và WHILE/ENDWHILE, nhãn
    const labels = {}, st = [];
    lines.forEach((ins, k) => {
      if (ins.op === 'LABEL') labels[ins.label] = k;
      if (ins.op === 'IF') st.push({ k, kind: 'IF', br: [k] });
      else if (ins.op === 'ELSEIF' || ins.op === 'ELSE') { const top = st[st.length - 1]; if (!top || top.kind !== 'IF') errors.push({ job: name, line: ins.src, msg: `${ins.op} không có IF` }); else top.br.push(k); }
      else if (ins.op === 'ENDIF') {
        const top = st.pop();
        if (!top || top.kind !== 'IF') { errors.push({ job: name, line: ins.src, msg: 'ENDIF không có IF' }); return; }
        top.br.forEach((b, i) => { lines[b].next = i + 1 < top.br.length ? top.br[i + 1] : k; lines[b].end = k; });
      }
      else if (ins.op === 'WHILE') st.push({ k, kind: 'WHILE' });
      else if (ins.op === 'ENDWHILE') { const top = st.pop(); if (!top || top.kind !== 'WHILE') { errors.push({ job: name, line: ins.src, msg: 'ENDWHILE không có WHILE' }); return; } lines[top.k].end = k; ins.start = top.k; }
    });
    st.forEach(o => errors.push({ job: name, line: lines[o.k].src, msg: `${o.kind} thiếu ${o.kind === 'IF' ? 'ENDIF' : 'ENDWHILE'}` }));
    lines.forEach(ins => { if (ins.op === 'JUMP' && ins.label && !(ins.label in labels)) errors.push({ job: name, line: ins.src, msg: `Không tìm thấy nhãn ${ins.label}` }); });
    return { name, lines, labels, errors, warnings };
  }

  // ---------- thực thi ----------
  class Runner {
    constructor(host) { this.host = host; this.state = 'idle'; this.stack = []; this.wait = null; this.compiled = {}; this.shift = null; this.speed = { vj: 25, v: 100 }; }
    load(jobs) { // jobs: {NAME: text}
      this.compiled = {}; const errs = [], warns = [];
      for (const [n, t] of Object.entries(jobs)) { const c = compileJob(n, t); this.compiled[n] = c; errs.push(...c.errors); warns.push(...c.warnings); }
      for (const c of Object.values(this.compiled)) c.lines.forEach(ins => {
        if ((ins.op === 'CALL' || ins.op === 'JUMP') && ins.job && !this.compiled[ins.job]) errs.push({ job: c.name, line: ins.src, msg: `Không có job ${ins.job}` });
      });
      return { errors: errs, warnings: warns };
    }
    start(job, pc = 0) {
      if (!this.compiled[job]) throw new InformError(`Không có job ${job}`, job, 0);
      this.stack = [{ job, pc }]; this.state = 'run'; this.wait = null; this.shift = null;
    }
    get frame() { return this.stack[this.stack.length - 1]; }
    get current() { const f = this.frame; if (!f) return null; const c = this.compiled[f.job]; const ins = c && c.lines[f.pc]; return { job: f.job, pc: f.pc, src: ins ? ins.src : null }; }
    stop() { if (this.wait && this.wait.m) this.host.stopMove(this.wait.m); this.state = 'idle'; this.wait = null; this.stack = []; }
    getVar(n) { return this.host.vars[n] || 0; }
    val(x) { if (typeof x === 'object' && x) return this.getVar(x.v); if (typeof x === 'string') { if (varRe.test(x)) return this.getVar(x); return +x; } return x; }
    setVar(n, v) {
      const k = n[0];
      if (k === 'B') v = ((Math.round(v) % 256) + 256) % 256;
      else if (k === 'I') v = ((Math.round(v) + 32768) % 65536 + 65536) % 65536 - 32768;
      else if (k === 'D') v = Math.round(v) | 0;
      this.host.vars[n] = v;
    }
    ioVal(io) {
      const n = typeof io.n === 'object' ? this.getVar(io.n.v) : io.n;
      if (io.io === 'IN') return this.host.getIn(n) ? 1 : 0;
      if (io.io === 'OT') return this.host.getOut(n) ? 1 : 0;
      if (io.io === 'IG') { let v = 0; for (let b = 0; b < 8; b++) v |= (this.host.getIn((n - 1) * 8 + b + 1) ? 1 : 0) << b; return v; }
      if (io.io === 'OG') { let v = 0; for (let b = 0; b < 8; b++) v |= (this.host.getOut((n - 1) * 8 + b + 1) ? 1 : 0) << b; return v; }
      return 0;
    }
    evalCond(c) {
      if (!c) return true;
      if (c.k === 'AND') return this.evalCond(c.l) && this.evalCond(c.r);
      if (c.k === 'OR') return this.evalCond(c.l) || this.evalCond(c.r);
      const g = o => o.k === 'num' ? o.v : o.k === 'var' ? this.getVar(o.v) : this.ioVal(o.io);
      const a = g(c.a), b = g(c.b);
      switch (c.op) { case '=': return a == b; case '<>': return a != b; case '>': return a > b; case '<': return a < b; case '>=': return a >= b; case '<=': return a <= b; }
      return false;
    }
    // trả về số giây đã dùng
    tick(dt) {
      if (this.state !== 'run') return;
      for (let guard = 0; guard < 400; guard++) {
        if (this.wait) {
          const w = this.wait;
          if (w.kind === 'motion') {
            if (w.until && this.evalCond(w.until)) { this.host.stopMove(w.m); this.host.vars.$UNTIL = 1; this.wait = null; continue; }
            if (!w.m.done) return; if (w.m.error) { this.fail(w.m.error); return; } this.wait = null; continue;
          }
          if (w.kind === 'timer') { w.t -= dt; dt = 0; if (w.t > 0) return; this.wait = null; continue; }
          if (w.kind === 'cond') {
            if (this.evalCond(w.cond)) { this.wait = null; continue; }
            if (w.t !== undefined) { w.t -= dt; dt = 0; if (w.t <= 0) { this.host.vars.$TIMEOUT = 1; this.wait = null; continue; } }
            return;
          }
        }
        if (this.state !== 'run') return;
        this.step();
        if (this.state !== 'run') return;
      }
    }
    fail(msg) { const c = this.current; this.state = 'error'; this.host.log(`Lỗi ${c ? `${c.job} dòng ${c.src}` : ''}: ${msg}`, 'err'); this.host.onError && this.host.onError(msg); }
    resolveP(ins) {
      let n = ins.p;
      if (ins.pIdx) n = this.getVar(ins.pIdx);
      const P = this.host.getPos(n);
      if (!P) throw new Error(`Biến P${String(n).padStart(3, '0')} chưa được dạy`);
      return { n, P };
    }
    // thực thi một lệnh tại pc hiện tại
    step() {
      const f = this.frame;
      if (!f) { this.state = 'done'; this.host.log('Chương trình kết thúc', 'ok'); this.host.onEnd && this.host.onEnd(); return; }
      const job = this.compiled[f.job], ins = job.lines[f.pc];
      if (!ins) { this.ret(); return; }
      try { this.exec(ins, job, f); } catch (e) { this.fail(e.message); }
    }
    ret() { this.stack.pop(); if (this.stack.length) this.frame.pc++; }
    exec(ins, job, f) {
      const H = this.host;
      switch (ins.op) {
        case 'NOP': case 'LABEL': case 'ENDIF': f.pc++; break;
        case 'END': this.stack.pop(); if (this.stack.length) this.frame.pc++; break;
        case 'MOVJ': case 'MOVL': case 'MOVC': case 'MOVS': {
          const { n, P } = this.resolveP(ins);
          const spec = { type: ins.op === 'MOVJ' ? 'J' : ins.op === 'MOVC' ? 'C' : 'L', P, pn: n, shift: this.shift };
          if (spec.type === 'J') spec.vj = ins.vj !== undefined ? this.val(ins.vj) : this.speed.vj;
          else spec.v = ins.v !== undefined ? this.val(ins.v) : this.speed.v;
          if (spec.type === 'C') { // tìm điểm MOVC kế tiếp để xác định cung tròn
            const nx = job.lines.slice(f.pc + 1).find(l => /^MOV/.test(l.op));
            if (nx && nx.op === 'MOVC') { try { spec.next = this.resolveP(nx).P; } catch (e) { /* bỏ qua */ } }
          }
          const m = H.startMove(spec);
          this.wait = { kind: 'motion', m, until: ins.until }; f.pc++; break;
        }
        case 'SPEED': if (ins.vj !== undefined) this.speed.vj = this.val(ins.vj); if (ins.v !== undefined) this.speed.v = this.val(ins.v); f.pc++; break;
        case 'DOUT': {
          const n = typeof ins.io.n === 'object' ? this.getVar(ins.io.n.v) : ins.io.n, v = this.val(ins.val);
          if (ins.io.io === 'OG') for (let b = 0; b < 8; b++) H.setOut((n - 1) * 8 + b + 1, (v >> b) & 1);
          else H.setOut(n, v ? 1 : 0);
          f.pc++; break;
        }
        case 'PULSE': H.pulseOut(typeof ins.io.n === 'object' ? this.getVar(ins.io.n.v) : ins.io.n, this.val(ins.t)); f.pc++; break;
        case 'DIN': this.setVar(ins.dst, this.ioVal(ins.io)); f.pc++; break;
        case 'IMOV': {
          const { n, P } = this.resolveP(ins), cur = H.curXYZ ? H.curXYZ() : null;
          if (!cur) throw new Error('IMOV không dùng được ở đây');
          const R = H.frameR(ins.frame), d = P.xyz, off = [0, 1, 2].map(i => R[3 * i] * d[0] + R[3 * i + 1] * d[1] + R[3 * i + 2] * d[2]);
          const xyz = [cur[0] + off[0], cur[1] + off[1], cur[2] + off[2], cur[3] + (d[3] || 0), cur[4] + (d[4] || 0), cur[5] + (d[5] || 0)];
          const spec = { type: 'L', P: { xyz, q: null }, pn: n, v: ins.v !== undefined ? this.val(ins.v) : this.speed.v, inc: true };
          this.wait = { kind: 'motion', m: H.startMove(spec), until: ins.until }; f.pc++; break;
        }
        case 'SETE': {
          const { n, P } = (() => { const n = ins.pIdx ? this.getVar(ins.pIdx) : ins.p; return { n, P: this.host.getPos(n) }; })();
          const xyz = P && P.xyz ? P.xyz.slice() : [0, 0, 0, 0, 0, 0]; xyz[ins.el - 1] = this.val(ins.b) / (ins.el <= 3 ? 1000 : 10000);
          H.setPos(n, { xyz, q: null }); f.pc++; break;
        }
        case 'GETE': {
          const { P } = this.resolveP(ins); this.setVar(ins.a, Math.round(P.xyz[ins.el - 1] * (ins.el <= 3 ? 1000 : 10000))); f.pc++; break;
        }
        case 'WAIT': this.wait = { kind: 'cond', cond: ins.cond, t: ins.t !== undefined ? this.val(ins.t) : undefined }; H.vars.$TIMEOUT = 0; f.pc++; break;
        case 'TIMER': this.wait = { kind: 'timer', t: this.val(ins.t) }; f.pc++; break;
        case 'JUMP':
          if (!this.evalCond(ins.cond)) { f.pc++; break; }
          if (ins.label) f.pc = job.labels[ins.label];
          else { this.stack[this.stack.length - 1] = { job: ins.job, pc: 0 }; }
          break;
        case 'CALL':
          if (!this.evalCond(ins.cond)) { f.pc++; break; }
          if (this.stack.length > 16) throw new Error('Gọi job lồng quá sâu (>16)');
          this.stack.push({ job: ins.job, pc: 0 }); break;
        case 'RET': if (this.evalCond(ins.cond)) this.ret(); else f.pc++; break;
        case 'PAUSE': f.pc++; if (this.evalCond(ins.cond)) { this.state = 'hold'; H.log('PAUSE: chương trình tạm dừng, nhấn START để tiếp tục', 'warn'); } break;
        case 'IF': { // duyệt chuỗi IF → ELSEIF… → ELSE → ENDIF, vào nhánh đầu tiên thỏa
          let k = f.pc;
          for (;;) {
            const b = job.lines[k];
            if (b.op === 'ELSE') { f.pc = k + 1; break; }
            if (b.op === 'ENDIF') { f.pc = k; break; }
            if (this.evalCond(b.cond)) { f.pc = k + 1; break; }
            k = b.next;
          }
          break;
        }
        case 'ELSEIF': case 'ELSE': f.pc = ins.end; break;   // chạy tuần tự tới đây = nhánh trước đã xong
        case 'WHILE': if (this.evalCond(ins.cond)) f.pc++; else f.pc = ins.end + 1; break;
        case 'ENDWHILE': f.pc = ins.start; break;
        case 'SET': case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'AND': case 'OR': case 'XOR': {
          if (posRe.test(ins.a)) { // SET P004 P005 / ADD P010 P011 (cộng tọa độ)
            const a = +posRe.exec(ins.a)[1], b = posRe.exec(ins.b);
            if (!b) throw new Error('Phép toán biến P cần hai biến P');
            const Pb = H.getPos(+b[1]); if (!Pb) throw new Error(`${ins.b} chưa được dạy`);
            if (ins.op === 'SET') H.setPos(a, JSON.parse(JSON.stringify(Pb)));
            else if (ins.op === 'ADD' || ins.op === 'SUB') { const Pa = H.getPos(a); if (!Pa) throw new Error(`${ins.a} chưa được dạy`); H.setPos(a, H.addPos(Pa, Pb, ins.op === 'SUB' ? -1 : 1)); }
            else throw new Error(`${ins.op} không dùng cho biến P`);
            f.pc++; break;
          }
          const a = this.getVar(ins.a), b = this.val(ins.b);
          const r = { SET: b, ADD: a + b, SUB: a - b, MUL: a * b, DIV: b === 0 ? NaN : (ins.a[0] === 'R' ? a / b : Math.trunc(a / b)), AND: a & b, OR: a | b, XOR: a ^ b }[ins.op];
          if (Number.isNaN(r)) throw new Error('Chia cho 0');
          this.setVar(ins.a, r); f.pc++; break;
        }
        case 'INC': this.setVar(ins.a, this.getVar(ins.a) + 1); f.pc++; break;
        case 'DEC': this.setVar(ins.a, this.getVar(ins.a) - 1); f.pc++; break;
        case 'NOT': this.setVar(ins.a, ~this.getVar(ins.a)); f.pc++; break;
        case 'CLEAR': this.setVar(ins.a, 0); f.pc++; break;
        case 'SFTON': { const P = H.getPos(ins.p); if (!P) throw new Error(`P${String(ins.p).padStart(3, '0')} chưa được dạy`);
          if (ins.frame === 'UF' && H.frameR) { const R = H.frameR('UF'), d = P.xyz; this.shift = { xyz: [0, 1, 2].map(i => R[3 * i] * d[0] + R[3 * i + 1] * d[1] + R[3 * i + 2] * d[2]).concat(d.slice(3)), q: null }; }   // độ lệch đọc theo trục của USER#1
          else this.shift = P; f.pc++; break; }
        case 'SFTOF': this.shift = null; f.pc++; break;
        case 'MSG': H.log(`MSG: ${ins.text}`, 'info'); f.pc++; break;
        default: throw new Error(`Chưa hỗ trợ ${ins.op}`);
      }
    }
  }
  return { compileJob, compileLine, Runner, InformError, tokenize, parseIO };
})();
if (typeof module !== 'undefined') module.exports = Inform;
