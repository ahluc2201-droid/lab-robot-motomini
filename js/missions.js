// missions.js — Chế độ "nhiệm vụ": mỗi bài thí nghiệm có một chuỗi bước kiểm tra tự động trên trạng thái mô phỏng,
// có gợi ý, đồng hồ, chấm điểm; và phần dựng báo cáo / tệp dự án. Logic thuần, không dùng DOM.
const Missions = (() => {
  const LabR = typeof Lab !== 'undefined' ? Lab : require('./lab.js');
  const nP = r => Object.keys(r.P).filter(k => +k > 0 && !(+k >= 38 && +k <= 52) && r.P[k] && r.P[k].q).length;   // điểm đã dạy (trừ điểm camera / độ lệch)
  const st = (S, ip) => S.net.stats[ip] || {};
  const MC = LabR.NET.mc, PC = LabR.NET.pc;
  const near = (b, xy, d) => Math.hypot(b.x - xy[0], b.y - xy[1]) < d;
  // Bài 7: chỉ tính phiên chẩn đoán bắt đầu sau khi bấm "Bắt đầu" nhiệm vụ
  const ses = (S, T) => (S.faultSes && T && S.faultSes.t0 >= T.t0 ? S.faultSes : null);
  const b8 = S => (S.scene === 'bai8' ? S.b8Result() : { ok: 0, stray: 0, total: 6, cycle: null, target: 3 });
  const LIST = [
    { id: 'm1', lab: 'Bài 1', scene: 'bai1', par: 600, title: 'Gắp A1 xếp sang ô B, rồi tự động hóa bằng job',
      steps: [
        { t: 'Ở chế độ TEACH, bật servo (SERVO ON READY + giữ Enable)', hint: 'Tab Bộ lập trình: gạt Mode Switch về TEACH, nhấn SERVO ON READY rồi giữ phím Space (Enable Switch).', ok: S => S.mode === 'TEACH' && S.servoOn },
        { t: 'Chuyển sang hệ tọa độ CARTESIAN để JOG theo X, Y, Z', hint: 'Nhấn COORD (phím C) cho tới khi HUD hiện CARTESIAN.', ok: S => S.coord === 1 },
        { t: 'Hút được vật bằng nam châm (OUT#1)', hint: 'Hạ TCP chạm mặt trên vật A1 (Z ≈ 28 mm), giữ INTERLOCK rồi bật OUT#1 trong màn IN/OUT.', ok: S => S.blocks.some(b => b.on === 'tool') },
        { t: 'Đặt một vật vào ô B', hint: 'Mang vật tới phía trên ô B, hạ sát mặt palette rồi tắt OUT#1 — đừng thả rơi từ trên cao.', ok: S => S.blocks.some(b => b.on !== 'tool' && near(b, LabR.GEO.palette.cells.B, 8)) },
        { t: 'Dạy ít nhất 4 điểm P (ngoài P000)', hint: 'VARIABLE → POSITION, chọn số điểm, đưa robot tới vị trí rồi MODIFY + ENTER.', ok: S => nP(S.robots[0]) >= 4 },
        { t: 'Chạy job ở chế độ PLAY', hint: 'Viết job ở tab Job INFORM, gạt PLAY, SERVO ON READY, START.', ok: S => S.mode === 'PLAY' && S.runner.state === 'run' },
        { t: 'Ô B có đủ 3 vật xếp chồng', hint: 'Job cần 3 điểm thả ở độ cao khác nhau (vật cao 20 mm).', ok: S => S.blocks.filter(b => b.on !== 'tool' && near(b, LabR.GEO.palette.cells.B, 8)).length === 3 },
      ] },
    { id: 'm2', lab: 'Bài 2', scene: 'bai2', par: 600, title: 'Băng tải → robot → mâm xoay bằng ladder + job',
      steps: [
        { t: 'Nạp chương trình ladder xuống MP3300', hint: 'Tab Ladder → "Biên dịch & nạp xuống MC".', ok: S => S.ladder.prog.rungs.length > 0 },
        { t: 'Băng tải chạy (DO_0)', hint: 'Rung START/STOP tự giữ: [DI_0 | M0] /DI_1 -> (M0), rồi M0 /DI_11 -> (DO_0). Nhấn START trên Control Panel.', ok: S => S.conveyorOn },
        { t: 'Cảm biến DI_11 phát hiện vật, băng tải tự dừng', hint: 'Điều kiện /DI_11 trong rung băng tải làm băng tải dừng khi có vật.', ok: S => !!S.mem.DI_11 && !S.conveyorOn },
        { t: 'Robot nhận tín hiệu có vật (IN#1 ← DO_1)', hint: 'M0 DI_11 -> (DO_1).', ok: S => S.withRobot(S.robots[0], () => S.robotIn(1)) === 1 },
        { t: 'Robot đặt vật lên mâm xoay', hint: 'Job: WAIT IN#(1)=ON, gắp ở P001/P002, thả ở P004/P005 trên ô mâm xoay.', ok: S => S.blocks.some(b => b.on === 'rotary') },
        { t: 'Ladder chốt DO_2 khi robot báo đã thả (OUT#3 → DI_12)', hint: 'PULSE OT#(3) T=0.100 trong job, ladder: P:DI_12 -> (S DO_2).', ok: S => !!S.mem.DO_2 },
      ] },
    { id: 'm2e', lab: 'Bài 2 · YC 2', scene: 'bai2', par: 600, title: 'MP3300 điều khiển robot qua Ethernet (MSG-SNDE)',
      steps: [
        { t: 'Robot ở chế độ REMOTE', hint: 'Gạt Mode Switch của bộ lập trình sang REMOTE.', ok: S => S.robots[0].mode === 'REMOTE' },
        { t: 'Ladder có lệnh MSG-SNDE', hint: 'Ví dụ: DI_3 -> (MSG-SNDE 16 2 1 1 MW100 18). Dùng "Soạn khung cho MSG-SNDE" ở tab Ethernet.', ok: S => S.ladder.prog.rungs.some(r => r.outs.some(o => o.k === 'msgsnde')) },
        { t: 'MP3300 bật servo robot (0x83 OK)', hint: 'Khung servo: command 0x83, instance 2, attribute 1, service 0x10, dữ liệu 1. Nhấn ROBOT ON.', ok: S => (st(S, MC)[0x83] || 0) >= 1 },
        { t: 'Bật / tắt servo ít nhất 2 lần', hint: 'Lần nhấn thứ hai đổi dữ liệu MW116 thành 2 (OFF).', ok: S => (st(S, MC)[0x83] || 0) >= 2 },
        { t: 'MP3300 cho robot chạy job (0x86 OK)', hint: 'Khung 0x86 instance 1 dữ liệu 1; servo phải đang ON.', ok: S => (st(S, MC)[0x86] || 0) >= 1 },
      ] },
    { id: 'm3', lab: 'Bài 3', scene: 'bai3', par: 900, title: 'Về zero và chạy MPM002: trục C đưa vật về băng tải',
      steps: [
        { t: 'Bật servo cả 3 trục A1, B1, C1', hint: 'Ladder: P:DI_2 đảo M2, M2 -> (A1.SERVO) (B1.SERVO) (C1.SERVO); hoặc nút Servo ở Control Panel.', ok: S => ['A1', 'B1', 'C1'].every(n => S.axes[n].servo) },
        { t: 'Về zero C1 trước rồi B1, A1', hint: 'MPM001: ZRN [C1]0; ZRN [B1]0 [A1]0; — gọi bằng DI_24 -> (MSEE 1).', ok: S => ['A1', 'B1', 'C1'].every(n => S.axes[n].homed) },
        { t: 'Chạy chương trình motion MPM002', hint: 'DI_25 -> (MSEE 2); bật I1 trên I/O Box.', ok: S => ['run', 'hold'].includes(S.mpe.state(2)) },
        { t: 'Trục C đưa vật từ mâm xoay về băng tải', hint: 'Robot đặt vật lên mâm (job Bài 2, PLAY + START), mâm xoay 90°, trục C hạ, hút DO_5, đưa sang GL202.', ok: S => S.stats.toBelt >= 1 },
        { t: 'Hệ luân chuyển kín: ít nhất 2 vật đã quay về băng tải', hint: 'Để băng tải chạy (START) và robot tiếp tục vòng lặp.', ok: S => S.stats.toBelt >= 2 },
      ] },
    { id: 'm4', lab: 'Bài 4', scene: 'bai1', par: 600, title: 'Điều khiển robot từ máy tính qua High-Speed Ethernet',
      steps: [
        { t: 'Robot ở REMOTE, máy tính đọc trạng thái (0x72)', hint: 'Tab Ethernet → Ứng dụng máy tính → Connect.', ok: S => S.robots[0].mode === 'REMOTE' && (st(S, PC)[0x72] || 0) >= 1 },
        { t: 'Bật servo từ máy tính (0x83)', hint: 'Basic control → Servo On.', ok: S => (st(S, PC)[0x83] || 0) >= 1 },
        { t: 'Đọc vị trí robot (0x75)', hint: 'Current Position → Get Position; Get Joint dùng instance 1 (xung).', ok: S => (st(S, PC)[0x75] || 0) >= 1 },
        { t: 'Ra ít nhất 2 lệnh di chuyển (0x8A / 0x8B)', hint: 'Set Position → Link Abs tới X 200 Y 0 Z 150 Roll 180, rồi Line Inc.', ok: S => (st(S, PC)[0x8A] || 0) + (st(S, PC)[0x8B] || 0) >= 2 },
        { t: 'Tự tính FK, lệch < 0.1 mm so với Get Position', hint: 'Get Joint rồi Calculate Forward Kinematic.', ok: (S, c) => c.fkErr != null && c.fkErr < 0.1 },
      ] },
    { id: 'm5', lab: 'Bài 5', scene: 'bai5', par: 900, title: 'Camera tìm vật, robot gắp bù góc xếp thẳng hàng vào khay',
      steps: [
        { t: 'Chụp ảnh và tách được 4 vật', hint: 'Tab Camera → Chụp ảnh. Robot phải nằm ngoài khung hình; ngưỡng độ bão hòa khoảng 60–150.', ok: S => !!(S.camRt.last && S.camRt.last.det.good.length >= 4) },
        { t: 'Hiệu chuẩn từ ≥ 3 cặp điểm, sai số RMS < 1 mm', hint: 'Chọn vật trong ảnh, JOG TCP chạm tâm mặt vật (Z ≈ 28), "Ghép vật đang chọn ↔ TCP". Lặp với các vật ở góc khác nhau.', ok: S => !!(S.cam.cal && S.cam.cal.n >= 3 && S.cam.cal.rms < 1) },
        { t: 'Robot kích chụp bằng OUT#14 và nhận B050 > 0', hint: 'PULSE OT#(14) T=0.10 rồi WAIT IN#(14)=ON trong job.', ok: S => S.camRt.count >= 1 && (S.robots[0].vars.B050 || 0) > 0 },
        { t: 'Đặt ít nhất 1 vật vào khay', hint: 'MOVL tới P050 (đã có góc Rz), bật OUT#1, rồi đặt ở ô khay với Rz = 0.', ok: S => S.b5Result().inTray >= 1 },
        { t: 'Cả 4 vật trong khay, lệch góc < 3°', hint: 'Dùng SFTON + ADD P để dịch sang ô kế tiếp; lặp tới khi B050 = 0.', ok: S => { const r = S.b5Result(); return r.inTray === r.total && r.aligned === r.total; } },
      ] },
    { id: 'm5pc', lab: 'Bài 5 · máy tính', scene: 'bai5', par: 900, title: 'Camera trên máy tính gửi tọa độ cho robot qua Ethernet',
      steps: [
        { t: 'Hiệu chuẩn camera, sai số RMS < 1 mm', hint: 'Tab Camera: chụp, ghép ≥ 3 vật với TCP (hoặc "Hiệu chuẩn mẫu" để đối chiếu).', ok: S => !!(S.cam.cal && S.cam.cal.n >= 3 && S.cam.cal.rms < 1) },
        { t: 'Robot ở REMOTE', hint: 'Gạt Mode Switch của bộ lập trình sang REMOTE: servo và job do máy tính điều khiển.', ok: S => S.robots[0].mode === 'REMOTE' },
        { t: 'Máy tính chụp ảnh bằng camera()', hint: 'Tab Ethernet → Console: const objs = await camera(); — mỗi vật có x, y, rz theo tọa độ robot.', ok: S => (S.camRt.pc || 0) >= 1 },
        { t: 'Máy tính ghi biến vị trí P050 (lệnh 0x7F)', hint: 'await request(IP, F.writeP(50, [o.x, o.y, o.z, 180, 0, o.rz]))', ok: S => (st(S, PC)[0x7F] || 0) >= 1 },
        { t: 'Máy tính cho robot chạy job (0x86)', hint: 'F.selectJob(\'PCPICK\') rồi F.start(); robot phải bật servo bằng F.servo(true).', ok: S => (st(S, PC)[0x86] || 0) >= 1 },
        { t: 'Cả 4 vật trong khay, lệch góc < 3°', hint: 'Lặp: chụp → ghi P050 → chạy job → chờ bit "đang chạy" tắt (F.status()). Nút "Ví dụ camera (Bài 5)" có chương trình mẫu.', ok: S => { const r = S.b5Result(); return r.inTray === r.total && r.aligned === r.total; } },
      ] },
    { id: 'm6', lab: 'Bài 6', scene: 'bai6', par: 900, title: 'Hai robot chia sẻ trạm đệm an toàn',
      steps: [
        { t: 'Cả hai robot ở PLAY, servo ON', hint: 'Chọn Robot 1 / Robot 2 ở đầu tab Bộ lập trình, mỗi robot gạt PLAY + SERVO ON READY.', ok: S => S.robots.every(r => r.mode === 'PLAY' && r.servo === 'on' && !r.estop) },
        { t: 'Robot 1 đặt vật lên trạm đệm (IN#13)', hint: 'R1: WAIT IN#(1)=ON, gắp trên băng tải, xin vùng chung bằng OUT#9, đặt ở trạm đệm.', ok: S => S.multi && S.bufferSensor() },
        { t: 'Robot 2 xếp vật đầu tiên ở khu xếp hàng', hint: 'R2: WAIT IN#(13)=ON, xin vùng chung (nhường nếu R1 cũng xin), lấy vật mang tới khu xếp hàng.', ok: S => S.blocks.some(b => b.on !== 'tool' && near(b, LabR.B6.out, 15)) },
        { t: 'Khu xếp hàng có đủ 3 vật', hint: 'Đếm bằng B000 trong job R2, mỗi lần đặt cao thêm 20 mm.', ok: S => S.blocks.filter(b => b.on !== 'tool' && near(b, LabR.B6.out, 15)).length >= 3 },
      ],
      safety: S => S.zstat.both },                  // mỗi lần cả hai cùng ở trong vùng giao thoa bị trừ như một lỗi
    { id: 'm7', lab: 'Bài 7', scene: 'bai2', par: 600, title: 'Chẩn đoán sự cố trên dây chuyền Bài 2', freeExample: true, ignoreAlarms: true,   // alarm do chính lỗi gây ra (vd. đặt chồng lên mâm) không trừ điểm
      steps: [
        { t: 'Gài một lỗi ngẫu nhiên vào hệ thống', hint: 'Tab Bài thí nghiệm → mục Bài 7 → "Gài lỗi ngẫu nhiên". Job MAIN và ladder mẫu được nạp sẵn (không bị trừ điểm).', ok: (S, c, T) => !!ses(S, T) },
        { t: 'Vận hành: robot chạy job ở PLAY, nhấn START băng tải', hint: 'Bộ lập trình: PLAY, SERVO ON READY, START. Tab Control Panel: nhấn START (DI_0). Quan sát chu trình dừng ở bước nào.', ok: (S, c, T) => { const s = ses(S, T); return !!s && S.robots[0].mode === 'PLAY' && S.withRobot(S.robots[0], () => S.runner.state === 'run') && !!(S.mem.M0 || S.mem.DO_0 || s.lastHigh.BTN0 != null); } },   // nút START đã được nhấn (kể cả khi dây DI_0 đứt)
        { t: 'Đo điện áp ở ít nhất 2 điểm (hai đầu một dây)', hint: 'Chọn hai điểm ở hai đầu một đường tín hiệu nghi ngờ, ví dụ DO_1 của MP3300 và IN#1 của robot. Một đầu 24 V, đầu kia 0 V là đứt dây.', ok: (S, c, T) => { const s = ses(S, T); return !!s && s.meas.length >= 2; } },
        { t: 'Chẩn đoán đúng nguyên nhân', hint: 'Đi dọc đường tín hiệu: nút START → DI_0 → cảm biến → DI_11 → ladder → DO_0 (biến tần) / DO_1 → IN#1 → job → OUT#1 (nam châm) → OUT#3 → DI_12. Điểm đầu tiên mất tín hiệu là chỗ hỏng.', ok: (S, c, T) => { const s = ses(S, T); return !!s && s.solved; } },
        { t: 'Sửa lỗi, chạy lại: robot đặt được vật mới lên mâm', hint: '"Sửa lỗi" → "Đặt lại cảnh" → bật rồi tắt I0 trên I/O Box (xóa DO_2) → chạy lại robot và băng tải.', ok: (S, c, T) => { const s = ses(S, T); return !!s && !!s.verified; } },
      ],
      safety: (S, T) => { const s = ses(S, T); return s ? s.tries.filter(t => !t.correct).length : 0; } },   // mỗi lần nộp chẩn đoán sai −5
    { id: 'm8', lab: 'Bài 8', scene: 'bai8', par: 900, title: 'Xếp pallet 2×3 từ băng tải, chu kỳ dưới 3 giây',
      steps: [
        { t: 'Băng tải chạy, máy cấp phôi thả vật', hint: 'Ladder YC 1.1 của Bài 2 (START/STOP tự giữ, DI_11 dừng băng tải, DO_1 → IN#1). Nạp xuống MC rồi nhấn START trên Control Panel.', ok: S => S.scene === 'bai8' && S.conveyorOn },
        { t: 'Robot chạy job xếp pallet ở PLAY', hint: 'Dạy MỘT ô (P011 trên, P012 đặt), độ lệch P039 = (+40, 0, 0) sang cột, P037 = (−80, +50, 0) xuống hàng; job dùng SFTON P040 … SFTOF.', ok: S => S.scene === 'bai8' && S.mode === 'PLAY' && S.runner.state === 'run' },
        { t: 'Một vật nằm đúng ô pallet (lệch ≤ 4 mm)', hint: 'Gắp đúng tâm vật: vật dừng ở cảm biến tại y ≈ −58 mm. Hạ sát mặt pallet rồi mới tắt OUT#1.', ok: S => b8(S).ok >= 1 },
        { t: 'Xếp đúng 3 ô', hint: 'Sau mỗi vật: ADD P040 P039; hết một hàng (B021 = 3) thì SET B021 0 và ADD P040 P037.', ok: S => b8(S).ok >= 3 },
        { t: 'Đủ mọi ô của pallet, không vật nằm sai chỗ', hint: 'Đếm số vật bằng B020, dừng job khi đủ (1 tầng: JUMP *LOOP IF B020<6; 2 tầng: B020<12 và cộng P036 = (0, 0, 20) khi sang tầng 2).', ok: S => { const r = b8(S); return r.ok === r.total && r.stray === 0; } },
        { t: 'Chu kỳ trung bình dưới 3 s/vật', hint: 'Tăng VJ/V ở đoạn không tải, giảm TIMER, hạ độ cao tiếp cận. Đặt lại cảnh rồi chạy lại cả 6 vật.', ok: S => { const r = b8(S); return r.ok === r.total && r.cycle != null && r.cycle < r.target; } },
      ] },
  ];

  // ---------- chấm điểm ----------
  // 70 điểm hoàn thành (chia đều các bước) + 15 điểm thời gian (≤ par: đủ, giảm dần tới 0 ở 3×par) + 15 điểm an toàn
  // (−5 mỗi alarm / va chạm / lần vi phạm vùng chung / lần nộp chẩn đoán sai ở Bài 7). Mỗi gợi ý −3. Đã nạp ví dụ mẫu → tối đa 50 điểm.
  class Tracker {
    constructor(state) { Object.assign(this, { id: null, t0: 0, done: [], hints: [], alarm0: 0, coll0: 0, saf0: 0, example: false, finished: null }, state || {}); }
    get m() { return LIST.find(m => m.id === this.id) || null; }
    start(id, S) {
      const m = LIST.find(x => x.id === id); if (!m) return false;
      Object.assign(this, { id, t0: S.time, done: m.steps.map(() => null), hints: [], alarm0: S.alarmCount || 0, coll0: S.zstat.collisions, saf0: 0, example: false, finished: null });
      this.saf0 = m.safety ? m.safety(S, this) : 0;
      return true;
    }
    stop() { this.id = null; this.finished = null; }
    // gọi định kỳ: đánh dấu bước đạt (đã đạt thì giữ nguyên), trả về chỉ số bước vừa đạt
    poll(S, ctx = {}) {
      const m = this.m; if (!m || this.finished) return [];
      const fresh = [];
      m.steps.forEach((s, i) => { if (this.done[i] == null) { let v = false; try { v = !!s.ok(S, ctx, this); } catch (e) { v = false; } if (v) { this.done[i] = S.time - this.t0; fresh.push(i); } } });
      if (this.done.every(v => v != null)) this.finished = this.score(S);
      return fresh;
    }
    current() { const m = this.m; if (!m) return -1; return this.done.findIndex(v => v == null); }
    hint(i) { if (!this.hints.includes(i)) this.hints.push(i); }
    faults(S) { const m = this.m; return (m && m.ignoreAlarms ? 0 : Math.max(0, (S.alarmCount || 0) - this.alarm0)) + (m && m.safety ? Math.max(0, m.safety(S, this) - this.saf0) : 0); }
    score(S) {
      const m = this.m; if (!m) return null;
      if (this.finished) return this.finished;
      const n = this.done.filter(v => v != null).length, all = n === m.steps.length;
      const el = all ? Math.max(...this.done) : S.time - this.t0;
      const comp = 70 * n / m.steps.length;
      const time = all ? 15 * Math.max(0, Math.min(1, (3 * m.par - el) / (2 * m.par))) : 0;
      const f = this.faults(S), safe = Math.max(0, 15 - 5 * f);
      let total = Math.max(0, comp + time + safe * (n / m.steps.length) - 3 * this.hints.length);
      if (this.example) total = Math.min(total, 50);
      return { total: Math.round(total), comp: Math.round(comp), time: Math.round(time), safe: Math.round(safe * n / m.steps.length), hintPen: 3 * this.hints.length, faults: f, elapsed: el, steps: n, of: m.steps.length, example: this.example };
    }
    toJSON() { return { id: this.id, t0: this.t0, done: this.done, hints: this.hints, alarm0: this.alarm0, coll0: this.coll0, saf0: this.saf0, example: this.example, finished: this.finished }; }
  }

  // ---------- báo cáo ----------
  const fmtT = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)} phút ${String(s % 60).padStart(2, '0')} giây`; };
  const pad3 = n => String(n).padStart(3, '0');
  const fence = (lang, t) => '```' + lang + '\n' + String(t || '').replace(/```/g, "'''") + '\n```';
  function report(S, { student = '', date = new Date(), history = [], tracker = null, checks = [] } = {}) {
    const L = [];
    L.push('# Báo cáo thí nghiệm robot MotoMINI', '');
    L.push(`- Sinh viên: ${student || '(chưa nhập tên)'}`, `- Thời điểm xuất: ${date.toLocaleString('vi-VN')}`, `- Cảnh đang mở: ${S.scene}`, '');
    if (history.length) {
      L.push('## Kết quả nhiệm vụ', '', '| Nhiệm vụ | Điểm | Bước | Thời gian | Lỗi | Gợi ý | Ghi chú |', '|---|---|---|---|---|---|---|');
      for (const h of history) L.push(`| ${h.lab} · ${h.title} | ${h.total}/100 | ${h.steps}/${h.of} | ${fmtT(h.elapsed)} | ${h.faults} | ${h.hints || 0} | ${h.example ? 'đã nạp ví dụ mẫu' : ''} |`);
      L.push('');
    }
    if (tracker && tracker.m) {
      const m = tracker.m, sc = tracker.score(S);
      L.push(`## Nhiệm vụ đang làm: ${m.lab} · ${m.title}`, '', `Điểm hiện tại ${sc.total}/100 (hoàn thành ${sc.comp}, thời gian ${sc.time}, an toàn ${sc.safe}, trừ gợi ý ${sc.hintPen}).`, '');
      m.steps.forEach((s, i) => L.push(`- [${tracker.done[i] != null ? 'x' : ' '}] ${s.t}${tracker.done[i] != null ? ` — ${fmtT(tracker.done[i])}` : ''}`));
      L.push('');
    }
    if (checks.length) { L.push('## Kiểm tra kết quả bài đang mở', ''); for (const [ok, t] of checks) L.push(`- ${ok ? '✔' : '✘'} ${t}`); L.push(''); }
    // Bài 7: trình tự khoanh vùng (các lần đo, các lần nộp chẩn đoán) — đúng yêu cầu bài tập (1) của bài
    const fs = S.faultSes;
    if (fs) {
      const FL = typeof Faults !== 'undefined' ? Faults : require('./faults.js'), sm = fs.summary(), dt = t => fmtT(Math.max(0, t - fs.t0));
      L.push('## Bài 7 · Nhật ký chẩn đoán sự cố', '', `- Nguyên nhân: ${sm.solved || fs.revealed ? FL.byId[fs.fault].name : '(chưa xác định)'}${fs.revealed && !sm.solved ? ' — đã xem đáp án' : ''}`,
        `- ${sm.measurements} lần đo, ${sm.wrong} lần nộp sai, điểm chẩn đoán ${sm.score}/100${sm.fixed ? `, đã sửa${sm.verified ? ' và kiểm chứng hệ thống chạy lại bình thường' : ' (chưa kiểm chứng)'}` : ''}`, '');
      if (fs.meas.length) { L.push('| Lúc | Điểm đo | Kết quả |', '|---|---|---|'); for (const m of fs.meas) L.push(`| ${dt(m.t)} | ${m.label} | ${m.text} |`); L.push(''); }
      if (fs.tries.length) { L.push('Các lần nộp chẩn đoán:', ''); for (const t of fs.tries) L.push(`- ${dt(t.t)}: ${FL.byId[t.id].name} — ${t.correct ? 'đúng' : 'sai'}`); L.push(''); }
    }
    if (S.user1) {   // khung người dùng đã dạy lại (khác mặc định góc palette)
      const U = S.user1, D = LabR.USER1, moved = U.p.some((v, i) => Math.abs(v - D.p[i]) > 0.01) || U.R.some((v, i) => Math.abs(v - D.R[i]) > 1e-6);
      if (moved) { const f1 = a => a.map(v => (+v).toFixed(2)).join(', '), T = U.teach || {};
        L.push('## Khung người dùng USER#1', '', `- Gốc (${f1(U.p)}) mm, xoay ${(Math.atan2(U.R[3], U.R[0]) * 180 / Math.PI).toFixed(2)}° quanh Z`, ...['org', 'xx', 'xy'].filter(k => T[k]).map(k => `- ${k.toUpperCase()} đã dạy: (${f1(T[k])})`), ''); }
    }
    if (S.scene === 'bai8') {
      const r = S.b8Result();
      L.push('## Bài 8 · Kết quả xếp pallet', '', `- ${r.ok}/${r.total} ô đúng vị trí (sai lệch lớn nhất ${r.maxErr.toFixed(2)} mm), ${r.stray} vật nằm sai chỗ, máy cấp phôi đã cấp ${r.fed} vật`,
        `- Chu kỳ trung bình: ${r.cycle == null ? 'chưa đo được (cần ít nhất 2 vật)' : `${r.cycle.toFixed(2)} s/vật`} (mục tiêu < ${r.target} s)`,
        `- Pallet ${r.layers} tầng${S.b8shift && (S.b8shift[0] || S.b8shift[1]) ? `, đặt lệch (${S.b8shift[0]}, ${S.b8shift[1]}) mm` : ''}${S.b8shift && S.b8shift[2] ? `, xoay ${S.b8shift[2]}°` : ''}`, '');
    }
    const robots = S.multi ? S.robots : [S.robots[0]];
    for (const r of robots) {
      const tag = S.multi ? ` · robot ${r.idx + 1}` : '';
      L.push(`## Job INFORM${tag}`, '');
      for (const [name, txt] of Object.entries(r.jobs)) L.push(`### ${name}${name === r.job ? ' (đang chọn)' : ''}`, '', fence('', txt), '');
      const ps = Object.keys(r.P).map(Number).sort((a, b) => a - b);
      if (ps.length) {
        L.push(`### Biến vị trí${tag}`, '', '| P | X | Y | Z | Rx | Ry | Rz |', '|---|---|---|---|---|---|---|');
        for (const n of ps) { const p = r.P[n]; if (p && p.xyz) L.push(`| P${pad3(n)} | ${p.xyz.map(v => (+v).toFixed(2)).join(' | ')} |`); }
        L.push('');
      }
      const bv = Object.entries(r.vars || {}).filter(([k]) => /^[BIDR]\d+$/.test(k)).sort();
      if (bv.length) L.push(`Biến: ${bv.map(([k, v]) => `${k} = ${v}`).join(', ')}`, '');
    }
    // bỏ qua phần chỉ có ghi chú / khung mặc định
    const body = (t, cm) => String(t || '').split('\n').map(l => l.replace(cm, '').trim()).filter(Boolean).join('');
    if (body(S.ladderText, /\/\/.*$/)) L.push('## Ladder (MP3300)', '', fence('', S.ladderText), '');
    const mp = Object.entries(S.mprogs || {}).filter(([, t]) => !['', 'ABS;END;'].includes(body(t, /".*$/)));
    if (mp.length) { L.push('## Chương trình Motion', ''); for (const [n, t] of mp) L.push(`### MPM${pad3(n)}`, '', fence('', t), ''); }
    const regs = Object.entries(S.mem).filter(([k]) => /^(GL|ML|DL)\d+$/.test(k)).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
    if (regs.length) L.push(`Thanh ghi: ${regs.map(([k, v]) => `${k} = ${v}`).join(', ')}`, '');
    const ns = Object.entries(S.net.stats);
    if (ns.length) { L.push('## Ethernet (lệnh robot đã nhận OK)', ''); for (const [ip, s] of ns) L.push(`- ${ip}: ${Object.entries(s).map(([c, k]) => `0x${(+c).toString(16).toUpperCase()} × ${k}`).join(', ')}`); L.push(''); }
    if (S.cam && S.cam.cal) { const c = S.cam.cal; const sg = (v, d) => `${v < 0 ? '−' : '+'} ${Math.abs(v).toFixed(d)}`;
      L.push('## Hiệu chuẩn camera', '', `X = ${c.a.toFixed(4)}·u ${sg(c.b, 4)}·v ${sg(c.c, 2)}  `, `Y = ${c.d.toFixed(4)}·u ${sg(c.e, 4)}·v ${sg(c.f, 2)}  `, `${c.n} cặp điểm, tỉ lệ ${c.scale.toFixed(3)} mm/px, góc lắp ${c.rot.toFixed(2)}°, RMS ${c.rms.toFixed(3)} mm`, ''); }
    const errs = S.logs.filter(l => l.level === 'err').slice(-10);
    if (errs.length) { L.push('## Lỗi gần nhất trong nhật ký', ''); for (const e of errs) L.push(`- ${fmtT(e.t)}: ${e.msg}`); L.push(''); }
    return L.join('\n');
  }

  // ---------- tệp dự án ----------
  const FORMAT = 'motomini-lab-project';
  function projectFile(S, extra = {}) { return JSON.stringify({ format: FORMAT, version: 1, saved: new Date().toISOString(), scene: S.scene, ...S.snapshot(), ...extra }, null, 1); }
  function parseProject(text) {
    let d; try { d = JSON.parse(text); } catch (e) { return { err: 'Tệp không phải JSON hợp lệ' }; }
    if (!d || typeof d !== 'object') return { err: 'Tệp rỗng hoặc sai định dạng' };
    if (d.format !== FORMAT) return { err: 'Đây không phải tệp dự án Lab Robot MotoMINI (thiếu trường format)' };
    if (!d.jobs || typeof d.jobs !== 'object' || !Object.values(d.jobs).every(v => typeof v === 'string')) return { err: 'Tệp dự án hỏng: phần job không hợp lệ' };
    if (!['bai1', 'bai2', 'bai3', 'bai5', 'bai6', 'bai8'].includes(d.scene)) d.scene = 'bai1';
    return { data: d };
  }
  return { LIST, Tracker, report, projectFile, parseProject, FORMAT };
})();
if (typeof module !== 'undefined') module.exports = Missions;
