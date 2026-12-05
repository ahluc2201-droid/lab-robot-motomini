// missionui.js — Giao diện chế độ nhiệm vụ (đầu tab "Bài thí nghiệm" + dải hướng dẫn trên cảnh 3D),
// xuất báo cáo Markdown và lưu / nạp tệp dự án. Logic chấm điểm ở js/missions.js.
const MissionUI = (() => {
  const KEY = 'motomini-missions-v1', NAME_KEY = 'motomini-student';
  const mmss = s => { s = Math.max(0, Math.floor(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } } };

  function mount(host, banner, sim, { esc, setScene, ctx, checks, afterLoad, onStart }) {
    const T = new Missions.Tracker(); let history = [];
    // khôi phục tiến độ đã lưu trong trình duyệt (thời gian / lỗi tính lại theo đồng hồ mô phỏng mới)
    try {
      const s = JSON.parse(ls.get(KEY) || 'null');
      if (s) { history = Array.isArray(s.history) ? s.history.slice(-30) : []; if (s.cur && s.cur.state && s.cur.state.id) restoreCur(s.cur); }
    } catch (e) { /* bỏ qua */ }
    function restoreCur(c) {
      Object.assign(T, c.state); const m = T.m; if (!m) { T.stop(); return; }
      T.t0 = sim.time - (c.elapsed || 0); T.alarm0 = (sim.alarmCount || 0) - (c.faults || 0); T.saf0 = m.safety ? m.safety(sim, T) : 0;
      if (!Array.isArray(T.done) || T.done.length !== m.steps.length) T.done = m.steps.map(() => null);
    }
    const curState = () => (T.m ? { state: T.toJSON(), elapsed: sim.time - T.t0, faults: T.faults(sim) } : null);
    const save = () => ls.set(KEY, JSON.stringify({ history, cur: curState() }));

    const card = document.createElement('section'); card.className = 'lab mission'; host.prepend(card);
    card.innerHTML = `<h3>Chế độ nhiệm vụ <span class="badge">chấm điểm tự động</span></h3>
      <p class="note" style="margin-top:2px">Chọn một nhiệm vụ: mô phỏng tự đánh dấu từng bước khi bạn làm đúng. Điểm = 70 hoàn thành + 15 thời gian + 15 an toàn (mỗi alarm / E-STOP / vi phạm vùng chung −5; Bài 7: mỗi lần chẩn đoán sai −5); mỗi gợi ý −3; nạp ví dụ mẫu trong khi làm thì tối đa 50.</p>
      <div class="row2"><label class="sel">Sinh viên <input id="msName" placeholder="Họ tên" autocomplete="name"></label></div>
      <div class="row2" style="margin-top:6px"><select id="msSel" aria-label="Chọn nhiệm vụ">${Missions.LIST.map(m => `<option value="${m.id}">${esc(m.lab)} · ${esc(m.title)}</option>`).join('')}</select><button class="pri" id="msGo">Bắt đầu</button><button id="msQuit" hidden>Bỏ nhiệm vụ</button></div>
      <div id="msBody"></div>
      <h4>Báo cáo và tệp dự án</h4>
      <div class="row2"><button id="msRep">Xuất báo cáo (.md)</button><button id="msSave">Lưu dự án (.json)</button><button id="msOpen">Nạp dự án…</button><input type="file" id="msFile" accept=".json,application/json" hidden></div>
      <p class="note">Báo cáo gồm kết quả nhiệm vụ, job INFORM, điểm P, ladder, chương trình motion, hiệu chuẩn camera. Tệp dự án lưu toàn bộ bài làm để nộp hoặc mở lại trên máy khác.</p>
      <div id="msHist"></div>`;
    const $ = s => card.querySelector(s);
    $('#msName').value = ls.get(NAME_KEY) || '';
    if (T.m) $('#msSel').value = T.id;
    $('#msName').addEventListener('input', e => ls.set(NAME_KEY, e.target.value));
    $('#msGo').addEventListener('click', () => {
      const id = $('#msSel').value, m = Missions.LIST.find(x => x.id === id);
      setScene(m.scene); sim.net.stats = {}; onStart && onStart(m);   // cảnh mới, xóa thống kê Ethernet cũ
      T.start(id, sim); save(); sim.log(`Bắt đầu nhiệm vụ ${m.lab}: ${m.title}`, 'ok'); render(true);
    });
    $('#msQuit').addEventListener('click', () => { if (!T.m) return; sim.log(`Bỏ nhiệm vụ ${T.m.lab}`); T.stop(); save(); render(true); });
    $('#msBody').addEventListener('click', e => { const b = e.target.closest('[data-hint]'); if (!b) return; T.hint(+b.dataset.hint); save(); render(true); });

    // ---------- tải tệp về: ưu tiên capability "downloads", dự phòng bằng hộp chữ để chép ----------
    let dl; try { if (window.claude && window.claude.use) window.claude.use('downloads').then(x => { dl = x; }, () => { dl = null; }); } catch (e) { dl = null; }
    function offer(filename, text, what) {
      if (dl) { dl.save({ filename, data: text }).then(() => sim.log(`Đã lưu ${what}: ${filename}`, 'ok'), e => { if (e && e.code === 'declined') sim.log(`Đã hủy lưu ${what}`); else showText(filename, text, what); }); return; }
      if ((typeof SaveFile !== 'undefined' && SaveFile.local(filename, text))) { sim.log(`Đã tải xuống ${what}: ${filename}`, 'ok'); return; }
      showText(filename, text, what);
    }
    function showText(filename, text, what) {
      const d = document.createElement('dialog'); d.className = 'txtdlg';
      d.innerHTML = `<h3>${esc(what[0].toUpperCase() + what.slice(1))}</h3><p class="note">Trang này không tải tệp trực tiếp được — chép nội dung bên dưới và lưu thành <b>${esc(filename)}</b>.</p><textarea readonly spellcheck="false"></textarea><p class="row2" style="justify-content:flex-end"><button data-c>Chép vào bộ nhớ tạm</button><button class="pri" data-x>Đóng</button></p>`;
      document.body.appendChild(d); const ta = d.querySelector('textarea'); ta.value = text; d.showModal(); ta.focus(); ta.select();
      d.querySelector('[data-c]').addEventListener('click', e => { ta.select(); let okc = false; try { okc = document.execCommand('copy'); } catch (er) { okc = false; } if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { e.target.textContent = 'Đã chép ✔'; }, () => { if (!okc) e.target.textContent = 'Không chép được — bôi đen rồi Ctrl+C'; }); else if (okc) e.target.textContent = 'Đã chép ✔'; });
      d.querySelector('[data-x]').addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove());
    }
    const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
    const slug = () => ($('#msName').value.trim() || 'sinh-vien').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'sinh-vien';
    $('#msRep').addEventListener('click', () => {
      const text = Missions.report(sim, { student: $('#msName').value.trim(), history, tracker: T.m ? T : null, checks: checks() });
      offer(`bao-cao-${slug()}-${stamp()}.md`, text, 'báo cáo thí nghiệm');
    });
    $('#msSave').addEventListener('click', () => offer(`du-an-${slug()}-${stamp()}.json`, Missions.projectFile(sim, { student: $('#msName').value.trim(), missions: { history, cur: curState() } }), 'tệp dự án'));
    $('#msOpen').addEventListener('click', () => $('#msFile').click());
    $('#msFile').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > 5e6) return sim.log('Tệp dự án quá lớn (> 5 MB)', 'err');
      f.text().then(txt => {
        const r = Missions.parseProject(txt); if (r.err) return sim.log('Không nạp được dự án: ' + r.err, 'err');
        const d = r.data; sim.reset(d.scene); sim.restore(d);
        if (typeof d.student === 'string' && d.student) { $('#msName').value = d.student; ls.set(NAME_KEY, d.student); }
        if (d.missions && Array.isArray(d.missions.history)) history = d.missions.history.filter(h => h && typeof h.total === 'number').slice(-30);
        T.stop(); if (d.missions && d.missions.cur && d.missions.cur.state) { restoreCur(d.missions.cur); if (T.m) $('#msSel').value = T.id; }
        save(); afterLoad(d.scene); render(true);
        sim.log(`Đã nạp dự án "${f.name}" (lưu lúc ${d.saved ? new Date(d.saved).toLocaleString('vi-VN') : '—'})`, 'ok');
      }, () => sim.log('Không đọc được tệp', 'err'));
    });

    // ---------- vẽ ----------
    let lastKey = '';
    function render(force) {
      const m = T.m, sc = m ? T.score(sim) : null, cur = T.current();
      $('#msGo').textContent = m ? 'Làm lại từ đầu' : 'Bắt đầu'; $('#msQuit').hidden = !m;
      const el = m ? (T.finished ? T.finished.elapsed : sim.time - T.t0) : 0;
      const key = m ? `${m.id}|${T.done.join()}|${T.hints.join()}|${sc.total}|${Math.floor(el)}|${T.example}|${sc.faults}` : `none|${history.length}`;
      if (force || key !== lastKey) {
        lastKey = key;
        $('#msBody').innerHTML = !m ? '' : `<div class="msstat"><span>⏱ <b class="mono">${mmss(el)}</b> / ${mmss(m.par)}</span><span>Lỗi <b>${sc.faults}</b></span><span>Gợi ý <b>${T.hints.length}</b></span><span class="msscore">${sc.total}<small>/100</small></span></div>
          ${T.example ? '<p class="note" style="color:var(--warn)">Đã nạp ví dụ mẫu trong lúc làm — điểm tối đa 50.</p>' : ''}
          <ol class="msteps">${m.steps.map((s, i) => { const d = T.done[i] != null, c = i === cur; return `<li class="${d ? 'd' : c ? 'c' : ''}"><span class="mk">${d ? '✔' : c ? '▶' : i + 1}</span><div><div>${esc(s.t)}${d ? ` <small class="mono">${mmss(T.done[i])}</small>` : ''}</div>${!d && T.hints.includes(i) ? `<div class="hint">💡 ${esc(s.hint)}</div>` : ''}${c && !T.hints.includes(i) ? `<button data-hint="${i}" class="ghost sm">Gợi ý (−3 điểm)</button>` : ''}</div></li>`; }).join('')}</ol>
          ${T.finished ? `<div class="msdone">Hoàn thành nhiệm vụ! <b>${T.finished.total}/100</b> — hoàn thành ${T.finished.comp}, thời gian ${T.finished.time}, an toàn ${T.finished.safe}${T.finished.hintPen ? `, trừ gợi ý ${T.finished.hintPen}` : ''}. Nhấn “Xuất báo cáo” để nộp bài.</div>` : ''}`;
        $('#msHist').innerHTML = history.length ? `<h4>Kết quả đã đạt</h4><div class="tscroll"><table class="regs ctab"><tr><th>Nhiệm vụ</th><th>Điểm</th><th>Thời gian</th><th>Lỗi</th><th>Lúc</th></tr>${history.slice().reverse().slice(0, 10).map(h => `<tr><td>${esc(h.lab)}${h.example ? ' <small>(mẫu)</small>' : ''}</td><td class="mono"><b>${h.total}</b></td><td class="mono">${mmss(h.elapsed)}</td><td class="mono">${h.faults}</td><td class="mono">${esc(h.at || '')}</td></tr>`).join('')}</table></div>` : '';
      }
      // dải hướng dẫn trên cảnh 3D
      const bh = !m ? '' : T.finished ? `<b>${esc(m.lab)}</b> · hoàn thành · <b>${T.finished.total}</b> điểm` : `<b>${esc(m.lab)}</b> · bước ${cur + 1}/${m.steps.length} · ${mmss(el)} · ${sc.total} điểm<div>${esc(m.steps[cur].t)}</div>`;
      if (banner.innerHTML !== bh) banner.innerHTML = bh; banner.hidden = !m;
    }
    window.addEventListener('pagehide', () => { if (T.m) save(); });
    let saveT = 0;
    function tick(dt) {
      if (T.m && !T.finished) {
        const fresh = T.poll(sim, ctx());
        for (const i of fresh) sim.log(`Nhiệm vụ ${T.m.lab}: ✔ bước ${i + 1} — ${T.m.steps[i].t}`, 'ok');
        if (T.finished) {
          const f = T.finished, d = new Date();
          history.push({ id: T.id, lab: T.m.lab, title: T.m.title, total: f.total, steps: f.steps, of: f.of, elapsed: f.elapsed, faults: f.faults, hints: T.hints.length, example: T.example, at: `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` });
          sim.log(`Hoàn thành nhiệm vụ ${T.m.lab}: ${f.total}/100 điểm trong ${mmss(f.elapsed)}`, 'ok'); save();
        }
        if (fresh.length) save();
      }
      saveT += dt; if (saveT > 3 && T.m) { saveT = 0; save(); }
      render(false);
    }
    return { tick, markExample() { if (T.m && !T.finished && !T.example && !T.m.freeExample) { T.example = true; save(); sim.log('Đã nạp ví dụ mẫu trong lúc làm nhiệm vụ: điểm tối đa 50', 'warn'); } }, tracker: T };
  }
  return { mount };
})();
