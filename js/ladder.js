// ladder.js — Ladder dạng text cho machine controller MP3300 (mô phỏng MPE720)
// Mỗi dòng là một rung:   tiếp_điểm ... -> (cuộn_dây) (...)
//   Tiếp điểm:  X  thường mở | /X thường đóng | P:X cạnh lên | N:X cạnh xuống
//               [A B | C]  nhánh song song (mỗi nhánh là chuỗi nối tiếp)
//               {GL100 >= 50}  so sánh số
//   Ngõ ra:     (X) cuộn dây | (/X) cuộn đảo | (S X) set | (R X) reset
//               (TON T0 500) timer trễ bật ms | (TOF T1 500) timer trễ tắt | (CTU C0 5) đếm lên, (RST C0)
//               (MOV GL100 250) gán số | (ADD GL100 1) | (SUB GL100 1) | (MUL GL100 2) | (DIV GL100 2) | (INC GL100) | (DEC GL100)
//                 ADD/SUB/MUL/DIV/INC/DEC thực hiện MỘT lần ở cạnh lên của rung; chia cho 0 thì giữ nguyên và bật SB403 (lỗi)
//               (MSG-SNDE 16 2 1 1 MW100 18) gửi khung Ethernet: Dev-Type 16 (218IFD), Pro-Type 2 (không giao thức),
//                 Cir-No 1, Ch-No 1, dữ liệu từ MW100, 18 word — cạnh lên của rung = gửi; trạng thái MSG1.BUSY/.DONE/.ERR,
//                 MSG1.STS / MSG1.AST = status / added status robot trả về (255 = không trả lời)
//   Hằng số:    10, -5, H0083 hoặc 0x0083 (hex)
//               (MSEE 1) gọi chương trình motion MPM001: cạnh lên của rung = chạy, cạnh xuống = dừng
//               bit điều khiển MPM001.PAUSE (tạm dừng), MPM001.ARST (cạnh lên reset alarm);
//               trạng thái MPM001.BUSY / .HOLD / .DONE / .ALM ; trục A1.SERVO, A1.RUNNING, A1.ZRNOK, A1.BUSY, A1.ALARM, A1.POS, A1.ACLR
//   Tên bit:    DI_0..DI_31, DO_0..DO_31, M0..M999, T0..T63 (bit xong timer), C0..C63 (bit đủ đếm), SB1 (luôn ON)
//   Ghi chú:    // ...    Dòng trống được bỏ qua. Một rung có thể xuống dòng nếu dòng sau bắt đầu bằng "->" hoặc "|".
const Ladder = (() => {
  // Địa chỉ thanh ghi thật của MP3300 → tên dễ đọc dùng trong mô phỏng
  //   OB80000 / OB80800 / OB81000 = lệnh Servo ON trục A1 / B1 / C1 ; IB80001 / IB80801 / IB81001 = trục đang chạy (Running)
  //   IB0C400..IB0C40F = DI_0..DI_15 ; IB0C410..IB0C41F = DI_16..DI_31
  const AX_BASE = { '8000': 'A1', '8080': 'B1', '8100': 'C1' };
  const norm = n => {
    n = String(n).toUpperCase().replace(/^\[([A-Z]\d)\]\./, '$1.');
    let m = /^(DI|DO)_?0*(\d+)$/.exec(n); if (m) return `${m[1]}_${+m[2]}`;
    m = /^IB0C4([01])([0-9A-F])$/.exec(n); if (m) return `DI_${(+m[1]) * 16 + parseInt(m[2], 16)}`;
    m = /^(OB|IB)(8000|8080|8100)([01])$/.exec(n); if (m) { const ax = AX_BASE[m[2]]; if (m[1] === 'OB' && m[3] === '0') return ax + '.SERVO'; if (m[1] === 'IB' && m[3] === '1') return ax + '.RUNNING'; }
    if (n === 'A1.SERVOON' || n === 'B1.SERVOON' || n === 'C1.SERVOON') return n.slice(0, 2) + '.SERVO';
    if (/^[ABC]1\.ALARMCLEAR$/.test(n)) return n.slice(0, 2) + '.ACLR';
    m = /^(GL|ML|MW|GW|MF|DL|DW)0*(\d+)$/.exec(n); if (m) return m[1] + (+m[2]);
    return n;
  };
  const isBit = n => /^(DI_\d+|DO_\d+|M\d+|T\d+|C\d+|SB\d+|DB\d+|[A-Z]+\d*\.[A-Z]+)$/i.test(n);
  // hằng số: thập phân, H0083 hoặc 0x83
  const lit = v => { const t = String(v).trim(); if (/^H[0-9A-F]+$/i.test(t)) return parseInt(t.slice(1), 16); if (/^0X[0-9A-F]+$/i.test(t)) return parseInt(t.slice(2), 16); return t !== '' && !isNaN(+t) ? +t : NaN; };
  const isNum = n => /^(GL|ML|MW|GW|MF|DL|DW)\d+$/i.test(n) || /^[A-Z]+\d*\.[A-Z]+$/i.test(n);

  function tokenize(s) {
    const out = []; const re = /\s*(->|\[|\]|\||\(|\)|\{|\}|>=|<=|<>|==|=|>|<|[^\s\[\]|(){}<>=]+)/y;
    let m; re.lastIndex = 0;
    while (re.lastIndex < s.length && (m = re.exec(s))) { if (m[1]) out.push(m[1]); }
    return out;
  }

  function parseRung(src, lineNo) {
    const t = tokenize(src); let p = 0;
    const err = msg => { const e = new Error(msg); e.line = lineNo; throw e; };
    const parseSeries = stop => {
      const items = [];
      while (p < t.length && !stop.includes(t[p])) {
        const tk = t[p];
        if (tk === '[') {
          p++; const branches = [parseSeries(['|', ']', '->'])];
          while (t[p] === '|') { p++; branches.push(parseSeries(['|', ']', '->'])); }
          if (t[p] !== ']') err('Thiếu dấu ] đóng nhánh song song'); p++;
          items.push({ k: 'par', branches });
        } else if (tk === '{') {
          p++; const a = t[p++], op = t[p++], b = t[p++];
          if (t[p] !== '}') err('So sánh dạng {GL100 >= 50}'); p++;
          if (!['>', '<', '>=', '<=', '=', '==', '<>'].includes(op)) err(`Toán tử so sánh không hợp lệ: ${op}`);
          items.push({ k: 'cmp', a: norm(a), op: op === '==' ? '=' : op, b: isNaN(lit(b)) ? norm(b) : lit(b) });
        } else {
          if (tk === '(') err('Thiếu dấu "->" trước ngõ ra, ví dụ:  DI_0 -> (DO_0)');
          p++;
          let kind = 'no', name = tk;
          if (name.startsWith('/')) { kind = 'nc'; name = name.slice(1); }
          else if (/^P:/i.test(name)) { kind = 'pos'; name = name.slice(2); }
          else if (/^N:/i.test(name)) { kind = 'neg'; name = name.slice(2); }
          name = norm(name);
          if (/^(GL|ML|MW|GW|MF|DL|DW)\d+$/i.test(name.replace(/[<>=].*$/, ''))) err(`So sánh số viết trong ngoặc nhọn, ví dụ {${name.replace(/[<>=].*$/, '')} >= 5} -> (DO_3)`);
          if (!isBit(name)) err(`Tên bit không hợp lệ: ${tk}`);
          items.push({ k: 'c', kind, name });
        }
      }
      return items;
    };
    const cond = parseSeries(['->']);
    if (t[p] !== '->') err('Rung cần dấu "->" trước ngõ ra, ví dụ:  DI_0 /DI_1 -> (DO_0)');
    p++;
    const outs = [];
    while (p < t.length) {
      if (t[p] !== '(') err(`Ngõ ra phải nằm trong ngoặc ( ): ${t[p]}`);
      p++; const parts = [];
      while (p < t.length && t[p] !== ')') parts.push(t[p++]);
      if (t[p] !== ')') err('Thiếu dấu ) đóng ngõ ra'); p++;
      outs.push(parseOut(parts, err));
    }
    if (!outs.length) err('Rung chưa có ngõ ra');
    return { cond, outs, src, line: lineNo };
  }
  function parseOut(parts, err) {
    const op = parts[0].toUpperCase();
    const num = (v, what) => { if (v === undefined || isNaN(+v)) err(`${op}: ${what} phải là số`); return +v; };
    if (parts.length === 1) {
      let n = parts[0], neg = false; if (n.startsWith('/')) { neg = true; n = n.slice(1); }
      n = norm(n); if (!isBit(n)) err(`Cuộn dây không hợp lệ: ${parts[0]}`);
      return { k: 'coil', name: n, neg };
    }
    switch (op) {
      case 'S': case 'R': case 'SET': { const n = norm(parts[1]); if (!isBit(n)) err(`Bit không hợp lệ: ${parts[1]}`); return { k: op === 'R' ? 'rst' : 'set', name: n }; }
      case 'TON': case 'TOF': { const n = norm(parts[1]); if (!/^T\d+$/.test(n)) err('Timer phải là T0..T63'); return { k: op.toLowerCase(), name: n, ms: num(parts[2], 'thời gian (ms)') }; }
      case 'CTU': { const n = norm(parts[1]); if (!/^C\d+$/.test(n)) err('Bộ đếm phải là C0..C63'); return { k: 'ctu', name: n, pv: num(parts[2], 'giá trị đặt') }; }
      case 'RST': { const n = norm(parts[1]); return { k: 'rstc', name: n }; }
      case 'INC': case 'DEC': { const n = norm(parts[1] || ''); if (!isNum(n)) err(`${op} cần thanh ghi số, ví dụ (${op} GL100)`); return { k: op.toLowerCase(), name: n }; }
      case 'MOV': case 'ADD': case 'SUB': case 'MUL': case 'DIV': { const n = norm(parts[1]); if (!isNum(n)) err(`Thanh ghi số không hợp lệ: ${parts[1]} (dùng GL/ML/MW…)`); if (parts[2] === undefined) err(`${op}: thiếu giá trị`); const v = lit(parts[2]); return { k: op.toLowerCase(), name: n, v: isNaN(v) ? norm(parts[2]) : v }; }
      case 'MSG-SNDE': case 'MSGSNDE': {
        if (parts.length !== 7) err('MSG-SNDE cần 6 tham số: (MSG-SNDE Dev-Type Pro-Type Cir-No Ch-No MWxxxx DATA_SIZE), ví dụ (MSG-SNDE 16 2 1 1 MW100 18)');
        const addr = norm(parts[5]); if (!/^MW\d+$/.test(addr)) err(`MSG-SNDE: vùng dữ liệu phải là thanh ghi MW, ví dụ MW100 (nhận được ${parts[5]})`);
        const ch = num(parts[4], 'Ch-No'); if (!(ch >= 1 && ch <= 10)) err('MSG-SNDE: Ch-No từ 1 đến 10');
        return { k: 'msgsnde', dev: num(parts[1], 'Dev-Type'), pro: num(parts[2], 'Pro-Type'), cir: num(parts[3], 'Cir-No'), ch, addr, size: num(parts[6], 'DATA_SIZE'), name: 'MSG' + ch };
      }
      case 'MSEE': return { k: 'msee', prog: num(parts[1], 'số chương trình') };
      default: err(`Ngõ ra không hỗ trợ: ${op}`);
    }
  }

  function compile(text) {
    const rungs = [], errors = [];
    const lines = text.split('\n'); let buf = null, bufLine = 0;
    const flush = () => { if (buf !== null) { try { rungs.push(parseRung(buf, bufLine)); } catch (e) { errors.push({ line: e.line || bufLine, msg: e.message }); } } buf = null; };
    lines.forEach((raw, i) => {
      const s = raw.replace(/\/\/.*$/, '').trim();
      if (!s) { flush(); return; }
      if (buf !== null && (s.startsWith('->') || s.startsWith('|') || s.startsWith(']'))) {
        buf += ' ' + (s.startsWith('->') && buf.includes('->') ? s.slice(2) : s); return;   // thêm ngõ ra cho rung trước
      }
      flush(); buf = s; bufLine = i + 1;
    });
    flush();
    return { rungs, errors };
  }

  // Bộ quét: mem là đối tượng chứa bit/số dùng chung với MC
  class Scanner {
    constructor(mem) { this.mem = mem; this.prog = { rungs: [] }; this.edge = new Map(); this.timers = {}; this.counters = {}; this.onMsg = null; }
    load(text) { const c = compile(text); if (!c.errors.length) { this.prog = c; this.edge.clear(); } return c; }
    get(n) { if (n === 'SB1') return 1; const v = this.mem[n]; return v ? v : 0; }
    evalSeries(items, path) {
      let v = 1;
      items.forEach((it, i) => {
        const key = path + '.' + i; let x;
        if (it.k === 'par') x = it.branches.some((b, j) => this.evalSeries(b, key + '/' + j)) ? 1 : 0;
        else if (it.k === 'cmp') {
          const a = this.get(it.a), b = typeof it.b === 'number' ? it.b : this.get(it.b);
          x = { '>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b, '=': a == b, '<>': a != b }[it.op] ? 1 : 0;
        } else {
          const cur = this.get(it.name) ? 1 : 0;
          if (it.kind === 'no') x = cur; else if (it.kind === 'nc') x = 1 - cur;
          else { const prev = this.edge.has(key) ? this.edge.get(key) : cur; this.edge.set(key, cur); x = it.kind === 'pos' ? (cur && !prev ? 1 : 0) : (!cur && prev ? 1 : 0); }
        }
        it._v = x;                       // để tô màu sơ đồ
        v = v && x;
      });
      return v;
    }
    scan(dt) {
      const m = this.mem;
      this.prog.rungs.forEach((r, ri) => {
        const c = this.evalSeries(r.cond, 'r' + ri) ? 1 : 0; r._v = c;
        r.outs.forEach((o, oi) => {
          const k = 'r' + ri + 'o' + oi;
          switch (o.k) {
            case 'coil': m[o.name] = o.neg ? 1 - c : c; break;
            case 'set': if (c) m[o.name] = 1; break;
            case 'rst': if (c) m[o.name] = 0; break;
            case 'ton': { const t = this.timers[o.name] || (this.timers[o.name] = { acc: 0 }); if (c) t.acc = Math.min(o.ms, t.acc + dt * 1000); else t.acc = 0; m[o.name] = t.acc >= o.ms ? 1 : 0; m[o.name + '.ACC'] = t.acc; break; }
            case 'tof': { const t = this.timers[o.name] || (this.timers[o.name] = { acc: o.ms }); if (c) t.acc = 0; else t.acc = Math.min(o.ms, t.acc + dt * 1000); m[o.name] = t.acc < o.ms ? 1 : 0; break; }
            case 'ctu': { const ct = this.counters[o.name] || (this.counters[o.name] = { cv: 0, prev: 0 }); if (c && !ct.prev) ct.cv++; ct.prev = c; m[o.name] = ct.cv >= o.pv ? 1 : 0; m[o.name + '.CV'] = ct.cv; break; }
            case 'rstc': if (c) { if (this.counters[o.name]) this.counters[o.name].cv = 0; m[o.name] = 0; } break;
            case 'mov': if (c) m[o.name] = typeof o.v === 'number' ? o.v : this.get(o.v); break;
            case 'add': { const pe = this.edge.get(k); this.edge.set(k, c); if (c && !pe) m[o.name] = (m[o.name] || 0) + (typeof o.v === 'number' ? o.v : this.get(o.v)); break; }
            case 'sub': { const pe = this.edge.get(k); this.edge.set(k, c); if (c && !pe) m[o.name] = (m[o.name] || 0) - (typeof o.v === 'number' ? o.v : this.get(o.v)); break; }
            case 'mul': case 'div': case 'inc': case 'dec': {   // một lần ở cạnh lên của rung
              const pe = this.edge.get(k); this.edge.set(k, c); if (!c || pe) break;
              const a = m[o.name] || 0, b = o.k === 'inc' || o.k === 'dec' ? 1 : typeof o.v === 'number' ? o.v : this.get(o.v);
              if (o.k === 'div' && b === 0) { m.SB403 = 1; break; }
              m[o.name] = o.k === 'mul' ? a * b : o.k === 'div' ? Math.trunc(a / b) : o.k === 'inc' ? a + 1 : a - 1; break;
            }
            case 'msee': m['MSEE' + o.prog] = c; break;
            case 'msgsnde': {                    // cạnh lên = thực thi gửi một lần
              const pe = this.edge.get(k); this.edge.set(k, c); const P = o.name;
              if (c && !pe) {
                m[P + '.BUSY'] = 1; m[P + '.DONE'] = 0; m[P + '.ERR'] = 0;
                const r = this.onMsg ? this.onMsg(o) : { err: 'Không có cổng Ethernet' };
                m[P + '.BUSY'] = 0;
                if (r.err) { m[P + '.ERR'] = 1; m[P + '.STS'] = 255; m[P + '.AST'] = 0; }
                else { m[P + '.DONE'] = 1; m[P + '.STS'] = r.noReply ? 255 : r.status; m[P + '.AST'] = r.noReply ? 0 : r.added; m[P + '.ERR'] = r.noReply || !r.ok ? 1 : 0; }
              }
              break;
            }
          }
        });
      });
    }
  }
  return { compile, Scanner, tokenize, norm, lit };
})();
if (typeof module !== 'undefined') module.exports = Ladder;
