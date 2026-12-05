// netui.js — Tab "Ethernet": mạng của bộ thí nghiệm, ứng dụng máy tính kiểu Qt (Bài 4), console lập trình UDP,
// soạn khung cho MSG-SNDE (Bài 2) và bộ giám sát gói tin. Phần giao thức nằm ở js/yerc.js, phần server ở js/lab.js.
const NetUI = (() => {
  const Y = Yerc, PC = Lab.NET.pc, MC = Lab.NET.mc;
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  const fx = (v, d = 3) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d);

  function mount(host, sim, { editor, esc }) {
    const $ = s => host.querySelector(s);
    const ipOpts = sel => Array.from({ length: 6 }, (_, i) => `192.168.1.1${i + 1}`).map(ip => `<option${ip === sel ? ' selected' : ''}>${ip}</option>`).join('');
    const AX6 = ['X', 'Y', 'Z', 'Roll', 'Pitch', 'Yaw'];
    host.innerHTML = `
    <details class="cpanel nsec" open><summary><h3>Mạng Ethernet của bộ thí nghiệm <small id="nMode"></small></h3></summary>
      <div class="netmap">
        <div class="nd"><b>Máy tính</b><span class="mono">${PC}</span><small>Bài 4 · ứng dụng Qt</small></div>
        <div class="nd"><b>MP3300</b><span class="mono">${MC}</span><small>218IFD · MSG-SNDE</small></div>
        <div class="nd"><b>Robot YRC1000micro</b><select id="nRobIp" aria-label="IP của robot (trạm 1–6)">${ipOpts(sim.net.robotIp)}</select><small>cổng 10040 · BIN</small></div>
      </div>
      <p class="note netcap">Ba thiết bị nối chung một switch Ethernet, trao đổi bằng UDP.</p>
      <h4>Bảng kết nối 218IFD của MP3300 (Cir-No → robot)</h4>
      <table class="regs" id="nConn"></table>
      <p class="note">Robot chỉ nhận lệnh điều khiển khi Mode Switch ở <b>REMOTE</b>; đọc trạng thái / vị trí được ở mọi chế độ. Mỗi trạm robot trong phòng lab có IP 192.168.1.1x (x = 1…6) — IP trong bảng kết nối và trong ứng dụng máy tính phải trùng với IP của robot.</p>
    </details>

    <details class="cpanel nsec" open><summary><h3>Ứng dụng máy tính <small>Bài 4 · giao diện như Hình Yêu cầu 1</small></h3></summary>
      <div class="qt" id="qt">
        <div class="qtbar">MotoMINI Controller <span>— Qt · ${PC}</span></div>
        <div class="qtbody">
          <fieldset class="qconn"><legend>Connection</legend>
            <label>IP <input id="qIp" value="${esc(sim.net.robotIp)}" size="12"></label><label>Port <input id="qPort" value="10040" size="5"></label><label>File Port <input id="qFPort" value="10041" size="5"></label>
            <button id="qConn">Connect</button><span id="qConnSt" class="qst">Chưa kết nối</span>
          </fieldset>
          <fieldset><legend>Basic control</legend><div class="qrow"><button data-q="home">Go home</button><button data-q="tool" id="qTool">Tool On</button><button data-q="servo" id="qServo">Servo On</button></div></fieldset>
          <fieldset><legend>Current Position</legend>
            <div class="qgrid">${AX6.map((a, i) => `<label>${a}<input id="qCur${i}" readonly></label>`).join('')}</div>
            <div class="qrow"><button data-q="getpos">Get Position</button><button data-q="status">Robot Status</button><label class="qchk"><input type="checkbox" id="qAuto"> Tự cập nhật</label></div>
            <div class="qst" id="qStatus">—</div>
          </fieldset>
          <fieldset><legend>Set Position</legend>
            <div class="qgrid">${AX6.map((a, i) => `<label>${a}<input id="qSet${i}" type="number" step="any" value="${[200, 0, 150, 180, 0, 0][i]}"></label>`).join('')}</div>
            <div class="qrow"><label>Speed <input id="qSpd" type="number" value="50" min="0.1" step="any" style="width:64px"></label><label class="qchk"><input type="radio" name="qSc" value="1" checked> XYZ (mm/s)</label><label class="qchk"><input type="radio" name="qSc" value="2"> RPY (°/s)</label></div>
            <div class="qrow"><button data-q="la">Link Abs</button><button data-q="ma">Line Abs</button><button data-q="mi">Line Inc</button><button data-q="copy" title="Chép vị trí hiện tại sang Set Position">← vị trí hiện tại</button></div>
          </fieldset>
          <fieldset><legend>Incremental Position</legend>
            <div class="qinc">${AX6.map((a, i) => `<div><span>${a}</span><button data-inc="${i}" data-d="-1" aria-label="${a} giảm">−</button><button data-inc="${i}" data-d="1" aria-label="${a} tăng">+</button></div>`).join('')}</div>
            <div class="qrow"><label>DISTANCE <input id="qDist" type="number" value="10" min="0" step="any" style="width:64px"></label><label>SPEED <input id="qISpd" type="number" value="20" min="0.1" step="any" style="width:64px"></label><span class="qhint">mm, mm/s cho X Y Z · °, °/s cho Roll Pitch Yaw</span></div>
          </fieldset>
          <fieldset class="qwide"><legend>Joint · Forward Kinematic</legend>
            <div class="qgrid">${[1, 2, 3, 4, 5, 6].map(i => `<label>J${i}<input id="qJ${i - 1}" type="number" step="any"></label>`).join('')}</div>
            <div class="qrow"><button data-q="getj">Get Joint</button><button data-q="fk">Calculate Forward Kinematic</button><label>Tool Z <input id="qTz" type="number" value="${Lab.TOOL.z}" step="any" style="width:56px"> mm</label></div>
            <div class="qgrid">${AX6.map((a, i) => `<label>${a}<input id="qFk${i}" readonly></label>`).join('')}</div>
            <div class="qst" id="qFkSt">Get Joint đọc xung từng khớp (0x75 instance 1) rồi đổi ra độ: S 34816/30, L 102400/90, U 51200/90, R B T 10204/30 xung/độ.</div>
          </fieldset>
        </div>
        <div class="qtstatus" id="qMsg">Sẵn sàng</div>
      </div>
      <p class="note">UDP không có “kết nối”: Connect chỉ hỏi trạng thái robot (lệnh 0x72) để biết IP và cổng có đúng không. Mọi nút đều gửi khung thật trên mạng mô phỏng — xem từng byte ở “Giám sát gói tin”. Nút Tool On ghi OUT#1 bằng lệnh 0x78 (robot thật chỉ cho ghi Network input 2701…; mô phỏng nới lỏng để có nút này).</p>
    </details>

    <details class="cpanel nsec"><summary><h3>Console lập trình UDP <small>Bài 4 · JavaScript thay cho C++/Qt</small></h3></summary>
      <div id="conEd"></div>
      <pre class="con" id="conOut" aria-live="polite"></pre>
    </details>

    <details class="cpanel nsec"><summary><h3>Soạn khung cho MSG-SNDE <small>Bài 2 · YC 2</small></h3></summary>
      <div class="fbform">
        <label>Mẫu <select id="fbPre">
          <option value="servo1">Servo ON (0x83 inst 2, dữ liệu 1)</option><option value="servo0">Servo OFF (0x83 inst 2, dữ liệu 2)</option>
          <option value="hold1">HOLD ON (0x83 inst 1, dữ liệu 1)</option><option value="hold0">HOLD OFF (0x83 inst 1, dữ liệu 2)</option>
          <option value="start">Chạy job (0x86 inst 1, dữ liệu 1)</option><option value="reset">Reset alarm (0x82 inst 1, dữ liệu 1)</option>
          <option value="custom">Tự nhập</option></select></label>
        <label>Command <input id="fbCmd" size="6"></label><label>Instance <input id="fbInst" size="5"></label><label>Attribute <input id="fbAttr" size="3"></label>
        <label>Service <input id="fbSvc" size="4"></label><label>Request ID <input id="fbId" size="3" value="0"></label>
        <label>Dữ liệu (số nguyên 32 bit, cách nhau dấu phẩy) <input id="fbData" size="18"></label>
        <label>Thanh ghi đầu <input id="fbBase" size="7" value="MW100"></label>
      </div>
      <div class="row2" style="margin:6px 0"><button class="pri" id="fbWrite">Ghi vào thanh ghi MW</button><button id="fbLad">Tạo dòng ladder</button><span class="note" id="fbInfo"></span></div>
      <div class="fbwrap"><table class="fbtab" id="fbTab"></table></div>
      <div id="fbLadBox" hidden><textarea id="fbLadTxt" class="mono" rows="7" readonly spellcheck="false"></textarea>
        <div class="row2"><button id="fbCopy">Chép</button><button id="fbIns">Thêm vào cuối ladder và nạp</button></div></div>
      <h4>Kết quả MSG-SNDE (ghi bởi ladder)</h4><table class="regs" id="fbMsg"></table>
      <p class="note">Ladder: <code>DI_3 -&gt; (MSG-SNDE 16 2 1 1 MW100 18)</code> — Dev-Type 16 (218IFD), Pro-Type 2 (không giao thức), Cir-No 1, Ch-No 1, dữ liệu từ MW100, 18 word = 36 byte. Cạnh lên của rung gửi khung một lần. Nếu ladder có rung <code>SB1 -&gt; (MOV MW…)</code> thì giá trị ghi tay ở đây bị ghi đè mỗi lần quét.</p>
    </details>

    <details class="cpanel nsec" open><summary><h3>Giám sát gói tin <small id="pmCount"></small></h3></summary>
      <div class="row2"><label class="qchk"><input type="checkbox" id="pmHide"> Ẩn đọc trạng thái / vị trí</label><button id="pmClear" class="ghost">Xóa</button></div>
      <ol class="pm" id="pmList"></ol>
      <div id="pmDet" class="pmdet"></div>
    </details>`;

    // ---------- mạng ----------
    $('#nRobIp').addEventListener('change', e => { sim.net.robotIp = e.target.value; sim.log(`Đặt IP robot = ${sim.net.robotIp}`); });
    const connTable = () => {
      const C = sim.net.conn;
      $('#nConn').innerHTML = '<tr><td class="note">Cir-No</td><td class="note">IP robot</td><td class="note">Cổng</td><td class="note">Giao thức</td></tr>' + [1, 2].map(n => `<tr><td><b>${n}</b></td><td><input data-cip="${n}" aria-label="IP robot của Cir-No ${n}" value="${esc(C[n] ? C[n].ip : '')}" placeholder="(trống)" style="width:120px"></td><td><input data-cport="${n}" aria-label="Cổng của Cir-No ${n}" value="${C[n] ? C[n].port : ''}" style="width:70px"></td><td class="mono">UDP · BIN</td></tr>`).join('');
    };
    connTable();
    $('#nConn').addEventListener('change', e => {
      const t = e.target, n = t.dataset.cip || t.dataset.cport; if (!n) return;
      const ip = host.querySelector(`[data-cip="${n}"]`).value.trim(), port = +host.querySelector(`[data-cport="${n}"]`).value || Y.PORT;
      if (!ip) { delete sim.net.conn[n]; sim.log(`Xóa kết nối Cir-No ${n}`); }
      else if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { sim.log(`IP không hợp lệ: ${ip}`, 'warn'); }
      else { sim.net.conn[n] = { ip, port }; sim.log(`Cir-No ${n} → ${ip}:${port} (UDP)`); }
      connTable();
    });

    // ---------- gửi từ máy tính ----------
    let reqId = 0, lastFrame = null;
    const inbox = () => sim.net.inbox[PC] || (sim.net.inbox[PC] = []);
    function pcRequest(ip, req, port = Y.PORT) {
      inbox().length = 0;
      const b = Y.request({ id: (++reqId) & 255, ...req }); lastFrame = b;
      const r = sim.udpSend(PC, ip, port, b);
      inbox().length = 0;
      if (!r) return { ok: false, timeout: true, status: -1, added: 0, text: 'Không có trả lời (hết thời gian chờ)', data: new Uint8Array(0) };
      return Y.parseResponse(r);
    }

    // ---------- ứng dụng kiểu Qt ----------
    const app = { connected: false, servo: false, tool: false, cur: null, fkErr: null };
    const qMsg = (t, bad) => { const m = $('#qMsg'); m.textContent = t; m.classList.toggle('err', !!bad); };
    const target = () => ({ ip: $('#qIp').value.trim(), port: +$('#qPort').value || 0 });
    const q = (req, what) => {
      if (!app.connected) { qMsg('Chưa kết nối: nhấn Connect trước', true); return null; }
      const t = target(), r = pcRequest(t.ip, req, t.port);
      qMsg(`${what}: ${r.text}`, !r.ok); return r;
    };
    const num = id => { const v = +$(id).value; return isFinite(v) ? v : 0; };
    function readStatus(silent) {
      const t = target(), r = pcRequest(t.ip, Y.frames.status(), t.port);
      if (!r.ok) { if (!silent) qMsg('Robot Status: ' + r.text, true); return null; }
      const [d1, d2] = Y.readI32(r.data);
      app.servo = !!(d2 & 64);
      $('#qStatus').textContent = `${Y.statusText(d1, d2)}  ·  data1 = 0x${d1.toString(16).toUpperCase().padStart(2, '0')}, data2 = 0x${d2.toString(16).toUpperCase().padStart(2, '0')}`;
      $('#qServo').textContent = app.servo ? 'Servo Off' : 'Servo On';
      return [d1, d2];
    }
    function readTool() { const t = target(), r = pcRequest(t.ip, Y.frames.readIO(1001), t.port); if (r.ok) { app.tool = !!(r.data[0] & 1); $('#qTool').textContent = app.tool ? 'Tool Off' : 'Tool On'; } return r; }
    function getPos(silent) {
      const t = target(), r = pcRequest(t.ip, Y.frames.posXYZ(), t.port);
      if (!r.ok) { if (!silent) qMsg('Get Position: ' + r.text, true); return; }
      app.cur = Y.decodePos(r.data).xyz; app.cur.forEach((v, i) => { $('#qCur' + i).value = fx(v, i < 3 ? 3 : 4); });
      if (!silent) qMsg(`Get Position: OK (0x75 instance 101 → X Y Z µm, góc 0.0001°)`);
    }
    $('#qConn').addEventListener('click', () => {
      if (app.connected) { app.connected = false; $('#qConn').textContent = 'Connect'; $('#qConnSt').textContent = 'Chưa kết nối'; $('#qConnSt').className = 'qst'; $('#qAuto').checked = false; qMsg('Đã ngắt'); return; }
      const t = target();
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(t.ip)) return qMsg('IP không hợp lệ', true);
      const r = pcRequest(t.ip, Y.frames.status(), t.port);
      if (!r.ok && r.timeout) { $('#qConnSt').textContent = `Không có phản hồi từ ${t.ip}:${t.port}`; $('#qConnSt').className = 'qst bad'; qMsg('Connect: không có trả lời — kiểm tra IP robot và cổng 10040', true); return; }
      app.connected = true; $('#qConn').textContent = 'Disconnect'; $('#qConnSt').textContent = `Đã kết nối ${t.ip}:${t.port}`; $('#qConnSt').className = 'qst good';
      readStatus(true); readTool(); getPos(true); qMsg('Connect: robot trả lời trạng thái (0x72) — sẵn sàng');
    });
    host.querySelector('#qt').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.id === 'qConn') return;
      if (b.dataset.inc !== undefined) {
        const i = +b.dataset.inc, d = +b.dataset.d * Math.abs(num('#qDist')), xyz = [0, 0, 0, 0, 0, 0]; xyz[i] = d;
        const sp = Math.max(0.1, num('#qISpd'));
        q(Y.frames.moveXYZ(3, { xyz, speed: sp * 10, speedCls: i < 3 ? 1 : 2 }), `${AX6[i]} ${d >= 0 ? '+' : ''}${d} (Line Inc)`); return;
      }
      switch (b.dataset.q) {
        case 'home': q(Y.frames.movePulse(1, { pulse: [0, 0, 0, 0, 0, 0], speed: 1000, speedCls: 0 }), 'Go home (0x8B, xung 0, 10 %)'); break;
        case 'tool': { if (!app.connected) return qMsg('Chưa kết nối: nhấn Connect trước', true); const r0 = readTool(); if (!r0.ok) return qMsg('Tool: ' + r0.text, true);
          const t = target(), r = pcRequest(t.ip, Y.frames.writeIO(1001, (r0.data[0] & ~1) | (app.tool ? 0 : 1)), t.port); qMsg(`Tool ${app.tool ? 'Off' : 'On'} (0x78, I/O 1001 = OUT#1–8): ${r.text}`, !r.ok); readTool(); break; }
        case 'servo': { if (!app.connected) return qMsg('Chưa kết nối: nhấn Connect trước', true); readStatus(true); const on = !app.servo, r = q(Y.frames.servo(on), `Servo ${on ? 'On' : 'Off'} (0x83 instance 2)`); if (r) readStatus(true); break; }
        case 'getpos': if (!app.connected) return qMsg('Chưa kết nối: nhấn Connect trước', true); getPos(); break;
        case 'status': if (!app.connected) return qMsg('Chưa kết nối: nhấn Connect trước', true); if (readStatus()) qMsg('Robot Status: OK (0x72)'); break;
        case 'copy': if (app.cur) app.cur.forEach((v, i) => { $('#qSet' + i).value = fx(v, i < 3 ? 2 : 3); }); else qMsg('Nhấn Get Position trước', true); break;
        case 'la': case 'ma': case 'mi': {
          const xyz = [0, 1, 2, 3, 4, 5].map(i => num('#qSet' + i)), cls = +host.querySelector('[name="qSc"]:checked').value, sp = Math.max(0.1, num('#qSpd'));
          const inst = { la: 1, ma: 2, mi: 3 }[b.dataset.q];
          q(Y.frames.moveXYZ(inst, { xyz, speed: sp * 10, speedCls: cls }), `${b.textContent} (0x8A instance ${inst})`); break;
        }
        case 'getj': {
          const r = q(Y.frames.posPulse(), 'Get Joint (0x75 instance 1)'); if (!r || !r.ok) break;
          const p = Y.decodePos(r.data).pulse, d = Kin.fromPulse(p);
          d.forEach((v, i) => { $('#qJ' + i).value = fx(v, 3); });
          $('#qFkSt').textContent = `Xung: ${p.join(', ')}`; break;
        }
        case 'fk': {
          const qd = [0, 1, 2, 3, 4, 5].map(i => num('#qJ' + i)), X = Kin.poseToXYZ(Kin.pose(qd, { z: num('#qTz') }));
          X.forEach((v, i) => { $('#qFk' + i).value = fx(v, i < 3 ? 3 : 4); });
          let msg = 'Đã tính FK trên máy tính (không gửi khung nào).';
          if (app.cur) { const e = Math.hypot(X[0] - app.cur[0], X[1] - app.cur[1], X[2] - app.cur[2]); app.fkErr = e; msg += ` Lệch so với Get Position: ${e.toFixed(3)} mm${e < 0.1 ? ' ✔' : ' — kiểm tra Tool Z hoặc đọc lại cả hai'}`; }
          else msg += ' Nhấn Get Position để so sánh.';
          $('#qFkSt').textContent = msg; break;
        }
      }
    });
    let autoT = 0;

    // ---------- console ----------
    const out = $('#conOut');
    const write = (t, cls) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = t + '\n'; out.appendChild(s); while (out.childNodes.length > 400) out.firstChild.remove(); out.scrollTop = out.scrollHeight; };
    const show = v => v instanceof Uint8Array ? `<${v.length} byte> ${Y.hex(v)}` : Array.isArray(v) ? `[${v.map(show).join(', ')}]` : v && typeof v === 'object' ? JSON.stringify(v, (k, x) => x instanceof Uint8Array ? Y.hex(x) : x) : String(v);
    const conHelp = `<details class="help"><summary>Thư viện có sẵn trong console</summary><pre>await request(ip, req [, port])   gửi khung tới ip:10040, chờ trả lời
       → { ok, status, added, text, data, id }  (data = Uint8Array)
F.status()  F.servo(true|false)  F.hold(true|false)  F.start()  F.reset()
F.posXYZ()  F.posPulse()  F.readIO(1001)  F.writeIO(1001, 1)  F.selectJob('MAIN')
F.readVar('D', 3)  F.writeVar('D', 3, 150000)   (kiểu 'B' 'I' 'D' 'R' — lệnh 0x7A…0x7D)
F.readP(50)  F.writeP(50, [X, Y, Z, Rx, Ry, Rz])   biến vị trí P (0x7F, mm / độ) — máy tính gửi tọa độ cho job robot
F.moveXYZ(inst, { xyz:[X,Y,Z,Rx,Ry,Rz], speed, speedCls, coord })
    inst 1 khớp tuyệt đối · 2 thẳng tuyệt đối · 3 thẳng tăng dần
    speedCls 0 = % (0.01 %) · 1 = V (0.1 mm/s, mặc định) · 2 = VR (0.1 °/s)
    coord 16 base (mặc định) · 17 robot · 18 user · 19 tool (chỉ inst 3)
F.movePulse(inst, { pulse:[S,L,U,R,B,T], speed, speedCls })
frame(req) → Uint8Array      parse(bytes) → trả lời đã giải mã
udp.send(ip, port, bytes)    await udp.recv(ms) → Uint8Array | null
i32(a, b, …)  readI32(bytes)  hex(bytes)  fromHex('59 45 52 43 …')
decodePos(data)  statusText(d1, d2)  pulseToDeg(p)  degToPulse(q)
fk([J1..J6]) → [X,Y,Z,Rx,Ry,Rz] (tool Z = 32 mm)   lastFrame()
await sleep(ms)   print(…)
await camera() → [{ x, y, z, rz, u, v, ang, area, colorName }]   (cảnh Bài 5; x, y, rz có sau khi hiệu chuẩn)</pre>
<p>Một khung tự dựng từng byte: <code>udp.send('192.168.1.11', 10040, fromHex('59 45 52 43 20 00 00 00 03 01 00 00 00 00 00 00 39 39 39 39 39 39 39 39 72 00 01 00 00 01 00 00'))</code>. Vòng lặp phải có <code>await sleep(…)</code> hoặc <code>await request(…)</code>, nếu không trang sẽ treo.</p></details>`;
    let conRun = null;
    const conEd = editor($('#conEd'), { label: 'Mã JavaScript của console máy tính',
      get: () => sim.pcCode != null ? sim.pcCode : Examples.bai4Code, set: v => { sim.pcCode = v; },
      check: v => { try { new AF(...Object.keys(api()), v); return { errors: [], okText: 'Cú pháp JavaScript hợp lệ' }; } catch (e) { return { errors: [{ line: '?', msg: e.message }] }; } },
      help: conHelp,
      extraHead: `<button data-c="run" class="pri">▶ Chạy</button><button data-c="stop">■ Dừng</button><button data-c="ex">Nạp ví dụ</button><button data-c="ex5" title="Bài 5: máy tính chụp ảnh, tìm vật, ghi P050 qua Ethernet rồi cho robot gắp">Ví dụ camera (Bài 5)</button><button data-c="clr" class="ghost">Xóa màn hình</button>`,
    });
    conEd.host.querySelector('[data-a="check"]').classList.remove('pri');
    function api(token = { stop: false }) {
      const chk = () => { if (token.stop) throw new Error('Đã dừng chương trình'); };
      // ghi lại mọi hẹn giờ để hủy khi chương trình kết thúc: vòng lặp quên await có thể để lại hàng trăm nghìn hẹn giờ làm lần chạy sau chờ rất lâu
      const timers = token.timers || (token.timers = new Set());
      const sleep = ms => new Promise((res, rej) => { const id = setTimeout(() => { timers.delete(id); token.stop ? rej(new Error('Đã dừng chương trình')) : res(); }, Math.max(0, +ms || 0)); timers.add(id); });
      return {
        print: (...a) => { chk(); write(a.map(show).join(' ')); },
        sleep,
        request: async (ip, req, port = Y.PORT) => { chk(); const r = pcRequest(String(ip), req, +port); await sleep(2); return r; },
        udp: {
          send: (ip, port, bytes) => { chk(); inbox().length = 0; lastFrame = Uint8Array.from(bytes); sim.udpSend(PC, String(ip), +port, lastFrame); },
          recv: async (ms = 500) => { chk(); const t0 = performance.now(); for (;;) { if (inbox().length) return inbox().shift(); if (performance.now() - t0 >= ms) return null; await sleep(10); } },
        },
        frame: req => Y.request(req), parse: b => Y.parseResponse(b), F: Y.frames, Yerc: Y,
        i32: Y.i32, readI32: Y.readI32, hex: Y.hex, fromHex: Y.fromHex, decodePos: Y.decodePos, statusText: Y.statusText,
        pulseToDeg: p => Kin.fromPulse(p), degToPulse: d => Kin.toPulse(d),
        fk: qd => Kin.poseToXYZ(Kin.pose(qd, Lab.TOOL)),
        lastFrame: () => lastFrame,
        // Bài 5 · camera trên máy tính: chụp + xử lý ảnh, trả danh sách vật (x, y, rz chỉ có khi đã hiệu chuẩn; z = độ cao mặt vật đặt ở tab Camera)
        camera: async () => { chk(); if (sim.scene !== 'bai5') throw new Error('Camera chỉ lắp ở cảnh Bài 5'); const L = sim.camSnap(); sim.camRt.pc = (sim.camRt.pc || 0) + 1; await sleep(150);
          return L.det.good.map(b => ({ u: b.u, v: b.v, ang: b.ang, area: b.area, color: b.color, colorName: b.colorName, x: b.x, y: b.y, z: sim.cam.zPick, rz: b.rz })); },
        __g: () => true,   // thay bằng bộ chặn vòng lặp khi chạy (js/jsguard.js)
      };
    }
    async function runCode() {
      if (conRun) return write('Chương trình đang chạy — nhấn Dừng trước', 'warn');
      const token = { stop: false }, A = api(token); conRun = token;
      // vòng lặp quên await sẽ chiếm luồng chính (trang treo, nút Dừng vô hiệu): chèn kiểm tra vào điều kiện vòng lặp, quá 3 s không nhường lượt thì dừng
      const wd = JsGuard.watchdog(3000, () => token.stop, () => performance.now()); A.__g = wd.g;
      let fn; try { fn = new AF(...Object.keys(A), '"use strict";\n' + JsGuard.guardLoops(conEd.ta.value)); } catch (e) { conRun = null; return write('Lỗi cú pháp: ' + e.message, 'err'); }
      const hb = setInterval(wd.beat, 100);
      write('▶ Chạy chương trình…', 'ok');
      try { await fn(...Object.values(A)); write('— Kết thúc', 'ok'); }
      catch (e) { const m = /<anonymous>:(\d+):\d+/.exec(e.stack || ''); write(`Lỗi${m && !token.stop ? ` ở dòng ${+m[1] - 3}` : ''}: ${e.message}`, token.stop ? 'warn' : 'err'); }
      finally { clearInterval(hb); token.stop = true; for (const id of token.timers || []) clearTimeout(id); if (token.timers) token.timers.clear(); if (conRun === token) conRun = null; }
    }
    conEd.host.querySelector('.edhead').addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'run') runCode();
      if (b.dataset.c === 'stop') { if (conRun) conRun.stop = true; }
      if (b.dataset.c === 'ex') { sim.pcCode = Examples.bai4Code; conEd.ta.value = sim.pcCode; conEd.ta.dispatchEvent(new Event('input')); }
      if (b.dataset.c === 'ex5') {
        sim.pcCode = Examples.bai5PcCode; conEd.ta.value = sim.pcCode; conEd.ta.dispatchEvent(new Event('input'));
        sim.withRobot(sim.robots[0], () => {
          if (!sim.P[0]) sim.P[0] = { xyz: sim.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] };
          for (const [n, xyz] of Object.entries(Examples.bai5Points)) sim.setP(+n, xyz);
          for (const [n, xyz] of Object.entries(Examples.bai5Offsets)) sim.P[n] = { xyz: xyz.slice(), q: null };
          sim.jobs.PCPICK = Examples.bai5PcJob;
        });
        sim.log('Đã nạp ví dụ camera trên máy tính: job PCPICK, điểm khay P011/P012, độ lệch P009/P038/P039' + (sim.scene !== 'bai5' ? ' — chuyển sang cảnh Bài 5 và hiệu chuẩn camera trước khi chạy' : ' — gạt robot sang REMOTE rồi nhấn ▶ Chạy'), 'ok');
      }
      if (b.dataset.c === 'clr') out.innerHTML = '';
    });

    // ---------- soạn khung MSG-SNDE ----------
    const PRE = {
      servo1: [0x83, 2, 1, 0x10, '1'], servo0: [0x83, 2, 1, 0x10, '2'], hold1: [0x83, 1, 1, 0x10, '1'], hold0: [0x83, 1, 1, 0x10, '2'],
      start: [0x86, 1, 1, 0x10, '1'], reset: [0x82, 1, 1, 0x10, '1'],
    };
    const hx = (v, n) => '0x' + v.toString(16).toUpperCase().padStart(n, '0');
    function fillPre() { const p = PRE[$('#fbPre').value]; if (!p) return; $('#fbCmd').value = hx(p[0], 2); $('#fbInst').value = p[1]; $('#fbAttr').value = p[2]; $('#fbSvc').value = hx(p[3], 2); $('#fbData').value = p[4]; fbRender(); }
    const pint = s => { s = String(s).trim(); const v = /^0x/i.test(s) ? parseInt(s, 16) : /^h[0-9a-f]+$/i.test(s) ? parseInt(s.slice(1), 16) : +s; return isFinite(v) ? v : NaN; };
    function fbFrame() {
      const vals = [pint($('#fbCmd').value), pint($('#fbInst').value), pint($('#fbAttr').value), pint($('#fbSvc').value), pint($('#fbId').value)];
      if (vals.some(isNaN)) return { err: 'Command / instance / attribute / service / request ID phải là số (ví dụ 0x83 hoặc 131)' };
      const ds = $('#fbData').value.trim(), data = ds ? ds.split(/[,\s]+/).map(pint) : [];
      if (data.some(isNaN)) return { err: 'Dữ liệu: các số nguyên cách nhau dấu phẩy' };
      const m = /^MW0*(\d+)$/i.exec($('#fbBase').value.trim()); if (!m) return { err: 'Thanh ghi đầu dạng MW100' };
      const bytes = Y.request({ cmd: vals[0], inst: vals[1], attr: vals[2], svc: vals[3], id: vals[4], data: Y.i32(data) });
      return { bytes, words: Y.toWords(bytes), base: +m[1] };
    }
    function fbRender() {
      const f = fbFrame(); if (f.err) { $('#fbInfo').textContent = f.err; $('#fbTab').innerHTML = ''; return; }
      const fl = Y.fields(f.bytes), nameAt = o => { const x = fl.find(z => o >= z.o && o < z.o + z.n); return x ? x.name : ''; };
      $('#fbInfo').textContent = `${f.bytes.length} byte = ${f.words.length} word → MW${f.base}…MW${f.base + f.words.length - 1} · DATA_SIZE = ${f.words.length}`;
      $('#fbTab').innerHTML = '<tr><th>Thanh ghi</th><th>Word (hex)</th><th>Byte thấp · cao</th><th>Trường</th></tr>' + f.words.map((w, i) => {
        const a = nameAt(2 * i), b = nameAt(2 * i + 1);
        return `<tr><td class="mono">MW${f.base + i}</td><td class="mono">H${w.toString(16).toUpperCase().padStart(4, '0')}</td><td class="mono">${Y.hex(f.bytes.subarray(2 * i, 2 * i + 2))}</td><td>${esc(a === b ? a : a + ' · ' + b)}</td></tr>`;
      }).join('');
    }
    $('#fbPre').addEventListener('change', fillPre);
    host.querySelectorAll('.fbform input').forEach(i => i.addEventListener('input', () => { if (i.id !== 'fbBase' && i.id !== 'fbId') $('#fbPre').value = 'custom'; fbRender(); }));
    $('#fbWrite').addEventListener('click', () => { const f = fbFrame(); if (f.err) return sim.log(f.err, 'warn'); f.words.forEach((w, i) => { sim.mem['MW' + (f.base + i)] = w; }); sim.log(`Đã ghi khung ${f.bytes.length} byte vào MW${f.base}…MW${f.base + f.words.length - 1}`, 'ok'); });
    $('#fbLad').addEventListener('click', () => {
      const f = fbFrame(); if (f.err) return;
      const movs = f.words.map((w, i) => `(MOV MW${f.base + i} H${w.toString(16).toUpperCase().padStart(4, '0')})`), lines = [];
      for (let i = 0; i < movs.length; i += 4) lines.push((i ? '-> ' : 'SB1 -> ') + movs.slice(i, i + 4).join(' '));
      $('#fbLadTxt').value = `// Khung ${$('#fbPre').selectedOptions[0].textContent} tai MW${f.base}..MW${f.base + f.words.length - 1}\n${lines.join('\n')}\n// Gui khi nhan ROBOT ON (doi DI/kenh cho phu hop)\nDI_3 -> (MSG-SNDE 16 2 1 1 MW${f.base} ${f.words.length})`;
      $('#fbLadBox').hidden = false;
    });
    $('#fbCopy').addEventListener('click', () => { const t = $('#fbLadTxt'); t.select(); try { navigator.clipboard.writeText(t.value).catch(() => document.execCommand('copy')); } catch (e) { try { document.execCommand('copy'); } catch (e2) { /* bỏ qua */ } } sim.log('Đã chép đoạn ladder'); });
    $('#fbIns').addEventListener('click', () => {
      sim.ladderText = (sim.ladderText.replace(/\s*$/, '') + '\n' + $('#fbLadTxt').value + '\n');
      const r = sim.ladder.load(sim.ladderText);
      if (r.errors.length) r.errors.forEach(e => sim.log(`Ladder dòng ${e.line}: ${e.msg}`, 'err')); else sim.log(`Đã thêm vào ladder và nạp: ${r.rungs.length} rung`, 'ok');
    });
    fillPre();

    // ---------- giám sát gói tin ----------
    let pmSel = null, pmKey = '', pmHover = false, pmTouch = 0;
    // giữ yên danh sách khi đang trỏ chuột / chạm vào để chọn được gói tin (danh sách đổi liên tục khi tự cập nhật)
    const pmEl = $('#pmList');
    pmEl.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pmHover = true; });
    pmEl.addEventListener('pointerleave', () => { pmHover = false; });
    pmEl.addEventListener('pointerdown', () => { pmTouch = performance.now(); });
    pmEl.addEventListener('focusin', () => { pmHover = true; }); pmEl.addEventListener('focusout', () => { pmHover = false; });
    $('#pmClear').addEventListener('click', () => { sim.net.packets.length = 0; pmSel = null; pmKey = ''; $('#pmDet').innerHTML = ''; });
    $('#pmHide').addEventListener('change', () => { pmKey = ''; });
    $('#pmList').addEventListener('click', e => { const li = e.target.closest('[data-pk]'); if (!li) return; pmSel = +li.dataset.pk; pmKey = ''; detail(); });
    const tfmt = t => { const s = Math.max(0, t); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
    const who = ip => ip === PC ? 'Máy tính' : ip === MC ? 'MP3300' : ip === sim.net.robotIp ? 'Robot' : ip;
    function detail() {
      const p = sim.net.packets.find(x => x.n === pmSel); if (!p) { $('#pmDet').innerHTML = ''; return; }
      $('#pmDet').innerHTML = `<div class="note">${esc(who(p.from))} ${esc(p.from)} → ${esc(who(p.to))} ${esc(p.to)}:${p.port} · ${p.bytes.length} byte${p.note ? ` · <span class="bad">${esc(p.note)}</span>` : ''}</div>
        <table class="fbtab"><tr><th>Byte</th><th>Trường</th><th>Hex</th><th>Giá trị</th></tr>${Y.fields(p.bytes).map(f => `<tr><td class="mono">${f.o}${f.n > 1 ? '–' + (f.o + f.n - 1) : ''}</td><td>${esc(f.name)}</td><td class="mono hexc">${esc(f.hex)}</td><td class="mono">${esc(String(f.v))}</td></tr>`).join('')}</table>
        <div class="mono hexall">${esc(Y.hex(p.bytes))}</div>`;
    }
    function pmRefresh() {
      const P = sim.net.packets, hide = $('#pmHide').checked;
      const fa = document.activeElement, focusPk = fa && $('#pmList').contains(fa) && fa.dataset ? fa.dataset.pk : null;
      const frozen = pmHover || performance.now() - pmTouch < 3000 || (focusPk != null && pmKey);
      const key = `${sim.net.seq}|${hide}|${pmSel}|${P.length}`; if (key === pmKey) return;
      $('#pmCount').textContent = `${P.length} gói gần nhất${frozen && pmKey ? ' · đang giữ yên danh sách' : ''}`;
      if (frozen && pmKey) return; pmKey = key;
      const list = P.filter(p => !hide || (p.cmd !== 0x72 && p.cmd !== 0x75)).slice(-80).reverse();
      const pl = $('#pmList'); pl.innerHTML = list.length ? list.map(p => `<li data-pk="${p.n}" class="${p.ok === false ? 'bad' : ''}${p.n === pmSel ? ' sel' : ''}" tabindex="0"><time>${tfmt(p.t)}</time><span class="mono">${esc(who(p.from))} → ${esc(who(p.to))}:${p.port}</span> ${esc(p.desc)}${p.note ? ` — ${esc(p.note)}` : ''}</li>`).join('') : '<li class="note">Chưa có gói tin nào. Nhấn Connect trong ứng dụng máy tính hoặc cho ladder gửi MSG-SNDE.</li>';
      if (focusPk != null) { const n = pl.querySelector(`[data-pk="${focusPk}"]`); if (n) n.focus({ preventScroll: true }); }
    }
    $('#pmList').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = e.target.closest('[data-pk]'); if (li) { pmSel = +li.dataset.pk; pmKey = ''; detail(); } } });

    function msgTable() {
      const rows = [];
      for (let ch = 1; ch <= 10; ch++) {
        const P = 'MSG' + ch, m = sim.mem; if (m[P + '.STS'] === undefined && !m[P + '.DONE'] && !m[P + '.ERR']) continue;
        const st = m[P + '.STS'], txt = st === 255 ? 'không có trả lời' : st === undefined ? '—' : Y.descStatus(st, m[P + '.AST'] || 0);
        rows.push(`<tr><td><code>${P}</code></td><td>DONE ${m[P + '.DONE'] ? 1 : 0} · ERR ${m[P + '.ERR'] ? 1 : 0}</td><td class="mono">STS ${st ?? '—'} · AST ${Y.hex16(m[P + '.AST'] || 0)}</td><td>${esc(txt)}</td></tr>`);
      }
      const h = rows.join('') || '<tr><td class="note">Ladder chưa gửi MSG-SNDE nào.</td></tr>';
      if ($('#fbMsg').innerHTML !== h) $('#fbMsg').innerHTML = h;
    }

    return {
      onShow() { conEd.load(); connTable(); $('#nRobIp').value = sim.net.robotIp; pmKey = ''; },
      refresh(dt) {
        $('#nMode').textContent = `robot ${sim.net.robotIp} · ${sim.mode}${sim.mode === 'REMOTE' ? '' : ' (cần REMOTE để điều khiển)'}`;
        $('#nMode').style.color = sim.mode === 'REMOTE' ? 'var(--ok)' : 'var(--warn)';
        pmRefresh(); msgTable();
        if ($('#qAuto').checked && app.connected) { autoT += dt; if (autoT > 0.25) { autoT = 0; readStatus(true); getPos(true); } }
      },
      app, loadCode(t) { sim.pcCode = t; conEd.load(); },
    };
  }
  return { mount };
})();
