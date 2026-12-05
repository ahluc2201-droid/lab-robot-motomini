// scene.js — Dựng mô hình 3D phòng thí nghiệm từ trạng thái Lab.Sim
const Scene3D = (() => {
  const { Node, box, cyl, sphere, plane, rbox } = GL3D;
  const G = Lab.GEO, BL = Lab.BLOCK;
  const C0 = {
    blue: [0.12, 0.33, 0.68], blueD: [0.08, 0.22, 0.48], white: [0.9, 0.91, 0.92], grey: [0.62, 0.64, 0.67], dark: [0.16, 0.17, 0.19],
    alu: [0.74, 0.76, 0.79], floor: [0.58, 0.6, 0.6], wall: [0.86, 0.86, 0.84], wood: [0.62, 0.5, 0.36], belt: [0.12, 0.32, 0.22],
    yellow: [0.95, 0.78, 0.12], red: [0.82, 0.18, 0.15], green: [0.2, 0.7, 0.3], black: [0.07, 0.07, 0.08], steel: [0.5, 0.52, 0.55],
  };
  const C = C0;
  const BLOCK_COLORS = [[0.78, 0.25, 0.2], [0.92, 0.66, 0.15], [0.16, 0.55, 0.6], [0.45, 0.35, 0.7], [0.4, 0.62, 0.25]];
  const geoCache = new Map();
  const G1 = (key, f) => { if (!geoCache.has(key)) geoCache.set(key, f()); return geoCache.get(key); };
  const B = (w, d, h, opt = {}) => new Node({ geo: G1(`b${w},${d},${h}`, () => box(w, d, h)), ...opt });
  const Cy = (r0, r1, h, axis = 'z', opt = {}) => new Node({ geo: G1(`c${r0},${r1},${h},${axis}`, () => cyl(r0, r1, h, 28, axis)), ...opt });

  function label(text, w, h, { bg = 'rgba(0,0,0,0)', fg = '#111', font = 'bold 54px sans-serif', border } = {}) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const g = cv.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
    if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(4, 4, cv.width - 8, cv.height - 8); }
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    String(text).split('\n').forEach((t, i, a) => g.fillText(t, cv.width / 2, cv.height / 2 + (i - (a.length - 1) / 2) * 62));
    return cv;
  }

  function build(R) {
    const root = R.root, S = {};
    // ---------- phòng ----------
    const FZ = -760;
    root.add(B(9000, 8000, 10, { p: [400, 0, FZ - 5], color: C.floor, shine: 0.05 }));
    // vạch an toàn vàng-đen quanh khu robot
    for (const [x, y, w, d] of [[100, -620, 1500, 30], [100, 720, 1500, 30], [-650, 50, 30, 1370], [850, 50, 30, 1370]]) root.add(B(w, d, 2, { p: [x, y, FZ + 1], color: C.yellow, shine: 0 }));
    root.add(B(40, 8000, 3200, { p: [-1700, 0, FZ + 1600], color: C.wall, shine: 0 }));
    root.add(B(9000, 40, 3200, { p: [400, 3000, FZ + 1600], color: C.wall, shine: 0 }));
    const board = root.add(new Node({ geo: G1('pl2', () => plane(1800, 900)), p: [-1675, 900, 700], r: [Math.PI / 2, 0, Math.PI / 2], color: [1, 1, 1], tex: label('PHÒNG THÍ NGHIỆM KỸ THUẬT ROBOT\nBộ thí nghiệm MotoMINI · MP3300', 1800, 900, { bg: '#f7f7f4', fg: '#1d3557', font: 'bold 30px sans-serif', border: '#9aa' }) }));
    board.noCull = true;

    // ---------- bàn robot (khung nhôm định hình) ----------
    const T = { x0: -270, x1: 470, y0: -370, y1: 470 };
    root.add(B(T.x1 - T.x0, T.y1 - T.y0, 20, { p: [(T.x0 + T.x1) / 2, (T.y0 + T.y1) / 2, -10], color: [0.8, 0.81, 0.82], shine: 0.15 }));
    for (const x of [T.x0 + 20, T.x1 - 20]) for (const y of [T.y0 + 20, T.y1 - 20]) root.add(B(40, 40, 740, { p: [x, y, -390], color: C.alu }));
    for (const y of [T.y0 + 20, T.y1 - 20]) root.add(B(T.x1 - T.x0, 40, 40, { p: [(T.x0 + T.x1) / 2, y, -620], color: C.alu }));
    // tấm chắn trong suốt 2 phía sau/bên
    root.add(B(4, T.y1 - T.y0, 500, { p: [T.x0, (T.y0 + T.y1) / 2, 250], color: [0.7, 0.85, 0.95], alpha: 0.18 }));
    for (const y of [T.y0, T.y1]) for (const z of [0, 500]) root.add(B(T.x1 - T.x0, 20, 20, { p: [(T.x0 + T.x1) / 2, y, z], color: C.alu }));
    for (const x of [T.x0, T.x1]) for (const y of [T.y0, T.y1]) root.add(B(20, 20, 500, { p: [x, y, 250], color: C.alu }));

    // ---------- robot MotoMINI ----------
    S.robot = buildRobot(root);
    // ---------- Bài 6: robot 2, trạm đệm, khu xếp hàng, hộp giao thoa ----------
    const B6 = Lab.B6;
    S.robot2 = buildRobot(root, [0.15, 0.42, 0.62]);
    S.robot2.base.p = B6.r2.p.slice(); S.robot2.base.r = [0, 0, B6.r2.yaw * Kin.RAD];
    S.b6 = root.add(new Node({ p: [0, 0, 0] }));
    S.b6.add(B(36, 36, 1, { p: [B6.buffer[0], B6.buffer[1], G.palette.top + 0.6], color: [0.15, 0.55, 0.35], shine: 0 }));     // trạm đệm
    S.b6.add(B(14, 14, 18, { p: [B6.buffer[0] - 30, B6.buffer[1], G.palette.top + 9], color: [0.95, 0.6, 0.1] }));          // cảm biến trạm đệm
    S.b6.add(B(56, 56, 1, { p: [B6.out[0], B6.out[1], 0.6], color: [0.3, 0.33, 0.4], shine: 0 }));                          // khu xếp hàng
    S.bufSensor = S.b6.children[1];
    S.zone = root.add(B(1, 1, 1, { color: [0.95, 0.75, 0.15], alpha: 0.16 }));
    S.zone.noCull = true;
    // ---------- Bài 5: camera treo trên palette + khay đích ----------
    const CAMP = Vision.CAM.pos, B5 = Lab.B5;
    // ---------- Bài 8: tấm pallet 2×3 trên palette + máy cấp phôi ở đầu băng tải ----------
    {
      const B8 = Lab.B8, pl = B8.plate, cv8 = G.conveyor;
      S.b8 = root.add(new Node({ p: [0, 0, 0] }));
      // tấm gỗ: 3 thanh ván dọc (không vẽ vân nhỏ — thu nhỏ trên màn hình sẽ bị lấm tấm), ô vuông viền đậm + số thứ tự
      const pc = document.createElement('canvas'); pc.width = 360; pc.height = Math.round(360 * (pl.x1 - pl.x0) / (pl.y1 - pl.y0));
      { const g = pc.getContext('2d'), k = pc.width / (pl.y1 - pl.y0); g.fillStyle = '#d2ad74'; g.fillRect(0, 0, pc.width, pc.height);
        g.fillStyle = 'rgba(120,80,35,.18)'; for (let i = 0; i < 3; i++) g.fillRect(0, i * pc.height / 3 + pc.height / 3 - 3, pc.width, 6);
        g.strokeStyle = '#3a2f24'; g.lineWidth = 5; g.fillStyle = '#3a2f24'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        B8.cells.forEach(([x, y], i) => { const u = (y - pl.y0) * k, v = (x - pl.x0) * k, h = 30 * k; g.strokeRect(u - h / 2, v - h / 2, h, h); g.fillText(String(i + 1), u, v); }); }
      S.b8plate = S.b8.add(new Node({ geo: G1('b8plate', () => plane(pl.y1 - pl.y0, pl.x1 - pl.x0)), p: [(pl.x0 + pl.x1) / 2, (pl.y0 + pl.y1) / 2, G.palette.top + 0.5], r: [0, 0, Math.PI / 2], color: [1, 1, 1], tex: pc, shine: 0.05 }));
      // máy cấp phôi: phễu treo trên đầu băng tải, khe ra phía dưới
      const fy = cv8.y1 - 20, fz = cv8.top + 32;
      S.b8.add(B(56, 10, 70, { p: [cv8.x, fy + 22, fz + 35], color: C.steel }));
      S.b8.add(B(56, 10, 70, { p: [cv8.x, fy - 22, fz + 35], color: C.steel }));
      S.b8.add(B(10, 54, 70, { p: [cv8.x - 23, fy, fz + 35], color: C.steel }));
      S.b8.add(B(10, 54, 70, { p: [cv8.x + 23, fy, fz + 35], color: C.steel }));
      for (const s of [-1, 1]) S.b8.add(B(8, 8, fz + 30, { p: [cv8.x + s * 50, fy, (fz + 30) / 2], color: C.alu }));
      S.b8.add(B(108, 12, 8, { p: [cv8.x, fy, fz + 30], color: C.alu }));
      S.b8Count = S.b8.add(new Node({ geo: G1('b8lbl', () => plane(54, 24)), p: [cv8.x + 28.5, fy, fz + 50], r: [Math.PI / 2, 0, Math.PI / 2], color: [1, 1, 1], tex: label('CẤP PHÔI', 54, 24, { bg: '#f2c230', fg: '#222', font: 'bold 15px sans-serif' }) }));
      S.b8.visible = false;
    }
    S.b5 = root.add(new Node({ p: [0, 0, 0] }));
    S.b5.add(B(30, 30, 690, { p: [CAMP[0], -340, 345], color: C.alu }));                                    // cột
    S.b5.add(B(30, 340 - 175 + 30, 30, { p: [CAMP[0], (-340 + CAMP[1]) / 2, 675], color: C.alu }));          // tay đỡ
    S.b5.add(B(56, 56, 66, { p: [CAMP[0], CAMP[1], CAMP[2] + 40], color: [0.2, 0.22, 0.25] }));              // thân camera
    S.b5.add(Cy(15, 15, 16, 'z', { p: [CAMP[0], CAMP[1], CAMP[2] - 9], color: C.black }));                   // ống kính
    S.camLed = S.b5.add(B(8, 4, 8, { p: [CAMP[0] + 18, CAMP[1] - 30, CAMP[2] + 50], color: C.green }));
    for (const [x, y] of B5.tray) { S.b5.add(B(31, 31, 1, { p: [x, y, 0.5], color: [0.22, 0.24, 0.27], shine: 0 })); S.b5.add(B(27, 27, 1, { p: [x, y, 0.8], color: [0.72, 0.74, 0.76], shine: 0 })); }
    S.camFov = [[0, 0], [Vision.CAM.W, 0], [Vision.CAM.W, Vision.CAM.H], [0, Vision.CAM.H]].map(([u, v]) => [...Vision.backProject(u, v, G.palette.top + 0.5), G.palette.top + 0.5]);
    // các khung tọa độ (vẽ bằng đường)
    // ---------- palette ----------
    const pal = G.palette, pw = pal.x1 - pal.x0, ph = pal.y1 - pal.y0;
    // chữ trên palette đọc xuôi khi đứng phía trước robot (nhìn về -X)
    const pcv = document.createElement('canvas'); pcv.width = 720; pcv.height = Math.round(720 * pw / ph);
    { const g = pcv.getContext('2d'), k = pcv.width / ph; g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, pcv.width, pcv.height); g.strokeStyle = '#333'; g.lineWidth = 3; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#333';
      for (const [n, [x, y]] of Object.entries(pal.cells)) { const u = (y - pal.y0) * k, v = (x - pal.x0) * k, s = 34 * k; g.strokeRect(u - s / 2, v - s / 2, s, s); g.fillText(n, u, v + s / 2 + 30); } }
    root.add(B(pw, ph, pal.top, { p: [(pal.x0 + pal.x1) / 2, (pal.y0 + pal.y1) / 2, pal.top / 2 - 0.2], color: [0.85, 0.82, 0.74] }));
    const ptop = root.add(new Node({ geo: G1('palt', () => plane(ph, pw)), p: [(pal.x0 + pal.x1) / 2, (pal.y0 + pal.y1) / 2, pal.top + 0.3], r: [0, 0, Math.PI / 2], color: [1, 1, 1], tex: pcv, shine: 0 }));
    S.palette = ptop;

    // ---------- băng tải ----------
    const cv = G.conveyor, cl = cv.y1 - cv.y0, cy0 = (cv.y0 + cv.y1) / 2;
    for (const s of [-1, 1]) root.add(B(8, cl + 30, 40, { p: [cv.x + s * (cv.w / 2 + 6), cy0, cv.top - 12], color: C.alu }));
    root.add(B(cv.w, cl, 6, { p: [cv.x, cy0, cv.top - 3], color: C.belt, shine: 0.05 }));
    for (const y of [cv.y0, cv.y1]) root.add(Cy(13, 13, cv.w + 2, 'x', { p: [cv.x - cv.w / 2 - 1, y, cv.top - 13], color: C.dark }));
    for (const y of [cv.y0 + 40, cv.y1 - 40]) for (const s of [-1, 1]) root.add(B(30, 30, cv.top - 25, { p: [cv.x + s * (cv.w / 2 - 5), y, (cv.top - 25) / 2], color: C.alu }));
    root.add(Cy(28, 28, 70, 'x', { p: [cv.x + cv.w / 2 + 10, cv.y1 - 10, cv.top - 25], color: [0.25, 0.3, 0.38] }));   // động cơ cảm ứng
    root.add(B(cv.w + 30, 6, 30, { p: [cv.x, cv.y0 - 4, cv.top + 12], color: C.alu }));   // chặn cuối
    // cảm biến quang
    S.sensorL = root.add(B(14, 14, 40, { p: [cv.x - cv.w / 2 - 20, cv.sensorY, cv.top + 15], color: [0.95, 0.6, 0.1] }));
    root.add(B(14, 14, 40, { p: [cv.x + cv.w / 2 + 20, cv.sensorY, cv.top + 15], color: C.dark }));
    S.belt = [];
    for (let i = 0; i < 14; i++) S.belt.push(root.add(B(cv.w - 2, 4, 1.2, { p: [cv.x, 0, cv.top + 0.4], color: [0.08, 0.2, 0.14], shine: 0 })));

    // ---------- mâm xoay (trục A) ----------
    const ro = G.rotary;
    root.add(Cy(60, 60, ro.top - 12, 'z', { p: [ro.cx, ro.cy, 0], color: C.dark }));
    S.disk = root.add(new Node({ p: [ro.cx, ro.cy, ro.top - 12] }));
    S.disk.add(Cy(ro.r, ro.r, 12, 'z', { color: [0.88, 0.88, 0.86] }));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; S.disk.add(B(30, 30, 1, { p: [ro.slotR * Math.cos(a), ro.slotR * Math.sin(a), 12.3], r: [0, 0, a], color: C.black, shine: 0 })); }
    S.disk.add(B(30, 30, 1, { p: [0, 0, 12.3], color: C.black, shine: 0 }));
    S.disk.add(B(10, 6, 8, { p: [ro.r - 4, 0, 2], color: C.red }));   // cam HOME_A

    // ---------- thanh trượt B (ngang) / C (đứng) ----------
    const sl = G.slide, bx0 = 40, bx1 = 400;
    for (const x of [bx0, bx1]) root.add(B(40, 40, sl.beamZ + 20, { p: [x, sl.y + 60, (sl.beamZ + 20) / 2], color: C.alu }));
    root.add(B(bx1 - bx0 + 40, 60, 50, { p: [(bx0 + bx1) / 2, sl.y + 60, sl.beamZ], color: C.dark }));
    root.add(Cy(5, 5, bx1 - bx0, 'x', { p: [bx0, sl.y + 30, sl.beamZ], color: C.steel }));
    root.add(B(60, 50, 60, { p: [bx1 + 50, sl.y + 60, sl.beamZ], color: [0.25, 0.27, 0.3] }));   // servo B
    S.carB = root.add(new Node({ p: [sl.xHome, sl.y, sl.beamZ] }));
    S.carB.add(B(70, 40, 80, { p: [0, 20, 0], color: [0.2, 0.22, 0.25] }));
    S.carB.add(B(50, 40, 40, { p: [0, -10, 40], color: [0.25, 0.27, 0.3] }));                     // servo C
    S.carC = S.carB.add(new Node({ p: [0, 0, 0] }));
    S.carC.add(B(30, 16, 240, { p: [0, -8, 22 + 120], color: C.alu }));
    S.carC.add(Cy(9, 9, 22, 'z', { p: [0, 0, 0], color: C.dark }));
    S.mag2 = S.carC.add(Cy(9, 9, 2, 'z', { p: [0, 0, 0], color: C.red }));
    for (const [x, c] of [[sl.xHome - 12, C.red], [sl.xHome, C.green], [sl.xHome + 292, C.red]]) root.add(B(6, 10, 10, { p: [x, sl.y + 32, sl.beamZ - 30], color: c }));

    // ---------- tủ thiết bị điều khiển ----------
    const RX = -560, RY0 = -350, RY1 = 520;
    root.add(B(40, 40, 1900, { p: [RX, RY0, FZ + 950], color: C.alu })); root.add(B(40, 40, 1900, { p: [RX, RY1, FZ + 950], color: C.alu }));
    root.add(B(20, RY1 - RY0, 1880, { p: [RX - 20, (RY0 + RY1) / 2, FZ + 950], color: [0.9, 0.9, 0.88] }));
    root.add(B(500, RY1 - RY0 + 40, 30, { p: [RX + 200, (RY0 + RY1) / 2, FZ + 380], color: [0.82, 0.83, 0.84] }));
    // YRC1000micro (kệ dưới). Khối đơn giản được thay bằng lưới CAD khi tải xong (useCtrlModel):
    // gốc nút yrc = giữa mép dưới của mặt đấu nối, mặt này quay ra phía phòng (+X)
    S.yrc = root.add(new Node({ p: [RX + 344, 0, FZ + 395] }));
    S.yrcPrim = [
      S.yrc.add(B(330, 420, 120, { p: [-165, 0, 60], color: [0.88, 0.89, 0.9] })),
      S.yrc.add(new Node({ geo: G1('lbYRC', () => plane(300, 70)), p: [2, 0, 60], r: [Math.PI / 2, 0, Math.PI / 2], color: [1, 1, 1], tex: label('YRC1000micro', 300, 70, { bg: '#e8eaec', fg: '#223', font: 'bold 60px sans-serif' }) })),
    ];
    S.yrcLabel = S.yrc.add(new Node({ geo: G1('lbYRC2', () => plane(240, 46)), p: [-120, 0, 185.4], r: [0, 0, Math.PI / 2], color: [1, 1, 1], tex: label('YRC1000micro', 240, 46, { bg: '#e8eaec', fg: '#223', font: 'bold 38px sans-serif' }) }));
    S.yrcLabel.visible = false;
    S.yrcLamp = S.yrc.add(B(4, 14, 14, { p: [2, -170, 95], color: C.green }));
    const face = (y, z, w, h, col, txt) => { root.add(B(60, w, h, { p: [RX + 20, y, z], color: col })); if (txt) root.add(new Node({ geo: G1(`lb${txt}${w}`, () => plane(w - 10, 36)), p: [RX + 51, y, z + h / 2 - 22], r: [Math.PI / 2, 0, Math.PI / 2], color: [1, 1, 1], tex: label(txt, w - 10, 36, { fg: '#fff', bg: 'rgba(0,0,0,0.45)', font: 'bold 44px sans-serif' }) })); };
    face(-200, 1050 + FZ, 150, 220, [0.2, 0.22, 0.25], 'MP3300');
    for (let i = 0; i < 3; i++) face(-80 + i * 55, 1030 + FZ, 45, 200, [0.12, 0.12, 0.14], null);
    face(-40, 760 + FZ, 120, 200, [0.18, 0.2, 0.24], 'J1000');
    // HMI
    root.add(B(40, 260, 180, { p: [RX + 30, 360, 1080 + FZ], color: C.dark }));
    S.hmi = root.add(new Node({ geo: G1('hmi', () => plane(230, 150)), p: [RX + 51, 360, 1080 + FZ], r: [Math.PI / 2, 0, Math.PI / 2], color: [0.2, 0.4, 0.6], emit: 0.4 }));
    // Control Panel + I/O Box với đèn
    root.add(B(50, 300, 200, { p: [RX + 25, 350, 820 + FZ], color: [0.85, 0.85, 0.83] }));
    root.add(B(50, 300, 140, { p: [RX + 25, 350, 620 + FZ], color: [0.85, 0.85, 0.83] }));
    S.panelLamps = []; S.ioLamps = []; S.panelBtns = [];
    for (let i = 0; i < 8; i++) {
      S.panelLamps.push(root.add(Cy(9, 9, 8, 'x', { p: [RX + 50, 225 + i * 35, 870 + FZ], color: [0.15, 0.5, 0.2] })));
      root.add(B(12, 14, 26, { p: [RX + 52, 225 + i * 35, 820 + FZ], color: C.dark }));
      S.ioLamps.push(root.add(Cy(9, 9, 8, 'x', { p: [RX + 50, 225 + i * 35, 650 + FZ], color: [0.15, 0.5, 0.2] })));
      root.add(B(12, 14, 26, { p: [RX + 52, 225 + i * 35, 600 + FZ], color: [0.2, 0.3, 0.8] }));
    }
    [[C.green], [C.red], [C.yellow], [[0.2, 0.4, 0.9]]].forEach(([c], i) => S.panelBtns.push(root.add(Cy(14, 14, 10, 'x', { p: [RX + 50, 250 + i * 70, 775 + FZ], color: c }))));
    // bộ lập trình treo trên móc
    const pend = root.add(new Node({ p: [RX + 60, -300, 820 + FZ], r: [0, -0.2, 0] }));
    pend.add(B(40, 170, 260, { color: [0.15, 0.16, 0.18] }));
    pend.add(new Node({ geo: G1('pscr', () => plane(130, 100)), p: [21, 0, 40], r: [Math.PI / 2, 0, Math.PI / 2], color: [0.3, 0.55, 0.85], emit: 0.5 }));
    pend.add(Cy(16, 16, 12, 'x', { p: [20, 60, 115], color: C.red }));

    // ---------- bàn máy tính (Bài 4) ----------
    const DX = 700, DY = -1100;
    root.add(B(1200, 650, 30, { p: [DX, DY, FZ + 735], color: C.wood }));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) root.add(B(40, 40, 720, { p: [DX + sx * 560, DY + sy * 280, FZ + 360], color: C.dark }));
    const mon = root.add(new Node({ p: [DX + 60, DY - 180, FZ + 750] }));
    mon.add(B(160, 40, 20, { p: [0, 0, 10], color: C.dark })); mon.add(B(20, 20, 200, { p: [0, 0, 110], color: C.dark }));
    mon.add(B(560, 30, 330, { p: [0, -8, 330], color: C.dark }));
    S.monitor = mon.add(new Node({ geo: G1('mon', () => plane(530, 300)), p: [0, 8, 330], r: [Math.PI / 2, 0, Math.PI], color: [0.15, 0.25, 0.4], emit: 0.5, tex: label('Qt · YRC Ethernet\n192.168.1.11 : 10040', 530, 300, { bg: '#102236', fg: '#9fd3ff', font: 'bold 36px monospace' }) }));
    S.monitor.noCull = true;
    root.add(B(440, 150, 15, { p: [DX + 60, DY + 20, FZ + 758], color: [0.2, 0.2, 0.22] }));
    // tủ đồ / ghế đơn giản
    root.add(B(500, 500, 450, { p: [DX + 60, DY + 450, FZ + 225], color: [0.3, 0.32, 0.36] }));

    // ---------- vật thể ----------
    S.blocks = new Map();
    S.root = root;
    // bóng đổ: mọi vật đặt trên mặt bàn (gốc nằm trong mép bàn, từ mặt bàn trở lên, không trong suốt) đổ bóng xuống bàn và palette
    const onTable = n => n.p[0] >= T.x0 && n.p[0] <= T.x1 && n.p[1] >= T.y0 && n.p[1] <= T.y1 && n.p[2] >= -1 && n.alpha >= 1;
    root.children.forEach(n => { if (onTable(n)) n.cast = true; });
    S.robot.base.cast = S.robot2.base.cast = true;
    R.shadow.planes = [{ z: 0, x0: T.x0, x1: T.x1, y0: T.y0, y1: T.y1 }, { z: pal.top, x0: pal.x0, x1: pal.x1, y0: pal.y0, y1: pal.y1 }];
    return S;
  }

  function buildRobot(root, col) {
    const K = Kin, n = {}, C = col ? { ...C0, blue: col, blueD: col.map(v => v * 0.7) } : C0;
    n.base = root.add(new Node({ p: [0, 0, 0] }));
    n.base.add(new Node({ geo: G1('rb0', () => rbox(191, 124, 16, 12)), p: [0, 0, 8], color: C.blue }));
    n.base.add(new Node({ geo: G1('rb1', () => rbox(120, 110, 44, 30)), p: [-10, 0, 38], color: C.blue }));
    n.base.add(Cy(8, 8, 30, 'x', { p: [-80, 0, 30], color: C.dark }));             // đầu nối cáp
    n.S = n.base.add(new Node({ p: [0, 0, 60] }));
    n.S.add(Cy(48, 46, 20, 'z', { p: [0, 0, 0], color: C.blueD }));
    n.S.add(new Node({ geo: G1('rsh', () => rbox(80, 95, 50, 28)), p: [12, 0, 38], color: C.blue }));
    n.L = n.S.add(new Node({ p: [K.A1, 0, K.D1 - 60] }));
    n.L.add(Cy(34, 34, 22, 'y', { p: [0, 30, 0], color: C.blueD }));
    n.L.add(Cy(26, 26, 14, 'y', { p: [0, -44, 0], color: C.white }));
    n.L.add(new Node({ geo: G1('rla', () => rbox(44, 52, K.A2, 20)), p: [0, 0, K.A2 / 2], color: C.blue }));
    n.U = n.L.add(new Node({ p: [0, 0, K.A2] }));
    n.U.add(Cy(28, 28, 72, 'y', { p: [0, -36, 0], color: C.blue }));
    n.U.add(Cy(22, 22, 10, 'y', { p: [0, 36, 0], color: C.white }));
    n.U.add(new Node({ geo: G1('rua', () => rbox(70, 48, 52, 18)), p: [-6, 0, 0], r: [0, Math.PI / 2, 0], color: C.blue }));
    n.U.add(Cy(23, 21, 70, 'x', { p: [10, 0, 0], color: C.blue }));
    n.R = n.U.add(new Node({ p: [80, 0, 0] }));
    n.R.add(Cy(20, 18, K.D4 - 80 - 12, 'x', { p: [0, 0, 0], color: C.blue }));
    for (const s of [-1, 1]) n.R.add(B(36, 8, 36, { p: [K.D4 - 80, s * 17, 0], color: C.blue }));
    n.B = n.R.add(new Node({ p: [K.D4 - 80, 0, 0] }));
    n.B.add(Cy(14, 14, 26, 'y', { p: [0, -13, 0], color: C.blueD }));
    n.B.add(Cy(14, 12, K.D6 - 6, 'x', { p: [0, 0, 0], color: C.blue }));
    n.T = n.B.add(new Node({ p: [K.D6 - 6, 0, 0] }));
    n.T.add(Cy(12, 12, 6, 'x', { p: [0, 0, 0], color: C.grey }));
    // dụng cụ: nam châm điện
    n.T.add(Cy(10, 10, 6, 'x', { p: [6, 0, 0], color: C.dark }));
    n.T.add(Cy(8, 8, Lab.TOOL.z - 10, 'x', { p: [12, 0, 0], color: [0.35, 0.36, 0.38] }));
    n.tip = n.T.add(Cy(8.5, 8.5, 4, 'x', { p: [Lab.TOOL.z + 2, 0, 0], color: C.red }));   // mặt nam châm = TCP
    // các khối đơn giản của thân robot (ẩn khi đã tải mô hình CAD); dụng cụ nam châm trên khâu T vẫn giữ
    n.prim = ['base', 'S', 'L', 'U', 'R', 'B'].flatMap(k => n[k].children.filter(c => c.geo)).concat(n.T.children[0]);
    n.C = C;
    return n;
  }
  // thay thân robot bằng lưới từ file CAD (RobotModel.decode); khung từng khâu trùng với các nút base/S/L/U/R/B/T
  function useModel(S, model) {
    for (const n of [S.robot, S.robot2]) {
      if (n.cad) n.cad.forEach(c => { const par = n[c._node]; par.children = par.children.filter(x => x !== c); });
      n.cad = model.parts.map(p => { const c = new Node({ geo: p.geo, color: p.color || n.C.blue, shine: p.color ? 0.6 : 0.45 }); c._node = p.node; n[p.node].add(c); return c; });
      n.prim.forEach(c => { c.visible = false; });
    }
    S.cad = model;
  }
  // tủ YRC1000micro từ CAD: thay khối hộp, chuyển nhãn lên nắp, đèn trạng thái lên dải trên của mặt đấu nối
  function useCtrlModel(S, model) {
    if (S.yrcCad) S.yrc.children = S.yrc.children.filter(c => !S.yrcCad.includes(c));
    S.yrcCad = model.parts.map(p => S.yrc.add(new Node({ geo: p.geo, color: p.color || [0.84, 0.85, 0.86], shine: 0.25 })));
    S.yrcPrim.forEach(c => { c.visible = false; });
    S.yrcLabel.visible = true; S.yrcLamp.p = [23.5, 175, 158];
  }

  function update(R, S, sim, opts) {
    [S.robot, S.robot2].forEach((n, i) => {
      const rb = sim.robots[i]; n.base.visible = rb.active; if (!rb.active) return;
      const q = rb.q.map(v => v * Kin.RAD), on = rb.out[1];
      n.S.r = [0, 0, q[0]]; n.L.r = [0, q[1], 0]; n.U.r = [0, -q[2], 0]; n.R.r = [q[3], 0, 0]; n.B.r = [0, q[4], 0]; n.T.r = [q[5], 0, 0];
      n.tip.emit = on ? 0.9 : 0; n.tip.color = on ? [1, 0.25, 0.2] : [0.55, 0.15, 0.12];
    });
    // Bài 6
    const multi = sim.multi; S.b6.visible = multi; S.zone.visible = multi && opts.zone !== false;
    if (multi) {
      const Z = sim.zone, [a, b] = sim.robots;
      S.zone.p = Z.min.map((v, i) => (v + Z.max[i]) / 2); S.zone.s = Z.min.map((v, i) => Math.max(1, Z.max[i] - v));
      S.zone.color = a.inZone && b.inZone ? [0.95, 0.2, 0.15] : a.inZone || b.inZone ? [0.95, 0.75, 0.15] : [0.3, 0.75, 0.45];
      S.zone.alpha = a.inZone && b.inZone ? 0.3 : 0.16;
      S.bufSensor.emit = sim.bufferSensor() ? 0.8 : 0;
    }
    // Bài 5
    S.b8.visible = sim.scene === 'bai8';
    if (S.b8.visible) { const pl = sim.b8plate(); S.b8plate.p = [(pl.x0 + pl.x1) / 2, (pl.y0 + pl.y1) / 2, G.palette.top + 0.5]; S.b8plate.r = [0, 0, Math.PI / 2 + (sim.b8shift[2] || 0) * Math.PI / 180]; }   // pallet có thể bị đặt lệch (bài tập)
    const b5 = sim.scene === 'bai5'; S.b5.visible = b5;
    if (b5) { const busy = sim.camRt.busy > 0; S.camLed.color = busy ? [1, 0.85, 0.2] : [0.2, 0.9, 0.3]; S.camLed.emit = busy ? 1 : 0.5; }
    // băng tải
    const cv = G.conveyor, cl = cv.y1 - cv.y0;
    S.belt.forEach((b, i) => { b.p[1] = cv.y1 - ((i * cl / S.belt.length + sim.belt) % cl); });
    S.sensorL.emit = sim.sensorOut() ? 0.8 : 0;   // LED trên thân cảm biến
    // trục A/B/C
    S.disk.r = [0, 0, sim.axes.A1.x * Kin.RAD];
    S.carB.p[0] = G.slide.xHome - sim.axes.B1.x;
    S.carC.p[2] = G.slide.zHome + sim.axes.C1.x - G.slide.beamZ;
    S.mag2.emit = sim.mem.DO_5 ? 0.9 : 0;
    // đèn
    S.panelLamps.forEach((l, i) => { const on = sim.panelLamp(i); l.emit = on ? 1 : 0; l.color = on ? [0.3, 1, 0.35] : [0.12, 0.35, 0.15]; });
    S.ioLamps.forEach((l, i) => { const on = sim.ioboxLamp(i); l.emit = on ? 1 : 0; l.color = on ? [1, 0.75, 0.2] : [0.4, 0.3, 0.1]; });
    S.panelBtns.forEach((b, i) => { b.emit = sim.panel.btn[i] ? 0.7 : 0; });
    S.yrcLamp.color = sim.alarms.length ? [1, 0.2, 0.2] : sim.servoOn ? [0.2, 1, 0.3] : [0.9, 0.7, 0.1]; S.yrcLamp.emit = 0.6;
    // vật thể
    const seen = new Set();
    for (const b of sim.blocks) {
      let nd = S.blocks.get(b.id);
      if (!nd) { nd = S.root.add(B(BL.w, BL.w, BL.h, { color: BLOCK_COLORS[b.color % BLOCK_COLORS.length], shine: 0.5 })); nd.cast = true; S.blocks.set(b.id, nd); }
      nd.visible = true; nd.p = [b.x, b.y, b.z + BL.h / 2]; nd.r = [0, 0, b.yaw]; seen.add(b.id);
    }
    for (const [id, nd] of S.blocks) if (!seen.has(id)) nd.visible = false;
    // đường: khung tọa độ + vết TCP
    R.lines = [];
    const f0 = Kin.fk(sim.q, Lab.TOOL), L = 60, Rb = sim.baseR(), f = { tcp: sim.toWorld(f0.tcp), R: Kin.mul(Rb, f0.R) };
    const frame = (o, Rm, len, dim = 1) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, i) => {
      const d = Kin.mv(Rm, e); R.lines.push({ pts: [o, Kin.add(o, Kin.scl(d, len))], color: [[0.95 * dim, 0.15, 0.15], [0.1, 0.8 * dim, 0.2], [0.2, 0.35, 1 * dim]][i] });
    });
    if (opts.frames) {
      if (sim.coord === 1 || sim.coord === 0) frame(sim.toWorld([0, 0, 1]), Rb, 120);
      if (sim.coord === 2 || sim.coord === 0) frame(f.tcp, f.R, L);
      if (sim.coord === 3) frame(sim.user1.p, sim.user1.R, 100);
      if (sim.coord === 1) frame(f.tcp, Rb, L, 0.7);
    }
    if (b5 && opts.fov !== false) {
      const c = Vision.CAM.pos, F = S.camFov, col = [0.25, 0.75, 0.95];
      R.lines.push({ pts: [...F, F[0]], color: col, strip: true });
      for (const p of F) R.lines.push({ pts: [[c[0], c[1], c[2] - 16], p], color: [0.2, 0.55, 0.75] });
    }
    if (opts.trail && opts.trailPts.length > 1) R.lines.push({ pts: opts.trailPts, color: [1, 0.45, 0.1], strip: true });
  }
  return { build, update, useModel, useCtrlModel, C };
})();
