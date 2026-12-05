// jbi.js — Nhập / xuất job dạng tệp .JBI của YRC1000 (logic thuần, test bằng node). THỬ NGHIỆM: định dạng dựng theo hiểu biết chung
// về tệp JBI (/JOB, //NAME, //POS với ///NPOS, ///POSTYPE PULSE|BASE|ROBOT, C00000=…, //INST, ///ATTR, ///GROUP1, lệnh INFORM) —
// đối chiếu với tệp thật lưu từ bộ điều khiển trước khi nạp ngược vào robot.
// Nhập: các vị trí dạy sẵn C00000… (xung hoặc Descartes) được đổi thành biến P còn trống; lệnh MOVJ C00000 … → MOVJ P0xx ….
const Jbi = (() => {
  const KinR = typeof Kin !== 'undefined' ? Kin : require('./kin.js');
  const pad = (n, w) => String(n).padStart(w, '0');

  function parse(text) {
    const lines = String(text).replace(/\r/g, '').split('\n');
    const out = { name: null, pos: {}, inst: [], errors: [], warnings: [] };
    let sec = null, postype = 'PULSE', npos = null;
    lines.forEach((raw, i) => {
      const s = raw.trim(); if (!s) return;
      if (s === '/JOB') { sec = 'job'; return; }
      let m;
      if ((m = /^\/\/NAME\s+(.+)$/.exec(s))) { out.name = m[1].trim().toUpperCase(); return; }
      if (s === '//POS') { sec = 'pos'; return; }
      if (s === '//INST') { sec = 'inst'; return; }
      if (s.startsWith('///')) {
        if ((m = /^\/\/\/NPOS\s+([\d,\s]+)$/.exec(s))) npos = m[1].split(',').map(Number);
        else if ((m = /^\/\/\/POSTYPE\s+(\w+)/.exec(s))) postype = m[1].toUpperCase();
        else if (s === '///PULSE') postype = 'PULSE';
        return;   // ///TOOL, ///USER, ///RECTAN, ///RCONF, ///DATE, ///ATTR, ///GROUP1, ///COMM … không cần cho mô phỏng
      }
      if (s.startsWith('//')) return;
      if (sec === 'pos') {
        if ((m = /^(C\d{4,5}|BC\d+|EC\d+)\s*=\s*(.+)$/i.exec(s))) {
          const v = m[2].split(',').map(x => +x.trim());
          if (!/^C/i.test(m[1])) { out.warnings.push(`Dòng ${i + 1}: bỏ qua vị trí trục ngoài ${m[1]}`); return; }
          if (v.length < 6 || v.slice(0, 6).some(x => !isFinite(x))) { out.errors.push(`Dòng ${i + 1}: vị trí ${m[1]} không đủ 6 số`); return; }
          out.pos[m[1].toUpperCase()] = { type: postype === 'PULSE' ? 'pulse' : postype === 'USER' ? 'user' : 'base', v: v.slice(0, 6) };
        } else out.warnings.push(`Dòng ${i + 1}: không hiểu "${s}" trong //POS`);
        return;
      }
      if (sec === 'inst') out.inst.push(s);
    });
    if (!out.name) out.errors.push('Thiếu dòng //NAME TÊN_JOB');
    if (!out.inst.length) out.errors.push('Không có phần //INST (danh sách lệnh)');
    if (npos && npos[0] != null && npos[0] !== Object.keys(out.pos).length) out.warnings.push(`///NPOS khai báo ${npos[0]} vị trí nhưng đọc được ${Object.keys(out.pos).length}`);
    return out;
  }

  // đổi kết quả parse thành job INFORM của mô phỏng + các biến P mới (không ghi đè P đang có)
  // used(n) → true nếu P n đã có; fk(qdeg) → [X,Y,Z,Rx,Ry,Rz]
  function toSim(j, used, fk, from = 60, userToBase = null) {
    const map = {}, P = {}; let n = from;
    const take = () => { while (n < 128 && (used(n) || P[n])) n++; if (n >= 128) throw new Error('Hết biến P trống (P060…P127) để chứa vị trí của job'); return n++; };
    for (const [c, p] of Object.entries(j.pos)) {
      const k = take(); map[c] = k;
      if (p.type === 'pulse') { const q = KinR.fromPulse(p.v); P[k] = { xyz: fk(q), q }; }
      else if (p.type === 'user') { if (!userToBase) throw new Error(`Vị trí ${c} theo khung người dùng — cần khung USER#1 để đổi sang khung đế`); P[k] = { xyz: userToBase(p.v), q: null }; }
      else P[k] = { xyz: p.v.slice(), q: null };
    }
    const lines = j.inst.map(l => l.replace(/\bC(\d{4,5})\b/gi, (w, d) => { const key = 'C' + pad(+d, 5); const k = map[key] ?? map['C' + pad(+d, 4)]; return k != null ? 'P' + pad(k, 3) : w; }));
    return { name: j.name, text: lines.join('\n'), P, map };
  }

  // xuất job mô phỏng ra .JBI: lệnh dùng biến P giữ nguyên (hợp lệ trong INFORM), không có vị trí C (///NPOS 0)
  function build(name, text, date = new Date()) {
    const d = `${date.getFullYear()}/${pad(date.getMonth() + 1, 2)}/${pad(date.getDate(), 2)} ${pad(date.getHours(), 2)}:${pad(date.getMinutes(), 2)}`;
    const body = String(text).replace(/\r/g, '').split('\n').map(l => l.replace(/^\d{4}\s+/, '').trim()).filter(Boolean);
    if (!body.length || body[0].toUpperCase() !== 'NOP') body.unshift('NOP');
    if (body[body.length - 1].toUpperCase() !== 'END') body.push('END');
    return ['/JOB', `//NAME ${String(name).toUpperCase()}`, '//POS', '///NPOS 0,0,0,0,0,0', '//INST', `///DATE ${d}`, '///ATTR SC,RW', '///GROUP1 RB1', ...body].join('\r\n') + '\r\n';
  }
  // bảng giá trị các biến P mà job dùng (để nhập tay vào VARIABLE → POSITION của robot thật)
  function varList(text, P) {
    const used = [...new Set([...String(text).matchAll(/\bP(\d{1,3})\b/gi)].map(m => +m[1]))].sort((a, b) => a - b);
    return used.map(n => P[n] && P[n].xyz ? `P${pad(n, 3)} = ${P[n].xyz.map((v, i) => v.toFixed(i < 3 ? 3 : 4)).join(', ')}` : `P${pad(n, 3)} = (chưa dạy)`);
  }
  return { parse, toSim, build, varList };
})();
if (typeof module !== 'undefined') module.exports = Jbi;
