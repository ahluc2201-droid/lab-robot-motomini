// faultui.js — khung "Chẩn đoán sự cố" trong tab Bài thí nghiệm (Bài 7): gài lỗi, đồng hồ đo, nộp chẩn đoán, sửa lỗi.
// Logic nằm ở js/faults.js; ở đây chỉ dựng giao diện và gọi Session.
const FaultUI = (() => {
  function mount(host, sim, { esc, prepare, addMonitor }) {
    const $ = s => host.querySelector(s);
    const st = { ses: null, last: null, key: '' };
    const groups = [...new Set(Faults.POINTS.map(p => p.group))];
    host.innerHTML = `
      <div class="cpanel fpanel">
        <div class="row2"><button class="pri" id="fNew">Gài lỗi ngẫu nhiên</button><button id="fGive" disabled>Xem đáp án</button><span class="note" id="fSt">Chưa có lỗi nào được gài.</span></div>
        <h4>Đồng hồ đo điện áp <small>giá trị tức thời · MAX ${Faults.HOLD} s (bắt được xung ngắn như OUT#3)</small></h4>
        <div class="fpts">${groups.map(g => `<div class="fgrp"><b>${esc(g)}</b>${Faults.POINTS.filter(p => p.group === g).map(p => `<button data-pt="${p.id}" disabled>${esc(p.label)}</button>`).join('')}</div>`).join('')}</div>
        <div class="tscroll"><table class="regs" id="fMeas"></table></div>
        <h4>Chẩn đoán của bạn</h4>
        <div class="row2"><select id="fSel" aria-label="Chọn nguyên nhân sự cố" disabled><option value="">— chọn nguyên nhân —</option>${Faults.LIST.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
          <button class="pri" id="fSub" disabled>Nộp chẩn đoán</button></div>
        <div id="fRes" aria-live="polite"></div>
        <h4>Bài tập 3 · cho hệ thống tự báo lỗi <small>ladder “watchdog” — đèn trên I/O Box</small></h4>
        <p class="note" style="margin-top:0">Thêm 3 rung giám sát vào ladder đang nạp: <b>Q7</b> băng tải chạy quá 10 s mà cảm biến không thấy vật · <b>Q6</b> đã báo robot có vật, mâm trống mà quá 15 s robot chưa lấy · <b>Q5</b> robot báo đã đặt vật nhưng vật chưa hề rời cảm biến. I7 trên I/O Box xóa báo động. Gài lỗi, chạy lại và xem đèn nào sáng — rồi tự nghĩ cách phát hiện lỗi mà 3 đèn này bỏ sót.</p>
        <div class="row2"><button id="fMon">Thêm ladder tự giám sát</button><span class="note" id="fMonSt"></span></div>
      </div>`;
    const btns = () => host.querySelectorAll('[data-pt]');
    // lưu phiên đang làm trong trình duyệt: tải lại trang giữa chừng không mất lỗi đã gài, các lần đo, các lần nộp
    const KEY = 'motomini-bai7-v1', ls = { get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }, set(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { /* bỏ qua */ } } };
    const resJSON = () => { const R = st.res; return !R ? null : R.ok ? { k: 'ok', id: R.ok.id } : R.wrong ? { k: 'wrong', id: R.wrong.id } : R.reveal ? { k: 'reveal', id: R.reveal.id } : null; };
    { const d = ls.get();
      if (d && d.ses && sim.scene === 'bai2') {
        const ses = Faults.Session.fromJSON(sim, d.ses);
        if (ses) { st.ses = ses; const r = d.res && Faults.byId[d.res.id]; st.res = r ? { [d.res.k]: r } : null; sim.log('Bài 7: đã khôi phục phiên chẩn đoán đang làm dở', 'ok'); }
      } else if (d) ls.set(null);
    }
    let lastPick = null;
    // Xác nhận hai bước ngay trên nút: lần bấm đầu đổi chữ của nút thành câu hỏi, bấm lần nữa trong 4 s mới thực hiện.
    // Không dùng confirm(): trang chạy trong iframe sandbox có thể chặn hộp thoại → confirm() trả false ngay, nút như bị liệt.
    const armed = new Map();
    function twoStep(btn, ask, fn) {
      const a = armed.get(btn);
      const disarm = () => { const x = armed.get(btn); if (!x) return; clearTimeout(x.t); btn.textContent = x.label; btn.classList.remove('arm'); armed.delete(btn); };
      if (a) { disarm(); fn(); return; }
      armed.set(btn, { label: btn.textContent, t: setTimeout(disarm, 4000) });
      btn.textContent = ask; btn.classList.add('arm');
    }
    const pending = () => { const s = st.ses; return !!s && !s.solved && !s.revealed && sim.fault === s.fault; };
    $('#fNew').addEventListener('click', e => {
      const go = () => {
        prepare();                                              // cảnh Bài 2 + job/ladder mẫu
        const id = Faults.pick(Math.random, lastPick); lastPick = id;
        st.ses = new Faults.Session(sim, id); st.res = null;
        sim.log('Bài 7: đã gài ngầm một lỗi vào hệ thống Bài 2. Gạt PLAY, SERVO ON, START robot rồi nhấn START băng tải để quan sát', 'ok');
        render(true);
      };
      if (pending()) twoStep(e.currentTarget, 'Bỏ lỗi đang làm? Nhấn lần nữa', go); else go();
    });
    $('#fGive').addEventListener('click', e => {
      const s = st.ses; if (!s || s.solved || s.revealed) return;
      twoStep(e.currentTarget, 'Đáp án = 0 điểm. Nhấn lần nữa', () => {
        if (!st.ses || st.ses.solved || st.ses.revealed) return;
        const f = st.ses.reveal(); st.res = { reveal: f }; sim.log('Bài 7: đã xem đáp án', 'warn'); render(true);
      });
    });
    host.addEventListener('click', e => {
      const b = e.target.closest('[data-pt]'); if (!b || !st.ses) return;
      const r = st.ses.measure(b.dataset.pt); render(true);
      sim.log(`Đo ${r.label}: ${r.text}`);
    });
    $('#fMon').addEventListener('click', () => { const r = addMonitor && addMonitor(); $('#fMonSt').textContent = r || ''; });
    $('#fSub').addEventListener('click', () => {
      const s = st.ses, id = $('#fSel').value; if (!s || !id) return;
      const r = s.submit(id); st.res = r.correct ? { ok: Faults.byId[id] } : { wrong: Faults.byId[id] };
      sim.log(r.correct ? 'Bài 7: chẩn đoán đúng!' : 'Bài 7: chẩn đoán chưa đúng — đo thêm ở hai đầu các dây nghi ngờ', r.correct ? 'ok' : 'warn');
      render(true);
    });
    host.addEventListener('click', e => {
      if (!e.target.closest('#fFix') || !st.ses) return;
      st.ses.fix(); sim.log('Bài 7: đã sửa lỗi. Nhấn “Đặt lại cảnh”, bật rồi tắt I0 trên I/O Box để xóa DO_2, sau đó chạy lại hệ thống để kiểm chứng', 'ok'); render(true);
    });
    const fmtT = t => { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    function render(force) {
      const s = st.ses, active = !!s && (sim.fault === s.fault || s.fixed || s.solved || s.revealed);
      const sum = s ? s.summary() : null;
      const status = !s ? 'Chưa có lỗi nào được gài.' : !active ? 'Lỗi đã được gỡ vì cảnh thay đổi. Nhấn “Gài lỗi ngẫu nhiên” để làm lại.'
        : `${s.solved ? '✔ Đã chẩn đoán đúng' : s.revealed ? 'Đã xem đáp án' : 'Đang chẩn đoán'} · ${fmtT((s.tEnd ?? sim.time) - s.t0)} · ${sum.measurements} lần đo · ${sum.wrong} lần nộp sai${s.solved ? ` · ${sum.score}/100 điểm` : ''}`;
      const key = status + '|' + (s ? s.meas.length + '|' + s.tries.length + '|' + s.fixed + '|' + s.verified : '') + '|' + JSON.stringify(st.res && Object.keys(st.res));
      if (!force && key === st.key) return; st.key = key;
      ls.set(s && active ? { ses: s.toJSON(), res: resJSON() } : null); st.saved = !!(s && active);
      $('#fSt').textContent = status;
      const can = active && !s.solved && !s.revealed;
      btns().forEach(b => { b.disabled = !active; }); $('#fSel').disabled = !can; $('#fSub').disabled = !can; $('#fGive').disabled = !can;
      $('#fMeas').innerHTML = s && s.meas.length ? `<tr><th>Lúc</th><th>Điểm đo</th><th>Kết quả</th></tr>` + s.meas.slice(-8).reverse().map(m => `<tr><td class="mono">${fmtT(m.t - s.t0)}</td><td>${esc(m.label)}</td><td class="mono ${m.now || m.max ? 'von' : ''}">${esc(m.text)}</td></tr>`).join('') : '';
      const R = st.res; let h = '';
      if (R && R.wrong) h = `<div class="f">✘ Chưa đúng: “${esc(R.wrong.name)}”. Gợi ý: so sánh điện áp ở <b>hai đầu</b> từng dây trên đường tín hiệu bị tắc — một đầu 24 V, đầu kia 0 V là đứt dây; cả hai 0 V thì xem lại thiết bị phát tín hiệu.</div>`;
      const show = f => `<div class="fexp"><b>${esc(f.name)}</b><br><b>Triệu chứng:</b> ${esc(f.symptom)}<br><b>Vì sao:</b> ${esc(f.explain)}<br><b>Cách sửa ngoài xưởng:</b> ${esc(f.fix)}</div>`;
      if (R && R.ok) h = `<div class="p">✔ Chính xác! ${sum.score}/100 điểm.</div>` + show(R.ok) + (s.fixed ? `<div class="p">${s.verified ? '✔ Đã kiểm chứng: hệ thống chạy lại bình thường.' : 'Đã sửa. Kiểm chứng: nhấn “Đặt lại cảnh” (vật về lại băng tải), bật rồi tắt I0 trên I/O Box (tab Control Panel) để xóa DO_2, sau đó PLAY · SERVO ON · START robot và START băng tải — robot phải đặt được vật lên mâm.'}</div>` : '<button class="pri" id="fFix">Sửa lỗi</button>');
      if (R && R.reveal) h = `<div class="f">Đáp án:</div>` + show(R.reveal) + (s.fixed ? '' : '<button id="fFix">Sửa lỗi</button>');
      $('#fRes').innerHTML = h;
    }
    return {
      refresh() { if (st.ses) { st.ses.sample(); render(false); } },
      sample() {
        const s = st.ses; if (!s) return; s.sample();
        if (st.saved && sim.fault !== s.fault && !s.fixed && !s.solved && !s.revealed) { ls.set(null); st.saved = false; }   // lỗi bị gỡ do đổi cảnh: không khôi phục lại khi tải trang
      },
      session: () => st.ses,
      checks() {
        const s = st.ses; if (!s) return [[false, 'Chưa gài lỗi: nhấn “Gài lỗi ngẫu nhiên” ở khung Chẩn đoán sự cố']];
        const sum = s.summary();
        return [[true, `Đã gài lỗi, ${sum.measurements} lần đo`], [s.solved, s.solved ? `Chẩn đoán đúng sau ${sum.wrong} lần nộp sai · ${sum.score}/100 điểm` : s.revealed ? 'Đã xem đáp án (0 điểm)' : 'Chưa chẩn đoán đúng'],
          [s.fixed, s.fixed ? 'Đã sửa lỗi' : 'Chưa sửa lỗi'], [!!s.verified, s.verified ? 'Sau khi sửa: robot đặt được vật mới lên mâm, DO_2 bật — hệ thống chạy lại bình thường' : s.fixed ? 'Sau khi sửa: chạy lại hệ thống tới khi có vật mới trên mâm và DO_2 bật' : 'Chạy lại hệ thống sau khi sửa']];
      },
    };
  }
  return { mount };
})();
