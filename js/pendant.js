// pendant.js — Bộ lập trình cầm tay (programming pendant) YRC1000micro dạng tương tác
const Pendant = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = (n, w = 4) => String(n).padStart(w, '0');
  const MENUS = {
    JOB: [['job', 'JOB'], ['jobsel', 'SELECT JOB'], ['jobnew', 'CREATE NEW JOB']],
    VARIABLE: [['pvar', 'POSITION (P)'], ['bvar', 'BYTE (B)'], ['ivar', 'INTEGER (I)'], ['dvar', 'DOUBLE (D)'], ['rvar', 'REAL (R)']],
    'IN/OUT': [['in', 'GENERAL INPUT'], ['out', 'GENERAL OUTPUT']],
    ROBOT: [['curpos', 'CURRENT POS'], ['home', 'WORK HOME POS'], ['uframe', 'USER COORDINATE']],
    SYSTEM: [['alarm', 'ALARM'], ['about', 'VERSION']],
  };
  const INFORM_LIST = {
    'IN/OUT': ['DOUT OT#(1) ON', 'DOUT OT#(1) OFF', 'PULSE OT#(5) T=1.000', 'DIN B000 IN#(5)', 'WAIT IN#(5)=ON T=10.000', 'WAIT IN#(5)=ON'],
    CONTROL: ['NOP', 'END', 'TIMER T=1.000', '*LB1', 'JUMP *LB1', 'JUMP *LB1 IF IN#(5)=ON', 'CALL JOB:PICK-A1', 'CALL JOB:PICK-A1 IF IN#(5)=ON', 'RET', 'IF ( IN#(5)=ON ) THEN', 'ELSEIF ( IN#(6)=ON ) THEN', 'ELSE', 'ENDIF', 'WHILE ( B000<3 )', 'ENDWHILE', 'PAUSE', "' ghi chu"],
    MOTION: ['MOVJ P{N} VJ=10.00', 'MOVL P{N} V=50.0', 'MOVC P{N} V=50.0', 'MOVS P{N} V=50.0', 'SPEED VJ=20.00', 'SFTON P020', 'SFTOF', 'IMOV P009 V=50.0', 'IMOV P009 V=50.0 TF'],
    ARITH: ['SET B000 0', 'ADD B000 1', 'SUB B000 1', 'INC B000', 'DEC B000', 'AND B000 B001', 'OR B000 B001', 'SET P004 P005', 'ADD P010 P011', 'GETE D000 P001 (3)', 'SETE P001 (3) D000'],
  };
  const IN_DESC = { 1: 'MC DO_1 · có vật trên băng tải', 2: 'MC DO_2 · mâm xoay có vật', 3: 'MC DO_3', 4: 'MC DO_4', 5: 'Control Panel I4', 6: 'Control Panel I5', 7: 'Control Panel I6', 8: 'Control Panel I7' };
  const OUT_DESC = { 1: 'Nam châm (dụng cụ)', 2: '—', 3: 'MC DI_12 · đã thả vật', 4: '—', 5: 'Đèn Q4', 6: 'Đèn Q5', 7: 'Đèn Q6', 8: 'Đèn Q7' };
  // Bài 6: dây interlock giữa hai robot
  const ioDesc = (sim, isIn, n) => {
    if (n === 14 && sim.scene === 'bai5') return isIn ? 'Camera xử lý xong (kết quả ở B050 / P050)' : 'Kích chụp camera (cạnh lên)';
    if (n > 8) return isIn ? (n === 13 ? 'Cảm biến trạm đệm (có vật)' : n === 16 ? 'Robot kia trong vùng giao thoa' : n <= 12 ? `← OUT#${n} robot kia` : '—')
      : (n === 16 ? 'TCP trong vùng giao thoa (tự động)' : n <= 12 ? `→ IN#${n} robot kia` : '—');
    if (sim.cur && sim.cur.idx === 1) return isIn ? '—' : n === 1 ? 'Nam châm (dụng cụ)' : '—';
    return (isIn ? IN_DESC : OUT_DESC)[n];
  };
  const ioList = sim => sim.multi ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16] : sim.scene === 'bai5' ? [1, 2, 3, 4, 5, 6, 7, 8, 14] : [1, 2, 3, 4, 5, 6, 7, 8];

  function mount(el, sim) {
    const ui = { menu: 'JOB', view: 'job', area: 'gen', pN: 0, bN: 0, ioCur: 0, selCur: 0, pending: null, shift: false, informOpen: false, last: '', lastCursor: -1, newName: '' };
    el.innerHTML = `
    <div class="pend" id="pend">
      <div class="toprow">
        <div class="modesw" title="Mode Switch: chọn chế độ vận hành"><div class="knob" id="knob"></div>
          <div class="lbls"><button data-mode="REMOTE">REMOTE</button><button data-mode="PLAY">PLAY</button><button data-mode="TEACH">TEACH</button></div></div>
        <div class="bigbtns">
          <button class="bb start" id="kSTART" title="START: chạy chương trình (chế độ PLAY)">START</button>
          <button class="bb hold" id="kHOLD" title="HOLD: tạm dừng">HOLD</button>
          <button class="estop" id="kESTOP" title="EMERGENCY STOP — bấm lần nữa để xoay nhả">EMERGENCY<br>STOP</button>
        </div>
      </div>
      <div class="screen">
        <div class="sbar" id="sbar"></div>
        <div class="smain" id="smain"><div class="mmenu" id="mmenu"></div><div class="gen" id="gen"></div></div>
        <div><div class="buf" id="bufRow"><span>▸</span><input id="buf" aria-label="Dòng đệm của bộ lập trình (gõ lệnh INFORM)" spellcheck="false" autocomplete="off" placeholder="dòng đệm (buffer line)"></div><div class="hmsg" id="hmsg"></div></div>
      </div>
      <div class="keys2">
        <div class="kgrid" id="kgrid"></div>
        <div class="axis" id="axis"></div>
      </div>
      <button class="enable" id="kEN" title="Enable Switch: giữ nhẹ để bật servo. Bấm nhanh = khóa giữ (cho chuột). Shift+bấm = ấn mạnh.">ENABLE SWITCH</button>
      <div class="inform" id="inform" hidden></div>
    </div>
    <p class="legend">Mẹo: bấm nhanh <b>ENABLE</b> để khóa ở vị trí giữ nhẹ (khi dùng chuột), hoặc giữ phím <kbd>Space</kbd>. SHIFT và INTERLOCK là phím khóa: bấm một lần để kích hoạt cho tổ hợp phím.</p>`;
    const $ = id => el.querySelector('#' + id);
    const keys = [
      ['SELECT'], ['CANCEL'], ['MAIN MENU', 'MAIN<br>MENU'], ['AREA'],
      ['UP', '▲'], ['DOWN', '▼'], ['PAGE'], ['DIRECT OPEN', 'DIRECT<br>OPEN'],
      ['SHIFT'], ['INTERLOCK', 'INTER<br>LOCK'], ['COORD'], ['SERVO', 'SERVO ON<br>READY', 'green'],
      ['FAST', 'FAST<small>tốc độ +</small>'], ['SLOW', 'SLOW<small>tốc độ −</small>'], ['HIGH', 'HIGH<br>SPEED'], ['INFORM', 'INFORM<br>LIST'],
      ['TEST', 'TEST<br>START', 'blue'], ['BWD'], ['FWD'], ['DELETE'],
      ['INSERT'], ['MODIFY'], ['ENTER', 'ENTER', 'wide'],
    ];
    $('kgrid').innerHTML = keys.map(([k, l, c]) => `<button class="k ${c || ''}" data-k="${k}">${l || k}</button>`).join('');
    $('axis').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<button class="k" data-ax="${i}" data-d="-1"></button><button class="k" data-ax="${i}" data-d="1"></button>`).join('');
    const buf = $('buf');
    buf.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); key('ENTER'); } e.stopPropagation(); });

    // ---- giữ nút (pointer) ----
    const hold = (btn, down, up) => {
      btn.addEventListener('pointerdown', e => { e.preventDefault(); btn.setPointerCapture(e.pointerId); btn.classList.add('down'); down(e); });
      const end = e => { if (!btn.classList.contains('down')) return; btn.classList.remove('down'); up(e); };
      btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end); btn.addEventListener('lostpointercapture', end);
      // bàn phím: giữ Space / Enter khi nút đang được chọn bằng Tab = giữ nút
      btn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); btn.classList.add('down'); down(e); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } });
      btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); end(e); } });
      btn.addEventListener('blur', end);
    };
    el.querySelectorAll('[data-ax]').forEach(b => hold(b, () => sim.jogPress(+b.dataset.ax, +b.dataset.d), () => sim.jogRelease(+b.dataset.ax, +b.dataset.d)));
    el.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k;
      if (k === 'FWD' || k === 'BWD') hold(b, () => { if (ui.view === 'home') { sim.goHome(); return; } if (ui.view === 'pvar' && k === 'FWD') { const P = sim.P[ui.pN]; if (P) sim.stepTo(P); else msg('Điểm chưa được dạy'); return; } sim.stepMove(k === 'FWD' ? 1 : -1); }, () => sim.releaseStep());
      else if (k === 'TEST') hold(b, () => { sim.interlock = ui.interlock; sim.setTest(true); }, () => sim.setTest(false));
      else if (k === 'HIGH') hold(b, () => { sim.highSpeed = true; }, () => { sim.highSpeed = false; });
      else b.addEventListener('click', () => key(k));
    });
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => sim.setMode(b.dataset.mode)));
    $('kSTART').addEventListener('click', () => sim.start());
    $('kHOLD').addEventListener('click', () => sim.hold());
    $('kESTOP').addEventListener('click', () => sim.setEstop(!sim.estop));
    // Enable switch: giữ thật hoặc bấm nhanh để khóa
    const en = $('kEN'); let enT = 0, enLatched = false;
    en.addEventListener('pointerdown', e => {
      e.preventDefault(); en.setPointerCapture(e.pointerId);
      if (e.shiftKey || e.button === 2) { enLatched = false; sim.setEnable(2); return; }
      if (enLatched) { enLatched = false; sim.setEnable(0); enT = -1; return; }
      enT = performance.now(); sim.setEnable(1);
    });
    en.addEventListener('contextmenu', e => e.preventDefault());
    en.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { enLatched = false; sim.setEnable(e.shiftKey ? 2 : 1); } } });
    en.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); sim.setEnable(0); } });
    en.addEventListener('blur', () => { if (!enLatched && sim.enable) sim.setEnable(0); });
    const enUp = () => { if (sim.enable === 2) { sim.setEnable(0); return; } if (enT < 0) return; if (performance.now() - enT < 350) { enLatched = true; } else sim.setEnable(0); enT = -1; };
    en.addEventListener('pointerup', enUp); en.addEventListener('pointercancel', enUp);
    const api = { setEnableLatched: v => { enLatched = v; } };

    // ---- màn hình: chọn menu ----
    $('mmenu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.menu = b.dataset.m; ui.view = MENUS[ui.menu][0][0]; ui.area = 'gen'; ui.last = ''; });
    $('gen').addEventListener('click', e => {
      const t = e.target.closest('[data-v],[data-ln],[data-job],[data-io],[data-act],[data-pn]'); if (!t) return;
      if (t.dataset.v) { ui.view = t.dataset.v; ui.last = ''; }
      else if (t.dataset.ln !== undefined) { sim.cursor = +t.dataset.ln; }
      else if (t.dataset.job) { sim.job = t.dataset.job; sim.cursor = 0; ui.view = 'job'; msg(`Đã chọn job ${sim.job}`); }
      else if (t.dataset.io !== undefined) { ui.ioCur = +t.dataset.io; if (ui.interlock && ui.view === 'out') toggleOut(); }
      else if (t.dataset.act === 'reset') sim.resetAlarm();
      else if (t.dataset.act === 'clearp') { sim.clearP(ui.pN); }
      else if (/^uf-/.test(t.dataset.act)) ufAct(t.dataset.act);
      else if (t.dataset.act === 'newjob') createJob();
      ui.last = '';
    });
    $('gen').addEventListener('input', e => { if (e.target.id === 'newName') ui.newName = e.target.value.toUpperCase(); });

    let hmsg = { text: '', level: 'info' };
    const msg = (text, level = 'info') => { hmsg = { text, level }; };
    sim.on(e => { hmsg = { text: e.msg, level: e.level }; });

    function toggleOut() { const n = ioList(sim)[ui.ioCur] || 1; if (n === 16) return msg('OUT#16 do chức năng vùng giao thoa tự bật/tắt'); sim.setOut(n, sim.out[n] ? 0 : 1); msg(`OUT#${n} = ${sim.out[n] ? 'ON' : 'OFF'}`); }
    // dạy khung người dùng USER#1 bằng 3 điểm (ORG, XX, XY) như YRC thật
    function ufAct(a) {
      if (sim.cur && sim.cur.idx !== 0) { sim.log('Khung USER#1 thuộc robot 1 — chọn Robot 1 để dạy', 'warn'); return; }
      const T = { ...(sim.user1.teach || {}) }, f1 = v => v.map(x => x.toFixed(1)).join(', ');
      if (a === 'uf-def') { const d = Lab.USER1; sim.user1 = { p: d.p.slice(), R: d.R.slice(), teach: null }; sim.log('USER#1 về mặc định (gốc tại góc palette, song song khung đế)', 'ok'); return; }
      if (a === 'uf-calc') {
        if (!T.org || !T.xx || !T.xy) { sim.log('USER#1: cần dạy đủ ORG, XX, XY trước khi tính', 'warn'); return; }
        const f = Lab.frameFrom3(T.org, T.xx, T.xy); if (f.err) { sim.log('USER#1: ' + f.err, 'warn'); return; }
        sim.user1 = { p: f.p, R: f.R, teach: T }; sim.log(`Đã tính khung USER#1: gốc (${f1(f.p)}) mm, xoay ${(Math.atan2(f.R[3], f.R[0]) / Kin.RAD).toFixed(2)}° quanh Z`, 'ok'); return;
      }
      const k = a.slice(3); T[k] = sim.tcpXYZ().slice(0, 3); sim.user1 = { ...sim.user1, teach: T }; sim.log(`USER#1: đã dạy ${k.toUpperCase()} = (${f1(T[k])})`);
    }
    function createJob() {
      const n = (ui.newName || '').trim().toUpperCase().replace(/\s+/g, '-');
      if (!/^[A-Z0-9_\-]{1,16}$/.test(n)) { msg('Tên job: 1–16 ký tự A–Z, 0–9, - hoặc _', 'err'); return; }
      if (sim.jobs[n]) { msg(`Job ${n} đã tồn tại`, 'err'); return; }
      sim.jobs[n] = 'NOP\nEND'; sim.job = n; sim.cursor = 0; ui.view = 'job'; ui.newName = ''; msg(`Đã tạo job ${n}`, 'ok');
    }
    function nextFreeP() { for (let i = 1; i < 128; i++) if (!sim.P[i]) return i; return 127; }
    function editJob(kind) {
      const lines = sim.jobLines(); const c = Math.min(sim.cursor, lines.length - 1);
      let text = buf.value.trim();
      if (kind === 'DELETE') {
        if (lines.length <= 1) return msg('Không xóa được dòng cuối', 'warn');
        const removed = lines.splice(c, 1); sim.jobs[sim.job] = lines.join('\n'); sim.cursor = Math.max(0, Math.min(c, lines.length - 1)); return msg(`Đã xóa: ${removed[0].trim()}`);
      }
      if (kind === 'MODIFY' && !text) { // MODIFY+ENTER trên dòng MOV: cập nhật điểm bằng vị trí hiện tại
        const m = /MOV[JLCS]\s+P(\d+)/i.exec(lines[c] || '');
        if (m) { sim.teach(+m[1]); return; }
        return msg('Dòng đệm đang trống', 'warn');
      }
      // như pendant thật: dòng đệm trống + INSERT + ENTER = chèn lệnh di chuyển tới vị trí hiện tại (MOVJ, điểm P trống kế tiếp)
      if (!text && kind === 'INSERT') text = `MOVJ P${pad(nextFreeP(), 3)} VJ=25.00`;
      if (!text) return msg('Dòng đệm đang trống: nhấn INFORM LIST để chọn lệnh', 'warn');
      try { Inform.compileLine(text, sim.job, c + 1); } catch (e) { return msg(e.message, 'err'); }
      const mp = /MOV[JLCS]\s+P(\d+)/i.exec(text);
      if (mp && !sim.P[+mp[1]]) sim.teach(+mp[1]);   // giống pendant thật: chèn lệnh MOV ghi lại vị trí hiện tại
      if (kind === 'INSERT') { lines.splice(c + 1, 0, text); sim.cursor = c + 1; }
      else lines[c] = text;
      sim.jobs[sim.job] = lines.join('\n'); buf.value = '';
      msg(`${kind === 'INSERT' ? 'Đã chèn' : 'Đã sửa'} dòng ${sim.cursor + 1}: ${text}${mp && sim.P[+mp[1]] ? ` · P${pad(+mp[1], 3)} = vị trí hiện tại` : ''}`, 'ok');
    }

    function key(k) {
      const sh = ui.shift;
      if (k === 'SHIFT') { ui.shift = !ui.shift; return; }
      if (k === 'INTERLOCK') { ui.interlock = !ui.interlock; sim.interlock = ui.interlock; return; }
      if (['INSERT', 'MODIFY', 'DELETE'].includes(k)) { ui.pending = ui.pending === k ? null : k; msg(ui.pending ? `${k}: nhấn ENTER để xác nhận` : ''); return; }
      switch (k) {
        case 'SERVO': sim.servoReady(); break;
        case 'COORD': sim.coord = (sim.coord + 1) % 4; sim.jogs.clear(); msg(`Hệ tọa độ: ${Lab.COORDS[sim.coord]}`); break;
        case 'FAST': sim.speed = Math.min(3, sim.speed + 1); msg(`Tốc độ tay: ${Lab.SPEEDS[sim.speed]}`); break;
        case 'SLOW': sim.speed = Math.max(0, sim.speed - 1); msg(`Tốc độ tay: ${Lab.SPEEDS[sim.speed]}`); break;
        case 'MAIN MENU': ui.area = ui.area === 'main' ? 'gen' : 'main'; break;
        case 'AREA': ui.area = ui.area === 'main' ? 'gen' : 'main'; break;
        case 'CANCEL': ui.pending = null; ui.informOpen = false; if (ui.view === 'jobsel' || ui.view === 'jobnew') ui.view = 'job'; break;
        case 'INFORM': ui.informOpen = !ui.informOpen; if (ui.view !== 'job') { ui.view = 'job'; ui.menu = 'JOB'; } break;
        case 'UP': case 'DOWN': {
          const d = k === 'UP' ? -1 : 1;
          if (ui.area === 'main') { const ks = Object.keys(MENUS); ui.menu = ks[(ks.indexOf(ui.menu) + d + ks.length) % ks.length]; ui.view = MENUS[ui.menu][0][0]; break; }
          if (ui.view === 'job') sim.cursor = Math.max(0, Math.min(sim.jobLines().length - 1, sim.cursor + d));
          else if (ui.view === 'jobsel') ui.selCur = Math.max(0, Math.min(Object.keys(sim.jobs).length - 1, ui.selCur + d));
          else if (ui.view === 'pvar') ui.pN = Math.max(0, Math.min(127, ui.pN + d));
          else if (['bvar', 'ivar', 'dvar', 'rvar'].includes(ui.view)) ui.bN = Math.max(0, Math.min(99, ui.bN + d));
          else if (ui.view === 'in' || ui.view === 'out') ui.ioCur = Math.max(0, Math.min(ioList(sim).length - 1, ui.ioCur + d));
          break;
        }
        case 'PAGE': {
          const d = sh ? -1 : 1;
          if (ui.view === 'pvar') ui.pN = Math.max(0, Math.min(127, ui.pN + d));
          else if (ui.view === 'job') sim.cursor = Math.max(0, Math.min(sim.jobLines().length - 1, sim.cursor + d * 10));
          else if (['bvar', 'ivar', 'dvar', 'rvar'].includes(ui.view)) ui.bN = Math.max(0, Math.min(99, ui.bN + d * 10));
          ui.shift = false; break;
        }
        case 'SELECT':
          if (ui.area === 'main') { ui.area = 'gen'; break; }
          if (ui.view === 'jobsel') { const n = Object.keys(sim.jobs)[ui.selCur]; if (n) { sim.job = n; sim.cursor = 0; ui.view = 'job'; msg(`Đã chọn job ${n}`); } }
          else if (ui.view === 'out' && ui.interlock) toggleOut();
          else if (ui.view === 'job') { buf.value = sim.jobLines()[sim.cursor] ? sim.jobLines()[sim.cursor].trim() : ''; buf.focus(); msg('Đã chép dòng vào buffer: sửa rồi nhấn MODIFY + ENTER'); }
          break;
        case 'DIRECT OPEN': { const m = /P(\d{1,3})/i.exec(sim.jobLines()[sim.cursor] || ''); if (ui.view === 'job' && m) { ui.pN = +m[1]; ui.view = 'pvar'; ui.menu = 'VARIABLE'; } else if (ui.view === 'pvar') { ui.view = 'job'; ui.menu = 'JOB'; } break; }
        case 'ENTER':
          if (ui.view === 'jobnew') { createJob(); break; }
          if (!ui.pending) { if (ui.view === 'job' && buf.value.trim()) { ui.pending = 'INSERT'; } else { msg('Chọn INSERT / MODIFY / DELETE trước khi ENTER'); break; } }
          if (ui.view === 'pvar') { if (ui.pending === 'MODIFY') sim.teach(ui.pN); else msg('Dùng MODIFY + ENTER để lưu vị trí hiện tại vào điểm'); }
          else if (ui.view === 'job') editJob(ui.pending);
          else msg('Tổ hợp phím không dùng ở màn hình này');
          ui.pending = null; break;
      }
      if (k !== 'PAGE') ui.shift = false;
      ui.last = '';
    }

    // ---- vẽ ----
    function sbar() {
      const st = sim.estop ? ['E-STOP', 'hot'] : sim.alarms.length ? ['ALARM', 'hot'] : sim.runner.state === 'run' ? ['RUN', 'hot'] : sim.runner.state === 'hold' ? ['HOLD', ''] : ['STOP', ''];
      const sv = sim.servo === 'on' && !sim.estop ? ['SERVO ON', 'hot'] : sim.servo === 'ready' ? ['SERVO RDY', 'blink'] : ['SERVO OFF', ''];
      return `<span class="hot">${['JNT', 'CRT', 'TOL', 'USR'][sim.coord]}</span><span>${Lab.SPEEDS[sim.speed]}${sim.highSpeed ? '⇡' : ''}</span><span class="hot">${sim.mode}</span><span class="${st[1]}">${st[0]}</span><span class="${sv[1]}">${sv[0]}</span><span>TOOL:00</span>${ui.shift ? '<span class="hot">SHIFT</span>' : ''}${ui.interlock ? '<span class="hot">INTLK</span>' : ''}${ui.pending ? `<span class="hot">${ui.pending}</span>` : ''}`;
    }
    function gen() {
      const subs = (MENUS[ui.menu] || []).map(([v, l]) => `<button data-v="${v}" class="${ui.view === v ? 'on' : ''}">${l}</button>`).join('');
      let h = `<div class="sub">${subs}</div>`;
      const v = ui.view;
      if (v === 'job') {
        const lines = sim.jobLines(), cj = Inform.compileJob(sim.job, sim.jobs[sim.job] || '');
        const bad = new Set(cj.errors.map(e => e.line - 1));
        const cur = sim.runner.current, exe = cur && (sim.runner.state === 'run' || sim.runner.state === 'hold') && cur.job === sim.job ? cur.src - 1 : -1;
        const execJob = cur && cur.job !== sim.job && sim.runner.state !== 'idle' ? ` · đang chạy ${esc(cur.job)}` : '';
        h += `<div style="font-weight:600">JOB: ${esc(sim.job)}${execJob}</div>`;
        h += lines.map((l, i) => `<div class="ln ${i === sim.cursor ? 'cur' : ''} ${i === exe ? 'exe' : ''} ${bad.has(i) ? 'bad' : ''}" data-ln="${i}"><span class="ad">${pad(i)}</span>${esc(l.replace(/^\d{4}\s+/, ''))}</div>`).join('');
      } else if (v === 'jobsel') {
        h += Object.keys(sim.jobs).map((n, i) => `<div class="ln ${i === ui.selCur ? 'cur' : ''}" data-job="${esc(n)}"><span class="ad">${pad(i, 2)}</span>${esc(n)} ${n === sim.job ? '◂' : ''}</div>`).join('');
      } else if (v === 'jobnew') {
        h += `<p>JOB NAME:</p><div class="row2"><input id="newName" value="${esc(ui.newName)}" style="font:12px monospace;padding:3px;border:1px solid #5c6a56;flex:1;background:#f4f7f1;color:#13210f"><button data-act="newjob" class="k" style="min-height:26px">EXECUTE</button></div>`;
      } else if (v === 'pvar') {
        const P = sim.P[ui.pN];
        h += `<div style="font-weight:600">P${pad(ui.pN, 3)} · ROBOT (BASE) ${P ? '' : '— chưa dạy'}</div><table>`;
        const lab = ['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz'];
        h += lab.map((l, i) => `<tr><td>${l}</td><td class="r">${P ? P.xyz[i].toFixed(i < 3 ? 3 : 2) : '*'}</td><td>${i < 3 ? 'mm' : 'deg'}</td></tr>`).join('');
        h += `</table><p style="margin:4px 0">PAGE / ▲▼: đổi điểm · MODIFY+ENTER: lưu vị trí hiện tại · giữ FWD: tới điểm</p><button class="k" data-act="clearp" style="min-height:24px">DATA → CLEAR DATA</button>`;
      } else if (['bvar', 'ivar', 'dvar', 'rvar'].includes(v)) {
        const k = { bvar: 'B', ivar: 'I', dvar: 'D', rvar: 'R' }[v]; const s = Math.floor(ui.bN / 10) * 10;
        h += '<table>' + Array.from({ length: 10 }, (_, i) => s + i).map(n => `<tr class="${n === ui.bN ? 'ln cur' : ''}"><td>${k}${pad(n, 3)}</td><td class="r">${sim.vars[k + pad(n, 3)] || 0}</td></tr>`).join('') + '</table>';
      } else if (v === 'in' || v === 'out') {
        const isIn = v === 'in';
        h += '<table>' + ioList(sim).map((n, k) => { const on = isIn ? sim.robotIn(n) : sim.out[n]; return `<tr class="${k === ui.ioCur ? 'ln cur' : ''}" data-io="${k}"><td>${isIn ? 'IN' : 'OUT'}#${pad(n, 2)}</td><td><span class="dot ${on ? 'on' : ''}"></span></td><td>${ioDesc(sim, isIn, n)}</td></tr>`; }).join('') + '</table>';
        if (!isIn) h += '<p style="margin:4px 0">INTERLOCK + SELECT: bật/tắt ngõ ra tại con trỏ</p>';
      } else if (v === 'curpos') {
        const xyz = sim.tcpXYZ(), pl = Kin.toPulse(sim.q);
        h += '<table><tr><td></td><td class="r">độ</td><td class="r">xung</td><td></td><td class="r">BASE</td></tr>' + Kin.NAMES.map((n, i) => `<tr><td>${n}</td><td class="r">${sim.q[i].toFixed(2)}</td><td class="r">${pl[i]}</td><td>${['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz'][i]}</td><td class="r">${xyz[i].toFixed(2)}</td></tr>`).join('') + '</table>';
      } else if (v === 'uframe') {
        const U = sim.user1, T = U.teach || {}, f1 = a => a ? a.map(x => x.toFixed(1)).join(', ') : '—';
        const ang = Math.atan2(U.R[3], U.R[0]) / Kin.RAD, tilt = Math.acos(Math.max(-1, Math.min(1, U.R[8]))) / Kin.RAD;
        h += `<div style="font-weight:600">USER COORDINATE · UF#(1)</div><table>${[['org', 'ORG', 'gốc khung'], ['xx', 'XX', 'điểm trên trục +X'], ['xy', 'XY', 'điểm phía +Y']].map(([k, n, d]) => `<tr><td>${n}</td><td class="r">${f1(T[k])}</td><td><button class="k" data-act="uf-${k}" style="min-height:22px" title="Lấy vị trí TCP hiện tại làm ${d}">TEACH</button></td></tr>`).join('')}</table>
          <p style="margin:4px 0">Khung đang dùng: gốc (${f1(U.p)}) · xoay ${ang.toFixed(2)}° quanh Z${tilt > 0.05 ? ` · nghiêng ${tilt.toFixed(2)}°` : ''}</p>
          <div class="row2"><button class="k" data-act="uf-calc" style="min-height:24px">TÍNH KHUNG</button><button class="k" data-act="uf-def" style="min-height:24px">MẶC ĐỊNH</button></div>
          <p style="margin:4px 0">JOG TCP chạm gốc → TEACH ở ORG; tới một điểm trên mép hướng +X → TEACH ở XX; tới một điểm phía +Y → TEACH ở XY; rồi TÍNH KHUNG. Dùng cho JOG hệ USER, IMOV … UF#(1), SFTON P… UF#(1), lệnh Ethernet coord 18.</p>`;
      } else if (v === 'home') {
        h += `<p>WORK HOME POSITION: S=L=U=R=B=T=0</p><p>Giữ <b>FWD</b> (servo đang bật) cho tới khi mọi khớp về 0.</p><table>${Kin.NAMES.map((n, i) => `<tr><td>${n}</td><td class="r">${sim.q[i].toFixed(2)}</td></tr>`).join('')}</table>`;
      } else if (v === 'alarm') {
        h += sim.alarms.length ? sim.alarms.map(a => `<div>⚠ ${esc(a.msg)}</div>`).join('') + '<p><button class="k" data-act="reset" style="min-height:26px">RESET</button></p>' : '<p>Không có alarm.</p>';
      } else if (v === 'about') {
        h += '<p>YRC1000micro · MotoMINI (mô phỏng)<br>Tập lệnh INFORM: MOVJ MOVL MOVC MOVS SPEED DOUT PULSE DIN WAIT TIMER JUMP CALL RET IF/ELSEIF/ELSE/ENDIF WHILE PAUSE SET ADD SUB INC DEC AND OR SFTON SFTOF IMOV SETE GETE MSG</p>';
      }
      return h;
    }
    function informHtml() {
      return `<div class="row2" style="justify-content:space-between"><b>INFORM LIST</b><button data-close="1">✕</button></div>` + Object.entries(INFORM_LIST).map(([g, cmds]) => `<h5>${g}</h5>${cmds.map(c => `<button data-cmd="${esc(c)}">${esc(c.replace('{N}', pad(nextFreeP(), 3)))}</button>`).join('')}`).join('');
    }
    $('inform').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close) { ui.informOpen = false; return; }
      buf.value = b.dataset.cmd.replace('{N}', pad(nextFreeP(), 3)); ui.informOpen = false; msg('Lệnh đã ở dòng đệm: chỉnh tham số rồi nhấn INSERT + ENTER');
    });

    // chỉ ghi lại HTML khi nội dung đổi — ghi lại liên tục sẽ làm mất ô đang được chọn bằng bàn phím
    const setH = (node, h) => { if (node._h !== h) { node._h = h; node.innerHTML = h; return true; } return false; };
    const FOCUS_KEYS = ['m', 'v', 'ln', 'job', 'io', 'act', 'pn'];
    const focusSel = root => { const a = document.activeElement; if (!a || !root.contains(a)) return null; if (a.id) return '#' + CSS.escape(a.id); const k = FOCUS_KEYS.find(k => a.dataset && a.dataset[k] !== undefined); return k ? `[data-${k}="${CSS.escape(a.dataset[k])}"]` : null; };
    const refocus = (root, sel) => { if (!sel) return; const n = root.querySelector(sel); if (n) n.focus({ preventScroll: true }); };
    function refresh() {
      setH($('sbar'), sbar());
      { const mm = $('mmenu'), f = focusSel(mm); if (setH(mm, Object.keys(MENUS).map(m => `<button data-m="${m}" class="${m === ui.menu ? 'on' : ''}" aria-pressed="${m === ui.menu}" style="${ui.area === 'main' && m === ui.menu ? 'outline:2px dashed #13210f' : ''}">${m}</button>`).join(''))) refocus(mm, f); }
      const h = gen();
      if (h !== ui.last) {
        const g = $('gen'), focusName = document.activeElement && document.activeElement.id === 'newName', f = focusSel(g);
        g.innerHTML = h; ui.last = h;
        if (focusName) { const i = g.querySelector('#newName'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
        else refocus(g, f);
      }
      { const g = $('gen'), cur = g.querySelector('.ln.cur'); if (cur && ui.lastCursor !== sim.cursor + ui.view) {   // chỉ cuộn trong màn hình pendant, không kéo cả trang (điện thoại: trang nhảy xuống pendant khi job chạy)
        const gr = g.getBoundingClientRect(), cr = cur.getBoundingClientRect();
        if (cr.top < gr.top) g.scrollTop -= gr.top - cr.top; else if (cr.bottom > gr.bottom) g.scrollTop += cr.bottom - gr.bottom;
        if (gr.height) ui.lastCursor = sim.cursor + ui.view; } }   // tab đang ẩn: để lần hiện sau cuộn lại
      $('bufRow').style.display = ui.view === 'job' ? '' : 'none';
      const hm = $('hmsg'); hm.textContent = hmsg.text; hm.className = 'hmsg' + (hmsg.level === 'err' ? ' err' : '');
      const inf = $('inform'); if (ui.informOpen && inf.hidden) { inf.innerHTML = informHtml(); inf.hidden = false; } else if (!ui.informOpen) inf.hidden = true;
      $('knob').style.setProperty('--a', { REMOTE: '-50deg', PLAY: '0deg', TEACH: '50deg' }[sim.mode]);
      el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === sim.mode));
      $('kSTART').classList.toggle('lit', sim.runner.state === 'run' && sim.mode !== 'TEACH');
      $('kHOLD').classList.toggle('lit', sim.runner.state === 'hold');
      $('kESTOP').classList.toggle('on', sim.estop);
      const en = $('kEN'); en.classList.toggle('l1', sim.enable === 1); en.classList.toggle('l2', sim.enable === 2);
      el.querySelector('[data-k="SHIFT"]').classList.toggle('lat', !!ui.shift);
      el.querySelector('[data-k="INTERLOCK"]').classList.toggle('lat', !!ui.interlock);
      ['INSERT', 'MODIFY', 'DELETE'].forEach(k => el.querySelector(`[data-k="${k}"]`).classList.toggle('lat', ui.pending === k));
      el.querySelector('[data-k="HIGH"]').classList.toggle('lat', sim.highSpeed);
      const cart = sim.coord !== 0, J = ['S', 'L', 'U', 'R', 'B', 'T'], X = ['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz'];
      el.querySelectorAll('[data-ax]').forEach(b => { const i = +b.dataset.ax, s = +b.dataset.d > 0 ? '+' : '−'; setH(b, `${(cart ? X : J)[i]}${s}<small>${(cart ? J : X)[i]}${s}</small>`); });
    }
    return Object.assign(api, { refresh, key, ui });
  }
  return { mount };
})();
