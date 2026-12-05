// Kiểm thử ngẫu nhiên (fuzz): chuỗi thao tác bất kỳ của sinh viên — đổi cảnh, đặt lại, E-STOP, HOLD, đổi chế độ, servo, JOG,
// nút Control Panel, công tắc, gài/sửa lỗi Bài 7, camera, nạp ví dụ mẫu — xen giữa các bước mô phỏng. Không được ném lỗi,
// trạng thái phải luôn hữu hạn (không NaN), đồng hồ không lùi, vật không lọt dưới mặt bàn, robot 2 chỉ chạy ở Bài 6.
global.Kin = require('../js/kin.js'); global.Inform = require('../js/inform.js'); global.Ladder = require('../js/ladder.js');
global.Motion = require('../js/motion.js'); global.Yerc = require('../js/yerc.js'); global.Vision = require('../js/vision.js');
const Lab = require('../js/lab.js'); global.Lab = Lab; const Ex = require('../js/examples.js'); const F = require('../js/faults.js');
const M = require('../js/missions.js');
let fails = 0; const ok = (c, msg) => { console.log((c ? '  ✔ ' : '  ✘ ') + msg); if (!c) fails++; };
const SCENES = ['bai1', 'bai2', 'bai3', 'bai5', 'bai6', 'bai8'];

function loadExample(S, sc) {
  const pts = (P, r) => S.withRobot(r, () => { S.P[0] = { xyz: S.tcpXYZ([0, 0, 0, 0, 0, 0]), q: [0, 0, 0, 0, 0, 0] }; for (const [n, x] of Object.entries(P)) S.setP(+n, x); });
  const r1 = S.robots[0];
  if (sc === 'bai1') { pts(Ex.bai1Points, r1); r1.jobs = { ...Ex.bai1Jobs }; r1.job = 'MAIN'; }
  else if (sc === 'bai2' || sc === 'bai3') { pts(Ex.bai2Points, r1); r1.jobs = { ...Ex.bai2Jobs }; r1.job = 'MAIN'; S.ladderText = sc === 'bai3' ? Ex.bai3Ladder : Ex.bai2Ladder; S.ladder.load(S.ladderText); }
  else if (sc === 'bai5') { pts(Ex.bai5Points, r1); for (const [n, x] of Object.entries(Ex.bai5Offsets)) r1.P[n] = { xyz: x.slice(), q: null }; r1.jobs = { ...Ex.bai5Jobs }; r1.job = 'MAIN'; }
  else if (sc === 'bai6') { pts(Ex.bai6Points1, r1); r1.jobs = { ...Ex.bai6Jobs1 }; r1.job = 'MAIN'; pts(Ex.bai6Points2, S.robots[1]); S.robots[1].jobs = { ...Ex.bai6Jobs2 }; S.robots[1].job = 'MAIN'; S.ladderText = Ex.bai6Ladder; S.ladder.load(S.ladderText); }
  else if (sc === 'bai8') { pts(Ex.bai8Points, r1); for (const [n, x] of Object.entries(Ex.bai8Offsets)) r1.P[n] = { xyz: x.slice(), q: null }; r1.jobs = { ...Ex.bai8Jobs }; r1.job = 'MAIN'; S.ladderText = Ex.bai8Ladder; S.ladder.load(S.ladderText); }
}

function fuzz(seed, nAct) {
  let x = seed; const R = () => (x = (x * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
  const S = new Lab.Sim(); let ses = null, lastT = 0; const T = new M.Tracker(); const log = [];
  const acts = {
    scene: () => { const s = pick(SCENES); S.setScene(s); return 'scene ' + s; },
    reset: () => { const snap = S.snapshot(), sc = S.scene, f = S.fault; S.reset(sc); S.restore(snap); if (f && sc === 'bai2') S.fault = f; return 'reset'; },
    example: () => { loadExample(S, S.scene); return 'example ' + S.scene; },
    play: () => { for (const r of S.activeRobots) S.withRobot(r, () => { S.setMode('PLAY'); S.servoReady(); S.start(); }); return 'play+start'; },
    teach: () => { S.setMode(pick(['TEACH', 'PLAY', 'REMOTE'])); return 'mode ' + S.mode; },
    estop: () => { S.setEstop(!S.estop); return 'estop ' + S.estop; },
    hold: () => { S.hold(); return 'hold'; },
    resetAlarm: () => { S.resetAlarm(); return 'resetAlarm'; },
    servo: () => { S.setMode('TEACH'); S.servoReady(); S.setEnable(1); return 'teach servo'; },
    jog: () => { const a = Math.floor(R() * 6), d = R() < 0.5 ? 1 : -1; S.coord = Math.floor(R() * 4); S.jogPress(a, d); for (let i = 0; i < 20; i++) S.step(0.01); S.jogRelease(a, d); return `jog ${a}${d > 0 ? '+' : '-'} coord ${S.coord}`; },
    btn: () => { const i = Math.floor(R() * 4); S.panel.btn[i] = 1; for (let k = 0; k < 8; k++) S.step(0.01); S.panel.btn[i] = 0; return 'btn ' + i; },
    sw: () => { const i = Math.floor(R() * 8); if (R() < 0.5) S.panel.sw[i] ^= 1; else S.iobox.sw[i] ^= 1; return 'sw ' + i; },
    robot2: () => { S.selectRobot(S.multi && R() < 0.5 ? 1 : 0); return 'select ' + S.sel; },
    fault: () => { if (S.scene !== 'bai2') return 'fault skip'; ses = new F.Session(S, pick(F.LIST).id); return 'fault ' + ses.fault; },
    measure: () => { if (!ses) return 'measure skip'; ses.measure(pick(F.POINTS).id); return 'measure'; },
    fix: () => { if (!ses) return 'fix skip'; ses.submit(ses.fault); ses.fix(); return 'fix'; },
    cam: () => { if (S.scene !== 'bai5') return 'cam skip'; S.camSnap(); return 'cam'; },
    mission: () => { const m = pick(M.LIST); S.setScene(m.scene); T.start(m.id, S); return 'mission ' + m.id; },
    run: () => { loadExample(S, S.scene); for (const r of S.activeRobots) S.withRobot(r, () => { S.setMode('PLAY'); S.servoReady(); S.start(); }); S.panel.btn[0] = 1; for (let i = 0; i < 10; i++) S.step(0.01); S.panel.btn[0] = 0;
      const n = 300 + Math.floor(R() * 1500); for (let i = 0; i < n; i++) { S.step(0.01); ses && ses.sample(); } return `chạy mẫu ${S.scene} ${(n / 100).toFixed(1)} s`; },
    run2: () => { const n = 300 + Math.floor(R() * 1500); for (let i = 0; i < n; i++) { S.step(0.01); ses && ses.sample(); } return `chờ ${(n / 100).toFixed(1)} s`; },
    uframe: () => { const k = pick(['org', 'xx', 'xy', 'calc', 'def']); const U = S.user1, T = { ...(U.teach || {}) };
      if (k === 'def') S.user1 = { p: Lab.USER1.p.slice(), R: Lab.USER1.R.slice(), teach: null }; else if (k === 'calc') { if (T.org && T.xx && T.xy) { const f = Lab.frameFrom3(T.org, T.xx, T.xy); if (!f.err) S.user1 = { ...f, teach: T }; } }
      else { T[k] = S.tcpXYZ().slice(0, 3); S.user1 = { ...U, teach: T }; } S.coord = 3; return 'user frame ' + k; },
    pallet: () => { S.b8layers = pick([1, 2]); S.b8shift = pick([[0, 0], [12, -8], [0, 0, 8]]); if (S.scene === 'bai8') S.setScene('bai8'); return `pallet ${S.b8layers} tầng ${S.b8shift}`; },
    fwd: () => { S.setMode('TEACH'); S.servoReady(); S.setEnable(1); S.stepMove(R() < 0.5 ? 1 : -1); for (let i = 0; i < 30; i++) S.step(0.01); S.releaseStep(); return 'fwd/bwd'; },
  };
  const names = Object.keys(acts);
  for (let k = 0; k < nAct; k++) {
    const a = pick(names);
    try { log.push(acts[a]()); } catch (e) { return { err: `thao tác ${a}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`, log }; }
    const n = 20 + Math.floor(R() * 300);
    for (let i = 0; i < n; i++) {
      try { S.step(0.01); ses && ses.sample(); if (i % 10 === 0) T.poll(S); } catch (e) { return { err: `bước mô phỏng sau "${log[log.length - 1]}": ${e.stack.split('\n').slice(0, 4).join(' | ')}`, log }; }
    }
    if (!(S.time >= lastT)) return { err: `đồng hồ lùi ${lastT} → ${S.time} sau "${log[log.length - 1]}"`, log }; lastT = S.time;
    for (const r of S.robots) if (!r.q.every(Number.isFinite)) return { err: `q robot ${r.idx + 1} không hữu hạn sau "${log[log.length - 1]}"`, log };
    for (const b of S.blocks) {
      if (![b.x, b.y, b.z, b.yaw].every(Number.isFinite)) return { err: `vật ${b.id} có tọa độ NaN sau "${log[log.length - 1]}"`, log };
      if (b.on !== 'tool' && b.z < -0.5) return { err: `vật ${b.id} lọt dưới mặt bàn (z = ${b.z.toFixed(1)}) sau "${log[log.length - 1]}"`, log };
    }
    if (S.robots[1].active !== (S.scene === 'bai6')) return { err: `robot 2 active = ${S.robots[1].active} ở cảnh ${S.scene}`, log };
    const held = S.robots.filter(r => r.held).map(r => r.held);
    if (S.blocks.filter(b => b.on === 'tool').length !== held.length) return { err: `số vật đang hút (${S.blocks.filter(b => b.on === 'tool').length}) khác số robot đang cầm vật (${held.length}) sau "${log[log.length - 1]}"`, log };
    for (const r of S.robots) if (r.held && !r.out[1]) return { err: `robot ${r.idx + 1} còn giữ vật nhưng OUT#1 = OFF sau "${log[log.length - 1]}"`, log };
    { const B = S.blocks.filter(b => b.on !== 'tool'), w = Lab.BLOCK.w, h = Lab.BLOCK.h;
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < w * 0.6 && Math.abs(a.z - b.z) < h - 1) return { err: `vật ${a.id} và ${b.id} lồng vào nhau tại (${a.x.toFixed(0)}, ${a.y.toFixed(0)}, ${a.z.toFixed(0)} / ${b.z.toFixed(0)}) [${a.on}/${b.on}] sau "${log[log.length - 1]}"`, log }; } }
    if (S.fault && S.scene !== 'bai2') return { err: `lỗi Bài 7 còn gài ở cảnh ${S.scene}`, log };
    try { M.report(S, { tracker: T.m ? T : null }); JSON.stringify(S.snapshot()); } catch (e) { return { err: `báo cáo / snapshot: ${e.message}`, log }; }
  }
  return { ok: true, t: S.time, log };
}

console.log('— Chuỗi thao tác ngẫu nhiên');
const N = +(process.env.FUZZ_N || 40), ACT = +(process.env.FUZZ_ACT || 60);
let bad = 0;
for (let s = 1; s <= N; s++) {
  const r = fuzz(s * 7919, ACT); if (process.env.FUZZ_LOG && s === 1) console.log(r.log.join(" → "), r.t);
  if (!r.ok) { bad++; if (bad <= 5) console.log(`  seed ${s}: ${r.err}\n     ...${r.log.slice(-6).join(' → ')}`); }
}
ok(bad === 0, `${N} chuỗi × ${ACT} thao tác ngẫu nhiên: ${bad ? bad + ' chuỗi lỗi' : 'không ném lỗi, trạng thái luôn hợp lệ'}`);
// ---------- mã sinh viên gõ sai: biên dịch phải trả lỗi có số dòng, chạy không được ném lỗi / treo ----------
console.log('— Mã INFORM / ladder / motion bị đột biến ngẫu nhiên, khung Ethernet rác');
const Y = require('../js/yerc.js');
const POOL = ['', '(', ')', '#', '=', '<>', 'IF', 'ENDIF', 'ELSE', 'THEN', 'P999', 'P-1', 'B255', 'B256', 'I099', 'D000', '-1e9', 'NaN', 'Infinity', '"', '*', '*X', 'JUMP', 'CALL', 'JOB:MAIN', 'JOB:KHONG',
  'IN#(99)', 'OT#(0)', 'OT#(1)', 'VJ=', 'V=0', 'V=-5', 'T=-1', 'T=1e9', 'đ', '→', '[', ']', '|', '/', 'P:', 'N:', '(MOV', 'MW99999', 'GL-1', 'TON', 'T64', 'C99', 'MSEE', '0', '99999999', 'H', 'HZZZ', ';', 'WEND', 'WHILE', 'IOW', 'MOV', '[A1]', '[X9]', 'F0', 'END', 'VAR', 'END_VAR', 'IMOV P009 V=50', 'IMOV', 'TF', 'UF#(1)', 'SETE P001 (3) D000', 'GETE D000 P001 (3)', 'SETE', 'GETE', '(3)', '(9)', 'D000', 'P001'];
function mutate(text, R) {
  let L = text.split('\n'); const n = 1 + Math.floor(R() * 6);
  for (let k = 0; k < n; k++) {
    const i = Math.floor(R() * L.length), op = Math.floor(R() * 7);
    if (op === 0 && L.length > 1) L.splice(i, 1);
    else if (op === 1) L.splice(i, 0, L[Math.floor(R() * L.length)]);
    else if (op === 2) { const j = Math.floor(R() * L.length); [L[i], L[j]] = [L[j], L[i]]; }
    else if (op === 3) { const t = (L[i] || '').split(/(\s+)/); t[Math.floor(R() * t.length)] = POOL[Math.floor(R() * POOL.length)]; L[i] = t.join(''); }
    else if (op === 4) L[i] = (L[i] || '').slice(0, Math.floor(R() * (L[i] || '').length));
    else if (op === 5) L[i] = (L[i] || '') + ' ' + POOL[Math.floor(R() * POOL.length)];
    else L.splice(i, 0, Array.from({ length: 1 + Math.floor(R() * 4) }, () => POOL[Math.floor(R() * POOL.length)]).join(' '));
  }
  return L.join('\n');
}
const lineOk = es => es.every(e => e && typeof e.msg === 'string' && e.msg.length > 0 && Number.isInteger(e.line));
{
  let x = +(process.env.FUZZ_SEED || 12345); const R = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const JOBS = [Ex.bai1Jobs.MAIN, Ex.bai1Jobs.IO, Ex.bai2Jobs.MAIN, Ex.bai5Jobs.MAIN, Ex.bai6Jobs1.MAIN, Ex.bai6Jobs2.MAIN, Ex.bai8Jobs.MAIN];
  const LADS = [Ex.bai2Ladder, Ex.bai3Ladder, Ex.bai2EthLadder, Ex.bai8Ladder];
  const MOTS = Object.values(Ex.bai3Motion);
  let bad = [], slow = 0, compiledOk = { inform: 0, ladder: 0, motion: 0 };
  const K = +(process.env.FUZZ_CODE || 150);
  for (let k = 0; k < K; k++) {
    const sc = ['bai1', 'bai2', 'bai3', 'bai5', 'bai8'][k % 5];
    const S = new Lab.Sim(); S.setScene(sc); loadExample(S, sc === 'bai3' ? 'bai2' : sc);
    const job = mutate(pick0(JOBS, R), R), lad = mutate(pick0(LADS, R), R), mot = mutate(pick0(MOTS, R), R);
    const t0 = Date.now(); if (process.env.FUZZ_TRACE) { console.log('#' + k, sc, Math.round(process.memoryUsage().heapUsed / 1e6) + ' MB'); if (+process.env.FUZZ_TRACE === k) { console.log(job + '\n-----\n' + lad + '\n-----\n' + mot); } }
    try {
      const cj = Inform.compileJob('MAIN', job); if (!lineOk(cj.errors)) throw new Error('lỗi INFORM thiếu số dòng / thông báo');
      if (!cj.errors.length) compiledOk.inform++;
      const cl = S.ladder.load(lad) || Ladder.compile(lad); if (!lineOk(cl.errors)) throw new Error('lỗi ladder thiếu số dòng / thông báo'); if (!cl.errors.length) compiledOk.ladder++;
      S.ladderText = lad;
      const cm = S.mpe.load(1, mot); if (!lineOk(cm.errors)) throw new Error('lỗi motion thiếu số dòng / thông báo'); if (!cm.errors.length) compiledOk.motion++;
      S.jobs = { ...S.jobs, MAIN: job }; S.job = 'MAIN';
      S.setMode('PLAY'); S.servoReady(); S.start(); S.mpe.start(1);
      S.panel.btn[0] = 1; for (let i = 0; i < 10; i++) S.step(0.01); S.panel.btn[0] = 0;
      for (let i = 0; i < 1500; i++) { S.step(0.01); if (process.env.FUZZ_TRACE && i % 300 === 0) console.log('   step', i, Math.round(process.memoryUsage().heapUsed / 1e6) + ' MB', S.logs.length); }
      if (!S.robots[0].q.every(Number.isFinite)) throw new Error('q không hữu hạn');
      M.report(S); JSON.stringify(S.snapshot());
    } catch (e) { bad.push(`#${k} ${sc}: ${e.stack.split('\n').slice(0, 3).join(' | ')}\n----- job:\n${job}\n----- ladder:\n${lad}\n----- motion:\n${mot}`); }
    if (Date.now() - t0 > 4000) slow++;
  }
  if (bad.length) console.log('  ' + bad.slice(0, 2).join('\n\n'));
  ok(!bad.length, `${K} bộ (job + ladder + motion) bị đột biến: ${bad.length ? bad.length + ' bộ ném lỗi' : 'không ném lỗi'} · biên dịch được ${compiledOk.inform} job, ${compiledOk.ladder} ladder, ${compiledOk.motion} motion`);
  ok(slow === 0, `Không bộ nào làm mô phỏng treo (15 s mô phỏng < 4 s thật): ${slow} bộ chậm`);
  // khung Ethernet: rác ngẫu nhiên + khung mẫu bị sửa từng byte
  const S = new Lab.Sim(); S.setScene('bai1'); S.setMode('REMOTE'); let ebad = 0, replies = 0;
  const base = [Y.frames ? null : null].filter(Boolean);
  for (let k = 0; k < 2000; k++) {
    let b;
    if (k % 2) { b = Array.from({ length: Math.floor(R() * 120) }, () => Math.floor(R() * 256)); }
    else { b = [0x59, 0x45, 0x52, 0x43, 0x20, 0, Math.floor(R() * 120), 0, 3, 1, 0, 0, 0, 0, 0, 0, 0x39, 0x39, 0x39, 0x39, 0x39, 0x39, 0x39, 0x39, Math.floor(R() * 256), Math.floor(R() * 2), Math.floor(R() * 256), Math.floor(R() * 4), Math.floor(R() * 256), Math.floor(R() * 256), 0, 0];
      for (let i = 0; i < Math.floor(R() * 110); i++) b.push(Math.floor(R() * 256)); }
    try { const r = S.udpSend(Lab.NET.pc, S.net.robotIp, 10040, b); if (r) replies++; for (let i = 0; i < 3; i++) S.step(0.01); if (!S.robots[0].q.every(Number.isFinite)) throw new Error('q NaN'); }
    catch (e) { if (ebad++ < 2) console.log('  khung lỗi:', b.map(v => v.toString(16).padStart(2, '0')).join(' '), '→', e.stack.split('\n').slice(0, 3).join(' | ')); }
  }
  ok(ebad === 0, `2000 khung UDP rác / sửa byte gửi tới robot: ${ebad ? ebad + ' khung làm ném lỗi' : 'không ném lỗi'} (${replies} khung được trả lời)`);
}
// tệp .JBI rác / sửa đổi ngẫu nhiên: đọc không được ném lỗi ngoài ý muốn
{ const J = require('../js/jbi.js'); let x = 777; const R = () => (x = (x * 16807) % 2147483647) / 2147483647; let bad = 0;
  const base = '/JOB\n//NAME A\n//POS\n///NPOS 2,0,0,0,0,0\n///POSTYPE PULSE\nC00000=0,0,0,0,0,0\n///POSTYPE BASE\nC00001=200,0,150,180,0,0\n//INST\n///ATTR SC,RW\nNOP\nMOVJ C00000 VJ=25\nMOVL C00001 V=100\nEND';
  for (let k = 0; k < 1500; k++) {
    const t = k % 3 === 0 ? Array.from({ length: Math.floor(R() * 400) }, () => String.fromCharCode(Math.floor(R() * 128))).join('') : mutate(base, R);
    try { const j = J.parse(t); if (!j.errors.length) { const r = J.toSim(j, () => R() < 0.3, q => q.concat([])); Inform.compileJob('X', r.text); } J.build('X', t); }
    catch (e) { if (!/Hết biến P|khung người dùng/.test(e.message) && bad++ < 2) console.log('  JBI lỗi:', e.message); }
  }
  ok(bad === 0, `1500 tệp .JBI rác / bị sửa: ${bad ? bad + ' tệp làm ném lỗi' : 'không ném lỗi'}`); }
function pick0(a, R) { return a[Math.floor(R() * a.length)]; }
if (fails) { console.log(`\n${fails} kiểm thử lỗi`); process.exit(1); } console.log('\nTất cả kiểm thử ngẫu nhiên đều qua');
