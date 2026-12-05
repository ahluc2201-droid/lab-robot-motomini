const K = require('../js/kin.js');
const tool = { z: 30 };
const f = (a) => a.map(v => v.toFixed(2)).join(', ');
const home = K.fk([0,0,0,0,0,0], tool);
console.log('home tcp', f(home.tcp), 'euler', f(K.rToEuler(home.R)));
const down = K.pose([0,30,0,0,90,0], tool);
console.log('down pose', f(K.poseToXYZ(down)));
// round-trip euler
const R = K.eulerToR(170, -20, 35); console.log('euler rt', f(K.rToEuler(R)));
// IK on random reachable configs
let ok = 0, worst = 0, n = 300; const t0 = Date.now();
for (let i = 0; i < n; i++) {
  const q = K.LIM.map(([a,b]) => a + Math.random()*(b-a)*0.8 + (b-a)*0.1);
  const P = K.pose(q, tool);
  const seed = q.map(v => v + (Math.random()-0.5)*20);
  const r = K.ik(P, seed, tool);
  if (r.ok) ok++; worst = Math.max(worst, r.posErr);
}
console.log(`IK ${ok}/${n} ok, ${(Date.now()-t0)/n} ms/solve`);
// cartesian targets on table, tool down
for (const [x,y,z] of [[200,-200,30],[220,-40,80],[60,205,60],[290,0,20],[110,-200,25]]) {
  const r = K.ik(K.xyzToPose([x,y,z,180,0,0]), [0,20,0,0,90,0], tool);
  console.log('target', x,y,z,'ok', r.ok, 'q', f(r.q), 'err', r.posErr.toFixed(3));
}
console.log('pulse', K.toPulse([30,90,90,30,30,30]));
