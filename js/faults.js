// faults.js — Bài 7 "Chẩn đoán sự cố" (logic thuần, test bằng node).
// Mô phỏng gài ngầm một lỗi thường gặp vào hệ thống Bài 2 (băng tải → robot → mâm xoay). Sinh viên chạy hệ thống, xem bit I/O,
// đo điện áp ở hai đầu từng dây bằng đồng hồ ảo (có giữ giá trị MAX vì nhiều tín hiệu chỉ là xung ngắn) rồi nộp chẩn đoán.
// Lab.Sim đọc sim.fault ở: DI_0 (nút START), DI_11 / sensorOut (cảm biến), robotIn(1), setOut(1) → nam châm, DI_12, conveyorOn (biến tần).
const Faults = (() => {
  const LIST = [
    { id: 'wire_di0', name: 'Đứt dây từ nút START trên Control Panel đến ngõ vào DI_0 của MP3300',
      symptom: 'Nhấn START nhưng băng tải không chạy; bit DI_0 trên bảng MP3300 không bao giờ sáng, DO_0 không bật, robot đứng chờ IN#1.',
      explain: 'Tiếp điểm nút START có 24 V khi nhấn (đo ngay trong 5 s nhờ chế độ MAX) nhưng tại cầu đấu DI_0 của MP3300 luôn 0 V → đứt dây / lỏng cầu đấu giữa nút và MC.',
      fix: 'Kiểm tra dây từ nút nhấn về cầu đấu DI_0, siết lại cầu đấu, đo thông mạch; thử nhấn nút trong khi đo ở cả hai đầu dây.' },
    { id: 'sensor_dead', name: 'Cảm biến quang ở cuối băng tải bị hỏng (không bao giờ báo có vật)',
      symptom: 'Băng tải chạy mãi, vật dồn vào chặn cuối; robot không bao giờ được báo có vật.',
      explain: 'Đèn LED trên thân cảm biến không sáng khi có vật chắn; đầu ra cảm biến 0 V và DI_11 cũng 0 V. Lỗi nằm ở chính cảm biến, không phải ở dây.',
      fix: 'Thay cảm biến quang, chỉnh lại gương phản xạ, kiểm tra nguồn 24 V cấp cho cảm biến.' },
    { id: 'sensor_stuck', name: 'Cảm biến quang luôn báo có vật (lệch gương phản xạ / mắt cảm biến bẩn)',
      symptom: 'Nhấn START nhưng băng tải không chạy; DO_1 (báo robot có vật) bật dù băng tải trống, robot xuống gắp vào chỗ không có vật.',
      explain: 'LED cảm biến sáng liên tục kể cả khi không có vật; đầu ra cảm biến luôn 24 V nên DI_11 luôn ON → ladder không cho băng tải chạy.',
      fix: 'Lau mắt cảm biến, căn lại gương phản xạ, chỉnh ngưỡng độ nhạy.' },
    { id: 'wire_di11', name: 'Đứt dây từ cảm biến quang đến ngõ vào DI_11 của MP3300',
      symptom: 'Băng tải chạy mãi dù vật đã đến cảm biến; robot không được báo có vật.',
      explain: 'LED trên thân cảm biến vẫn sáng khi có vật và đầu ra cảm biến đo được 24 V, nhưng tại cầu đấu DI_11 của MP3300 chỉ 0 V → đứt dây / lỏng cầu đấu giữa hai điểm.',
      fix: 'Kiểm tra thông mạch, siết lại cầu đấu DI_11, thay đoạn dây hỏng.' },
    { id: 'inverter', name: 'Biến tần S1 báo lỗi — động cơ băng tải không quay dù DO_0 = ON',
      symptom: 'Nhấn START: ladder bật DO_0 nhưng băng tải đứng yên.',
      explain: 'Ngõ ra DO_0 của MP3300 có 24 V (lệnh chạy đã gửi đi) nhưng đầu ra biến tần tới động cơ 0 V~ → biến tần không chạy (đang báo lỗi quá dòng / chưa reset).',
      fix: 'Đọc mã lỗi trên màn hình biến tần, kiểm tra kẹt cơ khí băng tải, reset biến tần, kiểm tra tham số chọn nguồn lệnh chạy.' },
    { id: 'wire_in1', name: 'Đứt dây DO_1 (MP3300) → IN#1 (robot)',
      symptom: 'Vật đã đến cảm biến, băng tải dừng đúng chỗ, DO_1 sáng trên Control Panel nhưng robot vẫn đứng chờ ở WAIT IN#(1)=ON.',
      explain: 'Đầu DO_1 của MP3300 đo được 24 V nhưng tại cầu đấu IN#1 của YRC1000micro chỉ 0 V; màn hình IN/OUT của bộ lập trình cũng thấy IN#1 = OFF.',
      fix: 'Kiểm tra dây và cầu đấu giữa MP3300 và robot (CN I/O của YRC1000micro), đo thông mạch, thay dây.' },
    { id: 'wire_out1', name: 'Đứt dây OUT#1 (robot) → cuộn dây nam châm điện',
      symptom: 'Robot xuống đúng điểm gắp, bật OUT#1 nhưng không hút được vật, nhấc lên tay không.',
      explain: 'Ngõ ra OUT#1 của robot đo được 24 V nhưng ở hai đầu cuộn nam châm chỉ 0 V → dây cáp dọc cánh tay tới dụng cụ bị đứt.',
      fix: 'Kiểm tra cáp dụng cụ (cáp chạy trong cánh tay tới mặt bích), giắc nối ở cổ tay, đo thông mạch tới cuộn nam châm.' },
    { id: 'wire_out3', name: 'Đứt dây OUT#3 (robot) → DI_12 (MP3300)',
      symptom: 'Robot đặt vật lên mâm xoay và phát xung OUT#3 nhưng MP3300 không nhận: DO_2 không bật, mâm không được báo có vật.',
      explain: 'Xung OUT#3 ở phía robot đo được 24 V (giữ MAX) nhưng tại DI_12 của MP3300 không lần nào lên 24 V → đứt dây giữa hai điểm.',
      fix: 'Kiểm tra dây từ CN I/O của robot về cầu đấu DI_12, đo thông mạch, thay dây.' },
  ];
  const byId = Object.fromEntries(LIST.map(f => [f.id, f]));

  // điểm đo: v(sim) trả về 1 (có điện) / 0; ac = điện xoay chiều cấp cho động cơ
  const POINTS = [
    { id: 'BTN0', group: 'Control Panel → MP3300', label: 'Tiếp điểm nút START trên Control Panel', v: s => s.panel.btn[0] ? 1 : 0 },
    { id: 'DI_0', group: 'Control Panel → MP3300', label: 'Cầu đấu DI_0 trên MP3300', v: s => s.mem.DI_0 ? 1 : 0 },
    { id: 'sensor', group: 'Băng tải', label: 'Đầu ra cảm biến quang (dây tín hiệu)', v: s => s.sensorOut() },
    { id: 'DI_11', group: 'Băng tải', label: 'Cầu đấu DI_11 trên MP3300', v: s => s.mem.DI_11 ? 1 : 0 },
    { id: 'DO_0', group: 'Băng tải', label: 'Ngõ ra DO_0 của MP3300 (lệnh chạy biến tần)', v: s => s.mem.DO_0 ? 1 : 0 },
    { id: 'motor', group: 'Băng tải', label: 'Đầu ra biến tần S1 tới động cơ băng tải', v: s => s.conveyorOn ? 1 : 0, ac: true },
    { id: 'DO_1', group: 'MP3300 → robot', label: 'Ngõ ra DO_1 của MP3300', v: s => s.mem.DO_1 ? 1 : 0 },
    { id: 'IN1', group: 'MP3300 → robot', label: 'Cầu đấu IN#1 trên YRC1000micro', v: s => s.withRobot(s.robots[0], () => s.robotIn(1)) },
    { id: 'OUT1', group: 'Robot → dụng cụ', label: 'Ngõ ra OUT#1 trên YRC1000micro', v: s => s.robots[0].out[1] ? 1 : 0 },
    { id: 'MAG', group: 'Robot → dụng cụ', label: 'Hai đầu cuộn nam châm điện', v: s => s.robots[0].out[1] && s.fault !== 'wire_out1' ? 1 : 0 },
    { id: 'OUT3', group: 'Robot → MP3300', label: 'Ngõ ra OUT#3 trên YRC1000micro (xung 0,1 s)', v: s => s.robots[0].out[3] ? 1 : 0 },
    { id: 'DI_12', group: 'Robot → MP3300', label: 'Cầu đấu DI_12 trên MP3300', v: s => s.mem.DI_12 ? 1 : 0 },
  ];
  const HOLD = 5;   // giây giữ giá trị MAX
  const fmtV = (on, ac) => on ? (ac ? '220 V~' : '24 V') : (ac ? '0 V~' : '0 V');

  // chọn lỗi ngẫu nhiên (khác lỗi vừa làm nếu được)
  function pick(rand = Math.random, exclude) {
    const pool = LIST.filter(f => f.id !== exclude);
    return pool[Math.floor(rand() * pool.length) % pool.length].id;
  }

  class Session {
    constructor(sim, faultId) {
      if (!byId[faultId]) throw new Error('Không có lỗi ' + faultId);
      this.sim = sim; this.fault = faultId; this.t0 = sim.time; this.lastHigh = {};
      this.meas = []; this.tries = []; this.solved = false; this.fixed = false; this.tEnd = null;
      sim.fault = faultId; sim.faultSes = this;   // chế độ nhiệm vụ (missions.js) đọc phiên đang làm qua sim
    }
    // gọi mỗi bước mô phỏng / khung hình: ghi lại lúc gần nhất mỗi điểm có điện (cho chế độ MAX)
    sample() {
      const s = this.sim; if (s.fault !== this.fault && !this.fixed) return;
      for (const p of POINTS) if (p.v(s)) this.lastHigh[p.id] = s.time;
      // kiểm chứng sau khi sửa: có vật MỚI lên mâm xoay (so với ít nhất từ lúc sửa) và DO_2 bật
      if (this.fixed && !this.verified) {
        const n = s.blocks.filter(b => b.on === 'rotary').length; this.minRot = Math.min(this.minRot ?? n, n);
        if (n > this.minRot && s.mem.DO_2) this.verified = true;
      }
    }
    measure(id) {
      const p = POINTS.find(x => x.id === id); if (!p) throw new Error('Không có điểm đo ' + id);
      this.sample();
      const s = this.sim, now = p.v(s) ? 1 : 0, lh = this.lastHigh[id], max = now || (lh != null && s.time - lh <= HOLD) ? 1 : 0;
      const r = { id, label: p.label, group: p.group, t: s.time, now, max, text: `${fmtV(now, p.ac)} · MAX ${HOLD} s: ${fmtV(max, p.ac)}` };
      this.meas.push(r); return r;
    }
    submit(id) {
      if (this.solved) return { correct: true, already: true };
      if (!byId[id]) return { correct: false, invalid: true };
      const correct = id === this.fault; this.tries.push({ id, t: this.sim.time, correct });
      if (correct) { this.solved = true; this.tEnd = this.sim.time; }
      return { correct, fault: correct ? byId[id] : null, tries: this.tries.length };
    }
    // sửa lỗi: chỉ sau khi chẩn đoán đúng (hoặc khi bỏ cuộc — reveal)
    fix() { this.fixed = true; this.minRot = null; this.verified = false; if (this.sim.fault === this.fault) this.sim.fault = null; }
    reveal() { const f = byId[this.fault]; this.revealed = true; if (!this.tEnd) this.tEnd = this.sim.time; return f; }
    score() {
      const wrong = this.tries.filter(t => !t.correct).length, extra = Math.max(0, this.meas.length - 8);
      if (!this.solved || this.revealed && !this.tries.some(t => t.correct)) return 0;
      return Math.max(0, 100 - 15 * wrong - 2 * extra);
    }
    // lưu / khôi phục (tải lại trang giữa chừng không mất bài): thời điểm lưu theo giây kể từ lúc gài lỗi
    toJSON() {
      const s = this.sim, rel = t => +(t - this.t0).toFixed(2);
      return { fault: this.fault, elapsed: rel(this.tEnd ?? s.time), ended: this.tEnd != null, solved: this.solved, fixed: this.fixed, revealed: !!this.revealed, verified: !!this.verified,
        meas: this.meas.map(m => ({ ...m, t: rel(m.t) })), tries: this.tries.map(t => ({ ...t, t: rel(t.t) })) };
    }
    static fromJSON(sim, d) {
      if (!d || !byId[d.fault] || !(d.elapsed >= 0)) return null;
      const ses = new Session(sim, d.fault), t0 = sim.time - d.elapsed, P = new Set(POINTS.map(p => p.id));
      Object.assign(ses, { t0, solved: !!d.solved, fixed: !!d.fixed, revealed: !!d.revealed, verified: !!d.verified, tEnd: d.ended ? sim.time : null,
        meas: (Array.isArray(d.meas) ? d.meas : []).filter(m => m && P.has(m.id) && isFinite(m.t)).map(m => ({ ...m, t: t0 + m.t })),
        tries: (Array.isArray(d.tries) ? d.tries : []).filter(t => t && byId[t.id] && isFinite(t.t)).map(t => ({ id: t.id, correct: t.id === d.fault, t: t0 + t.t })) });
      if (ses.fixed) { sim.fault = null; ses.minRot = null; }
      return ses;
    }
    summary() {
      const f = byId[this.fault], dt = ((this.tEnd ?? this.sim.time) - this.t0);
      return { fault: this.solved || this.revealed ? f.name : '(chưa biết)', solved: this.solved, wrong: this.tries.filter(t => !t.correct).length,
        measurements: this.meas.length, seconds: Math.round(dt), score: this.score(), fixed: this.fixed, verified: !!this.verified };
    }
  }
  return { LIST, POINTS, HOLD, byId, pick, Session, fmtV };
})();
if (typeof module !== 'undefined') module.exports = Faults;
