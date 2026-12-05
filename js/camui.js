// camui.js — Tab "Camera" (Bài 5): xem ảnh camera ảo, chỉnh ngưỡng tách vật, bảng vật tìm thấy,
// hiệu chuẩn ảnh → robot bằng các cặp điểm (tâm vật trong ảnh ↔ TCP robot chạm tâm vật). Logic ảnh nằm ở js/vision.js.
const CamUI = (() => {
  const V = Vision, f1 = v => v.toFixed(1), f2 = v => v.toFixed(2);
  function mount(host, sim, { esc, setScene }) {
    const $ = s => host.querySelector(s);
    host.innerHTML = `
    <div class="cpanel" id="cOff" hidden><h3>Camera chỉ lắp ở cảnh Bài 5</h3>
      <p class="note">Camera công nghiệp treo phía trên palette, nhìn thẳng xuống. Chuyển sang cảnh Bài 5 để có các vật nằm lộn xộn trên palette.</p>
      <button class="pri" id="cGo">Chuẩn bị cảnh Bài 5</button></div>
    <div id="cOn">
    <div class="cpanel"><h3>Camera ảo <small id="cInfo"></small></h3>
      <div class="camview"><canvas id="cCv" width="640" height="480" aria-label="Ảnh camera nhìn xuống palette. Chạm vào một vật để chọn"></canvas></div>
      <div class="row2" style="margin-top:6px">
        <div class="seg segl" id="cMode"><button data-cm="rgb">Ảnh màu</button><button data-cm="bin">Ảnh nhị phân</button><button data-cm="res" class="on">Kết quả</button></div>
        <button class="pri" id="cSnap">Chụp ảnh</button><button id="cLive" aria-pressed="false">Chụp liên tục</button><button id="cShuffle" title="Đặt lại cảnh Bài 5 với vị trí và góc vật mới">Xáo vật mới</button>
      </div>
      <div class="camset">
        <label>Ngưỡng độ bão hòa <input type="range" min="0" max="255" id="cThr"><b class="mono" id="cThrV"></b></label>
        <label>Diện tích nhỏ nhất (px) <input type="number" min="0" max="5000" step="10" id="cMin"></label>
        <label>Độ cao mặt vật Z (mm) <input type="number" step="0.5" id="cZ"></label>
      </div>
      <p class="note">Vật có màu, palette và thân robot gần như xám → tách vật bằng <b>độ bão hòa</b> (max − min)/max. Mỗi vùng liên thông: tâm = trung bình tọa độ điểm ảnh, góc nghiêng = ¼ pha của Σ(du + i·dv)⁴ (vật vuông nên moment bậc 2 không cho biết hướng). Vùng chạm mép ảnh, quá nhỏ hoặc quá lớn bị loại.</p>
      <div class="tscroll"><table class="regs ctab" id="cBlobs"></table></div>
    </div>
    <div class="cpanel"><h3>Hiệu chuẩn ảnh → robot <small id="cCalSt"></small></h3>
      <ol class="note csteps">
        <li>Đưa robot ra ngoài khung hình, nhấn <b>Chụp ảnh</b>, chạm một vật trong ảnh (hoặc một dòng trong bảng) để chọn.</li>
        <li>JOG robot (CARTESIAN, LOW/INCH) cho TCP chạm đúng tâm mặt trên của vật đó.</li>
        <li>Nhấn <b>Ghép vật đang chọn ↔ TCP</b>. Lặp lại với ít nhất 3 vật ở các góc khác nhau của ảnh.</li>
      </ol>
      <div class="row2"><button class="pri" id="cPair">Ghép vật đang chọn ↔ TCP</button><button id="cAuto" title="Ghép tự động theo vị trí thật của vật — dùng để đối chiếu">Hiệu chuẩn mẫu (đáp án)</button><button id="cClr">Xóa hết cặp</button></div>
      <div class="tscroll" style="margin-top:8px"><table class="regs ctab" id="cPairs"></table></div>
      <div id="cCal" class="note"></div>
    </div>
    <div class="cpanel"><h3>Nối camera với robot <small>robot 1</small></h3>
      <p class="note" style="margin-top:0">OUT#14 → kích chụp (cạnh lên) · camera xử lý ${Lab.B5.delay * 1000} ms → IN#14 = ON. Camera ghi kết quả vào biến của robot: <code>B050</code> số vật, <code>B051</code> màu vật 1 (0 đỏ · 1 vàng · 2 xanh ngọc · 3 tím), <code>P050</code> = X Y Z 180 0 Rz của vật 1 (Rz = góc nghiêng, Z = độ cao mặt vật ở trên). Chưa hiệu chuẩn thì B050 = 0.</p>
      <div class="mono cio" id="cIO"></div>
    </div>
    </div>`;
    const cv = $('#cCv'), g = cv.getContext('2d'), off = document.createElement('canvas'); off.width = V.CAM.W; off.height = V.CAM.H;
    const og = off.getContext('2d');
    const st = { mode: 'res', live: false, liveT: 0, sel: null, drawn: null, drawnKey: '', pairsKey: '', blobsKey: '' };
    const last = () => sim.camRt.last;
    $('#cGo').addEventListener('click', () => setScene('bai5'));
    $('#cMode').addEventListener('click', e => { const b = e.target.closest('[data-cm]'); if (!b) return; st.mode = b.dataset.cm; $('#cMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(true); });
    $('#cSnap').addEventListener('click', () => { if (sim.scene !== 'bai5') return; sim.camSnap(); refresh(0, true); });
    $('#cLive').addEventListener('click', () => { st.live = !st.live; $('#cLive').classList.toggle('on', st.live); $('#cLive').setAttribute('aria-pressed', st.live); });
    $('#cShuffle').addEventListener('click', () => { sim.b5seed = (sim.b5seed % 9973) + 1; setScene('bai5'); st.sel = null; sim.camSnap(); sim.log(`Bộ vật mới #${sim.b5seed}: vị trí và góc nghiêng đã thay đổi`); refresh(0, true); });
    const reprocess = () => { sim.camReprocess(); refresh(0, true); };
    $('#cThr').addEventListener('input', e => { sim.cam.thr = +e.target.value; $('#cThrV').textContent = sim.cam.thr; reprocess(); });
    $('#cMin').addEventListener('change', e => { const v = +e.target.value; if (isFinite(v) && v >= 0) { sim.cam.minArea = v; reprocess(); } });
    $('#cZ').addEventListener('change', e => { const v = +e.target.value; if (isFinite(v) && e.target.value !== '') { sim.cam.zPick = v; sim.log(`Camera: độ cao mặt vật Z = ${v} mm`); } });
    // chọn vật bằng cách chạm vào ảnh hoặc dòng trong bảng
    const pick = b => { st.sel = b ? { u: b.u, v: b.v, no: b.no } : null; draw(true); blobTable(true); };
    cv.addEventListener('click', e => {
      const L = last(); if (!L) return; const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width * V.CAM.W, v = (e.clientY - r.top) / r.height * V.CAM.H;
      let best = null, bd = 30; for (const b of L.det.good) { const d = Math.hypot(b.u - u, b.v - v); if (d < bd) { bd = d; best = b; } } pick(best);
    });
    $('#cBlobs').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); e.target.click(); } });
    $('#cBlobs').addEventListener('click', e => { const tr = e.target.closest('[data-no]'); const L = last(); if (tr && L) pick(L.det.good.find(b => b.no === +tr.dataset.no)); });
    const recal = () => { const r = V.calibrate(sim.cam.pairs); sim.cam.cal = r.err ? null : r; sim.camReprocess(); refresh(0, true); return r; };
    $('#cPair').addEventListener('click', () => {
      if (!st.sel) return sim.log('Chưa chọn vật: chụp ảnh rồi chạm vào một vật trong ảnh', 'warn');
      const r1 = sim.robots[0], xyz = sim.withRobot(r1, () => sim.tcpXYZ());
      if (Math.abs(xyz[2] - sim.cam.zPick) > 5) sim.log(`Lưu ý: TCP đang ở Z = ${f1(xyz[2])} mm, mặt vật ở Z ≈ ${sim.cam.zPick} mm — hạ TCP chạm mặt vật để ghép chính xác hơn`, 'warn');
      if (sim.cam.pairs.some(p => Math.hypot(p.u - st.sel.u, p.v - st.sel.v) < 3)) return sim.log('Vật này đã được ghép — chọn vật khác', 'warn');
      sim.cam.pairs.push({ u: st.sel.u, v: st.sel.v, x: xyz[0], y: xyz[1] });
      sim.log(`Cặp ${sim.cam.pairs.length}: ảnh (${f1(st.sel.u)}, ${f1(st.sel.v)}) px ↔ robot (${f1(xyz[0])}, ${f1(xyz[1])}) mm`, 'ok');
      const r = recal(); if (r.err && sim.cam.pairs.length >= 3) sim.log('Hiệu chuẩn: ' + r.err, 'warn');
    });
    $('#cAuto').addEventListener('click', () => {
      if (sim.scene !== 'bai5') return;
      const L = sim.camSnap(), B = sim.blocks.filter(b => b.on !== 'tool');
      sim.cam.pairs = L.det.good.map(gb => { let m = null, md = 12; for (const b of B) { const p = V.project([b.x, b.y, b.z + Lab.BLOCK.h]); const d = Math.hypot(p[0] - gb.u, p[1] - gb.v); if (d < md) { md = d; m = b; } } return m && { u: gb.u, v: gb.v, x: m.x, y: m.y }; }).filter(Boolean);
      const r = recal(); sim.log(r.err ? 'Hiệu chuẩn mẫu: ' + r.err : `Hiệu chuẩn mẫu từ ${sim.cam.pairs.length} vật: sai số RMS ${f2(r.rms)} mm`, r.err ? 'warn' : 'ok');
    });
    $('#cClr').addEventListener('click', () => { sim.cam.pairs = []; recal(); sim.log('Đã xóa các cặp điểm hiệu chuẩn'); });
    $('#cPairs').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; sim.cam.pairs.splice(+b.dataset.del, 1); recal(); });

    // ---------- vẽ ảnh ----------
    function draw(force) {
      const L = last(), key = `${st.mode}|${st.sel ? st.sel.u + ',' + st.sel.v : ''}`;
      if (!force && L === st.drawn && key === st.drawnKey) return; st.drawn = L; st.drawnKey = key;
      g.fillStyle = '#16191d'; g.fillRect(0, 0, cv.width, cv.height);
      if (!L) { g.fillStyle = '#9aa3ad'; g.font = '22px sans-serif'; g.textAlign = 'center'; g.fillText('Chưa có ảnh — nhấn “Chụp ảnh”', cv.width / 2, cv.height / 2); return; }
      const { W, H } = L.img, k = cv.width / W, id = og.createImageData(W, H);
      if (st.mode === 'bin') { const m = L.det.mask; for (let i = 0; i < W * H; i++) { const c = m[i] ? 255 : 0; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = c; id.data[i * 4 + 3] = 255; } }
      else { id.data.set(L.img.data); if (st.mode === 'res') for (let i = 0; i < W * H; i++) if (!L.det.mask[i]) for (let c = 0; c < 3; c++) id.data[i * 4 + c] *= 0.55; }
      og.putImageData(id, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(off, 0, 0, cv.width, cv.height);
      if (st.mode === 'rgb') return;
      g.lineWidth = 2; g.font = 'bold 15px sans-serif'; g.textAlign = 'center';
      for (const b of L.det.blobs) {
        if (b.ok) continue; if (b.area < 20) continue;
        const [u0, v0, u1, v1] = b.bbox; g.setLineDash([5, 4]); g.strokeStyle = '#ff6b5e'; g.strokeRect(u0 * k, v0 * k, (u1 - u0 + 1) * k, (v1 - v0 + 1) * k); g.setLineDash([]);
      }
      for (const b of L.det.good) {
        const x = b.u * k, y = b.v * k, h = Math.sqrt(b.area) * k / 2, a = b.ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), sel = st.sel && Math.hypot(st.sel.u - b.u, st.sel.v - b.v) < 2;
        g.strokeStyle = sel ? '#ffd23f' : '#3ee07a'; g.lineWidth = sel ? 3 : 2;
        g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j], q) => { const px = x + h * (i * c - j * s), py = y + h * (i * s + j * c); q ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.stroke();
        g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x + 8, y); g.moveTo(x, y - 8); g.lineTo(x, y + 8); g.stroke();
        g.strokeStyle = '#4aa3ff'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + c * (h + 14), y + s * (h + 14)); g.stroke();
        g.fillStyle = sel ? '#ffd23f' : '#fff'; g.fillText(String(b.no), x, y - h - 8);
      }
      // các cặp hiệu chuẩn
      g.strokeStyle = '#ff9f1c'; g.lineWidth = 2;
      for (const p of sim.cam.pairs) { g.beginPath(); g.arc(p.u * k, p.v * k, 5, 0, 7); g.stroke(); }
    }
    function blobTable(force) {
      const L = last(), cal = sim.cam.cal;
      const key = L ? `${L.t}|${L.det.good.length}|${!!cal}|${st.sel ? st.sel.no : ''}|${sim.cam.thr}|${sim.cam.minArea}|${L.det.blobs.length}` : '';
      if (!force && key === st.blobsKey) return; st.blobsKey = key;
      if (!L) { $('#cBlobs').innerHTML = ''; return; }
      const bad = L.det.blobs.filter(b => !b.ok && b.area >= 20);
      $('#cBlobs').innerHTML = `<tr><th>#</th><th>Tâm u, v (px)</th><th>Góc ảnh</th><th>Diện tích</th><th>Màu</th><th>Robot X, Y (mm)</th><th>Rz</th></tr>`
        + (L.det.good.length ? L.det.good.map(b => `<tr data-no="${b.no}" class="${st.sel && st.sel.no === b.no && Math.hypot(st.sel.u - b.u, st.sel.v - b.v) < 2 ? 'sel' : ''}" tabindex="0"><td>${b.no}</td><td class="mono">${f1(b.u)}, ${f1(b.v)}</td><td class="mono">${f1(b.ang)}°</td><td class="mono">${b.area}</td><td><span class="cdot" style="background:rgb(${V.COLORS[b.color].map(c => Math.round(c * 255)).join(',')})"></span>${esc(b.colorName)}</td>${cal ? `<td class="mono">${f1(b.x)}, ${f1(b.y)}</td><td class="mono">${f1(b.rz)}°</td>` : '<td colspan="2" class="note">chưa hiệu chuẩn</td>'}</tr>`).join('') : '<tr><td colspan="7" class="note">Không tìm thấy vật nào — thử giảm ngưỡng hoặc kiểm tra robot có che khung hình không.</td></tr>')
        + bad.map(b => `<tr class="rej"><td>–</td><td class="mono">${f1(b.u)}, ${f1(b.v)}</td><td></td><td class="mono">${b.area}</td><td colspan="3">bị loại: ${esc(b.why)}</td></tr>`).join('');
    }
    function pairTable() {
      const P = sim.cam.pairs, cal = sim.cam.cal, key = JSON.stringify(P) + (cal ? cal.rms : '');
      if (key === st.pairsKey) return; st.pairsKey = key;
      $('#cPairs').innerHTML = P.length ? `<tr><th>Cặp</th><th>Ảnh u, v (px)</th><th>Robot X, Y (mm)</th><th>Sai số</th><th></th></tr>` + P.map((p, i) => `<tr><td>${i + 1}</td><td class="mono">${f1(p.u)}, ${f1(p.v)}</td><td class="mono">${f1(p.x)}, ${f1(p.y)}</td><td class="mono">${cal ? f2(cal.res[i]) + ' mm' : '—'}</td><td><button data-del="${i}" aria-label="Xóa cặp ${i + 1}">×</button></td></tr>`).join('') : '<tr><td class="note">Chưa có cặp điểm nào.</td></tr>';
      const r = P.length >= 3 ? V.calibrate(P) : null;
      $('#cCal').innerHTML = cal ? `<div class="mono calm">X = ${f2(cal.a)}·u ${cal.b < 0 ? '−' : '+'} ${f2(Math.abs(cal.b))}·v ${cal.c < 0 ? '−' : '+'} ${f1(Math.abs(cal.c))}<br>Y = ${f2(cal.d)}·u ${cal.e < 0 ? '−' : '+'} ${f2(Math.abs(cal.e))}·v ${cal.f < 0 ? '−' : '+'} ${f1(Math.abs(cal.f))}</div>
        Tỉ lệ <b>${cal.scale.toFixed(3)} mm/px</b> · trục u của ảnh lệch <b>${f1(cal.rot)}°</b> so với trục X robot · ảnh ${cal.mirror ? '<b>bị lật</b> (v hướng xuống, Y robot hướng lên)' : 'không lật'} · sai số RMS <b style="color:${cal.rms < 1 ? 'var(--ok)' : 'var(--warn)'}">${f2(cal.rms)} mm</b>${cal.rms >= 1 ? ' — có cặp ghép chưa chuẩn, xóa cặp có sai số lớn rồi ghép lại' : ''}${P.length === 3 ? '<br>Chỉ 3 cặp thì sai số luôn bằng 0 (vừa đủ 6 ẩn) — thêm cặp thứ 4 để kiểm chứng.' : ''}`
        : r && r.err ? `<span style="color:var(--warn)">${esc(r.err)}</span>` : `Cần ít nhất 3 cặp điểm. Phép biến đổi affine X = a·u + b·v + c, Y = d·u + e·v + f bù cả tỉ lệ, góc lắp camera, lệch tâm và việc ảnh bị lật.`;
      $('#cCalSt').textContent = cal ? `${P.length} cặp · RMS ${f2(cal.rms)} mm` : 'chưa hiệu chuẩn';
      $('#cCalSt').style.color = cal ? 'var(--ok)' : 'var(--warn)';
    }
    function refresh(dt, force) {
      const on = sim.scene === 'bai5'; $('#cOff').hidden = on; $('#cOn').hidden = !on; if (!on) return;
      if (st.live) { st.liveT += dt; if (st.liveT >= 0.3) { st.liveT = 0; sim.camSnap(); } }
      const thr = $('#cThr'); if (document.activeElement !== thr) thr.value = sim.cam.thr; $('#cThrV').textContent = sim.cam.thr;
      for (const [id, k] of [['#cMin', 'minArea'], ['#cZ', 'zPick']]) { const i = $(id); if (document.activeElement !== i) i.value = sim.cam[k]; }
      const L = last(), rt = sim.camRt;
      $('#cInfo').textContent = L ? `ảnh lúc ${fmt(L.t)} · ${L.det.good.length} vật${rt.busy > 0 ? ' · đang xử lý…' : ''}` : 'chưa chụp';
      draw(force); blobTable(force); pairTable();
      const r1 = sim.robots[0], P = r1.P[50];
      const io = `OUT#14 ${r1.out[14] ? '■' : '□'}   IN#14 ${rt.done ? '■' : '□'}   số lần chụp ${rt.count}<br>B050 = ${r1.vars.B050 || 0}   B051 = ${r1.vars.B051 || 0}<br>P050 = ${P ? P.xyz.map(f1).join(', ') : '—'}`;
      if ($('#cIO').innerHTML !== io) $('#cIO').innerHTML = io;
    }
    const fmt = t => { const s = Math.floor(t); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
    return { refresh, onShow() { if (sim.scene === 'bai5' && !last()) sim.camSnap(); refresh(0, true); } };
  }
  return { mount };
})();
