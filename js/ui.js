// ui.js — Ghép mô phỏng, cảnh 3D, bộ lập trình và các bảng điều khiển
{
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const $ = id => document.getElementById(id);
  const sim = new Lab.Sim();
  const STORE = 'motomini-lab-v1';
  try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s) { sim.restore(s); if (s.scene) { sim.reset(s.scene); sim.restore(s); $('sceneSel').value = s.scene; } } } catch (e) { /* bộ nhớ trình duyệt không dùng được */ }
  if (!sim.ladderText) { sim.ladderText = '// Viết chương trình ladder cho MP3300 ở đây (xem hướng dẫn bên dưới)\n'; }
  if (!sim.P[0]) sim.P[0] = { xyz: sim.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };

  // ---------------- tabs ----------------
  const tabs = $('tabs');
  tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Các bảng điều khiển');
  tabs.querySelectorAll('button').forEach(b => { b.setAttribute('role', 'tab'); b.id = 'tab-' + b.dataset.tab; b.setAttribute('aria-controls', 'pane-' + b.dataset.tab); const p = $('pane-' + b.dataset.tab); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); p.tabIndex = -1; });
  tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; showTab(b.dataset.tab); });
  // ← → Home End để chuyển tab (mẫu tablist chuẩn)
  tabs.addEventListener('keydown', e => {
    const all = [...tabs.querySelectorAll('[role=tab]')], i = all.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % all.length : e.key === 'ArrowLeft' ? (i - 1 + all.length) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
    if (j < 0) return; e.preventDefault(); e.stopPropagation(); all[j].focus(); showTab(all[j].dataset.tab);
  });
  function showTab(t) {
    tabs.querySelectorAll('button').forEach(x => { const on = x.dataset.tab === t; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; });
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + t));
    if (t === 'log') $('logBadge').className = '';
    if (t === 'code') codeEd.load();
    if (t === 'ladder') ladEd.load();
    if (t === 'motion') { motEd.load(); fillProgs(); regTable(true); }
    if (t === 'net') netUI.onShow();
    if (t === 'cam') camUI.onShow();
  }

  // lần đầu mở trang: dải chào mừng ngắn phía trên các tab (không chặn thao tác); đóng rồi thì không hiện lại
  {
    const WKEY = 'motomini-welcome-v1'; let seen = false; try { seen = !!localStorage.getItem(WKEY); } catch (e) { seen = true; }
    if (!seen) {
      const w = document.createElement('div'); w.className = 'welcome'; w.setAttribute('role', 'note'); w.setAttribute('aria-label', 'Hướng dẫn nhanh');
      w.innerHTML = `<b>Chào bạn!</b> Đây là bộ thí nghiệm robot MotoMINI ảo — cánh tay robot, băng tải, mâm xoay, machine controller MP3300, camera — điều khiển bằng nút trên <b>Bộ lập trình</b> hoặc bằng mã (INFORM, ladder, motion, JavaScript).
        <ol><li>Mở tab <b>Bài thí nghiệm</b>, chọn một bài rồi nhấn “Chuẩn bị cảnh”.</li><li>Muốn được hướng dẫn từng bước và chấm điểm: <b>Chế độ nhiệm vụ</b> ở đầu tab đó.</li><li>Giữ <kbd>Space</kbd> = Enable Switch khi JOG; nút <b>Phím tắt</b> ở góc trên có danh sách đầy đủ.</li></ol>
        <div class="row2"><button class="pri" data-w="go">Mở Bài thí nghiệm</button><button data-w="x">Đóng</button></div>`;
      tabs.before(w);
      w.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; if (b.dataset.w === 'go') showTab('labs'); w.remove(); try { localStorage.setItem(WKEY, '1'); } catch (er) { /* bỏ qua */ } });
    }
  }

  // ---------------- 3D ----------------
  let R = null, S3 = null;
  try { R = new GL3D.Renderer($('cv')); S3 = Scene3D.build(R); R.attachControls(); }
  catch (e) { $('glerr').hidden = false; $('glerr').textContent = 'Không khởi tạo được WebGL: ' + e.message + '. Các bảng điều khiển vẫn dùng được.'; }
  // mô hình CAD của MotoMINI: tải nền, khi xong thay cho các khối đơn giản (lỗi tải → giữ khối đơn giản)
  if (S3) RobotModel.load('models/motomini.b64.txt').then(m => { if (m) { Scene3D.useModel(S3, m); sim.log(`Đã nạp mô hình 3D MotoMINI từ file CAD của Yaskawa (${Math.round(m.triangles / 1000)} nghìn tam giác)`); } });
  if (S3) RobotModel.load('models/yrc1000micro.b64.txt').then(m => { if (m) Scene3D.useCtrlModel(S3, m); });
  const CAMS = {
    all: { target: [60, 60, 60], dist: 1350, yaw: -0.45, pitch: 0.5 },
    robot: { target: [110, -40, 150], dist: 900, yaw: -0.35, pitch: 0.32 },
    line: { target: [150, 150, 60], dist: 900, yaw: 0.25, pitch: 0.55 },
    rack: { target: [-420, 60, -150], dist: 1700, yaw: 0.75, pitch: 0.12 },
    top: { target: [100, 50, 0], dist: 1300, yaw: -Math.PI / 2, pitch: 1.5 },
  };
  let camAnim = null;
  $('camSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !R) return; $('camSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); camAnim = { from: JSON.parse(JSON.stringify(R.cam)), to: CAMS[b.dataset.cam], t: 0 }; });
  const view = { frames: true, trail: false, tags: true, shadow: true, trailPts: [] };
  const tg = (id, k) => $(id).addEventListener('click', () => { view[k] = !view[k]; $(id).classList.toggle('on', view[k]); $(id).setAttribute('aria-pressed', view[k]); if (k === 'trail') view.trailPts = []; if (k === 'tags') { $('tags').innerHTML = ''; tagSet = null; } if (k === 'shadow' && R) R.shadow.on = view.shadow; });
  tg('tgFrames', 'frames'); tg('tgTrail', 'trail'); tg('tgTags', 'tags'); tg('tgShadow', 'shadow');
  const G = Lab.GEO;
  const TAGS = [
    ['Palette A1–C', [170, -170, 20]], ['Băng tải', [220, 250, 70]], ['Cảm biến DI_11', [G.conveyor.x - 60, G.conveyor.sensorY, 90]],
    ['Mâm xoay · trục A1', [G.rotary.cx, G.rotary.cy - 40, 60]], ['Trục B1 ↔ / C1 ↕ · MAG2 (DO_5)', [230, 310, 270]],
    ['MP3300 + servo drive', [-540, -120, 420]], ['Control Panel / I/O Box', [-535, 350, 160]],
  ];
  const TAGS5 = [['Camera · nhìn xuống palette', [Vision.CAM.pos[0], Vision.CAM.pos[1], Vision.CAM.pos[2] + 90]], ['Vật nằm ngẫu nhiên', [170, -170, 30]], ['Khay đích (Rz = 0)', [Lab.B5.tray[0][0], 0, 30]], ['Băng tải', [220, 250, 70]]];
  const TAGS8 = [['Pallet 2×3 (ô 1…6)', [170, -170, 20]], ['Máy cấp phôi', [G.conveyor.x, G.conveyor.y1 - 20, 175]], ['Cảm biến DI_11', [G.conveyor.x - 60, G.conveyor.sensorY, 90]], ['Băng tải', [220, 180, 70]]];
  const TAGS6 = [['Robot 1 · 192.168.1.11', [0, -40, 420]], ['Robot 2 · 192.168.1.12', [Lab.B6.r2.p[0], Lab.B6.r2.p[1] - 40, 420]], ['Trạm đệm · IN#13', [Lab.B6.buffer[0], Lab.B6.buffer[1], 40]], ['Khu xếp hàng R2', [Lab.B6.out[0], Lab.B6.out[1], 30]], ['Vùng giao thoa (OUT#16)', [Lab.B6.zone.max[0], Lab.B6.zone.min[1], 270]]];

  // ---------------- HUD ----------------
  const setHTML = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  function hud() {
    const xyz = sim.tcpXYZ(), q = sim.q;
    const st = sim.estop ? ['E-STOP', 'err'] : sim.alarms.length ? ['ALARM', 'err'] : sim.runner.state === 'run' ? ['RUN', 'ok'] : sim.runner.state === 'hold' ? ['HOLD', 'warn'] : ['STOP', ''];
    const sv = sim.servoOn ? ['SERVO ON', 'ok'] : sim.servo === 'ready' ? ['SERVO READY', 'warn'] : ['SERVO OFF', ''];
    const n = Kin.NAMES, L = ['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz'];
    setHTML($('hud'), `<div class="chips">${sim.multi ? `<span class="chip" style="background:#e8edf2;color:#111">R${sim.sel + 1}</span>` : ''}<span class="chip acc">${sim.mode}</span><span class="chip ${sv[1]}">${sv[0]}</span><span class="chip ${st[1]}">${st[0]}</span><span class="chip">${Lab.COORDS[sim.coord]}</span><span class="chip">${Lab.SPEEDS[sim.speed]}</span>${sim.out[1] ? '<span class="chip warn">NAM CHÂM</span>' : ''}${sim.holdCmd ? '<span class="chip warn">HOLD (lệnh)</span>' : ''}${sim.net.lastT >= 0 && sim.time - sim.net.lastT < 0.4 ? '<span class="chip acc">ETH ⇄</span>' : ''}</div>
      <table>${[0, 1, 2, 3, 4, 5].map(i => `<tr><td>${n[i]}</td><td>${q[i].toFixed(2)}°</td><td style="padding-left:14px">${L[i]}</td><td>${xyz[i].toFixed(i < 3 ? 1 : 2)}${i < 3 ? ' mm' : '°'}</td></tr>`).join('')}</table>${sim.multi ? b6Hud() : sim.scene === 'bai5' ? b5Hud() : sim.scene === 'bai8' ? b8Hud() : sim.scene === 'bai1' ? '' : mcHud()}`);
  }
  // Bài 6: tóm tắt robot còn lại + vùng giao thoa
  function b6Hud() {
    const o = sim.robots[1 - sim.sel], Z = sim.zstat, st = r => r.estop ? 'E-STOP' : r.alarms.length ? 'ALARM' : r.runner.state === 'run' ? 'RUN' : r.runner.state === 'hold' ? 'HOLD' : 'STOP';
    const p = sim.worldPose(o.q, o).p, zin = r => r.inZone ? '<b style="color:#ffcf5a">trong</b>' : 'ngoài';
    const cl = Z.clear == null || !isFinite(Z.clear) ? '—' : Z.clear < 0 ? `<b style="color:#ff8a7a">CHẠM</b>` : Z.clear.toFixed(0) + ' mm';
    return `<div class="row" style="margin-top:4px;border-top:1px solid #39414a;padding-top:3px"><span style="color:#9fb0c2">R${o.idx + 1}</span><span>${o.mode} · ${o.servo === 'on' && !o.estop ? 'SV ON' : 'SV OFF'} · ${st(o)}</span><span>${p.map(v => v.toFixed(0)).join(', ')}</span></div>
      <div class="row"><span style="color:#9fb0c2">Vùng chung</span><span>R1 ${zin(sim.robots[0])} · R2 ${zin(sim.robots[1])}${sim.zone.lock ? ' · khóa' : ''}${sim.robots.some(r => r.zoneWait) ? ' · <b style="color:#ffcf5a">chờ</b>' : ''}</span><span>hở ${cl}</span></div>
      <div class="row"><span style="color:#9fb0c2">Xếp hàng</span><span>${(sim.b6places || []).length} vật</span><span>${sim.b6Cycle() == null ? 'chu kỳ —' : `chu kỳ ${sim.b6Cycle().toFixed(2)} s`}</span></div>`;
  }
  // Bài 8: pallet + thời gian chu kỳ
  function b8Hud() {
    const r = sim.b8Result(), c = r.cycle;
    return `<div class="row" style="margin-top:4px;border-top:1px solid #39414a;padding-top:3px"><span style="color:#9fb0c2">Pallet</span><span>${r.ok}/${r.total} ô${r.stray ? ` · <b style="color:#ffcf5a">${r.stray} vật lệch</b>` : ''}</span><span>cấp ${r.fed}/${r.total}</span><span>${c == null ? 'chu kỳ —' : `chu kỳ <b style="color:${c < r.target ? '#7be29a' : '#ffcf5a'}">${c.toFixed(2)} s</b>`}</span></div>`;
  }
  // Bài 5: camera + hiệu chuẩn + khay
  function b5Hud() {
    const rt = sim.camRt, L = rt.last, cal = sim.cam.cal, r = sim.b5Result();
    return `<div class="row" style="margin-top:4px;border-top:1px solid #39414a;padding-top:3px"><span style="color:#9fb0c2">Camera</span><span>${rt.busy > 0 ? '<b style="color:#ffcf5a">đang xử lý</b>' : L ? L.det.good.length + ' vật' : 'chưa chụp'} · ${cal ? `hiệu chuẩn ${cal.rms.toFixed(2)} mm` : '<b style="color:#ffcf5a">chưa hiệu chuẩn</b>'}</span><span>khay ${r.inTray}/${r.total}</span></div>`;
  }
  function mcHud() {
    const A = sim.axes, ax = n => { const a = A[n]; return `<span${a.alarm ? ' style="color:#ff8a7a"' : a.homed ? '' : ' style="color:#e6c36a"'}>${n} ${sim.axisPos(a).toFixed(1)}${a.unit === '°' ? '°' : ''}</span>`; };
    const progs = Object.keys(sim.mpe.progs).map(Number).filter(k => !['idle', 'none'].includes(sim.mpe.state(k)));
    const st = { run: 'RUN', hold: 'HOLD', done: 'XONG', alarm: 'ALARM' };
    return `<div class="row" style="margin-top:4px;border-top:1px solid #39414a;padding-top:3px"><span style="color:#9fb0c2">MC</span>${ax('A1')}${ax('B1')}${ax('C1')}</div>${progs.length ? `<div class="row"><span style="color:#9fb0c2">Motion</span><span>${progs.map(k => `${Motion.name(k)} ${st[sim.mpe.state(k)]}`).join(' · ')}</span></div>` : ''}`;
  }
  // nhãn trên cảnh 3D: tạo phần tử một lần cho mỗi bộ nhãn, mỗi khung hình chỉ dời vị trí (không dựng lại HTML)
  let tagSet = null, tagEls = [], tagSz = [];
  addEventListener('resize', () => { tagSz = []; });   // cỡ chữ nhãn có thể đổi theo media query
  function tags() {
    if (!R || !view.tags) return;
    const list = sim.multi ? TAGS6 : sim.scene === 'bai5' ? TAGS5 : sim.scene === 'bai8' ? TAGS8 : TAGS, box = $('tags');
    if (tagSet !== list || box.childElementCount !== list.length) { tagSet = list; box.innerHTML = list.map(([t]) => `<div class="tag">${esc(t)}</div>`).join(''); tagEls = [...box.children]; tagSz = []; }
    // gỡ chồng: đọc kích thước trước (HUD, nhãn — kích thước nhãn đo một lần), rồi mới ghi vị trí để không ép trình duyệt tính lại bố cục nhiều lần
    const VW = box.clientWidth, VH = box.clientHeight, taken = [];
    for (const o of [$('hud'), $('msBanner')]) if (o && !o.hidden && o.offsetWidth) taken.push([o.offsetLeft - 4, o.offsetTop - 4, o.offsetLeft + o.offsetWidth + 4, o.offsetTop + o.offsetHeight + 4]);
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    list.forEach(([, p], i) => {
      const s = R.project(p), el = tagEls[i];
      if (!s || s[0] < 0 || s[0] > VW || s[1] < 0 || s[1] > VH) { el.hidden = true; return; }   // vật được gắn nhãn nằm ngoài khung nhìn
      let sz = tagSz[i]; if (!sz || !sz[0]) { const h0 = el.hidden; el.hidden = false; sz = tagSz[i] = [el.offsetWidth, el.offsetHeight]; el.hidden = h0; }
      const [w, h] = sz, y0 = Math.round(s[1]);
      // kẹp nhãn vào trong khung nhìn, không để chữ bị cắt ở mép trái/phải
      const x = Math.round(w + 8 < VW ? Math.min(VW - w / 2 - 4, Math.max(w / 2 + 4, s[0])) : s[0]);
      let pos = null;
      for (const dy of [0, -(h + 2), h + 2]) {   // chỗ gốc, rồi một bậc lên, một bậc xuống
        const y = y0 + dy, r = [x - w / 2, y - h, x + w / 2, y];
        if (r[1] < 0 || r[3] > VH) continue;   // bậc dịch đẩy nhãn ra khỏi mép trên/dưới
        if (!taken.some(t => hit(r, t))) { pos = [x, y, r]; break; }
      }
      if (!pos) { el.hidden = true; return; }
      taken.push(pos[2]); el.hidden = false; el.style.transform = `translate(${pos[0]}px,${pos[1]}px) translate(-50%,-100%)`;
    });
  }

  // ---------------- bộ lập trình ----------------
  const pend = Pendant.mount($('pane-pendant'), sim);
  // Bài 6: chọn robot cho bộ lập trình, tab Job INFORM và phím tắt
  const rsel = document.createElement('div'); rsel.className = 'rsel'; rsel.hidden = true;
  rsel.innerHTML = `<span>Bộ lập trình của</span><div class="seg"><button data-rs="0">Robot 1 · .11</button><button data-rs="1">Robot 2 · .12</button></div>`;
  $('pane-pendant').prepend(rsel);
  rsel.addEventListener('click', e => { const b = e.target.closest('[data-rs]'); if (!b) return; pickRobot(+b.dataset.rs); });
  function pickRobot(i) { if (i === sim.sel) return; sim.jogs.clear(); sim.setEnable(0); if (!sim.selectRobot(i)) return; codeEd.load(); fillJobs(); sim.log(`Bộ lập trình, tab Job INFORM và bàn phím đang điều khiển robot ${i + 1}`); }
  function rselRefresh() { rsel.hidden = !sim.multi; rsel.querySelectorAll('[data-rs]').forEach(b => b.classList.toggle('on', +b.dataset.rs === sim.sel)); const jb = $('jobRobot'); if (jb) { jb.hidden = !sim.multi; jb.textContent = `Robot ${sim.sel + 1}`; } }
  if (R) Object.assign(R.cam, JSON.parse(JSON.stringify(CAMS.all)));

  // ---------------- Control Panel / I/O Box / MC ----------------
  const pp = $('pane-panel');
  pp.innerHTML = `
  <div class="cpanel" id="b6card" hidden><h3>Hai robot · khóa liên động <small>Bài 6</small></h3>
    <p class="note" style="margin-top:0">Dây nối: OUT#9–12 của mỗi robot → IN#9–12 robot kia · OUT#16 (TCP trong hộp giao thoa) → IN#16 robot kia · cảm biến trạm đệm → IN#13 cả hai robot. Robot 2 có IP 192.168.1.12.</p>
    <div class="b6io" id="b6io"></div>
    <h4>Hộp giao thoa (cubic interference area, mm, tọa độ bàn = tọa độ robot 1)</h4>
    <table class="regs" id="b6zone"><tr><th></th><th>X</th><th>Y</th><th>Z</th></tr>${['min', 'max'].map(k => `<tr><td>${k === 'min' ? 'Nhỏ nhất' : 'Lớn nhất'}</td>${[0, 1, 2].map(i => `<td><input type="number" step="1" data-z="${k}${i}" aria-label="${k} ${'XYZ'[i]}" style="width:72px"></td>`).join('')}</tr>`).join('')}</table>
    <label class="row2" style="margin-top:6px;font-size:13px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="b6lock" style="margin-top:3px"> Khóa cứng: robot tự dừng ở biên hộp khi robot kia đang ở trong hộp</label>
    <div class="row2" style="margin-top:6px"><button id="b6def">Hộp mặc định</button><span class="note" id="b6st"></span></div>
  </div>
  <div class="cpanel"><h3>Control Panel <small>DI_0–3 nút nhấn · I0–I7 = DI_16–23 · Q0–Q7 = DO_16–23</small></h3>
    <div class="pbtns">${[['START', '#3fbf5a'], ['STOP', '#e0483c'], ['SERVO ON', '#f0c419'], ['ROBOT ON', '#3e78d8']].map(([l, c], i) => `<div><button class="pb" data-pb="${i}" style="background:${c}">${l}</button><div class="pbl">DI_${i}</div></div>`).join('')}</div>
    <div class="ios">${Array.from({ length: 8 }, (_, i) => `<div><div class="lamp" id="pq${i}"></div><div class="cap">Q${i}${i >= 4 ? `<br>OUT#${i + 1}` : ''}</div></div>`).join('')}</div>
    <div class="ios" style="margin-top:8px">${Array.from({ length: 8 }, (_, i) => `<div><button class="sw" data-psw="${i}" aria-label="Công tắc I${i}"></button><div class="cap">I${i}${i >= 4 ? `<br>IN#${i + 1}` : ''}</div></div>`).join('')}</div>
  </div>
  <div class="cpanel"><h3>I/O Box <small>I0–I7 = DI_24–31 · Q0–Q7 = DO_24–31</small></h3>
    <div class="ios">${Array.from({ length: 8 }, (_, i) => `<div><div class="lamp y" id="bq${i}"></div><div class="cap">Q${i}</div></div>`).join('')}</div>
    <div class="ios" style="margin-top:8px">${Array.from({ length: 8 }, (_, i) => `<div><button class="sw" data-bsw="${i}" aria-label="Công tắc I/O box I${i}"></button><div class="cap">I${i}</div></div>`).join('')}</div>
  </div>
  <div class="cpanel"><h3>Machine controller MP3300 <small id="mcState"></small></h3>
    <div class="row2"><button id="mcRun">Dừng quét ladder</button><span class="note" id="cvState"></span></div>
    <h4>Ngõ vào DI_0–DI_31</h4><div class="bits" id="diBits"></div>
    <h4>Ngõ ra DO_0–DO_31</h4><div class="bits" id="doBits"></div>
    <h4>Trục servo (Test Run · JOG 10 mm/s hoặc 10°/s)</h4>
    <div id="axes"></div>
    <div class="row2" style="margin-top:6px"><button id="axClr">Reset alarm trục</button><span class="note">Vàng = chưa về zero (giới hạn mềm chưa có hiệu lực). Viết chương trình ZRN/MOV/MVS ở tab Motion.</span></div>
  </div>`;
  pp.querySelectorAll('[data-pb]').forEach(b => {
    const i = +b.dataset.pb;
    let downT = 0;
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); sim.panel.btn[i] = 1; downT = performance.now(); b.classList.add('down'); });
    // nút nhấn nhả: giữ tối thiểu 60 ms để ladder kịp quét thấy cạnh lên dù chạm rất nhanh
    const up = () => { const w = Math.max(0, 60 - (performance.now() - downT)); setTimeout(() => { sim.panel.btn[i] = 0; b.classList.remove('down'); }, w); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (e.repeat) return; sim.panel.btn[i] = 1; downT = performance.now(); b.classList.add('down'); });
    b.addEventListener('keyup', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); up(); });
    b.addEventListener('blur', () => { if (b.classList.contains('down')) up(); });
  });
  pp.addEventListener('click', e => {
    const s = e.target.closest('[data-psw],[data-bsw]'); if (s) { if (s.dataset.psw) { const i = +s.dataset.psw; sim.panel.sw[i] ^= 1; } else { const i = +s.dataset.bsw; sim.iobox.sw[i] ^= 1; } }
  });
  $('mcRun').addEventListener('click', () => { sim.mcRun = !sim.mcRun; sim.log(sim.mcRun ? 'MP3300: chạy quét ladder' : 'MP3300: dừng quét ladder'); });
  $('axes').innerHTML = ['A1', 'B1', 'C1'].map(n => `<div class="axrow"><b>${n}</b><span class="mono" id="ax${n}"></span><button data-axs="${n}">Servo</button><button data-axj="${n}" data-d="-1">JOG −</button><button data-axj="${n}" data-d="1">JOG +</button></div>`).join('');
  pp.querySelectorAll('[data-axs]').forEach(b => b.addEventListener('click', () => {
    const a = sim.axes[b.dataset.axs];
    if (sim.mcRun && sim.ladder.prog.rungs.some(r => r.outs.some(o => o.name === a.name + '.SERVO'))) return sim.log(`Servo ${a.name} đang do ladder điều khiển (cuộn ${a.name}.SERVO) — dùng nút SERVO ON (DI_2) hoặc sửa ladder`, 'warn');
    delete sim.mem[a.name + '.SERVO']; a.servo = a.servo ? 0 : 1; sim.log(`Servo ${a.name} ${a.servo ? 'ON' : 'OFF'}`);
  }));
  $('axClr').addEventListener('click', () => { Object.values(sim.axes).forEach(a => sim.axisClear(a)); });
  pp.querySelectorAll('[data-axj]').forEach(b => {
    const n = b.dataset.axj, d = +b.dataset.d;
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); sim.axisMove(n, d * 10000, 10, true); });
    const up = () => { const a = sim.axes[n]; if (a.move && !a.move.owner) a.move = null; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) sim.axisMove(n, d * 10000, 10, true); });
    b.addEventListener('keyup', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); up(); });
    b.addEventListener('blur', up);
  });
  const b6card = $('b6card');
  b6card.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'b6lock') { sim.zone.lock = t.checked; sim.log(`Khóa cứng vùng giao thoa: ${t.checked ? 'BẬT' : 'TẮT'}`); return; }
    if (t.dataset.z) { const k = t.dataset.z.slice(0, 3), i = +t.dataset.z[3], v = +t.value; if (!isFinite(v) || t.value === '') return;
      const Z = sim.zone, nv = Z[k].slice(); nv[i] = v; const mn = k === 'min' ? nv : Z.min, mx = k === 'max' ? nv : Z.max;
      if (mn[i] >= mx[i]) { sim.log('Hộp giao thoa: giá trị nhỏ nhất phải bé hơn lớn nhất', 'warn'); t.value = Z[k][i]; return; }
      Z[k] = nv; sim.log(`Hộp giao thoa: ${Z.min.join(', ')} → ${Z.max.join(', ')} mm`); }
  });
  $('b6def').addEventListener('click', () => { sim.zone.min = Lab.B6.zone.min.slice(); sim.zone.max = Lab.B6.zone.max.slice(); b6card.querySelectorAll('[data-z]').forEach(i => { i.value = ''; }); sim.log('Hộp giao thoa về mặc định'); });
  function b6Refresh() {
    b6card.hidden = !sim.multi; if (!sim.multi) return;
    b6card.querySelectorAll('[data-z]').forEach(i => { if (document.activeElement !== i) i.value = sim.zone[i.dataset.z.slice(0, 3)][+i.dataset.z[3]]; });
    $('b6lock').checked = !!sim.zone.lock;
    const dots = (r, isIn) => [9, 10, 11, 12, 13, 16].map(n => { const on = isIn ? sim.withRobot(r, () => sim.robotIn(n)) : r.out[n]; return `<span class="${on ? 'on' : ''}" title="${isIn ? 'IN' : 'OUT'}#${n}">${n}</span>`; }).join('');
    setHTML($('b6io'), sim.robots.map(r => `<div><b>R${r.idx + 1}</b> OUT <span class="bits b6b">${dots(r, false)}</span> IN <span class="bits b6b">${dots(r, true)}</span></div>`).join(''));
    const Z = sim.zstat; $('b6st').textContent = `Cùng ở trong vùng: ${Z.both} lần · va chạm: ${Z.collisions} · khoảng hở hiện tại ${isFinite(Z.clear) ? Z.clear.toFixed(0) + ' mm' : '—'}`;
  }
  function panelRefresh() {
    b6Refresh();
    for (let i = 0; i < 8; i++) {
      $('pq' + i).classList.toggle('on', !!sim.panelLamp(i)); $('bq' + i).classList.toggle('on', !!sim.ioboxLamp(i));
      pp.querySelector(`[data-psw="${i}"]`).classList.toggle('on', !!sim.panel.sw[i]); pp.querySelector(`[data-bsw="${i}"]`).classList.toggle('on', !!sim.iobox.sw[i]);
    }
    const bits = p => Array.from({ length: 32 }, (_, i) => `<span class="${sim.mem[p + i] ? 'on' : ''}">${i}</span>`).join('');
    setHTML($('diBits'), bits('DI_')); setHTML($('doBits'), bits('DO_'));
    $('mcRun').textContent = sim.mcRun ? 'Dừng quét ladder' : 'Chạy quét ladder';
    $('mcState').textContent = sim.mcRun ? `đang quét · ${sim.ladder.prog.rungs.length} rung` : 'đã dừng';
    $('cvState').textContent = `Băng tải: ${sim.conveyorOn ? 'CHẠY' : 'dừng'} · cảm biến DI_11: ${sim.mem.DI_11 ? 'CÓ VẬT' : 'trống'}`;
    for (const n of ['A1', 'B1', 'C1']) { const a = sim.axes[n]; $('ax' + n).textContent = `${sim.axisPos(a).toFixed(1)} ${a.unit} · servo ${a.servo ? 'ON' : 'OFF'} · ${a.homed ? 'đã về zero' : 'chưa về zero'}${a.alarm ? ' · ALARM ' + a.alarm.code : ''}`; $('ax' + n).style.color = a.alarm ? 'var(--err)' : a.homed ? '' : 'var(--warn)'; }
  }

  // ---------------- trình soạn thảo có số dòng ----------------
  function editor(host, { get, set, check, help, extraHead = '', label = 'Trình soạn thảo' }) {
    host.innerHTML = `<div class="edhead">${extraHead}<button class="pri" data-a="check">Kiểm tra cú pháp</button></div>
      <div class="ed"><div class="gut"></div><textarea spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${esc(label)}"></textarea></div>
      <ul class="msgs"></ul>${help || ''}`;
    const ta = host.querySelector('textarea'), gut = host.querySelector('.gut'), msgs = host.querySelector('.msgs');
    let marks = {};
    const gutter = () => { const n = ta.value.split('\n').length; gut.innerHTML = Array.from({ length: n }, (_, i) => `<span class="${marks[i + 1] || ''}">${i + 1}</span>`).join('\n'); gut.scrollTop = ta.scrollTop; };
    ta.addEventListener('scroll', () => { gut.scrollTop = ta.scrollTop; });
    ta.addEventListener('input', () => { set(ta.value); marks = {}; gutter(); });
    ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } });
    const run = () => {
      const r = check(ta.value); marks = {};
      r.errors.forEach(e => { marks[e.line] = 'e'; }); (r.warnings || []).forEach(w => { if (!marks[w.line]) marks[w.line] = ''; });
      msgs.innerHTML = r.errors.length || (r.warnings || []).length ? r.errors.map(e => `<li>Dòng ${e.line}: ${esc(e.msg)}</li>`).join('') + (r.warnings || []).map(w => `<li class="w">Dòng ${w.line}: ${esc(w.msg)}</li>`).join('') : `<li class="ok">${esc(r.okText || 'Không có lỗi cú pháp')}</li>`;
      gutter(); return r;
    };
    host.querySelector('[data-a="check"]').addEventListener('click', run);
    return { ta, run, load() { if (document.activeElement !== ta) ta.value = get(); gutter(); }, mark(line, cls) { if (line != null && marks[line] === cls) return; if (line == null && !Object.values(marks).includes('x')) return; const m = {}; for (const [k, v] of Object.entries(marks)) if (v !== 'x') m[k] = v; if (line != null) m[line] = cls; marks = m; gutter(); }, host };
  }

  // Job INFORM
  const codeHelp = `<details class="help"><summary>Tập lệnh INFORM được hỗ trợ</summary><pre>MOVJ P001 VJ=10.00 [PL=0] [UNTIL IN#(1)=ON]   nội suy khớp, VJ = % tốc độ tối đa
MOVL P002 V=50.0                                nội suy thẳng, V = mm/s
MOVC P003 V=50.0  (3 lệnh MOVC liên tiếp = cung tròn)   MOVS ~ MOVL
SPEED VJ=20.00 V=100            tốc độ mặc định
DOUT OT#(1) ON|OFF   PULSE OT#(5) T=1.000   DIN B000 IN#(5)
WAIT IN#(5)=ON [T=10.000]   TIMER T=0.500
*NHAN   JUMP *NHAN [IF IN#(5)=ON]   CALL JOB:TEN [IF …]   RET   END   NOP   PAUSE
IF ( IN#(5)=ON ) THEN … ELSEIF ( B000=2 ) THEN … ELSE … ENDIF
WHILE ( B000&lt;3 ) … ENDWHILE
SET/ADD/SUB/MUL/DIV/AND/OR B000 1   INC/DEC B000   SET P004 P005   ADD P010 P011
SFTON P020 … SFTOF   (dịch các điểm MOV theo X,Y,Z của P020)
IMOV P009 V=50.0 [BF|TF|UF#(1)]   đi thẳng thêm một đoạn X,Y,Z của P009 từ vị trí hiện tại (TF = theo trục dụng cụ)
GETE D000 P001 (3)   SETE P001 (3) D000   đọc / ghi phần tử 1..6 (X Y Z Rx Ry Rz) của P, đơn vị 0.001 mm · 0.0001°
' ghi chú</pre>
<p>Dây nối: IN#1–4 ← MC DO_1–4 · IN#5–8 ← công tắc I4–I7 · OUT#1 nam châm · OUT#3 → MC DI_12 · OUT#5–8 → đèn Q4–Q7. Bài 5: OUT#14 → kích chụp camera, IN#14 ← camera xong, kết quả ở B050 / B051 / P050.</p></details>`;
  const codeHost = $('pane-code');
  const codeEd = editor(codeHost, { label: 'Nội dung job INFORM',
    get: () => sim.jobs[sim.job] || '', set: v => { sim.jobs[sim.job] = v; },
    check: () => { const r = new Inform.Runner({ vars: {} }).load(sim.jobs); const mine = { errors: r.errors.filter(e => e.job === sim.job), warnings: r.warnings.filter(e => e.job === sim.job) }; const other = r.errors.filter(e => e.job !== sim.job); if (other.length) mine.errors.push(...other.map(e => ({ line: 0, msg: `[${e.job} dòng ${e.line}] ${e.msg}` }))); return mine; },
    help: codeHelp,
    extraHead: `<span class="badge" id="jobRobot" hidden></span><select id="jobSel" aria-label="Chọn job"></select><button data-a="new">Job mới</button><button data-a="ren">Đổi tên</button><button data-a="jbiIn" title="Nhập job lưu từ bộ điều khiển YRC1000 (tệp .JBI) — thử nghiệm">Nhập .JBI</button><button data-a="jbiOut" title="Xuất job đang chọn ra tệp .JBI — thử nghiệm">Xuất .JBI</button><input type="file" id="jbiFile" accept=".jbi,.JBI,text/plain" hidden><button data-a="del">Xóa</button>`,
  });
  const jobSel = codeHost.querySelector('#jobSel');
  const fillJobs = () => { const h = Object.keys(sim.jobs).map(n => `<option ${n === sim.job ? 'selected' : ''}>${esc(n)}</option>`).join(''); if (jobSel.innerHTML !== h) jobSel.innerHTML = h; };
  jobSel.addEventListener('change', () => { sim.job = jobSel.value; sim.cursor = 0; codeEd.load(); });
  const ask = (title, val, cb) => { // hộp nhập trong trang (prompt bị chặn trong khung xem)
    const d = document.createElement('dialog'); d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><input value="${esc(val)}" style="width:100%;min-height:36px;padding:4px 8px;border:1px solid var(--line);border-radius:6px;background:var(--panel)"><p class="row2" style="justify-content:flex-end"><button value="no">Hủy</button><button value="ok" class="pri">OK</button></p></form>`;
    document.body.appendChild(d); d.showModal(); const i = d.querySelector('input'); i.select();
    d.addEventListener('close', () => { if (d.returnValue === 'ok') cb(i.value.trim().toUpperCase().replace(/\s+/g, '-')); d.remove(); });
  };
  codeHost.querySelector('[data-a="new"]').addEventListener('click', () => ask('Tên job mới', 'JOB' + (Object.keys(sim.jobs).length + 1), n => { if (!n || sim.jobs[n]) return sim.log('Tên job trống hoặc đã tồn tại', 'warn'); sim.jobs[n] = 'NOP\nEND'; sim.job = n; codeEd.load(); }));
  codeHost.querySelector('[data-a="ren"]').addEventListener('click', () => ask('Đổi tên job ' + sim.job, sim.job, n => { if (!n || sim.jobs[n]) return; sim.jobs[n] = sim.jobs[sim.job]; delete sim.jobs[sim.job]; sim.job = n; codeEd.load(); }));
  codeHost.querySelector('[data-a="del"]').addEventListener('click', () => { if (Object.keys(sim.jobs).length <= 1) return sim.log('Phải còn ít nhất 1 job', 'warn'); ask(`Gõ tên ${sim.job} để xác nhận xóa`, '', n => { if (n !== sim.job) return; delete sim.jobs[sim.job]; sim.job = Object.keys(sim.jobs)[0]; codeEd.load(); }); });

  // ----- nhập / xuất job .JBI (thử nghiệm, js/jbi.js) -----
  let dlCap = null; try { if (window.claude && window.claude.use) window.claude.use('downloads').then(x => { dlCap = x; }, () => { dlCap = null; }); } catch (e) { dlCap = null; }
  function saveText(filename, text, what) {
    const show = () => { const d = document.createElement('dialog'); d.className = 'txtdlg';
      d.innerHTML = `<h3>${esc(what)}</h3><p class="note">Chép nội dung bên dưới và lưu thành <b>${esc(filename)}</b>.</p><textarea readonly spellcheck="false" aria-label="${esc(what)}"></textarea><p class="row2" style="justify-content:flex-end"><button class="pri" data-x>Đóng</button></p>`;
      document.body.appendChild(d); const ta = d.querySelector('textarea'); ta.value = text; d.showModal(); ta.focus(); ta.select();
      d.querySelector('[data-x]').addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove()); };
    if (dlCap) dlCap.save({ filename, data: text }).then(() => sim.log(`Đã lưu ${filename}`, 'ok'), e => { if (!(e && e.code === 'declined')) show(); }); else if ((typeof SaveFile !== 'undefined' && SaveFile.local(filename, text))) sim.log(`Đã tải xuống ${filename}`, 'ok'); else show();
  }
  codeHost.querySelector('[data-a="jbiOut"]').addEventListener('click', () => {
    const name = sim.job, jb = Jbi.build(name, sim.jobs[name] || ''), vars = Jbi.varList(sim.jobs[name] || '', sim.P);
    saveText(`${name}.JBI`, jb, `Job ${name} dạng .JBI (thử nghiệm)`);
    if (vars.length) sim.log(`Xuất ${name}.JBI — job dùng biến P, nhập các giá trị này vào VARIABLE → POSITION của robot thật: ${vars.join(' · ')}`, 'ok');
  });
  codeHost.querySelector('[data-a="jbiIn"]').addEventListener('click', () => codeHost.querySelector('#jbiFile').click());
  codeHost.querySelector('#jbiFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 1e6) return sim.log('Tệp .JBI quá lớn (> 1 MB)', 'err');
    f.text().then(txt => {
      const j = Jbi.parse(txt); if (j.errors.length) return sim.log(`Không nhập được ${f.name}: ${j.errors.join('; ')}`, 'err');
      let r; try { r = Jbi.toSim(j, n => !!sim.P[n], q => sim.tcpXYZ(q), 60, v => Kin.poseToXYZ({ p: Kin.add(sim.user1.p, Kin.mv(sim.user1.R, Kin.xyzToPose(v).p)), R: Kin.mul(sim.user1.R, Kin.xyzToPose(v).R) })); } catch (er) { return sim.log(`Không nhập được ${f.name}: ${er.message}`, 'err'); }
      let name = r.name; if (sim.jobs[name]) { let k = 2; while (sim.jobs[`${r.name}-${k}`]) k++; name = `${r.name}-${k}`; }
      Object.assign(sim.P, r.P); sim.jobs[name] = r.text; sim.job = name; fillJobs(); codeEd.load(); codeEd.run();
      const map = Object.entries(r.map).map(([c, n]) => `${c} → P${String(n).padStart(3, '0')}`).join(', ');
      sim.log(`Đã nhập ${f.name} thành job ${name}${map ? ` (vị trí ${map})` : ''}${j.warnings.length ? ' — lưu ý: ' + j.warnings.join('; ') : ''}`, 'ok');
    }, () => sim.log('Không đọc được tệp', 'err'));
  });

  // Ladder
  const ladHelp = `<details class="help" open><summary>Cú pháp ladder dạng text</summary><pre>// mỗi dòng là một rung:  tiếp điểm …  ->  (ngõ ra) (ngõ ra)
[DI_0 | M0] /DI_1 -> (M0)        nhánh song song [ … | … ], /X = thường đóng
M0 /DI_11 -> (DO_0)
P:DI_12 -> (S DO_2) (S DO_24)     P: cạnh lên, N: cạnh xuống, S/R = set/reset
SB1 /T1 -> (TON T0 500)           timer trễ bật (ms); T0 dùng như tiếp điểm
{GL100 >= 3} -> (DO_19)           so sánh số; (MOV GL100 5) (ADD GL100 1) (SUB …) (MUL GL100 2) (DIV GL100 2) (INC GL100) (DEC GL100) — ADD…DEC chạy một lần ở cạnh lên
P:DI_3 -> (CTU C0 5)  …  -> (RST C0)
SB1 -> (MOV MW100 H4559)          hằng hex H4559 hoặc 0x4559
DI_3 -> (MSG-SNDE 16 2 1 1 MW100 18)   gửi 18 word từ MW100 tới Cir-No 1 (Ethernet)
-> (…)                            dòng bắt đầu bằng -> thêm ngõ ra cho rung trên</pre>
<p>Bit: DI_0–31, DO_0–31, M0–M999, T0–T63, C0–C63, SB1 (luôn ON). DI_11 cảm biến băng tải, DI_12 = OUT#3 robot, DO_0 chạy băng tải, DO_1/DO_2 → IN#1/IN#2 robot, DO_5 nam châm trục C. MSG-SNDE: trạng thái MSG1.BUSY / .DONE / .ERR, MSG1.STS / .AST = status / added status robot trả về (255 = không trả lời) — xem tab Ethernet.</p></details>`;
  const ladHost = $('pane-ladder');
  const ladEd = editor(ladHost, { label: 'Chương trình ladder dạng text',
    get: () => sim.ladderText, set: v => { sim.ladderText = v; },
    check: v => { const r = sim.ladder.load(v); if (!r.errors.length) { sim.log(`Đã nạp ladder: ${r.rungs.length} rung`, 'ok'); r.okText = `Biên dịch thành công ${r.rungs.length} rung và đã nạp xuống MP3300`; } return r; },
    help: ladHelp,
  });
  ladHost.querySelector('[data-a="check"]').textContent = 'Biên dịch & nạp xuống MC';
  const svgBox = document.createElement('div'); svgBox.className = 'ladsvg'; ladHost.insertBefore(svgBox, ladHost.querySelector('.msgs').nextSibling);

  // vẽ sơ đồ ladder SVG từ chương trình đã nạp, tô màu theo trạng thái quét
  function ladderSvg() {
    const rungs = sim.ladder.prog.rungs; if (!rungs.length) { svgBox.innerHTML = '<p class="note" style="padding:8px">Chưa có chương trình nào được nạp.</p>'; return; }
    const CW = 64, RH = 46, ON = '#1e9a4a', OFF = 'currentColor';
    const size = items => items.reduce((a, it) => { if (it.k === 'par') { const bs = it.branches.map(size); return [a[0] + Math.max(...bs.map(b => b[0])) + 16, Math.max(a[1], bs.reduce((s, b) => s + b[1], 0))]; } return [a[0] + CW, Math.max(a[1], 1)]; }, [0, 1]);
    let out = '', y = 14; const W0 = 10;
    const lbl = it => it.k === 'cmp' ? `${it.a}${it.op}${it.b}` : it.name;
    function drawSeries(items, x, yy, pow) {
      for (const it of items) {
        if (it.k === 'par') {
          const bs = it.branches.map(size), w = Math.max(...bs.map(b => b[0])) + 16; let by = yy, anyOn = false;
          it.branches.forEach((br, j) => { const st = drawSeries(br, x + 8, by, pow); const on = st.pow; anyOn = anyOn || on; out += `<line x1="${x}" y1="${by}" x2="${x + 8}" y2="${by}" stroke="${pow ? ON : OFF}"/><line x1="${st.x}" y1="${by}" x2="${x + w}" y2="${by}" stroke="${on ? ON : OFF}"/>`; if (j) out += `<line x1="${x}" y1="${yy}" x2="${x}" y2="${by}" stroke="${pow ? ON : OFF}"/><line x1="${x + w}" y1="${yy}" x2="${x + w}" y2="${by}" stroke="${on ? ON : OFF}"/>`; by += bs[j][1] * RH; });
          x += w; pow = anyOn; continue;
        }
        const on = pow && it._v, c = on ? ON : OFF, mx = x + CW / 2;
        out += `<line x1="${x}" y1="${yy}" x2="${mx - 8}" y2="${yy}" stroke="${pow ? ON : OFF}"/><line x1="${mx + 8}" y1="${yy}" x2="${x + CW}" y2="${yy}" stroke="${c}"/>`;
        if (it.k === 'cmp') out += `<rect x="${mx - 8}" y="${yy - 9}" width="16" height="18" fill="none" stroke="${c}"/><text x="${mx - 7}" y="${yy + 4}" font-size="9">≷</text>`;
        else { out += `<line x1="${mx - 8}" y1="${yy - 10}" x2="${mx - 8}" y2="${yy + 10}" stroke="${c}" stroke-width="2"/><line x1="${mx + 8}" y1="${yy - 10}" x2="${mx + 8}" y2="${yy + 10}" stroke="${c}" stroke-width="2"/>`; if (it.kind === 'nc') out += `<line x1="${mx - 7}" y1="${yy + 9}" x2="${mx + 7}" y2="${yy - 9}" stroke="${c}"/>`; if (it.kind === 'pos' || it.kind === 'neg') out += `<text x="${mx - 4}" y="${yy + 4}" font-size="10" fill="${c}">${it.kind === 'pos' ? '↑' : '↓'}</text>`; }
        out += `<text x="${mx}" y="${yy - 14}" font-size="10" text-anchor="middle" fill="currentColor">${esc(lbl(it))}</text>`;
        x += CW; pow = on;
      }
      return { x, pow };
    }
    const maxW = Math.max(...rungs.map(r => size(r.cond)[0])) + 30;
    const coilX = W0 + maxW;
    rungs.forEach(r => {
      const h = Math.max(size(r.cond)[1], r.outs.length) * RH;
      out += `<text x="2" y="${y - 2}" font-size="9" fill="currentColor" opacity=".5">${r.line}</text>`;
      const st = drawSeries(r.cond, W0, y + 14, true);
      out += `<line x1="${st.x}" y1="${y + 14}" x2="${coilX}" y2="${y + 14}" stroke="${st.pow ? ON : OFF}"/>`;
      r.outs.forEach((o, j) => {
        const oy = y + 14 + j * RH, c = r._v ? ON : OFF;
        if (j) out += `<line x1="${coilX}" y1="${y + 14}" x2="${coilX}" y2="${oy}" stroke="${c}"/>`;
        const t = o.k === 'coil' ? (o.neg ? '/' : '') : o.k === 'set' ? 'S' : o.k === 'rst' ? 'R' : o.k === 'msgsnde' ? 'MSG' : o.k.toUpperCase();
        const nm = o.k === 'msgsnde' ? `MSG-SNDE ch${o.ch} ${o.addr}×${o.size} → Cir ${o.cir}` : o.name || ('MPM' + String(o.prog).padStart(3, '0'));
        out += `<line x1="${coilX}" y1="${oy}" x2="${coilX + 14}" y2="${oy}" stroke="${c}"/><circle cx="${coilX + 26}" cy="${oy}" r="11" fill="none" stroke="${c}" stroke-width="2"/><text x="${coilX + 26}" y="${oy + 4}" font-size="9" text-anchor="middle" fill="${c}">${esc(t)}</text><text x="${coilX + 42}" y="${oy + 4}" font-size="10" fill="currentColor">${esc(nm)}${o.ms ? ' ' + o.ms + 'ms' : o.pv ? ' ' + o.pv : o.v !== undefined ? ' ' + o.v : ''}</text>`;
      });
      out += `<line x1="${W0}" y1="${y}" x2="${W0}" y2="${y + h}" stroke="currentColor" stroke-width="3"/>`;
      y += h + 10;
    });
    setHTML(svgBox, `<svg width="${coilX + 140}" height="${y}" style="color:var(--ink);font-family:IBM Plex Mono,monospace">${out}</svg>`);
  }

  // ---------------- Chương trình Motion (MPE720) ----------------
  const motHelp = `<details class="help"><summary>Ngôn ngữ Motion được hỗ trợ (mỗi lệnh kết thúc bằng ;)</summary><pre>ABS;  INC;                       tọa độ tuyệt đối / tương đối
MOV [A1]900 [B1]GL200;           định vị nhanh, các trục bắt đầu cùng lúc
MVS [B1]-1000 [C1]-200 F12000;   nội suy thẳng, các trục kết thúc cùng lúc
MVT [B1]-1000 [C1]-200 T2000;    tới đích sau đúng T ms (các trục kết thúc cùng lúc)
POS [B1]0;                       gọi vị trí hiện tại là 0 (dời gốc chương trình; giới hạn mềm vẫn theo điểm zero, ZRN xóa độ dời)
ZRN [C1]0;                       về zero cách 19 (chỉ tín hiệu INPUT)
IOW DI_12==1;                    chờ điều kiện (== != &lt; &gt; &lt;= &gt;= &amp;&amp; ||)
TIM T50;   TIM1MS T250;          chờ 50 × 10 ms / 250 ms
WHILE SB1==1; … WEND;            IF GL1==0; … ELSE; … IEND;
FOR GL1 = 1 TO 10 BY 1; … NEXT;  lặp có đếm (BY có thể âm)     hằng số hex: MW10 = H00FF;
GL100 = GL100 + 10;  DO_5 = 1;   gán thanh ghi / bit
VAR; C_TREN : GL100; END_VAR;    đặt tên cho thanh ghi
END;                             " ghi chú tới hết dòng</pre>
<p>Đơn vị tham chiếu 0.1 mm / 0.1° (MOV [A1]900 = 90°). Tốc độ MOV: A1 50°/s, B1/C1 50 mm/s; MVS dùng F (đơn vị tham chiếu/phút, F6000 = 10 mm/s).
Về zero: A1 creep 50°/s, travel 360°, cam DI_10; B1/C1 creep 20 mm/s, cam DI_6/DI_9 — phải ZRN C1 trước B1. Giới hạn mềm sau khi về zero: B1 −280…+1 mm, C1 −60…+1 mm.</p>
<p>Đọc được: DI_n, DO_n, GL…, SB1, A1.POS (0.1 đơn vị), A1.ZRNOK, A1.BUSY, A1.ALARM, IB80001 (A1 Running), IB0C40C (= DI_12). Ghi được: GL…, DB…, M…, DO_n, A1.SERVO (OB80000), B1.SERVO (OB80800), C1.SERVO (OB81000).</p>
<p>Gọi từ ladder: <code>DI_25 -&gt; (MSEE 2)</code> — cạnh lên chạy MPM002, cạnh xuống dừng. <code>MPM002.PAUSE</code> tạm dừng, <code>MPM002.ARST</code> cạnh lên reset alarm (cả alarm trục); trạng thái <code>MPM002.BUSY / HOLD / DONE / ALM</code>. Lưu ý: nếu ladder có cuộn <code>(DO_5)</code> thì lệnh DO_5 = 1 trong motion sẽ bị ghi đè mỗi lần quét.</p></details>`;
  const motHost = $('pane-motion');
  let curProg = +Object.keys(sim.mprogs)[0] || 1;
  if (!sim.mprogs[curProg]) sim.mprogs[curProg] = '"MPM001 - chuong trinh motion\nABS;\n\nEND;';
  const motEd = editor(motHost, { label: 'Chương trình motion MPE720',
    get: () => sim.mprogs[curProg] || '', set: v => { sim.mprogs[curProg] = v; },
    check: () => { const r = sim.loadMotion(curProg); if (!r.errors.length) { r.okText = `Đã nạp ${Motion.name(curProg)} xuống MP3300 (${r.ins.length} lệnh)`; sim.log(r.okText, 'ok'); } return r; },
    help: motHelp,
    extraHead: `<select id="progSel" aria-label="Chọn chương trình motion"></select><button data-a="pnew">Chương trình mới</button><button data-a="pdel">Xóa</button>`,
  });
  motHost.querySelector('[data-a="check"]').textContent = 'Biên dịch & nạp xuống MC';
  const progSel = motHost.querySelector('#progSel');
  const fillProgs = () => { const h = Object.keys(sim.mprogs).map(Number).sort((a, b) => a - b).map(n => `<option value="${n}" ${n === curProg ? 'selected' : ''}>${Motion.name(n)}</option>`).join(''); if (progSel.innerHTML !== h) progSel.innerHTML = h; };
  progSel.addEventListener('change', () => { curProg = +progSel.value; motEd.load(); regTable(true); });
  motHost.querySelector('[data-a="pnew"]').addEventListener('click', () => {
    let n = 1; while (sim.mprogs[n]) n++;
    if (n > 99) return sim.log('Đã đủ 99 chương trình', 'warn');
    sim.mprogs[n] = `"${Motion.name(n)}\nABS;\n\nEND;`; curProg = n; fillProgs(); motEd.load();
  });
  motHost.querySelector('[data-a="pdel"]').addEventListener('click', () => {
    if (Object.keys(sim.mprogs).length <= 1) return sim.log('Phải còn ít nhất 1 chương trình', 'warn');
    ask(`Gõ ${Motion.name(curProg)} để xác nhận xóa`, '', v => { if (v !== Motion.name(curProg)) return; sim.mpe.remove(curProg); delete sim.mprogs[curProg]; curProg = +Object.keys(sim.mprogs)[0]; fillProgs(); motEd.load(); });
  });
  const motRun = document.createElement('div'); motRun.className = 'cpanel'; motRun.style.marginTop = '8px';
  motRun.innerHTML = `<h3>Chạy thử từ MPE720 <small id="motState"></small></h3>
    <div class="row2"><button class="pri" data-m="run">Chạy</button><button data-m="pause">Tạm dừng</button><button data-m="stop">Dừng</button><button data-m="arst">Reset alarm</button></div>
    <p class="note" id="motNote"></p>
    <h4>Thanh ghi vị trí (đơn vị 0.1 mm / 0.1°)</h4>
    <div class="row2" style="margin-bottom:6px"><label class="sel">Lấy vị trí của trục <select id="regAx"><option>A1</option><option>B1</option><option selected>C1</option></select></label><input id="regNew" aria-label="Tên thanh ghi mới" placeholder="GL300" style="width:80px;min-height:34px;border:1px solid var(--line);border-radius:6px;background:var(--panel);padding:0 6px"><button data-m="addreg">Thêm</button></div>
    <table class="regs" id="regTab"></table>`;
  motHost.insertBefore(motRun, motHost.querySelector('.msgs').nextSibling);
  motRun.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const n = curProg, E = sim.mpe;
    switch (b.dataset.m) {
      case 'run': if (!E.progs[n] || E.progs[n].text !== sim.mprogs[n]) { const r = motEd.run(); if (r.errors.length) return; } if (E.state(n) === 'done') E.progs[n].rt = { state: 'idle' }; sim.mpPause[n] = 0; E.start(n); break;
      case 'pause': sim.mpPause[n] = sim.mpPause[n] ? 0 : 1; break;
      case 'stop': sim.mpPause[n] = 0; E.stop(n); break;
      case 'arst': E.resetAlarm(n); Object.values(sim.axes).forEach(a => sim.axisClear(a)); break;
      case 'addreg': { const v = $('regNew').value.trim().toUpperCase(); if (!/^(GL|ML|DL)\d+$/.test(v)) return sim.log('Tên thanh ghi dạng GL300, ML100 hoặc DL10', 'warn'); if (sim.mem[v] === undefined) sim.mem[v] = 0; $('regNew').value = ''; regTable(true); break; }
      case 'take': { const ax = $('regAx').value, a = sim.axes[ax]; sim.mem[b.dataset.r] = Math.round(sim.axisPos(a) * 10); sim.log(`${b.dataset.r} = ${sim.mem[b.dataset.r]} (vị trí ${ax} ${sim.axisPos(a).toFixed(1)} ${a.unit})`, 'ok'); regTable(true); break; }
    }
  });
  let regKeys = '';
  function regTable(force) {
    const used = new Set(Object.keys(sim.mem).filter(k => /^(GL|ML|DL)\d+$/.test(k)));
    for (const t of Object.values(sim.mprogs)) for (const m of String(t).toUpperCase().matchAll(/\b(GL|ML|DL)\d+\b/g)) used.add(m[0]);
    const keys = [...used].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const tab = $('regTab');
    if (force || keys.join() !== regKeys) {
      regKeys = keys.join();
      tab.innerHTML = keys.length ? keys.map(k => `<tr><td><code>${k}</code></td><td><input type="number" step="1" data-reg="${k}" aria-label="Giá trị ${k}"></td><td class="mono" data-regv="${k}"></td><td><button data-m="take" data-r="${k}">← vị trí trục</button></td></tr>`).join('') : '<tr><td class="note">Chưa có thanh ghi nào — chương trình dùng GL… sẽ hiện ở đây.</td></tr>';
    }
    tab.querySelectorAll('[data-reg]').forEach(i => { if (document.activeElement !== i) i.value = sim.mem[i.dataset.reg] || 0; });
    tab.querySelectorAll('[data-regv]').forEach(c => { c.textContent = '= ' + ((sim.mem[c.dataset.regv] || 0) / 10).toFixed(1); });
  }
  motRun.addEventListener('change', e => { const i = e.target.closest('[data-reg]'); if (i && i.value !== '' && isFinite(+i.value)) { sim.mem[i.dataset.reg] = Math.round(+i.value); sim.log(`${i.dataset.reg} = ${sim.mem[i.dataset.reg]}`); } });
  function motionRefresh() {
    fillProgs(); regTable(false);
    const n = curProg, E = sim.mpe, p = E.progs[n], st = E.state(n), rt = p && p.rt;
    const lab = { none: 'chưa nạp', idle: 'đang dừng', run: 'đang chạy', hold: 'tạm dừng', done: 'đã chạy xong', alarm: 'ALARM' }[st];
    $('motState').textContent = `${Motion.name(n)}: ${lab}${rt && rt.line && (st === 'run' || st === 'hold') ? ' · dòng ' + rt.line : ''}`;
    $('motState').style.color = st === 'alarm' ? 'var(--err)' : st === 'run' ? 'var(--ok)' : st === 'hold' ? 'var(--warn)' : '';
    motRun.querySelector('[data-m="pause"]').textContent = sim.mpPause[n] || (st === 'hold' && sim.mem[Motion.name(n) + '.PAUSE']) ? 'Tiếp tục' : 'Tạm dừng';
    const notes = [];
    if (st === 'alarm' && rt.msg) notes.push('Alarm: ' + rt.msg);
    if (p && p.text !== sim.mprogs[n]) notes.push('Văn bản đã sửa nhưng chưa nạp xuống MC.');
    if (st === 'hold' && sim.mem[Motion.name(n) + '.PAUSE']) notes.push(`Đang tạm dừng bởi ladder (${Motion.name(n)}.PAUSE).`);
    const nt = notes.join(' '); if ($('motNote').textContent !== nt) $('motNote').textContent = nt;
    if (rt && rt.line && (st === 'run' || st === 'hold')) motEd.mark(rt.line, 'x'); else motEd.mark(null);
  }

  // ---------------- Ethernet (Bài 2 YC 2, Bài 4) ----------------
  const netUI = NetUI.mount($('pane-net'), sim, { editor, esc });
  // ---------------- Camera (Bài 5) ----------------
  const camUI = CamUI.mount($('pane-cam'), sim, { esc, setScene: s => setScene(s) });
  const plotUI = PlotUI.mount($('pane-log'), sim, { esc });

  // ---------------- Bài thí nghiệm ----------------
  const LABS = [
    { id: 'bai1', name: 'Bài 1 · Vận hành robot công nghiệp', ready: true, scene: 'bai1',
      steps: ['Gạt Mode Switch về TEACH, nhấn SERVO ON READY, giữ ENABLE (Space) → đèn SERVO ON sáng đều.', 'COORD: thử JOINT → CARTESIAN → TOOL → USER, quan sát khung tọa độ vẽ trên cảnh (YC 1.1). Khung USER#1 mặc định đặt ở góc palette; có thể dạy lại bằng 3 điểm ở ROBOT → USER COORDINATE.', 'Chọn CARTESIAN, LOW/INCH khi gần vật; gắp A1→B, A2→C (YC 1.2a) bằng IN/OUT → OUT#1 + INTERLOCK+SELECT.', 'VARIABLE → POSITION: dạy P000…P014 theo Hình 13 bằng MODIFY + ENTER. Mẹo như pendant thật: ở màn hình JOB, JOG tới vị trí rồi nhấn INSERT + ENTER khi dòng đệm trống → chèn “MOVJ P… VJ=25.00” và lưu luôn vị trí hiện tại vào điểm P trống kế tiếp.', 'Viết job MAIN, PICK-…, PLACE-… (tab Job INFORM), chạy thử INTERLOCK + TEST START, rồi PLAY + START (YC 2.1).', 'YC 2.2: dùng IN#5–8 (công tắc I4–I7) và PULSE OT#(5)/OT#(6) ra đèn Q4/Q5.'],
      load() { loadPts(Examples.bai1Points); Object.assign(sim.jobs, Examples.bai1Jobs); sim.job = 'MAIN'; },
      check() { const B = Lab.GEO.palette.cells.B, n = sim.blocks.filter(b => Math.hypot(b.x - B[0], b.y - B[1]) < 8).length; return [[n === 3, `Ô B có ${n}/3 vật xếp chồng (YC 2.1/1.2b)`], [sim.blocks.every(b => b.on !== 'tool'), 'Không còn vật trên nam châm']]; } },
    { id: 'bai2', name: 'Bài 2 · Giao tiếp robot và machine controller', ready: true, scene: 'bai2',
      steps: ['Tab Ladder: viết chương trình YC 1.1 (START/STOP băng tải, DI_11 → DO_1, cạnh lên DI_12 → DO_2 + DO_24, DI_24 reset).', 'Biên dịch & nạp, sang tab Control Panel nhấn START: băng tải chạy tới cảm biến thì dừng.', 'Dạy P000–P005 (gắp trên băng tải, điểm trung gian, thả lên mâm xoay) và viết job theo YC 1.2.', 'PLAY + START: robot chờ IN#1 ON và IN#2 OFF, gắp, thả, phát xung OT#3 100 ms.', 'Lấy vật khỏi mâm (Đặt lại cảnh, hoặc để trục C làm việc này ở Bài 3), bật I0 trên I/O Box để xóa DO_2.', 'Phần Ethernet (YC 2) ở mục ngay bên dưới.'],
      load() { loadPts(Examples.bai2Points); Object.assign(sim.jobs, Examples.bai2Jobs); sim.job = 'MAIN'; sim.ladderText = Examples.bai2Ladder; sim.ladder.load(sim.ladderText); ladEd.load(); },
      check() { const n = sim.blocks.filter(b => b.on === 'rotary').length; return [[sim.ladder.prog.rungs.length > 0, 'Đã nạp chương trình ladder'], [n > 0, `Có ${n} vật trên mâm xoay`], [!!sim.mem.DO_2, 'DO_2 báo mâm xoay có vật']]; } },
    { id: 'bai2e', name: 'Bài 2 · YC 2 — điều khiển robot qua Ethernet (MSG-SNDE)', ready: true, scene: 'bai2',
      steps: ['Gạt Mode Switch của bộ lập trình sang REMOTE: robot chỉ nhận servo / chạy job từ bên ngoài, nút START và SERVO ON READY trên pendant bị khóa.', 'Tab Ethernet: kiểm tra IP — MP3300 192.168.1.1, robot 192.168.1.11 (trạm 1); bảng kết nối 218IFD Cir-No 1 → 192.168.1.11 cổng 10040, UDP, BIN.', '“Soạn khung cho MSG-SNDE”: dựng khung Servo ON (command 0x83, instance 2, attribute 1, service 0x10, dữ liệu 1) — xem từng trường của header 32 byte và 18 word MW tương ứng; tạo khung chạy job (0x86) ở MW200.', 'Ladder YC 2.1: nhấn ROBOT ON (DI_3) lần 1 → servo ON, lần 2 → servo OFF (đổi dữ liệu MW116 giữa 1 và 2); bật I7 trên I/O Box (DI_31) → robot chạy job đang chọn. Lệnh gửi: (MSG-SNDE 16 2 1 1 MW100 18).', 'Theo dõi “Giám sát gói tin”: khung MP3300 → robot và khung trả lời. MSG1.STS / MSG1.AST cho biết robot nhận hay từ chối. Thử để robot ở PLAY để thấy lỗi 0x2080, đổi IP Cir-No 1 để thấy “không có trả lời”.', 'Ví dụ mẫu dùng job MAIN của Bài 2: nhấn START băng tải, ROBOT ON, rồi bật I7 — robot gắp vật đặt lên mâm xoay; bật I1 (DI_25) để xóa DO_2 cho vòng tiếp theo.'],
      load() { loadPts(Examples.bai2Points); Object.assign(sim.jobs, Examples.bai2Jobs); sim.job = 'MAIN'; sim.ladderText = Examples.bai2EthLadder; sim.ladder.load(sim.ladderText); ladEd.load(); },
      check() { const st = sim.net.stats[Lab.NET.mc] || {}, lad = sim.ladder.prog.rungs.some(r => r.outs.some(o => o.k === 'msgsnde'));
        return [[sim.mode === 'REMOTE', `Robot đang ở chế độ ${sim.mode}${sim.mode === 'REMOTE' ? '' : ' (cần REMOTE)'}`], [lad, 'Ladder có lệnh MSG-SNDE'], [(st[0x83] || 0) >= 2, `MP3300 đã bật/tắt servo thành công ${st[0x83] || 0} lần (cần ≥ 2: một lần ON, một lần OFF)`], [(st[0x86] || 0) >= 1, `MP3300 đã cho robot chạy job ${st[0x86] || 0} lần`]]; } },
    { id: 'bai3', name: 'Bài 3 · Điều khiển servo dùng machine controller', ready: true, scene: 'bai3',
      steps: ['Chuẩn bị cảnh: mâm xoay A1, trục ngang B1, trục đứng C1 nằm lệch và chưa về zero (số vàng trên HUD).', 'Tab Control Panel: bật Servo từng trục, JOG thử. Chưa về zero thì giới hạn mềm chưa có tác dụng — JOG quá xa sẽ chạm công tắc hành trình (OT).', 'Tab Motion: viết MPM001 về zero (ZRN [C1]0; trước rồi mới ZRN [B1]0 [A1]0;), nạp xuống MC. Ladder: DI_24 → (MSEE 1), đèn DO_24..26 báo từng trục về zero (YC 2.3).', 'JOG B1/C1 tới chỗ lấy vật trên mâm xoay và chỗ đặt lên băng tải, bấm “← vị trí trục” để ghi GL100, GL102, GL104, GL200, GL202.', 'Viết MPM002 theo YC 2.3 và ladder YC 1.3 (DI_2 bật/tắt servo, DO_16..18, DI_25 chạy/dừng, DI_26 tạm dừng, DI_31 reset alarm, DO_19 nhấp nháy khi alarm).', 'Robot chạy job Bài 2 (PLAY + START), nhấn START băng tải, bật I1: robot đặt vật lên mâm, mâm xoay 90°, trục C đưa vật về đầu băng tải — hệ luân chuyển kín.', 'Thử lỗi: đổi ZRN B1 trước C1, hoặc GL102 thấp hơn mặt vật → alarm; bật I7 (DI_31) để reset. MPM003 mẫu là YC 1.2 (mỗi lần DI-12 bật, mâm xoay 90°).'],
      load() { loadPts(Examples.bai2Points); Object.assign(sim.jobs, Examples.bai2Jobs); sim.job = 'MAIN'; sim.ladderText = Examples.bai3Ladder; sim.ladder.load(sim.ladderText); ladEd.load();
        for (const [n, t] of Object.entries(Examples.bai3Motion)) { sim.mpe.stop(+n, true); sim.mprogs[n] = t; sim.loadMotion(+n); } Object.assign(sim.mem, Examples.bai3Regs); curProg = 2; fillProgs(); motEd.load(); regTable(true); },
      check() { const A = sim.axes, h = ['A1', 'B1', 'C1'].filter(n => A[n].homed), alm = ['A1', 'B1', 'C1'].filter(n => A[n].alarm), palm = Object.keys(sim.mpe.progs).filter(k => sim.mpe.state(+k) === 'alarm');
        return [[sim.ladder.prog.rungs.some(r => r.outs.some(o => o.k === 'msee')), 'Ladder có lệnh gọi chương trình motion (MSEE)'], [h.length === 3, `Đã về zero ${h.length}/3 trục${h.length < 3 ? ' (thiếu ' + ['A1', 'B1', 'C1'].filter(n => !A[n].homed).join(', ') + ')' : ''}`], [sim.stats.toBelt >= 2, `Trục C đã đưa ${sim.stats.toBelt} vật từ mâm xoay về băng tải (cần ≥ 2)`], [!alm.length && !palm.length, alm.length || palm.length ? `Còn alarm: ${[...alm, ...palm.map(k => Motion.name(+k))].join(', ')}` : 'Không có alarm trục / chương trình']]; } },
    { id: 'bai4', name: 'Bài 4 · Giao tiếp robot và máy tính', ready: true, scene: 'bai1',
      steps: ['Gạt Mode Switch sang REMOTE. Tab Ethernet → “Ứng dụng máy tính”: IP 192.168.1.11, Port 10040, File Port 10041, nhấn Connect (máy tính gửi lệnh đọc trạng thái 0x72).', 'Basic control: Servo On (0x83 instance 2), Tool On (OUT#1 — nam châm), Go home (0x8B, xung 0). Robot Status giải nghĩa 2 word trạng thái.', 'Get Position (0x75 instance 101: X Y Z đơn vị µm, góc 0.0001°) và Get Joint (0x75 instance 1: xung → độ theo tỉ số S 34816/30, L 102400/90, U 51200/90, R B T 10204/30).', 'Set Position: Link Abs (0x8A instance 1 — nội suy khớp), Line Abs (instance 2 — đường thẳng), Line Inc (instance 3 — tăng dần). Ở home cổ tay thẳng (B = 0) là điểm kỳ dị: đi Link Abs tới X 200, Y 0, Z 150, Roll 180 trước rồi mới dùng lệnh thẳng / Incremental Position (DISTANCE, SPEED).', 'Calculate Forward Kinematic: tính X…Yaw từ J1…J6 trên máy tính và so với Get Position (lệch < 0.1 mm là đúng).', 'Console: tự lập trình gửi/nhận byte UDP (JavaScript thay cho C++/Qt), xem từng byte ở “Giám sát gói tin”. Bài tập: viết vòng lặp gắp vật A1 → B chỉ bằng lệnh Ethernet (Tool On = ghi I/O 1001).', 'Trao đổi dữ liệu với job của robot: F.readVar / F.writeVar đọc–ghi biến B, I, D, R (0x7A–0x7D); F.readP / F.writeP đọc–ghi biến vị trí P (0x7F) — máy tính tính toán điểm đích, ghi vào P050 rồi chạy job (0x87 chọn job, 0x86 START). Ví dụ đầy đủ: nút “Ví dụ camera (Bài 5)”.'],
      load() { netUI.loadCode(Examples.bai4Code); showTab('net'); },
      check() { const st = sim.net.stats[Lab.NET.pc] || {}, mv = (st[0x8A] || 0) + (st[0x8B] || 0), e = netUI.app.fkErr;
        return [[(st[0x72] || 0) >= 1, 'Máy tính đã kết nối và đọc trạng thái robot (0x72)'], [(st[0x83] || 0) >= 1, 'Đã bật servo từ máy tính (0x83)'], [mv >= 2, `Đã ra ${mv} lệnh di chuyển từ máy tính (0x8A / 0x8B, cần ≥ 2)`], [(st[0x75] || 0) >= 2, 'Đã đọc vị trí Descartes và vị trí khớp (0x75)'], [e != null && e < 0.1, e == null ? 'Chưa so sánh FK với Get Position' : `FK lệch ${e.toFixed(3)} mm so với Get Position`]]; } },
    { id: 'bai5', name: 'Bài 5 · Kết hợp vision và robot', ready: true, scene: 'bai5',
      steps: ['Chuẩn bị cảnh: 4 vật nằm lộn xộn trên palette, mỗi vật nghiêng một góc khác nhau. Camera treo phía trên nhìn thẳng xuống (khung hình là đường xanh trong cảnh 3D); khay đích 4 ô nằm cạnh robot, ngoài khung hình.', 'YC 1 · xử lý ảnh: tab Camera → Chụp ảnh. So sánh ảnh màu, ảnh nhị phân và kết quả; kéo ngưỡng độ bão hòa để thấy lúc vật tách tốt, lúc bị mất hoặc lẫn nền. Bảng cho tâm (u, v), góc nghiêng trong ảnh, diện tích và màu của từng vật.', 'YC 2 · hiệu chuẩn ảnh → robot: chọn một vật trong ảnh, JOG robot cho TCP chạm tâm mặt trên của vật (Z ≈ 28 mm), nhấn “Ghép vật đang chọn ↔ TCP”. Làm với ít nhất 3 vật (nên 4) ở các góc ảnh khác nhau, rồi đọc tỉ lệ mm/px, góc lắp camera và sai số RMS.', 'YC 3 · gắp bù góc: job phát xung OUT#14 để chụp, chờ IN#14, đọc B050 (số vật) và P050 (X, Y, Z, Rz). Tiếp cận phía trên P050, hạ xuống, bật nam châm, rồi đặt vào ô khay với Rz = 0 — vật nằm thẳng hàng. Dùng SFTON để dịch sang ô kế tiếp, lặp tới khi B050 = 0.', 'Nạp ví dụ mẫu (job MAIN, điểm khay P011/P012, độ lệch P009/P038/P039), gạt PLAY, SERVO ON READY, START. Chưa hiệu chuẩn thì camera trả B050 = 0 và robot dừng ngay.', 'Bài tập: (1) xếp theo màu — dùng B051 chọn ô khay; (2) chụp khi cánh tay đang che palette và xem kết quả sai thế nào; (3) hiệu chuẩn bằng 3 vật nằm sát nhau rồi so sai số ở mép ảnh; (4) nhập sai độ cao mặt vật Z 10 mm để thấy robot hụt vật hoặc va chạm; (5) nhấn “Xáo vật mới” và chạy lại không cần dạy lại điểm nào; (6) phương án “camera thường + máy tính”: tab Ethernet → Console → “Ví dụ camera (Bài 5)” — máy tính chụp ảnh, ghi tọa độ vật vào P050 bằng lệnh 0x7F rồi cho robot chạy job PCPICK (robot ở REMOTE). So sánh với cách camera ghi thẳng vào robot qua OUT#14/IN#14.'],
      load() {
        if (sim.scene !== 'bai5') setScene('bai5');
        loadPts(Examples.bai5Points); for (const [n, xyz] of Object.entries(Examples.bai5Offsets)) sim.P[n] = { xyz: xyz.slice(), q: null };
        Object.assign(sim.jobs, Examples.bai5Jobs); sim.job = 'MAIN'; sim.cursor = 0; codeEd.load();
        if (!sim.cam.cal) sim.log('Ví dụ mẫu không kèm hiệu chuẩn: vào tab Camera để ghép cặp điểm (hoặc bấm “Hiệu chuẩn mẫu”) trước khi chạy job', 'warn'); },
      check() { const r = sim.b5Result(), cal = sim.cam.cal;
        return [[sim.scene === 'bai5', 'Đang ở cảnh Bài 5 (camera)'], [!!cal && cal.rms < 1, cal ? `Đã hiệu chuẩn từ ${cal.n} cặp điểm, sai số RMS ${cal.rms.toFixed(2)} mm${cal.rms < 1 ? '' : ' (cần < 1 mm)'}` : 'Chưa hiệu chuẩn ảnh → robot'], [sim.camRt.count + (sim.camRt.pc || 0) >= 1, sim.camRt.pc ? `Máy tính đã chụp ${sim.camRt.pc} lần${sim.camRt.count ? `, robot kích chụp ${sim.camRt.count} lần` : ''}` : `Đã chụp ${sim.camRt.count} lần bằng tín hiệu kích từ robot (OUT#14)`],
          [r.inTray === r.total, `Khay có ${r.inTray}/${r.total} vật`], [r.inTray > 0 && r.aligned === r.inTray, r.inTray ? `${r.aligned}/${r.inTray} vật nằm thẳng hàng (lệch góc lớn nhất ${r.maxYaw.toFixed(1)}°, cần < 3°)` : 'Chưa có vật nào trong khay']]; } },
    { id: 'bai6', name: 'Bài 6 · Hai robot dùng chung vùng làm việc (khóa liên động)', ready: true, scene: 'bai6',
      steps: ['Chuẩn bị cảnh: robot 2 (YRC1000micro riêng, IP 192.168.1.12) đứng đối diện robot 1. Trạm đệm màu xanh trên palette là vùng chung; hộp trong suốt quanh nó là vùng giao thoa (xanh = trống, vàng = một robot trong hộp, đỏ = cả hai).', 'Tab Bộ lập trình: chọn “Robot 1 / Robot 2” để dạy điểm và viết job riêng cho từng robot (mỗi robot có Mode Switch, servo, E-STOP riêng). Tab Control Panel → khung “Hai robot”: xem dây nối interlock và chỉnh kích thước hộp giao thoa.', 'Dây nối: OUT#9–12 ↔ IN#9–12 giữa hai robot; OUT#16 tự bật khi TCP nằm trong hộp; IN#13 = cảm biến trạm đệm có vật. Robot 1 nhận vật từ băng tải (IN#1) như Bài 2.', 'Nạp ví dụ mẫu: R1 gắp vật trên băng tải đặt lên trạm đệm; R2 lấy vật xếp chồng ở khu xếp hàng. Bắt tay: robot muốn vào vùng chung bật OUT#9 rồi chờ IN#9 = OFF; R2 nhường khi cả hai cùng xin. Gạt cả hai robot sang PLAY, SERVO ON, START từng robot, rồi nhấn START băng tải trên Control Panel.', 'Kiểm tra kết quả: đủ 3 vật ở khu xếp hàng, không lần nào cả hai TCP cùng ở trong hộp, không va chạm.', 'Bài tập: (1) xóa dòng WAIT IN#(9)=OFF trong job R1 → hai robot va nhau, cả hai ALARM; (2) bật “Khóa cứng” rồi chạy lại để thấy robot tự chờ ở biên hộp; (3) tự thiết kế bắt tay REQ / GRANT / BUSY bằng OUT#9–11; (4) so sánh thời gian chu kỳ khi thu nhỏ hộp.'],
      load() {
        if (sim.scene !== 'bai6') setScene('bai6');
        const ld = (i, pts, jobs) => sim.withRobot(sim.robots[i], () => { sim.P[0] = { xyz: sim.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) sim.setP(+n, xyz); Object.assign(sim.jobs, jobs); sim.job = 'MAIN'; sim.cursor = 0; });
        ld(0, Examples.bai6Points1, Examples.bai6Jobs1); ld(1, Examples.bai6Points2, Examples.bai6Jobs2);
        sim.ladderText = Examples.bai6Ladder; sim.ladder.load(sim.ladderText); ladEd.load(); codeEd.load(); },
      check() { const ot = Lab.B6.out, n = sim.blocks.filter(b => b.on !== 'tool' && Math.hypot(b.x - ot[0], b.y - ot[1]) < 15).length, Z = sim.zstat;
        return [[sim.multi, 'Đang ở cảnh Bài 6 (hai robot)'], [n >= 3, `Khu xếp hàng có ${n}/3 vật${sim.b6Cycle() != null ? ` · chu kỳ trung bình ${sim.b6Cycle().toFixed(2)} s/vật (so sánh khi đổi kích thước hộp giao thoa)` : ''}`], [Z.both === 0, Z.both ? `${Z.both} lần cả hai robot cùng ở trong vùng giao thoa` : 'Không lần nào cả hai robot cùng ở trong vùng giao thoa'], [Z.collisions === 0, Z.collisions ? `${Z.collisions} lần va chạm giữa hai robot` : `Không va chạm (khoảng hở nhỏ nhất ${isFinite(Z.minD) ? Z.minD.toFixed(0) + ' mm' : '—'})`]]; } },
    { id: 'bai7', name: 'Bài 7 · Chẩn đoán sự cố (bài thực tế mới)', ready: true, scene: 'bai2',
      steps: ['Tình huống ngoài xưởng: dây chuyền Bài 2 (băng tải → robot → mâm xoay) đang chạy tốt thì dừng giữa chừng. Kỹ thuật viên phải tìm ra nguyên nhân trước khi sửa — không đoán mò, không thay linh kiện bừa bãi.', 'Nhấn “Gài lỗi ngẫu nhiên” bên dưới: mô phỏng chuẩn bị cảnh Bài 2, nạp sẵn job MAIN và ladder mẫu (đã chạy đúng), rồi gài ngầm MỘT lỗi phần cứng (cảm biến, dây nối, biến tần, nam châm…).', 'Vận hành như bình thường: gạt PLAY, SERVO ON READY, START robot; tab Control Panel nhấn START băng tải. Quan sát xem chu trình dừng ở bước nào.', 'Khoanh vùng bằng dữ liệu: bit DI/DO trên tab Control Panel, màn hình IN/OUT của bộ lập trình, dòng job đang chờ, đèn LED trên thân cảm biến quang. Rồi dùng đồng hồ đo điện áp ở hai đầu từng dây nghi ngờ (chế độ MAX giữ được xung ngắn).', 'Nộp chẩn đoán. Điểm: 100 − 15 mỗi lần nộp sai − 2 mỗi lần đo quá 8 lần. Đúng rồi thì đọc giải thích, nhấn “Sửa lỗi”, rồi kiểm chứng: “Đặt lại cảnh”, bật/tắt I0 trên I/O Box để xóa DO_2, chạy lại tới khi robot đặt được vật lên mâm.', 'Bài tập: (1) viết vào báo cáo trình tự khoanh vùng của bạn; (2) làm lại với lỗi khác cho tới khi gặp đủ 8 loại; (3) cho hệ thống tự báo lỗi bằng ladder “watchdog” (nút “Thêm ladder tự giám sát” bên dưới, 3 đèn Q5–Q7): thử với từng lỗi, ghi lại đèn nào sáng — 7/8 lỗi được phát hiện; lỗi còn lại vì sao không thể phát hiện bằng ladder, và cần thêm gì (gợi ý: đèn phản hồi ngay cạnh nút START)?'],
      load() { LABS.find(l => l.id === 'bai2').load(); },
      check() { return faultUI.checks(); } },
    { id: 'bai8', name: 'Bài 8 · Xếp pallet từ băng tải (bài thực tế mới)', ready: true, scene: 'bai8',
      steps: ['Tình huống: cuối dây chuyền, sản phẩm đi ra trên băng tải phải được xếp lên pallet 2×3 để đóng gói. Máy cấp phôi (phễu vàng ở đầu băng tải) thả lần lượt 6 vật; tấm pallet gỗ có 6 ô đánh số 1…6 nằm trên palette.', 'Ladder: dùng lại YC 1.1 của Bài 2 (START/STOP băng tải, DI_11 dừng băng tải và báo robot qua DO_1 → IN#1). Máy cấp phôi tự thả vật khi đầu băng tải trống và băng tải đang chạy.', 'Chỉ dạy MỘT ô (P011 phía trên, P012 đặt vào ô 1) và các độ lệch: P039 = bước sang cột (+40 mm X), P037 = xuống hàng mới (−80 X, +50 Y), P038 = 0. Không dạy 6 ô riêng lẻ — ngoài xưởng pallet thường có hàng chục ô.', 'Job: vòng lặp đếm B020 (số vật) và B021 (cột 0…2). Mỗi vòng: WAIT IN#(1), gắp ở P002, SFTON P040, đặt ở P011/P012, SFTOF, rồi ADD P040 P039 hoặc khi hết hàng SET B021 0 + ADD P040 P037. Gắp đúng tâm vật (vật dừng ở y ≈ −58 mm) để đặt không lệch.', 'Đo năng suất: HUD hiện số ô đúng và thời gian chu kỳ trung bình (giữa vật đầu và vật cuối). Mục tiêu < 3 s/vật: tăng VJ/V ở đoạn không tải, giảm TIMER, rút ngắn độ cao tiếp cận. Ví dụ mẫu đạt ≈ 2 s/vật.', 'Bài tập: (1) đổi dấu P039 hoặc quên ADD P040 P037 để thấy vật đặt sai / va chạm; (2) chọn “2 tầng · 12 vật” ở ô bên dưới rồi sửa job để xếp thêm tầng thứ hai: xong tầng 1 (B020 = 6) thì đưa độ lệch về ô 1 và cộng P036 = (0, 0, 20) để nâng lên đúng một chiều cao vật, dừng khi B020 = 12; (3) chọn “Vị trí pallet: bị đặt lệch” ở ô bên dưới — job cũ đặt sai cả 6 ô; chỉ dạy lại P011/P012 cho ô 1 (TCP chạm tâm ô 1 mới) là 5 ô còn lại tự đúng vì P039/P037 là độ lệch tương đối. Ngoài xưởng đổi pallet / đổi đồ gá chỉ mất vài phút nhờ cách dạy này; (4) chọn “Bị xoay 8°”: chỉ dạy lại ô 1 là chưa đủ vì P039/P037 vẫn theo trục đế — vào Bộ lập trình → ROBOT → USER COORDINATE dạy khung USER#1 theo mép pallet (ORG = tâm ô 1, XX = tâm ô 3, XY = tâm ô 4, TÍNH KHUNG), dạy lại P011/P012 (xoay thêm trục T 8° để vật nằm thẳng theo ô) rồi đổi SFTON P040 thành SFTON P040 UF#(1).'],
      load() { loadPts(Examples.bai8Points); for (const [n, xyz] of Object.entries(Examples.bai8Offsets)) sim.P[n] = { xyz: xyz.slice(), q: null }; Object.assign(sim.jobs, Examples.bai8Jobs); sim.job = 'MAIN'; sim.ladderText = Examples.bai8Ladder; sim.ladder.load(sim.ladderText); ladEd.load(); },
      check() { const r = sim.b8Result(); return [[sim.scene === 'bai8', 'Đang ở cảnh Bài 8 (xếp pallet)'], [r.ok === r.total, `Pallet có ${r.ok}/${r.total} ô đúng vị trí (sai lệch ≤ 4 mm)${r.filled > r.ok ? ` · ${r.filled - r.ok} ô lệch` : ''}`], [r.stray === 0, r.stray ? `${r.stray} vật nằm ngoài ô` : 'Không có vật nằm sai chỗ'], [r.cycle != null && r.cycle < r.target, r.cycle == null ? 'Chưa đo được chu kỳ (cần ít nhất 2 vật vào đúng ô)' : `Chu kỳ trung bình ${r.cycle.toFixed(2)} s/vật (mục tiêu < ${r.target} s)`], [!sim.alarms.length, sim.alarms.length ? 'Có alarm — xem nhật ký' : 'Không alarm']]; } },
  ];
  function loadPts(pts) { sim.P[0] = { xyz: sim.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, xyz] of Object.entries(pts)) sim.setP(+n, xyz); }
  const lp = $('pane-labs');
  lp.innerHTML = `<p class="note">Mỗi bài có cảnh chuẩn bị sẵn. “Nạp ví dụ mẫu” ghi đè các điểm P và job cùng tên — hãy tự làm trước rồi mới đối chiếu.</p>` + LABS.map(l => `<section class="lab"><h3>${esc(l.name)} ${l.ready ? '' : '<span class="badge soon">đang phát triển</span>'}</h3><ol>${l.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="row2"><button data-scene="${l.scene}">Chuẩn bị cảnh</button>${l.load ? `<button data-load="${l.id}">Nạp ví dụ mẫu</button>` : ''}${l.check ? `<button data-check="${l.id}" class="pri">Kiểm tra kết quả</button>` : ''}</div><div class="check" id="chk-${l.id}"></div></section>`).join('');
  // Bài 7: khung chẩn đoán sự cố đặt trong mục của bài (trước ô kết quả kiểm tra)
  const fhost = document.createElement('div'); $('chk-bai7').before(fhost);
  const addMonitor = () => {   // Bài 7 · bài tập 3: nối thêm các rung watchdog vào ladder đang nạp (không nhân đôi)
    if (sim.ladderText.includes('tu giam sat (watchdog)')) return 'Ladder đã có phần tự giám sát.';
    const t = (sim.ladderText.trim() ? sim.ladderText.replace(/\s+$/, '') + '\n' : '') + Examples.bai7Monitor, r = sim.ladder.load(t);
    if (r.errors.length) return `Ladder hiện tại có lỗi ở dòng ${r.errors[0].line} — sửa trước rồi thêm.`;
    sim.ladderText = t; ladEd.load(); sim.log('Bài 7: đã thêm 3 rung tự giám sát (đèn Q5–Q7 trên I/O Box) vào ladder và nạp xuống MC', 'ok');
    return 'Đã thêm và nạp — xem tab Ladder (cuối chương trình) và đèn Q5–Q7 ở tab Control Panel.';
  };
  const faultUI = FaultUI.mount(fhost, sim, { esc, addMonitor, prepare: () => { setScene('bai2'); LABS.find(l => l.id === 'bai2').load(); fillJobs(); codeEd.load(); } });
  lp.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || fhost.contains(b)) return;
    if (b.dataset.scene) setScene(b.dataset.scene);
    if (b.dataset.load) { misUI.markExample(); LABS.find(l => l.id === b.dataset.load).load(); sim.log(`Đã nạp ví dụ mẫu ${b.dataset.load}`, 'ok'); }
    if (b.dataset.check) { const r = LABS.find(l => l.id === b.dataset.check).check(); $('chk-' + b.dataset.check).innerHTML = r.map(([ok, t]) => `<div class="${ok ? 'p' : 'f'}">${ok ? '✔' : '✘'} ${esc(t)}</div>`).join(''); }
  });
  // Bài 8: chọn số tầng pallet (bài tập 2) — đổi số tầng thì sắp lại cảnh Bài 8
  const b8host = document.createElement('div'); b8host.className = 'row2'; b8host.style.marginTop = '6px';
  b8host.innerHTML = `<label class="sel">Số tầng pallet <select id="b8Layers" aria-label="Số tầng pallet của Bài 8"><option value="1">1 tầng · 6 vật</option><option value="2">2 tầng · 12 vật</option></select></label><label class="sel">Vị trí pallet <select id="b8Shift" aria-label="Vị trí tấm pallet của Bài 8"><option value="0,0">Chuẩn</option><option value="12,-8">Bị đặt lệch (+12, −8 mm)</option><option value="0,0,8">Bị xoay 8° (cần khung USER#1)</option></select></label>`;
  $('chk-bai8').before(b8host); $('b8Layers').value = String(sim.b8layers); $('b8Shift').value = sim.b8shift.join(',');
  $('b8Layers').addEventListener('change', e => { sim.b8layers = +e.target.value; sim.log(`Bài 8: pallet ${sim.b8layers} tầng (${sim.b8n()} vật)`, 'ok'); if (sim.scene === 'bai8') setScene('bai8'); });
  $('b8Shift').addEventListener('change', e => { sim.b8shift = e.target.value.split(',').map(Number); sim.log(sim.b8shift[2] ? `Bài 8: tấm pallet bị xoay ${sim.b8shift[2]}° — dạy khung USER#1 theo mép pallet, dạy lại P011/P012 và dùng SFTON P040 UF#(1)` : sim.b8shift[0] || sim.b8shift[1] ? `Bài 8: tấm pallet bị đặt lệch ${sim.b8shift[0] > 0 ? '+' : ''}${sim.b8shift[0]} mm theo X, ${sim.b8shift[1]} mm theo Y — dạy lại ô 1 (P011/P012)` : 'Bài 8: tấm pallet về vị trí chuẩn', 'ok'); if (sim.scene === 'bai8') setScene('bai8'); });
  // ---------------- chế độ nhiệm vụ, báo cáo, tệp dự án ----------------
  const MLAB = { m1: 'bai1', m2: 'bai2', m2e: 'bai2e', m3: 'bai3', m4: 'bai4', m5: 'bai5', m5pc: 'bai5', m6: 'bai6', m7: 'bai7', m8: 'bai8' };
  const labNow = () => { const t = misUI && misUI.tracker; return LABS.find(l => t && t.m && l.id === MLAB[t.id]) || LABS.find(l => l.scene === sim.scene && l.check); };
  let misUI = null;
  misUI = MissionUI.mount(lp, $('msBanner'), sim, { esc, setScene: s => setScene(s),
    ctx: () => ({ fkErr: netUI.app.fkErr }),
    checks: () => { const l = labNow(); try { return l && l.check ? l.check() : []; } catch (e) { return []; } },
    onStart: () => { netUI.app.fkErr = null; },
    afterLoad: s => { $('sceneSel').value = s; $('b8Layers').value = String(sim.b8layers); $('b8Shift').value = sim.b8shift.join(','); if (!sim.P[0]) sim.P[0] = { xyz: sim.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; fillJobs(); codeEd.load(); ladEd.load(); fillProgs(); motEd.load(); regTable(true); } });
  const SCENE_NAME = { bai8: 'Bài 8 (xếp pallet 2×3 từ băng tải, máy cấp phôi)', bai1: 'Bài 1 (palette) — dùng chung cho Bài 4', bai2: 'Bài 2 (băng tải, mâm xoay) — dùng chung cho Bài 7', bai3: 'Bài 3 (servo A1/B1/C1, các trục chưa về zero)', bai5: 'Bài 5 (camera nhìn xuống palette, vật nằm ngẫu nhiên)', bai6: 'Bài 6 (hai robot, vùng làm việc chung)' };
  function setScene(s) { sim.setScene(s); $('sceneSel').value = s; sim.log(`Cảnh: ${SCENE_NAME[s] || s}`); }
  $('sceneSel').addEventListener('change', e => setScene(e.target.value));
  $('btnReset').addEventListener('click', () => { const snap = sim.snapshot(), sc = sim.scene, f = sim.fault; sim.reset(sc); sim.restore(snap); if (f && sc === 'bai2') sim.fault = f; });   // giữ lỗi Bài 7 đang chẩn đoán
  $('btnKeys').addEventListener('click', () => $('dlgKeys').showModal());

  // ---------------- nhật ký ----------------
  const logEl = $('log');
  const fmtT = t => { const s = Math.floor(t); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  sim.on(e => {
    const li = document.createElement('li'); li.className = e.level; li.innerHTML = `<time>${fmtT(e.t)}</time>${esc(e.msg)}`; logEl.prepend(li);
    while (logEl.children.length > 300) logEl.lastChild.remove();
    if (e.level === 'err' && !$('pane-log').classList.contains('on')) $('logBadge').className = 'err';
  });
  sim.logs.forEach(e => { const li = document.createElement('li'); li.className = e.level; li.innerHTML = `<time>${fmtT(e.t)}</time>${esc(e.msg)}`; logEl.prepend(li); });
  $('logClear').addEventListener('click', () => { logEl.innerHTML = ''; });

  // ---------------- bàn phím ----------------
  const JOGK = { q: [0, 1], a: [0, -1], w: [1, 1], s: [1, -1], e: [2, 1], d: [2, -1], r: [3, 1], f: [3, -1], t: [4, 1], g: [4, -1], y: [5, 1], h: [5, -1] };
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  // Space trên một nút đang được chọn bằng bàn phím (Tab) = bấm nút đó; nút vừa bấm bằng chuột thì Space vẫn là Enable
  // (không dùng :focus-visible vì Chrome bật nó ngay khi có phím bấm — ghi nhớ cách focus tới: chuột hay phím Tab / mũi tên)
  let navByKey = false;
  window.addEventListener('pointerdown', () => { navByKey = false; }, true);
  window.addEventListener('keydown', e => { if (/^(Tab|Arrow\w+|Home|End)$/.test(e.key)) navByKey = true; }, true);
  const kbFocus = e => navByKey && e.target && e.target.matches && e.target.matches('button, summary, [tabindex], a[href]');
  window.addEventListener('keydown', e => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;                    // đang mở hộp thoại: Esc đóng hộp thoại, không phải E-STOP
    if ((e.key === ' ' || e.key === 'Enter') && kbFocus(e)) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (!e.repeat) sim.setEnable(1); return; }
    if (e.key === 'Shift') { sim.highSpeed = true; return; }
    if (e.repeat) return;
    if (JOGK[k]) { sim.jogPress(...JOGK[k]); return; }
    if (k === 'c') pend.key('COORD');
    else if (k === '+' || k === '=') pend.key('FAST');
    else if (k === '-') pend.key('SLOW');
    else if (e.key === 'Escape') sim.setEstop(!sim.estop);
  });
  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === ' ') { if (!typing(e) && sim.enable) { sim.setEnable(0); pend.setEnableLatched(false); } return; }
    if (e.key === 'Shift') { sim.highSpeed = false; return; }
    if (JOGK[k]) sim.jogRelease(...JOGK[k]);
  });
  window.addEventListener('blur', () => { sim.jogs.clear(); sim.highSpeed = false; });

  // ---------------- vòng lặp ----------------
  let last = performance.now(), acc = 0, uiT = 0, saveT = 0, lastSave = '';
  let viewVisible = true;
  try { new IntersectionObserver(es => { viewVisible = es[0].isIntersecting; }, { threshold: 0.02 }).observe($('view')); } catch (e) { /* trình duyệt cũ: luôn vẽ */ }
  // độ phân giải tự thích nghi: máy yếu (khung hình > 40 ms liên tục) thì giảm số điểm ảnh vẽ 3D, máy khỏe thì tăng lại
  let ema = 16, slow = 0, fast = 0, cap = 1, sinceUp = 99;
  function adapt(dt) {
    ema += (dt * 1000 - ema) * 0.1; sinceUp += dt;
    if (ema > 40) { slow += dt; fast = 0; } else if (ema < 22) { fast += dt; slow = 0; } else { slow = fast = 0; }
    if (slow > 2 && R.scale <= 0.5 && R.shadow.on) {   // đã ở độ phân giải thấp nhất mà vẫn chậm: tắt bóng đổ
      R.shadow.on = view.shadow = false; $('tgShadow').classList.remove('on'); $('tgShadow').setAttribute('aria-pressed', false); slow = 0; ema = 30;
      sim.log('Máy đang chậm: đã tắt bóng đổ để cảnh 3D mượt hơn (bật lại bằng nút “Bóng”)', 'warn');
    } else if (slow > 2 && R.scale > 0.5) { if (sinceUp < 10) cap = R.scale - 0.25; R.scale = Math.max(0.5, R.scale - 0.25); slow = 0; ema = 30; }   // vừa tăng đã chậm lại → không tăng lên mức đó nữa
    else if (fast > 5 && R.scale < cap) { R.scale = Math.min(cap, R.scale + 0.25); fast = 0; sinceUp = 0; }
  }
  function frame(now) {
    let dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
    while (acc >= 0.01) { sim.step(0.01); faultUI.sample(); acc -= 0.01; }
    plotUI.tick(dt);   // Bài 7: đồng hồ đo lấy mẫu mỗi bước (bắt được xung 0,1 s)
    if (R) {
      if (camAnim) { camAnim.t = Math.min(1, camAnim.t + dt * 1.8); const u = camAnim.t * camAnim.t * (3 - 2 * camAnim.t), f = camAnim.from, t = camAnim.to; R.cam.target = f.target.map((v, i) => v + (t.target[i] - v) * u); for (const k of ['dist', 'yaw', 'pitch']) R.cam[k] = f[k] + (t[k] - f[k]) * u; if (camAnim.t >= 1) camAnim = null; }
      if (view.trail) { const p = sim.tcpPose().p, L = view.trailPts[view.trailPts.length - 1]; if (!L || Math.hypot(p[0] - L[0], p[1] - L[1], p[2] - L[2]) > 2) { view.trailPts.push(p); if (view.trailPts.length > 1500) view.trailPts.shift(); } }
      // khung 3D bị cuộn khuất (điện thoại) hoặc tab ẩn: không vẽ, mô phỏng vẫn chạy
      if (viewVisible) { Scene3D.update(R, S3, sim, view); R.render(); tags(); adapt(dt); }
    }
    uiT += dt;
    if (uiT > 0.1) {
      uiT = 0; hud(); rselRefresh(); pend.refresh(); misUI.tick(0.1);
      if ($('pane-panel').classList.contains('on')) panelRefresh();
      if ($('pane-ladder').classList.contains('on')) ladderSvg();
      if ($('pane-motion').classList.contains('on')) motionRefresh();
      if ($('pane-net').classList.contains('on')) netUI.refresh(0.1);
      if ($('pane-cam').classList.contains('on')) camUI.refresh(0.1);
      if ($('pane-labs').classList.contains('on')) faultUI.refresh();
      if ($('pane-log').classList.contains('on')) plotUI.refresh();
      if ($('pane-code').classList.contains('on')) { fillJobs(); const c = sim.runner.current; if (c && c.job === sim.job && sim.runner.state !== 'idle') codeEd.mark(c.src, 'x'); else codeEd.mark(null); }
    }
    saveT += dt;
    if (saveT > 2) { saveT = 0; try { const s = JSON.stringify({ ...sim.snapshot(), scene: sim.scene }); if (s !== lastSave) { localStorage.setItem(STORE, s); lastSave = s; } } catch (e) { /* bỏ qua */ } }
    requestAnimationFrame(frame);
  }
  ladEd.load(); if (sim.ladderText.trim()) sim.ladder.load(sim.ladderText);
  requestAnimationFrame(frame);
  window.__sim = sim; window.__R = R; // tiện cho kiểm thử
}
