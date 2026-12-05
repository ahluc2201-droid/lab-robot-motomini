// lab.js — Mô phỏng bộ thí nghiệm: robot MotoMINI + YRC1000micro, machine controller MP3300,
// băng tải, mâm xoay (trục A), hệ thanh trượt (trục B ngang, C đứng), Control Panel, I/O Box, vật thể.
// Không phụ thuộc phần vẽ: chạy được trong node để kiểm thử.
const Lab = (() => {
  const K = (typeof Kin !== 'undefined') ? Kin : require('./kin.js');
  const IF = (typeof Inform !== 'undefined') ? Inform : require('./inform.js');
  const LD = (typeof Ladder !== 'undefined') ? Ladder : require('./ladder.js');
  const MO = (typeof Motion !== 'undefined') ? Motion : require('./motion.js');
  const YE = (typeof Yerc !== 'undefined') ? Yerc : require('./yerc.js');
  const VI = (typeof Vision !== 'undefined') ? Vision : require('./vision.js');
  // mạng Ethernet của bộ thí nghiệm (UDP mô phỏng)
  const NET = { mc: '192.168.1.1', pc: '192.168.1.100', robot: '192.168.1.11' };

  const TOOL = { z: 32 };                  // nam châm dài 32 mm tính từ mặt bích
  const BLOCK = { w: 25, h: 20 };          // khối thép 25×25×20 mm
  // Bố trí (mm, gốc = đế robot, Z = mặt bàn)
  const GEO = {
    palette: { x0: 80, x1: 260, y0: -235, y1: -105, top: 8, cells: { A1: [115, -200], A2: [165, -200], A3: [215, -200], B: [135, -138], C: [205, -138] } },
    conveyor: { x: 220, w: 70, y0: -85, y1: 335, top: 55, sensorY: -66, beam: 4, speed: 60 },
    rotary: { cx: 40, cy: 250, r: 75, top: 40, slotR: 45 },
    slide: { y: 250, xHome: 75, zHome: 118, beamZ: 230 },
  };
  const COORDS = ['JOINT', 'CARTESIAN', 'TOOL', 'USER'];
  const SPEEDS = ['INCH', 'LOW', 'MED', 'HIGH'];
  const JOG_J = [0.05, 2, 8, 20];          // INCH: độ/lần nhấn; còn lại: % tốc độ tối đa
  const JOG_L = [0.1, 10, 40, 100];        // INCH: mm/lần; còn lại mm/s
  const JOG_R = [0.05, 5, 15, 40];         // độ/lần hoặc độ/s
  // Khung USER#1: gắn ở góc palette, song song mặt bàn
  const USER1 = { p: [GEO.palette.x0, GEO.palette.y0, GEO.palette.top], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };

  // Trục servo của MP3300: về zero cách 19 (chỉ INPUT), giới hạn mềm, công tắc hành trình (OT)
  const AXP = {
    A1: { creep: 50, speed: 50, travel: 360 },
    B1: { creep: 20, speed: 20, travel: 0, lim: [-280, 1], ot: [-292, 12] },
    C1: { creep: 20, speed: 20, travel: 0, lim: [-60, 1], ot: [-66, 6] },
  };
  const AX_ALARM = { 1: 'vượt giới hạn mềm', 2: 'chạm công tắc hành trình (OT)', 3: 'servo OFF khi đang chạy', 4: 'sai thứ tự về zero', 5: 'va chạm', 6: 'servo chưa bật' };
  const cyclo = u => u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);
  // profile hình thang: tăng tốc a giây, chạy đều, giảm tốc a giây; tổng T giây — tốc độ đoạn giữa đúng bằng tốc độ lệnh (V= / VJ=)
  const ACC = 0.25;
  const trapT = base => { const a = Math.min(ACC, base / 2); return { T: Math.max(0.05, base + a), a: Math.max(0.025, a) }; };
  const trap = (t, T, a) => { const vm = 1 / (T - a); if (t <= 0) return 0; if (t >= T) return 1; if (t < a) return 0.5 * vm * t * t / a; if (t <= T - a) return 0.5 * vm * a + vm * (t - a); const r = T - t; return 1 - 0.5 * vm * r * r / a; };
  const pad3 = n => String(n).padStart(3, '0');
  // Bài 6: hai robot dùng chung vùng làm việc. Robot 2 đặt đối diện, quay 180°; trạm đệm trên palette (ô C);
  // khu xếp hàng của robot 2 trên mặt bàn; hộp giao thoa (cubic interference area) bao quanh trạm đệm.
  const B6 = {
    r2: { p: [370, -240, 0], yaw: 180 }, buffer: [190, -150], out: [330, -50],
    zone: { min: [120, -215, 0], max: [275, -78, 260] }, r2Ip: '192.168.1.12',
  };
  // Bài 5: camera nhìn xuống palette; vật đặt ngẫu nhiên (vị trí + góc) trong vùng palette; khay đích 4 ô trên mặt bàn
  // (ngoài khung hình). Dây: robot OUT#14 → kích chụp (cạnh lên), camera xong → robot IN#14.
  // Kết quả ghi vào biến robot: B050 = số vật, B051 = màu vật đầu tiên, P050 = X Y Z Rx Ry Rz (Rz = góc vật, Z = độ cao mặt vật).
  const B5 = { tray: [[150, -60], [150, -20], [150, 20], [150, 60]], region: { x: [100, 240], y: [-215, -125] }, n: 4, delay: 0.15, trigOut: 14, doneIn: 14 };
  // Bài 8 (bài thực tế mới): xếp pallet 2×3 từ băng tải; máy cấp phôi ở đầu băng tải cấp đủ n vật
  const B8 = { cells: [[130, -195], [170, -195], [210, -195], [130, -145], [170, -145], [210, -145]], n: 6, plate: { x0: 98, x1: 242, y0: -222, y1: -118 }, target: 3 };
  const CAMDEF = () => ({ thr: 90, minArea: 200, zPick: 28, pairs: [], cal: null });
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // trạng thái riêng của từng robot (mỗi robot một YRC1000micro + bộ lập trình)
  const RFIELDS = ['q', 'mode', 'servo', 'enable', 'estop', 'coord', 'speed', 'highSpeed', 'interlock', 'shift', 'alarms', 'out', 'pulses', 'vars', 'P',
    'jobs', 'job', 'cursor', 'runner', 'motion', 'jogs', 'held', 'testHeld', 'fwdHeld', 'fwdMotion', 'holdCmd', 'lastArc', '_lastSafe', '_limWarn', '_ikWarn'];
  // bán kính các khâu (mm) để kiểm tra va chạm giữa hai robot: thân, cánh tay dưới, cánh tay trên, cổ tay, nam châm
  const LINK_R = [62, 32, 28, 20, 11];
  // khoảng cách ngắn nhất giữa hai đoạn thẳng [p1,q1] và [p2,q2]
  function segDist(p1, q1, p2, q2) {
    const d1 = K.sub(q1, p1), d2 = K.sub(q2, p2), r = K.sub(p1, p2), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), cl = x => Math.max(0, Math.min(1, x));
    let s, t;
    if (a < 1e-9 && e < 1e-9) return K.norm(r);
    if (a < 1e-9) { s = 0; t = cl(f / e); }
    else { const c = dot(d1, r); if (e < 1e-9) { t = 0; s = cl(-c / a); } else { const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-9 ? cl((b * f - c * e) / den) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); } } }
    return K.norm(K.sub(K.add(p1, K.scl(d1, s)), K.add(p2, K.scl(d2, t))));
  }

  class Sim {
    constructor() { this.listeners = []; this.reset(); }
    on(f) { this.listeners.push(f); }
    log(msg, level = 'info') {
      if (this.multi && this.cur && !this._sys) msg = `R${this.cur.idx + 1}: ${msg}`;
      const e = { t: this.time, msg, level }; this.logs.push(e); if (this.logs.length > 300) this.logs.shift(); this.listeners.forEach(f => f(e));
    }
    // ---------------- nhiều robot ----------------
    get multi() { return !!(this.robots && this.robots[1] && this.robots[1].active); }
    get activeRobots() { return this.robots.filter(r => r.active); }
    withRobot(r, f) { const prev = this.cur; this.cur = r; try { return f(); } finally { this.cur = prev; } }
    selectRobot(i) { const r = this.robots[i]; if (!r || !r.active) return false; this.sel = i; this.cur = r; return true; }
    other(r = this.cur) { const o = this.robots[1 - r.idx]; return o && o.active ? o : null; }
    // khung đặt gốc robot (vị trí + góc xoay trên bàn)
    baseR(r = this.cur) { return K.rz(r.base.yaw * K.RAD); }
    toWorld(p, r = this.cur) { return K.add(r.base.p, K.mv(this.baseR(r), p)); }
    worldPose(q = this.q, r = this.cur) { const P = K.pose(q, TOOL); return { p: this.toWorld(P.p, r), R: K.mul(this.baseR(r), P.R) }; }
    // điểm thế giới → tọa độ robot (để soạn điểm mẫu cho robot 2)
    toRobotXYZ(xyzW, r = this.cur) { const Rb = this.baseR(r), Rt = K.tr(Rb), T = K.xyzToPose(xyzW); return K.poseToXYZ({ p: K.mv(Rt, K.sub(T.p, r.base.p)), R: K.mul(Rt, T.R) }); }
    initRobot() {
      this.q = [0, 0, 0, 0, 0, 0];
      this.mode = 'TEACH'; this.servo = 'off'; this.enable = 0; this.estop = false;
      this.coord = 0; this.speed = 2; this.highSpeed = false; this.interlock = false; this.shift = false;
      this.alarms = [];
      this.out = new Array(33).fill(0);    // OUT#1..32 của robot
      this.pulses = [];
      this.vars = {};
      this.P = {};                         // P000..P127: {xyz:[6], q:[6]}
      this.jobs = { MAIN: 'NOP\nEND' };
      this.job = 'MAIN'; this.cursor = 0;  // cursor = chỉ số dòng (0-based) trong văn bản job
      this.runner = new IF.Runner(this.hostApi());
      this.motion = null; this.jogs = new Set(); this.held = null;
      this.testHeld = false; this.fwdHeld = 0; this.fwdMotion = null; this.holdCmd = false; this.lastArc = null; this._lastSafe = null;
    }

    reset(scene = 'bai1') {
      this.time = this.time || 0;   // đồng hồ mô phỏng chỉ tăng: "Đặt lại cảnh" không làm lùi giờ (đồng hồ đo MAX Bài 7, đồng hồ nhiệm vụ)
      this.fault = null;            // Bài 7: lỗi đang gài (id trong Faults.LIST) — ẩn với sinh viên
      this.logs = this.logs || [];
      const mkR = (idx, base) => ({ idx, base, active: idx === 0, inZone: false, zoneWait: false });
      this.robots = [mkR(0, { p: [0, 0, 0], yaw: 0 }), mkR(1, { p: B6.r2.p.slice(), yaw: B6.r2.yaw })];
      this.sel = 0; this.cur = this.robots[0];
      for (const r of this.robots) this.withRobot(r, () => this.initRobot());
      this.zone = this.zone || { min: B6.zone.min.slice(), max: B6.zone.max.slice(), lock: false };
      this.zstat = { both: 0, collisions: 0, bothNow: false, minD: Infinity };
      // Bài 5: cấu hình camera + hiệu chuẩn giữ qua các lần đặt lại; trạng thái chụp thì xóa
      this.cam = this.cam || CAMDEF(); this.b5seed = this.b5seed || 1; this.b8layers = this.b8layers || 1;   // Bài 8: số tầng pallet (1 hoặc 2)
      this.b8shift = this.b8shift || [0, 0];
      this.user1 = this.user1 || { p: USER1.p.slice(), R: USER1.R.slice() };   // khung người dùng USER#1 (dạy bằng ORG / XX / XY)   // Bài 8: pallet đặt lệch so với vị trí chuẩn (mm) — bài tập dạy lại ô 1
      this.camRt = { busy: 0, done: 0, last: null, frame: 0, count: 0 };
      // phần cứng ngoại vi
      this.panel = { btn: [0, 0, 0, 0], sw: new Array(8).fill(0) };     // START, STOP, Servo_ON, Robot_ON; I0..7
      this.iobox = { sw: new Array(8).fill(0) };
      this.mem = {};                        // bộ nhớ MC: DI_n, DO_n, M, T, GL…
      this.ladder = new LD.Scanner(this.mem); this.ladderText = ''; this.mcRun = true;
      this.axes = {
        A1: { name: 'A1', unit: '°', x: 0, off: 0, servo: 0, homed: 0, move: null, alarm: null },
        B1: { name: 'B1', unit: 'mm', x: -37, off: 0, servo: 0, homed: 0, move: null, alarm: null, lim: AXP.B1.lim, ot: AXP.B1.ot },
        C1: { name: 'C1', unit: 'mm', x: -14, off: 0, servo: 0, homed: 0, move: null, alarm: null, lim: AXP.C1.lim, ot: AXP.C1.ot },
      };
      this.conveyorOn = false; this.belt = 0;
      this.mag2 = null;                     // khối đang hút bởi nam châm trên trục C
      this.stats = { toBelt: 0 };           // số vật trục C đã đưa về băng tải
      this.mprogs = this.mprogs || {};      // văn bản chương trình motion: {1: 'ZRN …', 2: …}
      this.mpe = new MO.Engine(this.motionHost());
      this.msee = {}; this.arst = {}; this.mpPause = {}; this._mseeWarn = {};
      // Ethernet: giữ cấu hình qua các lần đặt lại cảnh, xóa gói tin / thống kê
      const keep = this.net || {};
      this.net = { robotIp: keep.robotIp || NET.robot, robot2Ip: keep.robot2Ip || B6.r2Ip, conn: keep.conn || { 1: { ip: NET.robot, port: YE.PORT } }, packets: [], inbox: {}, stats: {}, lastT: -1, seq: 0 };
      this.ladder.onMsg = o => {
        const r = this.mcSend(o), P = `MSG-SNDE kênh ${o.ch}`;
        if (r.err) this.log(`${P}: ${r.err}`, 'err');
        else if (r.noReply) this.log(`${P}: đã gửi ${o.size * 2} byte nhưng robot không trả lời — kiểm tra IP/cổng của Cir-No ${o.cir} và identifier "YERC"`, 'warn');
        else if (!r.ok) this.log(`${P}: robot trả lỗi ${r.text}`, 'warn');
        else this.log(`${P}: robot trả lời OK`, 'ok');
        return r;
      };
      for (const [n, t] of Object.entries(this.mprogs)) this.mpe.load(+n, t);
      this.setScene(scene);
      this._sys = true; this.log('Hệ thống khởi động. Chế độ TEACH, servo tắt.', 'ok'); this._sys = false;
    }

    setScene(scene) {
      if (this.fault && scene !== 'bai2') this.fault = null;   // lỗi Bài 7 chỉ gài trên hệ thống Bài 2
      const c = GEO.palette.cells, top = GEO.palette.top, id = (() => { let k = 0; return () => ++k; })();
      this.scene = scene; this.mag2 = null;
      // đổi cảnh = sắp xếp lại bàn thí nghiệm: dừng job / chuyển động đang chạy (như nút "Đặt lại cảnh"), vật đang hút bị bỏ đi
      for (const r of this.robots) this.withRobot(r, () => {
        if (!this.runner) return;
        const st = this.runner.state;
        if (st === 'run' || st === 'hold') { this.runner.stop(); this.log(`Đổi cảnh: đã dừng job ${this.job} đang chạy`, 'warn'); }
        this.cancelMotion(); this.fwdMotion = null;
        for (const p of this.pulses || []) this.out[p.n] = 0; this.pulses = [];   // xung PULSE đang dở: kết thúc luôn
        if (r.held) { r.held = null; this.out[1] = 0; }
      });
      // robot 2 chỉ có mặt ở cảnh Bài 6
      const r2 = this.robots[1], want = scene === 'bai6';
      if (r2.active !== want) {
        if (!want) this.withRobot(r2, () => { this.runner.stop(); this.servoOff(); });
        r2.active = want; r2.q = [0, 0, 0, 0, 0, 0]; r2.inZone = false; this.robots[0].out[16] = 0; this.robots[0].inZone = false;
        if (!want && this.sel === 1) this.selectRobot(0);
      }
      this.zstat = { both: 0, collisions: 0, bothNow: false, minD: Infinity };
      const mk = (x, y, z, color) => ({ id: id(), x, y, z, yaw: 0, color, on: null });
      this.camRt = { busy: 0, done: 0, last: null, frame: this.camRt ? this.camRt.frame : 0, count: 0 };
      if (scene === 'bai1') this.blocks = [mk(...c.A1, top, 0), mk(...c.A2, top, 1), mk(...c.A3, top, 2)];
      else if (scene === 'bai5') {                // vật nằm ngẫu nhiên trên palette, không chồng lên nhau
        const R = rng(this.b5seed * 7919), rg = B5.region; this.blocks = [];
        for (let k = 0; this.blocks.length < B5.n && k < 500; k++) {
          const x = rg.x[0] + R() * (rg.x[1] - rg.x[0]), y = rg.y[0] + R() * (rg.y[1] - rg.y[0]), yaw = (R() * 90 - 45) * K.RAD;
          if (this.blocks.every(b => Math.hypot(b.x - x, b.y - y) > 42)) { const b = mk(x, y, top, this.blocks.length); b.yaw = yaw; this.blocks.push(b); }
        }
      }
      else if (scene === 'bai8') this.blocks = [mk(GEO.conveyor.x, 300, GEO.conveyor.top, 0), mk(GEO.conveyor.x, 230, GEO.conveyor.top, 1)];
      else this.blocks = [mk(GEO.conveyor.x, 300, GEO.conveyor.top, 0), mk(GEO.conveyor.x, 240, GEO.conveyor.top, 1), mk(GEO.conveyor.x, 180, GEO.conveyor.top, 2)];
      this.blocks.forEach(b => this.settle(b));
      this.b8 = { fed: this.blocks.length, places: [], nextId: this.blocks.length + 1 };
      this.b6places = [];   // Bài 8: số vật đã cấp, thời điểm từng vật vào ô pallet
      if (scene === 'bai3') {                // các trục chưa về zero, nằm lệch khỏi gốc
        const A = this.axes; Object.keys(this.mpe.progs).forEach(n => this.mpe.stop(+n, true));
        for (const a of Object.values(A)) { a.move = null; a.alarm = null; a.homed = 0; a.off = 0; a.pofs = 0; }
        A.A1.x = -25; A.A1._prev = -25; A.B1.x = -37; A.C1.x = -14;
        delete this.mem.DO_5; this.stats.toBelt = 0;
      }
    }

    // ---------------- giao diện cho bộ thông dịch ----------------
    hostApi() {
      const S = this;
      return {
        vars: (S.vars = S.vars || {}),
        getIn: n => S.robotIn(n), getOut: n => S.out[n] || 0,
        setOut: (n, v) => S.setOut(n, v), pulseOut: (n, t) => { S.setOut(n, 1); S.pulses.push({ n, t }); },
        getPos: n => S.P[n] || null, setPos: (n, P) => { S.P[n] = P; },
        addPos: (a, b, sg) => ({ xyz: a.xyz.map((v, i) => v + sg * b.xyz[i]), q: null }),
        curXYZ: () => S.tcpXYZ(),   // IMOV: vị trí TCP hiện tại (tọa độ đế robot)
        frameR: f => (f === 'TF' ? S.tcpPose().R : f === 'UF' ? S.user1.R : [1, 0, 0, 0, 1, 0, 0, 0, 1]),
        startMove: spec => S.startMove(spec), stopMove: m => { if (S.motion === m) { S.motion = null; m.done = true; } },
        log: (m, l) => S.log(m, l),
        onEnd: () => { S.log(`Job ${S.job} chạy xong`, 'ok'); S.cursor = 0; },
        onError: () => { S.alarm('Lỗi chương trình — xem nhật ký'); },
      };
    }

    // ---------------- I/O và dây nối ----------------
    // Robot 1: IN#1..4 ← MC DO_1..4 ; IN#5..8 ← công tắc I4..I7 trên Control Panel
    // Bài 6 (cả hai robot): IN#9..12 ← OUT#9..12 của robot kia · IN#13 ← cảm biến trạm đệm · IN#16 ← OUT#16 (vùng giao thoa) của robot kia
    robotIn(n) {
      const r = this.cur, o = this.other(r);
      if (o && ((n >= 9 && n <= 12) || n === 16)) return o.out[n] ? 1 : 0;
      if (this.multi && n === 13) return this.bufferSensor() ? 1 : 0;
      if (r.idx !== 0) return 0;
      if (n === B5.doneIn && this.scene === 'bai5') return this.camRt.done ? 1 : 0;
      if (n === 1 && this.fault === 'wire_in1') return 0;
      if (n >= 1 && n <= 4) return this.mem['DO_' + n] ? 1 : 0;
      if (n >= 5 && n <= 8) return this.panel.sw[n - 1] ? 1 : 0;
      return 0;
    }
    bufferSensor() { const [x, y] = B6.buffer; return this.blocks.some(b => b.on !== 'tool' && Math.abs(b.x - x) < 10 && Math.abs(b.y - y) < 10 && b.z < GEO.palette.top + 2); }
    setOut(n, v) {
      v = v ? 1 : 0; if (this.out[n] === v) return;
      this.out[n] = v;
      if (n === 1 && !(this.fault === 'wire_out1' && this.cur.idx === 0)) this.magnet(v);
      if (n === B5.trigOut && v && this.scene === 'bai5' && this.cur.idx === 0) this.camTrigger('robot');
    }
    // MC DI ← thiết bị
    updateMcInputs() {
      const m = this.mem, A = this.axes;
      for (let i = 0; i < 4; i++) m['DI_' + i] = this.panel.btn[i];
      if (this.fault === 'wire_di0') m.DI_0 = 0;   // Bài 7: đứt dây nút START → DI_0
      const bx = A.B1.x, cx = A.C1.x;
      m.DI_4 = bx >= 12 ? 1 : 0;           // POT_B
      m.DI_5 = bx <= -292 ? 1 : 0;         // NOT_B
      m.DI_6 = this.zeroIn(A.B1);          // HOME_B (cam rộng 3 mm, cạnh lên tại 0 khi đi theo chiều +)
      m.DI_7 = cx >= 6 ? 1 : 0;            // POT_C
      m.DI_8 = cx <= -66 ? 1 : 0;          // NOT_C
      m.DI_9 = this.zeroIn(A.C1);          // HOME_C
      m.DI_10 = this.zeroIn(A.A1);         // HOME_A (cam 6° trên mâm)
      m.DI_11 = this.fault === 'wire_di11' ? 0 : this.sensorOut();
      m.DI_12 = this.robots[0].out[3] && this.fault !== 'wire_out3' ? 1 : 0;   // robot 1 OUT#3
      for (let i = 0; i < 8; i++) { m['DI_' + (16 + i)] = this.panel.sw[i]; m['DI_' + (24 + i)] = this.iobox.sw[i]; }
    }
    panelLamp(i) { return (this.mem['DO_' + (16 + i)] || (i >= 4 && this.robots[0].out[i + 1])) ? 1 : 0; }  // Q4..7 còn nối OUT#5..8
    ioboxLamp(i) { return this.mem['DO_' + (24 + i)] ? 1 : 0; }

    // ---------------- an toàn / trạng thái ----------------
    alarm(msg) { if (this._alarmT !== this.time) { this.alarmCount = (this.alarmCount || 0) + 1; this._alarmT = this.time; } this.alarms.push({ t: this.time, msg }); this.servoOff(); this.runner.state === 'run' && (this.runner.state = 'hold'); this.log('ALARM: ' + msg, 'err'); }
    resetAlarm() { if (this.estop) { this.log('Đang nhấn E-STOP: xoay nút sang phải để nhả trước', 'warn'); return; } this.alarms = []; if (this.runner.state === 'error') this.runner.stop(); this.log('Đã reset alarm', 'ok'); }
    servoOff() { this.servo = 'off'; this.cancelMotion(); this.jogs.clear(); }
    // hủy chuyển động đang chạy; nếu job đang chờ lệnh MOV đó thì lùi con trỏ để chạy lại lệnh khi tiếp tục
    cancelMotion() {
      const w = this.runner.wait;
      if (w && w.kind === 'motion' && !w.m.done) { this.runner.wait = null; if (this.runner.frame) this.runner.frame.pc--; }
      if (this.motion) { this.motion.done = true; this.motion.cancelled = true; this.motion = null; }
    }
    setMode(m) {
      if (this.mode === m) return;
      this.mode = m; this.runner.stop(); this.servoOff(); this.testHeld = false; this.holdCmd = false;
      this.log(`Chế độ ${m}${m === 'PLAY' ? ' — nhấn SERVO ON READY rồi START' : m === 'REMOTE' ? ' — robot nhận lệnh từ machine controller / máy tính' : ''}`);
    }
    servoReady() {
      if (this.estop) return this.log('Đang dừng khẩn cấp: nhả E-STOP trước', 'warn');
      if (this.alarms.length) return this.log('Có alarm: nhấn RESET trước', 'warn');
      if (this.mode === 'TEACH') { if (this.servo === 'off') { this.servo = 'ready'; this.log('SERVO ON nhấp nháy: giữ nhẹ Enable Switch để bật servo'); } if (this.enable === 1) this.servo = 'on'; }
      else if (this.mode === 'REMOTE') this.log('Chế độ REMOTE: servo do bên ngoài bật (MP3300 hoặc máy tính gửi lệnh 0x83 qua Ethernet)', 'warn');
      else { this.servo = 'on'; this.log('Servo đã bật'); }
    }
    setEnable(level) {                     // 0 nhả, 1 giữ nhẹ, 2 ấn mạnh
      const prev = this.enable; this.enable = level;
      if (this.mode !== 'TEACH') return;
      if (level === 1 && this.servo === 'ready') { this.servo = 'on'; this.log('Servo ON'); }
      else if (level !== 1 && this.servo === 'on') { this.servo = 'ready'; this.cancelMotion(); this.jogs.clear(); if (prev === 1) this.log(level === 2 ? 'Ấn mạnh Enable: ngắt servo' : 'Nhả Enable: ngắt servo'); }
    }
    setEstop(v) {
      this.estop = v;
      if (v) { this.alarmCount = (this.alarmCount || 0) + 1; this.servoOff(); if (this.runner.state === 'run') this.runner.state = 'hold'; this.alarms.push({ t: this.time, msg: 'Dừng khẩn cấp (pendant)' }); this.log('EMERGENCY STOP: đã ngắt nguồn servo', 'err'); }
      else this.log('Đã nhả E-STOP. Nhấn RESET để xóa alarm.');
    }
    get servoOn() { return this.servo === 'on' && !this.estop; }

    // ---------------- dạy điểm ----------------
    tcpPose(q = this.q) { return K.pose(q, TOOL); }
    tcpXYZ(q = this.q) { return K.poseToXYZ(this.tcpPose(q)); }
    teach(n) {
      this.P[n] = { xyz: this.tcpXYZ(), q: this.q.slice() };
      this.log(`Đã lưu P${pad3(n)} = ${this.P[n].xyz.map(v => v.toFixed(1)).join(', ')}`, 'ok');
    }
    clearP(n) { delete this.P[n]; this.log(`Đã xóa P${pad3(n)}`); }
    // IK với vài điểm xuất phát (tư thế home có cổ tay thẳng là điểm kỳ dị, dễ làm IK số không hội tụ)
    ikSeeds(xyz, q0) {
      const T = K.xyzToPose(xyz), S = Math.atan2(xyz[1], xyz[0]) / K.RAD;
      for (const s of [q0, this.q, [S, 10, -10, 0, 75, 0], [S, 30, 0, 0, 60, 0], [S, -10, -30, 0, 90, 0]]) {
        if (!s) continue; const r = K.ik(T, s, TOOL, { iters: 120 }); if (r.ok) return r;
      }
      return { ok: false };
    }
    setP(n, xyz) {
      const r = this.ikSeeds(xyz, this.q);
      this.P[n] = { xyz: xyz.slice(), q: r.ok ? r.q : null };
      if (!r.ok) this.log(`Cảnh báo: P${pad3(n)} nằm ngoài vùng làm việc`, 'warn');
    }

    // ---------------- chuyển động ----------------
    // đích từ biến P (có thể dịch SFTON)
    targetOf(P, shift) {
      if (!shift && P.q && K.inLimits(P.q)) return { q: P.q.slice() };
      const xyz = P.xyz.slice(); if (shift) for (let i = 0; i < 3; i++) xyz[i] += shift.xyz[i];
      const r = K.ik(K.xyzToPose(xyz), P.q || this.q, TOOL, { iters: 120 });
      if (!r.ok) { const r2 = this.ikSeeds(xyz, this.q); if (!r2.ok) return { err: 'Điểm đích ngoài vùng làm việc hoặc vượt giới hạn khớp' }; return { q: r2.q, xyz }; }
      return { q: r.q, xyz };
    }
    startMove(spec) {
      const m = { spec, t: 0, done: false, error: null };
      const tg = this.targetOf(spec.P, spec.shift);
      if (tg.err) { m.done = true; m.error = tg.err; return m; }
      m.q0 = this.q.slice(); m.q1 = tg.q;
      if (spec.type === 'J') {
        const vj = Math.max(0.01, Math.min(100, spec.vj)) / 100;
        Object.assign(m, trapT(Math.max(0, ...m.q1.map((v, i) => Math.abs(v - m.q0[i]) / (K.VMAX[i] * vj)))));
      } else {
        const P0 = this.tcpPose(), P1 = this.tcpPose(m.q1);
        m.P0 = P0; m.P1 = P1;
        const v = Math.max(0.1, Math.min(1500, spec.v)), vr = Math.max(0.1, Math.min(720, spec.vr || 90));
        const d = K.norm(K.sub(P1.p, P0.p)), ang = K.norm(K.rotvec(K.mul(P1.R, K.tr(P0.R)))) / K.RAD;
        Object.assign(m, trapT(Math.max(d / v, ang / vr)));
        if (spec.type === 'C' && spec.next) {
          const tn = this.targetOf(spec.next, spec.shift);
          if (!tn.err) m.arc = this.arcOf(P0.p, P1.p, this.tcpPose(tn.q).p);
          if (m.arc) Object.assign(m, trapT(Math.max(m.arc.r * Math.abs(m.arc.a1) / v, ang / 90)));
        } else if (spec.type === 'C' && this.lastArc && K.norm(K.sub(this.lastArc.end, P0.p)) < 0.5) {
          m.arc = this.arcOf(this.lastArc.start, P0.p, P1.p, true);
          if (m.arc) Object.assign(m, trapT(m.arc.r * Math.abs(m.arc.a1) / v));
        }
      }
      this.motion = m; return m;
    }
    // cung tròn qua A, B, C; đi từ A tới B (hoặc từ B tới C nếu fromMid)
    arcOf(A, B, C, fromMid = false) {
      const ab = K.sub(B, A), ac = K.sub(C, A);
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const nn = K.norm(n); if (nn < 1e-6) return null;
      const n2 = nn * nn, abab = ab.reduce((s, v) => s + v * v, 0), acac = ac.reduce((s, v) => s + v * v, 0);
      const t1 = K.scl([ac[1] * n[2] - ac[2] * n[1], ac[2] * n[0] - ac[0] * n[2], ac[0] * n[1] - ac[1] * n[0]], abab);
      const t2 = K.scl([n[1] * ab[2] - n[2] * ab[1], n[2] * ab[0] - n[0] * ab[2], n[0] * ab[1] - n[1] * ab[0]], acac);
      const ctr = K.add(A, K.scl(K.add(t1, t2), 1 / (2 * n2)));
      const r = K.norm(K.sub(A, ctr)), u = K.scl(K.sub(A, ctr), 1 / r), w = K.scl(n, 1 / nn);
      const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
      const ang = P => { const d = K.sub(P, ctr); let a = Math.atan2(d.reduce((s, x, i) => s + x * v[i], 0), d.reduce((s, x, i) => s + x * u[i], 0)); if (a < 0) a += 2 * Math.PI; return a; };
      const aB = ang(B), aC = ang(C);
      const startA = fromMid ? aB : 0, endA = fromMid ? aC : aB;
      this.lastArc = { start: A, end: B };
      return { ctr, r, u, v, a0: startA, a1: endA - startA, at: a => K.add(ctr, K.add(K.scl(u, r * Math.cos(a)), K.scl(v, r * Math.sin(a)))) };
    }
    advanceMotion(dt) {
      const m = this.motion; if (!m || m.done) return;
      if (!this.servoOn) return;
      if (this.runner.state === 'hold' && m.byRunner !== false && !m.manual) return;
      if (this.holdCmd) return;                               // HOLD bằng lệnh Ethernet (0x83 instance 1)
      m.t += dt;
      const u = Math.min(1, m.t / m.T), s = m.a ? trap(m.t, m.T, m.a) : cyclo(u);
      if (m.spec.type === 'J') this.q = m.q0.map((v, i) => v + (m.q1[i] - v) * s);
      else {
        const p = m.arc ? m.arc.at(m.arc.a0 + m.arc.a1 * s) : K.add(m.P0.p, K.scl(K.sub(m.P1.p, m.P0.p), s));
        const R = K.slerpR(m.P0.R, m.P1.R, s);
        const r = K.ik({ p, R }, this.q, TOOL, { iters: 30 });
        if (!r.ok) { m.done = true; m.error = 'Không nội suy được đường thẳng/cung (gặp giới hạn khớp hoặc điểm kỳ dị). Thử MOVJ.'; this.motion = null; this.alarm(m.error); return; }
        this.q = r.q;
        if (u >= 1) this.q = m.q1.slice();
      }
      if (u >= 1) { m.done = true; this.motion = null; }
    }

    // ---------------- điều khiển bằng tay ----------------
    jogSpeedFactor() { return this.highSpeed && this.speed > 0 ? 2.5 : 1; }
    jogPress(axis, dir) {
      if (this.mode !== 'TEACH') return this.log('Chỉ điều khiển bằng tay ở chế độ TEACH', 'warn');
      if (!this.servoOn) return this.log('Servo chưa bật: nhấn SERVO ON READY và giữ Enable Switch', 'warn');
      if (this.speed === 0) { this.jogStep(axis, dir, 1, true); return; }   // INCH: mỗi lần nhấn một bước
      this.jogs.add(axis + (dir > 0 ? '+' : '-'));
    }
    jogRelease(axis, dir) { this.jogs.delete(axis + (dir > 0 ? '+' : '-')); }
    jogStep(axis, dir, dt, inch = false) {
      const c = this.coord, f = this.jogSpeedFactor();
      if (c === 0) {
        const step = inch ? JOG_J[0] : K.VMAX[axis] * JOG_J[this.speed] / 100 * f * dt;
        const q = this.q.slice(); q[axis] += dir * step;
        const lim = K.LIM[axis];
        if (q[axis] > lim[1] || q[axis] < lim[0]) { q[axis] = Math.max(lim[0], Math.min(lim[1], q[axis])); if (!this._limWarn) { this.log(`Khớp ${K.NAMES[axis]} chạm giới hạn mềm (${lim[0]}…${lim[1]}°)`, 'warn'); this._limWarn = 1; } }
        else this._limWarn = 0;
        this.q = q; return;
      }
      const P = this.tcpPose();
      let p = P.p, R = P.R;
      if (axis < 3) {
        const d = (inch ? JOG_L[0] : JOG_L[this.speed] * f * dt) * dir;
        let e = [0, 0, 0]; e[axis] = 1;
        if (c === 2) e = K.mv(R, e); else if (c === 3) e = K.mv(this.user1.R, e);
        p = K.add(p, K.scl(e, d));
      } else {
        const a = (inch ? JOG_R[0] : JOG_R[this.speed] * f * dt) * dir * K.RAD;
        let e = [0, 0, 0]; e[axis - 3] = 1;
        if (c === 2) R = K.mul(R, K.axisAngle(e, a));            // quay quanh trục dụng cụ
        else { if (c === 3) e = K.mv(this.user1.R, e); R = K.mul(K.axisAngle(e, a), R); }
      }
      const r = K.ik({ p, R }, this.q, TOOL, { iters: 25 });
      if (!r.ok) { if (!this._ikWarn) { this.log('Không thể đi tiếp theo hướng này: ngoài vùng làm việc / giới hạn khớp / điểm kỳ dị', 'warn'); this._ikWarn = 1; } return; }
      this._ikWarn = 0; this.q = r.q;
    }

    // ---------------- job ----------------
    compileAll() { const r = this.runner.load(this.jobs); return r; }
    jobLines() { return (this.jobs[this.job] || '').split('\n'); }
    // chỉ số dòng văn bản -> chỉ số lệnh đã biên dịch
    insIndexAtLine(job, line) { const c = this.runner.compiled[job]; if (!c) return 0; const k = c.lines.findIndex(l => l.src >= line + 1); return k < 0 ? c.lines.length : k; }
    start() {
      if (this.mode !== 'PLAY') return this.log('Nhấn START chỉ có tác dụng ở chế độ PLAY', 'warn');
      return this.runFrom('play');
    }
    runFrom(how) {
      if (!this.servoOn) return this.log('Servo chưa bật', 'warn');
      if (this.alarms.length) return this.log('Có alarm: nhấn RESET trước', 'warn');
      if (this.runner.state === 'hold' && this.runner.stack.length) { this.runner.state = 'run'; this.log('Tiếp tục chạy'); return true; }
      const r = this.compileAll();
      if (r.errors.length) { r.errors.forEach(e => this.log(`${e.job} dòng ${e.line}: ${e.msg}`, 'err')); return false; }
      r.warnings.forEach(e => this.log(`${e.job} dòng ${e.line}: ${e.msg}`, 'warn'));
      this.runner.start(this.job, this.insIndexAtLine(this.job, this.cursor));
      this.log(`${how === 'test' ? 'Chạy thử' : 'Chạy'} job ${this.job} từ dòng ${this.cursor + 1}`, 'ok');
      return true;
    }
    hold() {
      if (this.runner.state === 'run') { this.runner.state = 'hold'; this.log('HOLD: tạm dừng'); }
      if (this.motion && this.motion.ext) { this.cancelMotion(); this.log('HOLD: dừng lệnh di chuyển từ Ethernet'); }
    }
    setTest(held) {
      if (held && !this.interlock) { this.log('Chạy thử cần giữ đồng thời INTERLOCK + TEST START', 'warn'); return; }
      if (held && this.mode !== 'TEACH') return this.log('TEST START dùng ở chế độ TEACH', 'warn');
      this.testHeld = held;
      if (held) this.runFrom('test');
      else if (this.runner.state === 'run') { this.runner.state = 'hold'; this.cancelMotion(); }
    }
    // FWD/BWD: đi tới điểm của dòng MOV dưới con trỏ ở tốc độ tay
    stepMove(dir) {
      if (this.mode !== 'TEACH') return this.log('FWD/BWD dùng ở chế độ TEACH', 'warn');
      if (!this.servoOn) return this.log('Servo chưa bật', 'warn');
      const lines = this.jobLines();
      let k = this.cursor;
      if (dir < 0) { k--; while (k >= 0 && !/^\s*(\d{4}\s+)?MOV/i.test(lines[k])) k--; if (k < 0) return; this.cursor = k; }
      const raw = lines[k] || '';
      let ins; try { ins = IF.compileLine(raw, this.job, k + 1); } catch (e) { return this.log(`Dòng ${k + 1}: ${e.message}`, 'err'); }
      if (!ins || !/^MOV/.test(ins.op)) {
        if (ins && this.interlock && /^(DOUT|PULSE|SET|ADD|SUB|INC|DEC)$/.test(ins.op)) { this.runner.exec(ins, { lines: [ins], labels: {} }, { pc: 0 }); this.log(`Thực thi: ${ins.raw}`); }
        this.cursor = Math.min(lines.length - 1, k + 1); return;
      }
      let P; try { P = this.runner.resolveP(ins).P; } catch (e) { return this.log(e.message, 'err'); }
      const spec = ins.op === 'MOVJ' ? { type: 'J', P, vj: [1, 2, 8, 20][this.speed] } : { type: 'L', P, v: [5, 10, 40, 100][this.speed] };
      const m = this.startMove(spec); m.manual = true;
      if (m.error) return this.log(m.error, 'err');
      m.onDone = () => { if (dir > 0) this.cursor = Math.min(lines.length - 1, k + 1); };
      this.fwdMotion = m;
    }
    releaseStep() { if (this.fwdMotion && !this.fwdMotion.done) { this.fwdMotion.done = true; if (this.motion === this.fwdMotion) this.motion = null; } this.fwdMotion = null; }
    goHome() { this.stepTo({ q: [0, 0, 0, 0, 0, 0] }); }
    stepTo(P) { if (!this.servoOn) return this.log('Servo chưa bật', 'warn'); const m = this.startMove({ type: 'J', P, vj: [1, 2, 8, 20][this.speed] }); m.manual = true; this.fwdMotion = m; }

    // ---------------- vật thể ----------------
    surfaceAt(x, y, ignore) {               // cao độ mặt đỡ cao nhất tại (x,y)
      let z = 0; const pal = GEO.palette, cv = GEO.conveyor, ro = GEO.rotary, hw = BLOCK.w / 2;
      if (x > pal.x0 && x < pal.x1 && y > pal.y0 && y < pal.y1) z = Math.max(z, pal.top);
      if (Math.abs(x - cv.x) < cv.w / 2 + 6 && y > cv.y0 - 6 && y < cv.y1 + 6) z = Math.max(z, cv.top);
      if (Math.hypot(x - ro.cx, y - ro.cy) < ro.r) z = Math.max(z, ro.top);
      for (const b of this.blocks) if (b !== ignore && b.on !== 'tool' && b.on !== 'mag2' && Math.abs(b.x - x) < hw + 3 && Math.abs(b.y - y) < hw + 3) z = Math.max(z, b.z + BLOCK.h);
      return z;
    }
    magnet(on) {
      const P = this.worldPose(), tcp = P.p;
      if (on) {
        if (this.held) return;
        const b = this.blocks.find(b => !b.on?.startsWith?.('mag') && b.on !== 'tool' && Math.hypot(b.x - tcp[0], b.y - tcp[1]) < 13 && Math.abs(b.z + BLOCK.h - tcp[2]) < 4
          && this.blocks.every(o => o === b || !(Math.abs(o.x - b.x) < BLOCK.w && Math.abs(o.y - b.y) < BLOCK.w && o.z > b.z)));
        if (b) {
          const Rt = K.tr(P.R), d = K.sub([b.x, b.y, b.z + BLOCK.h], tcp);
          b.rel = { p: K.mv(Rt, d), yaw: b.yaw - Math.atan2(P.R[3], P.R[0]) };
          b.on = 'tool'; this.held = b; this.log('Nam châm hút vật', 'ok');
        } else this.log('Nam châm bật nhưng không chạm vật nào (kiểm tra độ cao điểm gắp)', 'warn');
      } else if (this.held) { this.drop(this.held); this.held = null; }
    }
    drop(b) {
      const was = b.on; b.on = null;
      const s = this.surfaceAt(b.x, b.y, b);
      const fall = b.z - s; b.z = s;
      if (fall > 6) this.log(`Vật rơi tự do ${fall.toFixed(0)} mm — nên hạ xuống sát mặt đặt trước khi tắt nam châm`, 'warn');
      else this.log('Thả vật', 'ok');
      this.settle(b);
      if (was === 'mag2' && b.on === 'belt') this.stats.toBelt++;
      if (this.multi && Math.hypot(b.x - B6.out[0], b.y - B6.out[1]) < 15) this.b6places.push(this.time);   // Bài 6: thời điểm từng vật tới khu xếp hàng (đo chu kỳ)
      if (this.scene === 'bai8' && this.b8Layer(b.z) >= 0 && this.b8cells().some(c => Math.hypot(b.x - c[0], b.y - c[1]) < 12)) this.b8.places.push(this.time);   // chỉ tính vật nằm đúng một tầng của pallet (vật chồng thừa lên tầng trên cùng không tính)
    }
    settle(b) {
      const cv = GEO.conveyor, ro = GEO.rotary;
      if (Math.abs(b.z - cv.top) < 0.5 && Math.abs(b.x - cv.x) < cv.w / 2 + 6 && b.y > cv.y0 - 6 && b.y < cv.y1 + 6) b.on = 'belt';
      else if (Math.abs(b.z - ro.top) < 0.5 && Math.hypot(b.x - ro.cx, b.y - ro.cy) < ro.r) b.on = 'rotary';
    }
    // tín hiệu ra của chính cảm biến quang (đèn LED trên thân cảm biến) — có thể khác DI_11 khi dây hỏng
    sensorOut() { return this.fault === 'sensor_dead' ? 0 : this.fault === 'sensor_stuck' ? 1 : this.conveyorSensor() ? 1 : 0; }
    conveyorSensor() { const cv = GEO.conveyor; return this.blocks.some(b => b.on === 'belt' && Math.abs(b.y - cv.sensorY) < cv.beam + BLOCK.w / 2 - 8); }
    updateBlocks(dt) {
      for (const r of this.activeRobots) if (r.held) {
        const P = this.worldPose(r.q, r), b = r.held, w = K.add(P.p, K.mv(P.R, b.rel.p));
        b.x = w[0]; b.y = w[1]; b.z = w[2] - BLOCK.h; b.yaw = b.rel.yaw + Math.atan2(P.R[3], P.R[0]);
      }
      // băng tải: vật chạy về phía y giảm, xếp hàng, dừng ở chặn cuối
      const cv = GEO.conveyor;
      if (this.conveyorOn) {
        const onBelt = this.blocks.filter(b => b.on === 'belt').sort((a, b) => a.y - b.y);
        let limit = cv.y0 + BLOCK.w / 2;
        for (const b of onBelt) { b.y = Math.max(limit, b.y - cv.speed * dt); limit = b.y + BLOCK.w + 0.5; }
        this.belt += cv.speed * dt;
        // Bài 8: máy cấp phôi thả vật mới xuống đầu băng tải khi chỗ đó trống
        if (this.scene === 'bai8' && this.b8.fed < this.b8n() && !this.blocks.some(b => b.on !== 'tool' && Math.abs(b.x - cv.x) < 40 && b.y > cv.y1 - 20 - BLOCK.w - 12)) {
          const b = { id: 1000 + this.b8.nextId++, x: cv.x, y: cv.y1 - 20, z: cv.top, yaw: 0, color: this.b8.fed % 5, on: 'belt' };
          this.blocks.push(b); this.b8.fed++;
        }
      }
      // mâm xoay: vật quay theo mâm
      const A = this.axes.A1, da = (A.x - (A._prev ?? A.x)) * K.RAD; A._prev = A.x;
      if (da) for (const b of this.blocks) if (b.on === 'rotary') {
        const ro = GEO.rotary, dx = b.x - ro.cx, dy = b.y - ro.cy, c = Math.cos(da), s = Math.sin(da);
        b.x = ro.cx + dx * c - dy * s; b.y = ro.cy + dx * s + dy * c; b.yaw += da;
      }
      // nam châm trên trục C (DO_5)
      const mz = this.slideMagnet();
      if (this.mem.DO_5 && !this.mag2) {
        const b = this.blocks.find(b => b.on !== 'tool' && Math.hypot(b.x - mz[0], b.y - mz[1]) < 13 && Math.abs(b.z + BLOCK.h - mz[2]) < 4);
        if (b) { this.mag2 = b; b.on = 'mag2'; b.rel = { p: K.sub([b.x, b.y, b.z + BLOCK.h], mz) }; }
      } else if (!this.mem.DO_5 && this.mag2) { this.drop(this.mag2); this.mag2 = null; }
      if (this.mag2) { const b = this.mag2; b.x = mz[0] + b.rel.p[0]; b.y = mz[1] + b.rel.p[1]; b.z = mz[2] - BLOCK.h; }
    }
    slideMagnet() { const S = GEO.slide; return [S.xHome - this.axes.B1.x, S.y, S.zHome + this.axes.C1.x]; }

    // va chạm: TCP hoặc vật đang cầm chạm mặt đỡ
    checkCollision() {
      if (!this.servoOn) return;
      const f = K.fk(this.q, TOOL);
      const pts = [f.tcp, f.flange, f.wrist].map(p => this.toWorld(p));
      for (const p of pts) {
        const s = this.surfaceAt(p[0], p[1], this.held);
        if (p[2] < s - 1.5) { this.alarm(`Phát hiện va chạm tại (${p.map(v => v.toFixed(0)).join(', ')}) — đưa robot lên bằng tay`); this.q = this._lastSafe || this.q; return; }
      }
      if (this.held) { const b = this.held, s = this.surfaceAt(b.x, b.y, b); if (b.z < s - 1.5) { this.alarm('Vật đang gắp va vào vật/mặt bàn'); this.q = this._lastSafe || this.q; return; } }
      this._lastSafe = this.q.slice();
    }

    // ---------------- trục servo của machine controller ----------------
    axisPos(a) { return a.x - a.off - (a.pofs || 0); }   // tọa độ chương trình (POS dời gốc chương trình, không dời điểm zero)
    zeroIn(a) { if (a.name === 'A1') { const d = ((a.x % 360) + 360) % 360; return d < 6 ? 1 : 0; } return a.x >= 0 && a.x < 3 ? 1 : 0; }
    axisAlarm(a, code, msg) {
      if (a.alarm) return; const mv = a.move; a.move = null;
      a.alarm = { code, msg }; this.log(`Trục ${a.name} ALARM ${code}: ${msg}`, 'err');
      if (mv && mv.owner) this.mpe.fail(mv.owner, `${a.name} — ${msg}`);
    }
    axisClear(a) { if (a.alarm) { a.alarm = null; this.log(`Đã xóa alarm trục ${a.name}`, 'ok'); } }
    // va chạm của nam châm trục C (hoặc vật đang hút) với vật / mặt đỡ bên dưới
    slideCollision() {
      const mz = this.slideMagnet(), s = this.surfaceAt(mz[0], mz[1]);
      if (mz[2] < s - 1.5) return `đầu nam châm trục C va vào vật/mặt đỡ (thấp hơn ${(s - mz[2]).toFixed(1)} mm)`;
      const b = this.mag2;
      if (b) { const s2 = this.surfaceAt(b.x, b.y, b); if (b.z < s2 - 1.5) return `vật đang hút trên trục C va vào vật/mặt đỡ (thấp hơn ${(s2 - b.z).toFixed(1)} mm)`; }
      return null;
    }
    updateAxes(dt) {
      const m = this.mem;
      for (const a of Object.values(this.axes)) {
        const k = a.name + '.SERVO';
        if (m[k] !== undefined) { const sv = m[k] ? 1 : 0; if (sv !== a.servo) { a.servo = sv; this.log(`Servo ${a.name} ${sv ? 'ON' : 'OFF'}`); } }
        const ac = m[a.name + '.ACLR'] ? 1 : 0; if (ac && !a._aclr) this.axisClear(a); a._aclr = ac;
        const mv = a.move; if (!mv) continue;
        if (!a.servo) { if (mv.owner) this.axisAlarm(a, 3, AX_ALARM[3]); a.move = null; continue; }
        if (mv.paused) continue;
        const x0 = a.x, P = AXP[a.name];
        if (mv.kind === 'zrn') {
          if (mv.phase === 'escape') { a.x -= P.creep * dt; if (!this.zeroIn(a)) mv.phase = 'search'; }
          else if (mv.phase === 'search') {
            a.x += P.creep * dt; const z = this.zeroIn(a);
            if (z && !mv.prev) { a.x = a.name === 'A1' ? Math.round(a.x / 360) * 360 : 0; mv.phase = 'travel'; mv.target = a.x + P.travel; }
            mv.prev = z;
          }
          if (mv.phase === 'travel') {
            const d = mv.target - a.x, st = P.speed * dt;
            if (Math.abs(d) <= st) { a.x = mv.target; a.off = a.x; a.pofs = 0; a.homed = 1; a.move = null; mv.done = true; this.log(`Trục ${a.name} đã về zero`, 'ok'); }
            else a.x += Math.sign(d) * st;
          }
        } else {
          const d = mv.target - a.x, st = mv.v * dt;
          if (Math.abs(d) <= st) { a.x = mv.target; a.move = null; mv.done = true; }
          else a.x += Math.sign(d) * st;
          if (a.lim && a.homed && !mv.owner) {            // JOG: dừng ở giới hạn mềm
            const lo = a.lim[0] + a.off, hi = a.lim[1] + a.off;
            if (a.x < lo || a.x > hi) { a.x = Math.max(lo, Math.min(hi, a.x)); a.move = null; mv.done = true; this.log(`Trục ${a.name} chạm giới hạn mềm (${a.lim[0]} … +${a.lim[1]} mm)`, 'warn'); }
          }
        }
        if (a.ot) {                                        // công tắc hành trình: chỉ chặn chiều đi vào
          if ((a.x >= a.ot[1] && a.x > x0) || (a.x <= a.ot[0] && a.x < x0)) { a.x = Math.max(a.ot[0], Math.min(a.ot[1], a.x)); this.axisAlarm(a, 2, `${AX_ALARM[2]} ${a.x > 0 ? 'POT' : 'NOT'} — reset alarm rồi JOG theo chiều ngược lại`); }
        }
        if (a.name !== 'A1' && a.x !== x0) { const c = this.slideCollision(); if (c) { a.x = x0; this.axisAlarm(a, 5, c); } }
      }
    }
    axisMove(name, pos, speed, inc = false) {     // JOG từ bảng điều khiển (Test Run của MPE720)
      const a = this.axes[name];
      if (a.alarm) { this.log(`Trục ${name} đang alarm: nhấn "Reset alarm trục" trước`, 'warn'); return null; }
      if (a.move && a.move.owner) { this.log(`Trục ${name} đang được ${MO.name(a.move.owner)} điều khiển`, 'warn'); return null; }
      if (!a.servo) { this.log(`Servo ${name} chưa bật`, 'warn'); return null; }
      const target = (inc ? a.x : a.off) + pos; a.move = { kind: 'pos', target, v: Math.abs(speed), done: false }; return a.move;
    }
    // ---------------- giao diện cho trình thông dịch Motion ----------------
    motionHost() {
      const S = this, A = () => S.axes;
      const check = (ax, owner) => {
        const a = A()[ax];
        if (a.alarm) return `trục ${ax} đang alarm (${a.alarm.msg})`;
        if (!a.servo) { S.axisAlarm(a, 6, AX_ALARM[6]); return `servo trục ${ax} chưa bật`; }
        if (a.move && a.move.owner && a.move.owner !== owner) return `trục ${ax} đang được ${MO.name(a.move.owner)} điều khiển`;
        return null;
      };
      return {
        get: n => (n === 'SB1' ? 1 : +S.mem[n] || 0),
        set: (n, v) => { S.mem[n] = /^(DO_|DB|MB|M\d|[A-Z]\d\.|MPM)/.test(n) ? (v ? 1 : 0) : v; },
        axisPos: ax => S.axisPos(A()[ax]),
        setPos: (ax, v) => { const a = A()[ax]; a.pofs = (a.x - a.off) - v; },   // POS [B1]v: vị trí hiện tại được gọi là v
        move(list, owner) {
          for (const m of list) { const e = check(m.ax, owner); if (e) return { err: e }; }
          for (const m of list) {
            const a = A()[m.ax];
            const z = m.target + (a.pofs || 0);   // đích so với điểm zero
            if (a.lim && a.homed && (z < a.lim[0] - 1e-6 || z > a.lim[1] + 1e-6)) {
              const msg = `đích ${m.target.toFixed(1)}${a.pofs ? ` (so với điểm zero ${z.toFixed(1)})` : ''} mm ngoài giới hạn mềm ${a.lim[0]} … +${a.lim[1]} mm`; S.axisAlarm(a, 1, msg); return { err: `${m.ax}: ${msg}` };
            }
          }
          for (const m of list) { const a = A()[m.ax]; a.move = { kind: 'pos', target: m.target + a.off + (a.pofs || 0), v: Math.max(1e-3, m.v), owner, done: false }; }
          return { owner, axes: list.map(m => m.ax) };
        },
        zrn(axes, owner) {
          for (const ax of axes) { const e = check(ax, owner); if (e) return { err: e }; }
          if (axes.includes('B1') && !A().C1.homed) { const msg = 'B1 về zero khi C1 chưa về zero — trục C có thể quét vào mâm xoay/băng tải. Viết ZRN [C1]0; trước'; S.axisAlarm(A().B1, 4, msg); return { err: msg }; }
          for (const ax of axes) { const a = A()[ax]; a.homed = 0; a.move = { kind: 'zrn', phase: S.zeroIn(a) ? 'escape' : 'search', prev: 0, owner, done: false }; }
          return { owner, axes: axes.slice() };
        },
        isDone(h) {
          for (const ax of h.axes) { const a = A()[ax]; if (a.alarm) { h.err = `${ax} — ${a.alarm.msg}`; return 'alarm'; } if (a.move && a.move.owner === h.owner) return false; }
          return true;
        },
        abort: owner => { for (const a of Object.values(A())) if (a.move && a.move.owner === owner) a.move = null; },
        pause: (owner, on) => { for (const a of Object.values(A())) if (a.move && a.move.owner === owner) a.move.paused = on; },
        log: (m, l) => S.log(m, l),
      };
    }
    // nạp chương trình motion đã soạn xuống MC
    loadMotion(n) {
      const st = this.mpe.state(n);
      if (st === 'run' || st === 'hold') { this.log(`${MO.name(n)} đang chạy: dừng chương trình trước khi nạp lại`, 'warn'); return { errors: [{ line: 0, msg: 'Chương trình đang chạy — dừng trước khi nạp lại' }] }; }
      return this.mpe.load(n, this.mprogs[n] || '');
    }
    motionStep(dt) {
      const m = this.mem, E = this.mpe;
      for (const k of Object.keys(m)) if (/^MSEE\d+$/.test(k) && m[k] && !E.progs[+k.slice(4)] && !this._mseeWarn[k]) { this._mseeWarn[k] = 1; this.log(`Ladder gọi ${MO.name(+k.slice(4))} nhưng chương trình này chưa được nạp`, 'warn'); }
      for (const k of Object.keys(E.progs)) {
        const n = +k, P = MO.name(n);
        const ms = m['MSEE' + n] ? 1 : 0, pv = this.msee[n] || 0; this.msee[n] = ms;
        if (ms && !pv) { if (E.state(n) === 'done') E.progs[n].rt = { state: 'idle' }; E.start(n); }
        else if (!ms && pv) E.stop(n);
        const ar = m[P + '.ARST'] ? 1 : 0; if (ar && !this.arst[n]) { E.resetAlarm(n); Object.values(this.axes).forEach(a => this.axisClear(a)); } this.arst[n] = ar;
        E.pause(n, !!(m[P + '.PAUSE'] || this.mpPause[n]));
      }
      E.tick(dt);
      for (const k of Object.keys(E.progs)) {
        const P = MO.name(+k), st = E.state(+k);
        m[P + '.BUSY'] = st === 'run' || st === 'hold' ? 1 : 0; m[P + '.HOLD'] = st === 'hold' ? 1 : 0; m[P + '.DONE'] = st === 'done' ? 1 : 0; m[P + '.ALM'] = st === 'alarm' ? 1 : 0;
      }
    }
    updateAxisRegs() {
      const m = this.mem;
      for (const a of Object.values(this.axes)) {
        const n = a.name; m[n + '.RUNNING'] = a.servo; m[n + '.BUSY'] = a.move ? 1 : 0; m[n + '.ZRNOK'] = a.homed; m[n + '.ALARM'] = a.alarm ? a.alarm.code : 0; m[n + '.POS'] = Math.round(this.axisPos(a) * 10);
      }
    }

    // ---------------- vòng mô phỏng ----------------
    step(dt) {
      this.time += dt;
      const act = this.activeRobots;
      // xung ngõ ra
      for (const r of act) this.withRobot(r, () => { this.pulses = this.pulses.filter(p => { p.t -= dt; if (p.t <= 0) { this.setOut(p.n, 0); return false; } return true; }); });
      // machine controller
      this._sys = true;
      try {
        this.updateMcInputs();
        if (this.mcRun) this.ladder.scan(dt);
        this.conveyorOn = !!this.mem.DO_0 && this.fault !== 'inverter';
        this.motionStep(dt);
        this.camStep(dt);
        this.updateAxes(dt);
        this.updateAxisRegs();
      } finally { this._sys = false; }
      // robot
      for (const r of act) this.withRobot(r, () => this.robotStep(dt));
      if (this.multi) this.interRobot();
      this.updateBlocks(dt);
    }
    robotStep(dt) {
      const r = this.cur, multi = this.multi, q0 = this.q.slice(), m0 = this.motion, t0 = m0 ? m0.t : 0;
      if (this.mode === 'TEACH' && this.runner.state === 'run' && !this.testHeld) this.runner.state = 'hold';
      if (this.servoOn) {
        this.runner.tick(dt);
        if (this.motion) { const m = this.motion; this.advanceMotion(dt); if (m.done && !m.cancelled && m.onDone) m.onDone(); }
        if (this.jogs.size && !this.motion) for (const j of this.jogs) this.jogStep(+j.slice(0, -1), j.endsWith('+') ? 1 : -1, dt);
        this.checkCollision();
      }
      if (!multi) return;
      // vùng giao thoa: khóa cứng (cấm vào khi robot kia đang ở trong hộp) — robot đứng chờ ở biên hộp
      const o = this.other(r), inZ = this.inZoneQ(this.q);
      const blocked = this.zone.lock && inZ && !r.inZone && o && o.inZone && (this.jogs.size || (m0 && !m0.done));
      if (blocked) { this.q = q0; if (m0) m0.t = t0; if (!r.zoneWait) this.log('Chờ ở biên vùng giao thoa: robot kia đang ở trong hộp', 'warn'); }
      r.zoneWait = !!blocked;
      r.inZone = this.inZoneQ(this.q);
      this.setOut(16, r.inZone);
    }
    inZoneQ(q, r = this.cur) { const p = this.worldPose(q, r).p, Z = this.zone; return p.every((v, i) => v >= Z.min[i] && v <= Z.max[i]); }
    // các khâu của robot dạng hình trụ bo tròn (capsule) trong tọa độ thế giới
    capsules(r) {
      const f = K.fk(r.q, TOOL), W = p => this.toWorld(p, r);
      const c = [[W([0, 0, 0]), W([0, 0, K.D1]), LINK_R[0]], [W(f.shoulder), W(f.elbow), LINK_R[1]], [W(f.elbow), W(f.wrist), LINK_R[2]], [W(f.wrist), W(f.flange), LINK_R[3]], [W(f.flange), W(f.tcp), LINK_R[4]]];
      if (r.held) { const P = this.worldPose(r.q, r); c.push([P.p, K.add(P.p, K.mv(P.R, [0, 0, BLOCK.h])), 16]); }
      return c;
    }
    // khoảng hở nhỏ nhất giữa hai robot (mm, âm = đã chạm)
    clearance() {
      const [a, b] = this.robots, A = this.capsules(a), Bc = this.capsules(b); let m = Infinity;
      for (const x of A) for (const y of Bc) { if (x === A[0] && y === Bc[0]) continue; m = Math.min(m, segDist(x[0], x[1], y[0], y[1]) - x[2] - y[2]); }
      return m;
    }
    interRobot() {
      const Z = this.zstat, [a, b] = this.robots;
      const both = a.inZone && b.inZone;
      if (both && !Z.bothNow) { Z.both++; this._sys = true; this.log('Cả hai robot cùng ở trong vùng giao thoa!', 'warn'); this._sys = false; }
      Z.bothNow = both;
      const c = this.clearance(); Z.clear = c; Z.minD = Math.min(Z.minD, c);
      if (c < 0 && (!Z.coll || c < Z.collPen - 0.5)) {
        if (!Z.coll) Z.collisions++;
        Z.coll = true; Z.collPen = c;
        for (const r of [a, b]) this.withRobot(r, () => this.alarm(`Va chạm giữa hai robot (lấn ${(-c).toFixed(1)} mm) — reset alarm rồi JOG tách hai robot ra`));
      } else if (c >= 0) Z.coll = false;
      if (Z.coll && c > Z.collPen) Z.collPen = c;
    }

    // ---------------- Bài 5: camera ----------------
    // chụp một ảnh (dựng ảnh từ trạng thái hiện tại) và xử lý ảnh với cấu hình hiện tại
    camSnap() {
      const rt = this.camRt, r1 = this.robots[0], caps = this.capsules(r1).slice(0, 5);
      const occ = caps.map(([p, q, rad], i) => [p, q, rad, i === 4 ? [0.3, 0.3, 0.32] : [0.14, 0.32, 0.66]]);
      const img = VI.render({ blocks: this.blocks, palette: GEO.palette, occluders: occ, frame: ++rt.frame });
      return (rt.last = this.camProcess({ img, t: this.time }));
    }
    // xử lý (lại) một ảnh đã chụp với ngưỡng + hiệu chuẩn hiện tại — không chụp ảnh mới
    camProcess(L) {
      const det = VI.detect(L.img, { thr: this.cam.thr, minArea: this.cam.minArea }), cal = this.cam.cal;
      for (const b of det.good) if (cal) { const [x, y] = VI.toRobot(cal, b.u, b.v); b.x = x; b.y = y; b.rz = VI.angleToRobot(cal, b.ang); }
      return { ...L, det, cal: !!cal };
    }
    camReprocess() { const rt = this.camRt; if (rt.last) rt.last = this.camProcess(rt.last); return rt.last; }
    // kích chụp (từ robot OUT#14 hoặc nút trên giao diện): ảnh chụp ngay, kết quả có sau thời gian xử lý
    camTrigger(src = 'ui') {
      const rt = this.camRt;
      if (this.scene !== 'bai5') { this.log('Camera chỉ lắp ở cảnh Bài 5', 'warn'); return false; }
      if (rt.busy > 0) { this.log('Camera đang xử lý ảnh trước — kích chụp bị bỏ qua', 'warn'); return false; }
      rt.done = 0; rt.busy = B5.delay; rt.src = src; rt.pending = this.camSnap(); rt.count++;
      return true;
    }
    camStep(dt) {
      const rt = this.camRt; if (!(rt.busy > 0)) return;
      rt.busy -= dt; if (rt.busy > 0) return;
      rt.busy = 0; const L = rt.pending; rt.pending = null; if (!L) return;
      const good = L.det.good, r1 = this.robots[0];
      this.withRobot(r1, () => {
        const V = this.vars, sy = this._sys; this._sys = true;
        if (!this.cam.cal) { V.B050 = 0; this.log('Camera: chưa hiệu chuẩn ảnh → robot nên không gửi được tọa độ (B050 = 0). Vào tab Camera để hiệu chuẩn.', 'warn'); }
        else {
          V.B050 = good.length;
          if (good.length) { const b = good[0]; V.B051 = b.color; this.P[50] = { xyz: [b.x, b.y, this.cam.zPick, 180, 0, b.rz], q: null }; }
          this.log(good.length ? `Camera: ${good.length} vật · vật 1 (${good[0].colorName}) X ${good[0].x.toFixed(1)} Y ${good[0].y.toFixed(1)} Rz ${good[0].rz.toFixed(1)}° → P050, B050 = ${good.length}` : 'Camera: không tìm thấy vật nào (B050 = 0)', good.length ? 'ok' : 'info');
        }
        this._sys = sy;
      });
      rt.done = 1;
    }
    // đánh giá kết quả Bài 5: các vật trong khay, đặt thẳng hàng
    // Bài 8: ô pallet đã có vật (đúng vị trí ±4 mm, nằm trên mặt palette, không chồng), thời gian chu kỳ
    // Bài 8: tổng số ô (6 × số tầng) và tầng của một vật theo độ cao đáy vật (−1 = không nằm đúng tầng nào)
    b6Cycle() { const P = this.b6places || []; return P.length >= 2 ? (P[P.length - 1] - P[0]) / (P.length - 1) : null; }
    b8n() { return B8.cells.length * (this.b8layers || 1); }
    // pallet có thể bị đặt lệch [dx, dy] và xoay [deg] quanh tâm tấm (bài tập dạy lại ô 1 / dạy khung người dùng)
    b8cells() { const [dx, dy, deg = 0] = this.b8shift || [0, 0], pl = B8.plate, cx = (pl.x0 + pl.x1) / 2, cy = (pl.y0 + pl.y1) / 2, a = deg * K.RAD, c = Math.cos(a), s = Math.sin(a);
      return B8.cells.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy]); }
    b8plate() { const [dx, dy] = this.b8shift || [0, 0], p = B8.plate; return { x0: p.x0 + dx, x1: p.x1 + dx, y0: p.y0 + dy, y1: p.y1 + dy }; }
    b8Layer(z) { const L = Math.round((z - GEO.palette.top) / BLOCK.h); return L >= 0 && L < (this.b8layers || 1) && Math.abs(z - GEO.palette.top - L * BLOCK.h) < 1 ? L : -1; }
    b8Result() {
      const C = this.b8cells(), PL = this.b8plate(), nc = C.length, cells = new Array(this.b8n()).fill(null), stray = [];
      for (const b of this.blocks) {
        if (b.on === 'tool' || b.on === 'belt') continue;
        const k = C.findIndex(c => Math.hypot(b.x - c[0], b.y - c[1]) < 12), L = this.b8Layer(b.z), s = k + L * nc;
        if (k >= 0 && L >= 0 && !cells[s]) cells[s] = { b, err: Math.hypot(b.x - C[k][0], b.y - C[k][1]) };
        else if (b.x > PL.x0 - 20 && b.x < PL.x1 + 20 && b.y > PL.y0 - 20 && b.y < PL.y1 + 20) stray.push(b);
      }
      const ok = cells.filter(c => c && c.err < 4), P = this.b8 ? this.b8.places : [];
      const cycle = P.length >= 2 ? (P[P.length - 1] - P[0]) / (P.length - 1) : null;
      return { filled: cells.filter(Boolean).length, ok: ok.length, maxErr: Math.max(0, ...cells.filter(Boolean).map(c => c.err)), stray: stray.length, total: this.b8n(), layers: this.b8layers || 1, fed: this.b8 ? this.b8.fed : 0, cycle, places: P.length, target: B8.target };
    }
    b5Result() {
      const T = B5.tray, slots = T.map(() => null), loose = [];
      for (const b of this.blocks) {
        if (b.on === 'tool') { loose.push(b); continue; }
        const k = T.findIndex(s => Math.hypot(b.x - s[0], b.y - s[1]) < 6);
        if (k >= 0 && b.z < 1 && !slots[k]) slots[k] = { b, err: Math.hypot(b.x - T[k][0], b.y - T[k][1]), yaw: VI.norm90(b.yaw / K.RAD) };
        else loose.push(b);
      }
      const inTray = slots.filter(Boolean);
      return { inTray: inTray.length, aligned: inTray.filter(s => Math.abs(s.yaw) < 3).length, maxYaw: Math.max(0, ...inTray.map(s => Math.abs(s.yaw))), maxErr: Math.max(0, ...inTray.map(s => s.err)), left: loose.length, total: this.blocks.length };
    }

    // ---------------- Ethernet: High-Speed Ethernet Server của robot ----------------
    // Gửi một datagram UDP trên mạng mô phỏng; trả về khung trả lời (Uint8Array) hoặc null nếu không ai trả lời.
    udpSend(src, dst, port, bytes) {
      const N = this.net, b = Uint8Array.from(bytes || []);
      const cmd = b.length >= 26 ? b[24] | (b[25] << 8) : 0;
      const push = (from, to, pt, data, note, ok) => { N.packets.push({ n: ++N.seq, t: this.time, from, to, port: pt, bytes: data, desc: YE.describe(data), note, ok, cmd }); if (N.packets.length > 200) N.packets.shift(); };
      N.lastT = this.time;
      const rb = dst === N.robotIp ? this.robots[0] : this.multi && dst === N.robot2Ip ? this.robots[1] : null;
      if (!rb) { push(src, dst, port, b, `Không có thiết bị nào mang IP ${dst} (robot 1: ${N.robotIp}${this.multi ? ', robot 2: ' + N.robot2Ip : ''})`, false); return null; }
      if (port !== YE.PORT) { push(src, dst, port, b, port === YE.FILE_PORT ? 'Cổng 10041 (truyền file) chưa được mô phỏng — lệnh điều khiển dùng cổng 10040' : `Robot không mở cổng ${port} — High-Speed Ethernet Server dùng cổng 10040`, false); return null; }
      const r = this.withRobot(rb, () => { const sy = this._sys; this._sys = false; try { return YE.handle(b, this.ethHost(src)); } finally { this._sys = sy; } });
      push(src, dst, port, b, r.reply ? null : r.note, !!r.reply);
      if (!r.reply) { this.log(`Ethernet: robot bỏ qua khung từ ${src} — ${r.note}`, 'warn'); return null; }
      push(dst, src, port, r.reply, r.ok ? null : r.note, r.ok);
      if (r.ok) { const st = N.stats[src] || (N.stats[src] = {}); st[r.req.cmd] = (st[r.req.cmd] || 0) + 1; }
      else this.log(`Ethernet ${src} → ${YE.CMD_NAME[r.req.cmd] || YE.hex16(r.req.cmd)}: robot từ chối — ${r.note}`, 'warn');
      (N.inbox[src] || (N.inbox[src] = [])).push(r.reply);
      if (N.inbox[src].length > 16) N.inbox[src].shift();
      return r.reply;
    }
    // adapter cho Yerc.handle: trả 0 khi thành công, hoặc mã added status khi bị từ chối
    ethHost(src) {
      const S = this, remote = () => S.mode === 'REMOTE', who = src === NET.mc ? 'MP3300' : src === NET.pc ? 'máy tính' : src;
      const busy = () => S.runner.state === 'run' || (S.motion && !S.motion.done);
      const ready = () => !remote() ? 0x2080 : S.holdCmd ? 0x2050 : (S.alarms.length || S.estop) ? 0x2060 : !S.servoOn ? 0x2070 : busy() ? 0x2010 : 0;
      return {
        status() {
          const run = S.runner.state === 'run' || !!(S.motion && !S.motion.done && S.motion.ext);
          const d1 = (run ? 8 : 0) | (S.runner.state === 'run' ? 4 : 0) | (S.mode === 'TEACH' ? 32 : 0) | (S.mode !== 'TEACH' ? 64 : 0) | (S.mode === 'REMOTE' ? 128 : 0);
          const d2 = (S.runner.state === 'hold' && !S.holdCmd ? 2 : 0) | (S.holdCmd ? 8 : 0) | (S.alarms.length || S.estop ? 16 : 0) | (S.runner.state === 'error' ? 32 : 0) | (S.servoOn ? 64 : 0);
          return { d1, d2 };
        },
        servo(on) {
          if (!remote()) return 0x2080;
          if (!on) { if (S.runner.state === 'run') S.runner.state = 'hold'; if (S.servo !== 'off') { S.servoOff(); S.log(`Ethernet (${who}): Servo OFF`); } return 0; }
          if (S.estop) return 0x3450; if (S.alarms.length) return 0x2060;
          if (S.servo !== 'on') { S.servo = 'on'; S.log(`Ethernet (${who}): Servo ON`, 'ok'); } return 0;
        },
        hold(on) {
          if (!remote()) return 0x2080;
          if (on && !S.holdCmd) { S.holdCmd = true; if (S.runner.state === 'run') S.runner.state = 'hold'; S.log(`Ethernet (${who}): HOLD ON — gửi HOLD OFF rồi lệnh chạy job để tiếp tục`, 'warn'); }
          else if (!on && S.holdCmd) { S.holdCmd = false; S.log(`Ethernet (${who}): HOLD OFF`); }
          return 0;
        },
        hlock: () => 0,
        startJob() {
          if (!remote()) return 0x2080; if (S.holdCmd) return 0x2050; if (S.alarms.length || S.estop) return 0x2060; if (!S.servoOn) return 0x2070;
          if (S.runner.state === 'run') return 0;
          if (S.motion && !S.motion.done) return 0x2010;
          return S.runFrom(`remote:${who}`) ? 0 : 0x3040;
        },
        selectJob(name, line) {
          if (!remote()) return 0x2080; if (busy()) return 0x2010; if (!S.jobs[name]) return 0x3040;
          S.runner.stop(); S.job = name; S.cursor = Math.max(0, Math.min(S.jobLines().length - 1, line | 0)); S.log(`Ethernet (${who}): chọn job ${name}`); return 0;
        },
        resetAlarm() { if (!remote()) return 0x2080; if (S.estop) return 0x3450; S.resetAlarm(); return 0; },
        posXYZ: () => S.tcpXYZ(),
        posPulse: () => K.toPulse(S.q),
        // số I/O theo byte: 1..4 = IN#1–32, 1001..1004 = OUT#1–32
        getIO(no) {
          const byte = f => { let v = 0; for (let b = 0; b < 8; b++) v |= (f(b) ? 1 : 0) << b; return v; };
          if (no >= 1 && no <= 4) return byte(b => S.robotIn((no - 1) * 8 + b + 1));
          if (no >= 1001 && no <= 1004) return byte(b => S.out[(no - 1001) * 8 + b + 1]);
          return null;
        },
        // robot thật chỉ cho ghi Network input (2701…); mô phỏng cho ghi OUT#1–32 để làm nút "Tool On"
        setIO(no, v) {
          if (no < 1001 || no > 1004) return 0x4050;
          for (let b = 0; b < 8; b++) S.setOut((no - 1001) * 8 + b + 1, v >> b & 1);
          return 0;
        },
        getB: n => S.vars['B' + pad3(n)] || 0,
        setB: (n, v) => { S.vars['B' + pad3(n)] = v & 255; },
        getVar: (k, n) => +(S.vars[k + pad3(n)] || 0),
        setVar: (k, n, v) => { S.vars[k + pad3(n)] = k === 'R' ? v : Math.trunc(v); },
        getP: n => (S.P[n] && S.P[n].xyz ? S.P[n].xyz.slice() : null),
        setP: (n, xyz) => { if (!xyz.every(Number.isFinite)) return 0x1012; S.P[n] = { xyz, q: null }; return 0; },   // q = null: giải IK khi MOV tới
        move(spec) {
          const e = ready(); if (e) return e;
          let P;
          if (spec.pulse) {
            const q = K.fromPulse(spec.pulse);
            if (!K.inLimits(q)) return 0x4040;
            P = { q, xyz: S.tcpXYZ(q) };
          } else {
            const cur = S.tcpPose(), d = spec.xyz, E = spec.coord === 18 ? S.user1.R : [1, 0, 0, 0, 1, 0, 0, 0, 1];
            let p, R;
            if (spec.inc) {
              const dR = K.eulerToR(d[3], d[4], d[5]);
              if (spec.coord === 19) { p = K.add(cur.p, K.mv(cur.R, d.slice(0, 3))); R = K.mul(cur.R, dR); }
              else { p = K.add(cur.p, K.mv(E, d.slice(0, 3))); R = K.mul(K.mul(K.mul(E, dR), K.tr(E)), cur.R); }
            } else {
              if (spec.coord === 19) return 0x1012;
              const T = K.xyzToPose(d);
              if (spec.coord === 18) { p = K.add(S.user1.p, K.mv(S.user1.R, T.p)); R = K.mul(S.user1.R, T.R); } else { p = T.p; R = T.R; }
            }
            const xyz = K.poseToXYZ({ p, R });
            const tg = S.targetOf({ xyz, q: null });
            if (tg.err) return 0x4040;
            P = { xyz, q: tg.q };
          }
          // quy đổi tốc độ: % khớp 0.01 % · V 0.1 mm/s · VR 0.1 °/s (100 % khớp ≈ 1000 mm/s ≈ 300 °/s)
          const sp = spec.speed, c = spec.speedCls, mv = { P };
          if (spec.interp === 'J') { mv.type = 'J'; mv.vj = c === 0 ? sp / 100 : c === 1 ? sp / 100 : sp / 30; }
          else { mv.type = 'L'; mv.v = c === 0 ? sp / 10 : c === 1 ? sp / 10 : 250; if (c === 2) mv.vr = sp / 10; }
          const m = S.startMove(mv);
          if (m.error) return 0x4040;
          m.manual = true; m.ext = true;
          S.log(`Ethernet (${who}): ${spec.interp === 'J' ? 'di chuyển khớp' : 'di chuyển thẳng'}${spec.inc ? ' tăng dần' : ''} tới ${P.xyz.slice(0, 3).map(v => v.toFixed(1)).join(', ')} mm`);
          return 0;
        },
      };
    }
    // MP3300 thực thi MSG-SNDE (gửi không giao thức qua 218IFD): ghép các word MW thành byte và gửi tới kết nối Cir-No
    mcSend(o) {
      if (o.dev !== 16) return { err: `Dev-Type = ${o.dev}: cổng Ethernet 218IFD có Dev-Type 16` };
      if (o.pro !== 2) return { err: `Pro-Type = ${o.pro}: khung YERC là dữ liệu nhị phân tự dựng → Pro-Type 2 (không giao thức)` };
      const c = this.net.conn[o.cir];
      if (!c) return { err: `Chưa thiết lập kết nối Cir-No ${o.cir} (tab Ethernet → bảng kết nối 218IFD)` };
      const m = /^(MW)(\d+)$/.exec(o.addr);
      if (!m) return { err: `Vùng dữ liệu phải là thanh ghi MW (ví dụ MW100), nhận được ${o.addr}` };
      if (!(o.size >= 1 && o.size <= 1024)) return { err: 'DATA_SIZE phải từ 1 đến 1024 word' };
      const words = []; for (let i = 0; i < o.size; i++) words.push((+this.mem['MW' + (+m[2] + i)] || 0) & 0xFFFF);
      const reply = this.udpSend(NET.mc, c.ip, c.port, YE.fromWords(words));
      if (!reply) return { sent: true, noReply: true };
      const r = YE.parseResponse(reply);
      return { sent: true, status: r.status, added: r.added, ok: r.ok, text: r.text };
    }

    // ---------------- lưu / nạp ----------------
    snapshot() {
      const regs = {}; for (const [k, v] of Object.entries(this.mem)) if (/^(GL|ML|DL|MW|DW|MF)\d+$/.test(k)) regs[k] = v;
      const [r1, r2] = this.robots;
      return { jobs: r1.jobs, job: r1.job, P: r1.P, vars: r1.vars, ladder: this.ladderText, motion: this.mprogs, regs,
        net: { robotIp: this.net.robotIp, robot2Ip: this.net.robot2Ip, conn: this.net.conn }, pcCode: this.pcCode,
        r2: { jobs: r2.jobs, job: r2.job, P: r2.P, vars: r2.vars }, zone: { min: this.zone.min, max: this.zone.max, lock: this.zone.lock },
        cam: { thr: this.cam.thr, minArea: this.cam.minArea, zPick: this.cam.zPick, pairs: this.cam.pairs }, b5seed: this.b5seed, b8layers: this.b8layers, b8shift: this.b8shift, user1: this.user1 };
    }
    restore(s) {
      if (!s) return;
      const [r1, r2] = this.robots, put = (r, d) => { if (!d) return; if (d.jobs) r.jobs = d.jobs; if (d.job && r.jobs[d.job]) r.job = d.job; if (d.P) r.P = d.P; if (d.vars) Object.assign(r.vars, d.vars); };
      put(r1, s); put(r2, s.r2);
      if (s.zone && Array.isArray(s.zone.min) && Array.isArray(s.zone.max)) this.zone = { min: s.zone.min.slice(0, 3).map(Number), max: s.zone.max.slice(0, 3).map(Number), lock: !!s.zone.lock };
      if (typeof s.ladder === 'string') { this.ladderText = s.ladder; this.ladder.load(s.ladder); }
      if (s.motion) { this.mprogs = { ...s.motion }; for (const [n, t] of Object.entries(this.mprogs)) this.mpe.load(+n, t); }
      if (s.regs) Object.assign(this.mem, s.regs);
      if (s.net) { if (/^\d+\.\d+\.\d+\.\d+$/.test(s.net.robotIp || '')) this.net.robotIp = s.net.robotIp; if (/^\d+\.\d+\.\d+\.\d+$/.test(s.net.robot2Ip || '')) this.net.robot2Ip = s.net.robot2Ip; if (s.net.conn && typeof s.net.conn === 'object') this.net.conn = s.net.conn; }
      if (typeof s.pcCode === 'string') this.pcCode = s.pcCode;
      if (s.cam && typeof s.cam === 'object') {
        const c = this.cam, n = (v, d) => (isFinite(+v) ? +v : d);
        c.thr = n(s.cam.thr, c.thr); c.minArea = n(s.cam.minArea, c.minArea); c.zPick = n(s.cam.zPick, c.zPick);
        if (Array.isArray(s.cam.pairs)) { c.pairs = s.cam.pairs.filter(p => p && [p.u, p.v, p.x, p.y].every(v => isFinite(+v))).map(p => ({ u: +p.u, v: +p.v, x: +p.x, y: +p.y })); const cal = VI.calibrate(c.pairs); c.cal = cal.err ? null : cal; }
      }
      if (isFinite(+s.b5seed) && +s.b5seed > 0) this.b5seed = +s.b5seed | 0;
      if (+s.b8layers === 1 || +s.b8layers === 2) this.b8layers = +s.b8layers;
      if (s.user1 && Array.isArray(s.user1.p) && Array.isArray(s.user1.R) && s.user1.p.length === 3 && s.user1.R.length === 9 && [...s.user1.p, ...s.user1.R].every(v => isFinite(+v))
        && Math.abs(K.det3(s.user1.R.map(Number)) - 1) < 1e-3) {
        const t = s.user1.teach && typeof s.user1.teach === 'object' ? Object.fromEntries(['org', 'xx', 'xy'].filter(k => Array.isArray(s.user1.teach[k]) && s.user1.teach[k].length === 3 && s.user1.teach[k].every(v => isFinite(+v))).map(k => [k, s.user1.teach[k].map(Number)])) : null;
        this.user1 = { p: s.user1.p.map(Number), R: s.user1.R.map(Number), teach: t };
      }
      if (Array.isArray(s.b8shift) && (s.b8shift.length === 2 || s.b8shift.length === 3) && s.b8shift.every(v => isFinite(+v) && Math.abs(+v) <= 30)) this.b8shift = s.b8shift.map(Number);
    }
  }
  for (const f of RFIELDS) Object.defineProperty(Sim.prototype, f, { get() { return this.cur[f]; }, set(v) { this.cur[f] = v; }, configurable: true });
  // khung người dùng từ 3 điểm như YRC: ORG = gốc, XX = một điểm trên trục +X, XY = một điểm phía +Y của mặt XY
  function frameFrom3(org, xx, xy) {
    const ex = K.sub(xx, org), nx = Math.hypot(...ex); if (nx < 10) return { err: 'XX phải cách ORG ít nhất 10 mm' };
    const X = K.scl(ex, 1 / nx), ey = K.sub(xy, org), zc = K.cross(X, ey), nz = Math.hypot(...zc);
    if (Math.hypot(...ey) < 10 || nz < 5) return { err: 'XY quá gần ORG hoặc thẳng hàng với trục X — chọn điểm lệch hẳn sang phía +Y' };
    const Z = K.scl(zc, 1 / nz), Y = K.cross(Z, X);
    return { p: org.slice(0, 3), R: [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]] };
  }
  return { frameFrom3, Sim, GEO, TOOL, BLOCK, COORDS, SPEEDS, USER1, pad3, AXP, AX_ALARM, NET, B6, B5, B8, segDist };
})();
if (typeof module !== 'undefined') module.exports = Lab;
