// plotui.js — Đồ thị chuyển động (tab Nhật ký): góc 6 khớp, tốc độ TCP, tọa độ X Y Z của TCP trong 20 s gần nhất.
// Lấy mẫu 20 lần/giây từ vòng lặp chính (kể cả khi tab đang ẩn); chỉ vẽ khi tab Nhật ký đang mở.
const PlotUI = (() => {
  const N = 400, DT = 0.05;   // 400 mẫu × 0,05 s = 20 s
  const COL = ['#e4572e', '#29a35a', '#2f7de1', '#c9a227', '#9b59b6', '#17a2b8'];
  function mount(host, sim, { esc }) {
    const card = document.createElement('section'); card.className = 'cpanel plotc';
    card.innerHTML = `<h3>Đồ thị chuyển động <small id="plInfo">20 s gần nhất · robot đang chọn</small></h3>
      <div class="row2"><div class="seg segl" id="plMode"><button data-pm="q" class="on">Góc khớp (°)</button><button data-pm="v">Tốc độ TCP (mm/s)</button><button data-pm="p">X Y Z TCP (mm)</button></div>
      <button id="plPause" aria-pressed="false">Tạm dừng</button><button id="plClr" class="ghost">Xóa</button><button id="plCsv" title="Xuất số liệu 20 s gần nhất (thời gian, 6 khớp, X Y Z, tốc độ TCP) để vẽ lại trong báo cáo">Xuất CSV</button></div>
      <canvas id="plCv" width="720" height="240" aria-label="Đồ thị chuyển động của robot"></canvas>
      <div class="pllg" id="plLg"></div>
      <p class="note">So sánh: <b>MOVJ</b> — mọi khớp bắt đầu và dừng cùng lúc, TCP đi theo đường cong, tốc độ TCP thay đổi; <b>MOVL</b> — TCP đi thẳng, tốc độ TCP giữ đúng V= (trừ đoạn tăng/giảm tốc), các khớp thay đổi không đều. Chạy thử từng lệnh bằng FWD hoặc chạy job rồi xem lại ở đây.</p>`;
    host.prepend(card);
    const $ = s => card.querySelector(s), cv = $('#plCv'), g = cv.getContext('2d');
    const buf = []; let acc = 0, mode = 'q', paused = false, lastKey = '', prev = null;
    $('#plMode').addEventListener('click', e => { const b = e.target.closest('[data-pm]'); if (!b) return; mode = b.dataset.pm; card.querySelectorAll('[data-pm]').forEach(x => x.classList.toggle('on', x === b)); lastKey = ''; draw(); });
    $('#plPause').addEventListener('click', () => { paused = !paused; $('#plPause').textContent = paused ? 'Tiếp tục' : 'Tạm dừng'; $('#plPause').setAttribute('aria-pressed', paused); });
    $('#plClr').addEventListener('click', () => { buf.length = 0; prev = null; lastKey = ''; draw(); });
    // xuất CSV: ưu tiên capability "downloads" của trang, không có thì hiện hộp chữ để chép
    let dl = null; try { if (window.claude && window.claude.use) window.claude.use('downloads').then(x => { dl = x; }, () => { dl = null; }); } catch (e) { dl = null; }
    $('#plCsv').addEventListener('click', () => {
      if (!buf.length) { sim.log('Đồ thị chưa có dữ liệu để xuất', 'warn'); return; }
      const t0 = buf[0].t, rows = ['t_s,S_deg,L_deg,U_deg,R_deg,B_deg,T_deg,X_mm,Y_mm,Z_mm,v_tcp_mm_s', ...buf.map(s => [(s.t - t0).toFixed(2), ...s.q.map(v => v.toFixed(3)), ...s.x.slice(0, 3).map(v => v.toFixed(2)), s.v.toFixed(1)].join(','))];
      const text = rows.join('\n') + '\n', name = `chuyen-dong-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.csv`;
      const show = () => { const d = document.createElement('dialog'); d.className = 'txtdlg'; d.innerHTML = `<h3>Số liệu chuyển động (CSV)</h3><p class="note">Chép nội dung và lưu thành <b>${esc(name)}</b> — mở bằng Excel / Google Sheets.</p><textarea readonly spellcheck="false" aria-label="Số liệu CSV"></textarea><p class="row2" style="justify-content:flex-end"><button class="pri" data-x>Đóng</button></p>`;
        document.body.appendChild(d); const ta = d.querySelector('textarea'); ta.value = text; d.showModal(); ta.select(); d.querySelector('[data-x]').addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove()); };
      if (dl) dl.save({ filename: name, data: text }).then(() => sim.log(`Đã lưu ${name} (${buf.length} mẫu)`, 'ok'), e => { if (!(e && e.code === 'declined')) show(); }); else if ((typeof SaveFile !== 'undefined' && SaveFile.local(name, text))) sim.log(`Đã tải xuống ${name} (${buf.length} mẫu)`, 'ok'); else show();
    });
    function sample() {
      const q = sim.q.slice(), x = sim.tcpXYZ(), t = sim.time;
      let v = 0; if (prev && t > prev.t) v = Math.hypot(x[0] - prev.x[0], x[1] - prev.x[1], x[2] - prev.x[2]) / (t - prev.t);
      if (v > 2000) v = 0;   // nhảy vị trí (đặt lại cảnh, đổi robot) — không phải chuyển động thật
      prev = { t, x }; buf.push({ t, q, x, v }); if (buf.length > N) buf.shift();
    }
    function tick(dt) { if (paused) return; acc += dt; if (acc >= DT) { acc = 0; sample(); } }
    function series() {
      if (mode === 'q') return Kin.NAMES.map((n, i) => ({ name: n, col: COL[i], f: s => s.q[i] }));
      if (mode === 'v') return [{ name: 'tốc độ TCP', col: COL[2], f: s => s.v }];
      return ['X', 'Y', 'Z'].map((n, i) => ({ name: n, col: COL[i], f: s => s.x[i] }));
    }
    function draw() {
      // vẽ theo kích thước thật trên màn hình (chữ không bị thu nhỏ trên điện thoại), nét theo mật độ điểm ảnh
      const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.max(280, cv.clientWidth || 720), chh = Math.round(Math.min(260, Math.max(170, cw * 0.36)));
      if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(chh * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(chh * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = cw, H = chh, L = 46, Rm = 8, T = 10, B = 24; g.clearRect(0, 0, W, H);
      const css = getComputedStyle(document.body), ink = css.getPropertyValue('--mute').trim() || '#667', line = css.getPropertyValue('--line').trim() || '#ccc';
      g.font = '11px sans-serif'; g.fillStyle = ink; g.strokeStyle = line; g.lineWidth = 1;
      const S = series();
      if (buf.length < 2) { g.textAlign = 'center'; g.fillText('Chưa có dữ liệu — JOG hoặc chạy job để xem đồ thị', W / 2, H / 2); $('#plLg').innerHTML = ''; return; }
      const t1 = buf[buf.length - 1].t, t0 = Math.max(buf[0].t, t1 - N * DT);
      let lo = Infinity, hi = -Infinity; for (const s of buf) for (const sr of S) { const v = sr.f(s); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (mode === 'v') lo = 0; if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; } const pad = (hi - lo) * 0.08; lo -= mode === 'v' ? 0 : pad; hi += pad;
      const X = t => L + (t - t0) / Math.max(1e-6, t1 - t0) * (W - L - Rm), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
      // lưới + nhãn trục
      g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - Rm, y); g.stroke(); g.fillText(Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1), L - 4, y); }
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (let s = Math.ceil(t0); s <= t1; s += Math.max(1, Math.round((t1 - t0) / 6))) g.fillText(`${(s - t1).toFixed(0)} s`, X(s), H - B + 6);
      for (const sr of S) { g.strokeStyle = sr.col; g.lineWidth = 2; g.beginPath(); buf.forEach((s, i) => { if (s.t < t0) return; const x = X(s.t), y = Y(sr.f(s)); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
      const last = buf[buf.length - 1];
      const lg = S.map(sr => `<span><i style="background:${sr.col}"></i>${esc(sr.name)} <b class="mono">${sr.f(last).toFixed(1)}</b></span>`).join('');
      if ($('#plLg').innerHTML !== lg) $('#plLg').innerHTML = lg;
    }
    function refresh() { const k = buf.length ? buf[buf.length - 1].t + mode : mode; if (k === lastKey) return; lastKey = k; draw(); }
    return { tick, refresh, clear() { buf.length = 0; prev = null; } };
  }
  return { mount };
})();
