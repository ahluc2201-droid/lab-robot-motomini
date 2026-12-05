// yerc.js — Giao thức High-Speed Ethernet Server của YRC1000micro (UDP, cổng 10040, mã BIN)
// Dùng chung cho: MP3300 gửi MSG-SNDE (Bài 2) và ứng dụng máy tính / console (Bài 4).
// Khung = header 32 byte little-endian + phần dữ liệu.
//   Yêu cầu : 0 "YERC" · 4 header size 0x20 · 6 data size · 8 reserve1 = 3 · 9 processing division = 1 (robot)
//             10 ACK = 0 · 11 request ID · 12 block no (4 byte) = 0 · 16 reserve2 "99999999"
//             24 command no (2 byte) · 26 instance (2 byte) · 28 attribute · 29 service · 30 padding (2 byte)
//   Trả lời : … 10 ACK = 1 · 12 block no = 0x80000000 · 24 service (= service yêu cầu + 0x80) · 25 status
//             26 added status size (số word) · 27 padding · 28 added status (2 byte) · 30 padding
// Không phụ thuộc DOM: chạy được trong node để kiểm thử.
const Yerc = (() => {
  const ID = 0x43524559, HDR = 32, PORT = 10040, FILE_PORT = 10041;
  const SVC = { GET_ALL: 0x01, SET_ALL: 0x02, GET_SINGLE: 0x0E, SET_SINGLE: 0x10 };
  const CMD = { ALARM_RESET: 0x82, HOLD_SERVO: 0x83, START: 0x86, JOB_SELECT: 0x87, STATUS: 0x72, POS: 0x75, IO: 0x78, VAR_B: 0x7A, VAR_I: 0x7B, VAR_D: 0x7C, VAR_R: 0x7D, VAR_P: 0x7F, MOVE_XYZ: 0x8A, MOVE_PULSE: 0x8B };
  const CMD_NAME = {
    0x72: 'Đọc trạng thái', 0x75: 'Đọc vị trí', 0x78: 'Đọc/ghi I/O', 0x7A: 'Biến B', 0x7B: 'Biến I', 0x7C: 'Biến D', 0x7D: 'Biến R', 0x7F: 'Biến vị trí P', 0x82: 'Reset alarm',
    0x83: 'HOLD / Servo / HLOCK', 0x86: 'Chạy job', 0x87: 'Chọn job', 0x8A: 'Di chuyển Descartes', 0x8B: 'Di chuyển theo xung',
  };
  // status (byte 25) và added status (byte 28–29) — quy ước của mô phỏng, đối chiếu tài liệu
  // "YRC1000micro Options Instructions — High-Speed Ethernet Server Function" trước khi dùng với robot thật
  const STATUS = { 0x00: 'Bình thường', 0x08: 'Lệnh không được định nghĩa', 0x09: 'Instance / attribute không hợp lệ', 0x1F: 'Lỗi — xem added status' };
  const ADDED = {
    0x1010: 'Service không hợp lệ cho lệnh này', 0x1011: 'Sai số byte của phần dữ liệu', 0x1012: 'Giá trị dữ liệu không hợp lệ',
    0x2010: 'Robot đang chuyển động / job đang chạy', 0x2050: 'Đang HOLD bởi lệnh (gửi HOLD OFF trước)', 0x2060: 'Robot đang có alarm (reset trước)',
    0x2070: 'Servo đang OFF', 0x2080: 'Sai chế độ: robot phải ở REMOTE', 0x3040: 'Không có job được chọn / job lỗi biên dịch',
    0x3450: 'Không bật được servo (đang E-STOP)', 0x4040: 'Điểm đích ngoài vùng làm việc hoặc vượt giới hạn khớp', 0x4050: 'Không có biến / I/O với số này',
  };
  const descStatus = (st, add) => st === 0 ? 'OK' : st === 0x1F ? `${hex16(add)} ${ADDED[add] || 'Lỗi không rõ'}` : `${hex8(st)} ${STATUS[st] || 'Lỗi không rõ'}`;
  const hex8 = v => '0x' + (v & 255).toString(16).toUpperCase().padStart(2, '0');
  const hex16 = v => '0x' + (v & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');

  // ---------- tiện ích byte ----------
  const toBytes = x => x instanceof Uint8Array ? x : Uint8Array.from(x || []);
  // mảng số nguyên 32 bit có dấu → byte little-endian
  function i32(...vals) {
    const a = vals.flat(), b = new Uint8Array(a.length * 4), dv = new DataView(b.buffer);
    a.forEach((v, i) => dv.setInt32(i * 4, Math.round(+v || 0), true)); return b;
  }
  function readI32(bytes, n = Infinity, off = 0) {
    const b = toBytes(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
    for (let p = off; p + 4 <= b.length && out.length < n; p += 4) out.push(dv.getInt32(p, true)); return out;
  }
  const hex = (bytes, sep = ' ') => Array.from(toBytes(bytes), v => v.toString(16).toUpperCase().padStart(2, '0')).join(sep);
  // "59 45 52 43 …" hoặc "594552…" → Uint8Array
  function fromHex(s) {
    const t = String(s).replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '');
    if (t.length % 2) throw new Error('Chuỗi hex phải có số chữ số chẵn');
    return Uint8Array.from(t.match(/../g) || [], h => parseInt(h, 16));
  }
  // byte ↔ word 16 bit little-endian (thanh ghi MW của MP3300)
  const toWords = bytes => { const b = toBytes(bytes), w = []; for (let i = 0; i < b.length; i += 2) w.push(b[i] | ((b[i + 1] || 0) << 8)); return w; };
  const fromWords = words => { const b = new Uint8Array(words.length * 2); words.forEach((w, i) => { b[2 * i] = w & 255; b[2 * i + 1] = (w >> 8) & 255; }); return b; };

  // ---------- khung yêu cầu ----------
  // req = { cmd, inst, attr, svc, data, id }
  function request(req) {
    const data = toBytes(req.data), b = new Uint8Array(HDR + data.length), dv = new DataView(b.buffer);
    dv.setUint32(0, ID, true); dv.setUint16(4, HDR, true); dv.setUint16(6, data.length, true);
    b[8] = 3; b[9] = 1; b[10] = 0; b[11] = (req.id || 0) & 255; dv.setUint32(12, 0, true);
    for (let i = 16; i < 24; i++) b[i] = 0x39;
    dv.setUint16(24, req.cmd & 0xFFFF, true); dv.setUint16(26, (req.inst ?? 1) & 0xFFFF, true);
    b[28] = (req.attr ?? 1) & 255; b[29] = (req.svc ?? SVC.SET_SINGLE) & 255;
    b.set(data, HDR); return b;
  }
  function parseHeader(bytes) {
    const b = toBytes(bytes);
    if (b.length < HDR) return { err: `Khung chỉ có ${b.length} byte (header cần 32 byte)` };
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (dv.getUint32(0, true) !== ID) return { err: `Identifier phải là "YERC" (59 45 52 43), nhận được ${hex(b.subarray(0, 4))}` };
    const h = { hsize: dv.getUint16(4, true), dsize: dv.getUint16(6, true), reserve1: b[8], div: b[9], ack: b[10], id: b[11], block: dv.getUint32(12, true), reserve2: String.fromCharCode(...b.subarray(16, 24)) };
    if (h.hsize !== HDR) return { ...h, err: `Header size phải là 0x20 (32), nhận được ${h.hsize}` };
    if (b.length !== HDR + h.dsize) return { ...h, err: `Data size = ${h.dsize} nhưng phần dữ liệu thực có ${b.length - HDR} byte`, sizeErr: true };
    h.data = b.slice(HDR); return h;
  }
  function parseRequest(bytes) {
    const h = parseHeader(bytes); if (h.err && !h.sizeErr) return h;
    const b = toBytes(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { ...h, cmd: dv.getUint16(24, true), inst: dv.getUint16(26, true), attr: b[28], svc: b[29], data: h.data || b.slice(HDR) };
  }
  // ---------- khung trả lời ----------
  function response(req, status = 0, added = 0, data = []) {
    data = toBytes(data);
    const b = new Uint8Array(HDR + data.length), dv = new DataView(b.buffer);
    dv.setUint32(0, ID, true); dv.setUint16(4, HDR, true); dv.setUint16(6, data.length, true);
    b[8] = 3; b[9] = 1; b[10] = 1; b[11] = (req.id || 0) & 255; dv.setUint32(12, 0x80000000, true);
    for (let i = 16; i < 24; i++) b[i] = 0x39;
    b[24] = ((req.svc || 0) + 0x80) & 255; b[25] = status; b[26] = status ? 1 : 0; dv.setUint16(28, added, true);
    b.set(data, HDR); return b;
  }
  function parseResponse(bytes) {
    const h = parseHeader(bytes); if (h.err) return h;
    const b = toBytes(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const r = { ...h, svc: b[24], status: b[25], addedSize: b[26], added: dv.getUint16(28, true) };
    r.ok = r.status === 0; r.text = descStatus(r.status, r.added); return r;
  }

  // ---------- server phía robot ----------
  // robot = adapter do lab.js cung cấp: status(), servo(on), hold(on), startJob(), selectJob(name, line), resetAlarm(),
  //   posXYZ(), posPulse(), move(spec), getIO(no), setIO(no, v), getB(n), setB(n, v)
  // Trả về Uint8Array (trả lời) hoặc null nếu robot bỏ qua khung (sai identifier / không phải yêu cầu).
  function handle(bytes, robot) {
    const q = parseRequest(bytes);
    if (q.err && !q.sizeErr) return { reply: null, req: q, note: q.err };
    if (q.ack !== 0) return { reply: null, req: q, note: 'Khung có ACK = 1 (là khung trả lời) — robot bỏ qua' };
    const ok = (data = []) => ({ reply: response(q, 0, 0, data), req: q, ok: true });
    const fail = (added, note) => ({ reply: response(q, 0x1F, added), req: q, ok: false, note: note || ADDED[added] });
    const bad = (st, note) => ({ reply: response(q, st, 0), req: q, ok: false, note: note || STATUS[st] });
    if (q.sizeErr) return fail(0x1011, q.err);
    if (q.div !== 1) return bad(0x09, 'Processing division phải là 1 (robot)');
    const d = q.data, n32 = d.length / 4, I = readI32(d);
    const needSet = () => q.svc !== SVC.SET_SINGLE && q.svc !== SVC.SET_ALL ? fail(0x1010, 'Lệnh này cần service 0x10 (Set_Attribute_Single) hoặc 0x02 (Set_Attribute_All)') : null;
    const needLen = len => d.length !== len ? fail(0x1011, `Phần dữ liệu phải có ${len} byte, nhận được ${d.length}`) : null;
    switch (q.cmd) {
      case CMD.STATUS: {                                     // 0x72 đọc trạng thái
        if (q.inst !== 1) return bad(0x09, 'Lệnh 0x72 dùng instance 1');
        const s = robot.status(), w = [s.d1, s.d2];
        if (q.svc === SVC.GET_ALL && q.attr === 0) return ok(i32(w));
        if (q.svc === SVC.GET_SINGLE && (q.attr === 1 || q.attr === 2)) return ok(i32(w[q.attr - 1]));
        return bad(0x09, 'Đọc tất cả: attribute 0 + service 0x01; đọc một: attribute 1/2 + service 0x0E');
      }
      case CMD.POS: {                                        // 0x75 đọc vị trí
        if (q.svc !== SVC.GET_ALL && q.svc !== SVC.GET_SINGLE) return fail(0x1010, 'Đọc vị trí dùng service 0x01 (attribute 0) hoặc 0x0E');
        let rec;
        if (q.inst === 1) { const p = robot.posPulse(); rec = [0, 0, 0, 0, 0, ...p, 0, 0]; }
        else if (q.inst === 101) { const x = robot.posXYZ(); rec = [16, 0, 0, 0, 0, ...x.slice(0, 3).map(v => Math.round(v * 1000)), ...x.slice(3).map(v => Math.round(v * 10000)), 0, 0]; }
        else return bad(0x09, 'Instance 1 = robot 1 (xung), 101 = robot 1 (Descartes)');
        if (q.svc === SVC.GET_ALL) { if (q.attr !== 0) return bad(0x09, 'Service 0x01 đi với attribute 0'); return ok(i32(rec)); }
        if (q.attr < 1 || q.attr > 13) return bad(0x09, 'Attribute 1..13'); return ok(i32(rec[q.attr - 1]));
      }
      case CMD.IO: {                                         // 0x78 đọc/ghi I/O theo byte
        if (q.attr !== 1) return bad(0x09, 'Lệnh 0x78 dùng attribute 1');
        if (q.svc === SVC.GET_SINGLE) { const v = robot.getIO(q.inst); if (v == null) return fail(0x4050, `Không có I/O số ${q.inst}`); return ok([v & 255]); }
        if (q.svc === SVC.SET_SINGLE) { if (d.length !== 1) return fail(0x1011, 'Ghi I/O: phần dữ liệu 1 byte'); const r = robot.setIO(q.inst, d[0]); return r ? fail(r) : ok(); }
        return fail(0x1010);
      }
      case CMD.VAR_B: {                                      // 0x7A biến byte B
        if (q.inst > 99) return fail(0x4050, `Không có biến B${q.inst}`);
        if (q.svc === SVC.GET_SINGLE || q.svc === SVC.GET_ALL) return ok([robot.getB(q.inst) & 255, 0, 0, 0]);
        if (q.svc === SVC.SET_SINGLE || q.svc === SVC.SET_ALL) { if (d.length < 1) return fail(0x1011); robot.setB(q.inst, d[0]); return ok(); }
        return fail(0x1010);
      }
      case CMD.VAR_I: case CMD.VAR_D: case CMD.VAR_R: {     // 0x7B biến I (2 byte), 0x7C biến D (4 byte), 0x7D biến R (số thực 4 byte)
        const k = q.cmd === CMD.VAR_I ? 'I' : q.cmd === CMD.VAR_D ? 'D' : 'R', len = k === 'I' ? 2 : 4;
        if (q.inst > 99 || !robot.getVar) return fail(0x4050, `Không có biến ${k}${q.inst}`);
        const dv = new DataView(new ArrayBuffer(4));
        if (q.svc === SVC.GET_SINGLE || q.svc === SVC.GET_ALL) {
          const v = robot.getVar(k, q.inst); if (k === 'I') dv.setInt16(0, v, true); else if (k === 'D') dv.setInt32(0, v, true); else dv.setFloat32(0, v, true);
          return ok([...new Uint8Array(dv.buffer).slice(0, len)]);
        }
        if (q.svc === SVC.SET_SINGLE || q.svc === SVC.SET_ALL) {
          if (d.length !== len) return fail(0x1011, `Biến ${k}: phần dữ liệu ${len} byte`);
          new Uint8Array(dv.buffer).set(d.subarray(0, len));
          robot.setVar(k, q.inst, k === 'I' ? dv.getInt16(0, true) : k === 'D' ? dv.getInt32(0, true) : dv.getFloat32(0, true)); return ok();
        }
        return fail(0x1010);
      }
      case CMD.VAR_P: {                                      // 0x7F biến vị trí P: 13 số — kiểu, figure, tool, user, ext, X Y Z (µm), Rx Ry Rz (0.0001°), 0, 0
        if (q.inst > 127 || !robot.getP) return fail(0x4050, `Không có biến P${q.inst}`);
        if (q.svc === SVC.GET_ALL || q.svc === SVC.GET_SINGLE) {
          const x = robot.getP(q.inst); if (!x) return fail(0x4050, `Biến P${q.inst} chưa được dạy`);
          const rec = [16, 0, 0, 0, 0, ...x.slice(0, 3).map(v => Math.round(v * 1000)), ...x.slice(3, 6).map(v => Math.round(v * 10000)), 0, 0];
          if (q.svc === SVC.GET_ALL) { if (q.attr !== 0) return bad(0x09, 'Service 0x01 đi với attribute 0'); return ok(i32(rec)); }
          if (q.attr < 1 || q.attr > 13) return bad(0x09, 'Attribute 1..13'); return ok(i32(rec[q.attr - 1]));
        }
        if (q.svc === SVC.SET_ALL) {
          if (q.attr !== 0) return bad(0x09, 'Ghi cả biến P: attribute 0 + service 0x02');
          if (d.length !== 52) return fail(0x1011, 'Biến P: 13 số × 4 byte = 52 byte');
          if (I[0] !== 16 && I[0] !== 17) return fail(0x1012, 'Mô phỏng nhận kiểu 16 (Descartes, khung đế) hoặc 17 (khung robot)');
          const xyz = [...I.slice(5, 8).map(v => v / 1000), ...I.slice(8, 11).map(v => v / 10000)];
          const r = robot.setP(q.inst, xyz); return r ? fail(r) : ok();
        }
        return fail(0x1010);
      }
      case CMD.ALARM_RESET: {                                // 0x82 reset alarm (instance 1) / hủy lỗi (instance 2)
        const e = needSet() || needLen(4); if (e) return e;
        if (q.inst !== 1 && q.inst !== 2) return bad(0x09, 'Instance 1 = RESET, 2 = CANCEL');
        if (I[0] !== 1) return fail(0x1012, 'Dữ liệu phải là 1'); const r = robot.resetAlarm(); return r ? fail(r) : ok();
      }
      case CMD.HOLD_SERVO: {                                 // 0x83 instance 1 HOLD, 2 Servo, 3 HLOCK; dữ liệu 1 = ON, 2 = OFF
        const e = needSet() || needLen(4); if (e) return e;
        if (q.attr !== 1) return bad(0x09, 'Lệnh 0x83 dùng attribute 1');
        if (I[0] !== 1 && I[0] !== 2) return fail(0x1012, 'Dữ liệu 1 = ON, 2 = OFF');
        const on = I[0] === 1;
        let r;
        if (q.inst === 1) r = robot.hold(on);
        else if (q.inst === 2) r = robot.servo(on);
        else if (q.inst === 3) r = robot.hlock ? robot.hlock(on) : 0;
        else return bad(0x09, 'Instance 1 = HOLD, 2 = Servo, 3 = HLOCK');
        return r ? fail(r) : ok();
      }
      case CMD.START: {                                      // 0x86 chạy job đang chọn
        const e = needSet() || needLen(4); if (e) return e;
        if (q.inst !== 1 || q.attr !== 1) return bad(0x09, 'Lệnh 0x86 dùng instance 1, attribute 1');
        if (I[0] !== 1) return fail(0x1012, 'Dữ liệu phải là 1'); const r = robot.startJob(); return r ? fail(r) : ok();
      }
      case CMD.JOB_SELECT: {                                 // 0x87 chọn job: 32 byte tên + 4 byte số dòng
        const e = needSet(); if (e) return e;
        if (d.length !== 36) return fail(0x1011, 'Phần dữ liệu: 32 byte tên job + 4 byte số dòng');
        const name = String.fromCharCode(...d.subarray(0, 32)).replace(/\0.*$/s, '').trim().toUpperCase();
        const r = robot.selectJob(name, readI32(d, 1, 32)[0]); return r ? fail(r) : ok();
      }
      case CMD.MOVE_XYZ: case CMD.MOVE_PULSE: {              // 0x8A Descartes (26 số), 0x8B xung (22 số)
        const isX = q.cmd === CMD.MOVE_XYZ, need = isX ? 26 : 22;
        const e = needSet(); if (e) return e;
        if (n32 !== need) return fail(0x1011, `Phần dữ liệu phải có ${need} số nguyên 32 bit (${need * 4} byte), nhận được ${d.length} byte`);
        if (isX ? ![1, 2, 3].includes(q.inst) : ![1, 2].includes(q.inst)) return bad(0x09, isX ? 'Instance 1 khớp tuyệt đối, 2 thẳng tuyệt đối, 3 thẳng tăng dần' : 'Instance 1 khớp tuyệt đối, 2 thẳng tuyệt đối');
        if (I[0] !== 1) return fail(0x1012, 'Robot No. phải là 1');
        const spec = { interp: q.inst === 1 ? 'J' : 'L', inc: isX && q.inst === 3, speedCls: I[2], speed: I[3] };
        if (![0, 1, 2].includes(spec.speedCls)) return fail(0x1012, 'Classification in speed: 0 = % khớp (0.01 %), 1 = V (0.1 mm/s), 2 = VR (0.1 °/s)');
        if (spec.speed <= 0) return fail(0x1012, 'Tốc độ phải > 0');
        if (isX) {
          spec.coord = I[4]; if (![16, 17, 18, 19].includes(spec.coord)) return fail(0x1012, 'Coordinate: 16 base, 17 robot, 18 user, 19 tool');
          spec.xyz = [I[5] / 1000, I[6] / 1000, I[7] / 1000, I[8] / 10000, I[9] / 10000, I[10] / 10000];
          spec.tool = I[15]; spec.user = I[16];
        } else spec.pulse = I.slice(4, 10);
        const r = robot.move(spec); return r ? fail(r) : ok();
      }
      default: return bad(0x08, `Lệnh ${hex16(q.cmd)} không được hỗ trợ trong mô phỏng`);
    }
  }

  // giải nghĩa 2 word trạng thái của lệnh 0x72
  const STATUS_BITS = {
    d1: ['Step', '1 cycle', 'Auto (liên tục)', 'Đang chạy', 'Safe operation', 'TEACH', 'PLAY', 'REMOTE'],
    d2: ['', 'HOLD (pendant)', 'HOLD (ngoài)', 'HOLD (lệnh)', 'Alarm', 'Error', 'Servo ON', ''],
  };
  const statusText = (d1, d2) => [...STATUS_BITS.d1.filter((_, i) => d1 >> i & 1), ...STATUS_BITS.d2.filter((t, i) => t && d2 >> i & 1)].join(' · ') || '(không bit nào bật)';

  // mô tả ngắn một khung để hiện trên bộ giám sát gói tin
  function describe(bytes) {
    const b = toBytes(bytes);
    if (b.length >= 11 && b[10] === 1) { const r = parseResponse(b); return r.err ? '⚠ ' + r.err : `Trả lời #${r.id}: ${r.text}${r.dsize ? ` · ${r.dsize} byte dữ liệu` : ''}`; }
    const q = parseRequest(b); if (q.err && !q.sizeErr) return '⚠ ' + q.err;
    return `Yêu cầu #${q.id}: ${hex16(q.cmd)} ${CMD_NAME[q.cmd] || '?'} · inst ${q.inst} · attr ${q.attr} · svc ${hex8(q.svc)}${q.data.length ? ` · dữ liệu ${q.data.length} byte` : ''}${q.sizeErr ? ' ⚠ sai data size' : ''}`;
  }
  // giải từng trường để hiển thị dạng bảng
  function fields(bytes) {
    const b = toBytes(bytes), out = [], f = (o, n, name, v) => out.push({ o, n, name, hex: hex(b.subarray(o, o + n)), v });
    if (b.length < HDR) return out;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), isRes = b[10] === 1;
    f(0, 4, 'Identifier', String.fromCharCode(...b.subarray(0, 4))); f(4, 2, 'Header size', dv.getUint16(4, true)); f(6, 2, 'Data size', dv.getUint16(6, true));
    f(8, 1, 'Reserve 1', b[8]); f(9, 1, 'Processing division', b[9]); f(10, 1, 'ACK', b[10] ? '1 (trả lời)' : '0 (yêu cầu)'); f(11, 1, 'Request ID', b[11]);
    f(12, 4, 'Block No.', '0x' + dv.getUint32(12, true).toString(16).toUpperCase()); f(16, 8, 'Reserve 2', String.fromCharCode(...b.subarray(16, 24)));
    if (isRes) { f(24, 1, 'Service', hex8(b[24])); f(25, 1, 'Status', hex8(b[25])); f(26, 1, 'Added status size', b[26]); f(27, 1, 'Padding', b[27]); f(28, 2, 'Added status', hex16(dv.getUint16(28, true))); f(30, 2, 'Padding', 0); }
    else { const c = dv.getUint16(24, true); f(24, 2, 'Command No.', `${hex16(c)} ${CMD_NAME[c] || ''}`); f(26, 2, 'Instance', dv.getUint16(26, true)); f(28, 1, 'Attribute', b[28]); f(29, 1, 'Service', hex8(b[29])); f(30, 2, 'Padding', 0); }
    if (b.length > HDR) f(HDR, b.length - HDR, 'Dữ liệu', b.length - HDR >= 4 && (b.length - HDR) % 4 === 0 ? readI32(b, 26, HDR).join(', ') : '');
    return out;
  }

  // ---------- thư viện phía máy tính (dùng trong ứng dụng Qt mô phỏng và console) ----------
  // Dựng dữ liệu cho lệnh 0x8A: xyz = [X mm, Y mm, Z mm, Rx °, Ry °, Rz °]
  function moveXYZData({ xyz, speed = 100, speedCls = 1, coord = 16, tool = 0, user = 0 }) {
    return i32(1, 0, speedCls, Math.round(speed), coord, ...xyz.slice(0, 3).map(v => Math.round(v * 1000)), ...xyz.slice(3, 6).map(v => Math.round(v * 10000)), 0, 0, 0, 0, tool, user, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  function movePulseData({ pulse, speed = 1000, speedCls = 0, tool = 0 }) {
    return i32(1, 0, speedCls, Math.round(speed), ...pulse.slice(0, 6), 0, 0, tool, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  // các khung hay dùng — trả về tham số cho request()
  const frames = {
    servo: on => ({ cmd: CMD.HOLD_SERVO, inst: 2, attr: 1, svc: SVC.SET_SINGLE, data: i32(on ? 1 : 2) }),
    hold: on => ({ cmd: CMD.HOLD_SERVO, inst: 1, attr: 1, svc: SVC.SET_SINGLE, data: i32(on ? 1 : 2) }),
    start: () => ({ cmd: CMD.START, inst: 1, attr: 1, svc: SVC.SET_SINGLE, data: i32(1) }),
    reset: () => ({ cmd: CMD.ALARM_RESET, inst: 1, attr: 1, svc: SVC.SET_SINGLE, data: i32(1) }),
    status: () => ({ cmd: CMD.STATUS, inst: 1, attr: 0, svc: SVC.GET_ALL }),
    posXYZ: () => ({ cmd: CMD.POS, inst: 101, attr: 0, svc: SVC.GET_ALL }),
    posPulse: () => ({ cmd: CMD.POS, inst: 1, attr: 0, svc: SVC.GET_ALL }),
    moveXYZ: (inst, o) => ({ cmd: CMD.MOVE_XYZ, inst, attr: 1, svc: SVC.SET_ALL, data: moveXYZData(o) }),
    movePulse: (inst, o) => ({ cmd: CMD.MOVE_PULSE, inst, attr: 1, svc: SVC.SET_ALL, data: movePulseData(o) }),
    readIO: no => ({ cmd: CMD.IO, inst: no, attr: 1, svc: SVC.GET_SINGLE }),
    readVar: (k, n) => ({ cmd: { B: CMD.VAR_B, I: CMD.VAR_I, D: CMD.VAR_D, R: CMD.VAR_R }[k], inst: n, attr: 1, svc: SVC.GET_SINGLE }),
    writeVar: (k, n, v) => { const dv = new DataView(new ArrayBuffer(4)); let len = 4; if (k === 'B') { dv.setUint8(0, v & 255); len = 1; } else if (k === 'I') { dv.setInt16(0, v, true); len = 2; } else if (k === 'D') dv.setInt32(0, v, true); else dv.setFloat32(0, v, true);
      return { cmd: { B: CMD.VAR_B, I: CMD.VAR_I, D: CMD.VAR_D, R: CMD.VAR_R }[k], inst: n, attr: 1, svc: SVC.SET_SINGLE, data: new Uint8Array(dv.buffer).slice(0, len) }; },
    readP: n => ({ cmd: CMD.VAR_P, inst: n, attr: 0, svc: SVC.GET_ALL }),
    writeP: (n, xyz) => ({ cmd: CMD.VAR_P, inst: n, attr: 0, svc: SVC.SET_ALL, data: i32([16, 0, 0, 0, 0, ...xyz.slice(0, 3).map(v => Math.round(v * 1000)), ...xyz.slice(3, 6).map(v => Math.round(v * 10000)), 0, 0]) }),
    writeIO: (no, v) => ({ cmd: CMD.IO, inst: no, attr: 1, svc: SVC.SET_SINGLE, data: [v & 255] }),
    selectJob: (name, line = 0) => { const d = new Uint8Array(36); for (let i = 0; i < Math.min(32, name.length); i++) d[i] = name.charCodeAt(i) & 255; d.set(i32(line), 32); return { cmd: CMD.JOB_SELECT, inst: 1, attr: 0, svc: SVC.SET_ALL, data: d }; },
  };
  // giải dữ liệu trả lời của lệnh đọc vị trí
  function decodePos(data) {
    const v = readI32(data, 13);
    if (v[0] === 0) return { type: 'pulse', pulse: v.slice(5, 11) };
    return { type: 'xyz', xyz: [...v.slice(5, 8).map(x => x / 1000), ...v.slice(8, 11).map(x => x / 10000)], tool: v[2], user: v[3] };
  }

  return { ID, HDR, PORT, FILE_PORT, SVC, CMD, CMD_NAME, STATUS, ADDED, STATUS_BITS, i32, readI32, hex, fromHex, toWords, fromWords, hex8, hex16,
    request, response, parseHeader, parseRequest, parseResponse, handle, describe, fields, descStatus, statusText, moveXYZData, movePulseData, frames, decodePos };
})();
if (typeof module !== 'undefined') module.exports = Yerc;
